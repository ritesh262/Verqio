import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GET as getBriefAPI, POST as postBriefAPI } from '@/app/api/public/brief/[token]/route';
import { POST as convertRequest } from '@/app/api/project-requests/[id]/convert/route';
import PublicClientBriefPage from '@/app/request/[token]/page';
import { NextRequest } from 'next/server';

const testFreelancerId = 'fl_session_lifecycle_test';
let activeToken = 'req_session_tok_101';
let mockProfilesTable = new Map<string, any>();
let mockRequestsTable = new Map<string, any>();
let mockProjectsTable = new Map<string, any>();
let submittedTokens = new Set<string>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/request/test-token',
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: testFreelancerId, email: 'freelancer@test.com' } },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                for (const profile of mockProfilesTable.values()) {
                  if (profile.brief_token === val) {
                    return { data: profile, error: null };
                  }
                }
                return { data: null, error: { message: 'Not found' } };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (_col: string, val: string) => {
              const existing = mockProfilesTable.get(val);
              if (existing) {
                mockProfilesTable.set(val, { ...existing, ...updates });
              }
              return { data: null, error: null };
            },
          }),
        };
      }

      if (table === 'project_requests') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                const req = mockRequestsTable.get(val);
                return { data: req || null, error: req ? null : { message: 'Not found' } };
              },
            }),
          }),
          insert: (dataToInsert: any) => ({
            select: () => ({
              single: async () => {
                const newRecord = {
                  ...dataToInsert,
                  id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };
                mockRequestsTable.set(newRecord.id, newRecord);
                return { data: newRecord, error: null };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (_col: string, val: string) => ({
              select: () => ({
                single: async () => {
                  const existing = mockRequestsTable.get(val);
                  if (!existing) return { data: null, error: { message: 'Not found' } };
                  const updated = { ...existing, ...updates };
                  mockRequestsTable.set(val, updated);
                  return { data: updated, error: null };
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
    rpc: async (funcName: string, args: any) => {
      if (funcName === 'convert_project_request_to_project') {
        const reqId = args.p_request_id;
        const req = mockRequestsTable.get(reqId);
        if (!req) {
          return { data: { success: false, error: 'Not found', code: 404 }, error: null };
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
        mockProjectsTable.set(newProjId, proj);

        const updatedReq = {
          ...req,
          status: 'accepted',
          project_id: newProjId,
        };
        mockRequestsTable.set(reqId, updatedReq);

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

describe('Verqio — Client Project Request Submission Session Lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockProfilesTable.clear();
    mockRequestsTable.clear();
    mockProjectsTable.clear();
    submittedTokens.clear();
    activeToken = 'req_session_tok_101';

    mockProfilesTable.set(testFreelancerId, {
      id: testFreelancerId,
      full_name: 'Freelancer Alex',
      currency: 'INR',
      brief_token: activeToken,
    });
  });

  const samplePayload = {
    client_name: 'Dhanashree Shinde',
    client_email: 'dhanashree@example.com',
    whatsapp_number: '+919876543210',
    title: 'E-commerce Platform Redesign',
    description: 'We need an e-commerce platform with razorpay payment gateway and admin dashboard.',
    deliverables: '1. Storefront\n2. Admin Dashboard',
    target_deadline: '2026-11-20',
    estimated_budget: 75000,
    currency: 'INR',
  };

  it('1. Allows initial submission of a new client request', async () => {
    // Session is open before submission
    const getRes = await getBriefAPI(
      new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`),
      { params: Promise.resolve({ token: activeToken }) }
    );
    const getData = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(getData.valid).toBe(true);
    expect(getData.already_submitted).toBe(false);

    // Submit request
    const postReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });

    const postRes = await postBriefAPI(postReq, { params: Promise.resolve({ token: activeToken }) });
    expect(postRes.status).toBe(201);
    const postData = await postRes.json();

    expect(postData.success).toBe(true);
    expect(postData.request_id).toBeDefined();
    expect(postData.client_name).toBe('Dhanashree Shinde');
    expect(postData.submitted_at).toBeDefined();
  });

  it('2. Closes intake session immediately upon submission: Token rotates and old token is no longer active', async () => {
    // 1. Submit
    const postReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    const postRes = await postBriefAPI(postReq, { params: Promise.resolve({ token: activeToken }) });
    expect(postRes.status).toBe(201);

    // 2. Refresh/Reopen the same URL: GET /api/public/brief/[token] -> old token is now rotated
    const getRes = await getBriefAPI(
      new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`),
      { params: Promise.resolve({ token: activeToken }) }
    );
    const getData = await getRes.json();

    // Since token was rotated in profiles, old token returns 404
    expect(getRes.status).toBe(404);
    expect(getData.valid).toBe(false);
    expect(getData.error).toContain('This project brief link is no longer available.');
  });

  it('3. Failed validation or invalid payload keeps session open for retry', async () => {
    // Submit with invalid email
    const badReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...samplePayload,
        client_email: 'not-valid-email',
      }),
    });

    const badRes = await postBriefAPI(badReq, { params: Promise.resolve({ token: activeToken }) });
    expect(badRes.status).toBe(400);

    // Session remains open and retryable
    const getRes = await getBriefAPI(
      new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`),
      { params: Promise.resolve({ token: activeToken }) }
    );
    const getData = await getRes.json();
    expect(getData.valid).toBe(true);
    expect(getData.already_submitted).toBe(false);

    // Subsequent valid submission succeeds
    const goodReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    const goodRes = await postBriefAPI(goodReq, { params: Promise.resolve({ token: activeToken }) });
    expect(goodRes.status).toBe(201);
  });

  it('4. Converts submitted request to official project with permanent project link without breaking session rules', async () => {
    // 1. Submit request
    const postReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    const postRes = await postBriefAPI(postReq, { params: Promise.resolve({ token: activeToken }) });
    const postData = await postRes.json();
    const requestId = postData.request_id;

    // 2. Freelancer converts to official project
    const convertReq = new NextRequest(`http://localhost:3000/api/project-requests/${requestId}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Official E-Commerce Store',
        client_name: 'Dhanashree Shinde',
        price: 75000,
        currency: 'INR',
        deliverables: ['Custom Storefront', 'Payment Gateway'],
      }),
    });

    const convertRes = await convertRequest(convertReq, { params: Promise.resolve({ id: requestId }) });
    expect(convertRes.status).toBe(201);
    const convertData = await convertRes.json();

    expect(convertData.success).toBe(true);
    expect(convertData.project_id).toBeDefined();
    expect(convertData.share_token).toMatch(/^sc_/);

    // 3. Permanent project link is active
    expect(convertData.share_token).toMatch(/^sc_/);
  });
});
