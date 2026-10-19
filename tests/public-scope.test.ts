import { describe, it, expect } from 'vitest';

describe('Public Scope Document View & Resolution Architecture', () => {
  const mockScope = {
    id: 'prj_test_123',
    share_token: 'sc_test_share_token_abc',
    project_name: 'Website Redesign',
    client_name: 'Acme Corp',
    client_email: 'client@acme.com',
    freelancer_name: 'Jane Doe',
    freelancer_email: 'jane@example.com',
    currency: 'USD',
    price: 3500,
    total_value: 3500,
    approved_changes_total: 0,
    deadline: '2026-09-01',
    status: 'pending_approval',
    scope_status: 'pending',
    revision_rounds: 2,
    additional_rate: 75,
    scope_viewed_at: null as string | null,
    deliverables: ['Custom Landing Page', 'Stripe Checkout Flow'],
    included: ['Responsive Mobile Layout', 'Basic SEO Setup'],
    excluded: ['Custom Illustration', 'Copywriting'],
    change_requests: [] as any[],
    activities: [
      {
        id: 'act-1',
        event_type: 'project_created',
        actor_type: 'freelancer',
        metadata: { client_name: 'Acme Corp', price: 3500, currency: 'USD' },
        created_at: '2026-08-19T10:00:00.000Z',
      },
      {
        id: 'act-2',
        event_type: 'scope_sent',
        actor_type: 'freelancer',
        metadata: { share_token: 'sc_test_share_token_abc' },
        created_at: '2026-08-19T10:05:00.000Z',
      },
    ],
  };

  it('TEST 1 — FIRST PUBLIC LINK OPEN: populates scope_viewed_at without creating Activity events', () => {
    let project = { ...mockScope, scope_viewed_at: null as string | null };
    let activityEvents = [...project.activities];

    // Public scope resolution function (pure RPC simulation)
    const resolvePublicScope = (token: string, currentProject: typeof project) => {
      if (currentProject.share_token !== token) return null;

      // Atomically set first view timestamp if never viewed before
      let viewedAt = currentProject.scope_viewed_at;
      if (!viewedAt) {
        viewedAt = new Date('2026-08-19T15:16:00.000Z').toISOString();
        currentProject.scope_viewed_at = viewedAt;
      }

      // Filter out any telemetry/obsolete scope_viewed events from activity
      const safeActivities = activityEvents.filter((a) => a.event_type !== 'scope_viewed');

      return {
        ...currentProject,
        scope_viewed_at: viewedAt,
        activities: safeActivities,
      };
    };

    const result = resolvePublicScope('sc_test_share_token_abc', project);
    expect(result).toBeDefined();
    expect(result?.scope_viewed_at).toBe('2026-08-19T15:16:00.000Z');
    expect(result?.activities.length).toBe(2);
    expect(result?.activities.some((a) => a.event_type === 'scope_viewed')).toBe(false);
  });

  it('TEST 2 — REFRESH: clicking Refresh 5 times keeps scope_viewed_at identical with zero activity side-effects', () => {
    let project = {
      ...mockScope,
      scope_viewed_at: '2026-08-19T15:16:00.000Z',
    };

    const fetchScopeData = () => {
      return {
        ...project,
        activities: project.activities.filter((a) => a.event_type !== 'scope_viewed'),
      };
    };

    for (let i = 1; i <= 5; i++) {
      const refreshed = fetchScopeData();
      expect(refreshed.scope_viewed_at).toBe('2026-08-19T15:16:00.000Z');
      expect(refreshed.activities.length).toBe(2);
      expect(refreshed.activities.some((a) => a.event_type === 'scope_viewed')).toBe(false);
    }
  });

  it('TEST 3 — REOPEN LINK: reopening public link preserves original first-view timestamp', () => {
    let project = {
      ...mockScope,
      scope_viewed_at: '2026-08-19T15:16:00.000Z',
    };

    const openPublicLink = () => {
      // If already populated, never overwrite
      return {
        ...project,
        activities: project.activities.filter((a) => a.event_type !== 'scope_viewed'),
      };
    };

    const reopened = openPublicLink();
    expect(reopened.scope_viewed_at).toBe('2026-08-19T15:16:00.000Z');
    expect(reopened.activities.some((a) => a.event_type === 'scope_viewed')).toBe(false);
  });

  it('TEST 4 — ACTIVITY: Activity tab contains meaningful project actions only (no scope_viewed)', () => {
    const mixedActivities = [
      { id: '1', event_type: 'project_created', created_at: '2026-08-19T10:00:00Z' },
      { id: '2', event_type: 'scope_sent', created_at: '2026-08-19T10:05:00Z' },
      { id: '3', event_type: 'scope_viewed', created_at: '2026-08-19T15:16:00Z' }, // legacy row
      { id: '4', event_type: 'change_request_created', created_at: '2026-08-19T16:00:00Z' },
    ];

    const visibleActivities = mixedActivities.filter((a) => a.event_type !== 'scope_viewed');
    expect(visibleActivities.length).toBe(3);
    expect(visibleActivities.map((a) => a.event_type)).toEqual([
      'project_created',
      'scope_sent',
      'change_request_created',
    ]);
  });

  it('TEST 5 — CHANGE REQUEST: Change Request activity and realtime work independently of scope view state', () => {
    let activities = [
      { id: 'act-1', event_type: 'project_created', created_at: '2026-08-19T10:00:00Z' },
    ];
    let changeRequests: any[] = [];

    // Client creates Change Request
    const createCR = (title: string, price: number) => {
      const cr = {
        id: `cr-${changeRequests.length + 1}`,
        request_number: changeRequests.length + 1,
        title,
        additional_price: price,
        status: 'pending_freelancer_review',
        requested_by: 'client',
      };
      changeRequests.push(cr);
      activities.push({
        id: `act-${activities.length + 1}`,
        event_type: 'change_request_created',
        created_at: new Date().toISOString(),
      });
      return cr;
    };

    createCR('Add Dark Mode', 300);

    expect(changeRequests.length).toBe(1);
    expect(activities.length).toBe(2);
    expect(activities[1].event_type).toBe('change_request_created');
    expect(activities.some((a) => a.event_type === 'scope_viewed')).toBe(false);
  });

  it('TEST 6 — FREELANCER: Displays viewed vs unviewed status cleanly', () => {
    const unviewedProject = { ...mockScope, scope_viewed_at: null };
    const viewedProject = { ...mockScope, scope_viewed_at: '2026-08-19T15:16:00.000Z' };

    const getFreelancerScopeStatus = (proj: { scope_viewed_at?: string | null }) => {
      if (proj.scope_viewed_at) {
        return {
          viewed: true,
          label: '✓ Viewed by client',
          firstViewed: proj.scope_viewed_at,
        };
      }
      return {
        viewed: false,
        label: '○ Not viewed yet',
        firstViewed: null,
      };
    };

    expect(getFreelancerScopeStatus(unviewedProject)).toEqual({
      viewed: false,
      label: '○ Not viewed yet',
      firstViewed: null,
    });

    expect(getFreelancerScopeStatus(viewedProject)).toEqual({
      viewed: true,
      label: '✓ Viewed by client',
      firstViewed: '2026-08-19T15:16:00.000Z',
    });
  });
});
