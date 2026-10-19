import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider } from '@/components/ToastContext';
import { ProjectRequestDetailModal } from '@/components/freelancer/ProjectRequestDetailModal';
import { StartProjectModal } from '@/components/client-workspace/StartProjectModal';
import { StoredProjectRequest } from '@/lib/project-requests/store';
import ProjectRequestsPage from '@/app/(dashboard)/project-requests/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/project-requests',
}));

describe('Project Request UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const mockRequest: StoredProjectRequest = {
    id: 'req_test_123',
    freelancer_id: 'fl_user_1',
    client_id: 'cl_user_1',
    client_name: 'Acme Corp',
    client_email: 'hello@acme.com',
    title: 'Brand Refresh & Website Rebuild',
    description: 'We need a high performance Next.js web application with modern aesthetics.',
    deliverables: 'Design system\nNext.js app\nCMS integration',
    target_deadline: '2026-10-15',
    estimated_budget: 15000,
    currency: 'USD',
    additional_requirements: 'Must achieve >95 Lighthouse score',
    status: 'pending_review',
    created_at: '2026-08-27T10:00:00.000Z',
    updated_at: '2026-08-27T10:00:00.000Z',
  };

  it('renders ProjectRequestDetailModal with full request details and actions', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ProjectRequestDetailModal
          request={mockRequest}
          isOpen={true}
          onClose={vi.fn()}
          onRefresh={vi.fn()}
        />
      </ToastProvider>
    );

    expect(html).toContain('Brand Refresh &amp; Website Rebuild');
    expect(html).toContain('Acme Corp');
    expect(html).toContain('hello@acme.com');
    expect(html).toContain('$15,000');
    expect(html).toContain('2026-10-15');
    expect(html).toContain('We need a high performance Next.js web application');
    expect(html).toContain('Design system');
    expect(html).toContain('Create Project');
    expect(html).toContain('Request Clarification');
    expect(html).toContain('Decline');
  });

  it('renders StartProjectModal with fields and live character limits', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <StartProjectModal
          isOpen={true}
          onClose={vi.fn()}
          freelancerId="fl_user_1"
          defaultClientName="Wayne Industries"
          defaultClientEmail="bruce@wayne.com"
        />
      </ToastProvider>
    );

    expect(html).toContain('Start a Project');
    expect(html).toContain('Wayne Industries');
    expect(html).toContain('bruce@wayne.com');
    expect(html).toContain('Project Name');
    expect(html).toContain('0 / 100');
    expect(html).toContain('0 / 2000');
    expect(html).toContain('0 / 1000');
    expect(html).toContain('0 / 1500');
    expect(html).toContain('Submit Project Request →');
  });

  it('renders Freelancer ProjectRequestsPage layout and filters cleanly', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ProjectRequestsPage />
      </ToastProvider>
    );

    expect(html).toContain('Project Requests');
    expect(html).toContain('Manage client requests, convert client briefs into structured scopes');
    expect(html).toContain('All');
    expect(html).toContain('Pending');
    expect(html).toContain('Clarification');
    expect(html).toContain('Accepted');
    expect(html).toContain('Declined');
    expect(html).toContain('projects-tab-count');
    expect(html).toContain('Search project requests...');
  });
});
