import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PublicClientBriefPage from '@/app/request/[token]/page';
import { GET as getBriefAPI, POST as postBriefAPI } from '@/app/api/public/brief/[token]/route';
import { NextRequest } from 'next/server';

const testFreelancerId = 'usr_fl_test_step2';
let validToken = 'req_token_valid_123';
let mockProfilesDb = new Map<string, any>();
let mockRequestsDb = new Map<string, any>();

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
      getUser: async () => ({ data: { user: null }, error: null }),
    },
    rpc: async (fnName: string, args: any) => {
      if (fnName === 'get_public_brief_by_token') {
        const tokenVal = args?.p_token;
        for (const profile of mockProfilesDb.values()) {
          if (profile.brief_token === tokenVal) {
            return {
              data: {
                freelancer_id: profile.id,
                freelancer_name: profile.full_name,
                currency: profile.currency || 'USD',
              },
              error: null,
            };
          }
        }
        return { data: null, error: { message: 'Not found' } };
      }
      if (fnName === 'rotate_freelancer_brief_token') {
        const freelancerId = args?.p_freelancer_id;
        const newToken = args?.p_new_token;
        const existing = mockProfilesDb.get(freelancerId);
        if (existing) {
          mockProfilesDb.set(freelancerId, { ...existing, brief_token: newToken });
        }
        return { data: true, error: null };
      }
      return { data: null, error: null };
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                for (const profile of mockProfilesDb.values()) {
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
              const existing = mockProfilesDb.get(val);
              if (existing) {
                mockProfilesDb.set(val, { ...existing, ...updates });
              }
              return { data: null, error: null };
            },
          }),
        };
      }

      if (table === 'project_requests') {
        return {
          insert: (dataToInsert: any) => ({
            select: () => ({
              single: async () => {
                const newRecord = {
                  ...dataToInsert,
                  id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };
                mockRequestsDb.set(newRecord.id, newRecord);
                return { data: newRecord, error: null };
              },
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

describe('Verqio — Step 2: Public Client Project Brief Page Comprehensive Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockProfilesDb.clear();
    mockRequestsDb.clear();
    validToken = 'req_token_valid_123';

    mockProfilesDb.set(testFreelancerId, {
      id: testFreelancerId,
      full_name: 'Freelancer Alex',
      currency: 'USD',
      brief_token: validToken,
    });
  });

  it('1. /request/[token] renders public standalone form without requiring authentication', () => {
    const html = renderToStaticMarkup(
      <PublicClientBriefPage params={{ token: validToken }} />
    );

    expect(html).toContain('Loading project brief');
    expect(html).not.toContain('app-sidebar');
    expect(html).not.toContain('Sign in');
  });

  it('2. GET /api/public/brief/[token] resolves valid token and returns brief metadata', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`);
    const res = await getBriefAPI(req, { params: Promise.resolve({ token: validToken }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.valid).toBe(true);
    expect(data.currency).toBe('USD');
  });

  it('3. GET /api/public/brief/[token] returns 404 with friendly error for invalid or expired token', async () => {
    const req = new NextRequest(`http://localhost:3000/api/public/brief/invalid_exp_999`);
    const res = await getBriefAPI(req, { params: Promise.resolve({ token: 'invalid_exp_999' }) });
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.valid).toBe(false);
    expect(data.error).toBe('This project brief link is no longer available.');
  });

  it('4. POST /api/public/brief/[token] validates required fields (Name, Email, Title, Brief)', async () => {
    const reqEmpty = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: '',
        client_email: '',
        title: '',
        description: '',
      }),
    });

    const resEmpty = await postBriefAPI(reqEmpty, { params: Promise.resolve({ token: validToken }) });
    const dataEmpty = await resEmpty.json();

    expect(resEmpty.status).toBe(400);
    expect(dataEmpty.error).toBeDefined();
  });

  it('5. POST /api/public/brief/[token] validates email format', async () => {
    const reqBadEmail = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: 'John Doe',
        client_email: 'not-an-email',
        title: 'Project Title',
        description: 'Project brief description',
      }),
    });

    const resBadEmail = await postBriefAPI(reqBadEmail, { params: Promise.resolve({ token: validToken }) });
    const dataBadEmail = await resBadEmail.json();

    expect(resBadEmail.status).toBe(400);
    expect(dataBadEmail.error).toContain('Valid email is required');
  });

  it('6. POST /api/public/brief/[token] enforces character limits on fields', async () => {
    const reqTooLong = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: 'A'.repeat(105), // Max 100
        client_email: 'john@example.com',
        title: 'B'.repeat(105), // Max 100
        description: 'C'.repeat(2050), // Max 2000
      }),
    });

    const resTooLong = await postBriefAPI(reqTooLong, { params: Promise.resolve({ token: validToken }) });
    const dataTooLong = await resTooLong.json();

    expect(resTooLong.status).toBe(400);
    expect(dataTooLong.error).toBeDefined();
  });

  it('7. POST /api/public/brief/[token] creates project_request with status pending_review without creating official project or finance record', async () => {
    const reqValid = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: 'Sarah Connor',
        client_email: 'sarah@cyberdyne.com',
        title: 'Mobile App Scope & Prototype',
        description: 'We need an interactive mobile app prototype and technical architecture specification.',
        deliverables: 'Interactive Figma prototype and API specification doc',
        target_deadline: '2026-11-30',
        estimated_budget: 6000,
        currency: 'USD',
        additional_requirements: 'Strict NDA required before full kickoff.',
      }),
    });

    const resValid = await postBriefAPI(reqValid, { params: Promise.resolve({ token: validToken }) });
    const dataValid = await resValid.json();

    expect(resValid.status).toBe(201);
    expect(dataValid.success).toBe(true);
    expect(dataValid.request_id).toBeDefined();
    expect(dataValid.client_name).toBe('Sarah Connor');

    // Confirm database record
    const record = mockRequestsDb.get(dataValid.request_id);
    expect(record).toBeDefined();
    expect(record?.freelancer_id).toBe(testFreelancerId);
    expect(record?.status).toBe('pending_review');
    expect(record?.estimated_budget).toBe(6000);
    expect(record?.project_id).toBeNull(); // Zero official project created
  });

  it('8. Supports custom currencies and zero budget properly', async () => {
    const reqEur = new NextRequest(`http://localhost:3000/api/public/brief/${validToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: 'Marcus Aurelius',
        client_email: 'marcus@rome.org',
        title: 'Philosophy Website',
        description: 'Digital library for stoic texts.',
        estimated_budget: 0,
        currency: 'EUR',
      }),
    });

    const resEur = await postBriefAPI(reqEur, { params: Promise.resolve({ token: validToken }) });
    const dataEur = await resEur.json();

    expect(resEur.status).toBe(201);
    expect(dataEur.success).toBe(true);

    const record = mockRequestsDb.get(dataEur.request_id);
    expect(record?.currency).toBe('EUR');
    expect(record?.estimated_budget).toBe(0);
  });
});
