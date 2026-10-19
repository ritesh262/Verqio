import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createProjectSchema } from '@/lib/validations/schemas';
import { checkProjectCreationLimit } from '@/lib/limits';
import { projectCreationRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { calculateProjectFinancials } from '@/lib/financials';
import { getBaseUrlFromRequest } from '@/lib/url';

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
    const statusParam = searchParams.get('status');
    const isCompletedFilter = statusParam === 'completed';

    // Query projects with status filter
    let query = supabase
      .from('projects')
      .select(`
        *,
        change_requests (
          id,
          request_number,
          title,
          additional_price,
          status
        )
      `);

    if (isCompletedFilter) {
      query = query.eq('status', 'completed').order('completed_at', { ascending: false, nullsFirst: false });
    } else {
      query = query.neq('status', 'completed').order('created_at', { ascending: false });
    }

    const { data: projects, error: projectsError } = await query;

    if (projectsError) {
      console.error('Error fetching projects:', projectsError);
      return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 });
    }

    // Get completed count and active count for dashboard pills & navigation
    const { count: completedCount } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed');

    const { count: activeCount } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'completed');

    const formattedProjects = (projects || []).map((p) => {
      const crs = p.change_requests || [];
      const financials = calculateProjectFinancials(p.price, crs);

      const { change_requests, ...projectData } = p;
      return {
        ...projectData,
        price: financials.originalValue,
        change_requests: crs,
        change_count: crs.length,
        approved_changes_total: financials.approvedChangesTotal,
        pending_changes_total: financials.pendingChangesTotal,
        total_value: financials.confirmedValue,
        confirmed_value: financials.confirmedValue,
        potential_value: financials.potentialValue,
      };
    });

    return NextResponse.json({
      projects: formattedProjects,
      completed_count: completedCount || 0,
      active_count: activeCount || 0,
    });
  } catch (err: any) {
    console.error('Projects GET error:', err);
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
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Rate Limiting
    const rateLimit = await checkRateLimit(projectCreationRatelimit(), user.id);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many project creation requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    // Free vs Pro Plan Limits Check
    const planCheck = await checkProjectCreationLimit(supabase, user.id);
    if (!planCheck.allowed) {
      return NextResponse.json(
        { error: planCheck.message, code: 'PLAN_LIMIT_REACHED' },
        { status: 403 }
      );
    }

    // Input Validation
    const body = await req.json();
    const parseResult = createProjectSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const {
      name,
      client_name,
      client_email,
      description,
      price,
      currency,
      deadline,
      revision_rounds,
      additional_rate,
      deliverables,
      included,
      excluded,
    } = parseResult.data;

    const shareToken = `sc_${crypto.randomBytes(16).toString('hex')}`;

    // 1. Insert Project
    const { data: newProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        owner_id: user.id,
        project_name: name,
        client_name,
        client_email: client_email || '',
        description: description || '',
        price,
        currency,
        deadline: deadline || null,
        status: 'pending_approval',
        scope_status: 'pending',
        revision_rounds,
        revision_requests_used: 0,
        priority: body.priority && ['standard', 'high', 'urgent'].includes(body.priority) ? body.priority : 'standard',
        additional_rate,
        share_token: shareToken,
      })
      .select()
      .single();

    if (insertError || !newProject) {
      console.error('Error inserting project:', insertError);
      return NextResponse.json({ error: 'Failed to create project' }, { status: 500 });
    }

    const projectId = newProject.id;

    // 2. Insert Scope Items (Deliverables & Included)
    const scopeItemsToInsert: Array<{
      project_id: string;
      type: 'deliverable' | 'included';
      description: string;
      sort_order: number;
    }> = [];

    deliverables.forEach((item, idx) => {
      scopeItemsToInsert.push({
        project_id: projectId,
        type: 'deliverable',
        description: item,
        sort_order: idx,
      });
    });

    included.forEach((item, idx) => {
      scopeItemsToInsert.push({
        project_id: projectId,
        type: 'included',
        description: item,
        sort_order: idx,
      });
    });

    if (scopeItemsToInsert.length > 0) {
      const { error: itemsError } = await supabase.from('scope_items').insert(scopeItemsToInsert);
      if (itemsError) {
        console.error('Error inserting scope items:', itemsError);
      }
    }

    // 3. Insert Scope Exclusions
    if (excluded.length > 0) {
      const exclusionsToInsert = excluded.map((item, idx) => ({
        project_id: projectId,
        description: item,
        sort_order: idx,
      }));
      const { error: excError } = await supabase.from('scope_exclusions').insert(exclusionsToInsert);
      if (excError) {
        console.error('Error inserting exclusions:', excError);
      }
    }

    // 4. Create Activity Events
    await supabase.from('activity_events').insert([
      {
        project_id: projectId,
        event_type: 'project_created',
        actor_type: 'freelancer',
        actor_id: user.id,
        metadata: { client_name, price, currency },
      },
      {
        project_id: projectId,
        event_type: 'scope_sent',
        actor_type: 'freelancer',
        actor_id: user.id,
        metadata: { share_token: shareToken },
      },
    ]);

    // 5. Trigger Background Email Notification if client email is provided
    if (client_email) {
      const appUrl = getBaseUrlFromRequest(req);
      const eventId = `project_created_scope_sent_${projectId}_${Date.now()}`;

      try {
        await dispatchActivityNotification({
          eventId,
          projectId,
          eventType: 'scope_sent',
          metadata: {
            client_name,
            client_email,
            projectName: name,
            price,
            currency,
            share_token: shareToken,
            appUrl,
          },
        });
      } catch (e) {
        console.error('Project creation scope_sent dispatch error:', e);
      }
    }

    return NextResponse.json(
      {
        project_id: projectId,
        share_token: shareToken,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Project creation error:', err);
    return NextResponse.json({ error: 'Failed to create project. Please try again.' }, { status: 500 });
  }
}
