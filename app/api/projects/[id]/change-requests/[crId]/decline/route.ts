import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { freelanceDeclineChangeRequestSchema } from '@/lib/validations/schemas';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { resolveNotificationsForChangeRequest } from '@/lib/notifications/resolution';
import { getBaseUrlFromRequest } from '@/lib/url';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; crId: string }> }
) {
  try {
    const { id: projectId, crId } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 1. Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, project_name, client_name, client_email, owner_id')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // 2. Resolve Change Request
    const { data: cr, error: crError } = await supabase
      .from('change_requests')
      .select('*')
      .eq('id', crId)
      .eq('project_id', projectId)
      .single();

    if (crError || !cr) {
      return NextResponse.json({ error: 'Change request not found' }, { status: 404 });
    }

    if (cr.status === 'approved') {
      return NextResponse.json({ error: 'Cannot decline an already approved change request' }, { status: 400 });
    }

    if (cr.status === 'declined') {
      return NextResponse.json({ error: 'This change request is already declined' }, { status: 400 });
    }

    // 3. Parse and validate input
    const body = await req.json();
    const parseResult = freelanceDeclineChangeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { reason } = parseResult.data;
    const nowStr = new Date().toISOString();

    // 4. Update Change Request record
    const { error: updateError } = await supabase
      .from('change_requests')
      .update({
        status: 'declined',
        declined_by: 'freelancer',
        decline_reason: reason,
        updated_at: nowStr,
      })
      .eq('id', cr.id);

    if (updateError) {
      console.error('Error declining change request by freelancer:', updateError);
      return NextResponse.json({ error: 'Failed to decline change request' }, { status: 500 });
    }

    // Touch project updated_at so client/freelancer Realtime listeners receive project WAL update
    await supabase.from('projects').update({ updated_at: nowStr }).eq('id', project.id);

    // 5. Record in change_request_negotiations
    await supabase.from('change_request_negotiations').insert({
      change_request_id: cr.id,
      actor: 'freelancer',
      action: 'freelancer_declined',
      proposed_price: cr.additional_price || 0,
      proposed_days: cr.additional_days || 0,
      message: reason,
    });

    // 6. Record activity event
    await supabase.from('activity_events').insert({
      project_id: project.id,
      event_type: 'change_request_declined',
      actor_type: 'freelancer',
      actor_id: user.id,
      metadata: {
        request_number: cr.request_number,
        declined_by: 'freelancer',
        reason,
        status: 'declined',
      },
    });

    // Automatically resolve outstanding notifications associated with this Change Request
    await resolveNotificationsForChangeRequest(
      supabase,
      project.id,
      cr.request_number,
      cr.id,
      'freelancer_declined'
    );

    // 7. Dispatch notification via central engine if client email exists
    if (project.client_email) {
      const appUrl = getBaseUrlFromRequest(req);
      const eventId = `cr_declined_${cr.id}_${Date.now()}`;

      try {
        await dispatchActivityNotification({
          eventId,
          projectId: project.id,
          eventType: 'change_request_declined',
          metadata: {
            request_number: cr.request_number,
            decline_reason: reason,
            client_name: project.client_name,
            client_email: project.client_email,
            appUrl,
          },
        });
      } catch (notifyErr) {
        console.error('CR decline notification dispatch error:', notifyErr);
      }
    }

    return NextResponse.json({
      success: true,
      status: 'declined',
      declined_by: 'freelancer',
      decline_reason: reason,
    });
  } catch (err: any) {
    console.error('Freelancer decline error:', err);
    return NextResponse.json({ error: 'Failed to decline change request' }, { status: 500 });
  }
}
