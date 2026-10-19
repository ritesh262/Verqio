import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { localProjectRequestStore, StoredProjectRequest } from '@/lib/project-requests/store';
import { POST as convertRequest } from '@/app/api/project-requests/[id]/convert/route';
import { POST as acceptRequest } from '@/app/api/project-requests/[id]/accept/route';
import { CreateProjectFromRequestModal } from '@/components/freelancer/CreateProjectFromRequestModal';
import { ToastProvider } from '@/components/ToastContext';
import { NextRequest } from 'next/server';

const mockFreelancerId = 'fl_usr_test_123';
let mockDatabaseRequests = new Map<string, any>();
let mockDatabaseProjects = new Map<string, any>();
let mockRpcShouldFail = false;
let mockDbInsertShouldFail = false;

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => '/project-requests',
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: mockFreelancerId, email: 'freelancer@verqio.com' } },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: (fields?: string) => ({
        eq: (col: string, val: any) => ({
          single: async () => {
            if (table === 'project_requests') {
              const req = mockDatabaseRequests.get(val);
              if (!req) return { data: null, error: { message: 'Not found', code: 'PGRST116' } };
              return { data: { ...req }, error: null };
            }
            if (table === 'projects') {
              const proj = mockDatabaseProjects.get(val);
              if (!proj) return { data: null, error: { message: 'Not found', code: 'PGRST116' } };
              return { data: { ...proj }, error: null };
            }
            return { data: null, error: null };
          },
        }),
      }),
      insert: (records: any) => {
        if (mockDbInsertShouldFail) {
          return {
            select: () => ({
              single: async () => ({ data: null, error: { message: 'Database insert connection failure', code: '500' } }),
            }),
          };
        }
        if (table === 'projects') {
          const rec = Array.isArray(records) ? records[0] : records;
          const newId = rec.id || `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          const fullProj = { ...rec, id: newId };
          mockDatabaseProjects.set(newId, fullProj);
          return {
            select: () => ({
              single: async () => ({ data: fullProj, error: null }),
            }),
          };
        }
        if (table === 'scope_items') {
          return { data: null, error: null };
        }
        return {
          select: () => ({
            single: async () => ({ data: records, error: null }),
          }),
        };
      },
      update: (updates: any) => ({
        eq: (col: string, val: any) => ({
          select: () => ({
            single: async () => {
              if (table === 'project_requests') {
                const req = mockDatabaseRequests.get(val);
                if (req) {
                  const updated = { ...req, ...updates };
                  mockDatabaseRequests.set(val, updated);
                  return { data: updated, error: null };
                }
              }
              return { data: null, error: null };
            },
          }),
        }),
      }),
      delete: () => ({
        eq: (col: string, val: any) => {
          if (table === 'projects') {
            mockDatabaseProjects.delete(val);
          }
          return { data: null, error: null };
        },
      }),
    }),
    rpc: async (funcName: string, args: any) => {
      if (mockRpcShouldFail) {
        return { data: null, error: { message: 'Database RPC function error', code: 'PGRST202' } };
      }

      if (funcName === 'convert_project_request_to_project') {
        const reqId = args.p_request_id;
        const req = mockDatabaseRequests.get(reqId);
        if (!req) {
          return { data: { success: false, error: 'Project request not found', code: 404 }, error: null };
        }
        if (req.freelancer_id !== args.p_user_id) {
          return { data: { success: false, error: 'Unauthorized', code: 403 }, error: null };
        }

        // Idempotency check
        if (req.status === 'accepted' && req.project_id) {
          const proj = mockDatabaseProjects.get(req.project_id);
          return {
            data: {
              success: true,
              already_converted: true,
              already_accepted: true,
              project_id: req.project_id,
              share_token: proj?.share_token || 'sc_existing_123',
              request: req,
            },
            error: null,
          };
        }

        const newProjectId = `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const shareToken = `sc_${Math.random().toString(36).substring(2, 10)}`;

        const createdProject = {
          id: newProjectId,
          owner_id: args.p_user_id,
          project_name: args.p_name || req.title,
          client_name: args.p_client_name || req.client_name,
          client_email: args.p_client_email || req.client_email,
          description: args.p_description || req.description,
          price: args.p_price !== undefined ? args.p_price : req.estimated_budget,
          currency: args.p_currency || req.currency,
          deadline: args.p_deadline || req.target_deadline,
          status: 'pending_approval',
          scope_status: 'pending',
          revision_rounds: args.p_revision_rounds || 2,
          revision_requests_used: 0,
          additional_rate: args.p_additional_rate || 75,
          priority: args.p_priority || 'standard',
          share_token: shareToken,
        };

        mockDatabaseProjects.set(newProjectId, createdProject);

        // Update request row in database
        const updatedReq = {
          ...req,
          status: 'accepted',
          project_id: newProjectId,
          updated_at: new Date().toISOString(),
        };
        mockDatabaseRequests.set(reqId, updatedReq);

        return {
          data: {
            success: true,
            project_id: newProjectId,
            share_token: shareToken,
            request: updatedReq,
          },
          error: null,
        };
      }

      return { data: null, error: { message: 'Function not found' } };
    },
  }),
}));

describe('Verqio — Convert Client Request Directly into Official Project via Atomic RPC', () => {
  let sampleRequest: StoredProjectRequest;

  beforeEach(() => {
    mockDatabaseRequests.clear();
    mockDatabaseProjects.clear();
    mockRpcShouldFail = false;
    mockDbInsertShouldFail = false;

    // Seed mock request
    sampleRequest = {
      id: 'req_test_sample_01',
      freelancer_id: mockFreelancerId,
      client_id: null,
      project_id: null,
      client_name: 'Alice Johnson',
      client_email: 'alice@innovatetech.io',
      title: 'Need a fast SaaS website & billing setup',
      description: 'Hey! We are launching our AI marketing tool next month and need a modern 5-page landing page, user dashboard mockup, and Stripe billing checkout integration ASAP.',
      deliverables: '- 5 landing pages with dark mode\n- Stripe pricing checkout integration\n- Mobile responsive design',
      target_deadline: '2026-10-15',
      estimated_budget: 3500,
      currency: 'USD',
      additional_requirements: 'Must have Google Analytics and SEO meta tags pre-configured.',
      status: 'pending_review',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    mockDatabaseRequests.set(sampleRequest.id, { ...sampleRequest });
  });

  it('1. Preserves original client request intact when converting to official project via RPC', async () => {
    const originalDesc = sampleRequest.description;
    const originalTitle = sampleRequest.title;
    const originalBudget = sampleRequest.estimated_budget;

    const payload = {
      name: 'InnovateTech SaaS Platform — Official Scope',
      client_name: 'Alice Johnson',
      client_email: 'alice@innovatetech.io',
      description: 'Comprehensive 5-page responsive web app with Stripe checkout and automated onboarding.',
      price: 4000,
      currency: 'USD',
      deadline: '2026-10-20',
      revision_rounds: 3,
      additional_rate: 85,
      deliverables: [
        '5 responsive marketing page layouts',
        'Stripe billing checkout integration',
        'Mobile & tablet optimization',
      ],
      included: ['SEO meta tags', 'Analytics integration', '3 revision rounds'],
      excluded: ['Copywriting services', 'Domain hosting charges'],
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.project_id).toBeDefined();
    expect(data.share_token).toMatch(/^sc_/);

    // Verify original client request in database is updated with project_id but original fields remain preserved
    const updated = mockDatabaseRequests.get(sampleRequest.id);
    expect(updated).toBeDefined();
    expect(updated?.project_id).toBe(data.project_id);
    expect(updated?.status).toBe('accepted');
    expect(updated?.title).toBe(originalTitle);
    expect(updated?.description).toBe(originalDesc);
    expect(updated?.estimated_budget).toBe(originalBudget);
  });

  it('2. Enforces idempotency: Duplicate convert calls return existing project without creating duplicates', async () => {
    const payload = {
      name: 'InnovateTech SaaS Platform',
      client_name: 'Alice Johnson',
      price: 3500,
      currency: 'USD',
    };

    // First call
    const req1 = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const res1 = await convertRequest(req1, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data1 = await res1.json();
    const firstProjectId = data1.project_id;
    expect(firstProjectId).toBeDefined();

    // Second call on same request
    const req2 = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const res2 = await convertRequest(req2, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data2 = await res2.json();

    expect(data2.success).toBe(true);
    expect(data2.project_id).toBe(firstProjectId);
    expect(data2.already_converted).toBe(true);
    expect(mockDatabaseProjects.size).toBe(1); // Only 1 project created in database
  });

  it('3. Renders centered two-tab project workspace with read-only client requirements and official project builder tabs', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <CreateProjectFromRequestModal
          request={sampleRequest}
          isOpen={true}
          onClose={() => {}}
          onRefresh={() => {}}
        />
      </ToastProvider>
    );

    // Workspace Header
    expect(html).toContain('Create Project from Client Request');
    expect(html).toContain('Review the client&#x27;s original requirements and organize them into your official project.');

    // Two Main Tabs
    expect(html).toContain('01');
    expect(html).toContain('Client Requirements');
    expect(html).toContain('Original submission from client');
    expect(html).toContain('02');
    expect(html).toContain('Build Project');
    expect(html).toContain('Create the official project');

    // Tab 01: Original Client Submission
    expect(html).toContain('ORIGINAL CLIENT SUBMISSION');
    expect(html).toContain('Read-only');
    expect(html).toContain('Alice Johnson');
    expect(html).toContain('alice@innovatetech.io');
    expect(html).toContain('Need a fast SaaS website &amp; billing setup');
    expect(html).toContain('Must have Google Analytics and SEO meta tags pre-configured.');
    expect(html).toContain('Next: Build Project');
  });

  it('4. Accept route also uses the same atomic RPC and supports idempotency', async () => {
    const customPayload = {
      name: 'Custom Structured Name',
      client_name: 'Alice Johnson',
      price: 5000,
      currency: 'USD',
      deliverables: ['Custom scope 1', 'Custom scope 2'],
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/accept`, {
      method: 'POST',
      body: JSON.stringify(customPayload),
    });

    const res = await acceptRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.project_id).toBeDefined();
    expect(data.share_token).toMatch(/^sc_/);

    const updated = mockDatabaseRequests.get(sampleRequest.id);
    expect(updated?.project_id).toBe(data.project_id);
    expect(updated?.status).toBe('accepted');
  });

  it('5. Fallback executes atomic direct transaction when RPC fails, initializing revision_requests_used to 0', async () => {
    mockRpcShouldFail = true;

    const payload = {
      name: 'Fallback Converted Project',
      client_name: 'Alice Johnson',
      price: 5500,
      currency: 'USD',
      revision_rounds: 3,
      priority: 'high',
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.project_id).toBeDefined();

    const created = mockDatabaseProjects.get(data.project_id);
    expect(created).toBeDefined();
    expect(created.revision_rounds).toBe(3);
    expect(created.revision_requests_used).toBe(0);
    expect(created.priority).toBe('high');

    const updatedReq = mockDatabaseRequests.get(sampleRequest.id);
    expect(updatedReq.status).toBe('accepted');
    expect(updatedReq.project_id).toBe(data.project_id);
  });

  it('6. Renders Project Priority field with Standard, High, and Urgent options and defaults to Standard', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <CreateProjectFromRequestModal
          request={sampleRequest}
          isOpen={true}
          onClose={() => {}}
          onRefresh={() => {}}
          initialTab="build"
        />
      </ToastProvider>
    );

    // Section header
    expect(html).toContain('TERMS &amp; PROJECT PRIORITY');
    expect(html).toContain('Included Revision Rounds');
    expect(html).toContain('Project Priority');

    // Priority options
    expect(html).toContain('value="standard"');
    expect(html).toContain('Standard');
    expect(html).toContain('value="high"');
    expect(html).toContain('High');
    expect(html).toContain('value="urgent"');
    expect(html).toContain('Urgent');

    // Does NOT render removed additional work rate
    expect(html).not.toContain('Additional Work Rate');
  });

  it('7. Selected priority (High / Urgent) persists when converting a request into a project', async () => {
    const payload = {
      name: 'High Priority Project',
      client_name: 'Alice Johnson',
      price: 6000,
      currency: 'USD',
      priority: 'high',
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.success).toBe(true);

    const created = mockDatabaseProjects.get(data.project_id);
    expect(created).toBeDefined();
    expect(created.priority).toBe('high');
    expect(created.revision_requests_used).toBe(0);
  });

  it('8. Rejects invalid priority values with HTTP 400', async () => {
    const payload = {
      name: 'Invalid Priority Project',
      client_name: 'Alice Johnson',
      price: 5000,
      priority: 'critical_emergency',
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toContain('Invalid project priority');
  });

  it('9. Priority does not change project pricing or introduce automatic fees', async () => {
    const standardPrice = 4500;

    // Standard priority project
    const payloadStandard = {
      name: 'Standard Priority Project',
      client_name: 'Alice Johnson',
      price: standardPrice,
      currency: 'USD',
      priority: 'standard',
    };
    const req1 = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payloadStandard),
    });
    const res1 = await convertRequest(req1, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data1 = await res1.json();
    const proj1 = mockDatabaseProjects.get(data1.project_id);
    expect(proj1.price).toBe(standardPrice);

    // Urgent priority project on fresh request
    const urgentRequest: StoredProjectRequest = {
      ...sampleRequest,
      id: 'req_test_urgent_99',
    };
    mockDatabaseRequests.set(urgentRequest.id, urgentRequest);

    const payloadUrgent = {
      name: 'Urgent Priority Project',
      client_name: 'Alice Johnson',
      price: standardPrice,
      currency: 'USD',
      priority: 'urgent',
    };
    const req2 = new NextRequest(`http://localhost:3000/api/project-requests/${urgentRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payloadUrgent),
    });
    const res2 = await convertRequest(req2, { params: Promise.resolve({ id: urgentRequest.id }) });
    const data2 = await res2.json();
    const proj2 = mockDatabaseProjects.get(data2.project_id);
    
    // Price must be identical to standardPrice with zero surcharge
    expect(proj2.price).toBe(standardPrice);
    expect(proj2.priority).toBe('urgent');
  });

  it('10. Defaults priority to standard when omitted in conversion payload', async () => {
    const payloadWithoutPriority = {
      name: 'Default Priority Project',
      client_name: 'Alice Johnson',
      price: 3200,
      currency: 'USD',
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payloadWithoutPriority),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(201);
    const created = mockDatabaseProjects.get(data.project_id);
    expect(created.priority).toBe('standard');
    expect(created.revision_requests_used).toBe(0);
  });

  it('11. Returns 500 and does not leave orphaned records when direct database insert fails', async () => {
    mockRpcShouldFail = true;
    mockDbInsertShouldFail = true;

    const payload = {
      name: 'Failing Insert Project',
      client_name: 'Alice Johnson',
      price: 5000,
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${sampleRequest.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: sampleRequest.id }) });
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toContain('Database transaction failed');
    expect(mockDatabaseProjects.size).toBe(0);

    const untouchedReq = mockDatabaseRequests.get(sampleRequest.id);
    expect(untouchedReq.status).toBe('pending_review');
    expect(untouchedReq.project_id).toBeNull();
  });
});
