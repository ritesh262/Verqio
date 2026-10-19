import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { ReviseScopeModal } from '@/components/ReviseScopeModal';
import { DateInput } from '@/components/ui/DateInput';
import { ToastProvider } from '@/components/ToastContext';
import { getTodayDateString, isDateInPast, addDaysToDateString } from '@/lib/date';
import { POST as createProjectAPI } from '@/app/api/projects/route';
import { PUT as updateProjectAPI } from '@/app/api/projects/[id]/route';
import { POST as convertRequestAPI } from '@/app/api/project-requests/[id]/convert/route';
import { POST as acceptRequestAPI } from '@/app/api/project-requests/[id]/accept/route';
import { POST as publicBriefAPI } from '@/app/api/public/brief/[token]/route';

let mockProjectsDb = new Map<string, any>();
let mockRequestsDb = new Map<string, any>();
let mockProfilesDb = new Map<string, any>();
let currentUserId = 'usr_tester_deadline_123';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/projects',
}));

vi.mock('@/lib/limits', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    checkProjectCreationLimit: async () => ({ allowed: true }),
  };
});

vi.mock('@/lib/upstash/ratelimit', () => ({
  projectCreationRatelimit: () => ({}),
  checkRateLimit: async () => ({ success: true }),
}));

vi.mock('@/lib/inngest/client', () => ({
  inngest: {
    send: vi.fn().mockResolvedValue({ ids: ['mock_evt_id'] }),
  },
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: currentUserId, email: 'tester@verqio.com' } },
        error: null,
      }),
    },
    rpc: async (fnName: string, args: any) => {
      if (fnName === 'get_public_brief_by_token') {
        const token = args?.p_token;
        for (const p of mockProfilesDb.values()) {
          if (p.brief_token === token) {
            return {
              data: { freelancer_id: p.id, freelancer_name: p.full_name, currency: 'USD' },
              error: null,
            };
          }
        }
        return { data: null, error: { message: 'Not found' } };
      }
      return { data: null, error: { message: 'RPC not mocked' } };
    },
    from: (table: string) => {
      if (table === 'projects') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                const proj = mockProjectsDb.get(val);
                return { data: proj || null, error: proj ? null : { message: 'Not found' } };
              },
            }),
          }),
          insert: (dataToInsert: any) => ({
            select: () => ({
              single: async () => {
                const newRecord = {
                  ...dataToInsert,
                  id: `proj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                };
                mockProjectsDb.set(newRecord.id, newRecord);
                return { data: newRecord, error: null };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (_col: string, val: string) => {
              const existing = mockProjectsDb.get(val);
              if (existing) {
                const updated = { ...existing, ...updates };
                mockProjectsDb.set(val, updated);
                return {
                  select: () => ({
                    single: async () => ({ data: updated, error: null }),
                  }),
                };
              }
              return { data: null, error: { message: 'Not found' } };
            },
          }),
        };
      }

      if (table === 'project_requests') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                const reqRec = mockRequestsDb.get(val);
                return { data: reqRec || null, error: reqRec ? null : { message: 'Not found' } };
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
                };
                mockRequestsDb.set(newRecord.id, newRecord);
                return { data: newRecord, error: null };
              },
            }),
          }),
          update: (updates: any) => ({
            eq: (_col: string, val: string) => {
              const existing = mockRequestsDb.get(val);
              if (existing) {
                const updated = { ...existing, ...updates };
                mockRequestsDb.set(val, updated);
                return {
                  select: () => ({
                    single: async () => ({ data: updated, error: null }),
                  }),
                };
              }
              return { data: null, error: null };
            },
          }),
        };
      }

      if (table === 'scope_items' || table === 'activity_events' || table === 'notifications') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
              in: async () => ({ data: [], error: null }),
            }),
            in: async () => ({ data: [], error: null }),
          }),
          insert: async () => ({ data: null, error: null }),
          update: () => ({
            eq: () => ({
              in: async () => ({ data: null, error: null }),
            }),
            in: async () => ({ data: null, error: null }),
          }),
          delete: () => ({ eq: async () => ({ data: null, error: null }) }),
        };
      }

      if (table === 'profiles') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => {
                for (const p of mockProfilesDb.values()) {
                  if (p.brief_token === val) return { data: p, error: null };
                }
                return { data: null, error: null };
              },
              single: async () => {
                for (const p of mockProfilesDb.values()) {
                  if (p.brief_token === val) return { data: p, error: null };
                }
                return { data: null, error: { message: 'Not found' } };
              },
            }),
          }),
          update: () => ({ eq: () => ({ data: null, error: null }) }),
        };
      }

      return {
        select: () => ({
          eq: () => ({
            in: async () => ({ data: [], error: null }),
            single: async () => ({ data: null, error: null }),
          }),
          single: async () => ({ data: null, error: null }),
        }),
      };
    },
  }),
}));

describe('Verqio — Target Deadline Calendar Picker & Global Date Validation', () => {
  const todayStr = getTodayDateString();
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const futureStr = addDaysToDateString(todayStr, 14);

  beforeEach(() => {
    vi.restoreAllMocks();
    mockProjectsDb.clear();
    mockRequestsDb.clear();
    mockProfilesDb.clear();

    mockProfilesDb.set(currentUserId, {
      id: currentUserId,
      full_name: 'Alex Vance',
      currency: 'USD',
      brief_token: 'req_token_alex_123',
    });
  });

  describe('1. UI & Modal Date Picker Inputs', () => {
    it('renders Target Deadline input in CreateProjectModal with type="date" and min date set to today', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <CreateProjectModal isOpen={true} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).toContain('Target Deadline');
      expect(html).toContain('type="date"');
      expect(html).toContain(`min="${todayStr}"`);
      expect(html).toContain('id="create-project-deadline"');
    });

    it('renders Target Deadline input in ReviseScopeModal with min date set to today', () => {
      const mockProject = {
        id: 'proj_sample_01',
        project_name: 'SaaS Platform',
        client_name: 'Acme',
        price: 5000,
        currency: 'USD',
        deadline: futureStr,
        deliverables: ['Dashboard UI'],
        included: ['Responsive layout'],
        excluded: ['Copywriting'],
      };

      const html = renderToStaticMarkup(
        <ToastProvider>
          <ReviseScopeModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} project={mockProject} />
        </ToastProvider>
      );

      expect(html).toContain('Target Deadline');
      expect(html).toContain('type="date"');
      expect(html).toContain(`min="${todayStr}"`);
      expect(html).toContain('id="revise-scope-deadline"');
    });

    it('renders DateInput reusable component with colorScheme: dark and min set to today', () => {
      const html = renderToStaticMarkup(
        <DateInput label="Completion Target" name="completion_target" />
      );

      expect(html).toContain('Completion Target');
      expect(html).toContain('type="date"');
      expect(html).toContain(`min="${todayStr}"`);
      expect(html).toContain('color-scheme:dark');
    });
  });

  describe('2. Global Date Helper Logic', () => {
    it('identifies yesterday as past, but today and future dates as valid', () => {
      expect(isDateInPast(yesterdayStr)).toBe(true);
      expect(isDateInPast(todayStr)).toBe(false);
      expect(isDateInPast(futureStr)).toBe(false);
      expect(isDateInPast('')).toBe(false);
      expect(isDateInPast(null)).toBe(false);
    });
  });

  describe('3. API Server-Side Validation: POST /api/projects', () => {
    it('rejects past deadline with 400 status and friendly error message', async () => {
      const req = new NextRequest('http://localhost:3000/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Mobile App Redesign',
          client_name: 'Beta Corp',
          price: 3200,
          currency: 'USD',
          deadline: yesterdayStr, // Past date
          deliverables: ['Design spec in Figma'],
        }),
      });

      const res = await createProjectAPI(req);
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain('Date cannot be in the past. Please select today or a future date.');
    });

    it('accepts today date successfully', async () => {
      const req = new NextRequest('http://localhost:3000/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Mobile App Redesign',
          client_name: 'Beta Corp',
          price: 3200,
          currency: 'USD',
          deadline: todayStr, // Today
          deliverables: ['Design spec in Figma'],
        }),
      });

      const res = await createProjectAPI(req);
      expect(res.status).toBe(201);

      const data = await res.json();
      expect(data.project_id).toBeDefined();
      const saved = mockProjectsDb.get(data.project_id);
      expect(saved.deadline).toBe(todayStr);
    });

    it('accepts future date successfully', async () => {
      const req = new NextRequest('http://localhost:3000/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Mobile App Redesign',
          client_name: 'Beta Corp',
          price: 3200,
          currency: 'USD',
          deadline: futureStr, // Future
          deliverables: ['Design spec in Figma'],
        }),
      });

      const res = await createProjectAPI(req);
      expect(res.status).toBe(201);

      const data = await res.json();
      expect(data.project_id).toBeDefined();
      const saved = mockProjectsDb.get(data.project_id);
      expect(saved.deadline).toBe(futureStr);
    });
  });

  describe('4. API Server-Side Validation: PUT /api/projects/[id]', () => {
    it('rejects updating deadline to a newly submitted past date', async () => {
      const existingProj = {
        id: 'proj_update_test_1',
        owner_id: currentUserId,
        project_name: 'Landing Page',
        client_name: 'Gamma Inc',
        price: 2000,
        currency: 'USD',
        deadline: futureStr,
        status: 'draft',
        scope_status: 'pending',
      };
      mockProjectsDb.set(existingProj.id, existingProj);

      const req = new NextRequest(`http://localhost:3000/api/projects/${existingProj.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          deadline: yesterdayStr, // Past date
        }),
      });

      const res = await updateProjectAPI(req, { params: Promise.resolve({ id: existingProj.id }) });
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain('Target deadline cannot be set to a date in the past');
    });

    it('allows updating other fields when existing project contains an unchanged historical deadline', async () => {
      const pastDeadlineProj = {
        id: 'proj_past_unchanged_2',
        owner_id: currentUserId,
        project_name: 'Historic Project',
        client_name: 'Delta LLC',
        price: 1500,
        currency: 'USD',
        deadline: yesterdayStr, // Already in past
        status: 'draft',
        scope_status: 'pending',
      };
      mockProjectsDb.set(pastDeadlineProj.id, pastDeadlineProj);

      const req = new NextRequest(`http://localhost:3000/api/projects/${pastDeadlineProj.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          price: 1800,
          deadline: yesterdayStr, // Unchanged
        }),
      });

      const res = await updateProjectAPI(req, { params: Promise.resolve({ id: pastDeadlineProj.id }) });
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      const updatedProj = mockProjectsDb.get(pastDeadlineProj.id);
      expect(updatedProj.price).toBe(1800);
      expect(updatedProj.deadline).toBe(yesterdayStr);
    });
  });

  describe('5. API Server-Side Validation: Request Conversion & Accept Routes', () => {
    it('POST /api/project-requests/[id]/convert rejects past deadline', async () => {
      const reqRecord = {
        id: 'req_conv_01',
        freelancer_id: currentUserId,
        client_name: 'Omega Client',
        client_email: 'omega@test.com',
        title: 'API Integration',
        description: 'Stripe webhook integration',
        estimated_budget: 1200,
        currency: 'USD',
        target_deadline: futureStr,
        status: 'pending_review',
      };
      mockRequestsDb.set(reqRecord.id, reqRecord);

      const req = new NextRequest(`http://localhost:3000/api/project-requests/${reqRecord.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          deadline: yesterdayStr,
        }),
      });

      const res = await convertRequestAPI(req, { params: Promise.resolve({ id: reqRecord.id }) });
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain('Target deadline cannot be set to a date in the past');
    });

    it('POST /api/project-requests/[id]/accept rejects past deadline', async () => {
      const reqRecord = {
        id: 'req_accept_01',
        freelancer_id: currentUserId,
        client_name: 'Epsilon Client',
        client_email: 'epsilon@test.com',
        title: 'SEO Audit',
        description: 'Site audit',
        status: 'pending_review',
      };
      mockRequestsDb.set(reqRecord.id, reqRecord);

      const req = new NextRequest(`http://localhost:3000/api/project-requests/${reqRecord.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({
          deadline: yesterdayStr,
        }),
      });

      const res = await acceptRequestAPI(req, { params: Promise.resolve({ id: reqRecord.id }) });
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain('Target deadline cannot be set to a date in the past');
    });
  });

  describe('6. API Server-Side Validation: Public Brief Intake', () => {
    it('POST /api/public/brief/[token] rejects past target_deadline', async () => {
      const req = new NextRequest('http://localhost:3000/api/public/brief/req_token_alex_123', {
        method: 'POST',
        body: JSON.stringify({
          client_name: 'Zeta Client',
          client_email: 'zeta@test.com',
          title: 'Brand Refresh',
          description: 'Refresh branding guidelines and website logo.',
          target_deadline: yesterdayStr,
        }),
      });

      const res = await publicBriefAPI(req, { params: Promise.resolve({ token: 'req_token_alex_123' }) });
      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain('Date cannot be in the past. Please select today or a future date.');
    });
  });
});
