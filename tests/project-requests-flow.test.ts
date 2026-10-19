import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getProjectRequests, POST as createProjectRequest } from '@/app/api/project-requests/route';
import { GET as getProjectRequestById } from '@/app/api/project-requests/[id]/route';
import { POST as clarifyProjectRequest } from '@/app/api/project-requests/[id]/clarification/route';
import { POST as declineProjectRequest } from '@/app/api/project-requests/[id]/decline/route';
import { createProjectRequestSchema } from '@/lib/validations/schemas';
import { shouldSendEmailNotification, shouldSendSmsNotification, shouldShowInAppNotification, DEFAULT_NOTIFICATION_PREFERENCES } from '@/lib/notifications/preferences';

const mockFreelancerId = 'usr_freelancer_123';
let mockDbRequests: any[] = [];
let mockDbShouldFail = false;
let mockAuthUser: any = { id: mockFreelancerId, email: 'freelancer@test.com' };

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: mockAuthUser },
        error: mockAuthUser ? null : { message: 'Auth session missing' },
      }),
    },
    from: (table: string) => {
      if (table === 'project_requests') {
        return {
          select: (cols?: string) => {
            let filtered = [...mockDbRequests];
            const builder: any = {
              eq: (col: string, val: string) => {
                filtered = filtered.filter((r) => r[col] === val);
                return builder;
              },
              or: (clause: string) => {
                // Parse OR clauses like "freelancer_id.eq.xxx,client_id.eq.yyy,client_email.eq.zzz"
                const parts = clause.split(',').map((p) => p.trim());
                filtered = filtered.filter((r) => {
                  return parts.some((part) => {
                    const match = part.match(/^([a-zA-Z0-9_]+)\.([a-z]+)\.(.+)$/);
                    if (!match) return false;
                    const [, col, op, targetVal] = match;
                    if (op === 'eq') {
                      return r[col] === targetVal;
                    }
                    return false;
                  });
                });
                return builder;
              },
              order: (col: string, opts: any) => {
                filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                return builder;
              },
              single: async () => {
                if (mockDbShouldFail) return { data: null, error: { message: 'DB error', code: 'PGRST500' } };
                const item = filtered[0] || null;
                return { data: item, error: item ? null : { message: 'Not found' } };
              },
              then: (resolve: any) => {
                if (mockDbShouldFail) {
                  resolve({ data: null, error: { message: 'Database connection failed', code: 'PGRST500' } });
                } else {
                  resolve({ data: filtered, error: null });
                }
              },
            };
            return builder;
          },
          insert: (dataToInsert: any) => ({
            select: () => ({
              single: async () => {
                if (mockDbShouldFail) return { data: null, error: { message: 'Insert failed', code: 'PGRST500' } };
                const newRecord = {
                  ...dataToInsert,
                  id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };
                mockDbRequests.push(newRecord);
                return { data: newRecord, error: null };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (col: string, val: string) => ({
              select: () => ({
                single: async () => {
                  if (mockDbShouldFail) return { data: null, error: { message: 'Update failed', code: 'PGRST500' } };
                  const idx = mockDbRequests.findIndex((r) => r[col] === val);
                  if (idx === -1) return { data: null, error: { message: 'Not found' } };
                  mockDbRequests[idx] = { ...mockDbRequests[idx], ...updates };
                  return { data: mockDbRequests[idx], error: null };
                },
              }),
            }),
          }),
        };
      }

      if (table === 'activity_events') {
        return {
          insert: async () => ({ data: null, error: null }),
        };
      }

      return {
        select: () => ({ single: async () => ({ data: null, error: null }) }),
      };
    },
  }),
}));

describe('Project Requests Data Store & Validations Flow', () => {
  beforeEach(() => {
    mockDbRequests = [];
    mockDbShouldFail = false;
    mockAuthUser = { id: mockFreelancerId, email: 'freelancer@test.com' };
  });

  it('1. validates correct project request schemas and character limits', () => {
    const validData = {
      freelancer_id: 'usr_freelancer_123',
      client_name: 'Jane Client',
      client_email: 'jane@example.com',
      title: 'E-Commerce Platform Redesign',
      description: 'We need a modern, high-converting checkout experience for our Shopify storefront.',
      deliverables: 'Homepage UI\nCheckout integration\nAnalytics setup',
      target_deadline: '2026-11-30',
      estimated_budget: 8500,
      currency: 'USD' as const,
      additional_requirements: 'Must follow existing brand palette',
    };

    const parsed = createProjectRequestSchema.safeParse(validData);
    expect(parsed.success).toBe(true);

    // Title max length test (> 100 chars)
    const longTitleData = {
      ...validData,
      title: 'A'.repeat(101),
    };
    const parsedLongTitle = createProjectRequestSchema.safeParse(longTitleData);
    expect(parsedLongTitle.success).toBe(false);

    // Description max length test (> 2000 chars)
    const longDescData = {
      ...validData,
      description: 'B'.repeat(2001),
    };
    const parsedLongDesc = createProjectRequestSchema.safeParse(longDescData);
    expect(parsedLongDesc.success).toBe(false);

    // Deliverables max length test (> 1000 chars)
    const longDeliverablesData = {
      ...validData,
      deliverables: 'C'.repeat(1001),
    };
    const parsedLongDeliv = createProjectRequestSchema.safeParse(longDeliverablesData);
    expect(parsedLongDeliv.success).toBe(false);
  });

  it('2. persists project request directly to Supabase and returns created row', async () => {
    const payload = {
      freelancer_id: mockFreelancerId,
      client_name: 'Client Alpha',
      client_email: 'alpha@test.com',
      client_phone: '+15551234567',
      whatsapp_number: '+15551234567',
      title: 'Mobile App Project',
      description: 'Native iOS & Android app',
      estimated_budget: 12000,
      currency: 'USD',
    };

    const req = new NextRequest('http://localhost:3000/api/project-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await createProjectRequest(req);
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.request.id).toBeDefined();
    expect(data.request.status).toBe('pending_review');
    expect(data.request.title).toBe('Mobile App Project');
    expect(data.request.client_phone).toBe('+15551234567');
    expect(data.request.whatsapp_number).toBe('+15551234567');
    expect(mockDbRequests.length).toBe(1);
    expect(mockDbRequests[0].id).toBe(data.request.id);
    expect(mockDbRequests[0].client_phone).toBe('+15551234567');
    expect(mockDbRequests[0].whatsapp_number).toBe('+15551234567');
  });

  it('3. lists project requests from database with accurate counts and status filtering for all filter tabs', async () => {
    // Seed 4 requests in database across different statuses
    mockDbRequests = [
      {
        id: 'req_1',
        freelancer_id: mockFreelancerId,
        client_name: 'Client 1',
        client_email: 'c1@test.com',
        title: 'Project 1',
        description: 'Desc 1',
        status: 'pending_review',
        created_at: new Date('2026-08-28T10:00:00Z').toISOString(),
      },
      {
        id: 'req_2',
        freelancer_id: mockFreelancerId,
        client_name: 'Client 2',
        client_email: 'c2@test.com',
        title: 'Project 2',
        description: 'Desc 2',
        status: 'clarification_requested',
        created_at: new Date('2026-08-28T11:00:00Z').toISOString(),
      },
      {
        id: 'req_3',
        freelancer_id: mockFreelancerId,
        client_name: 'Client 3',
        client_email: 'c3@test.com',
        title: 'Project 3',
        description: 'Desc 3',
        status: 'accepted',
        created_at: new Date('2026-08-28T12:00:00Z').toISOString(),
      },
      {
        id: 'req_4',
        freelancer_id: mockFreelancerId,
        client_name: 'Client 4',
        client_email: 'c4@test.com',
        title: 'Project 4',
        description: 'Desc 4',
        status: 'declined',
        created_at: new Date('2026-08-28T13:00:00Z').toISOString(),
      },
      {
        id: 'req_5',
        freelancer_id: mockFreelancerId,
        client_name: 'Client 5',
        client_email: 'c5@test.com',
        title: 'Project 5',
        description: 'Desc 5',
        status: 'converted',
        created_at: new Date('2026-08-28T14:00:00Z').toISOString(),
      },
    ];

    // Filter: all
    const reqAll = new NextRequest('http://localhost:3000/api/project-requests?status=all');
    const resAll = await getProjectRequests(reqAll);
    const dataAll = await resAll.json();

    expect(resAll.status).toBe(200);
    expect(dataAll.requests.length).toBe(5);
    expect(dataAll.counts.total).toBe(5);
    expect(dataAll.counts.pending).toBe(1);
    expect(dataAll.counts.clarification).toBe(1);
    expect(dataAll.counts.accepted).toBe(2);
    expect(dataAll.counts.declined).toBe(1);

    // Filter: pending_review
    const reqPending = new NextRequest('http://localhost:3000/api/project-requests?status=pending_review');
    const resPending = await getProjectRequests(reqPending);
    const dataPending = await resPending.json();
    expect(resPending.status).toBe(200);
    expect(dataPending.requests.length).toBe(1);
    expect(dataPending.requests[0].id).toBe('req_1');
    expect(dataPending.counts.total).toBe(5); // Counts remain global

    // Filter: clarification_requested
    const reqClarify = new NextRequest('http://localhost:3000/api/project-requests?status=clarification_requested');
    const resClarify = await getProjectRequests(reqClarify);
    const dataClarify = await resClarify.json();
    expect(resClarify.status).toBe(200);
    expect(dataClarify.requests.length).toBe(1);
    expect(dataClarify.requests[0].id).toBe('req_2');

    // Filter: accepted (should include both 'accepted' and 'converted')
    const reqAccepted = new NextRequest('http://localhost:3000/api/project-requests?status=accepted');
    const resAccepted = await getProjectRequests(reqAccepted);
    const dataAccepted = await resAccepted.json();
    expect(resAccepted.status).toBe(200);
    expect(dataAccepted.requests.length).toBe(2);
    expect(dataAccepted.requests.map((r: any) => r.id)).toContain('req_3');
    expect(dataAccepted.requests.map((r: any) => r.id)).toContain('req_5');

    // Filter: declined
    const reqDeclined = new NextRequest('http://localhost:3000/api/project-requests?status=declined');
    const resDeclined = await getProjectRequests(reqDeclined);
    const dataDeclined = await resDeclined.json();
    expect(resDeclined.status).toBe(200);
    expect(dataDeclined.requests.length).toBe(1);
    expect(dataDeclined.requests[0].id).toBe('req_4');

    // Status aliases (e.g. pending instead of pending_review, clarification instead of clarification_requested)
    const reqPendingAlias = new NextRequest('http://localhost:3000/api/project-requests?status=pending');
    const resPendingAlias = await getProjectRequests(reqPendingAlias);
    const dataPendingAlias = await resPendingAlias.json();
    expect(resPendingAlias.status).toBe(200);
    expect(dataPendingAlias.requests.length).toBe(1);
    expect(dataPendingAlias.requests[0].id).toBe('req_1');

    const reqClarifyAlias = new NextRequest('http://localhost:3000/api/project-requests?status=clarification');
    const resClarifyAlias = await getProjectRequests(reqClarifyAlias);
    const dataClarifyAlias = await resClarifyAlias.json();
    expect(resClarifyAlias.status).toBe(200);
    expect(dataClarifyAlias.requests.length).toBe(1);
    expect(dataClarifyAlias.requests[0].id).toBe('req_2');
  });

  it('3b. retrieves requests for client user using client ownership logic', async () => {
    const mockClientId = 'usr_client_999';
    mockAuthUser = { id: mockClientId, email: 'client999@test.com' };

    mockDbRequests = [
      {
        id: 'req_client_1',
        freelancer_id: 'some_other_freelancer',
        client_id: mockClientId,
        client_name: 'Client 999',
        client_email: 'client999@test.com',
        title: 'Client Project 1',
        description: 'Desc',
        status: 'pending_review',
        created_at: new Date('2026-08-28T10:00:00Z').toISOString(),
      },
      {
        id: 'req_unrelated',
        freelancer_id: 'some_other_freelancer',
        client_id: 'another_client',
        client_name: 'Other',
        client_email: 'other@test.com',
        title: 'Other Project',
        description: 'Other Desc',
        status: 'pending_review',
        created_at: new Date('2026-08-28T09:00:00Z').toISOString(),
      },
    ];

    // Query with explicit role=client
    const reqClientRole = new NextRequest('http://localhost:3000/api/project-requests?role=client&status=all');
    const resClientRole = await getProjectRequests(reqClientRole);
    const dataClientRole = await resClientRole.json();

    expect(resClientRole.status).toBe(200);
    expect(dataClientRole.requests.length).toBe(1);
    expect(dataClientRole.requests[0].id).toBe('req_client_1');

    // Query with default role detection
    const reqDefault = new NextRequest('http://localhost:3000/api/project-requests?status=all');
    const resDefault = await getProjectRequests(reqDefault);
    const dataDefault = await resDefault.json();

    expect(resDefault.status).toBe(200);
    expect(dataDefault.requests.length).toBe(1);
    expect(dataDefault.requests[0].id).toBe('req_client_1');
  });

  it('4. returns 401 Unauthorized if user is not authenticated', async () => {
    mockAuthUser = null;

    const req = new NextRequest('http://localhost:3000/api/project-requests?status=all');
    const res = await getProjectRequests(req);
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('5. handles clarification and decline transitions by updating database rows permanently', async () => {
    const initialReq = {
      id: 'req_clarify_test',
      freelancer_id: mockFreelancerId,
      client_name: 'Client Beta',
      client_email: 'beta@test.com',
      title: 'Clarification Project',
      description: 'Need more details',
      status: 'pending_review',
      created_at: new Date().toISOString(),
    };
    mockDbRequests = [initialReq];

    // 1. Request clarification
    const clarifyReq = new NextRequest('http://localhost:3000/api/project-requests/req_clarify_test/clarification', {
      method: 'POST',
      body: JSON.stringify({ message: 'Can you provide the wireframes?' }),
    });
    const clarifyRes = await clarifyProjectRequest(clarifyReq, { params: Promise.resolve({ id: 'req_clarify_test' }) });
    const clarifyData = await clarifyRes.json();

    expect(clarifyRes.status).toBe(200);
    expect(clarifyData.request.status).toBe('clarification_requested');
    expect(clarifyData.request.clarification_message).toBe('Can you provide the wireframes?');

    // 2. Decline request
    const declineReq = new NextRequest('http://localhost:3000/api/project-requests/req_clarify_test/decline', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Currently at full capacity' }),
    });
    const declineRes = await declineProjectRequest(declineReq, { params: Promise.resolve({ id: 'req_clarify_test' }) });
    const declineData = await declineRes.json();

    expect(declineRes.status).toBe(200);
    expect(declineData.request.status).toBe('declined');
    expect(declineData.request.decline_reason).toBe('Currently at full capacity');
    expect(mockDbRequests[0].status).toBe('declined');
  });

  it('6. returns 500 error when Supabase database operation fails and never falls back to memory', async () => {
    mockDbShouldFail = true;

    const payload = {
      freelancer_id: mockFreelancerId,
      client_name: 'Failing Client',
      client_email: 'fail@test.com',
      title: 'Failing Request',
      description: 'Will fail at database',
    };

    const req = new NextRequest('http://localhost:3000/api/project-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await createProjectRequest(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toContain('Unable to save project request');
    expect(mockDbRequests.length).toBe(0);

    const getReq = new NextRequest('http://localhost:3000/api/project-requests?status=all');
    const getRes = await getProjectRequests(getReq);
    const getData = await getRes.json();

    expect(getRes.status).toBe(500);
    expect(getData.error).toBe('Unable to load project requests. Please try again.');
  });

  it('7. correctly maps project_request notification preferences', () => {
    const prefs = DEFAULT_NOTIFICATION_PREFERENCES;

    expect(shouldShowInAppNotification(prefs, 'project_request_submitted')).toBe(true);
    expect(shouldShowInAppNotification(prefs, 'project_request_accepted')).toBe(true);
    expect(shouldShowInAppNotification(prefs, 'project_request_declined')).toBe(true);
    expect(shouldShowInAppNotification(prefs, 'project_request_clarification_requested')).toBe(true);
    expect(shouldSendSmsNotification(prefs, 'project_request_submitted')).toBe(false);
  });
});
