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
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const reason = body?.reason ? String(body.reason).trim() : null;

    const { data: request, error: fetchError } = await supabase
      .from('project_requests')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !request) {
      return NextResponse.json({ error: 'Project request not found' }, { status: 404 });
    }

    if (request.freelancer_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Idempotency: if already declined
    if (request.status === 'declined') {
      return NextResponse.json({ success: true, request, already_declined: true });
    }

    const { data: updatedRequest, error: updateError } = await supabase
      .from('project_requests')
      .update({
        status: 'declined',
        decline_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updatedRequest) {
      console.error('Database update error on decline request:', updateError);
      return NextResponse.json(
        { error: 'Unable to decline request in database. Please try again.' },
        { status: 500 }
      );
    }

    // Dispatches activity event & notification with failure isolation
    void (async () => {
      try {
        await supabase.from('activity_events').insert({
          project_id: null,
          event_type: 'project_request_declined',
          actor_type: 'freelancer',
          actor_id: user.id,
          metadata: {
            request_id: id,
            title: request.title,
            client_name: request.client_name,
            client_email: request.client_email,
            reason,
          },
        });
      } catch {
        // Isolation
      }

      try {
        await dispatchActivityNotification({
          eventId: `project_request_declined_${id}`,
          projectId: id,
          eventType: 'project_request_declined' as any,
          metadata: {
            request_id: id,
            title: request.title,
            client_name: request.client_name,
            client_email: request.client_email,
            reason,
          },
        });
      } catch {
        // Isolation
      }
    })();

    return NextResponse.json({ success: true, request: updatedRequest });
  } catch (err: any) {
    console.error('Project request decline error:', err);
    return NextResponse.json({ error: 'Failed to decline project request' }, { status: 500 });
  }
}
