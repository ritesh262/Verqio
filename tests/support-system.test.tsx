import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SupportView } from '@/components/support/SupportView';
import { Sidebar } from '@/components/shell/Sidebar';
import { Header } from '@/components/Header';
import { POST, GET } from '@/app/api/support/route';
import { createSupportRequestSchema } from '@/lib/validations/schemas';
import fs from 'fs';
import path from 'path';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
}));

// Mock Supabase server & admin clients
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: vi.fn(),
}));

describe('Complete Support System — Dashboard + Public Website', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const { createAdminSupabaseClient } = await import('@/lib/supabase/admin');
    (createAdminSupabaseClient as any).mockReturnValue(null);
  });

  describe('1. UI Rendering: Public & Authenticated Modes', () => {
    it('renders support page for logged-out visitors without private history', () => {
      const html = renderToStaticMarkup(
        <SupportView user={null} projects={[]} initialRequests={[]} />
      );

      // Hero & Page Title
      expect(html).toContain('Support Center');
      expect(html).toContain('Need help?');

      // Quick Help Cards
      expect(html).toContain('Contact Support');
      expect(html).toContain('Project Help');
      expect(html).toContain('Account &amp; Billing');
      expect(html).toContain('Report a Problem');

      // Contact Form & Sign-in notice
      expect(html).toContain('Sign in to track your request history');
      expect(html).toContain('Send Message');

      // FAQ
      expect(html).toContain('Frequently Asked Questions');
      expect(html).toContain('How do I create a project?');

      // Must NOT render private history table
      expect(html).not.toContain('Your Support Requests');
    });

    it('renders support page for authenticated users with projects and history', () => {
      const mockUser = {
        id: 'usr_test_123',
        name: 'Alex Freelancer',
        email: 'alex@example.com',
        plan: 'pro' as const,
      };

      const mockProjects = [
        { id: 'proj_001', name: 'Website Redesign' },
        { id: 'proj_002', name: 'Mobile App Scope' },
      ];

      const mockRequests = [
        {
          id: 'req_001',
          user_id: 'usr_test_123',
          name: 'Alex Freelancer',
          email: 'alex@example.com',
          issue_type: 'billing_payments',
          subject: 'Invoice Currency Question',
          message: 'Can I change invoice currency after scope approval?',
          project_id: 'proj_001',
          priority: 'normal' as const,
          status: 'open' as const,
          created_at: new Date().toISOString(),
        },
      ];

      const html = renderToStaticMarkup(
        <SupportView
          user={mockUser}
          projects={mockProjects}
          initialRequests={mockRequests}
        />
      );

      // Rendered within AppShell
      expect(html).toContain('app-shell');
      expect(html).toContain('Support Center');

      // Form with populated details and project selector
      expect(html).toContain('alex@example.com');
      expect(html).toContain('Website Redesign');
      expect(html).toContain('Mobile App Scope');

      // Support Requests History
      expect(html).toContain('Your Support Requests');
      expect(html).toContain('Invoice Currency Question');
      expect(html).toContain('Billing &amp; Payments');
      expect(html).toContain('open');
    });
  });

  describe('2. Navigation Integration (Sidebar, Header, Homepage CTA, Footer)', () => {
    it('includes Support item in dashboard Sidebar with tooltip and icon', () => {
      const html = renderToStaticMarkup(
        <Sidebar user={{ id: 'usr_123', name: 'Alex' }} />
      );

      expect(html).toContain('href="/support"');
      expect(html).toContain('data-tooltip="Support"');
      expect(html).toContain('Support');
    });

    it('includes Support link in public Header navigation', () => {
      const html = renderToStaticMarkup(<Header user={null} />);

      expect(html).toContain('href="/support"');
      expect(html).toContain('Support');
    });

    it('includes valid Support anchor links in Footer and excludes redundant homepage CTA card', () => {
      const pagePath = path.join(process.cwd(), 'app', 'page.tsx');
      const content = fs.readFileSync(pagePath, 'utf8');

      // Excludes redundant homepage support CTA card
      expect(content).not.toContain('Need a hand?');
      expect(content).not.toContain('Visit Support Center');

      // Footer Links
      expect(content).toContain('href="/support#faq"');
      expect(content).toContain('href="/support#contact"');
    });
  });

  describe('3. Validation Schemas', () => {
    it('validates required fields and minimum lengths', () => {
      // Valid input
      const valid = createSupportRequestSchema.safeParse({
        name: 'Sarah Connor',
        email: 'sarah@example.com',
        issue_type: 'technical_problem',
        subject: 'Cannot upload attachments',
        message: 'The file uploader gives an error on 5MB PDF files.',
        priority: 'high',
      });
      expect(valid.success).toBe(true);

      // Too short message (< 10 chars)
      const shortMsg = createSupportRequestSchema.safeParse({
        name: 'Sarah',
        email: 'sarah@example.com',
        issue_type: 'technical_problem',
        subject: 'Help',
        message: 'Too short',
      });
      expect(shortMsg.success).toBe(false);

      // Invalid email
      const invalidEmail = createSupportRequestSchema.safeParse({
        name: 'Sarah',
        email: 'invalid-email',
        issue_type: 'other',
        subject: 'Question',
        message: 'This is a long enough message for support.',
      });
      expect(invalidEmail.success).toBe(false);
    });
  });

  describe('4. API /api/support Endpoint Tests', () => {
    it('allows anonymous users to submit a support request with user_id = null', async () => {
      const { createServerSupabaseClient } = await import('@/lib/supabase/server');
      const { createAdminSupabaseClient } = await import('@/lib/supabase/admin');

      // Logged-out user
      (createServerSupabaseClient as any).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
        },
      });

      const mockInserted = {
        id: 'sup_anon_123',
        user_id: null,
        name: 'Public Visitor',
        email: 'visitor@example.com',
        issue_type: 'general_question',
        subject: 'Pricing inquiry',
        message: 'Do you offer custom enterprise pricing plans?',
        project_id: null,
        priority: 'normal',
        status: 'open',
        created_at: new Date().toISOString(),
      };

      const mockAdminClient = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  gte: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [] }),
                  }),
                }),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: mockInserted, error: null }),
            }),
          }),
        }),
      };

      (createAdminSupabaseClient as any).mockReturnValue(mockAdminClient);

      const req = new Request('http://localhost:3000/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Public Visitor',
          email: 'visitor@example.com',
          issue_type: 'general_question',
          subject: 'Pricing inquiry',
          message: 'Do you offer custom enterprise pricing plans?',
        }),
      });

      const res = await POST(req as any);
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.request.id).toBe('sup_anon_123');
      expect(json.request.user_id).toBeNull();
    });

    it('allows authenticated users to submit with user_id and validates project ownership', async () => {
      const { createServerSupabaseClient } = await import('@/lib/supabase/server');

      const mockUser = { id: 'usr_auth_999', email: 'pro@example.com' };

      const mockUserSupabase = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
        },
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'projects') {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: { id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', owner_id: 'usr_auth_999' },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === 'support_requests') {
            const createQueryBuilder = () => {
              const builder: any = {};
              builder.eq = vi.fn().mockReturnValue(builder);
              builder.gte = vi.fn().mockReturnValue(builder);
              builder.limit = vi.fn().mockResolvedValue({ data: [] });
              return builder;
            };

            return {
              select: vi.fn().mockImplementation(() => createQueryBuilder()),
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: {
                      id: 'sup_auth_789',
                      user_id: 'usr_auth_999',
                      name: 'Pro User',
                      email: 'pro@example.com',
                      issue_type: 'project_issue',
                      subject: 'Scope revision bug',
                      message: 'Client revision count is not resetting on new scope version.',
                      project_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
                      priority: 'high',
                      status: 'open',
                      created_at: new Date().toISOString(),
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          return {};
        }),
      };

      (createServerSupabaseClient as any).mockResolvedValue(mockUserSupabase);

      const req = new Request('http://localhost:3000/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Pro User',
          email: 'pro@example.com',
          issue_type: 'project_issue',
          subject: 'Scope revision bug',
          message: 'Client revision count is not resetting on new scope version.',
          project_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
          priority: 'high',
        }),
      });

      const res = await POST(req as any);
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.request.user_id).toBe('usr_auth_999');
      expect(json.request.project_id).toBe('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
    });

    it('rejects submission when authenticated user supplies a project ID they do not own', async () => {
      const { createServerSupabaseClient } = await import('@/lib/supabase/server');

      const mockUser = { id: 'usr_hacker_1', email: 'hacker@example.com' };

      const mockUserSupabase = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
        },
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'projects') {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: null, // Project not found for this owner!
                      error: { message: 'Not found' },
                    }),
                  }),
                }),
              }),
            };
          }
          return {};
        }),
      };

      (createServerSupabaseClient as any).mockResolvedValue(mockUserSupabase);

      const req = new Request('http://localhost:3000/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Hacker User',
          email: 'hacker@example.com',
          issue_type: 'project_issue',
          subject: 'Trying foreign project',
          message: 'Message should be rejected because project is not owned by user.',
          project_id: 'e7b39965-3ef7-4f62-b912-32a76f2e82cf',
        }),
      });

      const res = await POST(req as any);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error).toContain('Invalid project selected');
    });

    it('GET /api/support returns 401 for unauthenticated users', async () => {
      const { createServerSupabaseClient } = await import('@/lib/supabase/server');

      (createServerSupabaseClient as any).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: { message: 'No session' } }),
        },
      });

      const req = new Request('http://localhost:3000/api/support');
      const res = await GET(req as any);
      const json = await res.json();

      expect(res.status).toBe(401);
      expect(json.error).toBe('Unauthorized');
    });

    it('GET /api/support returns only the authenticated user support requests', async () => {
      const { createServerSupabaseClient } = await import('@/lib/supabase/server');

      const mockUser = { id: 'usr_owner_777' };
      const userRequests = [
        {
          id: 'req_1',
          user_id: 'usr_owner_777',
          subject: 'My ticket',
          status: 'open',
          created_at: new Date().toISOString(),
        },
      ];

      const mockSupabase = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: userRequests, error: null }),
            }),
          }),
        }),
      };

      (createServerSupabaseClient as any).mockResolvedValue(mockSupabase);

      const req = new Request('http://localhost:3000/api/support');
      const res = await GET(req as any);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.requests).toHaveLength(1);
      expect(json.requests[0].id).toBe('req_1');
    });
  });

  describe('5. Database Migration & RLS Security Verification', () => {
    it('verifies SQL migration defines public.support_requests with strict RLS and no broad USING (true)', () => {
      const migrationPath = path.join(process.cwd(), 'supabase', 'migrations', '20260828_support_requests.sql');
      const sql = fs.readFileSync(migrationPath, 'utf8');

      // Table & Fields
      expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.support_requests');
      expect(sql).toContain('user_id UUID REFERENCES auth.users(id)');
      expect(sql).toContain('issue_type TEXT NOT NULL');
      expect(sql).toContain('priority TEXT NOT NULL DEFAULT \'normal\'');
      expect(sql).toContain('status TEXT NOT NULL DEFAULT \'open\'');

      // RLS enabled
      expect(sql).toContain('ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;');

      // Strict user-specific policy
      expect(sql).toContain('auth.uid() = user_id');
      expect(sql).not.toContain('USING (true)');
    });
  });
});
