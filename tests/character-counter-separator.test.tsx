import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider } from '@/components/ToastContext';
import { CreateProjectFromRequestModal } from '@/components/freelancer/CreateProjectFromRequestModal';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { SupportView } from '@/components/support/SupportView';
import { Textarea } from '@/components/ui/Textarea';
import { StoredProjectRequest } from '@/lib/project-requests/store';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard',
}));

const mockRequest: StoredProjectRequest = {
  id: 'req_test_counter_sep',
  freelancer_id: 'fl_usr_test',
  client_name: 'Alice Johnson',
  client_email: 'alice@example.com',
  title: 'E-Commerce Redesign',
  description: 'Full store overhaul',
  deliverables: 'Homepage\nCheckout\nProduct page',
  estimated_budget: 5000,
  currency: 'USD',
  target_deadline: '2026-12-31',
  status: 'pending_review',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('Clean Character Counter Separator Verification', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. CreateProjectFromRequestModal renders subtle vertical divider before inline item and header counters', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <CreateProjectFromRequestModal
          isOpen={true}
          onClose={vi.fn()}
          request={mockRequest}
          onRefresh={vi.fn()}
          initialTab="build"
        />
      </ToastProvider>
    );

    // Verify counter text pattern (/ 200 and / 150)
    expect(html).toContain('/ 200');
    expect(html).toContain('/ 150');

    // Verify presence of subtle 1px vertical divider separator
    expect(html).toContain('background-color:var(--ds-border-subtle, rgba(255, 255, 255, 0.14))');
    expect(html).toContain('width:1px');
  });

  it('2. CreateProjectModal renders subtle vertical divider for deliverable/boundary inputs', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <CreateProjectModal isOpen={true} onClose={vi.fn()} />
      </ToastProvider>
    );

    expect(html).toContain('/ 150');
    expect(html).toContain('background-color:var(--ds-border-subtle, rgba(255, 255, 255, 0.14))');
  });

  it('3. Textarea component includes ds-char-counter-divider when limit is specified', () => {
    const html = renderToStaticMarkup(
      <Textarea label="Test Field" maxChars={1000} value="Sample note" readOnly />
    );

    expect(html).toContain('ds-char-counter-divider');
    expect(html).toContain('ds-char-counter-group');
    expect(html).toContain('11 / 1000');
  });

  it('4. SupportView renders clean character counter separators on Name, Subject, and Message', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <SupportView user={null} />
      </ToastProvider>
    );

    expect(html).toContain('/ 100');
    expect(html).toContain('/ 200');
    expect(html).toContain('/ 5,000');
    expect(html).toContain('background-color:var(--ds-border-subtle, rgba(255, 255, 255, 0.14))');
  });
});
