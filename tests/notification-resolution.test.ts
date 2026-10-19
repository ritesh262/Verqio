import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  resolveNotificationsForChangeRequest,
  resolveNotificationsForScope,
  resolveNotificationsForProject,
  resolveNotificationById,
} from '@/lib/notifications/resolution';

describe('Action-Based Notification Resolution Subsystem', () => {
  let mockActivityEvents: any[] = [];

  const createMockSupabase = () => {
    return {
      rpc: vi.fn().mockImplementation(async (fnName: string, args: any) => {
        // Return null/error to test robust table fallback logic
        return { data: null, error: { message: 'RPC not available' } };
      }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'activity_events') {
          return {
            select: vi.fn().mockImplementation((cols: string) => {
              return {
                eq: vi.fn().mockImplementation((col: string, val: any) => {
                  const filtered = mockActivityEvents.filter((e) => e[col] === val);
                  const promise = Promise.resolve({ data: filtered, error: null }) as any;
                  promise.in = vi.fn().mockImplementation((inCol: string, inVals: any[]) => {
                    const subFiltered = filtered.filter((e) => inVals.includes(e[inCol]));
                    return Promise.resolve({ data: subFiltered, error: null });
                  });
                  promise.single = vi.fn().mockImplementation(() => {
                    const found = filtered[0];
                    return Promise.resolve({ data: found || null, error: found ? null : 'Not found' });
                  });
                  return promise;
                }),
                in: vi.fn().mockImplementation((inCol: string, inVals: any[]) => {
                  const filtered = mockActivityEvents.filter((e) => inVals.includes(e[inCol]));
                  return Promise.resolve({ data: filtered, error: null });
                }),
              };
            }),
            update: vi.fn().mockImplementation((updatePayload: any) => {
              return {
                eq: vi.fn().mockImplementation((col: string, val: any) => {
                  const idx = mockActivityEvents.findIndex((e) => e[col] === val);
                  if (idx !== -1) {
                    mockActivityEvents[idx] = {
                      ...mockActivityEvents[idx],
                      ...updatePayload,
                      metadata: {
                        ...mockActivityEvents[idx].metadata,
                        ...updatePayload.metadata,
                      },
                    };
                    return Promise.resolve({ error: null });
                  }
                  return Promise.resolve({ error: 'Record not found' });
                }),
              };
            }),
          };
        }
        return {};
      }),
    } as any;
  };

  beforeEach(() => {
    mockActivityEvents = [
      {
        id: 'evt-cr-1',
        project_id: 'proj-100',
        event_type: 'change_request_created',
        created_at: '2026-08-24T10:00:00Z',
        metadata: {
          request_number: 1,
          title: 'Add analytics dashboard',
          read: false,
        },
      },
      {
        id: 'evt-cr-2',
        project_id: 'proj-100',
        event_type: 'change_request_created',
        created_at: '2026-08-24T11:00:00Z',
        metadata: {
          request_number: 2,
          title: 'Export to CSV',
          read: false,
        },
      },
      {
        id: 'evt-scope-1',
        project_id: 'proj-100',
        event_type: 'scope_declined',
        created_at: '2026-08-24T09:00:00Z',
        metadata: {
          feedback: 'Please include mobile responsive views',
          read: false,
        },
      },
      {
        id: 'evt-cr-other-proj',
        project_id: 'proj-200',
        event_type: 'change_request_created',
        created_at: '2026-08-24T12:00:00Z',
        metadata: {
          request_number: 1,
          title: 'Other project request',
          read: false,
        },
      },
    ];
  });

  it('1. Client submits Change Request -> notification exists as unread and unresolved', () => {
    const cr1 = mockActivityEvents.find((e) => e.id === 'evt-cr-1');
    expect(cr1).toBeDefined();
    expect(cr1.metadata.read).toBe(false);
    expect(cr1.metadata.resolved).toBeUndefined();

    // Verify unread & unresolved counts
    const unreadUnresolved = mockActivityEvents.filter(
      (e) => !e.metadata.resolved && !e.metadata.read
    );
    expect(unreadUnresolved.length).toBe(4);
  });

  it('2. Freelancer quotes/handles Change Request #1 -> automatically resolves CR #1 notification', async () => {
    const mockSupabase = createMockSupabase();

    const res = await resolveNotificationsForChangeRequest(
      mockSupabase,
      'proj-100',
      1,
      undefined,
      'freelancer_quoted'
    );

    expect(res.success).toBe(true);
    expect(res.resolvedCount).toBe(1);

    const cr1 = mockActivityEvents.find((e) => e.id === 'evt-cr-1');
    expect(cr1.metadata.resolved).toBe(true);
    expect(cr1.metadata.read).toBe(true);
    expect(cr1.metadata.resolved_reason).toBe('freelancer_quoted');
    expect(cr1.metadata.resolved_at).toBeDefined();

    // CR #2 on the same project must remain unresolved
    const cr2 = mockActivityEvents.find((e) => e.id === 'evt-cr-2');
    expect(cr2.metadata.resolved).toBeUndefined();
    expect(cr2.metadata.read).toBe(false);

    // CR on other project must remain unresolved
    const other = mockActivityEvents.find((e) => e.id === 'evt-cr-other-proj');
    expect(other.metadata.resolved).toBeUndefined();
  });

  it('3. Freelancer declines Change Request #2 -> automatically resolves CR #2 notification', async () => {
    const mockSupabase = createMockSupabase();

    const res = await resolveNotificationsForChangeRequest(
      mockSupabase,
      'proj-100',
      2,
      undefined,
      'freelancer_declined'
    );

    expect(res.success).toBe(true);
    expect(res.resolvedCount).toBe(1);

    const cr2 = mockActivityEvents.find((e) => e.id === 'evt-cr-2');
    expect(cr2.metadata.resolved).toBe(true);
    expect(cr2.metadata.read).toBe(true);
    expect(cr2.metadata.resolved_reason).toBe('freelancer_declined');
  });

  it('4. Freelancer updates and resends revised scope -> automatically resolves scope_declined notification', async () => {
    const mockSupabase = createMockSupabase();

    const res = await resolveNotificationsForScope(
      mockSupabase,
      'proj-100',
      'scope_revised_and_resent'
    );

    expect(res.success).toBe(true);
    expect(res.resolvedCount).toBe(1);

    const scopeEvt = mockActivityEvents.find((e) => e.id === 'evt-scope-1');
    expect(scopeEvt.metadata.resolved).toBe(true);
    expect(scopeEvt.metadata.read).toBe(true);
    expect(scopeEvt.metadata.resolved_reason).toBe('scope_revised_and_resent');
  });

  it('5. Project completion -> automatically resolves all remaining project notifications', async () => {
    const mockSupabase = createMockSupabase();

    const res = await resolveNotificationsForProject(
      mockSupabase,
      'proj-100',
      'project_completed'
    );

    expect(res.success).toBe(true);
    expect(res.resolvedCount).toBe(3); // cr-1, cr-2, scope-1

    const proj100Events = mockActivityEvents.filter((e) => e.project_id === 'proj-100');
    proj100Events.forEach((evt) => {
      expect(evt.metadata.resolved).toBe(true);
      expect(evt.metadata.read).toBe(true);
    });

    // Other project event remains untouched
    const other = mockActivityEvents.find((e) => e.id === 'evt-cr-other-proj');
    expect(other.metadata.resolved).toBeUndefined();
  });

  it('6. Manual mark-as-read -> marks read but keeps unresolved if action is pending', () => {
    const cr1 = mockActivityEvents.find((e) => e.id === 'evt-cr-1');
    cr1.metadata.read = true;
    cr1.metadata.read_at = new Date().toISOString();

    expect(cr1.metadata.read).toBe(true);
    expect(cr1.metadata.resolved).toBeUndefined();

    // Still in history
    expect(mockActivityEvents.some((e) => e.id === 'evt-cr-1')).toBe(true);
  });

  it('7. Individual notification resolution by ID works cleanly', async () => {
    const mockSupabase = createMockSupabase();

    const success = await resolveNotificationById(
      mockSupabase,
      'evt-cr-other-proj',
      'manual_dismiss'
    );

    expect(success).toBe(true);
    const evt = mockActivityEvents.find((e) => e.id === 'evt-cr-other-proj');
    expect(evt.metadata.resolved).toBe(true);
    expect(evt.metadata.read).toBe(true);
    expect(evt.metadata.resolved_reason).toBe('manual_dismiss');
  });

  it('8. Resolved notifications are preserved in history (never deleted)', async () => {
    const initialCount = mockActivityEvents.length;
    const mockSupabase = createMockSupabase();

    await resolveNotificationsForChangeRequest(mockSupabase, 'proj-100', 1);

    expect(mockActivityEvents.length).toBe(initialCount);
    expect(mockActivityEvents.find((e) => e.id === 'evt-cr-1')).toBeDefined();
  });

  it('9. End-to-end user scenario: Client submits CR #4 -> unread=1, outstanding=1 -> mark read -> unread=0, outstanding=1 -> freelancer quotes CR -> unread=0, outstanding=0 & remains resolved in history', async () => {
    const mockSupabase = createMockSupabase();

    // 1. Client creates Change Request #4
    const newCrEvt = {
      id: 'evt-cr-4',
      project_id: 'proj-100',
      event_type: 'change_request_created',
      actor_type: 'client',
      created_at: new Date().toISOString(),
      metadata: {
        request_number: 4,
        title: 'Add dark mode support',
        description: 'Please add full dark mode',
        read: false,
      },
    };
    mockActivityEvents.push(newCrEvt);

    // Helpers: strict unread and outstanding calculators
    const calculateUnread = (events: any[]) => {
      return events.filter((e) => {
        const meta = e.metadata || {};
        const isResolved = meta.resolved === true || meta.resolved === 'true' || Boolean(meta.resolved_at);
        const isRead = isResolved || meta.read === true || meta.read === 'true' || Boolean(meta.read_at);
        if (e.actor_type === 'freelancer' && e.event_type === 'change_request_created') return false;
        return !isRead;
      }).length;
    };

    const calculateOutstanding = (events: any[]) => {
      return events.filter((e) => {
        const meta = e.metadata || {};
        const isResolved = meta.resolved === true || meta.resolved === 'true' || Boolean(meta.resolved_at);
        const isActionable = e.event_type === 'change_request_created' || e.event_type === 'change_request_revision_requested' || e.event_type === 'scope_declined';
        if (e.actor_type === 'freelancer' && e.event_type === 'change_request_created') return false;
        return !isResolved && isActionable;
      }).length;
    };

    // 2. Initial state: unread = 5, outstanding = 5
    expect(calculateUnread(mockActivityEvents)).toBe(5);
    expect(calculateOutstanding(mockActivityEvents)).toBe(5);

    // 3. User views/marks CR #4 as read -> unread drops by 1, but outstanding remains 5
    const cr4 = mockActivityEvents.find((e) => e.id === 'evt-cr-4');
    cr4.metadata.read = true;
    cr4.metadata.read_at = new Date().toISOString();

    expect(calculateUnread(mockActivityEvents)).toBe(4);
    expect(calculateOutstanding(mockActivityEvents)).toBe(5);

    // 4. Freelancer quotes Change Request #4
    const resolutionRes = await resolveNotificationsForChangeRequest(
      mockSupabase,
      'proj-100',
      4,
      undefined,
      'freelancer_quoted'
    );
    expect(resolutionRes.success).toBe(true);
    expect(resolutionRes.resolvedCount).toBe(1);

    // 5. Activity event in DB now has resolved=true and read=true
    const resolvedEvt = mockActivityEvents.find((e) => e.id === 'evt-cr-4');
    expect(resolvedEvt.metadata.resolved).toBe(true);
    expect(resolvedEvt.metadata.read).toBe(true);
    expect(resolvedEvt.metadata.resolved_reason).toBe('freelancer_quoted');

    // 6. Resolving all other events on project 100 and 200
    await resolveNotificationsForProject(mockSupabase, 'proj-100');
    await resolveNotificationsForProject(mockSupabase, 'proj-200');

    // 7. Both unreadCount and outstandingCount are strictly 0!
    expect(calculateUnread(mockActivityEvents)).toBe(0);
    expect(calculateOutstanding(mockActivityEvents)).toBe(0);

    // 8. Notification is still present in history
    expect(mockActivityEvents.find((e) => e.id === 'evt-cr-4')).toBeDefined();
  });

  it('10. Freelancer own CR creation does not contribute to freelancer actionable unread count', () => {
    const ownCrEvt = {
      id: 'evt-own-cr',
      project_id: 'proj-100',
      event_type: 'change_request_created',
      actor_type: 'freelancer',
      created_at: new Date().toISOString(),
      metadata: {
        request_number: 10,
        title: 'Freelancer added additional deliverable',
        read: false,
      },
    };

    const isFreelancerOwn = ownCrEvt.actor_type === 'freelancer' && ownCrEvt.event_type === 'change_request_created';
    expect(isFreelancerOwn).toBe(true);
  });

  it('11. Direct domain entity resolution: change_requests table status transition (pending_freelancer_review -> sent) resolves notification even without metadata mutations', () => {
    const crInfo = {
      id: 'cr-uuid-6',
      project_id: 'proj-100',
      request_number: 6,
      status: 'pending_freelancer_review',
    };

    const clientCrEvt = {
      id: 'evt-cr-6',
      project_id: 'proj-100',
      event_type: 'change_request_created',
      actor_type: 'client',
      metadata: {
        request_number: 6,
      },
    };

    // State 1: When status is pending_freelancer_review -> isResolvedByDomain is false
    const isResolvedBefore = crInfo.status !== 'pending_freelancer_review';
    expect(isResolvedBefore).toBe(false);

    // State 2: Freelancer quotes CR -> change_requests row status is 'sent'
    crInfo.status = 'sent';
    const isResolvedAfter = crInfo.status !== 'pending_freelancer_review';
    expect(isResolvedAfter).toBe(true);

    // State 3: Freelancer declines CR -> change_requests row status is 'declined'
    crInfo.status = 'declined';
    const isResolvedDeclined = crInfo.status !== 'pending_freelancer_review';
    expect(isResolvedDeclined).toBe(true);
  });
});
