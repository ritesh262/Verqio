import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as declineScope } from '@/app/api/public/scope/[token]/decline/route';
import { GET as getPublicScope } from '@/app/api/public/scope/[token]/route';
import { PUT as updateProject } from '@/app/api/projects/[id]/route';

// Mock DB Stores
interface StoredProject {
  id: string;
  share_token: string;
  project_name: string;
  client_name: string;
  client_email: string;
  owner_id: string;
  scope_status: string;
  status: string;
  price: number;
  currency: string;
  revision_rounds: number;
  revision_requests_used: number;
  priority: string;
  additional_rate: number;
  deadline?: string;
  approved_at?: string;
  approved_by_name?: string;
  declined_at?: string;
  declined_by_name?: string;
  declined_by_email?: string;
  decline_reason?: string;
  completed_at?: string;
  scope_viewed_at?: string;
  created_at: string;
  updated_at: string;
}

let mockProjectsDb = new Map<string, StoredProject>();
let mockActivityDb: any[] = [];
let mockNotificationDispatches: any[] = [];

// Mock Notification Engine
vi.mock('@/lib/notifications/engine', () => ({
  dispatchActivityNotification: async (payload: any) => {
    mockNotificationDispatches.push(payload);
    return { success: true };
  },
}));

// Mock Supabase Server & Admin
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => createMockClient(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: () => createMockClient(),
}));

function createMockClient() {
  return {
    auth: {
      getUser: async () => ({
        data: { user: { id: 'usr_freelancer_owner_1', email: 'freelancer@verqio.com' } },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: (fields?: string) => ({
        eq: (col: string, val: any) => ({
          single: async () => {
            if (table === 'projects') {
              for (const proj of mockProjectsDb.values()) {
                if (col === 'share_token' && proj.share_token === val) {
                  return { data: { ...proj }, error: null };
                }
                if (col === 'id' && proj.id === val) {
                  return { data: { ...proj }, error: null };
                }
              }
              return { data: null, error: { message: 'Not found', code: 'PGRST116' } };
            }
            if (table === 'profiles') {
              return { data: { full_name: 'Freelancer Alex', email: 'alex@verqio.com' }, error: null };
            }
            return { data: null, error: null };
          },
          in: () => ({
            is: () => Promise.resolve({ data: [], error: null }),
            data: [],
            error: null,
          }),
          order: () => ({
            data: [],
            error: null,
          }),
          is: () => ({
            single: async () => ({ data: null, error: null }),
            in: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      }),
      insert: (records: any) => {
        if (table === 'activity_events') {
          const rec = Array.isArray(records) ? records[0] : records;
          mockActivityDb.push(rec);
          return { data: rec, error: null };
        }
        if (table === 'scope_items') {
          return { data: null, error: null };
        }
        return { data: records, error: null };
      },
      update: (updates: any) => ({
        eq: (col: string, val: any) => ({
          is: () => ({ in: () => Promise.resolve({ data: [], error: null }), error: null }),
          in: () => ({ is: () => Promise.resolve({ data: [], error: null }), error: null }),
          single: async () => ({ data: updates, error: null }),
        }),
      }),
      delete: () => ({
        eq: () => ({ error: null }),
      }),
    }),
    rpc: async (funcName: string, args: any) => {
      if (funcName === 'get_public_scope_by_token') {
        let found: StoredProject | undefined;
        for (const proj of mockProjectsDb.values()) {
          if (proj.share_token === args.p_token) {
            found = proj;
            break;
          }
        }
        if (!found) return { data: null, error: { message: 'Not found' } };

        return {
          data: {
            id: found.id,
            share_token: found.share_token,
            project_name: found.project_name,
            client_name: found.client_name,
            client_email: found.client_email,
            freelancer_name: 'Freelancer Alex',
            freelancer_email: 'alex@verqio.com',
            currency: found.currency,
            price: found.price,
            total_value: found.price,
            approved_changes_total: 0,
            status: found.status,
            scope_status: found.scope_status,
            revision_rounds: found.revision_rounds,
            revision_requests_used: found.revision_requests_used,
            priority: found.priority,
            additional_rate: found.additional_rate,
            declined_at: found.declined_at,
            declined_by_name: found.declined_by_name,
            decline_reason: found.decline_reason,
            deliverables: ['Design System', 'Dashboard UI'],
            included: ['Figma file', 'Icons'],
            excluded: ['Backend development'],
          },
          error: null,
        };
      }

      if (funcName === 'decline_public_scope') {
        let found: StoredProject | undefined;
        for (const proj of mockProjectsDb.values()) {
          if (proj.share_token === args.p_token) {
            found = proj;
            break;
          }
        }

        if (!found) {
          return { data: { success: false, error: 'Scope document not found', code: 404 }, error: null };
        }

        if (found.scope_status === 'scope_approved') {
          return {
            data: {
              success: false,
              error: 'This scope has already been approved and locked. Additional changes can be submitted as a Change Request.',
              code: 409,
            },
            error: null,
          };
        }

        const effectiveName = args.p_client_name || found.client_name || 'Client';

        // Message update if already in scope_declined
        if (found.scope_status === 'scope_declined') {
          found.decline_reason = args.p_reason;
          found.declined_by_name = effectiveName;
          found.updated_at = new Date().toISOString();
          return {
            data: {
              success: true,
              declined_at: found.declined_at,
              client_name: effectiveName,
              project_id: found.id,
              owner_id: found.owner_id,
              decline_reason: args.p_reason,
              revision_requests_used: found.revision_requests_used,
              revision_rounds: found.revision_rounds,
              is_update: true,
            },
            error: null,
          };
        }

        // Check revision limit
        if (found.revision_requests_used >= found.revision_rounds) {
          return {
            data: {
              success: false,
              error: `Revision limit reached. You've used all ${found.revision_rounds} included revision requests for this project. Additional changes can be submitted as a Change Request.`,
              code: 400,
              limit_reached: true,
              revision_requests_used: found.revision_requests_used,
              revision_rounds: found.revision_rounds,
            },
            error: null,
          };
        }

        // Increment count
        const newUsed = found.revision_requests_used + 1;
        const nowStr = new Date().toISOString();
        found.revision_requests_used = newUsed;
        found.scope_status = 'scope_declined';
        found.status = 'scope_declined';
        found.declined_at = nowStr;
        found.declined_by_name = effectiveName;
        found.declined_by_email = args.p_client_email || found.client_email || '';
        found.decline_reason = args.p_reason;
        found.updated_at = nowStr;

        const eventId = `act_${Date.now()}`;
        mockActivityDb.push({
          id: eventId,
          project_id: found.id,
          event_type: 'scope_declined',
          actor_type: 'client',
          actor_id: effectiveName,
          metadata: {
            decline_reason: args.p_reason,
            client_name: effectiveName,
            revision_number: newUsed,
            revision_rounds: found.revision_rounds,
          },
        });

        return {
          data: {
            success: true,
            activity_event_id: eventId,
            declined_at: nowStr,
            client_name: effectiveName,
            project_id: found.id,
            owner_id: found.owner_id,
            decline_reason: args.p_reason,
            revision_requests_used: newUsed,
            revision_rounds: found.revision_rounds,
          },
          error: null,
        };
      }

      return { data: null, error: { message: 'Function not found' } };
    },
  };
}

describe('Verqio — Client-Side Revision Limit & Tracking System', () => {
  let testProject: StoredProject;

  beforeEach(() => {
    mockProjectsDb.clear();
    mockActivityDb = [];
    mockNotificationDispatches = [];

    // 1. Initial State: Project with 2 included revisions starts at 0 used
    testProject = {
      id: 'proj_rev_test_001',
      share_token: 'sc_valid_test_token_123',
      project_name: 'Verqio Brand Overhaul',
      client_name: 'Sarah Connor',
      client_email: 'sarah@cyberdyne.com',
      owner_id: 'usr_freelancer_owner_1',
      scope_status: 'pending',
      status: 'pending_approval',
      price: 5000,
      currency: 'USD',
      revision_rounds: 2,
      revision_requests_used: 0,
      priority: 'high',
      additional_rate: 80,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    mockProjectsDb.set(testProject.id, testProject);
  });

  it('1. Initial State: Project created with 2 included revisions starts at 0 used', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}`);
    const res = await getPublicScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.scope.revision_rounds).toBe(2);
    expect(data.scope.revision_requests_used).toBe(0);
  });

  it('2 & 3. Client can submit first revision request, transitioning 0/2 → 1/2', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Please change primary brand color to neon cyan and add dark mode logo variant.',
        client_name: 'Sarah Connor',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.revision_requests_used).toBe(1);
    expect(data.revision_rounds).toBe(2);

    // Verify DB update
    const inDb = mockProjectsDb.get(testProject.id);
    expect(inDb?.revision_requests_used).toBe(1);
    expect(inDb?.scope_status).toBe('scope_declined');

    // Verify notification was dispatched
    expect(mockNotificationDispatches.length).toBe(1);
    expect(mockNotificationDispatches[0].eventType).toBe('scope_declined');
  });

  it('4 & 5. Freelancer resends revised scope, and client submits second revision, transitioning 1/2 → 2/2', async () => {
    // 1st Revision
    testProject.revision_requests_used = 1;
    testProject.scope_status = 'scope_declined';

    // Freelancer responds & resends scope (consumes 0 revisions)
    testProject.scope_status = 'pending';
    testProject.status = 'pending_approval';

    // Client submits 2nd revision
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Typography needs to be Outfit instead of Inter.',
        client_name: 'Sarah Connor',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.revision_requests_used).toBe(2);
    expect(data.revision_rounds).toBe(2);

    const inDb = mockProjectsDb.get(testProject.id);
    expect(inDb?.revision_requests_used).toBe(2);
  });

  it('6, 7 & 8. Third revision is rejected when limit is reached, does not create record or notification', async () => {
    // Both revisions already used
    testProject.revision_requests_used = 2;
    testProject.scope_status = 'pending'; // Freelancer resent scope

    const initialActivityCount = mockActivityDb.length;
    const initialNotificationCount = mockNotificationDispatches.length;

    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Can we add 3 extra pages and an ecommerce cart?',
        client_name: 'Sarah Connor',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toContain('Revision limit reached');
    expect(data.error).toContain('Additional changes can be submitted as a Change Request');
    expect(data.limit_reached).toBe(true);

    // Counter must NOT increment beyond 2
    const inDb = mockProjectsDb.get(testProject.id);
    expect(inDb?.revision_requests_used).toBe(2);
    expect(inDb?.scope_status).toBe('pending'); // Remained pending, not declined

    // No activity record created for rejected request
    expect(mockActivityDb.length).toBe(initialActivityCount);

    // No notification sent to freelancer
    expect(mockNotificationDispatches.length).toBe(initialNotificationCount);
  });

  it('9. Double-click / concurrent submission does not consume two revisions for the same request', async () => {
    testProject.revision_requests_used = 0;

    // First click
    const req1 = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Adjust color palette.',
        client_name: 'Sarah Connor',
      }),
    });

    // Rapid second click (while in scope_declined)
    const req2 = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Adjust color palette and typography.',
        client_name: 'Sarah Connor',
      }),
    });

    const [res1, res2] = await Promise.all([
      declineScope(req1, { params: Promise.resolve({ token: testProject.share_token }) }),
      declineScope(req2, { params: Promise.resolve({ token: testProject.share_token }) }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const inDb = mockProjectsDb.get(testProject.id);
    // Used count must only be 1, NOT 2
    expect(inDb?.revision_requests_used).toBe(1);
  });

  it('10 & 11. Freelancer actions (editing, revising deliverables) do NOT consume client revision allowance', async () => {
    testProject.revision_requests_used = 1;
    testProject.scope_status = 'scope_declined';

    const req = new NextRequest(`http://localhost:3000/api/projects/${testProject.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Verqio Brand Overhaul v2',
        deliverables: ['Updated Design System', 'Dark Mode Variant'],
        resend: true,
      }),
    });

    const res = await updateProject(req, { params: Promise.resolve({ id: testProject.id }) });
    expect(res.status).toBe(200);

    // Freelancer update must NEVER alter revision_requests_used
    const inDb = mockProjectsDb.get(testProject.id);
    expect(inDb?.revision_requests_used).toBe(1);
  });

  it('12 & 13. Rejects invalid tokens with 404 and prevents unauthorized scope decline', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/scope/sc_non_existent_token/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Invalid request',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: 'sc_non_existent_token' }) });
    expect(res.status).toBe(404);
  });

  it('14 & 15. Revision count persists across requests and data fetching', async () => {
    testProject.revision_requests_used = 1;

    // Fetch public scope
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}`);
    const res = await getPublicScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.scope.revision_requests_used).toBe(1);
    expect(data.scope.revision_rounds).toBe(2);
  });

  it('16. Scope decline is prevented once scope is approved & locked, directing to Change Requests', async () => {
    testProject.scope_status = 'scope_approved';
    testProject.status = 'scope_approved';

    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'We want to change the agreed scope after approving it.',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    const data = await res.json();

    expect(res.status).toBe(409);
    expect(data.error).toContain('already been approved and locked');
    expect(data.error).toContain('Change Request');
  });

  it('17. Preserves notification idempotency during valid client revision requests', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${testProject.share_token}/decline`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Please revise font weights.',
        client_name: 'Sarah Connor',
      }),
    });

    const res = await declineScope(req, { params: Promise.resolve({ token: testProject.share_token }) });
    expect(res.status).toBe(200);

    expect(mockNotificationDispatches.length).toBe(1);
    expect(mockNotificationDispatches[0].projectId).toBe(testProject.id);
  });
});
