import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { ToastProvider } from '@/components/ToastContext';
import { GetProjectBriefModal } from '@/components/GetProjectBriefModal';
import { GET as getBriefLinkRoute, POST as postBriefLinkRoute } from '@/app/api/freelancer/brief-link/route';
import DashboardPage from '@/app/(dashboard)/dashboard/page';
import ProjectsPage from '@/app/(dashboard)/projects/page';
import ProjectRequestsPage from '@/app/(dashboard)/project-requests/page';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard',
}));

// Mock Supabase Server Client
let mockUser: any = { id: 'usr_freelancer_123', email: 'alex@designer.com', user_metadata: { full_name: 'Alex Rivera' } };
let mockProfiles: Record<string, any> = {};
let mockSelectError: any = null;
let mockUpdateError: any = null;

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: mockUser },
        error: mockUser ? null : { message: 'Auth session missing' },
      }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: (_cols?: string) => ({
            eq: (_field: string, val: any) => ({
              maybeSingle: async () => {
                if (mockSelectError) {
                  return { data: null, error: mockSelectError };
                }
                const profile = mockProfiles[val] || null;
                return { data: profile, error: null };
              },
              single: async () => {
                if (mockSelectError) {
                  return { data: null, error: mockSelectError };
                }
                const profile = mockProfiles[val] || null;
                return { data: profile, error: profile ? null : { message: 'Not found' } };
              },
            }),
          }),
          update: (payload: any) => ({
            eq: (_field: string, val: any) => ({
              select: (_cols?: string) => ({
                single: async () => {
                  if (mockUpdateError) {
                    return { data: null, error: mockUpdateError };
                  }
                  mockProfiles[val] = {
                    ...(mockProfiles[val] || { id: val }),
                    ...payload,
                  };
                  return { data: mockProfiles[val], error: null };
                },
              }),
            }),
          }),
          insert: (payload: any) => ({
            select: (_cols?: string) => ({
              single: async () => {
                if (mockUpdateError) {
                  return { data: null, error: mockUpdateError };
                }
                mockProfiles[payload.id] = { ...payload };
                return { data: mockProfiles[payload.id], error: null };
              },
            }),
          }),
        };
      }
      return {
        select: () => ({
          order: () => ({
            limit: () => Promise.resolve({ data: [], error: null }),
            then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
          }),
          in: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      };
    },
  }),
}));

describe('Verqio — Step 1: Get Project Brief + Shareable Client Link', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUser = { id: 'usr_freelancer_123', email: 'alex@designer.com', user_metadata: { full_name: 'Alex Rivera' } };
    mockProfiles = {
      usr_freelancer_123: {
        id: 'usr_freelancer_123',
        email: 'alex@designer.com',
        full_name: 'Alex Rivera',
        currency: 'USD',
        brief_token: null,
      },
    };
    mockSelectError = null;
    mockUpdateError = null;
  });

  // ==========================================
  // SECTION A: BRIEF LINK API (SUPABASE SOURCE OF TRUTH)
  // ==========================================
  describe('A. Brief Link API (/api/freelancer/brief-link)', () => {
    it('1. Authenticated freelancer without token creates and persists token to Supabase', async () => {
      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.token).toBeDefined();
      expect(data.token.startsWith('req_')).toBe(true);
      expect(data.share_url).toContain(`/request/${data.token}`);

      // Verify persisted in mock Supabase profiles table
      expect(mockProfiles['usr_freelancer_123'].brief_token).toBe(data.token);
    });

    it('2. Authenticated freelancer with existing token returns the same token and share_url without generating a new one', async () => {
      mockProfiles['usr_freelancer_123'].brief_token = 'req_existing_token_999';

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.token).toBe('req_existing_token_999');
      expect(data.share_url).toContain('/request/req_existing_token_999');
    });

    it('3. Subsequent requests return the exact same token and survive multiple calls', async () => {
      const req1 = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res1 = await getBriefLinkRoute(req1);
      const data1 = await res1.json();

      const req2 = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res2 = await getBriefLinkRoute(req2);
      const data2 = await res2.json();

      expect(data1.token).toBe(data2.token);
      expect(data1.share_url).toBe(data2.share_url);
    });

    it('4. Unauthenticated request returns 401 Unauthorized', async () => {
      mockUser = null;

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(401);

      const data = await res.json();
      expect(data.error).toContain('Unauthorized');
    });

    it('5. Database SELECT failure logs error server-side and returns clean 500', async () => {
      mockSelectError = {
        code: 'PGRST500',
        message: 'Database connection failed',
        details: 'Connection pool timeout',
        hint: null,
      };

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(500);

      const data = await res.json();
      expect(data.error).toBe('Unable to load your project brief link. Please try again.');
    });

    it('6. Database UPDATE failure logs error server-side and returns clean 500', async () => {
      mockUpdateError = {
        code: '42703',
        message: 'column profiles.brief_token does not exist',
        details: null,
        hint: null,
      };

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(500);

      const data = await res.json();
      expect(data.error).toBe('Unable to save your project brief link. Please try again.');
    });

    it('7. Handles missing profile row by safely creating profile with brief_token', async () => {
      mockProfiles = {}; // No profile exists for user yet

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.token).toBeDefined();
      expect(data.share_url).toContain(`/request/${data.token}`);
      expect(mockProfiles['usr_freelancer_123']).toBeDefined();
      expect(mockProfiles['usr_freelancer_123'].brief_token).toBe(data.token);
    });

    it('8. Correct public brief URL is formatted with base domain', async () => {
      mockProfiles['usr_freelancer_123'].brief_token = 'req_token_format_abc';

      const req = new NextRequest('https://app.verqio.com/api/freelancer/brief-link');
      const res = await getBriefLinkRoute(req);
      const data = await res.json();

      expect(data.share_url).toBe('https://app.verqio.com/request/req_token_format_abc');
    });

    it('8b. GET with ?regenerate=true creates a new active token and overwrites previous token in profiles', async () => {
      mockProfiles['usr_freelancer_123'].brief_token = 'req_old_token_111';

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link?regenerate=true');
      const res = await getBriefLinkRoute(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.token).toBeDefined();
      expect(data.token).not.toBe('req_old_token_111');
      expect(data.regenerated).toBe(true);
      expect(mockProfiles['usr_freelancer_123'].brief_token).toBe(data.token);
    });

    it('8c. POST /api/freelancer/brief-link creates a new active token and persists it to profiles', async () => {
      mockProfiles['usr_freelancer_123'].brief_token = 'req_old_token_222';

      const req = new NextRequest('http://localhost:3000/api/freelancer/brief-link', { method: 'POST' });
      const res = await postBriefLinkRoute(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.token).toBeDefined();
      expect(data.token).not.toBe('req_old_token_222');
      expect(data.regenerated).toBe(true);
      expect(mockProfiles['usr_freelancer_123'].brief_token).toBe(data.token);
    });
  });

  // ==========================================
  // SECTION B: UI & MODAL LIFECYCLE
  // ==========================================
  describe('B. UI Markup & Modal Rendering', () => {
    it('9. Renders "Get Project Brief" button in Dashboard header actions alongside Refresh, Try demo, and + New project', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <DashboardPage />
        </ToastProvider>
      );

      expect(html).toContain('Get Project Brief');
      expect(html).toContain('Try demo project');
      expect(html).toContain('+ New project');
    });

    it('10. Renders "Get Project Brief" button in Projects header actions', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <ProjectsPage />
        </ToastProvider>
      );

      expect(html).toContain('Get Project Brief');
      expect(html).toContain('Try demo project');
      expect(html).toContain('+ New project');
    });

    it('11. Renders GetProjectBriefModal with correct title, subtitle, explanation, and Generate new link button', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <GetProjectBriefModal
            isOpen={true}
            onClose={vi.fn()}
          />
        </ToastProvider>
      );

      expect(html).toContain('Get a Project Brief');
      expect(html).toContain('Share this form with your client so they can tell you exactly what they need before you start the project.');
      expect(html).toContain('Client Project Brief');
      expect(html).toContain('Your client can use this link to submit their project requirements.');
      expect(html).toContain("Your client will submit their requirements through this form. You&#x27;ll review the request before an official project is created.");
      expect(html).toContain('Generate new link');
    });

    it('12. Does not render when isOpen is false', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <GetProjectBriefModal
            isOpen={false}
            onClose={vi.fn()}
          />
        </ToastProvider>
      );

      expect(html).not.toContain('Get a Project Brief');
      expect(html).not.toContain('ds-modal-backdrop');
    });

    it('13. Preserves the existing Requests page untouched for future client submissions', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <ProjectRequestsPage />
        </ToastProvider>
      );

      expect(html).toContain('Project Requests');
      expect(html).toContain('Manage client requests, convert client briefs into structured scopes');
    });
  });
});
