import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { localProjectRequestStore, StoredProjectRequest } from '@/lib/project-requests/store';
import { POST as convertRequest } from '@/app/api/project-requests/[id]/convert/route';
import { CreateProjectFromRequestModal } from '@/components/freelancer/CreateProjectFromRequestModal';
import { ToastProvider } from '@/components/ToastContext';
import { NextRequest } from 'next/server';

let mockRequestsMap = new Map<string, any>();
let mockProjectsMap = new Map<string, any>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: 'user_freelancer_99', email: 'freelancer@example.com' } },
        error: null,
      }),
    },
    rpc: async (funcName: string, args: any) => {
      if (funcName === 'convert_project_request_to_project') {
        const reqId = args.p_request_id;
        const req = mockRequestsMap.get(reqId);
        if (!req) {
          return { data: { success: false, error: 'Not found', code: 404 }, error: null };
        }

        if (req.status === 'accepted' && req.project_id) {
          const proj = mockProjectsMap.get(req.project_id);
          return {
            data: {
              success: true,
              already_converted: true,
              project_id: req.project_id,
              share_token: proj?.share_token || 'sc_existing_77',
              request: req,
            },
            error: null,
          };
        }

        const newProjId = `proj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const shareToken = `sc_${Math.random().toString(36).substring(2, 10)}`;

        const proj = {
          id: newProjId,
          owner_id: args.p_user_id,
          project_name: args.p_name || req.title,
          client_name: args.p_client_name || req.client_name,
          share_token: shareToken,
        };
        mockProjectsMap.set(newProjId, proj);

        const updatedReq = {
          ...req,
          status: 'accepted',
          project_id: newProjId,
        };
        mockRequestsMap.set(reqId, updatedReq);
        localProjectRequestStore.update(reqId, { status: 'accepted', project_id: newProjId });

        return {
          data: {
            success: true,
            project_id: newProjId,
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

describe('Verqio — Premium Two-Tab Project Workspace (Create Project from Request)', () => {
  const sampleRequest: StoredProjectRequest = {
    id: 'req_workspace_test_1',
    freelancer_id: 'user_freelancer_99',
    client_id: null,
    project_id: null,
    client_name: 'Dhanashree Shinde',
    client_email: 'dhanashree@example.com',
    client_phone: '+919876543210',
    whatsapp_number: '+919876543210',
    title: 'E-commerce Website & Admin Portal',
    description: 'I need a fast e-commerce store with admin dashboard and Razorpay payment gateway.',
    deliverables: '1. Customer Web Store\n2. Admin Management Portal\n3. Payment Gateway Integration',
    target_deadline: '2026-10-31',
    estimated_budget: 65000,
    currency: 'INR',
    additional_requirements: 'Must have WhatsApp notifications enabled.',
    status: 'pending_review',
    created_at: '2026-08-25T10:00:00.000Z',
    updated_at: '2026-08-25T10:00:00.000Z',
  };

  beforeEach(() => {
    mockRequestsMap.clear();
    mockProjectsMap.clear();
    localProjectRequestStore.clearAll();

    const created = localProjectRequestStore.create({
      freelancer_id: sampleRequest.freelancer_id,
      client_name: sampleRequest.client_name,
      client_email: sampleRequest.client_email,
      client_phone: sampleRequest.client_phone,
      whatsapp_number: sampleRequest.whatsapp_number,
      title: sampleRequest.title,
      description: sampleRequest.description,
      deliverables: sampleRequest.deliverables,
      target_deadline: sampleRequest.target_deadline,
      estimated_budget: sampleRequest.estimated_budget,
      currency: sampleRequest.currency,
      additional_requirements: sampleRequest.additional_requirements,
      status: 'pending_review',
    });

    mockRequestsMap.set(created.id, { ...created });
  });

  it('1. Renders the centered workspace with header, two tabs, and fixed footer', () => {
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

    // Two Tabs with Subtitles
    expect(html).toContain('01');
    expect(html).toContain('Client Requirements');
    expect(html).toContain('Original submission from client');

    expect(html).toContain('02');
    expect(html).toContain('Build Project');
    expect(html).toContain('Create the official project');

    // Fixed Footer with Cancel on left and Next on right
    expect(html).toContain('modal-workspace-footer');
    expect(html).toContain('Cancel');
    expect(html).toContain('Next: Build Project');
  });

  it('2. Tab 01 displays original client submission as read-only snapshot with text wrapping', () => {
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

    expect(html).toContain('ORIGINAL CLIENT SUBMISSION');
    expect(html).toContain('Read-only');
    expect(html).toContain('Dhanashree Shinde');
    expect(html).toContain('dhanashree@example.com');
    expect(html).toContain('+919876543210');
    expect(html).toContain('E-commerce Website &amp; Admin Portal');
    expect(html).toContain('I need a fast e-commerce store with admin dashboard and Razorpay payment gateway.');
    expect(html).toContain('1. Customer Web Store');
    expect(html).toContain('2026-10-31');
    expect(html).toContain('65,000 INR');
    expect(html).toContain('req-card-wrap');
  });

  it('3. Converts request into official project upon clicking Create Project without modifying raw request', async () => {
    const storedReq = localProjectRequestStore.list()[0];
    expect(storedReq).toBeDefined();

    const payload = {
      name: 'Dhanashree E-commerce Platform',
      client_name: 'Dhanashree Shinde',
      client_email: 'dhanashree@example.com',
      price: 70000,
      currency: 'INR',
      deadline: '2026-11-05',
      description: 'Professional responsive e-commerce web platform.',
      deliverables: ['Responsive Storefront', 'Admin Dashboard', 'Razorpay Payment Gateway'],
      included: ['UI/UX Implementation', 'Backend integration', 'QA testing'],
      excluded: ['Hosting server costs', 'Domain purchase'],
      revision_rounds: 3,
      additional_rate: 1500,
    };

    const req = new NextRequest(`http://localhost:3000/api/project-requests/${storedReq.id}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const res = await convertRequest(req, { params: Promise.resolve({ id: storedReq.id }) });
    expect(res.status).toBe(201);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.project_id).toBeDefined();
    expect(data.share_token).toMatch(/^sc_/);

    // Request is marked accepted and linked
    const updatedReq = localProjectRequestStore.getById(storedReq.id);
    expect(updatedReq?.project_id).toBe(data.project_id);
    expect(updatedReq?.status).toBe('accepted');

    // Original request text remains completely unmutated
    expect(updatedReq?.title).toBe(sampleRequest.title);
    expect(updatedReq?.description).toBe(sampleRequest.description);
    expect(updatedReq?.estimated_budget).toBe(sampleRequest.estimated_budget);
  });

  it('4. Idempotency: Repeating convert on converted request returns existing project without duplicate creation', async () => {
    const storedReq = localProjectRequestStore.list()[0];

    const payload = {
      name: 'Platform',
      client_name: 'Dhanashree',
      price: 70000,
      currency: 'INR',
      deliverables: ['Storefront'],
    };

    const req1 = new NextRequest(`http://localhost:3000/api/project-requests/${storedReq.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const res1 = await convertRequest(req1, { params: Promise.resolve({ id: storedReq.id }) });
    const data1 = await res1.json();

    const req2 = new NextRequest(`http://localhost:3000/api/project-requests/${storedReq.id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const res2 = await convertRequest(req2, { params: Promise.resolve({ id: storedReq.id }) });
    const data2 = await res2.json();

    expect(data2.success).toBe(true);
    expect(data2.project_id).toBe(data1.project_id);
    expect(data2.already_converted).toBe(true);
  });
});
