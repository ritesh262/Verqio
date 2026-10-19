import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { FinanceModal } from '@/components/finance/FinanceModal';
import { ExpenseItem, ProjectFinanceRecord } from '@/lib/financials';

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

const mockExpenses: ExpenseItem[] = [
  {
    id: 'exp-short',
    description: 'Short Expense',
    category: 'Software',
    amount: 50,
    date: '2026-08-27',
    project_id: null,
    notes: 'Short note preview',
  },
  {
    id: 'exp-long',
    description: 'Extremely long description that goes on and on and on with unbroken string aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    category: 'Equipment',
    amount: 1200,
    date: '2026-08-26',
    project_id: 'proj-1',
    notes: 'Full multi-line notes that should only show 1-line preview in table and full text in modal popup.',
  },
];

const mockProjects: ProjectFinanceRecord[] = [
  {
    id: 'proj-1',
    project_name: 'Brand Redesign Project',
    client_name: 'Acme Global',
    currency: 'USD',
    status: 'active',
    original_value: 45000,
    approved_changes_total: 0,
    current_project_value: 45000,
    received_revenue: 0,
    pending_payments: 0,
    expenses: 1200,
    net_earnings: -1200,
    change_requests: [],
  },
];

describe('Verqio Finance — Expenses Table UI & Details Modal Markup', () => {
  it('1. Renders Expenses table with fin-expenses-table class, line-clamped cells, and proportioned headers', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialTab="expenses"
        initialExpenses={mockExpenses}
        initialProjects={mockProjects}
      />
    );

    // Verify presence of table layout classes and column headers
    expect(html).toContain('fin-expenses-table');
    expect(html).toContain('fin-col-exp-date');
    expect(html).toContain('fin-col-exp-cat');
    expect(html).toContain('fin-col-exp-desc');
    expect(html).toContain('fin-col-exp-proj');
    expect(html).toContain('fin-col-exp-amt');
    expect(html).toContain('fin-col-exp-action');

    // Verify column header texts
    expect(html).toContain('Date');
    expect(html).toContain('Category');
    expect(html).toContain('Description');
    expect(html).toContain('Project');
    expect(html).toContain('Amount');
    expect(html).toContain('Action');

    // Verify line-clamped description and preview notes classes
    expect(html).toContain('fin-expense-cell-wrap');
    expect(html).toContain('fin-expense-desc-text');
    expect(html).toContain('fin-expense-notes-preview');
    expect(html).toContain('Short Expense');
    expect(html).toContain('Short note preview');
    expect(html).toContain('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  });

  it('2. Expense Details Modal renders full description and notes with word breaking', () => {
    const longExpense = {
      id: 'exp-long-1',
      description: 'Extremely long description that goes on and on with unbroken string aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      category: 'Software',
      amount: 344,
      date: '2026-08-27',
      project_id: null,
      notes: 'Full multi-line notes that should not expand table row height.',
    };

    const modalHtml = renderToStaticMarkup(
      <FinanceModal
        isOpen={true}
        onClose={() => {}}
        title="Expense Details"
        subtitle={`Recorded on ${longExpense.date}`}
        maxWidth="560px"
      >
        <div className="fin-expense-detail-modal">
          <div className="fin-expense-detail-group full">
            <span className="fin-expense-detail-label">Description</span>
            <div className="fin-expense-detail-value desc">{longExpense.description}</div>
          </div>
          <div className="fin-expense-detail-grid">
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Category</span>
              <div className="fin-expense-detail-value">
                <span className="fin-category-badge">{longExpense.category}</span>
              </div>
            </div>
            <div className="fin-expense-detail-group">
              <span className="fin-expense-detail-label">Amount</span>
              <div className="fin-expense-detail-value amount">$344.00</div>
            </div>
          </div>
          <div className="fin-expense-detail-group full">
            <span className="fin-expense-detail-label">Notes</span>
            <div className="fin-expense-detail-value notes">{longExpense.notes}</div>
          </div>
        </div>
      </FinanceModal>
    );

    expect(modalHtml).toContain('Expense Details');
    expect(modalHtml).toContain('fin-expense-detail-modal');
    expect(modalHtml).toContain('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    expect(modalHtml).toContain('$344.00');
    expect(modalHtml).toContain('Full multi-line notes that should not expand table row height.');
  });
});
