import { describe, it, expect } from 'vitest';
import { checkProjectCreationLimit, checkChangeRequestLimit, PLAN_CONFIG } from '../lib/limits';

describe('Server-Side Plan Limits Enforcement', () => {
  it('enforces FREE plan limit of 3 active projects when active count is 3 or more', async () => {
    const mockSupabaseFree: any = {
      from: (table: string) => ({
        select: (cols: string, opts?: any) => ({
          eq: (col: string, val: any) => ({
            single: async () => ({ data: { plan: 'free', status: 'free' } }),
            neq: (c1: string, v1: any) => ({
              neq: async (c2: string, v2: any) => ({ count: 3, error: null }),
            }),
          }),
        }),
      }),
    };

    const result = await checkProjectCreationLimit(mockSupabaseFree, 'usr_free_123');
    expect(result.allowed).toBe(false);
    expect(result.plan).toBe('free');
    expect(result.message).toBe("You've reached the 3-project limit on the Free plan. Upgrade to Pro for unlimited projects.");
  });

  it('permits project creation on FREE plan when user has 0, 1, or 2 active projects', async () => {
    for (const count of [0, 1, 2]) {
      const mockSupabaseFreeCount: any = {
        from: (table: string) => ({
          select: (cols: string, opts?: any) => ({
            eq: (col: string, val: any) => ({
              single: async () => ({ data: { plan: 'free', status: 'free' } }),
              neq: (c1: string, v1: any) => ({
                neq: async (c2: string, v2: any) => ({ count, error: null }),
              }),
            }),
          }),
        }),
      };

      const result = await checkProjectCreationLimit(mockSupabaseFreeCount, 'usr_free_123');
      expect(result.allowed).toBe(true);
      expect(result.plan).toBe('free');
    }
  });

  it('permits unlimited project creation on PRO plan', async () => {
    const mockSupabasePro: any = {
      from: (table: string) => ({
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            single: async () => ({ data: { plan: 'pro', status: 'active', current_period_end: new Date(Date.now() + 86400000).toISOString() } }),
          }),
        }),
      }),
    };

    const result = await checkProjectCreationLimit(mockSupabasePro, 'usr_pro_123');
    expect(result.allowed).toBe(true);
    expect(result.plan).toBe('pro');
  });

  it('verifies that checkProjectCreationLimit queries exclude archived and completed projects', async () => {
    const neqCalls: Array<{ column: string; value: any }> = [];
    const mockSupabaseFilterCheck: any = {
      from: (table: string) => ({
        select: (cols: string, opts?: any) => ({
          eq: (col: string, val: any) => ({
            single: async () => ({ data: { plan: 'free', status: 'free' } }),
            neq: (c1: string, v1: any) => {
              neqCalls.push({ column: c1, value: v1 });
              return {
                neq: async (c2: string, v2: any) => {
                  neqCalls.push({ column: c2, value: v2 });
                  return { count: 1, error: null };
                },
              };
            },
          }),
        }),
      }),
    };

    const result = await checkProjectCreationLimit(mockSupabaseFilterCheck, 'usr_free_123');
    expect(result.allowed).toBe(true);
    expect(neqCalls).toContainEqual({ column: 'status', value: 'archived' });
    expect(neqCalls).toContainEqual({ column: 'status', value: 'completed' });
  });

  it('enforces change request limits on FREE tier (max 3)', async () => {
    const mockSupabaseCR: any = {
      from: (table: string) => ({
        select: (cols: string, opts?: any) => ({
          eq: (col: string, val: any) => {
            if (table === 'subscriptions') {
              return { single: async () => ({ data: { plan: 'free', status: 'free' } }) };
            }
            return { count: 3, error: null };
          },
        }),
      }),
    };

    const result = await checkChangeRequestLimit(mockSupabaseCR, 'usr_free_123', 'prj_123');
    expect(result.allowed).toBe(false);
    expect(result.message).toContain('3 change requests');
  });
});
