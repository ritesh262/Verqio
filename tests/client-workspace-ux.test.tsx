import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorkspaceHeader } from '@/components/client-workspace/WorkspaceHeader';
import { ScopeTabContent } from '@/components/client-workspace/ScopeTabContent';
import { WorkspaceTabs } from '@/components/client-workspace/WorkspaceTabs';

describe('Client Workspace UX & Product Polish Tests', () => {
  const mockScope = {
    project_name: 'Brand Identity & Web Design',
    client_name: 'Acme Studios',
    client_email: 'hello@acmestudios.com',
    freelancer_name: 'Alex Freelancer',
    freelancer_email: 'alex@design.co',
    currency: 'USD',
    price: 4500,
    total_value: 4500,
    approved_changes_total: 0,
    deadline: '2026-10-15',
    status: 'scope_sent',
    scope_status: 'scope_sent',
    revision_rounds: 3,
    additional_rate: 85,
    deliverables: ['Logo & Visual Style Guide', 'Responsive Next.js Landing Page', 'Custom Icon Set'],
    included: ['Mobile & Desktop Layouts', 'Dark/Light Theme Toggle', 'Basic SEO Meta Tags'],
    excluded: ['E-commerce / Payment Gateway Integration', 'Ongoing Weekly Maintenance'],
  };

  it('1. WorkspaceHeader renders clean branding, metadata, terms strip, and no dashboard-style live/refresh clutter', () => {
    const html = renderToStaticMarkup(
      <WorkspaceHeader
        projectName={mockScope.project_name}
        clientName={mockScope.client_name}
        freelancerName={mockScope.freelancer_name}
        status="scope_sent"
        scopeStatus="scope_sent"
        price={mockScope.price}
        totalValue={mockScope.total_value}
        currencySymbol="$"
        deadline={mockScope.deadline}
        revisionRounds={mockScope.revision_rounds}
      />
    );

    // Verify brand
    expect(html).toContain('Verqio');
    expect(html).toContain('Client Portal');

    // Verify project and party info
    expect(html).toContain('Brand Identity &amp; Web Design');
    expect(html).toContain('Acme Studios');
    expect(html).toContain('Alex Freelancer');

    // Verify terms strip
    expect(html).toContain('$4,500');
    expect(html).toContain('2026-10-15');
    expect(html).toContain('0 of 3 used (3 remaining)');

    // Verify absence of dev/dashboard live pill or refresh button
    expect(html).not.toContain('cl-live-pill');
    expect(html).not.toContain('RefreshButton');
  });

  it('2. ScopeTabContent renders deliverables, inclusions, exclusions, and bottom action bar in unapproved state', () => {
    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={mockScope}
        sym="$"
        isApproved={false}
        isDeclined={false}
        isCompleted={false}
        onOpenApprove={vi.fn()}
        onOpenDecline={vi.fn()}
        feedbackText=""
        setFeedbackText={vi.fn()}
        onSubmitFeedback={vi.fn()}
        submittingFeedback={false}
      />
    );

    // Deliverables
    expect(html).toContain('WHAT IS INCLUDED');
    expect(html).toContain('Logo &amp; Visual Style Guide');
    expect(html).toContain('Responsive Next.js Landing Page');

    // Inclusions & Exclusions
    expect(html).toContain('INCLUDED IN SCOPE');
    expect(html).toContain('NOT INCLUDED (OUT OF SCOPE)');
    expect(html).toContain('Mobile &amp; Desktop Layouts');
    expect(html).toContain('E-commerce / Payment Gateway Integration');

    // Expectations & Revision Allowance
    expect(html).toContain('0 of 3 used');
    expect(html).toContain('3 revisions remaining');

    // Action buttons
    expect(html).toContain('Approve Scope');
    expect(html).toContain('Request Changes');
  });

  it('3. ScopeTabContent displays baseline locked badge when approved', () => {
    const approvedScope = {
      ...mockScope,
      status: 'scope_approved',
      scope_status: 'scope_approved',
      approved_at: '2026-08-20T12:00:00Z',
      approved_by_name: 'Acme Studios',
    };

    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={approvedScope}
        sym="$"
        isApproved={true}
        isDeclined={false}
        isCompleted={false}
        onOpenApprove={vi.fn()}
        onOpenDecline={vi.fn()}
        feedbackText=""
        setFeedbackText={vi.fn()}
        onSubmitFeedback={vi.fn()}
        submittingFeedback={false}
      />
    );

    expect(html).toContain('Scope Formally Approved');
    expect(html).toContain('Baseline Scope Locked');
    // Approval buttons should not be present when already approved
    expect(html).not.toContain('cl-approval-action-card');
  });

  it('4. ScopeTabContent displays changes requested state and feedback editor when declined', () => {
    const declinedScope = {
      ...mockScope,
      status: 'scope_declined',
      scope_status: 'scope_declined',
      declined_at: '2026-08-20T14:00:00Z',
      decline_reason: 'Please add dark mode support to deliverables.',
    };

    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={declinedScope}
        sym="$"
        isApproved={false}
        isDeclined={true}
        isCompleted={false}
        onOpenApprove={vi.fn()}
        onOpenDecline={vi.fn()}
        feedbackText={declinedScope.decline_reason}
        setFeedbackText={vi.fn()}
        onSubmitFeedback={vi.fn()}
        submittingFeedback={false}
      />
    );

    expect(html).toContain('Changes Requested');
    expect(html).toContain('Your Requested Changes');
    expect(html).toContain('Update requested changes');
  });

  it('5. WorkspaceTabs renders clean navigation with counts', () => {
    const html = renderToStaticMarkup(
      <WorkspaceTabs
        activeTab="scope"
        onTabChange={vi.fn()}
        changesCount={2}
        activityCount={5}
      />
    );

    expect(html).toContain('Scope');
    expect(html).toContain('Change Requests');
    expect(html).toContain('Activity');
    expect(html).toContain('>2<');
    expect(html).toContain('>5<');
  });
});
