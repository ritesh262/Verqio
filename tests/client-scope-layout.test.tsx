import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScopeTabContent } from '@/components/client-workspace/ScopeTabContent';
import fs from 'fs';
import path from 'path';

describe('Client Scope / Project Scope Page Layout & Width Consistency Tests', () => {
  const baseMockScope = {
    project_name: 'E-Commerce Platform Architecture',
    client_name: 'Northwind Traders',
    client_email: 'procurement@northwind.com',
    freelancer_name: 'Sarah Connor',
    freelancer_email: 'sarah@developer.io',
    currency: 'USD',
    price: 6000,
    total_value: 6000,
    approved_changes_total: 0,
    deadline: '2026-11-30',
    status: 'scope_sent',
    scope_status: 'scope_sent',
    revision_rounds: 2,
    revision_requests_used: 0,
    additional_rate: 100,
    deliverables: [
      'Core Next.js Headless Storefront',
      'Stripe Elements Payment Checkout Flow',
      'Inventory Synchronization Webhook Engine',
    ],
    included: [
      'Responsive Mobile & Desktop Breakpoints (375px to 1440px)',
      'Dark & Light Mode Palette Switcher',
    ],
    excluded: [
      'Custom ERP Multi-Warehouse Sync',
      'Native iOS/Android Swift Application Builds',
    ],
  };

  it('1. Deliverables section ("WHAT IS INCLUDED") uses full available content width with distinct structure', () => {
    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={baseMockScope}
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

    expect(html).toContain('WHAT IS INCLUDED');
    expect(html).toContain('cl-deliverables-card');
    expect(html).toContain('cl-deliverable-item');
    expect(html).toContain('cl-deliverable-bullet');
    expect(html).toContain('cl-deliverable-text');
    expect(html).toContain('Core Next.js Headless Storefront');
  });

  it('2. When only "INCLUDED IN SCOPE" exists (no exclusions), grid uses is-single-col for 100% full width', () => {
    const scopeInclusionsOnly = {
      ...baseMockScope,
      included: ['PostgreSQL Database Architecture', 'Redis Session Cache'],
      excluded: [],
    };

    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={scopeInclusionsOnly}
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

    // Uses is-single-col class so it expands to 100% full width with no empty right space
    expect(html).toContain('cl-bounds-grid is-single-col');
    expect(html).toContain('INCLUDED IN SCOPE');
    expect(html).not.toContain('NOT INCLUDED (OUT OF SCOPE)');
    expect(html).toContain('PostgreSQL Database Architecture');
  });

  it('3. When both inclusions and exclusions exist, grid uses is-two-col for balanced 50/50 columns', () => {
    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={baseMockScope}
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

    expect(html).toContain('cl-bounds-grid is-two-col');
    expect(html).toContain('cl-bounds-included');
    expect(html).toContain('cl-bounds-excluded');
    expect(html).toContain('INCLUDED IN SCOPE');
    expect(html).toContain('NOT INCLUDED (OUT OF SCOPE)');
  });

  it('4. Revision Allowance and Project Boundary render two balanced columns in expectations strip', () => {
    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={baseMockScope}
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

    expect(html).toContain('cl-expectations-strip');
    expect(html).toContain('REVISION ALLOWANCE');
    expect(html).toContain('0 of 2 used');
    expect(html).toContain('2 revisions remaining');
    expect(html).toContain('PROJECT BOUNDARY');
    expect(html).toContain('Any work outside the deliverables above can be requested as a Change Request.');
  });

  it('5. Ready to approve scope section positions text on left and action buttons on right', () => {
    const html = renderToStaticMarkup(
      <ScopeTabContent
        scope={baseMockScope}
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

    expect(html).toContain('cl-approval-action-card');
    expect(html).toContain('cl-approval-action-text');
    expect(html).toContain('Ready to approve this scope?');
    expect(html).toContain('cl-approval-actions-wrap');
    expect(html).toContain('cl-approval-bar');
    expect(html).toContain('Approve Scope');
    expect(html).toContain('Request Changes');
  });

  it('6. Container stylesheets have aligned max-width and box-sizing across client workspace', () => {
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');
    const clientWorkspaceCss = fs.readFileSync(path.join(process.cwd(), 'app', 'client-workspace.css'), 'utf8');

    expect(globalsCss).toContain('.client-container {');
    expect(globalsCss).toContain('max-width: 880px;');
    expect(clientWorkspaceCss).toContain('.cl-workspace-panel {');
    expect(clientWorkspaceCss).toContain('max-width: 880px;');
    expect(clientWorkspaceCss).toContain('.cl-bounds-grid.is-two-col {');
    expect(clientWorkspaceCss).toContain('.cl-bounds-grid.is-single-col {');
  });
});
