import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { updateProjectSchema } from '@/lib/validations/schemas';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { calculateProjectFinancials } from '@/lib/financials';
import { resolveNotificationsForScope } from '@/lib/notifications/resolution';
import { getBaseUrlFromRequest } from '@/lib/url';
import { isDateInPast } from '@/lib/date';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch project with strict RLS enforcement
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Fetch deliverables and included items
    const { data: scopeItems } = await supabase
      .from('scope_items')
      .select('*')
      .eq('project_id', id)
      .order('sort_order', { ascending: true });

    const deliverables = (scopeItems || [])
      .filter((item) => item.type === 'deliverable')
      .map((item) => item.description);

    const included = (scopeItems || [])
      .filter((item) => item.type === 'included')
      .map((item) => item.description);

    // Fetch exclusions
    const { data: scopeExclusions } = await supabase
      .from('scope_exclusions')
      .select('*')
      .eq('project_id', id)
      .order('sort_order', { ascending: true });

    const excluded = (scopeExclusions || []).map((item) => item.description);

    // Fetch change requests
    const { data: changeRequests } = await supabase
      .from('change_requests')
      .select('*')
      .eq('project_id', id)
      .order('request_number', { ascending: true });

    const crIds = (changeRequests || []).map((cr) => cr.id);
    let allNegotiations: any[] = [];
    if (crIds.length > 0) {
      const { data: negs } = await supabase
        .from('change_request_negotiations')
        .select('*')
        .in('change_request_id', crIds)
        .order('created_at', { ascending: true });
      allNegotiations = negs || [];
    }

    const hydratedCRs = (changeRequests || []).map((cr) => ({
      ...cr,
      additional_price: Number(cr.additional_price || 0),
      additional_days: Number(cr.additional_days || 0),
      negotiations: allNegotiations.filter((n) => n.change_request_id === cr.id),
    }));

    // Fetch activity events
    const { data: activities } = await supabase
      .from('activity_events')
      .select('*')
      .eq('project_id', id)
      .order('created_at', { ascending: false });

    const financials = calculateProjectFinancials(project.price, hydratedCRs);

    return NextResponse.json({
      project: {
        ...project,
        price: financials.originalValue,
        deliverables,
        included,
        excluded,
        change_requests: hydratedCRs,
        activities: activities || [],
        approved_changes_total: financials.approvedChangesTotal,
        pending_changes_total: financials.pendingChangesTotal,
        total_value: financials.confirmedValue,
        confirmed_value: financials.confirmedValue,
        potential_value: financials.potentialValue,
      },
    });
  } catch (err: any) {
    console.error('Project GET error:', err);
    return NextResponse.json({ error: 'Failed to retrieve project details' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parseResult = updateProjectSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const {
      deliverables,
      included,
      excluded,
      resend,
      name,
      project_name,
      ...otherFields
    } = parseResult.data;

    // Fetch existing project to verify ownership (via RLS) and get current token & client details
    const { data: existingProject, error: fetchErr } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existingProject) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    if (
      otherFields.deadline &&
      otherFields.deadline !== existingProject.deadline &&
      isDateInPast(otherFields.deadline)
    ) {
      return NextResponse.json(
        { error: 'Target deadline cannot be set to a date in the past. Please select today or a future date.' },
        { status: 400 }
      );
    }

    // 🔒 BUSINESS RULE & SECURITY ENFORCEMENT:
    // If the project scope is already approved, the agreed baseline is permanently locked.
    // Freelancers cannot modify deliverables, exclusions, price, revisions, rate, or reset scope status.
    // Any extra tasks must be requested via Change Requests.
    if (
      existingProject.scope_status === 'scope_approved' ||
      existingProject.status === 'scope_approved' ||
      existingProject.status === 'completed'
    ) {
      return NextResponse.json(
        {
          error:
            'This project scope has already been approved and locked. Modifications to the agreed baseline are not permitted. Please use Change Requests for additional work.',
          code: 'SCOPE_LOCKED',
        },
        { status: 403 }
      );
    }

    // Build clean database payload (strictly matching public.projects columns)
    const resolvedName = project_name || name;
    const updatePayload: Record<string, any> = {
      ...otherFields,
      updated_at: new Date().toISOString(),
    };

    if (resolvedName !== undefined) {
      updatePayload.project_name = resolvedName;
    }

    if (updatePayload.deadline !== undefined) {
      updatePayload.deadline = updatePayload.deadline || null;
    }

    if (resend) {
      // Transition back to pending approval when revised scope is resent to client
      updatePayload.scope_status = 'pending';
      updatePayload.status = 'pending_approval';
    }

    // 1. Update Project Table
    const { error: updateError } = await supabase
      .from('projects')
      .update(updatePayload)
      .eq('id', id);

    if (updateError) {
      console.error('Failed to update project fields:', updateError);
      return NextResponse.json(
        { error: updateError.message || 'Failed to update project' },
        { status: 500 }
      );
    }

    // 2. Update Deliverables & Included items if supplied
    if (deliverables !== undefined || included !== undefined) {
      // Remove previous scope items
      await supabase.from('scope_items').delete().eq('project_id', id);

      const itemsToInsert: Array<{
        project_id: string;
        type: 'deliverable' | 'included';
        description: string;
        sort_order: number;
      }> = [];

      if (deliverables) {
        deliverables.forEach((item, idx) => {
          if (item.trim()) {
            itemsToInsert.push({
              project_id: id,
              type: 'deliverable',
              description: item.trim(),
              sort_order: idx,
            });
          }
        });
      }

      if (included) {
        included.forEach((item, idx) => {
          if (item.trim()) {
            itemsToInsert.push({
              project_id: id,
              type: 'included',
              description: item.trim(),
              sort_order: idx,
            });
          }
        });
      }

      if (itemsToInsert.length > 0) {
        const { error: itemsErr } = await supabase.from('scope_items').insert(itemsToInsert);
        if (itemsErr) {
          console.error('Failed to insert revised scope items:', itemsErr);
        }
      }
    }

    // 3. Update Excluded items if supplied
    if (excluded !== undefined) {
      await supabase.from('scope_exclusions').delete().eq('project_id', id);

      const exclusionsToInsert = excluded
        .filter((item) => item.trim().length > 0)
        .map((item, idx) => ({
          project_id: id,
          description: item.trim(),
          sort_order: idx,
        }));

      if (exclusionsToInsert.length > 0) {
        const { error: excErr } = await supabase.from('scope_exclusions').insert(exclusionsToInsert);
        if (excErr) {
          console.error('Failed to insert revised scope exclusions:', excErr);
        }
      }
    }

    // 4. Log Activity Event
    if (resend) {
      await supabase.from('activity_events').insert({
        project_id: id,
        event_type: 'scope_sent',
        actor_type: 'freelancer',
        actor_id: user.id,
        metadata: {
          action: 'scope_revised_and_resent',
          price: otherFields.price || existingProject.price,
          share_token: existingProject.share_token,
        },
      });

      // Trigger notification to client if client_email is present
      const targetEmail = otherFields.client_email || existingProject.client_email;
      if (targetEmail) {
        try {
          const appUrl = getBaseUrlFromRequest(req);
          const eventId = `project_resend_scope_sent_${id}_${Date.now()}`;
          const currency = existingProject.currency || 'USD';
          const price = otherFields.price || existingProject.price;

          await dispatchActivityNotification({
            eventId,
            projectId: id,
            eventType: 'scope_sent',
            metadata: {
              client_name: otherFields.client_name || existingProject.client_name,
              client_email: targetEmail,
              projectName: resolvedName || existingProject.project_name,
              price,
              currency,
              share_token: existingProject.share_token,
              appUrl,
            },
          });
        } catch (mailErr) {
          console.error('Failed to trigger email on resend:', mailErr);
        }
      }
    } else {
      await supabase.from('activity_events').insert({
        project_id: id,
        event_type: 'scope_updated',
        actor_type: 'freelancer',
        actor_id: user.id,
        metadata: {
          action: 'scope_details_edited',
        },
      });
    }

    // Automatically resolve outstanding scope decline/revision notifications
    await resolveNotificationsForScope(
      supabase,
      id,
      resend ? 'scope_revised_and_resent' : 'scope_details_edited'
    );

    return NextResponse.json({ success: true, resent: Boolean(resend) });
  } catch (err: any) {
    console.error('Project PUT unhandled error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to update project' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Strict RLS deletion
    const { error: deleteError } = await supabase
      .from('projects')
      .delete()
      .eq('id', id);

    if (deleteError) {
      console.error('Project delete error:', deleteError);
      return NextResponse.json(
        { error: deleteError.message || 'Failed to delete project' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Project DELETE error:', err);
    return NextResponse.json({ error: 'Failed to delete project' }, { status: 500 });
  }
}
