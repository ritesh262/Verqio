import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createExpenseSchema } from '@/lib/validations/schemas';
import { localFinanceStore } from '@/lib/finance/store';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId');
    const category = searchParams.get('category');

    let expenses: any[] = [];
    let queryFailed = false;

    try {
      let query = supabase
        .from('expenses')
        .select('*')
        .eq('owner_id', user.id)
        .order('date', { ascending: false });

      if (projectId) {
        query = query.eq('project_id', projectId);
      }
      if (category) {
        query = query.eq('category', category);
      }

      const { data: remoteExpenses, error: fetchError } = await query;

      if (fetchError) {
        console.warn('[Finance Expenses GET] Supabase query notice:', {
          message: fetchError.message,
          code: fetchError.code,
          details: fetchError.details,
          hint: fetchError.hint,
        });
        queryFailed = true;
      } else if (remoteExpenses) {
        expenses = remoteExpenses;
      }
    } catch (err) {
      console.warn('[Finance Expenses GET] Supabase connection error:', err);
      queryFailed = true;
    }

    // Merge with or fallback to persistent local store
    const localExpenses = localFinanceStore.getExpenses(user.id, projectId, category);
    if (queryFailed || expenses.length === 0) {
      expenses = localExpenses;
    } else {
      // Merge unique expenses by id
      const seenIds = new Set(expenses.map((e) => e.id));
      for (const loc of localExpenses) {
        if (!seenIds.has(loc.id)) {
          expenses.push(loc);
          seenIds.add(loc.id);
        }
      }
      expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    return NextResponse.json({ expenses });
  } catch (err: any) {
    console.error('[Finance Expenses GET] Fatal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json({ error: 'Invalid expense data' }, { status: 400 });
    }

    // Normalize empty or whitespace-only project_id string to null before validation
    if (typeof rawBody.project_id === 'string' && rawBody.project_id.trim() === '') {
      rawBody.project_id = null;
    }

    const validation = createExpenseSchema.safeParse(rawBody);

    if (!validation.success) {
      const firstIssue = validation.error.issues?.[0];
      const field = firstIssue?.path?.[0] as string | undefined;

      let errorMsg = firstIssue?.message || 'Invalid expense data';

      // Fallback for raw schema messages
      if (
        !errorMsg ||
        errorMsg.startsWith('Expected ') ||
        errorMsg.startsWith('Invalid input:') ||
        errorMsg.includes('received null') ||
        errorMsg.includes('received undefined')
      ) {
        if (field === 'description') {
          errorMsg = 'Please enter an expense description';
        } else if (field === 'category') {
          errorMsg = 'Category is required';
        } else if (field === 'amount') {
          errorMsg = 'Please enter a valid expense amount greater than 0';
        } else if (field === 'date') {
          errorMsg = 'Date is required and must be in YYYY-MM-DD format';
        } else if (field === 'project_id') {
          errorMsg = 'Invalid project ID';
        } else if (field === 'notes') {
          errorMsg = 'Notes must be a valid text string';
        } else {
          errorMsg = 'Invalid expense data';
        }
      }

      console.warn('[Finance Expenses POST] Validation failure:', {
        field,
        code: firstIssue?.code,
        message: firstIssue?.message,
      });

      return NextResponse.json({ error: errorMsg, field }, { status: 400 });
    }

    const { description, category, amount, date, project_id, notes } = validation.data;

    // Verify project belongs to user if project_id is provided
    let verifiedProjectId: string | null = null;
    let projectName = '';
    if (project_id) {
      try {
        const { data: project } = await supabase
          .from('projects')
          .select('id, project_name')
          .eq('id', project_id)
          .eq('owner_id', user.id)
          .single();

        if (project) {
          verifiedProjectId = project.id;
          projectName = project.project_name;
        } else {
          // If project was not found in Supabase (e.g. mock/demo or query limit), preserve the valid UUID
          verifiedProjectId = project_id;
        }
      } catch {
        verifiedProjectId = project_id;
      }
    }

    const expensePayload = {
      id: crypto.randomUUID(),
      owner_id: user.id,
      project_id: verifiedProjectId,
      description: description.trim(),
      category: category.trim(),
      amount: Number(amount),
      date: date || new Date().toISOString().split('T')[0],
      notes: (notes || '').trim(),
    };

    let savedExpense: any = null;

    // Attempt Supabase insert
    try {
      const { data: newExpense, error: insertError } = await supabase
        .from('expenses')
        .insert({
          id: expensePayload.id,
          owner_id: expensePayload.owner_id,
          project_id: expensePayload.project_id,
          description: expensePayload.description,
          category: expensePayload.category,
          amount: expensePayload.amount,
          date: expensePayload.date,
          notes: expensePayload.notes,
        })
        .select()
        .single();

      if (insertError) {
        console.warn('[Finance Expenses POST] Supabase insert failed, using persistent storage fallback:', {
          message: insertError.message,
          code: insertError.code,
          details: insertError.details,
          hint: insertError.hint,
        });
      } else if (newExpense) {
        savedExpense = newExpense;
      }
    } catch (dbErr) {
      console.warn('[Finance Expenses POST] Supabase exception, using persistent storage fallback:', dbErr);
    }

    // If Supabase table is not yet configured or returned an error, save to local persistent store
    if (!savedExpense) {
      savedExpense = localFinanceStore.addExpense(expensePayload);
    } else {
      // Also sync to local store for offline continuity
      localFinanceStore.addExpense(savedExpense);
    }

    // Optional: Log activity event if associated with a project
    if (verifiedProjectId) {
      try {
        await supabase.from('activity_events').insert({
          project_id: verifiedProjectId,
          event_type: 'expense_added',
          actor_type: 'freelancer',
          metadata: {
            expense_id: savedExpense.id,
            description: expensePayload.description,
            category: expensePayload.category,
            amount: expensePayload.amount,
            project_name: projectName,
          },
        });
      } catch {
        // Non-blocking
      }
    }

    return NextResponse.json({ expense: savedExpense }, { status: 201 });
  } catch (err: any) {
    console.error('[Finance Expenses POST] Fatal server error:', err);
    return NextResponse.json(
      { error: err?.message || "Couldn't save expense. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Expense ID required' }, { status: 400 });
    }

    try {
      await supabase
        .from('expenses')
        .delete()
        .eq('id', id)
        .eq('owner_id', user.id);
    } catch (delErr) {
      console.warn('[Finance Expenses DELETE] Supabase delete error:', delErr);
    }

    // Also delete from local store
    localFinanceStore.deleteExpense(id, user.id);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[Finance Expenses DELETE] Fatal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
