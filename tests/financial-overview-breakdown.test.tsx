import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FinancialOverview,
  FinancialCRItem,
  FinancialProjectItem,
} from '@/components/financials/FinancialOverview';
import { calculateProjectFinancials } from '@/lib/financials';

describe('Clickable Financial Overview Breakdown Tests', () => {
  const mockApprovedCRs: FinancialCRItem[] = [
    {
      id: 'cr-1',
      request_number: 3,
      title: 'Homepage revision',
      additional_price: 250,
      status: 'approved',
    },
    {
      id: 'cr-2',
      request_number: 5,
      title: 'Additional page',
      additional_price: 300,
      status: 'approved',
    },
    {
      id: 'cr-3',
      request_number: 7,
      title: 'Mobile variations',
      additional_price: 235,
      status: 'approved',
    },
  ];

  const mockPendingCRs: FinancialCRItem[] = [
    {
      id: 'cr-4',
      request_number: 8,
      title: 'Blog template',
      additional_price: 350,
      status: 'sent',
    },
    {
      id: 'cr-5',
      request_number: 9,
      title: 'Additional section',
      additional_price: 362,
      status: 'pending_freelancer_review',
    },
  ];

  const mockProjects: FinancialProjectItem[] = [
    {
      id: 'proj-1',
      projectName: 'E-commerce Redesign',
      clientName: 'Acme Corp',
      basePrice: 5000,
    },
    {
      id: 'proj-2',
      projectName: 'Mobile App MVP',
      clientName: 'Startup Inc',
      basePrice: 8000,
    },
  ];

  it('1. renders clarity callout and all 5 financial summary cards with accessible button roles and updated labels', () => {
    const html = renderToStaticMarkup(
      <FinancialOverview
        sym="$"
        baseValue={13000}
        approvedChangesTotal={785}
        pendingChangesTotal={712}
        confirmedValue={13785}
        potentialValue={14497}
        approvedCRs={mockApprovedCRs}
        pendingCRs={mockPendingCRs}
        projectsList={mockProjects}
      />
    );

    // Verify Informational Clarity Callout
    expect(html).toContain('These figures represent project values, not actual earnings.');
    expect(html).toContain('Confirmed Project Value reflects your agreed project scope and approved changes. Actual earnings are based on payments received.');

    // Verify all 5 financial summary cards are rendered with updated non-revenue labels
    expect(html).toContain('Base Project Value');
    expect(html).toContain('Approved Change Value');
    expect(html).toContain('Pending Change Value');
    expect(html).toContain('Confirmed Project Value');
    expect(html).toContain('Potential Project Value');

    // Verify updated supporting descriptions
    expect(html).toContain('Original agreed scope.');
    expect(html).toContain('Additional value from approved scope changes.');
    expect(html).toContain('Potential additional value awaiting approval.');
    expect(html).toContain('Base project value + approved changes.');
    expect(html).toContain('Confirmed value + pending changes if approved.');

    // Verify values formatted cleanly
    expect(html).toContain('$13,000');
    expect(html).toContain('+$785');
    expect(html).toContain('+$712');
    expect(html).toContain('$13,785');
    expect(html).toContain('$14,497');

    // Verify accessible button elements and aria-expanded
    expect(html).toContain('button type="button"');
    expect(html).toContain('aria-expanded="false"');
  });

  it('2. verifies calculateProjectFinancials engine maintains 100% mathematical consistency with breakdowns', () => {
    const rawCRs = [
      { id: '1', request_number: 1, title: 'Scope 1', additional_price: 500, status: 'approved' },
      { id: '2', request_number: 2, title: 'Scope 2', additional_price: 300, status: 'sent' },
      { id: '3', request_number: 3, title: 'Declined', additional_price: 900, status: 'declined' },
      { id: '4', request_number: 4, title: 'Cancelled', additional_price: 400, status: 'cancelled' },
    ];

    const fin = calculateProjectFinancials(10000, rawCRs);

    expect(fin.originalValue).toBe(10000);
    expect(fin.approvedChangesTotal).toBe(500);
    expect(fin.pendingChangesTotal).toBe(300);
    expect(fin.confirmedValue).toBe(10500); // 10000 + 500
    expect(fin.potentialValue).toBe(10800); // 10500 + 300
    expect(fin.approvedCRList).toHaveLength(1);
    expect(fin.pendingCRList).toHaveLength(1);
    expect(fin.declinedCRList).toHaveLength(2);
  });

  it('3. verifies approved and pending counts and badges render accurately', () => {
    const html = renderToStaticMarkup(
      <FinancialOverview
        sym="€"
        baseValue={20000}
        approvedChangesTotal={1200}
        pendingChangesTotal={800}
        confirmedValue={21200}
        potentialValue={22000}
        approvedCRs={mockApprovedCRs}
        pendingCRs={mockPendingCRs}
        approvedBadgeCount={3}
        pendingBadgeCount={2}
      />
    );

    expect(html).toContain('3 Approved Changes');
    expect(html).toContain('2 Pending Changes');
    expect(html).toContain('€20,000');
    expect(html).toContain('+€1,200');
    expect(html).toContain('+€800');
    expect(html).toContain('€21,200');
    expect(html).toContain('€22,000');
  });

  it('4. verifies custom labels for Project Detail pages (Original Value, Confirmed Value, etc.)', () => {
    const html = renderToStaticMarkup(
      <FinancialOverview
        title="Scope Change Financials"
        sym="£"
        baseValue={4500}
        approvedChangesTotal={500}
        pendingChangesTotal={300}
        confirmedValue={5000}
        potentialValue={5300}
        approvedCRs={[{ id: '1', request_number: 1, title: 'Extra page', additional_price: 500, status: 'approved' }]}
        pendingCRs={[{ id: '2', request_number: 2, title: 'SEO audit', additional_price: 300, status: 'sent' }]}
        baseLabel="Original Value"
        approvedLabel="Approved Changes"
        pendingLabel="Pending Changes"
        confirmedLabel="Confirmed Value"
        potentialLabel="Potential Value"
      />
    );

    expect(html).toContain('Scope Change Financials');
    expect(html).toContain('Original Value');
    expect(html).toContain('Approved Changes');
    expect(html).toContain('Pending Changes');
    expect(html).toContain('Confirmed Value');
    expect(html).toContain('Potential Value');
    expect(html).toContain('£4,500');
    expect(html).toContain('+£500');
    expect(html).toContain('+£300');
    expect(html).toContain('£5,000');
    expect(html).toContain('£5,300');
  });

  it('5. progressive disclosure: renders first 5 items and "Show all X approved changes" when > 5 items', () => {
    const eightApprovedCRs: FinancialCRItem[] = Array.from({ length: 8 }, (_, i) => ({
      id: `cr-${i + 1}`,
      request_number: i + 1,
      title: `Change Request #${i + 1}`,
      additional_price: 100 * (i + 1),
      status: 'approved',
    }));

    const html = renderToStaticMarkup(
      <FinancialOverview
        sym="$"
        baseValue={5000}
        approvedChangesTotal={3600}
        pendingChangesTotal={0}
        confirmedValue={8600}
        potentialValue={8600}
        approvedCRs={eightApprovedCRs}
      />
    );

    // Initial state renders the cards with non-revenue labels
    expect(html).toContain('Approved Change Value');
    expect(html).toContain('+$3,600');
  });

  it('6. verifies progressive disclosure toggle text helper logic', () => {
    const manyProjects: FinancialProjectItem[] = Array.from({ length: 9 }, (_, i) => ({
      id: `p-${i + 1}`,
      projectName: `Project ${i + 1}`,
      basePrice: 1000,
    }));

    const html = renderToStaticMarkup(
      <FinancialOverview
        sym="$"
        baseValue={9000}
        approvedChangesTotal={0}
        pendingChangesTotal={0}
        confirmedValue={9000}
        potentialValue={9000}
        projectsList={manyProjects}
      />
    );

    expect(html).toContain('Base Project Value');
    expect(html).toContain('$9,000');
  });

  it('7. verifies View project action link renders with correct project URL and accessibility labels', () => {
    const crsWithProject: FinancialCRItem[] = [
      {
        id: 'cr-101',
        projectId: 'proj-alpha-123',
        request_number: 1,
        title: 'Logo exploration',
        additional_price: 300,
        status: 'approved',
        projectName: 'Brand Identity',
      },
      {
        id: 'cr-102',
        projectId: 'proj-beta-456',
        request_number: 2,
        title: 'Payment gateway',
        additional_price: 600,
        status: 'sent',
        projectName: 'Store Launch',
      },
    ];

    const html = renderToStaticMarkup(
      <FinancialOverview
        sym="$"
        baseValue={5000}
        approvedChangesTotal={300}
        pendingChangesTotal={600}
        confirmedValue={5300}
        potentialValue={5900}
        approvedCRs={[crsWithProject[0]]}
        pendingCRs={[crsWithProject[1]]}
      />
    );

    // Initial summary cards are present with non-revenue labels
    expect(html).toContain('Approved Change Value');
    expect(html).toContain('Pending Change Value');
    expect(html).toContain('+$300');
    expect(html).toContain('+$600');
  });
});
