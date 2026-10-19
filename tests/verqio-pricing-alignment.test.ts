import { describe, it, expect } from 'vitest';
import { checkProjectCreationLimit, getUserPlan, PLAN_CONFIG, DEV_FORCE_PRO_PLAN } from '../lib/limits';
import { BASE_PRICES_USD, formatSubscriptionPrice, getSubscriptionPricingDetails, convertUSD } from '../lib/currency';
import { PRO_PLAN_PRICE_USD, PRO_PLAN_ANNUAL_PRICE_USD } from '../lib/stripe/client';
import { normalizePlan } from '../components/Header';

describe('Verqio — Pricing Update & Plan Logic Alignment Suite', () => {
  describe('1. Authoritative Plan Configuration & Limits', () => {
    it('defines Free plan with 3 active projects and 2 default revision rounds', () => {
      expect(PLAN_CONFIG.free.plan).toBe('free');
      expect(PLAN_CONFIG.free.maxActiveProjects).toBe(3);
      expect(PLAN_CONFIG.free.defaultRevisionRounds).toBe(2);
    });

    it('defines Pro plan with Infinity active projects and configurable revision allowance', () => {
      expect(PLAN_CONFIG.pro.plan).toBe('pro');
      expect(PLAN_CONFIG.pro.maxActiveProjects).toBe(Infinity);
      expect(PLAN_CONFIG.pro.defaultRevisionRounds).toBe(2);
    });

    it('ensures DEV_FORCE_PRO_PLAN is false by default for real subscription detection', () => {
      expect(DEV_FORCE_PRO_PLAN).toBe(false);
    });
  });

  describe('2. Project Limit Enforcement on Free & Pro Tiers', () => {
    const createMockSupabase = (plan: 'free' | 'pro', activeCount: number) => ({
      from: (table: string) => ({
        select: (cols: string, opts?: any) => ({
          eq: (col: string, val: any) => ({
            single: async () => ({
              data: plan === 'pro'
                ? { plan: 'pro', status: 'active', current_period_end: new Date(Date.now() + 86400000).toISOString() }
                : { plan: 'free', status: 'free' },
            }),
            neq: (c1: string, v1: any) => ({
              neq: async (c2: string, v2: any) => ({ count: activeCount, error: null }),
            }),
          }),
        }),
      }),
    });

    it('allows Free user to create project #1 (0 active projects)', async () => {
      const res = await checkProjectCreationLimit(createMockSupabase('free', 0) as any, 'usr_free');
      expect(res.allowed).toBe(true);
      expect(res.plan).toBe('free');
    });

    it('allows Free user to create project #2 (1 active project)', async () => {
      const res = await checkProjectCreationLimit(createMockSupabase('free', 1) as any, 'usr_free');
      expect(res.allowed).toBe(true);
      expect(res.plan).toBe('free');
    });

    it('allows Free user to create project #3 (2 active projects)', async () => {
      const res = await checkProjectCreationLimit(createMockSupabase('free', 2) as any, 'usr_free');
      expect(res.allowed).toBe(true);
      expect(res.plan).toBe('free');
    });

    it('blocks Free user when attempting project #4 (3 active projects)', async () => {
      const res = await checkProjectCreationLimit(createMockSupabase('free', 3) as any, 'usr_free');
      expect(res.allowed).toBe(false);
      expect(res.plan).toBe('free');
      expect(res.message).toBe("You've reached the 3-project limit on the Free plan. Upgrade to Pro for unlimited projects.");
    });

    it('permits Pro users to create unlimited projects', async () => {
      const res = await checkProjectCreationLimit(createMockSupabase('pro', 99) as any, 'usr_pro');
      expect(res.allowed).toBe(true);
      expect(res.plan).toBe('pro');
    });

    it('excludes completed and archived projects from active project count calculation', async () => {
      const filters: Record<string, any[]> = {};
      const mockSupabase: any = {
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { plan: 'free', status: 'free' } }),
              neq: (c1: string, v1: any) => {
                filters[c1] = filters[c1] || [];
                filters[c1].push(v1);
                return {
                  neq: async (c2: string, v2: any) => {
                    filters[c2] = filters[c2] || [];
                    filters[c2].push(v2);
                    return { count: 2, error: null };
                  },
                };
              },
            }),
          }),
        }),
      };

      const res = await checkProjectCreationLimit(mockSupabase, 'usr_free');
      expect(res.allowed).toBe(true);
      expect(filters.status).toContain('archived');
      expect(filters.status).toContain('completed');
    });
  });

  describe('3. Global Pricing & Currency Calculations', () => {
    it('authoritative USD base prices are $12/month and $120/year', () => {
      expect(BASE_PRICES_USD.monthly).toBe(12);
      expect(BASE_PRICES_USD.annual).toBe(120);
    });

    it('calculates USD annual savings as $24/year and $10/month equivalent', () => {
      const usd = getSubscriptionPricingDetails('USD');
      expect(usd.monthlyPrice).toBe('$12.00');
      expect(usd.annualPrice).toBe('$120.00');
      expect(usd.annualRegularPrice).toBe('$144.00');
      expect(usd.annualSavings).toBe('$24.00');
      expect(usd.annualEffectiveMonthly).toBe('$10.00');
      expect(usd.annualDiscountPercent).toBe(17);
    });

    it('formats subscription prices across multiple currencies', () => {
      expect(formatSubscriptionPrice('USD', 'month')).toBe('$12.00');
      expect(formatSubscriptionPrice('USD', 'year')).toBe('$120.00');
      expect(formatSubscriptionPrice('EUR', 'month')).toBe('€11.04');
      expect(formatSubscriptionPrice('GBP', 'month')).toBe('£9.48');
      expect(formatSubscriptionPrice('CAD', 'month')).toBe('$16.32');
    });

    it('verifies Stripe unit amounts in cents: $1200 for month, $12000 for year', () => {
      expect(PRO_PLAN_PRICE_USD).toBe(1200);
      expect(PRO_PLAN_ANNUAL_PRICE_USD).toBe(12000);
    });
  });

  describe('4. Plan Display Normalization', () => {
    it('normalizes authoritative subscription plan strings accurately', () => {
      expect(normalizePlan('pro')).toBe('pro');
      expect(normalizePlan('PRO')).toBe('pro');
      expect(normalizePlan('premium')).toBe('pro');
      expect(normalizePlan('free')).toBe('free');
      expect(normalizePlan('FREE')).toBe('free');
      expect(normalizePlan(null)).toBe('free');
      expect(normalizePlan(undefined)).toBe('free');
    });
  });
});
