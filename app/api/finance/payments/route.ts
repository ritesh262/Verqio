import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createPaymentSchema, updatePaymentSchema } from '@/lib/validations/schemas';
import { localFinanceStore } from '@/lib/finance/store';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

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
    const status = searchParams.get('status');

    let payments: any[] = [];
    let queryFailed = false;

    try {
      let query = supabase
        .from('project_payments')
        .select('*')
        .eq('owner_id', user.id)
        .order('date', { ascending: false });

      if (projectId) {
        query = query.eq('project_id', projectId);
      }
      if (status) {
        query = query.eq('status', status);
      }

      const { data: remotePayments, error: fetchError } = await query;

      if (fetchError) {
        console.warn('[Finance Payments GET] Supabase query notice:', {
          message: fetchError.message,
          code: fetchError.code,
          details: fetchError.details,
          hint: fetchError.hint,
        });
        queryFailed = true;
      } else if (remotePayments) {
        payments = remotePayments;
      }
    } catch (err) {
      console.warn('[Finance Payments GET] Supabase connection error:', err);
      queryFailed = true;
    }

    // Merge with or fallback to persistent local store
    const localPayments = localFinanceStore.getPayments(user.id, projectId, status);
    if (queryFailed || payments.length === 0) {
      payments = localPayments;
    } else {
      const seenIds = new Set(payments.map((p) => p.id));
      for (const loc of localPayments) {
        if (!seenIds.has(loc.id)) {
          payments.push(loc);
          seenIds.add(loc.id);
        }
      }
      payments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    return NextResponse.json({ payments });
  } catch (err: any) {
    console.error('[Finance Payments GET] Fatal error:', err);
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

    const rawBody = await req.json();
    const validation = createPaymentSchema.safeParse(rawBody);

    if (!validation.success) {
      const errorMsg =
        validation.error.issues?.[0]?.message ||
        (validation.error as any)?.errors?.[0]?.message ||
        'Invalid payment data';
      console.warn('[Finance Payments POST] Validation error:', errorMsg);
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const { project_id, amount, received_amount, date, description, status, notes } = validation.data;

    // Calculate actual received amount strictly based on status
    let finalReceivedAmount = 0;
    if (status === 'received') {
      finalReceivedAmount = received_amount !== undefined ? Number(received_amount) : Number(amount);
    } else if (status === 'partial') {
      finalReceivedAmount = received_amount !== undefined ? Math.min(Number(amount), Number(received_amount)) : 0;
    } else {
      finalReceivedAmount = 0;
    }

    // Verify project belongs to user if possible
    let projectName = 'Project Payment';
    try {
      const { data: project } = await supabase
        .from('projects')
        .select('id, project_name, client_name, currency')
        .eq('id', project_id)
        .eq('owner_id', user.id)
        .single();

      if (project) {
        projectName = project.project_name;
      }
    } catch {
      // Non-blocking
    }

    const paymentPayload = {
      id: crypto.randomUUID(),
      owner_id: user.id,
      project_id,
      amount: Number(amount),
      received_amount: finalReceivedAmount,
      date: date || new Date().toISOString().split('T')[0],
      description: (description || 'Project Payment').trim(),
      status,
      notes: (notes || '').trim(),
    };

    let savedPayment: any = null;

    // Attempt Supabase insert
    try {
      const { data: newPayment, error: insertError } = await supabase
        .from('project_payments')
        .insert({
          id: paymentPayload.id,
          owner_id: paymentPayload.owner_id,
          project_id: paymentPayload.project_id,
          amount: paymentPayload.amount,
          received_amount: paymentPayload.received_amount,
          date: paymentPayload.date,
          description: paymentPayload.description,
          status: paymentPayload.status,
          notes: paymentPayload.notes,
        })
        .select()
        .single();

      if (insertError) {
        console.warn('[Finance Payments POST] Supabase insert failed, using persistent storage fallback:', {
          message: insertError.message,
          code: insertError.code,
          details: insertError.details,
          hint: insertError.hint,
        });
      } else if (newPayment) {
        savedPayment = newPayment;
      }
    } catch (dbErr) {
      console.warn('[Finance Payments POST] Supabase exception, using persistent storage fallback:', dbErr);
    }

    // Fallback to local persistent store if Supabase table is pending/missing
    if (!savedPayment) {
      savedPayment = localFinanceStore.addPayment(paymentPayload);
    } else {
      localFinanceStore.addPayment(savedPayment);
    }

    // Log activity event and dispatch notification with failure isolation
    try {
      const evtType = status === 'received' ? 'payment_received' : 'payment_scheduled';
      const eventId = crypto.randomUUID();
      await supabase.from('activity_events').insert({
        id: eventId,
        project_id,
        event_type: evtType,
        actor_type: 'freelancer',
        metadata: {
          payment_id: savedPayment.id,
          amount: paymentPayload.amount,
          received_amount: paymentPayload.received_amount,
          status: paymentPayload.status,
          description: paymentPayload.description,
          project_name: projectName,
        },
      });

      // Fire notification engine asynchronously without blocking response
      dispatchActivityNotification({
        eventId,
        projectId: project_id,
        eventType: evtType as any,
        metadata: {
          payment_id: savedPayment.id,
          amount: paymentPayload.amount,
          received_amount: paymentPayload.received_amount,
          status: paymentPayload.status,
          description: paymentPayload.description,
          project_name: projectName,
        },
      }).catch((dispatchErr) => {
        console.warn('[Finance Payments POST] Notification dispatch failed non-blockingly:', dispatchErr);
      });
    } catch {
      // Non-blocking failure isolation
    }

    return NextResponse.json({ payment: savedPayment }, { status: 201 });
  } catch (err: any) {
    console.error('[Finance Payments POST] Fatal server error:', err);
    return NextResponse.json(
      { error: err?.message || "Couldn't record payment. Please try again." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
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
      return NextResponse.json({ error: 'Payment ID required' }, { status: 400 });
    }

    const body = await req.json();
    const validation = updatePaymentSchema.safeParse(body);

    if (!validation.success) {
      const errorMsg =
        validation.error.issues?.[0]?.message ||
        (validation.error as any)?.errors?.[0]?.message ||
        'Invalid payment update';
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    let updatedPayment: any = null;

    try {
      const { data: remUpdated, error: updateError } = await supabase
        .from('project_payments')
        .update({
          ...validation.data,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('owner_id', user.id)
        .select()
        .single();

      if (!updateError && remUpdated) {
        updatedPayment = remUpdated;
      }
    } catch (dbErr) {
      console.warn('[Finance Payments PATCH] Supabase update error:', dbErr);
    }

    // Also update in local store
    const locUpdated = localFinanceStore.updatePayment(id, user.id, validation.data);
    if (!updatedPayment) {
      updatedPayment = locUpdated;
    }

    if (!updatedPayment) {
      return NextResponse.json({ error: 'Payment record not found' }, { status: 404 });
    }

    return NextResponse.json({ payment: updatedPayment });
  } catch (err: any) {
    console.error('[Finance Payments PATCH] Fatal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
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
      return NextResponse.json({ error: 'Payment ID required' }, { status: 400 });
    }

    try {
      await supabase
        .from('project_payments')
        .delete()
        .eq('id', id)
        .eq('owner_id', user.id);
    } catch (delErr) {
      console.warn('[Finance Payments DELETE] Supabase delete error:', delErr);
    }

    // Also delete from local store
    localFinanceStore.deletePayment(id, user.id);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[Finance Payments DELETE] Fatal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

