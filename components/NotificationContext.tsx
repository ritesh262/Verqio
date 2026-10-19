'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import {
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeNotificationPreferences,
  shouldShowInAppNotification,
} from '@/lib/notifications/preferences';

export interface InScopeNotification {
  id: string;
  projectId: string;
  projectName: string;
  clientName: string;
  currency: string;
  eventType: string;
  actorType: string;
  title: string;
  description: string;
  targetUrl: string;
  timestamp: string;
  isRead: boolean;
  isResolved: boolean;
  isActionable: boolean;
  resolvedAt?: string;
  resolvedReason?: string;
  themeClass: 'is-emerald' | 'is-amber' | 'is-rose' | 'is-sky' | 'is-neutral';
}

interface NotificationContextValue {
  notifications: InScopeNotification[];
  unreadCount: number;
  outstandingCount: number;
  loading: boolean;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  resolveNotification: (id: string, reason?: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  outstandingCount: 0,
  loading: true,
  markAsRead: () => {},
  markAllAsRead: () => {},
  resolveNotification: async () => {},
  refreshNotifications: async () => {},
});

function getCurrencySymbol(curr?: string): string {
  if (!curr) return '$';
  const c = SUPPORTED_CURRENCIES[curr as SupportedCurrency];
  return c ? c.symbol : '$';
}

interface ProjectInfo {
  id: string;
  project_name: string;
  client_name: string;
  currency: string;
  status?: string;
  scope_status?: string;
}

interface ChangeRequestInfo {
  id: string;
  project_id: string;
  request_number: number;
  status: string;
}

export function NotificationProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [rawEvents, setRawEvents] = useState<any[]>([]);
  const [projectsMap, setProjectsMap] = useState<Map<string, ProjectInfo>>(new Map());
  const [crMap, setCrMap] = useState<Map<string, ChangeRequestInfo>>(new Map());
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(new Set());
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);

  const storageKey = userId ? `inscope_read_notifs_${userId}` : 'inscope_read_notifs_default';

  // Load read notifications from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setReadIds(new Set(parsed));
        }
      }
    } catch {
      // Ignore localStorage errors
    }
  }, [storageKey]);

  const saveReadIds = useCallback(
    (newSet: Set<string>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(newSet)));
      } catch {
        // Ignore localStorage errors
      }
    },
    [storageKey]
  );

  // Fetch notifications and user preferences
  const fetchNotificationsData = useCallback(async () => {
    try {
      // 0. Fetch user notification preferences if logged in
      if (userId) {
        const { data: profData } = await supabase
          .from('profiles')
          .select('notification_preferences')
          .eq('id', userId)
          .maybeSingle();

        if (profData?.notification_preferences) {
          setPreferences(normalizeNotificationPreferences(profData.notification_preferences));
        }
      }

      // 1. Fetch user projects (RLS ensures user can only see own projects)
      const { data: userProjects, error: projError } = await supabase
        .from('projects')
        .select('id, project_name, client_name, currency, status, scope_status')
        .order('created_at', { ascending: false });

      if (projError || !userProjects) return;

      const pMap = new Map<string, ProjectInfo>();
      userProjects.forEach((p) => pMap.set(p.id, p));
      setProjectsMap(pMap);

      if (pMap.size === 0) {
        setRawEvents([]);
        return;
      }

      const projectIds = Array.from(pMap.keys());

      // 2. Fetch change requests across these projects in parallel
      const crPromise = supabase
        .from('change_requests')
        .select('id, project_id, request_number, status')
        .in('project_id', projectIds);

      // 3. Fetch meaningful activity events across these projects in parallel
      const eventsPromise = supabase
        .from('activity_events')
        .select('*')
        .in('event_type', [
          'change_request_created',
          'change_request_approved',
          'change_request_declined',
          'change_request_revision_requested',
          'change_request_quoted',
          'scope_approved',
          'scope_declined',
          'scope_viewed',
          'scope_sent',
          'project_created',
          'project_completed',
          'payment_received',
          'payment_scheduled',
          'expense_added',
          'project_request_submitted',
          'project_request_accepted',
          'project_request_declined',
          'project_request_clarification_requested',
          'project_request_clarification_received',
        ])
        .order('created_at', { ascending: false })
        .limit(80);

      const [crResult, eventsResult] = await Promise.all([crPromise, eventsPromise]);

      if (crResult.data) {
        const newCrMap = new Map<string, ChangeRequestInfo>();
        crResult.data.forEach((cr: any) => {
          newCrMap.set(`${cr.project_id}_${cr.request_number}`, cr);
          newCrMap.set(cr.id, cr);
        });
        setCrMap(newCrMap);
      }

      if (eventsResult.error || !eventsResult.data) return;

      setRawEvents(eventsResult.data);

      // Hydrate read and resolved state from database metadata
      const dbReadIds = new Set<string>();
      const dbResolvedIds = new Set<string>();
      eventsResult.data.forEach((evt) => {
        if (evt.metadata?.read === true || evt.metadata?.read_at) {
          dbReadIds.add(evt.id);
        }
        if (evt.metadata?.resolved === true || evt.metadata?.resolved_at) {
          dbResolvedIds.add(evt.id);
        }
      });

      if (dbResolvedIds.size > 0) {
        setResolvedIds((prev) => {
          let hasNew = false;
          dbResolvedIds.forEach((id) => {
            if (!prev.has(id)) hasNew = true;
          });
          if (!hasNew) return prev;
          return new Set([...Array.from(prev), ...Array.from(dbResolvedIds)]);
        });
      }

      if (dbReadIds.size > 0) {
        setReadIds((prev) => {
          let hasNew = false;
          dbReadIds.forEach((id) => {
            if (!prev.has(id)) hasNew = true;
          });
          if (!hasNew) return prev;
          const merged = new Set([...Array.from(prev), ...Array.from(dbReadIds)]);
          saveReadIds(merged);
          return merged;
        });
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [supabase, userId, saveReadIds]);

  useEffect(() => {
    fetchNotificationsData();

    if (!userId) return;

    let disposed = false;
    const channelTopic = 'freelancer:notifications-feed';

    // Defensive cleanup: remove any existing channel with this topic before creating a new one
    try {
      const existingChannels = supabase.getChannels?.() || [];
      const duplicate = existingChannels.find(
        (c: any) => c.topic === channelTopic || c.topic === `realtime:${channelTopic}`
      );
      if (duplicate) {
        void supabase.removeChannel(duplicate);
      }
    } catch {
      // Ignore
    }

    const channel = supabase
      .channel(channelTopic)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_events' },
        () => {
          if (disposed) return;
          fetchNotificationsData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'change_requests' },
        () => {
          if (disposed) return;
          fetchNotificationsData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        () => {
          if (disposed) return;
          fetchNotificationsData();
        }
      );

    void channel.subscribe();

    return () => {
      disposed = true;
      try {
        void supabase.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [fetchNotificationsData, supabase, userId]);

  // Format events into meaningful notifications
  const notifications: InScopeNotification[] = useMemo(() => {
    return rawEvents
      .filter((evt) => {
        const isProjectRequestEvent = typeof evt.event_type === 'string' && evt.event_type.startsWith('project_request_');
        if (!isProjectRequestEvent && !projectsMap.has(evt.project_id)) return false;
        // Do not notify freelancer about their own outbound actions for change_request_created
        if (evt.actor_type === 'freelancer' && evt.event_type === 'change_request_created') {
          return false;
        }
        return shouldShowInAppNotification(preferences, evt.event_type);
      })
      .map((evt) => {
        const project = projectsMap.get(evt.project_id);
        const meta = evt.metadata || {};
        const projectId = project?.id || evt.project_id || '';
        const projectName = project?.project_name || meta.title || 'Project';
        const sym = getCurrencySymbol(project?.currency || meta.currency || 'USD');
        const reqNum = meta.request_number ? `#${meta.request_number}` : '';
        const clientName = meta.client_name || project?.client_name || 'Client';

        let title = 'Project Update';
        let description = project ? `Activity recorded in ${projectName}.` : 'New notification.';
        let targetUrl = projectId ? `/projects/${projectId}` : '/project-requests';
        let themeClass: 'is-emerald' | 'is-amber' | 'is-rose' | 'is-sky' | 'is-neutral' = 'is-neutral';
        let isActionable = false;

        switch (evt.event_type) {
          case 'project_request_submitted':
            title = 'New Project Request';
            description = `${clientName} submitted a project request: "${meta.title || 'Project Request'}".`;
            targetUrl = `/project-requests`;
            themeClass = 'is-amber';
            isActionable = true;
            break;

          case 'project_request_accepted':
            title = 'Project Request Accepted';
            description = `Project request for "${meta.title || projectName}" was accepted.`;
            targetUrl = projectId ? `/projects/${projectId}` : `/project-requests`;
            themeClass = 'is-emerald';
            break;

          case 'project_request_declined':
            title = 'Project Request Declined';
            description = `Project request for "${meta.title || 'Project Request'}" was declined.`;
            targetUrl = `/project-requests`;
            themeClass = 'is-rose';
            break;

          case 'project_request_clarification_requested':
            title = 'Clarification Requested';
            description = `Clarification requested on project request "${meta.title || 'Project Request'}".`;
            targetUrl = `/project-requests`;
            themeClass = 'is-sky';
            break;

          case 'project_request_clarification_received':
            title = 'Clarification Received';
            description = `${clientName} provided clarification on "${meta.title || 'Project Request'}".`;
            targetUrl = `/project-requests`;
            themeClass = 'is-amber';
            isActionable = true;
            break;

          case 'change_request_created':
            title = 'Change Request Received';
            description = meta.title
              ? `The client submitted Change Request ${reqNum}: "${meta.title}".`
              : `The client submitted Change Request ${reqNum}.`;
            targetUrl = `/projects/${projectId}?tab=changes`;
            themeClass = 'is-amber';
            isActionable = true;
            break;

          case 'change_request_approved':
            title = 'Change Request Approved';
            description = meta.additional_price
              ? `The client approved Change Request ${reqNum} (+${sym}${Number(meta.additional_price).toLocaleString()}).`
              : `The client approved Change Request ${reqNum}.`;
            targetUrl = `/projects/${projectId}?tab=changes`;
            themeClass = 'is-emerald';
            break;

          case 'change_request_declined':
            title = 'Change Request Declined';
            description = `The client declined Change Request ${reqNum}.`;
            targetUrl = `/projects/${projectId}?tab=changes`;
            themeClass = 'is-rose';
            break;

          case 'change_request_revision_requested':
            title = 'Revision Requested';
            description = meta.message
              ? `The client requested a quote revision: "${meta.message}".`
              : `The client requested a revision on Change Request ${reqNum}.`;
            targetUrl = `/projects/${projectId}?tab=changes`;
            themeClass = 'is-amber';
            isActionable = true;
            break;

          case 'change_request_quoted':
            title = 'Change Request Quoted';
            description = meta.additional_price
              ? `Quote dispatched for Change Request ${reqNum} (${sym}${Number(meta.additional_price).toLocaleString()}).`
              : `Quote dispatched for Change Request ${reqNum}.`;
            targetUrl = `/projects/${projectId}?tab=changes`;
            themeClass = 'is-sky';
            break;

          case 'scope_approved':
            title = 'Project Plan Approved';
            description = `${clientName} approved the project plan.`;
            targetUrl = `/projects/${projectId}?tab=scope`;
            themeClass = 'is-emerald';
            break;

          case 'scope_declined':
            title = 'Revisions Requested';
            description = meta.feedback
              ? `${clientName} requested adjustments: "${meta.feedback}".`
              : `${clientName} requested revisions to the project plan.`;
            targetUrl = `/projects/${projectId}?tab=scope`;
            themeClass = 'is-rose';
            isActionable = true;
            break;

          case 'scope_viewed':
            title = 'Plan Viewed by Client';
            description = `${clientName} opened and reviewed the project workspace.`;
            targetUrl = `/projects/${projectId}?tab=scope`;
            themeClass = 'is-sky';
            break;

          case 'scope_sent':
            title = 'Project Plan Sent';
            description = `Project plan sent to ${clientName}.`;
            targetUrl = `/projects/${projectId}?tab=scope`;
            themeClass = 'is-sky';
            break;

          case 'project_created':
            title = 'Project Created';
            description = `Project "${projectName}" created for ${clientName}.`;
            targetUrl = `/projects/${projectId}`;
            themeClass = 'is-neutral';
            break;

          case 'project_completed':
            title = 'Project Completed';
            description = `Project "${projectName}" marked as completed.`;
            targetUrl = `/projects/${projectId}`;
            themeClass = 'is-emerald';
            break;

          case 'payment_received':
            title = 'Payment Received';
            description = meta.amount
              ? `Payment of ${sym}${Number(meta.received_amount || meta.amount).toLocaleString()} recorded for ${meta.description || projectName}.`
              : `Payment recorded as received for ${projectName}.`;
            targetUrl = `/finance?tab=payments`;
            themeClass = 'is-emerald';
            break;

          case 'payment_scheduled':
            title = 'Payment Recorded (Pending)';
            description = meta.amount
              ? `Recorded ${sym}${Number(meta.amount).toLocaleString()} pending payment for ${meta.description || projectName}.`
              : `Pending payment scheduled for ${projectName}.`;
            targetUrl = `/finance?tab=payments`;
            themeClass = 'is-amber';
            break;

          case 'expense_added':
            title = 'Expense Logged';
            description = meta.amount
              ? `Logged ${sym}${Number(meta.amount).toLocaleString()} expense: "${meta.description || 'Project expense'}".`
              : `Expense logged for ${projectName}.`;
            targetUrl = `/finance?tab=expenses`;
            themeClass = 'is-neutral';
            break;

          default:
            title = 'Project Activity';
            description = `New update on ${projectName}.`;
            targetUrl = `/projects/${projectId}`;
            themeClass = 'is-neutral';
        }

        // Domain-linked automatic resolution:
        // Match the underlying domain entity state to know definitively if the action has been handled
        const rawReqNum = meta.request_number !== undefined ? Number(meta.request_number) : undefined;
        const crByNum = rawReqNum !== undefined ? crMap.get(`${evt.project_id}_${rawReqNum}`) : undefined;
        const crById = meta.change_request_id ? crMap.get(meta.change_request_id) : undefined;
        const matchedCr = crByNum || crById;

        let isResolvedByDomain = false;

        if (project?.status === 'completed') {
          isResolvedByDomain = true;
        } else if (evt.event_type === 'change_request_created') {
          // If the CR is no longer in pending_freelancer_review (e.g. sent, approved, declined), freelancer has handled it!
          if (matchedCr && matchedCr.status !== 'pending_freelancer_review') {
            isResolvedByDomain = true;
          }
        } else if (evt.event_type === 'change_request_revision_requested') {
          // If the CR is no longer in client_revision_requested, freelancer has revised/declined it!
          if (matchedCr && matchedCr.status !== 'client_revision_requested') {
            isResolvedByDomain = true;
          }
        } else if (evt.event_type === 'scope_declined') {
          // If project scope is no longer in scope_declined, freelancer has revised/resent/approved it!
          if (project?.scope_status && project.scope_status !== 'scope_declined') {
            isResolvedByDomain = true;
          }
        }

        const isResolved =
          isResolvedByDomain ||
          meta.resolved === true ||
          meta.resolved === 'true' ||
          Boolean(meta.resolved_at) ||
          resolvedIds.has(evt.id);

        const isRead =
          isResolved ||
          meta.read === true ||
          meta.read === 'true' ||
          Boolean(meta.read_at) ||
          readIds.has(evt.id);

        return {
          id: evt.id,
          projectId: projectId,
          projectName: projectName,
          clientName: project?.client_name || clientName,
          currency: project?.currency || meta.currency || 'USD',
          eventType: evt.event_type,
          actorType: evt.actor_type,
          title,
          description,
          targetUrl,
          timestamp: evt.created_at,
          isRead,
          isResolved,
          isActionable,
          resolvedAt: meta.resolved_at,
          resolvedReason: meta.resolved_reason,
          themeClass,
        };
      });
  }, [rawEvents, projectsMap, crMap, readIds, resolvedIds, preferences]);

  // 1. Unread count: Strictly notifications where isRead === false (new/unseen alerts)
  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  // 2. Outstanding count: Strictly notifications where isResolved === false and isActionable (pending workflow actions)
  const outstandingCount = useMemo(() => {
    return notifications.filter((n) => !n.isResolved && n.isActionable).length;
  }, [notifications]);

  const markAsRead = useCallback(
    (id: string) => {
      setReadIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        saveReadIds(next);
        return next;
      });

      // Persist read state to backend database
      fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: id }),
      }).catch((err) => {
        console.error('Failed to persist notification read state:', err);
      });
    },
    [saveReadIds]
  );

  const markAllAsRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      saveReadIds(next);
      return next;
    });

    // Persist all read state to backend database
    fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    }).catch((err) => {
      console.error('Failed to persist all notifications read state:', err);
    });
  }, [notifications, saveReadIds]);

  const resolveNotification = useCallback(
    async (id: string, reason: string = 'manual_resolution') => {
      setResolvedIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      setReadIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        saveReadIds(next);
        return next;
      });

      try {
        await fetch('/api/notifications/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventId: id, reason }),
        });
      } catch (err) {
        console.error('Failed to resolve notification:', err);
      }
    },
    [saveReadIds]
  );

  const refreshNotifications = useCallback(async () => {
    await fetchNotificationsData();
  }, [fetchNotificationsData]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      outstandingCount,
      loading,
      markAsRead,
      markAllAsRead,
      resolveNotification,
      refreshNotifications,
    }),
    [notifications, unreadCount, outstandingCount, loading, markAsRead, markAllAsRead, resolveNotification, refreshNotifications]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  return useContext(NotificationContext);
}
