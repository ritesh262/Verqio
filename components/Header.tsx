'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Settings,
  LogOut,
  LifeBuoy,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getUserPlan, normalizePlan } from '@/lib/limits';
import { useToast } from './ToastContext';
import { CurrencySelector } from './CurrencySelector';
import { NotificationDropdown } from './NotificationDropdown';
import { VerqioWordmark } from './Logo';

export { normalizePlan };

interface HeaderProps {
  user?: {
    id: string;
    email?: string;
    name?: string;
    plan?: 'free' | 'pro';
  } | null;
  mode?: 'public' | 'authenticated';
}

export function Header({ user, mode }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { showToast } = useToast();
  const supabase = createClient();

  // Dynamic user state that updates on client auth events
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    email?: string;
    name?: string;
    plan?: 'free' | 'pro';
  } | null>(() => {
    if (!user) return null;
    return {
      ...user,
      plan: normalizePlan(user.plan),
    };
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  // Sync with prop updates
  useEffect(() => {
    if (user !== undefined) {
      setCurrentUser(
        user ? { ...user, plan: normalizePlan(user.plan) } : null
      );
    }
  }, [user]);

  // Listen to Supabase client-side authentication changes
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        const authUser = session.user;
        let authoritativePlan: 'free' | 'pro' = 'free';
        try {
          authoritativePlan = normalizePlan(
            await getUserPlan(supabase, authUser.id)
          );
        } catch {
          authoritativePlan = normalizePlan(user?.plan);
        }

        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, currency')
            .eq('id', authUser.id)
            .single();
          setCurrentUser({
            id: authUser.id,
            email: authUser.email,
            name:
              profile?.full_name ||
              authUser.user_metadata?.full_name ||
              authUser.user_metadata?.name,
            plan: authoritativePlan,
          });
        } catch {
          setCurrentUser({
            id: authUser.id,
            email: authUser.email,
            name:
              authUser.user_metadata?.full_name ||
              authUser.user_metadata?.name,
            plan: authoritativePlan,
          });
        }
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, user?.plan]);

  // Close menus automatically on navigation
  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  // Click outside & Escape handler for profile dropdown and mobile menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        profileDropdownRef.current &&
        !profileDropdownRef.current.contains(target)
      ) {
        setProfileMenuOpen(false);
      }
      if (
        mobileDrawerRef.current &&
        !mobileDrawerRef.current.contains(target) &&
        !(event.target as HTMLElement).closest('.ds-mobile-menu-btn')
      ) {
        setMobileMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    }

    if (profileMenuOpen || mobileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen, mobileMenuOpen]);

  const isPublicClientPage =
    pathname.startsWith('/scope/') ||
    pathname.startsWith('/change-request/') ||
    pathname.startsWith('/request/');
  const isUserAuthenticated = Boolean(currentUser || user);
  const isDashboardRoute =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/projects') ||
    pathname.startsWith('/files') ||
    pathname.startsWith('/finance') ||
    pathname.startsWith('/project-requests') ||
    pathname.startsWith('/start-project') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/account') ||
    pathname.startsWith('/billing') ||
    (pathname.startsWith('/support') && (isUserAuthenticated || mode === 'authenticated'));

  if (isPublicClientPage || isDashboardRoute) {
    return null; // Clean presentation handled by AppShell or public workspace
  }

  // Determine whether to display the public website marketing navigation
  // or the standalone authenticated app navigation
  const isPublicMode = mode !== 'authenticated';

  const handleSignOut = async () => {
    try {
      try {
        await supabase.auth.signOut();
      } catch {
        // Continue to server cookie clear
      }
      await fetch('/api/auth/signout', { method: 'POST' });
      setCurrentUser(null);
      showToast('Signed out successfully', 'info');
      router.push('/');
      router.refresh();
    } catch (err: any) {
      showToast('Failed to sign out', 'error');
    }
  };

  const isDashboardActive =
    pathname.startsWith('/dashboard') || pathname.startsWith('/projects');
  const isSettingsActive =
    pathname.startsWith('/settings') ||
    pathname.startsWith('/billing') ||
    pathname.startsWith('/account');

  // Compute initials & display name
  const displayName =
    currentUser?.name || currentUser?.email?.split('@')[0] || 'Freelancer';
  const initial = displayName.charAt(0).toUpperCase() || 'F';
  const isPro = normalizePlan(currentUser?.plan) === 'pro';

  return (
    <header className="ds-site-header">
      <div className="ds-header-container">
        {/* LEFT ZONE: VERQIO LOGO */}
        <div className="ds-header-zone ds-header-left">
          <Link
            href="/"
            className="ds-brand-logo"
            aria-label="Verqio Home"
          >
            <VerqioWordmark height={24} />
          </Link>
          {!isPublicMode && currentUser && (
            <div className="ds-header-divider" aria-hidden="true" />
          )}
        </div>

        {/* CENTER ZONE: DESKTOP NAVIGATION */}
        {isPublicMode ? (
          <nav
            className="ds-header-zone ds-header-center ds-nav-links-desktop"
            aria-label="Public Navigation"
          >
            <Link href="/#how-it-works" className="ds-nav-item">
              How it works
            </Link>
            <Link href="/#features" className="ds-nav-item">
              Features
            </Link>
            <Link href="/#pricing" className="ds-nav-item">
              Pricing
            </Link>
            <Link
              href="/support"
              className={`ds-nav-item ${pathname === '/support' ? 'active' : ''}`}
            >
              Support
            </Link>
          </nav>
        ) : (
          <nav
            className="ds-header-zone ds-header-center ds-nav-links-desktop"
            aria-label="Dashboard Navigation"
          >
            <Link
              href="/dashboard"
              className={`ds-header-nav-item ${isDashboardActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={15} />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/settings"
              className={`ds-header-nav-item ${isSettingsActive ? 'active' : ''}`}
            >
              <Settings size={15} />
              <span>Settings</span>
            </Link>
          </nav>
        )}

        {/* RIGHT ZONE: DESKTOP CONTROLS & ACTIONS */}
        {isPublicMode ? (
          <div className="ds-header-zone ds-header-right ds-nav-links-desktop">
            {!currentUser ? (
              <>
                <Link href="/login" className="ds-nav-item">
                  Sign in
                </Link>
                <Link href="/signup" className="ds-btn ds-btn-primary ds-btn-sm">
                  <span>Get started</span>
                  <ArrowRight size={14} />
                </Link>
              </>
            ) : (
              /* LOGGED-IN PUBLIC HEADER ACCOUNT TRIGGER & DROPDOWN */
              <div className="ds-profile-wrapper" ref={profileDropdownRef}>
                <button
                  type="button"
                  className={`ds-profile-trigger ${profileMenuOpen ? 'is-open' : ''}`}
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  aria-label="User account menu"
                  id="header-public-account-trigger"
                >
                  <span className="ds-profile-avatar">{initial}</span>
                  <span className="ds-profile-name">{displayName}</span>
                  <ChevronDown
                    size={13}
                    className={`ds-profile-chevron ${profileMenuOpen ? 'open' : ''}`}
                  />
                </button>

                {/* ACCOUNT DROPDOWN MENU */}
                <div
                  className="ds-profile-dropdown"
                  role="menu"
                  aria-labelledby="header-public-account-trigger"
                  style={{
                    display: profileMenuOpen ? 'flex' : 'none',
                  }}
                >
                  <div className="ds-profile-dropdown-header">
                    <div className="ds-profile-dropdown-name">{displayName}</div>
                    {currentUser.email && (
                      <div className="ds-profile-dropdown-email">
                        {currentUser.email}
                      </div>
                    )}
                    <div className="ds-profile-dropdown-plan">
                      {isPro ? (
                        <span className="ds-badge-pro-pill">PRO PLAN</span>
                      ) : (
                        <span className="ds-badge-free-pill">FREE PLAN</span>
                      )}
                    </div>
                  </div>

                  <Link
                    href="/dashboard"
                    className="ds-profile-dropdown-item"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <LayoutDashboard size={14} />
                    <span>Dashboard</span>
                  </Link>

                  <Link
                    href="/settings"
                    className="ds-profile-dropdown-item"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <Settings size={14} />
                    <span>Settings</span>
                  </Link>

                  <Link
                    href="/support"
                    className="ds-profile-dropdown-item"
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <LifeBuoy size={14} />
                    <span>Support</span>
                  </Link>

                  <div className="ds-profile-dropdown-divider" />

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="ds-profile-dropdown-item danger"
                    role="menuitem"
                  >
                    <LogOut size={14} />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="ds-header-zone ds-header-right ds-nav-links-desktop">
            <CurrencySelector />
            <NotificationDropdown />

            {/* AUTHENTICATED APP PROFILE DROPDOWN */}
            <div className="ds-profile-wrapper" ref={profileDropdownRef}>
              <button
                type="button"
                className={`ds-profile-trigger ${profileMenuOpen ? 'is-open' : ''}`}
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="User profile menu"
                id="header-auth-profile-trigger"
              >
                <span className="ds-profile-avatar">{initial}</span>
                <span className="ds-profile-name">{displayName}</span>
                <ChevronDown
                  size={13}
                  className={`ds-profile-chevron ${profileMenuOpen ? 'open' : ''}`}
                />
              </button>

              {/* DROPDOWN MENU */}
              <div
                className="ds-profile-dropdown"
                role="menu"
                aria-labelledby="header-auth-profile-trigger"
                style={{
                  display: profileMenuOpen ? 'flex' : 'none',
                }}
              >
                <div className="ds-profile-dropdown-header">
                  <div className="ds-profile-dropdown-name">{displayName}</div>
                  {currentUser?.email && (
                    <div className="ds-profile-dropdown-email">
                      {currentUser.email}
                    </div>
                  )}
                  <div className="ds-profile-dropdown-plan">
                    {isPro ? (
                      <span className="ds-badge-pro-pill">PRO PLAN</span>
                    ) : (
                      <span className="ds-badge-free-pill">FREE PLAN</span>
                    )}
                  </div>
                </div>

                <Link
                  href="/dashboard"
                  className="ds-profile-dropdown-item"
                  onClick={() => setProfileMenuOpen(false)}
                  role="menuitem"
                >
                  <LayoutDashboard size={14} />
                  <span>Dashboard</span>
                </Link>

                <Link
                  href="/settings"
                  className="ds-profile-dropdown-item"
                  onClick={() => setProfileMenuOpen(false)}
                  role="menuitem"
                >
                  <Settings size={14} />
                  <span>Settings</span>
                </Link>

                <Link
                  href="/support"
                  className="ds-profile-dropdown-item"
                  onClick={() => setProfileMenuOpen(false)}
                  role="menuitem"
                >
                  <LifeBuoy size={14} />
                  <span>Support</span>
                </Link>

                <div className="ds-profile-dropdown-divider" />

                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="ds-profile-dropdown-item danger"
                  role="menuitem"
                >
                  <LogOut size={14} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MOBILE MENU TOGGLE BUTTON */}
        <button
          type="button"
          className="ds-mobile-menu-btn"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          )}
        </button>
      </div>

      {/* MOBILE DRAWER / DROPDOWN */}
      {mobileMenuOpen && (
        <div className="ds-mobile-drawer" ref={mobileDrawerRef}>
          {isPublicMode ? (
            <div className="ds-mobile-nav-items">
              <Link
                href="/#how-it-works"
                className="ds-mobile-nav-item"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>How it works</span>
              </Link>
              <Link
                href="/#features"
                className="ds-mobile-nav-item"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>Features</span>
              </Link>
              <Link
                href="/#pricing"
                className="ds-mobile-nav-item"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>Pricing</span>
              </Link>
              <Link
                href="/support"
                className={`ds-mobile-nav-item ${pathname === '/support' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>Support</span>
              </Link>

              <div
                className="ds-profile-dropdown-divider"
                style={{ margin: '0.75rem 0' }}
              />

              {!currentUser ? (
                <div className="ds-mobile-nav-actions">
                  <Link
                    href="/login"
                    className="ds-btn ds-btn-secondary ds-btn-block ds-btn-md"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    className="ds-btn ds-btn-primary ds-btn-block ds-btn-md"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <span>Get started</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>
              ) : (
                <>
                  <Link
                    href="/dashboard"
                    className={`ds-mobile-nav-item ${isDashboardActive ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <LayoutDashboard size={16} />
                    <span>Dashboard</span>
                  </Link>
                  <Link
                    href="/settings"
                    className={`ds-mobile-nav-item ${isSettingsActive ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Settings size={16} />
                    <span>Settings</span>
                  </Link>
                  <div className="ds-mobile-user-status">
                    <span
                      className="text-xs"
                      style={{ color: 'var(--ds-text-muted)' }}
                    >
                      Signed in as:
                    </span>
                    <span
                      className="font-semibold text-sm"
                      style={{ color: 'var(--ds-text-primary)' }}
                    >
                      {displayName}
                    </span>
                    <div style={{ marginTop: '0.35rem' }}>
                      {isPro ? (
                        <span className="ds-badge-pro-pill">PRO PLAN</span>
                      ) : (
                        <span className="ds-badge-free-pill">FREE PLAN</span>
                      )}
                    </div>
                  </div>
                  <div className="ds-mobile-nav-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleSignOut();
                      }}
                      className="ds-btn ds-btn-secondary ds-btn-block ds-btn-md"
                    >
                      <LogOut size={15} style={{ marginRight: '0.4rem' }} />
                      <span>Sign out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="ds-mobile-nav-items">
              <Link
                href="/dashboard"
                className={`ds-mobile-nav-item ${isDashboardActive ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <LayoutDashboard size={16} />
                <span>Dashboard</span>
              </Link>
              <Link
                href="/settings"
                className={`ds-mobile-nav-item ${isSettingsActive ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Settings size={16} />
                <span>Settings</span>
              </Link>
              <Link
                href="/support"
                className={`ds-mobile-nav-item ${pathname === '/support' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <LifeBuoy size={16} />
                <span>Support</span>
              </Link>
              <div className="ds-mobile-nav-row">
                <span
                  className="text-xs font-medium"
                  style={{ color: 'var(--ds-text-secondary)' }}
                >
                  Currency:
                </span>
                <CurrencySelector />
              </div>
              <div className="ds-mobile-user-status">
                <span
                  className="text-xs"
                  style={{ color: 'var(--ds-text-muted)' }}
                >
                  Signed in as:
                </span>
                <span
                  className="font-semibold text-sm"
                  style={{ color: 'var(--ds-text-primary)' }}
                >
                  {displayName}
                </span>
                <div style={{ marginTop: '0.35rem' }}>
                  {isPro ? (
                    <span className="ds-badge-pro-pill">PRO PLAN</span>
                  ) : (
                    <span className="ds-badge-free-pill">FREE PLAN</span>
                  )}
                </div>
              </div>
              <div className="ds-mobile-nav-actions">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="ds-btn ds-btn-secondary ds-btn-block ds-btn-md"
                >
                  <LogOut size={15} style={{ marginRight: '0.4rem' }} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

