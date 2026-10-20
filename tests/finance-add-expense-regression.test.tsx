import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { POST as postExpenseHandler, GET as getExpensesHandler } from '@/app/api/finance/expenses/route';
import { GET as getFinanceOverviewHandler } from '@/app/api/finance/route';
import { localFinanceStore } from '@/lib/finance/store';
import { createExpenseSchema } from '@/lib/validations/schemas';

const TEST_USER_ID = 'usr_regression_tester_999';
const TEST_PROJECT_ID = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

// Mock server Supabase client
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: TEST_USER_ID, email: 'finance_tester@verqio.com' } },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === 'projects') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              eq: (_col2: string, _val2: string) => ({
                single: async () => {
                  if (val === TEST_PROJECT_ID) {
                    return {
                      data: {
                        id: TEST_PROJECT_ID,
                        owner_id: TEST_USER_ID,
                        project_name: 'Client Mobile App',
                        client_name: 'Acme Corp',
                        currency: 'USD',
                        price: 25000,
                      },
                      error: null,
                    };
                  }
                  return { data: null, error: { message: 'Not found' } };
                },
              }),
              single: async () => {
                if (val === TEST_PROJECT_ID) {
                  return {
                    data: {
                      id: TEST_PROJECT_ID,
                      owner_id: TEST_USER_ID,
                      project_name: 'Client Mobile App',
                      client_name: 'Acme Corp',
                      currency: 'USD',
                      price: 25000,
                    },
                    error: null,
                  };
                }
                return { data: null, error: { message: 'Not found' } };
              },
            }),
            order: () => Promise.resolve({
              data: [
                {
                  id: TEST_PROJECT_ID,
                  owner_id: TEST_USER_ID,
                  project_name: 'Client Mobile App',
                  client_name: 'Acme Corp',
                  currency: 'USD',
                  price: 25000,
                  change_requests: [],
                },
              ],
              error: null,
            }),
          }),
        };
      }

      // Simulate fallback for expenses table to use local persistent store
      return {
        select: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback to local store' } }),
          }),
          in: () => Promise.resolve({ data: [], error: null }),
          order: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback to local store' } }),
          limit: () => Promise.resolve({ data: null, error: null }),
        }),
        insert: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'Fallback to local store' } }),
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

describe('Finance Add Expense Bug Fix & Regression Suite', () => {
  beforeEach(() => {
    localFinanceStore.clearForUser(TEST_USER_ID);
  });

  // 1. General Business Expense without a project
  describe('1. Saving a General Business Expense without a project', () => {
    it('saves successfully with project_id = null and does not attach to any project', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Adobe Creative Cloud',
          category: 'Software',
          amount: 54.99,
          date: '2026-10-20',
          project_id: null,
          notes: null,
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();

      expect(data.expense).toBeDefined();
      expect(data.expense.project_id).toBeNull();
      expect(data.expense.description).toBe('Adobe Creative Cloud');
      expect(data.expense.amount).toBe(54.99);
      expect(data.expense.notes).toBe('');

      // Verify stored in localFinanceStore without project_id
      const stored = localFinanceStore.getExpenses(TEST_USER_ID);
      expect(stored.length).toBe(1);
      expect(stored[0].project_id).toBeNull();

      // Verify that querying with a specific project id does NOT return this expense
      const projectExpenses = localFinanceStore.getExpenses(TEST_USER_ID, TEST_PROJECT_ID);
      expect(projectExpenses.length).toBe(0);
    });

    it('normalizes empty string project_id ("") to null', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Office Internet',
          category: 'Equipment',
          amount: 80,
          date: '2026-10-20',
          project_id: '',
          notes: '',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.expense.project_id).toBeNull();
    });
  });

  // 2. Saving an expense linked to a real project
  describe('2. Saving an expense linked to a real project', () => {
    it('associates the expense with the specified project UUID', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'App Store Developer License',
          category: 'Software',
          amount: 99,
          date: '2026-10-20',
          project_id: TEST_PROJECT_ID,
          notes: 'Required for client app deployment',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();

      expect(data.expense.project_id).toBe(TEST_PROJECT_ID);
      expect(data.expense.notes).toBe('Required for client app deployment');

      // Verify project-specific query returns the expense
      const projectExpenses = localFinanceStore.getExpenses(TEST_USER_ID, TEST_PROJECT_ID);
      expect(projectExpenses.length).toBe(1);
      expect(projectExpenses[0].id).toBe(data.expense.id);
    });
  });

  // 3. Optional notes omitted, empty, and null (The exact bug scenario)
  describe('3. Optional notes variations (omitted, empty, null, whitespace, valid)', () => {
    it('handles notes = null without throwing "Invalid input: expected string, received null"', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'GitHub Copilot Subscription',
          category: 'Software',
          amount: 19,
          date: '2026-10-20',
          project_id: null,
          notes: null, // Critical: previously failed here
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();

      expect(data.expense).toBeDefined();
      expect(data.expense.notes).toBe('');
      expect(data.error).toBeUndefined();
    });

    it('handles notes omitted (undefined) successfully', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Namecheap Domain Renewal',
          category: 'Domain',
          amount: 14.5,
          date: '2026-10-20',
          project_id: null,
          // notes omitted
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.expense.notes).toBe('');
    });

    it('handles notes = "" (empty string) successfully', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Slack Workspace',
          category: 'Software',
          amount: 25,
          date: '2026-10-20',
          notes: '',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.expense.notes).toBe('');
    });

    it('handles notes with surrounding whitespace by trimming it cleanly', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Ergonomic Mouse',
          category: 'Equipment',
          amount: 60,
          date: '2026-10-20',
          notes: '   Receipt filed in Q4 tax folder   ',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.expense.notes).toBe('Receipt filed in Q4 tax folder');
    });
  });

  // 4. Invalid or missing required fields
  describe('4. Invalid or missing required fields validation and user-friendly messages', () => {
    it('rejects missing or empty description with field-specific message', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: '',
          category: 'Software',
          amount: 50,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Description is required');
      expect(data.error).not.toContain('Invalid input: expected string, received null');
    });

    it('rejects null description with field-specific message instead of raw schema error', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: null,
          category: 'Software',
          amount: 50,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Description is required');
      expect(data.error).not.toContain('Invalid input: expected string, received null');
    });

    it('rejects description exceeding 100 characters', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'A'.repeat(101),
          category: 'Software',
          amount: 50,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Description cannot exceed 100 characters');
    });

    it('rejects missing or empty category with field-specific message', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Web Hosting',
          category: '',
          amount: 50,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Category is required');
    });

    it('rejects category exceeding 50 characters', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Web Hosting',
          category: 'C'.repeat(51),
          amount: 50,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Category cannot exceed 50 characters');
    });

    it('rejects invalid or non-positive amount', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Web Hosting',
          category: 'Hosting',
          amount: -20,
          date: '2026-10-20',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Amount must be greater than 0');
    });

    it('rejects invalid project UUID', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Web Hosting',
          category: 'Hosting',
          amount: 50,
          date: '2026-10-20',
          project_id: 'not-a-valid-uuid',
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Invalid project ID');
    });

    it('rejects notes exceeding 500 characters', async () => {
      const req = new NextRequest('http://localhost:3000/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Web Hosting',
          category: 'Hosting',
          amount: 50,
          date: '2026-10-20',
          notes: 'N'.repeat(501),
        }),
      });

      const res = await postExpenseHandler(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe('Notes cannot exceed 500 characters');
    });
  });

  // 5. Successful persistence and UI overview refresh
  describe('5. Persistence and UI overview refresh', () => {
    it('persists expense and updates finance overview totals and net earnings', async () => {
      // 1. Create a General Business Expense
      const expRes = await postExpenseHandler(
        new NextRequest('http://localhost:3000/api/finance/expenses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: 'Vercel Pro Team',
            category: 'Software',
            amount: 150,
            date: '2026-10-20',
            project_id: null,
            notes: null,
          }),
        })
      );
      expect(expRes.status).toBe(201);

      // 2. Query overview endpoint
      const overviewRes = await getFinanceOverviewHandler(
        new NextRequest('http://localhost:3000/api/finance')
      );
      expect(overviewRes.status).toBe(200);
      const overviewData = await overviewRes.json();

      // Check expenses list contains the new expense
      const matching = overviewData.expenses.find((e: any) => e.description === 'Vercel Pro Team');
      expect(matching).toBeDefined();
      expect(matching.amount).toBe(150);
      expect(matching.project_id).toBeNull();

      // Check portfolio totals reflect the new expense
      expect(overviewData.portfolio.totalExpenses).toBe(150);
      expect(overviewData.portfolio.netEarnings).toBe(-150); // 0 received - 150 expenses
    });

    it('renders Add Expense modal with General / Business Expense option and required fields', () => {
      const html = renderToStaticMarkup(<FinancePage initialOpenExpenseModal={true} />);
      expect(html).toContain('Add Expense');
      expect(html).toContain('Category *');
      expect(html).toContain('Amount ($) *');
      expect(html).toContain('Description *');
      expect(html).toContain('Date *');
      expect(html).toContain('Notes (Optional)');
      expect(html).toContain('Associated Project (Optional)');
      expect(html).toContain('General / Business Expense');
      expect(html).toContain('Save Expense');
    });
  });
});
