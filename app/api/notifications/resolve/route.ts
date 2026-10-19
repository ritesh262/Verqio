import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  resolveNotificationById,
  resolveNotificationsForChangeRequest,
  resolveNotificationsForScope,
  resolveNotificationsForProject,
} from '@/lib/notifications/resolution';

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

    const body = await req.json();
    const { eventId, eventIds, projectId, changeRequestId, requestNumber, type, reason } = body;

    let totalResolved = 0;

    if (eventId) {
      const ok = await resolveNotificationById(supabase, eventId, reason || 'manual');
      if (ok) totalResolved++;
    }

    if (eventIds && Array.isArray(eventIds)) {
      for (const id of eventIds) {
        const ok = await resolveNotificationById(supabase, id, reason || 'manual');
        if (ok) totalResolved++;
      }
    }

    if (projectId) {
      if (type === 'change_request' || changeRequestId || requestNumber !== undefined) {
        const res = await resolveNotificationsForChangeRequest(
          supabase,
          projectId,
          requestNumber,
          changeRequestId,
          reason || 'handled'
        );
        totalResolved += res.resolvedCount;
      } else if (type === 'scope') {
        const res = await resolveNotificationsForScope(supabase, projectId, reason || 'scope_handled');
        totalResolved += res.resolvedCount;
      } else if (type === 'project_completed') {
        const res = await resolveNotificationsForProject(supabase, projectId, reason || 'project_completed');
        totalResolved += res.resolvedCount;
      }
    }

    return NextResponse.json({ success: true, resolvedCount: totalResolved });
  } catch (err: any) {
    console.error('Notification resolve API error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
