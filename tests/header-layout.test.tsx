import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { Header } from '@/components/Header';
import { FreelancerHeader } from '@/components/freelancer/FreelancerHeader';

// Mock router and pathname
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
}));

// Mock CurrencyContext / ToastContext / Supabase
vi.mock('@/components/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signOut: vi.fn().mockResolvedValue({}),
    },
  }),
}));

vi.mock('@/components/CurrencySelector', () => ({
  CurrencySelector: () => <div data-testid="currency-selector">USD</div>,
}));

describe('3-Zone Header Layout Alignment', () => {
  it('1. Public / Logged-out Header renders distinct Left, Center, and Right zones', () => {
    const html = renderToString(<Header user={null} />);

    // Container exists
    expect(html).toContain('ds-header-container');

    // Left Zone has Verqio logo
    expect(html).toContain('ds-header-left');
    expect(html).toContain('Verqio');

    // Center Zone has How it works, Features, Pricing, Support (No Currency/Dashboard)
    expect(html).toContain('ds-header-center');
    expect(html).toContain('How it works');
    expect(html).toContain('Features');
    expect(html).toContain('Pricing');
    expect(html).toContain('Support');
    expect(html).not.toContain('data-testid="currency-selector"');
    expect(html).not.toContain('Dashboard');

    // Right Zone has Sign in and Get started
    expect(html).toContain('ds-header-right');
    expect(html).toContain('Sign in');
    expect(html).toContain('Get started');
  });

  it('2. Logged-in Public Header renders Marketing navigation with Account profile dropdown', () => {
    const mockUser = {
      id: 'usr_123',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      plan: 'pro' as const,
    };

    const html = renderToString(<Header user={mockUser} />);

    // Left Zone has Verqio logo
    expect(html).toContain('ds-header-left');
    expect(html).toContain('Verqio');

    // Center Zone retains Public Marketing Navigation (How it works, Features, Pricing, Support)
    expect(html).toContain('ds-header-center');
    expect(html).toContain('How it works');
    expect(html).toContain('Features');
    expect(html).toContain('Pricing');
    expect(html).toContain('Support');

    // Right Zone replaces Sign in / Get started with user account dropdown
    expect(html).toContain('ds-header-right');
    expect(html).not.toContain('Sign in');
    expect(html).not.toContain('Get started');
    expect(html).toContain('Alex Rivera');
    expect(html).toContain('PRO PLAN');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Settings');
    expect(html).toContain('Sign out');

    // Does NOT render Currency Selector or Notifications in public header bar
    expect(html).not.toContain('data-testid="currency-selector"');
  });

  it('2b. Logged-in Free Plan User renders FREE PLAN badge in dropdown', () => {
    const freeUser = {
      id: 'usr_456',
      name: 'Sam Taylor',
      email: 'sam@example.com',
      plan: 'free' as const,
    };

    const html = renderToString(<Header user={freeUser} />);

    expect(html).toContain('Sam Taylor');
    expect(html).toContain('FREE PLAN');
    expect(html).not.toContain('PRO PLAN');
  });

  it('3. Standalone Authenticated Header renders Dashboard controls when mode="authenticated"', () => {
    const mockUser = {
      id: 'usr_123',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      plan: 'pro' as const,
    };

    const html = renderToString(<Header user={mockUser} mode="authenticated" />);

    // Left Zone has Verqio logo
    expect(html).toContain('ds-header-left');
    expect(html).toContain('Verqio');

    // Center Zone has Dashboard, Settings
    expect(html).toContain('ds-header-center');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Settings');

    // Right Zone has Currency Selector, user name, and profile dropdown with Sign out
    expect(html).toContain('ds-header-right');
    expect(html).toContain('data-testid="currency-selector"');
    expect(html).toContain('Alex Rivera');
    expect(html).toContain('PRO PLAN');
    expect(html).toContain('Sign out');
  });

  it('3. FreelancerHeader renders 3-zone layout with logo left, navigation center, actions right', () => {
    const html = renderToString(
      <FreelancerHeader
        userEmail="alex@verqio.com"
        isPro={true}
        activePath="/dashboard"
      />
    );

    expect(html).toContain('fl-header-container');
    expect(html).toContain('fl-header-left');
    expect(html).toContain('fl-header-center');
    expect(html).toContain('fl-header-right');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Settings');
    expect(html).toContain('data-testid="currency-selector"');
    expect(html).toContain('Sign out');
  });

  it('4. Header suppresses public/root header on authenticated dashboard routes including /files', async () => {
    const nextNav = await import('next/navigation');
    const mockUser = {
      id: 'usr_123',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      plan: 'pro' as const,
    };

    const dashboardRoutes = [
      '/dashboard',
      '/projects',
      '/projects/prj_123',
      '/files',
      '/finance',
      '/project-requests',
      '/start-project',
      '/activity',
      '/notifications',
      '/settings',
      '/account',
      '/billing',
      '/scope/token_123',
      '/change-request/cr_123',
    ];

    for (const route of dashboardRoutes) {
      vi.spyOn(nextNav, 'usePathname').mockReturnValue(route);
      const htmlLoggedOut = renderToString(<Header user={null} />);
      expect(htmlLoggedOut).toBe('');

      const htmlLoggedIn = renderToString(<Header user={mockUser} />);
      expect(htmlLoggedIn).toBe('');
    }
  });

  it('5. Header renders on public /support for guests and suppresses on /support for authenticated users', async () => {
    const nextNav = await import('next/navigation');
    const mockUser = {
      id: 'usr_123',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      plan: 'pro' as const,
    };

    vi.spyOn(nextNav, 'usePathname').mockReturnValue('/support');

    // Guest on /support gets public marketing header
    const htmlGuest = renderToString(<Header user={null} />);
    expect(htmlGuest).toContain('ds-header-container');
    expect(htmlGuest).toContain('Support');

    // Authenticated user on /support suppresses header because AppShell handles navigation
    const htmlAuth = renderToString(<Header user={mockUser} />);
    expect(htmlAuth).toBe('');
  });
});

