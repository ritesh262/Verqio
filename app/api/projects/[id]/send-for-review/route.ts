import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchProjectReviewCommunication } from '@/lib/notifications/communication';
import { getBaseUrlFromRequest } from '@/lib/url';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let userId = 'user-local-1';
    let userFullName = 'Freelancer';
    let userEmail = 'freelancer@verqio.com';

    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      userEmail = user.email || userEmail;
    }

    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();

    if (projErr || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Check linked request in Supabase for client phone / WhatsApp number
    let clientWhatsapp: string | undefined;
    let clientEmail: string = project.client_email || 'client@example.com';
    let clientName: string = project.client_name || 'Client';

    try {
      const { data: reqData } = await supabase
        .from('project_requests')
        .select('whatsapp_number, client_phone, client_email, client_name')
        .eq('project_id', id)
        .maybeSingle();

      if (reqData) {
        clientWhatsapp = reqData.whatsapp_number || reqData.client_phone;
        if (reqData.client_email) clientEmail = reqData.client_email;
        if (reqData.client_name) clientName = reqData.client_name;
      }
    } catch {
      // Non-blocking query
    }

    // Update status to pending_approval / awaiting review
    await supabase
      .from('projects')
      .update({
        status: 'pending_approval',
        scope_status: 'pending',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    // Record activity event
    try {
      await supabase.from('activity_events').insert({
        project_id: id,
        event_type: 'scope_sent',
        actor_type: 'freelancer',
        actor_id: userId,
        metadata: {
          project_name: project.project_name,
          client_name: clientName,
          client_email: clientEmail,
          client_whatsapp: clientWhatsapp,
          sent_at: new Date().toISOString(),
        },
      });
    } catch {
      // Isolation
    }

    // Construct permanent project URL
    const appUrl = getBaseUrlFromRequest(req);
    const projectUrl = `${appUrl}/scope/${project.share_token}`;

    // Dispatch review notifications with failure isolation & authentic status reporting
    const channelStatus = await dispatchProjectReviewCommunication({
      projectId: id,
      projectName: project.project_name,
      clientName,
      clientEmail,
      clientWhatsapp,
      freelancerName: userFullName,
      freelancerEmail: userEmail,
      projectUrl,
      eventType: 'project_ready_for_review',
    });

    return NextResponse.json({
      success: true,
      project_id: id,
      share_token: project.share_token,
      project_url: projectUrl,
      channel_status: channelStatus,
      client: {
        name: clientName,
        email: clientEmail,
        whatsapp: clientWhatsapp || null,
      },
    });
  } catch (err: any) {
    console.error('[SendForReview] Error:', err);
    return NextResponse.json(
      { error: 'Failed to send project for review.' },
      { status: 500 }
    );
  }
}
