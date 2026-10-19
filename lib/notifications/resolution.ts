import { SupabaseClient } from '@supabase/supabase-js';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

/**
 * Action-Based Notification Resolution Subsystem for InScope.
 * Links actionable activity events to underlying domain entities (Change Requests, Scopes, Projects).
 * Automatically resolves notifications when the corresponding user action is completed in the workflow.
 */

export interface NotificationResolutionResult {
  success: boolean;
  resolvedCount: number;
  eventIds: string[];
}

/**
 * Resolves activity_events notifications linked to a specific Change Request.
 * Marks related actionable events (e.g. change_request_created, change_request_revision_requested)
 * as resolved (and read) in their JSONB metadata.
 */
export async function resolveNotificationsForChangeRequest(
  supabase: SupabaseClient,
  projectId: string,
  requestNumber?: number,
  changeRequestId?: string,
  reason: string = 'handled'
): Promise<NotificationResolutionResult> {
  try {
    const db = createAdminSupabaseClient() || supabase;
    const nowIso = new Date().toISOString();

    // 1. Try atomic PostgreSQL RPC if available
    if (projectId && requestNumber !== undefined) {
      try {
        const { data: rpcCount, error: rpcErr } = await db.rpc('resolve_action_notifications', {
          p_project_id: projectId,
          p_request_number: Number(requestNumber),
          p_reason: reason,
        });

        if (!rpcErr && typeof rpcCount === 'number' && rpcCount > 0) {
          return { success: true, resolvedCount: rpcCount, eventIds: [] };
        }
      } catch {
        // Fall back to table updates
      }
    }

    // 2. Direct database update fallback
    const { data: events, error: fetchErr } = await db
      .from('activity_events')
      .select('id, metadata, event_type')
      .eq('project_id', projectId)
      .in('event_type', [
        'change_request_created',
        'change_request_revision_requested',
        'change_request_approved',
        'change_request_declined',
      ]);

    if (fetchErr) {
      console.error('Error fetching activity events for CR resolution:', fetchErr);
      return { success: false, resolvedCount: 0, eventIds: [] };
    }

    if (!events || events.length === 0) {
      return { success: true, resolvedCount: 0, eventIds: [] };
    }

    const resolvedIds: string[] = [];

    for (const evt of events) {
      const meta = evt.metadata || {};
      const evtReqNum = meta.request_number !== undefined ? Number(meta.request_number) : undefined;
      const targetReqNum = requestNumber !== undefined ? Number(requestNumber) : undefined;

      const matchesNum = targetReqNum !== undefined && evtReqNum !== undefined && evtReqNum === targetReqNum;
      const matchesId =
        changeRequestId &&
        (meta.change_request_id === changeRequestId ||
          meta.cr_id === changeRequestId ||
          meta.id === changeRequestId ||
          evt.id === changeRequestId);

      // If specific number/id is provided, match that; otherwise match all CR events for project
      if (matchesNum || matchesId || (requestNumber === undefined && !changeRequestId)) {
        const isAlreadyResolved =
          meta.resolved === true || meta.resolved === 'true' || Boolean(meta.resolved_at);

        if (!isAlreadyResolved) {
          const updatedMeta = {
            ...meta,
            resolved: true,
            resolved_at: nowIso,
            resolved_reason: reason,
            read: true,
            read_at: meta.read_at || nowIso,
          };

          const { error: updateErr } = await db
            .from('activity_events')
            .update({ metadata: updatedMeta })
            .eq('id', evt.id);

          if (updateErr) {
            console.error(`Failed to update activity_event ${evt.id}:`, updateErr);
          } else {
            resolvedIds.push(evt.id);
          }
        }
      }
    }

    return {
      success: true,
      resolvedCount: resolvedIds.length,
      eventIds: resolvedIds,
    };
  } catch (err: any) {
    console.error('Failed to resolve notifications for Change Request:', err);
    return { success: false, resolvedCount: 0, eventIds: [] };
  }
}

/**
 * Resolves activity_events notifications linked to Project Scope revisions.
 * Marks scope_declined and initial scope_viewed events as resolved (and read).
 */
export async function resolveNotificationsForScope(
  supabase: SupabaseClient,
  projectId: string,
  reason: string = 'scope_revised'
): Promise<NotificationResolutionResult> {
  try {
    const db = createAdminSupabaseClient() || supabase;
    const nowIso = new Date().toISOString();

    // 1. Try atomic PostgreSQL RPC if available
    if (projectId) {
      try {
        const { data: rpcCount, error: rpcErr } = await db.rpc('resolve_action_notifications', {
          p_project_id: projectId,
          p_event_type: 'scope',
          p_reason: reason,
        });

        if (!rpcErr && typeof rpcCount === 'number' && rpcCount > 0) {
          return { success: true, resolvedCount: rpcCount, eventIds: [] };
        }
      } catch {
        // Fall back to table updates
      }
    }

    // 2. Direct database update fallback
    const { data: events, error: fetchErr } = await db
      .from('activity_events')
      .select('id, metadata, event_type')
      .eq('project_id', projectId)
      .in('event_type', ['scope_declined', 'scope_viewed']);

    if (fetchErr) {
      console.error('Error fetching scope events for resolution:', fetchErr);
      return { success: false, resolvedCount: 0, eventIds: [] };
    }

    if (!events || events.length === 0) {
      return { success: true, resolvedCount: 0, eventIds: [] };
    }

    const resolvedIds: string[] = [];

    for (const evt of events) {
      const meta = evt.metadata || {};
      const isAlreadyResolved =
        meta.resolved === true || meta.resolved === 'true' || Boolean(meta.resolved_at);

      if (!isAlreadyResolved) {
        const updatedMeta = {
          ...meta,
          resolved: true,
          resolved_at: nowIso,
          resolved_reason: reason,
          read: true,
          read_at: meta.read_at || nowIso,
        };

        const { error: updateErr } = await db
          .from('activity_events')
          .update({ metadata: updatedMeta })
          .eq('id', evt.id);

        if (updateErr) {
          console.error(`Failed to update scope activity_event ${evt.id}:`, updateErr);
        } else {
          resolvedIds.push(evt.id);
        }
      }
    }

    return {
      success: true,
      resolvedCount: resolvedIds.length,
      eventIds: resolvedIds,
    };
  } catch (err: any) {
    console.error('Failed to resolve notifications for Scope:', err);
    return { success: false, resolvedCount: 0, eventIds: [] };
  }
}

/**
 * Resolves all outstanding notifications for a completed project.
 */
export async function resolveNotificationsForProject(
  supabase: SupabaseClient,
  projectId: string,
  reason: string = 'project_completed'
): Promise<NotificationResolutionResult> {
  try {
    const db = createAdminSupabaseClient() || supabase;
    const nowIso = new Date().toISOString();

    // 1. Try atomic PostgreSQL RPC if available
    if (projectId) {
      try {
        const { data: rpcCount, error: rpcErr } = await db.rpc('resolve_action_notifications', {
          p_project_id: projectId,
          p_reason: reason,
        });

        if (!rpcErr && typeof rpcCount === 'number' && rpcCount > 0) {
          return { success: true, resolvedCount: rpcCount, eventIds: [] };
        }
      } catch {
        // Fall back to table updates
      }
    }

    // 2. Direct database update fallback
    const { data: events, error: fetchErr } = await db
      .from('activity_events')
      .select('id, metadata')
      .eq('project_id', projectId);

    if (fetchErr) {
      console.error('Error fetching project events for resolution:', fetchErr);
      return { success: false, resolvedCount: 0, eventIds: [] };
    }

    if (!events || events.length === 0) {
      return { success: true, resolvedCount: 0, eventIds: [] };
    }

    const resolvedIds: string[] = [];

    for (const evt of events) {
      const meta = evt.metadata || {};
      const isAlreadyResolved =
        meta.resolved === true || meta.resolved === 'true' || Boolean(meta.resolved_at);

      if (!isAlreadyResolved) {
        const updatedMeta = {
          ...meta,
          resolved: true,
          resolved_at: nowIso,
          resolved_reason: reason,
          read: true,
          read_at: meta.read_at || nowIso,
        };

        const { error: updateErr } = await db
          .from('activity_events')
          .update({ metadata: updatedMeta })
          .eq('id', evt.id);

        if (updateErr) {
          console.error(`Failed to update project activity_event ${evt.id}:`, updateErr);
        } else {
          resolvedIds.push(evt.id);
        }
      }
    }

    return {
      success: true,
      resolvedCount: resolvedIds.length,
      eventIds: resolvedIds,
    };
  } catch (err: any) {
    console.error('Failed to resolve notifications for Project:', err);
    return { success: false, resolvedCount: 0, eventIds: [] };
  }
}

/**
 * Resolves a specific notification event by ID.
 */
export async function resolveNotificationById(
  supabase: SupabaseClient,
  eventId: string,
  reason: string = 'manual_resolution'
): Promise<boolean> {
  try {
    const db = createAdminSupabaseClient() || supabase;
    const nowIso = new Date().toISOString();

    // 1. Try RPC
    try {
      const { data: rpcCount, error: rpcErr } = await db.rpc('resolve_action_notifications', {
        p_event_ids: [eventId],
        p_reason: reason,
      });
      if (!rpcErr && typeof rpcCount === 'number' && rpcCount > 0) {
        return true;
      }
    } catch {
      // Fallback
    }

    const { data: evt, error: fetchErr } = await db
      .from('activity_events')
      .select('id, metadata')
      .eq('id', eventId)
      .single();

    if (fetchErr || !evt) return false;

    const meta = evt.metadata || {};
    const updatedMeta = {
      ...meta,
      resolved: true,
      resolved_at: nowIso,
      resolved_reason: reason,
      read: true,
      read_at: meta.read_at || nowIso,
    };

    const { error: updateErr } = await db
      .from('activity_events')
      .update({ metadata: updatedMeta })
      .eq('id', eventId);

    if (updateErr) {
      console.error(`Failed to resolve notification ${eventId}:`, updateErr);
      return false;
    }

    return true;
  } catch (err: any) {
    console.error('Failed to resolve notification by ID:', err);
    return false;
  }
}
