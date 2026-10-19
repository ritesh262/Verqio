import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sidebar } from '@/components/shell/Sidebar';
import { MobileDrawer } from '@/components/shell/MobileDrawer';
import { FinanceModal } from '@/components/finance/FinanceModal';
import { ProjectPicker } from '@/components/finance/ProjectPicker';
import {
  calculateProjectFinancials,
  calculatePortfolioFinancials,
  calculatePaymentBreakdown,
  ChangeRequestFinancialItem,
  PaymentItem,
  ExpenseItem,
} from '@/lib/financials';
import {
  createExpenseSchema,
  createPaymentSchema,
  EXPENSE_CATEGORIES,
} from '@/lib/validations/schemas';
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
    formatPrice: (amount: number) => `₹${amount.toLocaleString('en-IN')}`,
    currencyConfig: { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  }),
}));

describe('Verqio Finance Manager — Module & Architecture Tests', () => {
  // 1. SIDEBAR & NAVIGATION INTEGRATION
  describe('1. Sidebar & Mobile Drawer Navigation', () => {
    it('renders Finance in Sidebar between Projects and Files', () => {
      const html = renderToStaticMarkup(<Sidebar user={{ id: 'user-1', name: 'Rituu' }} />);

      expect(html).toContain('Finance');
      expect(html).toContain('href="/finance"');

      // Verify order: Dashboard -> Projects -> Finance -> Files
      const dashIdx = html.indexOf('href="/dashboard"');
      const projIdx = html.indexOf('href="/projects"');
      const finIdx = html.indexOf('href="/finance"');
      const filesIdx = html.indexOf('href="/files"');

      expect(dashIdx).toBeLessThan(projIdx);
      expect(projIdx).toBeLessThan(finIdx);
      expect(finIdx).toBeLessThan(filesIdx);
    });

    it('renders Finance in MobileDrawer between Projects and Files', () => {
      const html = renderToStaticMarkup(
        <MobileDrawer isOpen={true} onClose={vi.fn()} user={{ id: 'user-1', name: 'Rituu' }} />
      );

      expect(html).toContain('Finance');
      expect(html).toContain('href="/finance"');
    });
  });

  // 2. FINANCIAL MATHEMATICAL ENGINE & DATA INTEGRITY
  describe('2. Financial Calculations & Strict Rule Enforcement', () => {
    it('derives Project Value from Base + Approved CRs only (Pending & Declined ignored)', () => {
      const rawCRs: ChangeRequestFinancialItem[] = [
        { id: '1', status: 'approved', additional_price: 8000 },
        { id: '2', status: 'approved', additional_price: 4000 },
        { id: '3', status: 'sent', additional_price: 6000 }, // Pending -> potential only
        { id: '4', status: 'declined', additional_price: 3000 }, // Declined -> ignored
      ];

      const fin = calculateProjectFinancials(85000, rawCRs);

      expect(fin.originalValue).toBe(85000);
      expect(fin.approvedChangesTotal).toBe(12000);
      expect(fin.pendingChangesTotal).toBe(6000);
      expect(fin.confirmedValue).toBe(97000); // 85000 + 12000
      expect(fin.potentialValue).toBe(103000); // 97000 + 6000
    });

    it('DATA FLOW TEST: Project with $110k value and ZERO payment records correctly shows Project Value $110k while Summary Cards show $0', () => {
      const projects = [
        {
          price: 100000,
          change_requests: [{ status: 'approved', additional_price: 10000 }],
        },
      ];
      const payments: PaymentItem[] = [];
      const expenses: ExpenseItem[] = [];

      const portfolio = calculatePortfolioFinancials(projects as any, payments, expenses);

      // Project Value is preserved and calculated
      expect(portfolio.totalProjectValue).toBe(110000);
      // Realized cash metrics are strictly zero
      expect(portfolio.totalReceivedRevenue).toBe(0);
      expect(portfolio.totalPendingPayments).toBe(0);
      expect(portfolio.totalExpenses).toBe(0);
      expect(portfolio.netEarnings).toBe(0);
    });

    it('USER EXAMPLE 2: Project with $110k value, Received = $40k, Pending = $20k', () => {
      const projects = [
        {
          price: 100000,
          change_requests: [{ status: 'approved', additional_price: 10000 }],
        },
      ];
      const payments: PaymentItem[] = [
        {
          id: 'pay-1',
          project_id: 'p1',
          amount: 40000,
          date: '2026-08-20',
          description: 'Deposit',
          status: 'received',
        },
        {
          id: 'pay-2',
          project_id: 'p1',
          amount: 20000,
          date: '2026-08-25',
          description: 'Milestone 2 Due',
          status: 'pending',
        },
      ];
      const expenses: ExpenseItem[] = [];

      const portfolio = calculatePortfolioFinancials(projects as any, payments, expenses);

      expect(portfolio.totalProjectValue).toBe(110000);
      expect(portfolio.totalReceivedRevenue).toBe(40000);
      expect(portfolio.totalPendingPayments).toBe(20000);
      expect(portfolio.totalExpenses).toBe(0);
      expect(portfolio.netEarnings).toBe(40000);
    });

    it('PARTIAL PAYMENTS: handles partial payments correctly (received portion to revenue, remaining to pending)', () => {
      const payments: PaymentItem[] = [
        {
          id: 'pay-1',
          project_id: 'p1',
          amount: 30000,
          received_amount: 10000,
          date: '2026-08-20',
          description: 'Phase 1 Partial',
          status: 'partial',
        },
      ];

      const { receivedRevenue, pendingPayments } = calculatePaymentBreakdown(payments);

      expect(receivedRevenue).toBe(10000);
      expect(pendingPayments).toBe(20000);
    });

    it('enforces strict Net Earnings formula = Received Revenue - Total Expenses', () => {
      const projects = [
        {
          price: 85000,
          change_requests: [{ status: 'approved', additional_price: 8000 }],
        },
      ];

      const payments: PaymentItem[] = [
        {
          id: 'pay-1',
          project_id: 'p1',
          amount: 50000,
          date: '2026-08-20',
          description: 'Milestone 1',
          status: 'received',
        },
        {
          id: 'pay-2',
          project_id: 'p1',
          amount: 35000,
          date: '2026-08-25',
          description: 'Milestone 2',
          status: 'pending',
        },
      ];

      const expenses: ExpenseItem[] = [
        {
          id: 'exp-1',
          description: 'Hosting & Domain',
          category: 'Hosting',
          amount: 5000,
          date: '2026-08-22',
        },
      ];

      const portfolio = calculatePortfolioFinancials(projects as any, payments, expenses);

      expect(portfolio.totalProjectValue).toBe(93000);
      expect(portfolio.totalReceivedRevenue).toBe(50000);
      expect(portfolio.totalExpenses).toBe(5000);
      expect(portfolio.totalPendingPayments).toBe(35000);
      expect(portfolio.netEarnings).toBe(45000);
    });
  });

  // 3. EXPENSES & PAYMENTS VALIDATIONS
  describe('3. Validation Schemas', () => {
    it('validates expense creation with predefined and custom categories', () => {
      const validPredefined = createExpenseSchema.safeParse({
        description: 'Figma Subscription',
        category: 'Software',
        amount: 1200,
        date: '2026-08-20',
      });
      expect(validPredefined.success).toBe(true);

      const validCustom = createExpenseSchema.safeParse({
        description: 'Client Dinner & Travel',
        category: 'Travel & Dining',
        amount: 350,
        date: '2026-08-22',
      });
      expect(validCustom.success).toBe(true);

      const invalidEmptyCat = createExpenseSchema.safeParse({
        description: 'No Category',
        category: '',
        amount: 500,
      });
      expect(invalidEmptyCat.success).toBe(false);
    });

    it('validates payment creation with valid statuses and optional received_amount', () => {
      const valid = createPaymentSchema.safeParse({
        project_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        amount: 30000,
        received_amount: 10000,
        date: '2026-08-20',
        description: 'Advance Deposit',
        status: 'partial',
      });
      expect(valid.success).toBe(true);
    });
  });

  // 4. UI STATIC RENDERING & TABLE LAYOUT
  describe('4. Finance Overview UI & Table Layout', () => {
    it('renders Finance Overview header, top 4 metric cards, and navigation tabs', () => {
      const html = renderToStaticMarkup(<FinancePage />);

      expect(html).toContain('Finance');
      expect(html).toContain('Keep track of what you&#x27;re earning, what&#x27;s pending, and how your projects are performing.');
      expect(html).toContain('TOTAL REVENUE');
      expect(html).toContain('PENDING PAYMENTS');
      expect(html).toContain('TOTAL EXPENSES');
      expect(html).toContain('NET EARNINGS');
      expect(html).toContain('Revenue Overview');
      expect(html).toContain('Project Finances');
      expect(html).toContain('Income &amp; Payments');
      expect(html).toContain('Expenses');
      expect(html).toContain('Financial Activity');
    });

    it('renders clean empty state when no financial data exists', () => {
      const html = renderToStaticMarkup(<FinancePage />);

      expect(html).toContain('No financial activity yet.');
      expect(html).toContain('Your project payments and earnings will appear here once received.');
    });
  });

  // 5. MODAL ARCHITECTURE & SCROLL LOCK
  describe('5. Modal Architecture & Behavior', () => {
    it('renders FinanceModal with fixed header, scrollable body, and fixed footer', () => {
      const html = renderToStaticMarkup(
        <FinanceModal
          isOpen={true}
          onClose={vi.fn()}
          title="Add Expense"
          subtitle="Track software, tools, domain, and operating costs."
          footer={<button type="button">Save Expense</button>}
        >
          <div className="form-content">Form Input Fields</div>
        </FinanceModal>
      );

      expect(html).toContain('fin-modal-backdrop');
      expect(html).toContain('fin-modal-card');
      expect(html).toContain('fin-modal-header');
      expect(html).toContain('Add Expense');
      expect(html).toContain('fin-modal-body');
      expect(html).toContain('Form Input Fields');
      expect(html).toContain('fin-modal-footer');
      expect(html).toContain('Save Expense');
    });

    it('does not render FinanceModal when isOpen is false', () => {
      const html = renderToStaticMarkup(
        <FinanceModal isOpen={false} onClose={vi.fn()} title="Add Expense">
          <div>Hidden</div>
        </FinanceModal>
      );

      expect(html).toBe('');
    });
  });

  // 6. SEARCHABLE PROJECT PICKER
  describe('6. Searchable ProjectPicker Component', () => {
    const sampleProjects = [
      { id: 'p-1', project_name: 'Brand Identity & Design System', client_name: 'Apex Innovations (Sarah Chen)' },
      { id: 'p-2', project_name: 'Website Redesign & CMS Integration', client_name: 'Acme Corp (John Smith)' },
      { id: 'p-3', project_name: 'Mobile App MVP', client_name: 'Startup Inc' },
    ];

    it('renders General / Business Expense when allowGeneral is true and value is empty', () => {
      const html = renderToStaticMarkup(
        <ProjectPicker
          projects={sampleProjects}
          value=""
          onChange={vi.fn()}
          allowGeneral={true}
          generalLabel="General / Business Expense"
        />
      );

      expect(html).toContain('General / Business Expense');
      expect(html).toContain('fin-picker-trigger');
    });

    it('renders selected project name and client info when value matches a project', () => {
      const html = renderToStaticMarkup(
        <ProjectPicker
          projects={sampleProjects}
          value="p-1"
          onChange={vi.fn()}
          allowGeneral={true}
        />
      );

      expect(html).toContain('Brand Identity &amp; Design System');
      expect(html).toContain('Apex Innovations (Sarah Chen)');
    });
  });
});
