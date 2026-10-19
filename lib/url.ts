import { NextRequest } from 'next/server';

/**
 * Resolves the effective base URL dynamically for requests.
 * Prioritizes request headers (Host, X-Forwarded-Host, X-Forwarded-Proto)
 * so that LAN IPs (e.g. 10.246.58.199:3000), custom hostnames, and localhost all resolve correctly.
 */
export function getBaseUrlFromRequest(
  req?: NextRequest | Request | { headers: Headers | { get: (name: string) => string | null } }
): string {
  if (req) {
    if ('headers' in req && req.headers) {
      const headers = req.headers;
      const forwardedHost = headers.get('x-forwarded-host');
      const hostHeader = headers.get('host');
      const host = (forwardedHost || hostHeader || '').trim();

      if (host) {
        const forwardedProto = headers.get('x-forwarded-proto');
        const isLocalOrIp =
          host.includes('localhost') ||
          host.includes('127.0.0.1') ||
          /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(host) ||
          host.includes('.local');

        const protocol = forwardedProto || (isLocalOrIp ? 'http' : 'https');
        return `${protocol}://${host}`.replace(/\/+$/, '');
      }
    }
    if ('nextUrl' in req && req.nextUrl?.origin && req.nextUrl.origin !== 'null') {
      return req.nextUrl.origin.replace(/\/+$/, '');
    }
    if ('url' in req && typeof (req as any).url === 'string' && (req as any).url.startsWith('http')) {
      try {
        const u = new URL((req as any).url);
        if (u.origin && u.origin !== 'null') {
          return u.origin.replace(/\/+$/, '');
        }
      } catch {
        // Fall through
      }
    }
  }

  // Client-side browser context
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }

  // Fallback to environment variable if configured with a non-localhost domain
  if (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost')) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }

  return 'http://localhost:3000';
}
