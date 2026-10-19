import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getExpensesHandler, POST as postExpenseHandler, DELETE as deleteExpenseHandler } from '@/app/api/finance/expenses/route';
import { GET as getPaymentsHandler, POST as postPaymentHandler, PATCH as patchPaymentHandler } from '@/app/api/finance/payments/route';
import { GET as getFinanceOverviewHandler } from '@/app/api/finance/route';
import { localFinanceStore } from '@/lib/finance/store';
import { calculatePortfolioFinancials, calculatePaymentBreakdown, calculateProjectFinancials } from '@/lib/financials';

const TEST_USER_ID = 'usr_real_freelancer_777';
const TEST_PROJECT_ID_1 = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
const TEST_PROJECT_ID_2 = 'b1ffcd00-0d1c-5fa9-cc7e-7cc0ce491b22';

// Mock createServerSupabaseClient to simulate authenticated user
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: TEST_USER_ID, email: 'freelancer@test.com' } },
        error: null,
      }),
    },
    from: (table: string) => {
      // Simulate project lookup
      if (table === 'projects') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              eq: (_col2: string, _val2: string) => ({
                single: async () => {
                  if (val === TEST_PROJECT_ID_1) {
                    return {
                      data: {
                        id: TEST_PROJECT_ID_1,
                        project_name: 'Brand Identity',
                        client_name: 'Acme Corp',
                        currency: 'USD',
                        price: 50000,
                      },
                      error: null,
                    };
                  }
                  return { data: null, error: { message: 'Not found' } };
                },
              }),
            }),
            order: () => Promise.resolve({
              data: [
                {
                  id: TEST_PROJECT_ID_1,
                  project_name: 'Brand Identity',
                  client_name: 'Acme Corp',
                  currency: 'USD',
                  price: 50000,
                  change_requests: [],
                },
              ],
              error: null,
            }),
          }),
        };
      }

      // Simulate Supabase table missing/cache notice to test reliable persistence layer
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
            single: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Table not in cache' } }),
          }),
        }),
        update: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({
                single: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Table not in cache' } }),
              }),
            }),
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

describe('Verqio Finance — End-to-End Real CRUD Flow & Calculation Integrity', () => {
  beforeEach(() => {
    // Clean up test store items for TEST_USER_ID
    localFinanceStore.clearForUser(TEST_USER_ID);
  });

  it('A & G: Creates a General / Business Expense with project_id = NULL', async () => {
    const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
      method: 'POST',
      body: JSON.stringify({
        description: 'Figma Subscription',
        category: 'Software',
        amount: 3323,
        date: '2026-08-27',
        project_id: '', // empty string should become null
        notes: 'Monthly team license',
      }),
    });

    const res = await postExpenseHandler(req);
    expect(res.status).toBe(201);
    const data = await res.json();

    expect(data.expense).toBeDefined();
    expect(data.expense.description).toBe('Figma Subscription');
    expect(data.expense.amount).toBe(3323);
    expect(data.expense.project_id).toBeNull();
    expect(data.expense.owner_id).toBe(TEST_USER_ID);
  });

  it('B & H: Creates a second Expense with Custom Category ("Travel & Lodging") and accumulates totals', async () => {
    // 1. First expense
    await postExpenseHandler(
      new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Hosting Server',
          category: 'Hosting',
          amount: 2000,
          date: '2026-08-27',
          project_id: null,
        }),
      })
    );

    // 2. Custom category expense
    const res2 = await postExpenseHandler(
      new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Client Onsite Flight',
          category: 'Travel & Lodging',
          amount: 1500,
          date: '2026-08-27',
          project_id: TEST_PROJECT_ID_1,
        }),
      })
    );

    expect(res2.status).toBe(201);
    const data2 = await res2.json();
    expect(data2.expense.category).toBe('Travel & Lodging');

    // 3. Verify Finance Overview accumulates expenses
    const getReq = new NextRequest('http://localhost:3000/api/finance');
    const getRes = await getFinanceOverviewHandler(getReq);
    const finData = await getRes.json();

    expect(finData.portfolio.totalExpenses).toBe(3500); // 2000 + 1500
  });

  it('C: Creates a Received Payment -> Revenue and Net Earnings increase correctly', async () => {
    // Record $10,000 received payment
    const payReq = new NextRequest('http://localhost:3000/api/finance/payments', {
      method: 'POST',
      body: JSON.stringify({
        project_id: TEST_PROJECT_ID_1,
        amount: 10000,
        date: '2026-08-27',
        description: 'Initial 50% Milestone',
        status: 'received',
      }),
    });

    const payRes = await postPaymentHandler(payReq);
    expect(payRes.status).toBe(201);
    const payData = await payRes.json();
    expect(payData.payment.amount).toBe(10000);
    expect(payData.payment.received_amount).toBe(10000);
    expect(payData.payment.status).toBe('received');

    // Record $3,323 expense
    await postExpenseHandler(
      new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Software Tools',
          category: 'Software',
          amount: 3323,
          date: '2026-08-27',
          project_id: null,
        }),
      })
    );

    // Verify Overview: Revenue = 10,000, Expenses = 3,323, Net Earnings = 6,677
    const finRes = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overview = await finRes.json();

    expect(overview.portfolio.totalReceivedRevenue).toBe(10000);
    expect(overview.portfolio.totalExpenses).toBe(3323);
    expect(overview.portfolio.netEarnings).toBe(6677);
  });

  it('D: Creates a Pending Payment -> Pending increases, Revenue does NOT increase', async () => {
    const payReq = new NextRequest('http://localhost:3000/api/finance/payments', {
      method: 'POST',
      body: JSON.stringify({
        project_id: TEST_PROJECT_ID_1,
        amount: 30000,
        date: '2026-08-27',
        description: 'Final Milestone Invoice',
        status: 'pending',
      }),
    });

    const payRes = await postPaymentHandler(payReq);
    expect(payRes.status).toBe(201);
    const payData = await payRes.json();
    expect(payData.payment.status).toBe('pending');
    expect(payData.payment.received_amount).toBe(0);

    const finRes = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overview = await finRes.json();

    expect(overview.portfolio.totalPendingPayments).toBe(30000);
    expect(overview.portfolio.totalReceivedRevenue).toBe(0);
    expect(overview.portfolio.netEarnings).toBe(0);
  });

  it('E: Creates a Partial Payment ($30k due, $10k received) -> $10k Revenue, $20k Pending', async () => {
    const payReq = new NextRequest('http://localhost:3000/api/finance/payments', {
      method: 'POST',
      body: JSON.stringify({
        project_id: TEST_PROJECT_ID_1,
        amount: 30000,
        received_amount: 10000,
        date: '2026-08-27',
        description: 'Phase 1 Partial Payment',
        status: 'partial',
      }),
    });

    const payRes = await postPaymentHandler(payReq);
    expect(payRes.status).toBe(201);
    const payData = await payRes.json();
    expect(payData.payment.amount).toBe(30000);
    expect(payData.payment.received_amount).toBe(10000);

    const finRes = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overview = await finRes.json();

    expect(overview.portfolio.totalReceivedRevenue).toBe(10000);
    expect(overview.portfolio.totalPendingPayments).toBe(20000);
  });

  it('F & J: Linked Expense and Payment appear in Project Breakdown', async () => {
    // Create linked payment
    await postPaymentHandler(
      new NextRequest('http://localhost:3000/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          project_id: TEST_PROJECT_ID_1,
          amount: 25000,
          date: '2026-08-27',
          description: 'Deposit',
          status: 'received',
        }),
      })
    );

    // Create linked expense
    await postExpenseHandler(
      new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Fonts & Mockups',
          category: 'Equipment',
          amount: 4000,
          date: '2026-08-27',
          project_id: TEST_PROJECT_ID_1,
        }),
      })
    );

    const finRes = await getFinanceOverviewHandler(new NextRequest('http://localhost:3000/api/finance'));
    const overview = await finRes.json();

    const proj = overview.projects.find((p: any) => p.id === TEST_PROJECT_ID_1);
    expect(proj).toBeDefined();
    expect(proj.received_revenue).toBe(25000);
    expect(proj.expenses).toBe(4000);
    expect(proj.net_earnings).toBe(21000); // 25000 - 4000
    expect(proj.payments.length).toBeGreaterThan(0);
  });
});
