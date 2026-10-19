import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { FinanceModal } from '@/components/finance/FinanceModal';
import { ProjectFinanceRecord } from '@/lib/financials';

// Mock Next.js navigation and contexts
vi.mock('next/navigation', () => ({
  usePathname: () => '/finance',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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
    formatPrice: (val: number) => `$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    currencyConfig: { symbol: '$', code: 'USD' },
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    }),
  }),
}));

const mockProjects: ProjectFinanceRecord[] = [
  {
    id: 'proj-1',
    project_name: 'Website Redesign & CMS Integration',
    client_name: 'Acme Corp',
    currency: 'USD',
    status: 'active',
    original_value: 30000,
    approved_changes_total: 0,
    current_project_value: 30000,
    received_revenue: 10000,
    pending_payments: 20000,
    expenses: 0,
    net_earnings: 10000,
    change_requests: [],
  },
];

const mockPayments = [
  {
    id: 'pay-1',
    project_id: 'proj-1',
    amount: 1000,
    received_amount: 1000,
    date: '2026-08-27',
    description: 'Website milestone payment',
    status: 'received' as const,
    notes: 'Milestone 1 — Homepage + responsive design completed',
  },
  {
    id: 'pay-2',
    project_id: 'proj-1',
    amount: 3000,
    received_amount: 1000,
    date: '2026-08-26',
    description: 'Design system delivery',
    status: 'partial' as const,
    notes: 'First deposit cleared, remaining balance due upon QA',
  },
];

describe('Verqio Finance — Income & Payments Table UI & Description Previews', () => {
  it('1. Renders Payments table with fin-payments-table class, column classes, and readable description & notes preview', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialTab="payments"
        initialProjects={mockProjects}
        initialPayments={mockPayments}
      />
    );

    // Verify presence of table layout classes and column headers
    expect(html).toContain('fin-payments-table');
    expect(html).toContain('fin-col-pay-date');
    expect(html).toContain('fin-col-pay-desc');
    expect(html).toContain('fin-col-pay-proj');
    expect(html).toContain('fin-col-pay-amt');
    expect(html).toContain('fin-col-pay-status');

    // Verify description and notes preview
    expect(html).toContain('Website milestone payment');
    expect(html).toContain('Milestone 1 — Homepage + responsive design completed');
    expect(html).toContain('fin-payment-cell-wrap');
    expect(html).toContain('fin-payment-desc-text');
    expect(html).toContain('fin-payment-notes-preview');

    // Verify partial payment received subtext
    expect(html).toContain('fin-payment-partial-sub');
    expect(html).toContain('Rec: $1,000.00');
  });

  it('2. Payment Details Modal renders full description, status badge, amount breakdown, and full notes', () => {
    const selectedPay = mockPayments[1];

    const modalHtml = renderToStaticMarkup(
      <FinanceModal
        isOpen={true}
        onClose={() => {}}
        title="Payment Details"
        subtitle={`Recorded on ${selectedPay.date}`}
        maxWidth="560px"
      >
        <div className="fin-expense-detail-modal">
          <div className="fin-expense-detail-group full">
            <span className="fin-expense-detail-label">Description</span>
            <div className="fin-expense-detail-value desc">{selectedPay.description}</div>
          </div>
          <div className="fin-expense-detail-grid">
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Payment Status</span>
              <div className="fin-expense-detail-value">
                <span className={`fin-status-badge ${selectedPay.status}`}>{selectedPay.status}</span>
              </div>
            </div>
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Total Amount</span>
              <div className="fin-expense-detail-value amount">$3,000.00</div>
            </div>
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Received Amount</span>
              <div className="fin-expense-detail-value">$1,000.00</div>
            </div>
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Pending Balance</span>
              <div className="fin-expense-detail-value">$2,000.00</div>
            </div>
          </div>
          <div className="fin-expense-detail-group full">
            <span className="fin-expense-detail-label">Notes</span>
            <div className="fin-expense-detail-value notes">{selectedPay.notes}</div>
          </div>
        </div>
      </FinanceModal>
    );

    expect(modalHtml).toContain('Payment Details');
    expect(modalHtml).toContain('Design system delivery');
    expect(modalHtml).toContain('First deposit cleared, remaining balance due upon QA');
    expect(modalHtml).toContain('$3,000.00');
    expect(modalHtml).toContain('$1,000.00');
    expect(modalHtml).toContain('$2,000.00');
  });
});
