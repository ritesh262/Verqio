import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { freelanceQuoteChangeRequestSchema } from '@/lib/validations/schemas';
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
      .select('id, project_name, client_name, client_email, currency, share_token, owner_id')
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
      return NextResponse.json({ error: 'Cannot quote an already approved change request' }, { status: 400 });
    }

    // 3. Parse and validate input
    const body = await req.json();
    const parseResult = freelanceQuoteChangeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { additional_price, additional_days, message } = parseResult.data;
    const isRevision = cr.status === 'client_revision_requested';
    const nowStr = new Date().toISOString();

    // 4. Update Change Request record
    const { error: updateError } = await supabase
      .from('change_requests')
      .update({
        additional_price,
        additional_days,
        freelancer_message: message || null,
        status: 'sent',
        updated_at: nowStr,
      })
      .eq('id', cr.id);

    if (updateError) {
      console.error('Error updating CR quote:', updateError);
      return NextResponse.json({ error: 'Failed to send quote' }, { status: 500 });
    }

    // Touch project updated_at so client/freelancer Realtime listeners receive project WAL update
    await supabase.from('projects').update({ updated_at: nowStr }).eq('id', project.id);

    // 5. Record in change_request_negotiations
    await supabase.from('change_request_negotiations').insert({
      change_request_id: cr.id,
      actor: 'freelancer',
      action: isRevision ? 'freelancer_revised' : 'freelancer_proposed',
      proposed_price: additional_price,
      proposed_days: additional_days,
      message: message || '',
    });

    // 6. Record activity event
    await supabase.from('activity_events').insert({
      project_id: project.id,
      event_type: isRevision ? 'change_request_revised' : 'change_request_quoted',
      actor_type: 'freelancer',
      actor_id: user.id,
      metadata: {
        request_number: cr.request_number,
        additional_price,
        additional_days,
        message: message || '',
        status: 'sent',
      },
    });

    // Automatically resolve outstanding notifications associated with this Change Request
    await resolveNotificationsForChangeRequest(
      supabase,
      project.id,
      cr.request_number,
      cr.id,
      isRevision ? 'freelancer_revised' : 'freelancer_quoted'
    );

    // 7. Dispatch notification via central engine if client email exists
    if (project.client_email) {
      const appUrl = getBaseUrlFromRequest(req);
      const eventId = `cr_quote_${cr.id}_${Date.now()}`;

      try {
        await dispatchActivityNotification({
          eventId,
          projectId: project.id,
          eventType: 'change_request_quoted',
          metadata: {
            request_number: cr.request_number,
            additional_price,
            additional_days,
            message: message || '',
            client_name: project.client_name,
            client_email: project.client_email,
            share_token: project.share_token,
            appUrl,
          },
        });
      } catch (notifyErr) {
        console.error('CR quote email dispatch error:', notifyErr);
      }
    }

    return NextResponse.json({
      success: true,
      status: 'sent',
      additional_price,
      additional_days,
      freelancer_message: message,
    });
  } catch (err: any) {
    console.error('Freelancer quote error:', err);
    return NextResponse.json({ error: 'Failed to submit proposal' }, { status: 500 });
  }
}
