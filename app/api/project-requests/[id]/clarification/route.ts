import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const body = await req.json();

    const { data: request, error: fetchError } = await supabase
      .from('project_requests')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !request) {
      return NextResponse.json({ error: 'Project request not found' }, { status: 404 });
    }

    const isFreelancer = user && request.freelancer_id === user.id;
    const isClient =
      (user && request.client_id === user.id) ||
      (user && request.client_email === user.email) ||
      body.client_email === request.client_email;

    if (!isFreelancer && !isClient) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let updatedRequest = null;

    if (isFreelancer && body.message) {
      // Freelancer is requesting clarification
      const clarificationMsg = String(body.message).trim();
      if (clarificationMsg.length === 0 || clarificationMsg.length > 1000) {
        return NextResponse.json({ error: 'Message must be between 1 and 1000 characters' }, { status: 400 });
      }

      const { data, error: updateError } = await supabase
        .from('project_requests')
        .update({
          status: 'clarification_requested',
          clarification_message: clarificationMsg,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError || !data) {
        console.error('Database update error on clarification request:', updateError);
        return NextResponse.json(
          { error: 'Unable to update clarification in database. Please try again.' },
          { status: 500 }
        );
      }

      updatedRequest = data;

      // Notify client
      void dispatchActivityNotification({
        eventId: `project_request_clarify_req_${id}_${updatedRequest.updated_at}`,
        projectId: id,
        eventType: 'project_request_clarification_requested' as any,
        metadata: {
          request_id: id,
          title: request.title,
          message: clarificationMsg,
          client_name: request.client_name,
          client_email: request.client_email,
        },
      }).catch(() => {});
    } else if (body.response) {
      // Client is responding to clarification
      const clientResp = String(body.response).trim();
      if (clientResp.length === 0 || clientResp.length > 2000) {
        return NextResponse.json({ error: 'Response must be between 1 and 2000 characters' }, { status: 400 });
      }

      const { data, error: updateError } = await supabase
        .from('project_requests')
        .update({
          status: 'pending_review',
          client_response: clientResp,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError || !data) {
        console.error('Database update error on clarification response:', updateError);
        return NextResponse.json(
          { error: 'Unable to update clarification in database. Please try again.' },
          { status: 500 }
        );
      }

      updatedRequest = data;

      // Notify freelancer
      void dispatchActivityNotification({
        eventId: `project_request_clarify_resp_${id}_${updatedRequest.updated_at}`,
        projectId: id,
        eventType: 'project_request_clarification_received' as any,
        metadata: {
          request_id: id,
          title: request.title,
          response: clientResp,
          client_name: request.client_name,
          freelancer_id: request.freelancer_id,
        },
      }).catch(() => {});
    } else {
      return NextResponse.json({ error: 'Invalid clarification payload' }, { status: 400 });
    }

    return NextResponse.json({ success: true, request: updatedRequest });
  } catch (err: any) {
    console.error('Project request clarification error:', err);
    return NextResponse.json({ error: 'Failed to update clarification' }, { status: 500 });
  }
}
