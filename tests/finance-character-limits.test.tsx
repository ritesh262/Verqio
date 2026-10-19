import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FinancePage from '@/app/(dashboard)/finance/page';
import { createExpenseSchema, createPaymentSchema } from '@/lib/validations/schemas';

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

describe('Verqio Finance — Character Limits & Live Counters', () => {
  it('1. Validation schemas strictly enforce 100 (description), 50 (category), and 500 (notes) limits', () => {
    const validExpense = {
      description: 'A'.repeat(100),
      category: 'B'.repeat(50),
      amount: 1500,
      date: '2026-08-27',
      notes: 'C'.repeat(500),
    };
    expect(createExpenseSchema.safeParse(validExpense).success).toBe(true);

    const invalidDescExpense = { ...validExpense, description: 'A'.repeat(101) };
    const descResult = createExpenseSchema.safeParse(invalidDescExpense);
    expect(descResult.success).toBe(false);

    const invalidCatExpense = { ...validExpense, category: 'B'.repeat(51) };
    const catResult = createExpenseSchema.safeParse(invalidCatExpense);
    expect(catResult.success).toBe(false);

    const invalidNotesExpense = { ...validExpense, notes: 'C'.repeat(501) };
    const notesResult = createExpenseSchema.safeParse(invalidNotesExpense);
    expect(notesResult.success).toBe(false);

    const validPayment = {
      project_id: '123e4567-e89b-12d3-a456-426614174000',
      amount: 5000,
      date: '2026-08-27',
      description: 'P'.repeat(100),
      notes: 'N'.repeat(500),
      status: 'received' as const,
    };
    expect(createPaymentSchema.safeParse(validPayment).success).toBe(true);

    const invalidDescPayment = { ...validPayment, description: 'P'.repeat(101) };
    expect(createPaymentSchema.safeParse(invalidDescPayment).success).toBe(false);

    const invalidNotesPayment = { ...validPayment, notes: 'N'.repeat(501) };
    expect(createPaymentSchema.safeParse(invalidNotesPayment).success).toBe(false);
  });

  it('2. Add Expense modal renders live character counters and maxLength attributes', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialOpenExpenseModal={true}
        initialProjects={[
          {
            id: '123e4567-e89b-12d3-a456-426614174000',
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

    // Verify counter elements and label rows
    expect(html).toContain('fin-form-label-row');
    expect(html).toContain('fin-char-counter');
    expect(html).toContain('0 / 100');
    expect(html).toContain('0 / 500');

    // Verify maxLength attributes on inputs
    expect(html.toLowerCase()).toContain('maxlength="100"');
    expect(html.toLowerCase()).toContain('maxlength="500"');
  });

  it('3. Record Payment modal renders live character counters and maxLength attributes', () => {
    const html = renderToStaticMarkup(
      <FinancePage
        initialOpenPaymentModal={true}
        initialProjects={[
          {
            id: '123e4567-e89b-12d3-a456-426614174000',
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

    expect(html).toContain('fin-form-label-row');
    expect(html).toContain('fin-char-counter');
    expect(html.toLowerCase()).toContain('maxlength="100"');
    expect(html.toLowerCase()).toContain('maxlength="500"');
  });
});
