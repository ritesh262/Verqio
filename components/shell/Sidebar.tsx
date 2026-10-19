'use client';

import React from 'react';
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
  LifeBuoy,
  Settings,
  Crown,
  LogOut,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { useNotifications } from '@/components/NotificationContext';
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage';
import { VerqioWordmark, VerqioIcon } from '@/components/Logo';

export interface ShellUser {
  id: string;
  email?: string;
  name?: string;
  plan?: 'free' | 'pro';
  hasFilesAddon?: boolean;
}

interface SidebarProps {
  user?: ShellUser | null;
  pendingCRCount?: number;
  pendingRequestCount?: number;
  onSignOut?: () => void;
  onUpgrade?: () => void;
  onNavigate?: () => void;
}

export function Sidebar({
  user,
  pendingCRCount = 0,
  pendingRequestCount = 0,
  onSignOut,
  onUpgrade,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname() || '';
  const { unreadCount } = useNotifications();

  const isDashboardActive = pathname === '/dashboard';
  const isProjectsActive = pathname.startsWith('/projects');
  const isRequestsActive = pathname.startsWith('/project-requests');
  const isFinanceActive = pathname.startsWith('/finance');
  const isFilesActive = pathname.startsWith('/files');
  const isActivityActive = pathname.startsWith('/activity');
  const isNotificationsActive = pathname.startsWith('/notifications');
  const isSupportActive = pathname.startsWith('/support');
  const isSettingsActive =
    pathname.startsWith('/settings') ||
    pathname.startsWith('/billing') ||
    pathname.startsWith('/account');

  // Compute initials for avatar
  const displayName = user?.name || user?.email?.split('@')[0] || 'Freelancer';
  const initials =
    displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase() || 'FL';

  return (
    <aside className="app-sidebar" aria-label="Main sidebar navigation">
      <div className="app-sidebar-inner">
        {/* BRAND LOGO (EXACT INSCOPE LOGO) */}
        <Link href="/dashboard" className="app-sidebar-brand" onClick={onNavigate} aria-label="Verqio Dashboard">
          <div className="app-sidebar-brand-icon-wrap" aria-hidden="true">
            <VerqioIcon size={36} />
          </div>
          <div className="app-sidebar-brand-wordmark-wrap">
            <VerqioWordmark className="app-sidebar-brand-text" height={24} />
          </div>
        </Link>

        {/* PRIMARY NAVIGATION */}
        <ul className="app-sidebar-nav">
          <li>
            <Link
              href="/dashboard"
              className={`app-sidebar-item ${isDashboardActive && !isProjectsActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Dashboard"
              title="Dashboard"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <LayoutDashboard size={18} />
                </span>
                <span className="app-sidebar-item-label">Dashboard</span>
              </div>
            </Link>
          </li>
          <li>
            <Link
              href="/projects"
              className={`app-sidebar-item ${isProjectsActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Projects"
              title="Projects"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <FolderKanban size={18} />
                  {pendingCRCount > 0 && (
                    <span className="app-sidebar-mini-badge badge-warning" aria-hidden="true">
                      {pendingCRCount > 9 ? '9+' : pendingCRCount}
                    </span>
                  )}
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
              onClick={onNavigate}
              data-tooltip="Requests"
              title="Requests"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <Inbox size={18} />
                  {pendingRequestCount > 0 && (
                    <span
                      className="app-sidebar-mini-badge"
                      style={{
                        backgroundColor: 'var(--ds-emerald, #10B981)',
                        color: '#080B12',
                      }}
                      aria-hidden="true"
                    >
                      {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                    </span>
                  )}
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
              onClick={onNavigate}
              data-tooltip="Finance"
              title="Finance"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <DollarSign size={18} />
                </span>
                <span className="app-sidebar-item-label">Finance</span>
              </div>
            </Link>
          </li>
          <li>
            <Link
              href="/files"
              className={`app-sidebar-item ${isFilesActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Files"
              title="Files"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <Paperclip size={18} />
                </span>
                <span className="app-sidebar-item-label">Files</span>
              </div>
              {!FILES_FEATURE_AVAILABLE ? (
                <span
                  className="app-sidebar-badge-wrap"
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
                  <span className="app-sidebar-badge-wrap" style={{ display: 'inline-flex', alignItems: 'center', opacity: 0.7, color: 'var(--ds-text-muted)' }}>
                    <Lock size={12} />
                  </span>
                )
              )}
            </Link>
          </li>
          <li>
            <Link
              href="/activity"
              className={`app-sidebar-item ${isActivityActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Activity"
              title="Activity"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <Activity size={18} />
                </span>
                <span className="app-sidebar-item-label">Activity</span>
              </div>
            </Link>
          </li>
          <li>
            <Link
              href="/notifications"
              className={`app-sidebar-item ${isNotificationsActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Notifications"
              title="Notifications"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <span
                      className="app-sidebar-mini-badge"
                      style={{
                        backgroundColor: 'var(--ds-emerald, #10B981)',
                        color: '#080B12',
                      }}
                      aria-hidden="true"
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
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

          <li>
            <Link
              href="/support"
              className={`app-sidebar-item ${isSupportActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Support"
              title="Support"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <LifeBuoy size={18} />
                </span>
                <span className="app-sidebar-item-label">Support</span>
              </div>
            </Link>
          </li>

          <li className="app-sidebar-divider" role="separator" />

          <li>
            <Link
              href="/settings"
              className={`app-sidebar-item ${isSettingsActive ? 'is-active' : ''}`}
              onClick={onNavigate}
              data-tooltip="Settings"
              title="Settings"
            >
              <div className="app-sidebar-item-left">
                <span className="app-sidebar-item-icon">
                  <Settings size={18} />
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
              onClick={onUpgrade}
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
            <div className="app-sidebar-avatar-wrapper" data-tooltip={displayName}>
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
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              data-tooltip="Sign out"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
