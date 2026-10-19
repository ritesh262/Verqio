import { SupabaseClient } from '@supabase/supabase-js';

export interface PlanLimits {
  plan: 'free' | 'pro';
  maxActiveProjects: number;
  maxChangeRequestsPerProject: number;
  pdfExportAllowed: boolean;
}

export const PLAN_CONFIG = {
  free: {
    plan: 'free' as const,
    maxActiveProjects: 3,
    defaultRevisionRounds: 2,
    maxChangeRequestsPerProject: 3,
    pdfExportAllowed: true,
  },
  pro: {
    plan: 'pro' as const,
    maxActiveProjects: Infinity,
    defaultRevisionRounds: 2,
    maxChangeRequestsPerProject: Infinity,
    pdfExportAllowed: true,
  },
};

// ==============================================================================
// DEVELOPMENT/TESTING OVERRIDE
// Production behavior must use the authoritative Supabase subscription state.
// Set to false for standard production behavior.
// ==============================================================================
export const DEV_FORCE_PRO_PLAN = false;

/**
 * Normalizes any plan string to 'free' or 'pro'.
 */
export function normalizePlan(plan?: string | null): 'free' | 'pro' {
  if (!plan) return 'free';
  const lower = String(plan).toLowerCase().trim();
  if (lower === 'pro' || lower === 'premium') return 'pro';
  return 'free';
}

/**
 * Authoritative check to determine if a database subscription record is an active Pro subscription.
 */
export function isProSubscription(sub: any): boolean {
  if (!sub) return false;

  const plan = String(sub.plan || '').toLowerCase().trim();
  const status = String(sub.status || '').toLowerCase().trim();

  // Recognize 'pro', 'premium', or if status itself is recorded as 'pro'
  const isProPlan = plan === 'pro' || plan === 'premium' || status === 'pro';

  // Recognize active statuses in Stripe / Database: active, trialing, past_due, paid, active_monthly, active_annual, pro, canceled (if paid period end is in future)
  const isActiveStatus =
    status === 'active' ||
    status === 'trialing' ||
    status === 'past_due' ||
    status === 'paid' ||
    status === 'active_monthly' ||
    status === 'active_annual' ||
    status === 'canceled' ||
    status === 'pro';

  if (!isProPlan || !isActiveStatus) {
    return false;
  }

  // If status is canceled, check if the paid period end is still in the future
  if (status === 'canceled') {
    if (sub.current_period_end) {
      const periodEnd = new Date(sub.current_period_end).getTime();
      return !isNaN(periodEnd) && periodEnd > Date.now();
    }
    return false;
  }

  if (status === 'unpaid' || status === 'incomplete_expired') {
    return false;
  }

  // Active / trialing / past_due pro subscription
  return true;
}

/**
 * Authoritative single source of truth for user plan status across server & client.
 */
export async function getUserPlan(supabase: SupabaseClient, userId: string): Promise<'free' | 'pro'> {
  if (DEV_FORCE_PRO_PLAN && process.env.NODE_ENV === 'development') {
    return 'pro';
  }

  if (!userId) return 'free';

  try {
    const query = supabase
      .from('subscriptions')
      .select('plan, status, current_period_end, updated_at, created_at')
      .eq('user_id', userId);

    let res: any;
    if (typeof (query as any).order === 'function') {
      res = await (query as any).order('updated_at', { ascending: false });
    } else {
      res = await query;
    }

    if (res?.data) {
      if (Array.isArray(res.data)) {
        if (res.data.length === 0) return 'free';
        const hasActivePro = res.data.some((row: any) => isProSubscription(row));
        return hasActivePro ? 'pro' : 'free';
      } else if (typeof res.data === 'object') {
        return isProSubscription(res.data) ? 'pro' : 'free';
      }
    }

    // Fallback: If mock or client returned single() method directly on query
    if (typeof (query as any).single === 'function') {
      const singleRes = await (query as any).single();
      if (singleRes?.data) {
        return isProSubscription(singleRes.data) ? 'pro' : 'free';
      }
    }

    return 'free';
  } catch (err) {
    return 'free';
  }
}

export async function checkProjectCreationLimit(
  supabase: SupabaseClient,
  userId: string
): Promise<{ allowed: boolean; message?: string; plan: 'free' | 'pro' }> {
  const plan = await getUserPlan(supabase, userId);

  if (plan === 'pro') {
    return { allowed: true, plan: 'pro' };
  }

  // Check how many active projects this user currently owns (exclude completed and archived projects)
  const { count, error } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .neq('status', 'archived')
    .neq('status', 'completed');

  if (error) {
    console.error('Error checking project count:', error);
    return { allowed: true, plan: 'free' };
  }

  const activeCount = count || 0;
  if (activeCount >= PLAN_CONFIG.free.maxActiveProjects) {
    return {
      allowed: false,
      plan: 'free',
      message: "You've reached the 3-project limit on the Free plan. Upgrade to Pro for unlimited projects.",
    };
  }

  return { allowed: true, plan: 'free' };
}

export async function checkChangeRequestLimit(
  supabase: SupabaseClient,
  userId: string,
  projectId: string
): Promise<{ allowed: boolean; message?: string; plan: 'free' | 'pro' }> {
  const plan = await getUserPlan(supabase, userId);

  if (plan === 'pro') {
    return { allowed: true, plan: 'pro' };
  }

  const { count, error } = await supabase
    .from('change_requests')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId);

  if (error) {
    return { allowed: true, plan: 'free' };
  }

  const crCount = count || 0;
  if (crCount >= PLAN_CONFIG.free.maxChangeRequestsPerProject) {
    return {
      allowed: false,
      plan: 'free',
      message: `You have reached the Free plan limit of ${PLAN_CONFIG.free.maxChangeRequestsPerProject} change requests for this project. Upgrade to Pro for unlimited change requests.`,
    };
  }

  return { allowed: true, plan: 'free' };
}

// ==============================================================================
// SCOPE / FORM LIMITS
// Shared between CreateProjectModal, ReviseScopeModal, and Zod validation schemas.
// ==============================================================================

/** Maximum characters for a project name. */
export const SCOPE_MAX_NAME_CHARS = 100;

/** Maximum characters for the project description / scope overview. */
export const SCOPE_MAX_DESC_CHARS = 2_000;

/** Maximum items in a repeatable list (deliverables / included / excluded). */
export const SCOPE_MAX_ITEMS = 10;

/** Maximum characters for a single list item. */
export const SCOPE_MAX_ITEM_CHARS = 200;

/** Minimum allowed revision rounds. */
export const SCOPE_MIN_REVISION_ROUNDS = 0;

/** Maximum allowed revision rounds. */
export const SCOPE_MAX_REVISION_ROUNDS = 20;
