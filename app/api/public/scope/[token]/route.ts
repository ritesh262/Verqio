import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { publicViewRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { tokenParamSchema } from '@/lib/validations/schemas';
import { calculateProjectFinancials } from '@/lib/financials';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    // Validate token format
    const tokenCheck = tokenParamSchema.safeParse(token);
    if (!tokenCheck.success) {
      return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
    }

    // Rate Limiting by IP
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicViewRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429 }
      );
    }

    let supabase: any = createAdminSupabaseClient();
    if (!supabase) {
      supabase = await createServerSupabaseClient();
    }

    // Call PostgreSQL RPC function which safely extracts public client information
    const { data: scopeData, error: rpcError } = await supabase.rpc('get_public_scope_by_token', {
      p_token: token,
    });

    // Lookup project row to check previous view state and associate change requests/activities
    const { data: projectRow } = await supabase
      .from('projects')
      .select('id, completed_at, owner_id, scope_viewed_at')
      .eq('share_token', token)
      .single();

    const wasAlreadyViewed = !!projectRow?.scope_viewed_at;

    let projectInfo = scopeData;

    if (rpcError || !scopeData) {
      if (!projectRow) {
        return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
      }

      // Fallback query if RPC not present
      const { data: project, error: pError } = await supabase
        .from('projects')
        .select(`
          project_name,
          client_name,
          client_email,
          currency,
          price,
          deadline,
          status,
          scope_status,
          revision_rounds,
          revision_requests_used,
          priority,
          additional_rate,
          approved_at,
          approved_by_name,
          declined_at,
          declined_by_name,
          decline_reason,
          completed_at,
          scope_viewed_at,
          owner_id,
          id
        `)
        .eq('share_token', token)
        .single();

      if (pError || !project) {
        if (pError && pError.code !== 'PGRST116') {
          console.error('Public scope fallback query error:', pError);
        }
        return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
      }

      let fallbackViewedAt = project.scope_viewed_at;
      if (!fallbackViewedAt) {
        fallbackViewedAt = new Date().toISOString();
        await supabase
          .from('projects')
          .update({ scope_viewed_at: fallbackViewedAt })
          .eq('id', project.id)
          .is('scope_viewed_at', null);
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, email')
        .eq('id', project.owner_id)
        .single();

      const { data: items } = await supabase
        .from('scope_items')
        .select('description, type')
        .eq('project_id', project.id)
        .order('sort_order', { ascending: true });

      const deliverables = (items || []).filter((i: any) => i.type === 'deliverable').map((i: any) => i.description);
      const included = (items || []).filter((i: any) => i.type === 'included').map((i: any) => i.description);

      const { data: exclusions } = await supabase
        .from('scope_exclusions')
        .select('description')
        .eq('project_id', project.id)
        .order('sort_order', { ascending: true });

      const excluded = (exclusions || []).map((e: any) => e.description);

      // Compute approved changes sum for fallback
      const { data: approvedCRs } = await supabase
        .from('change_requests')
        .select('additional_price')
        .eq('project_id', project.id)
        .eq('status', 'approved');

      const approvedChangesTotal = (approvedCRs || []).reduce(
        (sum: number, item: any) => sum + Number(item.additional_price || 0),
        0
      );

      projectInfo = {
        id: project.id,
        freelancer_id: project.owner_id || projectRow?.owner_id || '',
        project_name: project.project_name,
        client_name: project.client_name,
        client_email: project.client_email,
        client_phone: (project as any).client_phone || null,
        freelancer_name: profile?.full_name || 'Freelancer',
        freelancer_email: profile?.email || '',
        currency: project.currency,
        price: Number(project.price),
        total_value: Number(project.price) + approvedChangesTotal,
        approved_changes_total: approvedChangesTotal,
        deadline: project.deadline,
        status: project.status,
        scope_status: project.scope_status,
        revision_rounds: project.revision_rounds,
        revision_requests_used: project.revision_requests_used || 0,
        priority: project.priority || 'standard',
        additional_rate: Number(project.additional_rate),
        approved_at: project.approved_at,
        approved_by_name: project.approved_by_name,
        declined_at: project.declined_at,
        declined_by_name: project.declined_by_name,
        decline_reason: project.decline_reason,
        completed_at: project.completed_at,
        scope_viewed_at: project.scope_viewed_at || fallbackViewedAt || null,
        deliverables,
        included,
        excluded,
      };
    }

    const effectiveProjectId = scopeData?.id || projectRow?.id || projectInfo?.id;

    // Attach Change Requests with Negotiation History & Activity Events
    let changeRequests: any[] = [];
    let activities: any[] = [];

    if (effectiveProjectId) {
      const { data: crList } = await supabase
        .from('change_requests')
        .select('id, request_number, title, description, additional_price, additional_days, status, requested_by, declined_by, decline_reason, freelancer_message, client_message, share_token, approved_at, created_at')
        .eq('project_id', effectiveProjectId)
        .order('request_number', { ascending: true });

      const crIds = (crList || []).map((cr: any) => cr.id);
      let allNegotiations: any[] = [];
      if (crIds.length > 0) {
        const { data: negs } = await supabase
          .from('change_request_negotiations')
          .select('*')
          .in('change_request_id', crIds)
          .order('created_at', { ascending: true });
        allNegotiations = negs || [];
      }

      changeRequests = (crList || []).map((cr: any) => ({
        id: cr.id,
        request_number: cr.request_number,
        title: cr.title,
        description: cr.description,
        additional_price: Number(cr.additional_price || 0),
        additional_days: Number(cr.additional_days || 0),
        status: cr.status,
        requested_by: cr.requested_by || 'freelancer',
        declined_by: cr.declined_by || null,
        decline_reason: cr.decline_reason || null,
        freelancer_message: cr.freelancer_message || null,
        client_message: cr.client_message || null,
        share_token: cr.share_token,
        approved_at: cr.approved_at,
        created_at: cr.created_at,
        negotiations: allNegotiations.filter((n: any) => n.change_request_id === cr.id),
      }));

      const { data: actList } = await supabase
        .from('activity_events')
        .select('id, event_type, actor_type, actor_id, metadata, created_at')
        .eq('project_id', effectiveProjectId)
        .order('created_at', { ascending: false });

      activities = (actList || []).filter((a: any) => a.event_type !== 'scope_viewed');
    }

    const financials = calculateProjectFinancials(projectInfo?.price || 0, changeRequests);

    const payload = {
      ...projectInfo,
      id: effectiveProjectId,
      share_token: token,
      price: financials.originalValue,
      approved_changes_total: financials.approvedChangesTotal,
      pending_changes_total: financials.pendingChangesTotal,
      total_value: financials.confirmedValue,
      confirmed_value: financials.confirmedValue,
      potential_value: financials.potentialValue,
      completed_at: projectInfo?.completed_at || projectRow?.completed_at || null,
      scope_viewed_at: projectInfo?.scope_viewed_at || null,
      change_requests: changeRequests,
      activities: activities,
    };

    // Dispatch scope_viewed notification ONLY if this request genuinely recorded the first view
    if (!wasAlreadyViewed && effectiveProjectId && projectInfo?.scope_viewed_at) {
      dispatchActivityNotification({
        eventId: `scope_viewed_${effectiveProjectId}`,
        projectId: effectiveProjectId,
        eventType: 'scope_viewed',
        metadata: {
          client_name: projectInfo.client_name || 'Client',
          viewed_at: projectInfo.scope_viewed_at,
        },
      }).catch((e) => console.error('Scope viewed notification error:', e));
    }

    return NextResponse.json({
      scope: payload,
      project: payload,
    });
  } catch (err: any) {
    console.error('Public scope GET error:', err);
    return NextResponse.json({ error: 'Failed to retrieve scope' }, { status: 500 });
  }
}
