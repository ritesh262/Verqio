import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { GET as getFreelancerBriefLink, POST as postFreelancerBriefLink } from '@/app/api/freelancer/brief-link/route';
import { GET as getPublicBrief, POST as submitPublicBrief } from '@/app/api/public/brief/[token]/route';
import PublicClientBriefPage from '@/app/request/[token]/page';
import { GetProjectBriefModal } from '@/components/GetProjectBriefModal';
import { ToastProvider } from '@/components/ToastContext';

const mockFreelancer = {
  id: 'usr_freelancer_lifecycle_101',
  email: 'designer@verqio.com',
  full_name: 'Elena Rostova',
  currency: 'USD',
  brief_token: null as string | null,
};

let dbProfiles = new Map<string, any>();
let dbRequests = new Map<string, any>();
let currentAuthUser: any = null;

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/request/sample-token',
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: currentAuthUser },
        error: currentAuthUser ? null : { message: 'Auth session missing' },
      }),
    },
    rpc: async (fnName: string, args: any) => {
      if (fnName === 'get_public_brief_by_token') {
        const token = args?.p_token;
        for (const profile of dbProfiles.values()) {
          if (profile.brief_token && profile.brief_token === token) {
            return {
              data: {
                freelancer_id: profile.id,
                freelancer_name: profile.full_name || 'Freelancer',
                currency: profile.currency || 'USD',
              },
              error: null,
            };
          }
        }
        return { data: null, error: { message: 'Not found' } };
      }

      if (fnName === 'rotate_freelancer_brief_token') {
        const fId = args?.p_freelancer_id;
        const nToken = args?.p_new_token;
        const profile = dbProfiles.get(fId);
        if (profile) {
          dbProfiles.set(fId, { ...profile, brief_token: nToken });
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
              maybeSingle: async () => {
                const profile = dbProfiles.get(val);
                return { data: profile || null, error: null };
              },
              single: async () => {
                // If query is by brief_token
                if (_col === 'brief_token') {
                  for (const profile of dbProfiles.values()) {
                    if (profile.brief_token === val) {
                      return { data: profile, error: null };
                    }
                  }
                  return { data: null, error: { message: 'Not found' } };
                }
                const profile = dbProfiles.get(val);
                return { data: profile || null, error: profile ? null : { message: 'Not found' } };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (_col: string, val: string) => {
              const profile = dbProfiles.get(val);
              if (profile) {
                dbProfiles.set(val, { ...profile, ...updates });
              }
              return {
                select: () => ({
                  single: async () => ({
                    data: dbProfiles.get(val),
                    error: null,
                  }),
                }),
              };
            },
          }),
          insert: (payload: any) => ({
            select: () => ({
              single: async () => {
                dbProfiles.set(payload.id, { ...payload });
                return { data: payload, error: null };
              },
            }),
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
                  id: `req_obj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                };
                dbRequests.set(newRecord.id, newRecord);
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

describe('Verqio — Complete Project Brief Flow & Link Lifecycle Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    dbProfiles.clear();
    dbRequests.clear();

    const profileCopy = { ...mockFreelancer, brief_token: null };
    dbProfiles.set(mockFreelancer.id, profileCopy);
    currentAuthUser = { id: mockFreelancer.id, email: mockFreelancer.email };
  });

  it('1. Full Flow: Freelancer opens modal -> generates link -> public client opens link -> validates immediately', async () => {
    // Step 1: Freelancer requests their brief link
    const linkReq = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
    const linkRes = await getFreelancerBriefLink(linkReq);
    expect(linkRes.status).toBe(200);

    const linkData = await linkRes.json();
    expect(linkData.token).toBeDefined();
    expect(linkData.token.startsWith('req_')).toBe(true);
    expect(linkData.share_url).toBe(`http://localhost:3000/request/${linkData.token}`);

    const activeToken = linkData.token;

    // Step 2: Unauthenticated client opens the link (incognito / no freelancer session)
    currentAuthUser = null; // Simulate unauthenticated guest visitor

    const publicReq = new NextRequest(`http://localhost:3000/api/public/brief/${activeToken}`);
    const publicRes = await getPublicBrief(publicReq, { params: Promise.resolve({ token: activeToken }) });
    expect(publicRes.status).toBe(200);

    const publicData = await publicRes.json();
    expect(publicData.valid).toBe(true);
    expect(publicData.freelancer_name).toBe('Elena Rostova');
    expect(publicData.currency).toBe('USD');

    // Step 3: Client renders the public page
    const pageHtml = renderToStaticMarkup(<PublicClientBriefPage params={{ token: activeToken }} />);
    expect(pageHtml).toContain('Loading project brief');
  });

  it('2. Client submits project brief -> successfully created -> brief token is safely rotated/invalidated', async () => {
    // Freelancer generates initial token
    const linkReq = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
    const linkRes = await getFreelancerBriefLink(linkReq);
    const { token: originalToken } = await linkRes.json();

    // Client submits the brief
    currentAuthUser = null;
    const submitReq = new NextRequest(`http://localhost:3000/api/public/brief/${originalToken}`, {
      method: 'POST',
      body: JSON.stringify({
        client_name: 'Acme Corp Marketing',
        client_email: 'marketing@acme.com',
        client_phone: '+14155552671',
        title: 'Brand Refresh & Landing Design',
        description: 'Complete overhaul of landing page graphics and brand guide.',
        deliverables: 'Landing page Figma file, style guide PDF',
        target_deadline: '2026-12-15',
        estimated_budget: 4500,
        currency: 'USD',
      }),
    });

    const submitRes = await submitPublicBrief(submitReq, { params: Promise.resolve({ token: originalToken }) });
    expect(submitRes.status).toBe(201);

    const submitData = await submitRes.json();
    expect(submitData.success).toBe(true);
    expect(submitData.request_id).toBeDefined();

    // Verify request in DB
    const savedRequest = dbRequests.get(submitData.request_id);
    expect(savedRequest).toBeDefined();
    expect(savedRequest.freelancer_id).toBe(mockFreelancer.id);
    expect(savedRequest.status).toBe('pending_review');

    // Old token should now be invalidated for subsequent visits
    const expiredReq = new NextRequest(`http://localhost:3000/api/public/brief/${originalToken}`);
    const expiredRes = await getPublicBrief(expiredReq, { params: Promise.resolve({ token: originalToken }) });
    expect(expiredRes.status).toBe(404);

    const expiredData = await expiredRes.json();
    expect(expiredData.valid).toBe(false);
    expect(expiredData.error).toBe('This project brief link is no longer available.');
  });

  it('3. Freelancer regenerates a new link -> newly generated link is immediately active and valid', async () => {
    // Generate initial link
    const req1 = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
    const res1 = await getFreelancerBriefLink(req1);
    const data1 = await res1.json();
    const token1 = data1.token;

    // Freelancer regenerates a new link via POST
    const regenReq = new NextRequest('http://localhost:3000/api/freelancer/brief-link', { method: 'POST' });
    const regenRes = await postFreelancerBriefLink(regenReq);
    expect(regenRes.status).toBe(200);

    const regenData = await regenRes.json();
    const token2 = regenData.token;
    expect(token2).not.toBe(token1);
    expect(regenData.regenerated).toBe(true);

    // Verify token 2 is immediately valid for public unauthenticated clients
    currentAuthUser = null;
    const checkReq = new NextRequest(`http://localhost:3000/api/public/brief/${token2}`);
    const checkRes = await getPublicBrief(checkReq, { params: Promise.resolve({ token: token2 }) });
    expect(checkRes.status).toBe(200);

    const checkData = await checkRes.json();
    expect(checkData.valid).toBe(true);
    expect(checkData.freelancer_name).toBe('Elena Rostova');

    // Old token 1 is invalid
    const oldReq = new NextRequest(`http://localhost:3000/api/public/brief/${token1}`);
    const oldRes = await getPublicBrief(oldReq, { params: Promise.resolve({ token: token1 }) });
    expect(oldRes.status).toBe(404);
  });

  it('4. GetProjectBriefModal renders title, description, link container, and Generate new link button', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <GetProjectBriefModal isOpen={true} onClose={vi.fn()} />
      </ToastProvider>
    );

    expect(html).toContain('Get a Project Brief');
    expect(html).toContain('Client Project Brief');
    expect(html).toContain('Generate new link');
    expect(html).toContain('Done');
  });
});
