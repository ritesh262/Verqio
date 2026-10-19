'use client';

import React, { useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FolderKanban,
  Inbox,
  DollarSign,
  Paperclip,
  Activity,
  Bell,
  Settings,
  Crown,
  LogOut,
  X,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useNotifications } from '@/components/NotificationContext';
import { VerqioWordmark } from '@/components/Logo';
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage';
import type { ShellUser } from './Sidebar';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user?: ShellUser | null;
  pendingCRCount?: number;
  pendingRequestCount?: number;
  onSignOut?: () => void;
  onUpgrade?: () => void;
}

export function MobileDrawer({
  isOpen,
  onClose,
  user,
  pendingCRCount = 0,
  pendingRequestCount = 0,
  onSignOut,
  onUpgrade,
}: MobileDrawerProps) {
  const pathname = usePathname() || '';
  const { unreadCount } = useNotifications();

  // Close drawer on ESC key
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    },
    [isOpen, onClose]
  );

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  const isDashboardActive = pathname === '/dashboard';
  const isProjectsActive = pathname.startsWith('/projects');
  const isRequestsActive = pathname.startsWith('/project-requests');
  const isFinanceActive = pathname.startsWith('/finance');
  const isFilesActive = pathname.startsWith('/files');
  const isActivityActive = pathname.startsWith('/activity');
  const isSettingsActive =
    pathname.startsWith('/settings') ||
    pathname.startsWith('/billing') ||
    pathname.startsWith('/account');

  const displayName = user?.name || user?.email?.split('@')[0] || 'Freelancer';
  const initials =
    displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase() || 'FL';

  return (
    <>
      {/* BACKDROP OVERLAY */}
      <div
        className={`app-mobile-backdrop ${isOpen ? 'is-open' : ''}`}
        onClick={isOpen ? onClose : undefined}
        aria-hidden={!isOpen}
        style={{ pointerEvents: isOpen ? 'auto' : 'none' }}
      />

      {/* DRAWER CONTAINER */}
      <nav
        className={`app-mobile-drawer ${isOpen ? 'is-open' : ''}`}
        aria-label="Mobile navigation drawer"
        aria-modal={isOpen}
        aria-hidden={!isOpen}
        role="dialog"
        style={{ pointerEvents: isOpen ? 'auto' : 'none' }}
      >
        <div className="app-mobile-drawer-header">
          <Link href="/dashboard" className="app-sidebar-brand" onClick={onClose} aria-label="Verqio Dashboard">
            <VerqioWordmark className="app-sidebar-brand-text" height={22} />
          </Link>

          <button
            type="button"
            className="app-mobile-drawer-close-btn"
            onClick={onClose}
            aria-label="Close navigation drawer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="app-mobile-drawer-content">
          {/* NAVIGATION LIST */}
          <ul className="app-sidebar-nav">
            <li>
              <Link
                href="/dashboard"
                className={`app-sidebar-item ${isDashboardActive && !isProjectsActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <LayoutDashboard size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Dashboard</span>
                </div>
              </Link>
            </li>
            <li>
              <Link
                href="/projects"
                className={`app-sidebar-item ${isProjectsActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <FolderKanban size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Projects</span>
                </div>
                {pendingCRCount > 0 && (
                  <span className="app-sidebar-badge badge-warning">
                    {pendingCRCount}
                  </span>
                )}
              </Link>
            </li>
            <li>
              <Link
                href="/project-requests"
                className={`app-sidebar-item ${isRequestsActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <Inbox size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Requests</span>
                </div>
                {pendingRequestCount > 0 && (
                  <span
                    className="app-sidebar-badge"
                    style={{
                      backgroundColor: 'var(--ds-emerald-subtle)',
                      color: 'var(--ds-emerald-light)',
                      borderColor: 'var(--ds-emerald-border)',
                    }}
                  >
                    {pendingRequestCount}
                  </span>
                )}
              </Link>
            </li>
            <li>
              <Link
                href="/finance"
                className={`app-sidebar-item ${isFinanceActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <DollarSign size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Finance</span>
                </div>
              </Link>
            </li>
            <li>
              <Link
                href="/files"
                className={`app-sidebar-item ${isFilesActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <Paperclip size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Files</span>
                </div>
                {!FILES_FEATURE_AVAILABLE ? (
                  <span
                    style={{
                      fontSize: '0.625rem',
                      fontWeight: 600,
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      color: 'var(--ds-text-muted)',
                      padding: '0.1rem 0.4rem',
                      borderRadius: 'var(--ds-radius-pill)',
                      lineHeight: 1.2,
                    }}
                  >
                    Coming soon
                  </span>
                ) : (
                  user?.hasFilesAddon === false && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', opacity: 0.7, color: 'var(--ds-text-muted)' }}>
                      <Lock size={14} />
                    </span>
                  )
                )}
              </Link>
            </li>
            <li>
              <Link
                href="/activity"
                className={`app-sidebar-item ${isActivityActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <Activity size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Activity</span>
                </div>
              </Link>
            </li>
            <li>
              <Link
                href="/notifications"
                className={`app-sidebar-item ${pathname.startsWith('/notifications') ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <Bell size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Notifications</span>
                </div>
                {unreadCount > 0 && (
                  <span
                    className="app-sidebar-badge"
                    style={{
                      backgroundColor: 'var(--ds-emerald-subtle)',
                      color: 'var(--ds-emerald-light)',
                      borderColor: 'var(--ds-emerald-border)',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </Link>
            </li>

            <li className="app-sidebar-divider" role="separator" />

            <li>
              <Link
                href="/settings"
                className={`app-sidebar-item ${isSettingsActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <div className="app-sidebar-item-left">
                  <span className="app-sidebar-item-icon">
                    <Settings size={20} />
                  </span>
                  <span className="app-sidebar-item-label">Settings</span>
                </div>
              </Link>
            </li>
          </ul>

          {/* UPGRADE TO PRO / PRO STATUS CARD */}
          {user?.plan === 'pro' ? (
            <div className="app-sidebar-pro-card pro-active">
              <div className="app-sidebar-pro-card-header">
                <span className="app-sidebar-pro-badge-pill">PRO PLAN</span>
              </div>
              <p className="app-sidebar-pro-desc">
                Unlimited active projects and change requests unlocked.
              </p>
            </div>
          ) : user?.plan === 'free' ? (
            <div className="app-sidebar-pro-card">
              <div className="app-sidebar-pro-card-header">
                <span className="app-sidebar-pro-icon">
                  <Crown size={16} />
                </span>
                <span className="app-sidebar-pro-title">Verqio Pro</span>
              </div>
              <p className="app-sidebar-pro-desc">
                Unlock unlimited projects, change requests, and priority features.
              </p>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm ds-btn-block"
                onClick={() => {
                  onClose();
                  onUpgrade?.();
                }}
              >
                ⚡ Upgrade to Pro
              </button>
            </div>
          ) : (
            <div className="app-sidebar-pro-card app-sidebar-pro-card-skeleton" aria-hidden="true" style={{ opacity: 0.35, pointerEvents: 'none' }}>
              <div className="app-sidebar-pro-card-header">
                <span className="app-sidebar-pro-title">Verqio</span>
              </div>
            </div>
          )}

          {/* USER PROFILE FOOTER */}
          <div className="app-sidebar-user">
            <div className="app-sidebar-user-left">
              <div className="app-sidebar-avatar-wrapper">
                <div className="app-sidebar-avatar">{initials}</div>
                <div className="app-sidebar-online-dot" />
              </div>
              <div className="app-sidebar-user-info">
                <span className="app-sidebar-user-name" title={displayName}>
                  {displayName}
                </span>
                <span className="app-sidebar-user-role">
                  {user?.plan === 'pro' ? 'Pro Freelancer' : 'Freelancer'}
                </span>
              </div>
            </div>
            {onSignOut && (
              <button
                type="button"
                className="app-sidebar-signout-btn"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={18} />
              </button>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}
