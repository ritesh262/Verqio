import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { POST as convertRequest } from '@/app/api/project-requests/[id]/convert/route';
import { POST as sendForReview } from '@/app/api/projects/[id]/send-for-review/route';
import { GET as getProject } from '@/app/api/projects/[id]/route';

let mockDatabaseRequests = new Map<string, any>();
let mockDatabaseProjects = new Map<string, any>();
let mockDatabaseActivities: Array<any> = [];

const mockFreelancerId = 'fl_usr_test_123';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
  usePathname: () => '/projects/proj_1',
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: mockFreelancerId, email: 'freelancer@verqio.com' } },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'projects') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                const project = mockDatabaseProjects.get(val);
                if (!project) return { data: null, error: { message: 'Not found' } };
                return { data: project, error: null };
              },
            }),
          }),
          update: (data: any) => ({
            eq: (_col: string, val: string) => {
              const project = mockDatabaseProjects.get(val);
              if (project) {
                mockDatabaseProjects.set(val, { ...project, ...data });
              }
              return Promise.resolve({ data: null, error: null });
            },
          }),
        };
      }
      if (table === 'scope_items' || table === 'scope_exclusions' || table === 'change_requests') {
        return {
          select: () => ({
            eq: () => ({
              order: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === 'activity_events') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              order: () => {
                const events = mockDatabaseActivities.filter((a) => a.project_id === val);
                return Promise.resolve({ data: events, error: null });
              },
            }),
          }),
          insert: async (eventData: any) => {
            if (Array.isArray(eventData)) {
              mockDatabaseActivities.push(...eventData);
            } else {
              mockDatabaseActivities.push(eventData);
            }
            return { data: null, error: null };
          },
        };
      }
      if (table === 'project_requests') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => {
                const req = Array.from(mockDatabaseRequests.values()).find((r) => r.project_id === val || r.id === val);
                return { data: req || null, error: null };
              },
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({ data: null, error: null }),
          }),
        }),
      };
    },
    rpc: async (funcName: string, args: any) => {
      if (funcName === 'convert_project_request_to_project') {
        const req = mockDatabaseRequests.get(args.p_request_id);
        if (!req) return { data: null, error: { message: 'Not found' } };

        const newProjectId = `proj_${Date.now()}`;
        const shareToken = `sc_token_${Date.now()}`;

        const createdProject = {
          id: newProjectId,
          owner_id: args.p_user_id,
          project_name: args.p_name || req.title,
          client_name: args.p_client_name || req.client_name,
          client_email: args.p_client_email || req.client_email,
          price: args.p_price || req.estimated_budget || 1000,
          currency: 'USD',
          status: 'pending_approval',
          scope_status: 'pending',
          share_token: shareToken,
          scope_viewed_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        mockDatabaseProjects.set(newProjectId, createdProject);

        // Update request row
        mockDatabaseRequests.set(args.p_request_id, {
          ...req,
          status: 'accepted',
          project_id: newProjectId,
        });

        // Insert ONLY project_created and project_request_accepted events (NOT scope_sent!)
        mockDatabaseActivities.push(
          {
            project_id: newProjectId,
            event_type: 'project_created',
            actor_type: 'freelancer',
            actor_id: args.p_user_id,
            created_at: new Date().toISOString(),
          },
          {
            project_id: newProjectId,
            event_type: 'project_request_accepted',
            actor_type: 'freelancer',
            actor_id: args.p_user_id,
            created_at: new Date().toISOString(),
          }
        );

        return {
          data: {
            success: true,
            project_id: newProjectId,
            share_token: shareToken,
          },
          error: null,
        };
      }
      return { data: null, error: { message: 'Function not found' } };
    },
  }),
}));

describe('Project Workspace — "Send to Client" Button State Lifecycle', () => {
  beforeEach(() => {
    mockDatabaseRequests.clear();
    mockDatabaseProjects.clear();
    mockDatabaseActivities = [];

    mockDatabaseRequests.set('req_sample_123', {
      id: 'req_sample_123',
      freelancer_id: mockFreelancerId,
      client_name: 'David Miller',
      client_email: 'david@miller.com',
      title: 'Real Estate Portal',
      description: 'Need a portal to list properties',
      status: 'pending_review',
    });
  });

  it('1. Newly converted project initializes with isSent=false and does NOT contain premature scope_sent activity', async () => {
    const convertReq = new NextRequest('http://localhost:3000/api/project-requests/req_sample_123/convert', {
      method: 'POST',
      body: JSON.stringify({ name: 'Real Estate Portal' }),
    });
    const convertRes = await convertRequest(convertReq, { params: Promise.resolve({ id: 'req_sample_123' }) });
    const convertData = await convertRes.json();
    expect(convertRes.status).toBe(201);
    const projectId = convertData.project_id;

    // Fetch project details as workspace page does
    const getReq = new NextRequest(`http://localhost:3000/api/projects/${projectId}`);
    const getRes = await getProject(getReq, { params: Promise.resolve({ id: projectId }) });
    const getData = await getRes.json();

    const activities = getData.project.activities || [];
    const isSent = activities.some((a: any) => a.event_type === 'scope_sent' || a.event_type === 'project_ready_for_review') || !!getData.project.scope_viewed_at;

    // Must be FALSE initially
    expect(isSent).toBe(false);
    expect(activities.some((a: any) => a.event_type === 'scope_sent')).toBe(false);
  });

  it('2. Clicking "Send to Client" triggers send-for-review, records scope_sent, and transitions isSent to true', async () => {
    // 1. Convert project
    const convertReq = new NextRequest('http://localhost:3000/api/project-requests/req_sample_123/convert', {
      method: 'POST',
      body: JSON.stringify({ name: 'Real Estate Portal' }),
    });
    const convertRes = await convertRequest(convertReq, { params: Promise.resolve({ id: 'req_sample_123' }) });
    const convertData = await convertRes.json();
    const projectId = convertData.project_id;

    // 2. Freelancer clicks Send to Client for review
    const sendReq = new NextRequest(`http://localhost:3000/api/projects/${projectId}/send-for-review`, {
      method: 'POST',
    });
    const sendRes = await sendForReview(sendReq, { params: Promise.resolve({ id: projectId }) });
    expect(sendRes.status).toBe(200);

    // 3. Re-fetch project details (simulating page reload or sync update)
    const getReq = new NextRequest(`http://localhost:3000/api/projects/${projectId}`);
    const getRes = await getProject(getReq, { params: Promise.resolve({ id: projectId }) });
    const getData = await getRes.json();

    const activities = getData.project.activities || [];
    const isSent = activities.some((a: any) => a.event_type === 'scope_sent' || a.event_type === 'project_ready_for_review') || !!getData.project.scope_viewed_at;

    // Now TRUE after genuine send action
    expect(isSent).toBe(true);
    expect(activities.some((a: any) => a.event_type === 'scope_sent')).toBe(true);
  });

  it('3. Repeated send-for-review calls remain idempotent without duplicate notification errors', async () => {
    // 1. Convert
    const convertReq = new NextRequest('http://localhost:3000/api/project-requests/req_sample_123/convert', {
      method: 'POST',
      body: JSON.stringify({ name: 'Real Estate Portal' }),
    });
    const convertRes = await convertRequest(convertReq, { params: Promise.resolve({ id: 'req_sample_123' }) });
    const convertData = await convertRes.json();
    const projectId = convertData.project_id;

    // 2. First send
    const sendReq1 = new NextRequest(`http://localhost:3000/api/projects/${projectId}/send-for-review`, { method: 'POST' });
    const sendRes1 = await sendForReview(sendReq1, { params: Promise.resolve({ id: projectId }) });
    expect(sendRes1.status).toBe(200);

    // 3. Second send (resend)
    const sendReq2 = new NextRequest(`http://localhost:3000/api/projects/${projectId}/send-for-review`, { method: 'POST' });
    const sendRes2 = await sendForReview(sendReq2, { params: Promise.resolve({ id: projectId }) });
    expect(sendRes2.status).toBe(200);
  });

  it('4. Project Workspace CTA button always renders "Send to Client" without switching to "Sent to Client ✓"', () => {
    const fs = require('fs');
    const path = require('path');
    const pagePath = path.join(process.cwd(), 'app', '(dashboard)', 'projects', '[id]', 'page.tsx');
    const pageContent = fs.readFileSync(pagePath, 'utf8');

    // Confirm button no longer contains 'Sent to Client ✓'
    expect(pageContent).not.toContain("'Sent to Client ✓'");
    expect(pageContent).not.toContain('"Sent to Client ✓"');

    // Confirm button renders 'Send to Client' and 'Sending...'
    expect(pageContent).toContain('Send to Client');
    expect(pageContent).toContain('Sending...');
  });
});
