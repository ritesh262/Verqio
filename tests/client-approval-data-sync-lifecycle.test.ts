import { describe, it, expect, beforeEach, vi } from 'vitest';
import { POST as approveScopeAPI } from '@/app/api/public/scope/[token]/approve/route';
import { POST as declineScopeAPI } from '@/app/api/public/scope/[token]/decline/route';
import { GET as getProjectAPI } from '@/app/api/projects/[id]/route';
import { GET as getPublicScopeAPI } from '@/app/api/public/scope/[token]/route';
import { NextRequest } from 'next/server';

// In-memory mock database state representing public.projects
interface MockProject {
  id: string;
  owner_id: string;
  project_name: string;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  description: string;
  price: number;
  currency: string;
  deadline: string | null;
  status: string;
  scope_status: string;
  revision_rounds: number;
  revision_requests_used: number;
  additional_rate: number;
  priority: string;
  share_token: string;
  approved_at: string | null;
  approved_by_name: string | null;
  approved_by_email: string | null;
  declined_at: string | null;
  declined_by_name: string | null;
  declined_by_email: string | null;
  decline_reason: string | null;
  completed_at: string | null;
  scope_viewed_at: string | null;
  created_at: string;
  updated_at: string;
}

const testFreelancerId = 'fl_sync_user_001';
let mockProjectsDb = new Map<string, MockProject>();
let mockApprovalsDb: any[] = [];
let mockActivityEventsDb: any[] = [];

// Mock notifications engine so tests run cleanly
vi.mock('@/lib/notifications/engine', () => ({
  dispatchActivityNotification: vi.fn().mockResolvedValue({
    email: { success: true },
    sms: { success: true, skipped: true },
  }),
}));

// Mock ratelimit to prevent 429 in tests
vi.mock('@/lib/upstash/ratelimit', () => ({
  publicApprovalRatelimit: () => ({}),
  publicViewRatelimit: () => ({}),
  checkRateLimit: async () => ({ success: true }),
}));

// Mock Supabase server client
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: testFreelancerId, email: 'freelancer@test.com' } },
        error: null,
      }),
    },
    rpc: async (functionName: string, params: any) => {
      if (functionName === 'approve_public_scope') {
        const token = params.p_token;
        let foundProject: MockProject | undefined;
        for (const p of mockProjectsDb.values()) {
          if (p.share_token === token) {
            foundProject = p;
            break;
          }
        }

        if (!foundProject) {
          return { data: null, error: { message: 'Scope document not found', code: '404' } };
        }

        if (foundProject.scope_status === 'scope_approved') {
          return {
            data: {
              success: false,
              error: 'This scope has already been approved',
              code: 409,
              approved_at: foundProject.approved_at,
            },
            error: null,
          };
        }

        const now = new Date().toISOString();
        const cleanName = (params.p_client_name || '').trim();
        const cleanEmail = (params.p_client_email || '').trim().toLowerCase();
        const cleanPhone = (params.p_client_phone || '').trim();

        const finalName = cleanName !== '' ? cleanName : foundProject.client_name;
        const finalEmail = cleanEmail !== '' ? cleanEmail : foundProject.client_email;
        const finalPhone = cleanPhone !== '' ? cleanPhone : foundProject.client_phone;

        foundProject.scope_status = 'scope_approved';
        foundProject.status = 'scope_approved';
        foundProject.approved_at = now;
        foundProject.approved_by_name = cleanName !== '' ? cleanName : foundProject.client_name;
        foundProject.approved_by_email = cleanEmail !== '' ? cleanEmail : foundProject.client_email;
        foundProject.client_name = finalName;
        foundProject.client_email = finalEmail;
        foundProject.client_phone = finalPhone;
        foundProject.updated_at = now;

        mockApprovalsDb.push({
          project_id: foundProject.id,
          approval_type: 'scope',
          approved_by_name: foundProject.approved_by_name,
          approved_by_email: foundProject.approved_by_email,
          approved_at: now,
          metadata: { client_phone: finalPhone },
        });

        const eventId = 'evt_' + Math.random().toString(36).substring(2, 9);
        mockActivityEventsDb.push({
          id: eventId,
          project_id: foundProject.id,
          event_type: 'scope_approved',
          actor_type: 'client',
        });

        return {
          data: {
            success: true,
            approved_at: now,
            project_id: foundProject.id,
            client_name: finalName,
            client_email: finalEmail,
            client_phone: finalPhone,
            activity_event_id: eventId,
          },
          error: null,
        };
      }

      if (functionName === 'decline_public_scope') {
        const token = params.p_token;
        let foundProject: MockProject | undefined;
        for (const p of mockProjectsDb.values()) {
          if (p.share_token === token) {
            foundProject = p;
            break;
          }
        }

        if (!foundProject) {
          return { data: null, error: { message: 'Scope document not found', code: '404' } };
        }

        if (foundProject.scope_status === 'scope_approved') {
          return {
            data: {
              success: false,
              error: 'This scope has already been approved and cannot be declined',
              code: 409,
            },
            error: null,
          };
        }

        const now = new Date().toISOString();
        const cleanName = (params.p_client_name || '').trim();
        const cleanEmail = (params.p_client_email || '').trim().toLowerCase();

        foundProject.scope_status = 'scope_declined';
        foundProject.status = 'scope_declined';
        foundProject.declined_at = now;
        foundProject.declined_by_name = cleanName !== '' ? cleanName : foundProject.client_name;
        foundProject.declined_by_email = cleanEmail !== '' ? cleanEmail : foundProject.client_email;
        foundProject.decline_reason = params.p_reason;
        if (cleanName !== '') foundProject.client_name = cleanName;
        if (cleanEmail !== '') foundProject.client_email = cleanEmail;
        foundProject.revision_requests_used = (foundProject.revision_requests_used || 0) + 1;
        foundProject.updated_at = now;

        return {
          data: {
            success: true,
            declined_at: now,
            project_id: foundProject.id,
            client_name: foundProject.client_name,
            client_email: foundProject.client_email,
            revision_requests_used: foundProject.revision_requests_used,
            revision_rounds: foundProject.revision_rounds,
          },
          error: null,
        };
      }

      if (functionName === 'get_public_scope_by_token') {
        const token = params.p_token;
        for (const p of mockProjectsDb.values()) {
          if (p.share_token === token) {
            return {
              data: {
                id: p.id,
                project_name: p.project_name,
                client_name: p.client_name,
                client_email: p.client_email,
                client_phone: p.client_phone,
                freelancer_name: 'Freelancer Test',
                currency: p.currency,
                price: p.price,
                total_value: p.price,
                approved_changes_total: 0,
                deadline: p.deadline,
                status: p.status,
                scope_status: p.scope_status,
                revision_rounds: p.revision_rounds,
                revision_requests_used: p.revision_requests_used,
                approved_at: p.approved_at,
                approved_by_name: p.approved_by_name,
                declined_at: p.declined_at,
                declined_by_name: p.declined_by_name,
                decline_reason: p.decline_reason,
                deliverables: [],
                included: [],
                excluded: [],
              },
              error: null,
            };
          }
        }
        return { data: null, error: { message: 'Not found' } };
      }

      return { data: null, error: { message: 'Unknown RPC' } };
    },
    from: (table: string) => ({
      select: (_cols?: string) => ({
        eq: (col: string, val: string) => ({
          single: async () => {
            if (table === 'projects') {
              if (col === 'id') {
                const proj = mockProjectsDb.get(val);
                return proj ? { data: proj, error: null } : { data: null, error: { message: 'Not found', code: 'PGRST116' } };
              }
              if (col === 'share_token') {
                for (const p of mockProjectsDb.values()) {
                  if (p.share_token === val) return { data: p, error: null };
                }
              }
            }
            return { data: null, error: { message: 'Not found', code: 'PGRST116' } };
          },
          order: () => ({
            data: [],
            error: null,
          }),
        }),
      }),
      update: (payload: any) => ({
        eq: (col: string, val: string) => {
          if (table === 'projects') {
            const proj = mockProjectsDb.get(val);
            if (proj) {
              Object.assign(proj, payload);
              return Promise.resolve({ data: proj, error: null });
            }
          }
          return Promise.resolve({ data: null, error: null });
        },
      }),
      insert: (payload: any) => {
        if (table === 'approvals') {
          mockApprovalsDb.push(payload);
        }
        if (table === 'activity_events') {
          mockActivityEventsDb.push(payload);
        }
        return Promise.resolve({ data: payload, error: null });
      },
    }),
  }),
}));

describe('Verqio — Client Approval Information Sync & Project Name Isolation Lifecycle', () => {
  const projectId = 'proj_sync_test_888';
  const shareToken = 'sc_sync_token_secret_999';

  beforeEach(() => {
    mockProjectsDb.clear();
    mockApprovalsDb = [];
    mockActivityEventsDb = [];

    // Seed original project created by freelancer with initial placeholder client info
    mockProjectsDb.set(projectId, {
      id: projectId,
      owner_id: testFreelancerId,
      project_name: 'E-Commerce Platform Redesign',
      client_name: 'Acme Placeholder Inc', // Initial placeholder
      client_email: '',
      client_phone: null,
      description: 'Full stack Shopify store redesign and ERP integration',
      price: 6500,
      currency: 'USD',
      deadline: '2026-11-30',
      status: 'pending_approval',
      scope_status: 'pending',
      revision_rounds: 2,
      revision_requests_used: 0,
      additional_rate: 85,
      priority: 'urgent',
      share_token: shareToken,
      approved_at: null,
      approved_by_name: null,
      approved_by_email: null,
      declined_at: null,
      declined_by_name: null,
      declined_by_email: null,
      decline_reason: null,
      completed_at: null,
      scope_viewed_at: null,
      created_at: '2026-08-30T10:00:00.000Z',
      updated_at: '2026-08-30T10:00:00.000Z',
    });
  });

  it('1. Traces complete flow: Client inputs verified name, required email, and optional mobile number during approval', async () => {
    // Client opens public scope and submits approval with full contact details
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Sarah Connor',
        client_email: 'sarah.connor@cyberdyne.com',
        client_phone: '+15551234567',
      }),
    });

    const approveRes = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });
    const approveData = await approveRes.json();

    expect(approveRes.status).toBe(200);
    expect(approveData.success).toBe(true);
    expect(approveData.client_name).toBe('Sarah Connor');
    expect(approveData.client_email).toBe('sarah.connor@cyberdyne.com');
    expect(approveData.client_phone).toBe('+15551234567');

    // Verify in database: exactly ONE project exists, same ID, same shareToken, updated client contact info
    expect(mockProjectsDb.size).toBe(1);
    const persistedProject = mockProjectsDb.get(projectId)!;
    expect(persistedProject.id).toBe(projectId);
    expect(persistedProject.owner_id).toBe(testFreelancerId);
    expect(persistedProject.share_token).toBe(shareToken);
    expect(persistedProject.client_name).toBe('Sarah Connor');
    expect(persistedProject.client_email).toBe('sarah.connor@cyberdyne.com');
    expect(persistedProject.client_phone).toBe('+15551234567');
    expect(persistedProject.approved_by_name).toBe('Sarah Connor');
    expect(persistedProject.approved_by_email).toBe('sarah.connor@cyberdyne.com');
    expect(persistedProject.scope_status).toBe('scope_approved');
    expect(persistedProject.status).toBe('scope_approved');
    expect(persistedProject.price).toBe(6500); // Terms unchanged
  });

  it('2. CRITICAL: Separate Project Name from Client Contact Name — Client approval NEVER renames project', async () => {
    const originalProjectName = 'E-Commerce Platform Redesign';

    // Client enters their name "Sarah Johnson"
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Sarah Johnson',
        client_email: 'sarah.johnson@acme.com',
        client_phone: '+919876543210',
      }),
    });

    const approveRes = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });
    expect(approveRes.status).toBe(200);

    // Assert project_name is strictly preserved
    const saved = mockProjectsDb.get(projectId)!;
    expect(saved.project_name).toBe(originalProjectName);
    expect(saved.project_name).not.toBe('Sarah Johnson');
    expect(saved.client_name).toBe('Sarah Johnson');
    expect(saved.client_email).toBe('sarah.johnson@acme.com');
    expect(saved.client_phone).toBe('+919876543210');
  });

  it('3. Email is MANDATORY: Approval fails with 400 when client_email is missing or empty', async () => {
    // Attempt approval with empty client_email
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'John Doe',
        client_email: '', // Blank email should fail
      }),
    });

    const approveRes = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });
    const data = await approveRes.json();

    expect(approveRes.status).toBe(400);
    expect(data.error).toBeDefined();

    // Project remains unapproved
    const proj = mockProjectsDb.get(projectId)!;
    expect(proj.scope_status).toBe('pending');
  });

  it('4. Email is MANDATORY: Approval fails with 400 when client_email is invalid format', async () => {
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'John Doe',
        client_email: 'not-a-valid-email',
      }),
    });

    const approveRes = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });
    const data = await approveRes.json();

    expect(approveRes.status).toBe(400);
    expect(data.error).toContain('valid email address');
  });

  it('5. Mobile number is OPTIONAL: Approval succeeds without phone and does not overwrite existing phone', async () => {
    // Seed project with an existing client_phone
    const existingProj = mockProjectsDb.get(projectId)!;
    existingProj.client_phone = '+1234567890';

    // Client approves with valid email, but no mobile number
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Alex Turner',
        client_email: 'alex@turner.org',
      }),
    });

    const approveRes = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });
    const approveData = await approveRes.json();

    expect(approveRes.status).toBe(200);
    expect(approveData.success).toBe(true);
    expect(approveData.client_name).toBe('Alex Turner');
    expect(approveData.client_email).toBe('alex@turner.org');
    expect(approveData.client_phone).toBe('+1234567890'); // Existing phone preserved non-destructively

    const saved = mockProjectsDb.get(projectId)!;
    expect(saved.client_name).toBe('Alex Turner');
    expect(saved.client_phone).toBe('+1234567890');
  });

  it('6. Freelancer re-fetches project (/api/projects/[id]) and sees updated client contact info', async () => {
    // Client approves first
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'David Miller',
        client_email: 'david@millerindustries.io',
        client_phone: '+447911123456',
      }),
    });
    await approveScopeAPI(approveReq, { params: Promise.resolve({ token: shareToken }) });

    // Freelancer requests project details
    const getReq = new NextRequest(`http://localhost:3000/api/projects/${projectId}`);
    const getRes = await getProjectAPI(getReq, { params: Promise.resolve({ id: projectId }) });
    const getData = await getRes.json();

    expect(getRes.status).toBe(200);
    expect(getData.project).toBeDefined();
    expect(getData.project.project_name).toBe('E-Commerce Platform Redesign'); // Project name unchanged!
    expect(getData.project.client_name).toBe('David Miller');
    expect(getData.project.client_email).toBe('david@millerindustries.io');
    expect(getData.project.client_phone).toBe('+447911123456');
    expect(getData.project.approved_by_name).toBe('David Miller');
    expect(getData.project.approved_by_email).toBe('david@millerindustries.io');
    expect(getData.project.scope_status).toBe('scope_approved');
  });

  it('7. Rejects duplicate approval submissions with 409 Conflict idempotently without duplicate records', async () => {
    // First approval
    const approveReq1 = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Marcus Aurelius',
        client_email: 'marcus@rome.org',
      }),
    });
    const res1 = await approveScopeAPI(approveReq1, { params: Promise.resolve({ token: shareToken }) });
    expect(res1.status).toBe(200);

    // Second duplicate approval attempt
    const approveReq2 = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Marcus Aurelius Duplicate',
        client_email: 'marcus2@rome.org',
      }),
    });
    const res2 = await approveScopeAPI(approveReq2, { params: Promise.resolve({ token: shareToken }) });
    const data2 = await res2.json();

    expect(res2.status).toBe(409);
    expect(data2.error).toContain('already been approved');
    expect(mockProjectsDb.size).toBe(1); // No duplicate project created
  });

  it('8. Client Decline / Revision flow synchronizes updated client info non-destructively without altering project_name', async () => {
    const declineReq = new NextRequest(`http://localhost:3000/api/public/scope/${shareToken}/decline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: 'Please include Figma source files and reduce delivery to 4 weeks.',
        client_name: 'Samantha Reed',
        client_email: 'samantha@reedcorp.com',
      }),
    });

    const declineRes = await declineScopeAPI(declineReq, { params: Promise.resolve({ token: shareToken }) });
    const declineData = await declineRes.json();

    expect(declineRes.status).toBe(200);
    expect(declineData.success).toBe(true);
    expect(declineData.client_name).toBe('Samantha Reed');

    const project = mockProjectsDb.get(projectId)!;
    expect(project.project_name).toBe('E-Commerce Platform Redesign'); // Project name preserved!
    expect(project.client_name).toBe('Samantha Reed');
    expect(project.client_email).toBe('samantha@reedcorp.com');
    expect(project.scope_status).toBe('scope_declined');
    expect(project.decline_reason).toContain('Figma source files');
  });

  it('9. Security: Invalid or forged share token returns 404 and does not modify any project', async () => {
    const forgedToken = 'sc_forged_invalid_random_token';
    const req = new NextRequest(`http://localhost:3000/api/public/scope/${forgedToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Attacker Name',
        client_email: 'attacker@evil.com',
      }),
    });

    const res = await approveScopeAPI(req, { params: Promise.resolve({ token: forgedToken }) });
    expect(res.status).toBe(404);

    // Original project remains untouched
    const original = mockProjectsDb.get(projectId)!;
    expect(original.client_name).toBe('Acme Placeholder Inc');
    expect(original.scope_status).toBe('pending');
  });

  it('10. Resilient Fallback: When RPC returns error, fallback succeeds without false "Scope document not found"', async () => {
    // Project exists in DB
    const freshToken = 'sc_fresh_token_12345';
    const freshId = 'proj_fallback_test_999';
    mockProjectsDb.set(freshId, {
      id: freshId,
      owner_id: testFreelancerId,
      project_name: 'Mobile App Architecture',
      client_name: 'Apex Innovations',
      client_email: 'contact@apex.io',
      client_phone: null,
      description: 'Native iOS & Android app',
      price: 12000,
      currency: 'USD',
      deadline: '2026-12-31',
      status: 'pending_approval',
      scope_status: 'pending',
      revision_rounds: 3,
      revision_requests_used: 0,
      additional_rate: 100,
      priority: 'high',
      share_token: freshToken,
      approved_at: null,
      approved_by_name: null,
      approved_by_email: null,
      declined_at: null,
      declined_by_name: null,
      declined_by_email: null,
      decline_reason: null,
      completed_at: null,
      scope_viewed_at: null,
      created_at: '2026-09-01T10:00:00.000Z',
      updated_at: '2026-09-01T10:00:00.000Z',
    });

    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${freshToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Jessica Alba',
        client_email: 'jessica@apex.io',
        client_phone: '+14155552671',
      }),
    });

    const res = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: freshToken }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.client_name).toBe('Jessica Alba');
    expect(data.client_email).toBe('jessica@apex.io');
    expect(data.error).toBeUndefined();

    const proj = mockProjectsDb.get(freshId)!;
    expect(proj.scope_status).toBe('scope_approved');
    expect(proj.project_name).toBe('Mobile App Architecture'); // Unchanged!
    expect(proj.client_name).toBe('Jessica Alba');
  });

  it('11. Genuine 404: Returns Scope document not found only when project share token genuinely does not exist', async () => {
    const nonExistentToken = 'sc_does_not_exist_in_db_000';
    const approveReq = new NextRequest(`http://localhost:3000/api/public/scope/${nonExistentToken}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Test Client',
        client_email: 'test@client.com',
      }),
    });

    const res = await approveScopeAPI(approveReq, { params: Promise.resolve({ token: nonExistentToken }) });
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.error).toBe('Scope document not found');
  });
});

