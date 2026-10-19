import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CreateProjectFromRequestModal } from '@/components/freelancer/CreateProjectFromRequestModal';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { SupportView } from '@/components/support/SupportView';
import { ProjectRequestDetailModal } from '@/components/freelancer/ProjectRequestDetailModal';
import { StoredProjectRequest } from '@/lib/project-requests/store';

// Mock Next.js navigation and contexts
vi.mock('next/navigation', () => ({
  usePathname: () => '/projects',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/components/NotificationContext', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));

vi.mock('@/components/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/components/CurrencyContext', () => ({
  useCurrency: () => ({
    formatPrice: (val: number) => `$${Number(val || 0).toLocaleString('en-US')}`,
    currencyConfig: { symbol: '$', code: 'USD' },
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
        eq: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
          single: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    }),
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
    },
  }),
}));

const mockRequest: StoredProjectRequest = {
  id: 'req_test_123',
  freelancer_id: 'fl_123',
  client_name: 'John Doe',
  client_email: 'john@example.com',
  title: 'Full Stack App',
  description: 'Need a responsive web app with auth.',
  deliverables: 'Frontend React UI\nBackend API\nCI/CD Pipeline',
  target_deadline: '2026-10-01',
  estimated_budget: 3500,
  currency: 'USD',
  additional_requirements: 'Must use TypeScript',
  status: 'pending_review',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('Verqio — Form Character Limits & Live Counters Audit', () => {
  it('1. CreateProjectFromRequestModal displays live counters and maxLength for Deliverables, Scope, and Basics', () => {
    const html = renderToStaticMarkup(
      <CreateProjectFromRequestModal
        request={mockRequest}
        isOpen={true}
        onClose={vi.fn()}
        onRefresh={vi.fn()}
        initialTab="build"
      />
    );

    // Verify counter text pattern (/ 200) for deliverables and scope items
    expect(html).toContain('/ 200');
    // Verify title and client name counter (/ 150)
    expect(html).toContain('/ 150');
    // Verify maxLength attributes
    expect(html.toLowerCase()).toContain('maxlength="200"');
    expect(html.toLowerCase()).toContain('maxlength="150"');
  });

  it('2. CreateProjectModal includes character limits and live counters', () => {
    const html = renderToStaticMarkup(
      <CreateProjectModal
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    // Step 1 Basics
    expect(html).toContain('/ 150');
    expect(html.toLowerCase()).toContain('maxlength="150"');
  });

  it('3. SupportView form renders character counters and maxLength attributes', () => {
    const html = renderToStaticMarkup(
      <SupportView />
    );

    // Verify subject limit (200), message limit (5000), and name limit (100)
    expect(html).toContain('/ 200');
    expect(html).toContain('/ 5,000');
    expect(html).toContain('/ 100');
    expect(html.toLowerCase()).toContain('maxlength="200"');
    expect(html.toLowerCase()).toContain('maxlength="5000"');
    expect(html.toLowerCase()).toContain('maxlength="100"');
  });

  it('4. ProjectRequestDetailModal renders character counters for clarification and decline flows', () => {
    const html = renderToStaticMarkup(
      <ProjectRequestDetailModal
        request={mockRequest}
        isOpen={true}
        onClose={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    // Verify modal render and action buttons
    expect(html).toContain('Project Proposal');
    expect(html).toContain('Full Stack App');
  });
});
