import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getBaseUrlFromRequest, CANONICAL_PRODUCTION_ORIGIN } from '@/lib/url';
import { sendActivityEmailNotification } from '@/lib/notifications/email';

// Mock Resend client & Supabase admin for email test
let mockResendSend: ReturnType<typeof vi.fn>;

vi.mock('@/lib/resend/client', () => ({
  getResendClient: () => ({
    emails: {
      send: mockResendSend,
    },
  }),
  getFromEmail: () => 'Verqio <notifications@verqio.com>',
  FROM_EMAIL: 'Verqio <notifications@verqio.com>',
}));

describe('VERQIO — Production URL & Environment Fallback Resolution', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    delete process.env.NEXT_PUBLIC_VERCEL_URL;
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL;
    mockResendSend = vi.fn().mockResolvedValue({ data: { id: 'msg_test_123' }, error: null });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('1. Resolves canonical production origin (https://verqio1.vercel.app) in production when no env vars are set', () => {
    (process.env as any).NODE_ENV = 'production';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(baseUrl).toBe('https://verqio1.vercel.app');
  });

  it('2. Resolves canonical production origin on Vercel deployment flag (VERCEL=1)', () => {
    (process.env as any).NODE_ENV = 'test';
    process.env.VERCEL = '1';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe('https://verqio1.vercel.app');
  });

  it('3. Prioritizes VERCEL_PROJECT_PRODUCTION_URL when populated by Vercel system', () => {
    (process.env as any).NODE_ENV = 'production';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'verqio1.vercel.app';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe('https://verqio1.vercel.app');
  });

  it('4. Correctly formats preview deployment URLs from VERCEL_URL', () => {
    (process.env as any).NODE_ENV = 'production';
    process.env.VERCEL_URL = 'verqio-preview-branch.vercel.app';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe('https://verqio-preview-branch.vercel.app');
  });

  it('5. Rejects misconfigured localhost NEXT_PUBLIC_APP_URL when running in production', () => {
    (process.env as any).NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    const baseUrl = getBaseUrlFromRequest();
    // Must NOT return localhost in production!
    expect(baseUrl).toBe('https://verqio1.vercel.app');
    expect(baseUrl).not.toContain('localhost');
  });

  it('6. Respects custom production domain in NEXT_PUBLIC_APP_URL', () => {
    (process.env as any).NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_APP_URL = 'https://verqio.com';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe('https://verqio.com');
  });

  it('7. Preserves localhost:3000 during local development (NODE_ENV !== production)', () => {
    (process.env as any).NODE_ENV = 'development';
    const baseUrl = getBaseUrlFromRequest();
    expect(baseUrl).toBe('http://localhost:3000');
  });

  it('8. Always respects incoming request headers even in production', () => {
    (process.env as any).NODE_ENV = 'production';
    const req = new NextRequest('http://dummy/api/projects', {
      headers: {
        'x-forwarded-host': 'verqio1.vercel.app',
        'x-forwarded-proto': 'https',
      },
    });
    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('https://verqio1.vercel.app');
  });

  it('9. Email notification engine builds production URLs without localhost in production', async () => {
    (process.env as any).NODE_ENV = 'production';

    const res = await sendActivityEmailNotification({
      eventId: 'evt_prod_scope_001',
      projectId: 'proj_prod_001',
      eventType: 'scope_sent',
      metadata: {
        client_name: 'David Miller',
        client_email: 'david@clientcorp.com',
        share_token: 'sc_prod_share_999',
        projectName: 'Enterprise Mobile App',
        price: '12,500',
        currency: 'USD',
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalled();
    const sentEmail = mockResendSend.mock.calls[0][0];

    // Must contain canonical production origin, NEVER localhost
    expect(sentEmail.html).toContain('https://verqio1.vercel.app/scope/sc_prod_share_999');
    expect(sentEmail.html).not.toContain('localhost:3000');
    expect(sentEmail.text).toContain('https://verqio1.vercel.app/scope/sc_prod_share_999');
    expect(sentEmail.text).not.toContain('localhost:3000');
  });

  it('10. Email notification engine respects explicit non-localhost projectUrl in metadata', async () => {
    (process.env as any).NODE_ENV = 'production';

    const res = await sendActivityEmailNotification({
      eventId: 'evt_prod_scope_002',
      projectId: 'proj_prod_002',
      eventType: 'scope_sent',
      metadata: {
        client_name: 'David Miller',
        client_email: 'david@clientcorp.com',
        projectUrl: 'https://verqio1.vercel.app/scope/sc_custom_token',
        scopeUrl: 'https://verqio1.vercel.app/scope/sc_custom_token',
        projectName: 'Enterprise Mobile App',
        price: '15,000',
      },
    });

    expect(res.success).toBe(true);
    const sentEmail = mockResendSend.mock.calls[0][0];
    expect(sentEmail.html).toContain('https://verqio1.vercel.app/scope/sc_custom_token');
    expect(sentEmail.html).not.toContain('localhost:3000');
  });

  it('11. Rejects localhost in request Host header when running in production', () => {
    (process.env as any).NODE_ENV = 'production';
    const req = new NextRequest('http://localhost:3000/api/projects', {
      headers: {
        host: 'localhost:3000',
      },
    });
    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(baseUrl).not.toContain('localhost');
  });

  it('12. Rejects localhost in nextUrl when running in production', () => {
    (process.env as any).NODE_ENV = 'production';
    const req = {
      nextUrl: new URL('http://localhost:3000/api/projects'),
    } as any;
    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(baseUrl).not.toContain('localhost');
  });

  it('13. Rejects null window.location.origin in production and falls back to canonical origin', () => {
    (process.env as any).NODE_ENV = 'production';
    (globalThis as any).window = { location: { origin: 'null' } };
    const baseUrl = getBaseUrlFromRequest();
    delete (globalThis as any).window;
    expect(baseUrl).toBe(CANONICAL_PRODUCTION_ORIGIN);
  });

  it('14. Resolves window.location.origin correctly in client browser context', () => {
    (process.env as any).NODE_ENV = 'production';
    (globalThis as any).window = { location: { origin: 'https://verqio1.vercel.app' } };
    const baseUrl = getBaseUrlFromRequest();
    delete (globalThis as any).window;
    expect(baseUrl).toBe('https://verqio1.vercel.app');
  });
});

