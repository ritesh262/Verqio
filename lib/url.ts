import { NextRequest } from 'next/server';

export const CANONICAL_PRODUCTION_ORIGIN = 'https://verqio1.vercel.app';

/**
 * Resolves the effective base URL dynamically for requests, server components, and notifications.
 *
 * Priority order:
 * 1. Request headers (Host, X-Forwarded-Host, X-Forwarded-Proto) when `req` is supplied.
 * 2. Client-side browser context (`window.location.origin`).
 * 3. Explicitly configured NEXT_PUBLIC_APP_URL / APP_URL (ignoring localhost when in production).
 * 4. Vercel System Environment Variables (VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL).
 * 5. Canonical production origin fallback (https://verqio1.vercel.app) when running in production or on Vercel.
 * 6. Local development default (http://localhost:3000) when running locally.
 */
export function getBaseUrlFromRequest(
  req?: NextRequest | Request | { headers: Headers | { get: (name: string) => string | null } }
): string {
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    process.env.VERCEL_ENV === 'production';

  // 1. Resolve from incoming request headers
  if (req) {
    if ('headers' in req && req.headers) {
      const headers = req.headers;
      const forwardedHost = headers.get('x-forwarded-host');
      const hostHeader = headers.get('host');
      const host = (forwardedHost || hostHeader || '').trim();

      if (host) {
        const isLocalOrIp =
          host.includes('localhost') ||
          host.includes('127.0.0.1') ||
          /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(host) ||
          host.includes('.local');

        if (!isProduction || !isLocalOrIp) {
          const forwardedProto = headers.get('x-forwarded-proto');
          const protocol = forwardedProto || (isLocalOrIp ? 'http' : 'https');
          return `${protocol}://${host}`.replace(/\/+$/, '');
        }
      }
    }
    if ('nextUrl' in req && req.nextUrl?.origin && req.nextUrl.origin !== 'null') {
      const origin = req.nextUrl.origin.replace(/\/+$/, '');
      if (!isProduction || (!origin.includes('localhost') && !origin.includes('127.0.0.1'))) {
        return origin;
      }
    }
    if ('url' in req && typeof (req as any).url === 'string' && (req as any).url.startsWith('http')) {
      try {
        const u = new URL((req as any).url);
        if (u.origin && u.origin !== 'null') {
          const origin = u.origin.replace(/\/+$/, '');
          if (!isProduction || (!origin.includes('localhost') && !origin.includes('127.0.0.1'))) {
            return origin;
          }
        }
      } catch {
        // Fall through
      }
    }
  }

  // 2. Client-side browser context
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (origin && origin !== 'null') {
      return origin;
    }
  }

  // 3. Explicitly configured application URL
  const rawAppUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
  if (rawAppUrl) {
    const isLocalConfig = rawAppUrl.includes('localhost') || rawAppUrl.includes('127.0.0.1');
    // If running in production/Vercel, do NOT accept a misconfigured localhost URL
    if (!isProduction || !isLocalConfig) {
      const formatted = rawAppUrl.startsWith('http') ? rawAppUrl : `https://${rawAppUrl}`;
      return formatted.replace(/\/+$/, '');
    }
  }

  // 4. Vercel System Environment Variables (Production & Preview deployments)
  const vercelProjectProdUrl =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProjectProdUrl) {
    const cleaned = vercelProjectProdUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${cleaned}`;
  }

  const vercelDeploymentUrl =
    process.env.VERCEL_URL ||
    process.env.NEXT_PUBLIC_VERCEL_URL;
  if (vercelDeploymentUrl) {
    const cleaned = vercelDeploymentUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${cleaned}`;
  }

  // 5. Canonical production fallback
  if (isProduction) {
    return CANONICAL_PRODUCTION_ORIGIN;
  }

  // 6. Local development default
  return rawAppUrl || 'http://localhost:3000';
}
