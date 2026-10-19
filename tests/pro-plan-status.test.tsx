import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  getUserPlan,
  isProSubscription,
  normalizePlan,
  checkProjectCreationLimit,
  checkChangeRequestLimit,
  PLAN_CONFIG,
  DEV_FORCE_PRO_PLAN,
} from '@/lib/limits';
import { Sidebar } from '@/components/shell/Sidebar';
import { MobileDrawer } from '@/components/shell/MobileDrawer';
import { NotificationProvider } from '@/components/NotificationContext';

describe('Authoritative Pro Plan Status & Synchronization Suite', () => {
  describe('1. Global Configuration Integrity', () => {
    it('DEV_FORCE_PRO_PLAN must remain false for production subscription evaluation', () => {
      expect(DEV_FORCE_PRO_PLAN).toBe(false);
    });

    it('Plan configuration gives Pro users unlimited active projects and change requests', () => {
      expect(PLAN_CONFIG.pro.maxActiveProjects).toBe(Infinity);
      expect(PLAN_CONFIG.pro.maxChangeRequestsPerProject).toBe(Infinity);
      expect(PLAN_CONFIG.free.maxActiveProjects).toBe(3);
    });
  });

  describe('2. isProSubscription & normalizePlan Logic', () => {
    it('identifies standard active Pro subscription', () => {
      expect(isProSubscription({ plan: 'pro', status: 'active' })).toBe(true);
    });

    it('identifies trialing Pro subscription', () => {
      expect(isProSubscription({ plan: 'pro', status: 'trialing' })).toBe(true);
    });

    it('identifies past_due Pro subscription within grace window', () => {
      expect(isProSubscription({ plan: 'pro', status: 'past_due' })).toBe(true);
    });

    it('handles uppercase and trimmed plan/status strings', () => {
      expect(isProSubscription({ plan: ' PRO ', status: ' ACTIVE ' })).toBe(true);
      expect(isProSubscription({ plan: 'Pro', status: 'Active' })).toBe(true);
      expect(isProSubscription({ plan: 'PREMIUM', status: 'trialing' })).toBe(true);
    });

    it('recognizes active Pro with future current_period_end', () => {
      const future = new Date(Date.now() + 30 * 86400000).toISOString();
      expect(isProSubscription({ plan: 'pro', status: 'active', current_period_end: future })).toBe(true);
    });

    it('recognizes canceled Pro that is still within paid period', () => {
      const future = new Date(Date.now() + 5 * 86400000).toISOString();
      expect(isProSubscription({ plan: 'pro', status: 'canceled', current_period_end: future })).toBe(true);
    });

    it('rejects canceled Pro whose period end has expired', () => {
      const past = new Date(Date.now() - 5 * 86400000).toISOString();
      expect(isProSubscription({ plan: 'pro', status: 'canceled', current_period_end: past })).toBe(false);
    });

    it('rejects Free tier subscriptions', () => {
      expect(isProSubscription({ plan: 'free', status: 'free' })).toBe(false);
      expect(isProSubscription({ plan: 'free', status: 'active' })).toBe(false);
      expect(isProSubscription(null)).toBe(false);
      expect(isProSubscription(undefined)).toBe(false);
    });

    it('normalizes plan strings accurately', () => {
      expect(normalizePlan('pro')).toBe('pro');
      expect(normalizePlan('PRO')).toBe('pro');
      expect(normalizePlan('premium')).toBe('pro');
      expect(normalizePlan('free')).toBe('free');
      expect(normalizePlan(null)).toBe('free');
      expect(normalizePlan(undefined)).toBe('free');
    });
  });

  describe('3. getUserPlan Database Query Evaluation', () => {
    it('returns pro for user with active pro subscription record', async () => {
      const mockSupabase: any = {
        from: () => ({
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [{ plan: 'pro', status: 'active', current_period_end: new Date(Date.now() + 86400000).toISOString() }],
                error: null,
              }),
            }),
          }),
        }),
      };

      const plan = await getUserPlan(mockSupabase, 'usr_pro_123');
      expect(plan).toBe('pro');
    });

    it('returns pro when multiple subscription rows exist and at least one is active pro', async () => {
      const mockSupabase: any = {
        from: () => ({
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  { plan: 'pro', status: 'active', updated_at: '2026-08-30T10:00:00Z' },
                  { plan: 'free', status: 'free', updated_at: '2026-08-01T10:00:00Z' },
                ],
                error: null,
              }),
            }),
          }),
        }),
      };

      const plan = await getUserPlan(mockSupabase, 'usr_multi_sub');
      expect(plan).toBe('pro');
    });

    it('returns free when user has no subscription record', async () => {
      const mockSupabase: any = {
        from: () => ({
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      };

      const plan = await getUserPlan(mockSupabase, 'usr_new_123');
      expect(plan).toBe('free');
    });

    it('returns free when query errors or user is null', async () => {
      const mockSupabase: any = {
        from: () => ({
          select: () => ({
            eq: () => ({
              order: async () => ({ data: null, error: { message: 'DB Error' } }),
            }),
          }),
        }),
      };

      expect(await getUserPlan(mockSupabase, '')).toBe('free');
      expect(await getUserPlan(mockSupabase, 'usr_err')).toBe('free');
    });
  });

  describe('4. Sidebar & MobileDrawer UI Plan State Rendering', () => {
    it('renders PRO PLAN badge and unlocked text for PRO user in Sidebar (no Upgrade to Pro CTA)', () => {
      const html = renderToStaticMarkup(
        <NotificationProvider userId="usr_pro">
          <Sidebar
            user={{
              id: 'usr_pro',
              email: 'pro@verqio.com',
              name: 'Pro Freelancer',
              plan: 'pro',
            }}
          />
        </NotificationProvider>
      );

      expect(html).toContain('PRO PLAN');
      expect(html).toContain('Unlimited active projects and change requests unlocked');
      expect(html).toContain('Pro Freelancer');
      expect(html).not.toContain('Upgrade to Pro');
    });

    it('renders Upgrade to Pro CTA for FREE user in Sidebar', () => {
      const html = renderToStaticMarkup(
        <NotificationProvider userId="usr_free">
          <Sidebar
            user={{
              id: 'usr_free',
              email: 'free@verqio.com',
              name: 'Free Freelancer',
              plan: 'free',
            }}
          />
        </NotificationProvider>
      );

      expect(html).toContain('Verqio Pro');
      expect(html).toContain('Upgrade to Pro');
      expect(html).toContain('Freelancer');
      expect(html).not.toContain('PRO PLAN');
    });

    it('does NOT flash Upgrade to Pro CTA when user plan is undefined / loading', () => {
      const html = renderToStaticMarkup(
        <NotificationProvider userId="usr_loading">
          <Sidebar
            user={{
              id: 'usr_loading',
              email: 'loading@verqio.com',
              name: 'Loading User',
              plan: undefined,
            }}
          />
        </NotificationProvider>
      );

      expect(html).not.toContain('Upgrade to Pro');
      expect(html).not.toContain('PRO PLAN');
    });

    it('renders PRO PLAN in MobileDrawer for PRO user', () => {
      const html = renderToStaticMarkup(
        <NotificationProvider userId="usr_pro">
          <MobileDrawer
            isOpen={true}
            onClose={() => {}}
            user={{
              id: 'usr_pro',
              email: 'pro@verqio.com',
              name: 'Pro Freelancer',
              plan: 'pro',
            }}
          />
        </NotificationProvider>
      );

      expect(html).toContain('PRO PLAN');
      expect(html).toContain('Unlimited active projects and change requests unlocked');
      expect(html).not.toContain('Upgrade to Pro');
    });
  });

  describe('5. Feature Gating & Project Limits for Pro vs Free', () => {
    it('Pro users never hit the 3-project limit', async () => {
      const mockSupabasePro: any = {
        from: () => ({
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [{ plan: 'pro', status: 'active' }],
                error: null,
              }),
            }),
          }),
        }),
      };

      const res = await checkProjectCreationLimit(mockSupabasePro, 'usr_pro');
      expect(res.allowed).toBe(true);
      expect(res.plan).toBe('pro');
    });

    it('Free users with 3 projects are blocked from creating project #4', async () => {
      const mockSupabaseFree: any = {
        from: (table: string) => ({
          select: (cols: string, opts?: any) => ({
            eq: (col: string, val: any) => ({
              order: async () => ({ data: [{ plan: 'free', status: 'free' }], error: null }),
              neq: () => ({
                neq: async () => ({ count: 3, error: null }),
              }),
            }),
          }),
        }),
      };

      const res = await checkProjectCreationLimit(mockSupabaseFree, 'usr_free');
      expect(res.allowed).toBe(false);
      expect(res.plan).toBe('free');
      expect(res.message).toContain('3-project limit on the Free plan');
    });
  });
});
