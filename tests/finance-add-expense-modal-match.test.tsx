import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FinancePage from '@/app/(dashboard)/finance/page';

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

describe('Verqio Finance — Add Expense & Record Payment Modal Design Parity', () => {
  it('1. Add Expense modal matches visual structure and form row hierarchy of Record Payment', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialOpenExpenseModal={true}
        initialProjects={[
          {
            id: 'proj-1',
            project_name: 'Brand Identity',
            client_name: 'Acme',
            currency: 'USD',
            status: 'active',
            original_value: 15000,
            approved_changes_total: 0,
            current_project_value: 15000,
            received_revenue: 0,
            pending_payments: 0,
            expenses: 0,
            net_earnings: 0,
            change_requests: [],
          },
        ]}
      />
    );

    // Verify modal container classes
    expect(html).toContain('fin-modal-backdrop');
    expect(html).toContain('fin-modal-card');
    expect(html).toContain('fin-modal-header');
    expect(html).toContain('fin-modal-body');
    expect(html).toContain('fin-modal-footer');

    // Verify Header
    expect(html).toContain('Add Expense');
    expect(html).toContain('Track software, tools, domain, and operating costs.');

    // Verify Form Fields
    expect(html).toContain('fin-form-grid');
    expect(html).toContain('fin-form-row-2');
    expect(html).toContain('Description *');
    expect(html).toContain('Category *');
    expect(html).toContain('Amount ($) *');
    expect(html).toContain('Associated Project (Optional)');
    expect(html).toContain('Date *');
    expect(html).toContain('Notes (Optional)');

    // Verify Footer Buttons
    expect(html).toContain('Cancel');
    expect(html).toContain('Save Expense');
  });

  it('2. Record Payment modal shares same layout classes and button styling', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialOpenPaymentModal={true}
        initialProjects={[
          {
            id: 'proj-1',
            project_name: 'Brand Identity',
            client_name: 'Acme',
            currency: 'USD',
            status: 'active',
            original_value: 15000,
            approved_changes_total: 0,
            current_project_value: 15000,
            received_revenue: 0,
            pending_payments: 0,
            expenses: 0,
            net_earnings: 0,
            change_requests: [],
          },
        ]}
      />
    );

    expect(html).toContain('Record Project Payment');
    expect(html).toContain('Log confirmed or pending milestone and invoice payments.');
    expect(html).toContain('fin-form-grid');
    expect(html).toContain('fin-form-row-2');
    expect(html).toContain('Cancel');
    expect(html).toContain('Record Payment');
  });
});
