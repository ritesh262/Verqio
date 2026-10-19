import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { GET as getExpensesHandler, POST as postExpenseHandler, DELETE as deleteExpenseHandler } from '@/app/api/finance/expenses/route';
import { GET as getPaymentsHandler, POST as postPaymentHandler } from '@/app/api/finance/payments/route';
import { GET as getFinanceOverviewHandler } from '@/app/api/finance/route';
import { localFinanceStore } from '@/lib/finance/store';
import { calculatePortfolioFinancials, calculateProjectFinancials, calculatePaymentBreakdown } from '@/lib/financials';

const TEST_USER_ID = 'usr_calc_e2e_unique_555';
const TEST_PROJECT_ID = 'c2eebc88-8c0b-4ef8-bb6d-6bb9bd380a55';

// Mock server Supabase client
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: TEST_USER_ID, email: 'tester@verqio.com' } },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'projects') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: TEST_PROJECT_ID,
                    owner_id: TEST_USER_ID,
                    project_name: 'E-Commerce Redesign',
                    client_name: 'Globex Corp',
                    currency: 'USD',
                    price: 10000,
                  },
                  error: null,
                }),
              }),
              single: async () => ({
                data: {
                  id: TEST_PROJECT_ID,
                  owner_id: TEST_USER_ID,
                  project_name: 'E-Commerce Redesign',
                  client_name: 'Globex Corp',
                  currency: 'USD',
                  price: 10000,
                },
                error: null,
              }),
            }),
            order: () => Promise.resolve({
              data: [
                {
                  id: TEST_PROJECT_ID,
                  owner_id: TEST_USER_ID,
                  project_name: 'E-Commerce Redesign',
                  client_name: 'Globex Corp',
                  currency: 'USD',
                  price: 10000,
                  change_requests: [
                    { id: 'cr_1', request_number: 1, title: 'Extra Checkout Step', additional_price: 2500, status: 'approved' },
                    { id: 'cr_2', request_number: 2, title: 'Mobile App Wireframe', additional_price: 1500, status: 'sent' },
                  ],
                },
              ],
              error: null,
            }),
          }),
        };
      }

      return {
        select: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback' } }),
          }),
          in: () => Promise.resolve({ data: [], error: null }),
          order: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback' } }),
          limit: () => Promise.resolve({ data: null, error: null }),
        }),
        insert: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback' } }),
          }),
        }),
        delete: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
        }),
      };
    },
  }),
}));

// Mock client navigation and contexts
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
    formatPrice: (val: number) => `$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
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

describe('Verqio Finance — Real Calculations, Persistence & UI Data Flow', () => {
  beforeEach(() => {
    localFinanceStore.clearForUser(TEST_USER_ID);
  });

  it('1. Exact User Formula Verification: Received = $2000, Pending = $500, Expenses = $300 -> Revenue = $2000, Pending = $500, Expenses = $300, Net = $1700', async () => {
    // Record Received payment $2,000
    await postPaymentHandler(
      new NextRequest('http://localhost:3000/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          project_id: TEST_PROJECT_ID,
          amount: 2000,
          date: '2026-08-27',
          description: 'Milestone 1 Payment',
          status: 'received',
        }),
      })
    );

    // Record Pending payment $500
    await postPaymentHandler(
      new NextRequest('http://localhost:3000/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          project_id: TEST_PROJECT_ID,
          amount: 500,
          date: '2026-08-27',
          description: 'Milestone 2 Due',
          status: 'pending',
        }),
      })
    );

    // Record Expense $300
    const expRes = await postExpenseHandler(
      new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Cloud Database Hosting',
          category: 'Hosting',
          amount: 300,
          date: '2026-08-27',
          project_id: TEST_PROJECT_ID,
        }),
      })
    );
    const expData = await expRes.json();
    const createdExpenseId = expData.expense.id;

    // Fetch Overview
    const finRes = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overview = await finRes.json();

    // Verify Portfolio Formulas
    expect(overview.portfolio.totalReceivedRevenue).toBe(2000);
    expect(overview.portfolio.totalPendingPayments).toBe(500);
    expect(overview.portfolio.totalExpenses).toBe(300);
    expect(overview.portfolio.netEarnings).toBe(1700); // 2000 - 300

    // Verify Project Breakdown Formulas
    const project = overview.projects.find((p: any) => p.id === TEST_PROJECT_ID);
    expect(project).toBeDefined();
    // Project Value = Base ($10,000) + Approved CRs ($2,500) = $12,500
    expect(project.current_project_value).toBe(12500);
    expect(project.received_revenue).toBe(2000);
    expect(project.pending_payments).toBe(500);
    expect(project.expenses).toBe(300);
    expect(project.net_earnings).toBe(1700); // 2000 - 300

    // 2. Delete Expense -> Reverses effect on Total Expenses and Net Earnings
    const delReq = new NextRequest(`http://localhost:3000/api/finance/expenses?id=${createdExpenseId}`, {
      method: 'DELETE',
    });
    const delRes = await deleteExpenseHandler(delReq);
    expect(delRes.status).toBe(200);

    const finResAfterDel = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overviewAfterDel = await finResAfterDel.json();

    expect(overviewAfterDel.portfolio.totalExpenses).toBe(0);
    expect(overviewAfterDel.portfolio.netEarnings).toBe(2000); // 2000 - 0

    const projAfterDel = overviewAfterDel.projects.find((p: any) => p.id === TEST_PROJECT_ID);
    expect(projAfterDel.expenses).toBe(0);
    expect(projAfterDel.net_earnings).toBe(2000);
  });

  it('2. Financial Overview & Informational Callout is rendered on the UI', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialProjects={[
          {
            id: TEST_PROJECT_ID,
            project_name: 'E-Commerce Redesign',
            client_name: 'Globex Corp',
            currency: 'USD',
            status: 'in_progress',
            original_value: 10000,
            approved_changes_total: 2500,
            current_project_value: 12500,
            received_revenue: 2000,
            pending_payments: 500,
            expenses: 300,
            net_earnings: 1700,
            change_requests: [],
            payments: [],
          },
        ]}
        initialPayments={[
          {
            id: 'pay_1',
            project_id: TEST_PROJECT_ID,
            amount: 2000,
            received_amount: 2000,
            date: '2026-08-27',
            description: 'Milestone 1',
            status: 'received',
          },
          {
            id: 'pay_2',
            project_id: TEST_PROJECT_ID,
            amount: 500,
            date: '2026-08-27',
            description: 'Milestone 2',
            status: 'pending',
          },
        ]}
        initialExpenses={[
          {
            id: 'exp_1',
            project_id: TEST_PROJECT_ID,
            amount: 300,
            description: 'Hosting',
            category: 'Hosting',
            date: '2026-08-27',
          },
        ]}
      />
    );

    // Verify Informational Callout
    expect(html).toContain('fin-info-callout');
    expect(html).toContain('Project values');
    expect(html).toContain('represent agreed or potential revenue, not actual earnings.');

    // Verify Authoritative Metrics rendered
    expect(html).toContain('$2,000.00'); // Total Revenue
    expect(html).toContain('$500.00');   // Pending Payments
    expect(html).toContain('$300.00');   // Total Expenses
    expect(html).toContain('$1,700.00'); // Net Earnings
  });
});
