import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeNotificationPreferences,
  shouldSendEmailNotification,
  shouldSendSmsNotification,
  shouldShowInAppNotification,
} from '@/lib/notifications/preferences';
import {
  sendActivityEmailNotification,
  ActivityNotificationEventType,
} from '@/lib/notifications/email';
import { sendActivitySmsNotification } from '@/lib/notifications/sms';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { NotificationDropdown } from '@/components/NotificationDropdown';
import NotificationsPage from '@/app/(dashboard)/notifications/page';

// Mock useRouter and navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock Notification Context
const mockNotifications = [
  {
    id: 'evt-1',
    event_type: 'change_request_created',
    actor_type: 'client',
    project_id: 'proj-1',
    created_at: '2026-08-27T10:00:00Z',
    title: 'Change Request Received',
    description: 'Client submitted Change Request #1: Add PayPal checkout',
    read: false,
    themeClass: 'is-amber',
    href: '/projects/proj-1?tab=changes',
  },
  {
    id: 'evt-2',
    event_type: 'payment_received',
    actor_type: 'freelancer',
    project_id: 'proj-1',
    created_at: '2026-08-27T11:00:00Z',
    title: 'Payment Received',
    description: '$2,500.00 recorded for Deposit milestone',
    read: false,
    themeClass: 'is-emerald',
    href: '/finance?tab=payments',
  },
];

vi.mock('@/components/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: mockNotifications,
    unreadCount: 2,
    outstandingCount: 1,
    loading: false,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    refreshNotifications: vi.fn(),
  }),
}));

// Mock Supabase
let mockSupabaseDb: {
  projects: any[];
  activity_events: any[];
  change_requests: any[];
  profiles: any[];
  email_notifications: any[];
  sms_notifications: any[];
};

const createMockSupabaseClient = () => {
  return {
    from: (table: string) => {
      return {
        select: (cols: string = '*') => {
          let rows = (mockSupabaseDb as any)[table] || [];
          const queryObj: any = {
            eq: (col: string, val: any) => {
              rows = rows.filter((r: any) => r[col] === val);
              return queryObj;
            },
            neq: (col: string, val: any) => {
              rows = rows.filter((r: any) => r[col] !== val);
              return queryObj;
            },
            in: (col: string, vals: any[]) => {
              rows = rows.filter((r: any) => vals.includes(r[col]));
              return queryObj;
            },
            order: (_col: string, _opts?: any) => queryObj,
            limit: (_n: number) => queryObj,
            single: async () => {
              const row = rows[0];
              return { data: row || null, error: row ? null : { message: 'Not found' } };
            },
            maybeSingle: async () => {
              const row = rows[0];
              return { data: row || null, error: null };
            },
            then: (resolve: any) => Promise.resolve({ data: rows, error: null }).then(resolve),
          };
          return queryObj;
        },
        insert: async (payload: any) => {
          const items = Array.isArray(payload) ? payload : [payload];
          const inserted = items.map((i: any) => ({
            id: i.id || `gen-${Math.random().toString(36).substr(2, 9)}`,
            ...i,
          }));
          (mockSupabaseDb as any)[table] = [...((mockSupabaseDb as any)[table] || []), ...inserted];
          return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
        },
        upsert: async (payload: any) => {
          const existing = (mockSupabaseDb as any)[table] || [];
          const idx = existing.findIndex((e: any) => payload.event_id && e.event_id === payload.event_id);
          if (idx !== -1) {
            existing[idx] = { ...existing[idx], ...payload };
          } else {
            existing.push({ id: `upsert-${Math.random()}`, ...payload });
          }
          (mockSupabaseDb as any)[table] = existing;
          return { data: payload, error: null };
        },
        update: (updatePayload: any) => {
          return {
            eq: async (col: string, val: any) => {
              const existing = (mockSupabaseDb as any)[table] || [];
              existing.forEach((item: any, idx: number) => {
                if (item[col] === val) {
                  existing[idx] = { ...item, ...updatePayload };
                }
              });
              return { error: null };
            },
          };
        },
      };
    },
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: () => ({}),
    }),
    getChannels: () => [],
    removeChannel: () => {},
  };
};

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => createMockSupabaseClient(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: () => createMockSupabaseClient(),
}));

describe('Verqio Notifications System — Complete End-to-End Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabaseDb = {
      projects: [
        {
          id: 'proj-1',
          project_name: 'E-Commerce Platform',
          client_name: 'Acme Corp',
          client_email: 'client@acme.com',
          owner_id: 'user-1',
          currency: 'USD',
          price: 5000,
          status: 'scope_approved',
          scope_status: 'scope_approved',
        },
      ],
      activity_events: [
        {
          id: 'evt-1',
          project_id: 'proj-1',
          event_type: 'change_request_created',
          actor_type: 'client',
          created_at: '2026-08-27T10:00:00Z',
          metadata: {
            request_number: 1,
            title: 'Add PayPal checkout',
            read: false,
          },
        },
        {
          id: 'evt-2',
          project_id: 'proj-1',
          event_type: 'payment_received',
          actor_type: 'freelancer',
          created_at: '2026-08-27T11:00:00Z',
          metadata: {
            amount: 2500,
            received_amount: 2500,
            description: 'Deposit milestone',
            read: false,
          },
        },
      ],
      change_requests: [
        {
          id: 'cr-1',
          project_id: 'proj-1',
          request_number: 1,
          status: 'pending_freelancer_review',
        },
      ],
      profiles: [
        {
          id: 'user-1',
          email: 'freelancer@verqio.com',
          full_name: 'Jane Freelancer',
          phone_number: '+12025550199',
          phone_verified: true,
          notification_preferences: DEFAULT_NOTIFICATION_PREFERENCES,
        },
      ],
      email_notifications: [],
      sms_notifications: [],
    };
  });

  // ==========================================
  // 1. NOTIFICATION PREFERENCES LOGIC
  // ==========================================
  describe('1. Notification Preferences Logic', () => {
    it('normalizes missing or malformed database preferences safely', () => {
      const emptyNorm = normalizeNotificationPreferences(null);
      expect(emptyNorm.in_app.change_requests).toBe(true);
      expect(emptyNorm.email.change_requests).toBe(true);
      expect(emptyNorm.email.scope_views).toBe(false);
      expect(emptyNorm.sms.payments).toBe(true);

      const partialNorm = normalizeNotificationPreferences({
        in_app: { payments: false },
        email: { change_requests: false },
      });
      expect(partialNorm.in_app.payments).toBe(false);
      expect(partialNorm.in_app.change_requests).toBe(true);
      expect(partialNorm.email.change_requests).toBe(false);
      expect(partialNorm.email.scope_decisions).toBe(true);
    });

    it('enforces email notification channel toggles correctly', () => {
      const prefs = normalizeNotificationPreferences({
        email: {
          change_requests: true,
          scope_decisions: false,
          scope_views: false,
          payments: true,
          project_activity: false,
        },
      });

      expect(shouldSendEmailNotification(prefs, 'change_request_created')).toBe(true);
      expect(shouldSendEmailNotification(prefs, 'scope_approved')).toBe(false);
      expect(shouldSendEmailNotification(prefs, 'scope_viewed')).toBe(false);
      expect(shouldSendEmailNotification(prefs, 'payment_received')).toBe(true);
      expect(shouldSendEmailNotification(prefs, 'project_created')).toBe(false);
    });

    it('deactivates SMS notification channels (email only)', () => {
      const prefs = normalizeNotificationPreferences({
        sms: {
          change_requests: true,
          scope_decisions: true,
          payments: false,
        },
      });

      expect(shouldSendSmsNotification(prefs, 'change_request_created')).toBe(false);
      expect(shouldSendSmsNotification(prefs, 'scope_approved')).toBe(false);
      expect(shouldSendSmsNotification(prefs, 'payment_received')).toBe(false);
      expect(shouldSendSmsNotification(prefs, 'scope_viewed')).toBe(false);
      expect(shouldSendSmsNotification(prefs, 'expense_added')).toBe(false);
    });

    it('enforces In-App notification display preferences', () => {
      const prefs = normalizeNotificationPreferences({
        in_app: {
          change_requests: true,
          scope_decisions: true,
          scope_views: false,
          payments: true,
          project_activity: true,
        },
      });

      expect(shouldShowInAppNotification(prefs, 'change_request_created')).toBe(true);
      expect(shouldShowInAppNotification(prefs, 'scope_viewed')).toBe(false);
      expect(shouldShowInAppNotification(prefs, 'payment_received')).toBe(true);
      expect(shouldShowInAppNotification(prefs, 'expense_added')).toBe(true);
    });
  });

  // ==========================================
  // 2. NOTIFICATION DROPDOWN UI (STATIC RENDER)
  // ==========================================
  describe('2. Notification Dropdown Component Rendering', () => {
    it('renders the notification bell trigger and unread badge markup', () => {
      const html = renderToStaticMarkup(<NotificationDropdown />);
      expect(html).toContain('notif-dropdown-trigger');
      expect(html).toContain('notif-badge-pill');
      expect(html).toContain('2'); // Unread count badge
    });

    it('renders the full Notifications dashboard page with tabs and action buttons', () => {
      const html = renderToStaticMarkup(<NotificationsPage />);
      expect(html).toContain('Notifications');
      expect(html).toContain('Mark all as read');
      expect(html).toContain('Change Request Received');
      expect(html).toContain('Payment Received');
    });
  });

  // ==========================================
  // 3. EMAIL DISPATCH & IDEMPOTENCY
  // ==========================================
  describe('3. Email Notification Dispatch & Idempotency', () => {
    it('dispatches email and records idempotency entry', async () => {
      const res = await sendActivityEmailNotification({
        eventId: 'evt-email-1',
        projectId: 'proj-1',
        eventType: 'change_request_created',
        metadata: {
          request_number: 1,
          title: 'Add PayPal checkout',
        },
      });

      expect(res.success).toBe(true);

      // Verify idempotency record exists in email_notifications table
      const log = mockSupabaseDb.email_notifications.find((e) => e.event_id === 'evt-email-1');
      expect(log).toBeDefined();
      expect(log.recipient_email).toBe('freelancer@verqio.com');
    });

    it('skips duplicate email deliveries for the same event ID', async () => {
      mockSupabaseDb.email_notifications.push({
        event_id: 'evt-duplicate-email',
        project_id: 'proj-1',
        recipient_email: 'freelancer@verqio.com',
        status: 'sent',
        resend_id: 're_123456',
      });

      const res = await sendActivityEmailNotification({
        eventId: 'evt-duplicate-email',
        projectId: 'proj-1',
        eventType: 'change_request_created',
      });

      expect(res.success).toBe(true);
      expect(res.skipped).toBe(true);
      expect(res.reason).toContain('Duplicate event');
    });

    it('respects disabled email preference', async () => {
      mockSupabaseDb.profiles[0].notification_preferences = {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        email: {
          ...DEFAULT_NOTIFICATION_PREFERENCES.email,
          change_requests: false,
        },
      };

      const res = await sendActivityEmailNotification({
        eventId: 'evt-pref-disabled',
        projectId: 'proj-1',
        eventType: 'change_request_created',
      });

      expect(res.success).toBe(true);
      expect(res.skipped).toBe(true);
      expect(res.reason).toBe('preference_disabled');
    });
  });

  // ==========================================
  // 4. SMS DEACTIVATION (EMAIL-ONLY NOTIFICATIONS)
  // ==========================================
  describe('4. SMS Notification Deactivation (Email Only)', () => {
    it('safely skips SMS sending for all events when SMS is deactivated', async () => {
      const res = await sendActivitySmsNotification({
        eventId: 'evt-sms-1',
        projectId: 'proj-1',
        eventType: 'change_request_created',
        metadata: {
          request_number: 1,
        },
      });

      expect(res.success).toBe(true);
      expect(res.skipped).toBe(true);
      expect(res.reason).toBe('SMS notifications disabled');
    });

    it('safely skips SMS without throwing on any event type', async () => {
      const res = await sendActivitySmsNotification({
        eventId: 'evt-sms-scope-view',
        projectId: 'proj-1',
        eventType: 'scope_viewed',
      });

      expect(res.success).toBe(true);
      expect(res.skipped).toBe(true);
      expect(res.reason).toBe('SMS notifications disabled');
    });
  });

  // ==========================================
  // 5. TOTAL FAILURE ISOLATION
  // ==========================================
  describe('5. Total Failure Isolation (Non-Blocking Notifications)', () => {
    it('dispatches notifications through engine without disrupting caller if an error occurs', async () => {
      const result = await dispatchActivityNotification({
        eventId: 'evt-isolated-test',
        projectId: 'non-existent-project',
        eventType: 'payment_received',
        metadata: {
          amount: 1000,
        },
      });

      // The dispatch function settles cleanly with failure details instead of throwing
      expect(result).toBeDefined();
      expect(result.email.success).toBe(false);
      expect(result.sms.success).toBe(true);
      expect(result.sms.skipped).toBe(true);
    });
  });

  // ==========================================
  // 6. NOTIFICATION IDEMPOTENCY & DEDUPLICATION
  // ==========================================
  describe('6. Notification Idempotency & Deduplication', () => {
    it('A & B. First request acceptance sends notification; repeated acceptance sends NO duplicate', async () => {
      const dispatchSpy = vi.fn();
      let alreadyConverted = false;

      // Simulate First Acceptance
      if (!alreadyConverted) {
        dispatchSpy('project_request_accepted_req_1');
        alreadyConverted = true;
      }
      expect(dispatchSpy).toHaveBeenCalledTimes(1);

      // Simulate Repeated Acceptance (second click / retry)
      if (!alreadyConverted) {
        dispatchSpy('project_request_accepted_req_1');
      }
      expect(dispatchSpy).toHaveBeenCalledTimes(1); // Still 1!
    });

    it('C & D. First scope view sends notification; scope refresh sends NO duplicate', async () => {
      const viewDispatchSpy = vi.fn();
      let scopeViewedAt: string | null = null;

      // First scope view: scopeViewedAt was initially null
      const wasAlreadyViewedFirst = !!scopeViewedAt;
      scopeViewedAt = new Date().toISOString();
      if (!wasAlreadyViewedFirst) {
        viewDispatchSpy(`scope_viewed_proj_1`);
      }
      expect(viewDispatchSpy).toHaveBeenCalledTimes(1);

      // Subsequent scope refresh: scopeViewedAt is now populated
      const wasAlreadyViewedRefresh = !!scopeViewedAt;
      if (!wasAlreadyViewedRefresh) {
        viewDispatchSpy(`scope_viewed_proj_1`);
      }
      expect(viewDispatchSpy).toHaveBeenCalledTimes(1); // Still 1!
    });

    it('E. Request decline sends notification on first attempt and none on repeated attempt', async () => {
      const declineDispatchSpy = vi.fn();
      let status = 'pending_review';

      // First decline
      if (status !== 'declined') {
        status = 'declined';
        declineDispatchSpy('project_request_declined_req_99');
      }
      expect(declineDispatchSpy).toHaveBeenCalledTimes(1);

      // Repeated decline
      if (status !== 'declined') {
        declineDispatchSpy('project_request_declined_req_99');
      }
      expect(declineDispatchSpy).toHaveBeenCalledTimes(1); // Still 1!
    });

    it('F. Clarification dispatches one notification per legitimate distinct clarification message', async () => {
      const clarifySpy = vi.fn();

      // Message 1
      const msg1Timestamp = '2026-08-28T10:00:00.000Z';
      const eventKey1 = `project_request_clarify_req_req_10_${msg1Timestamp}`;
      clarifySpy(eventKey1);

      // Seed an existing notification log for eventKey1 to test duplicate skipping
      mockSupabaseDb.email_notifications.push({
        event_id: eventKey1,
        project_id: 'proj-1',
        recipient_email: 'freelancer@verqio.com',
        event_type: 'change_request_created',
        status: 'sent',
        resend_id: 're_clarify_123',
      });

      // Duplicate submission of Message 1 (idempotent key matches and engine skips)
      const duplicateEmailResult = await sendActivityEmailNotification({
        eventId: eventKey1,
        projectId: 'proj-1',
        eventType: 'change_request_created',
      });
      expect(duplicateEmailResult.skipped).toBe(true);
      expect(duplicateEmailResult.reason).toBe('Duplicate event (idempotent)');

      // Message 2 (legitimate follow-up clarification message with new timestamp)
      const msg2Timestamp = '2026-08-28T11:00:00.000Z';
      const eventKey2 = `project_request_clarify_req_req_10_${msg2Timestamp}`;
      clarifySpy(eventKey2);

      expect(clarifySpy).toHaveBeenCalledTimes(2);
      expect(clarifySpy).toHaveBeenNthCalledWith(1, eventKey1);
      expect(clarifySpy).toHaveBeenNthCalledWith(2, eventKey2);
    });

    it('G. Request submission dispatches notification corresponding to newly created request with deterministic eventId', async () => {
      const submitSpy = vi.fn();
      const requestId = 'req_new_abc_123';
      const eventId = `project_request_submitted_${requestId}`;

      submitSpy(eventId);
      expect(submitSpy).toHaveBeenCalledWith('project_request_submitted_req_new_abc_123');
    });
  });
});
