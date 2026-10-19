import type { RealtimeChannel } from '@supabase/supabase-js';

export const REALTIME_SYNC_EVENT = 'project_sync_update';

export interface RealtimeSyncPayload {
  projectId?: string;
  token?: string;
  action: string;
  actor?: 'freelancer' | 'client';
  timestamp: number;
}

/**
 * Broadcast an instantaneous sync event to all peers subscribed to the channel.
 * Uses the existing open WebSocket connection for sub-millisecond propagation.
 */
export function broadcastSync(
  channel: RealtimeChannel | null | undefined,
  payload: {
    projectId?: string;
    token?: string;
    action: string;
    actor?: 'freelancer' | 'client';
  }
) {
  if (!channel) return;

  try {
    const fullPayload: RealtimeSyncPayload = {
      ...payload,
      timestamp: Date.now(),
    };

    if (process.env.NODE_ENV === 'development') {
      console.log('[Realtime] Broadcasting event:', fullPayload.action, fullPayload);
    }

    channel.send({
      type: 'broadcast',
      event: REALTIME_SYNC_EVENT,
      payload: fullPayload,
    });
  } catch (err) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[Realtime] Failed to broadcast sync event:', err);
    }
  }
}
