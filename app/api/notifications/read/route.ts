import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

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
    const { eventId, eventIds, all } = body;

    const targetIds: string[] = eventIds || (eventId ? [eventId] : []);

    // 1. Attempt atomic PostgreSQL RPC function
    const { data: rpcCount, error: rpcError } = await supabase.rpc('mark_notifications_read', {
      p_event_ids: targetIds.length > 0 ? targetIds : null,
      p_all: !!all,
    });

    if (!rpcError && typeof rpcCount === 'number') {
      return NextResponse.json({ success: true, count: rpcCount });
    }

    // 2. Fallback via database client if RPC is not present
    const dbClient = createAdminSupabaseClient() || supabase;

    // Fetch all project IDs owned by this user
    const { data: projects, error: pError } = await dbClient
      .from('projects')
      .select('id')
      .eq('owner_id', user.id);

    if (pError || !projects || projects.length === 0) {
      return NextResponse.json({ success: true, count: 0 });
    }

    const projectIds = projects.map((p) => p.id);
    const nowIso = new Date().toISOString();

    if (all) {
      // Mark all unread activity events across user's projects as read
      const { data: eventsToUpdate, error: fetchErr } = await dbClient
        .from('activity_events')
        .select('id, metadata')
        .in('project_id', projectIds);

      if (!fetchErr && eventsToUpdate) {
        for (const evt of eventsToUpdate) {
          const currentMeta = evt.metadata || {};
          if (!currentMeta.read) {
            const newMeta = { ...currentMeta, read: true, read_at: nowIso };
            await dbClient
              .from('activity_events')
              .update({ metadata: newMeta })
              .eq('id', evt.id);
          }
        }
      }

      return NextResponse.json({ success: true, count: eventsToUpdate?.length || 0 });
    }

    if (targetIds.length === 0) {
      return NextResponse.json({ error: 'No event ID provided' }, { status: 400 });
    }

    // Fetch matching events to verify ownership and update metadata
    const { data: events, error: fetchErr } = await dbClient
      .from('activity_events')
      .select('id, project_id, metadata')
      .in('id', targetIds)
      .in('project_id', projectIds);

    if (fetchErr || !events) {
      return NextResponse.json({ error: 'Failed to find events' }, { status: 404 });
    }

    for (const evt of events) {
      const currentMeta = evt.metadata || {};
      const newMeta = { ...currentMeta, read: true, read_at: nowIso };
      await dbClient
        .from('activity_events')
        .update({ metadata: newMeta })
        .eq('id', evt.id);
    }

    return NextResponse.json({ success: true, count: events.length });
  } catch (err: any) {
    console.error('Notification mark-as-read error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
