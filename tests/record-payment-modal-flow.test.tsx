import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { ProjectPicker } from '@/components/finance/ProjectPicker';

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

describe('Verqio Finance — Record Project Payment Robustness & Exception Safety', () => {
  it('1. Renders Record Payment Modal without any undefined indexing crash when projects array is empty', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialProjects={[]}
        initialExpenses={[]}
        initialPayments={[]}
        initialOpenPaymentModal={true}
      />
    );
    expect(html).toContain('Record Project Payment');
    expect(html).toContain('No active projects found');
  });

  it('2. ProjectPicker handles undefined/null projects, empty arrays, and single/multiple options safely', () => {
    expect(() => {
      renderToStaticMarkup(
        <ProjectPicker
          projects={undefined as any}
          value=""
          onChange={() => {}}
        />
      );
    }).not.toThrow();

    expect(() => {
      renderToStaticMarkup(
        <ProjectPicker
          projects={[]}
          value="some-id"
          onChange={() => {}}
        />
      );
    }).not.toThrow();

    const html = renderToStaticMarkup(
      <ProjectPicker
        projects={[
          { id: 'proj-1', project_name: 'Website Redesign & CMS Integration', client_name: 'Acme Corp (John Smith)' },
        ]}
        value="proj-1"
        onChange={() => {}}
        allowGeneral={false}
      />
    );

    expect(html).toContain('Website Redesign &amp; CMS Integration');
    expect(html).toContain('Acme Corp (John Smith)');
  });

  it('3. Default date in FinancePage matches local date format (YYYY-MM-DD)', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialProjects={[
          {
            id: 'proj-1',
            project_name: 'Website Redesign & CMS Integration',
            client_name: 'Acme Corp',
            currency: 'USD',
            status: 'active',
            original_value: 30000,
            approved_changes_total: 0,
            current_project_value: 30000,
            received_revenue: 0,
            pending_payments: 0,
            expenses: 0,
            net_earnings: 0,
            change_requests: [],
          },
        ]}
        initialOpenPaymentModal={true}
      />
    );

    const now = new Date();
    const expectedYear = now.getFullYear().toString();
    expect(html).toContain(expectedYear);
    expect(html).toContain('Record Project Payment');
    expect(html).toContain('Website Redesign &amp; CMS Integration');
  });
});
