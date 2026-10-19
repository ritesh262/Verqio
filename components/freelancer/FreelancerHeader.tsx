'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CurrencySelector } from '@/components/CurrencySelector';
import { Button } from '@/components/ui/Button';
import { VerqioWordmark } from '@/components/Logo';

interface FreelancerHeaderProps {
  userEmail?: string;
  isPro?: boolean;
  onSignOut?: () => void;
  onUpgrade?: () => void;
  activePath?: string;
}

export function FreelancerHeader({
  userEmail = 'user@example.com',
  isPro = false,
  onSignOut,
  onUpgrade,
  activePath = '/dashboard',
}: FreelancerHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    if (onSignOut) {
      onSignOut();
      return;
    }
    try {
      await fetch('/api/auth/signout', { method: 'POST' });
      window.location.href = '/login';
    } catch {
      window.location.href = '/login';
    }
  };

  return (
    <header className="fl-header">
      <div className="fl-header-container">
        {/* LEFT ZONE: BRAND LOGO */}
        <div className="fl-header-zone fl-header-left">
          <Link href="/dashboard" className="fl-brand-logo" aria-label="Verqio Home">
            <VerqioWordmark className="fl-brand-text" height={24} />
          </Link>
        </div>

        {/* CENTER ZONE: DESKTOP NAVIGATION */}
        <nav className="fl-header-zone fl-header-center fl-desktop-nav" aria-label="Main Navigation">
          <Link
            href="/dashboard"
            className={`fl-nav-link ${activePath === '/dashboard' || activePath === '/projects' ? 'fl-nav-active' : ''}`}
          >
            Dashboard
          </Link>
          <Link
            href="/settings"
            className={`fl-nav-link ${activePath === '/settings' ? 'fl-nav-active' : ''}`}
          >
            Settings
          </Link>
          <CurrencySelector />
        </nav>

        {/* RIGHT ZONE: DESKTOP UTILITY CONTROLS */}
        <div className="fl-header-zone fl-header-right fl-desktop-actions">
          <div className="fl-user-pill" title={userEmail}>
            <span className="fl-user-avatar">{userEmail.charAt(0).toUpperCase()}</span>
            <span className="fl-user-name">{userEmail.split('@')[0]}</span>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="fl-btn-signout"
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>

        {/* MOBILE MENU TOGGLE BUTTON (MIN 44PX TOUCH) */}
        <button
          type="button"
          className="fl-mobile-menu-btn"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
        >
          <span className="fl-menu-bar"></span>
          <span className="fl-menu-bar"></span>
          <span className="fl-menu-bar"></span>
        </button>
      </div>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fl-mobile-drawer" role="dialog" aria-modal="true">
          <nav className="fl-mobile-nav">
            <Link
              href="/dashboard"
              className={`fl-mobile-nav-link ${activePath === '/dashboard' ? 'fl-nav-active' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Dashboard
            </Link>
            <Link
              href="/settings"
              className={`fl-mobile-nav-link ${activePath === '/settings' ? 'fl-nav-active' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Settings
            </Link>
          </nav>

          <div className="fl-mobile-drawer-footer">
            <div className="fl-mobile-currency-row">
              <span className="fl-mobile-label">Currency</span>
              <CurrencySelector />
            </div>

            {!isPro && (
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (onUpgrade) onUpgrade();
                }}
              >
                ⚡ Upgrade to Pro
              </Button>
            )}

            <div className="fl-mobile-user-row">
              <span className="fl-user-pill">{userEmail}</span>
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
