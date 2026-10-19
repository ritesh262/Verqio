import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

let redis: Redis | null = null;

function getRedisInstance(): Redis | null {
  if (redis) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token && !url.includes('your-upstash-redis')) {
    redis = new Redis({ url, token });
    return redis;
  }
  return null;
}

// 1. Rate limiter for public viewing of scopes and change requests (60 per min per IP)
export const publicViewRatelimit = () => {
  const r = getRedisInstance();
  if (!r) return null;
  return new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(60, '1 m'),
    analytics: true,
    prefix: 'inscope:ratelimit:view',
  });
};

// 2. Rate limiter for client approvals and change request responses (10 per 10 min per IP)
export const publicApprovalRatelimit = () => {
  const r = getRedisInstance();
  if (!r) return null;
  return new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(10, '10 m'),
    analytics: true,
    prefix: 'inscope:ratelimit:approve',
  });
};

// 3. Rate limiter for project and change request creation (20 per min per user)
export const projectCreationRatelimit = () => {
  const r = getRedisInstance();
  if (!r) return null;
  return new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(20, '1 m'),
    analytics: true,
    prefix: 'inscope:ratelimit:project_create',
  });
};

// 4. Rate limiter for authentication actions (10 per min per IP)
export const authRatelimit = () => {
  const r = getRedisInstance();
  if (!r) return null;
  return new Ratelimit({
    redis: r,
    limiter: Ratelimit.slidingWindow(10, '1 m'),
    analytics: true,
    prefix: 'inscope:ratelimit:auth',
  });
};

export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string
): Promise<{ success: boolean; limit?: number; remaining?: number; reset?: number }> {
  if (!limiter) {
    // If Redis is not configured or in local development without Upstash, permit request
    return { success: true };
  }

  try {
    const result = await limiter.limit(identifier);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch (err) {
    console.error('Rate limiting error, failing open for reliability:', err);
    return { success: true };
  }
}
