import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider } from '@/components/ToastContext';
import { WorkspaceHeader } from '@/components/client-workspace/WorkspaceHeader';
import { ChangeRequestsTabContent } from '@/components/client-workspace/ChangeRequestsTabContent';
import { ProjectHero } from '@/components/freelancer/ProjectHero';
import { ChangeRequestCard } from '@/components/freelancer/ChangeRequestCard';

describe('Component Reflow & Atomic Structure Regression Tests', () => {
  it('renders WorkspaceHeader metadata with structured atomic items', () => {
    const html = renderToStaticMarkup(
      <WorkspaceHeader
        projectName="Website Redesign"
        clientName="Acme Corp"
        freelancerName="ritu"
        status="active"
        scopeStatus="scope_approved"
        isLive={true}
        refreshing={false}
        onRefresh={() => {}}
      />
    );

    expect(html).toContain('cl-workspace-meta-item');
    expect(html).toContain('Client: <strong>Acme Corp</strong>');
    expect(html).toContain('Freelancer: <strong>ritu</strong>');
    expect(html).toContain('cl-meta-dot');
  });

  it('renders ChangeRequestsTabContent with structured proposal metrics and button groups', () => {
    const mockCR: any = {
      id: 'cr_1',
      request_number: 3,
      description: 'Test change request',
      additional_price: 255,
      additional_days: 2,
      status: 'sent',
      requested_by: 'freelancer',
      share_token: 'cr_token_123',
    };

    const html = renderToStaticMarkup(
      <ToastProvider>
        <ChangeRequestsTabContent
          changeRequests={[mockCR]}
          sym="$"
          isScopeApproved={true}
          isDeclined={false}
          isCompleted={false}
          token="sc_token_123"
          onRespondCR={async () => {}}
          onRefresh={() => {}}
        />
      </ToastProvider>
    );

    // Verify structured proposal metrics
    expect(html).toContain('cl-proposal-metrics');
    expect(html).toContain('cl-proposal-metric-item');
    expect(html).toContain('Additional Cost:');
    expect(html).toContain('+$255');
    expect(html).toContain('Timeline Impact:');
    expect(html).toContain('+2 days');

    // Verify structured action buttons
    expect(html).toContain('cl-btn-approve-cr');
    expect(html).toContain('cl-cr-sub-actions');
    expect(html).toContain('Approve Change (+$255)');
    expect(html).toContain('Request Revision');
    expect(html).toContain('Decline');
  });

  it('renders ProjectHero with structured metadata items', () => {
    const html = renderToStaticMarkup(
      <ProjectHero
        projectName="Mobile App"
        clientName="Beta Inc"
        currency="USD"
        status="active"
        scopeStatus="scope_approved"
        formatViewedDate={() => 'Today'}
      />
    );

    expect(html).toContain('fl-meta-item');
    expect(html).toContain('fl-meta-dot');
  });

  it('renders freelancer ChangeRequestCard with atomic impact pill and status', () => {
    const mockCR: any = {
      id: 'cr_2',
      request_number: 1,
      description: 'Freelancer CR',
      additional_price: 100,
      additional_days: 1,
      status: 'pending_freelancer_review',
      requested_by: 'client',
      share_token: 'cr_token_456',
    };

    const html = renderToStaticMarkup(
      <ChangeRequestCard
        cr={mockCR}
        sym="$"
        onQuote={() => {}}
        onDecline={() => {}}
      />
    );

    expect(html).toContain('fl-cr-impact-pill');
    expect(html).toContain('fl-cr-num');
    expect(html).toContain('CHANGE REQUEST #001');
  });
});
