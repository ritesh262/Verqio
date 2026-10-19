'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  XCircle,
  Layers,
  MessageSquare,
  Eye,
  RefreshCw,
  ArrowRight,
  Clock,
  Check,
  Filter,
  DollarSign,
  Briefcase,
  Search,
  X,
} from 'lucide-react';
import { useNotifications, InScopeNotification } from '@/components/NotificationContext';
import { RefreshButton } from '@/components/RefreshButton';
import { PageTitle } from '@/components/PageTitle';
import { DataPagination, EmptyState, ListSkeleton, SearchInput } from '@/components/ui';
import { NotificationsSkeleton } from '@/components/skeletons/NotificationsSkeleton';

function formatRelativeTime(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 2) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return isoStr;
  }
}

function getNotificationIcon(eventType: string) {
  switch (eventType) {
    case 'change_request_created':
      return <Layers size={18} />;
    case 'change_request_approved':
      return <CheckCircle2 size={18} />;
    case 'change_request_declined':
      return <XCircle size={18} />;
    case 'change_request_revision_requested':
      return <MessageSquare size={18} />;
    case 'change_request_quoted':
      return <Layers size={18} />;
    case 'scope_approved':
      return <CheckCircle2 size={18} />;
    case 'scope_declined':
      return <XCircle size={18} />;
    case 'scope_viewed':
    case 'scope_sent':
      return <Eye size={18} />;
    case 'payment_received':
    case 'payment_scheduled':
      return <DollarSign size={18} />;
    case 'project_created':
    case 'project_completed':
      return <Briefcase size={18} />;
    case 'expense_added':
      return <DollarSign size={18} />;
    default:
      return <Bell size={18} />;
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    outstandingCount,
    loading,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotifications();

  const [filter, setFilter] = useState<'all' | 'unread' | 'outstanding'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;
  const [refreshing, setRefreshing] = useState(false);

  // Reset pagination on filter or search change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [filter, searchQuery]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await refreshNotifications();
    } finally {
      setRefreshing(false);
    }
  };

  const handleNotificationClick = (n: InScopeNotification, e: React.MouseEvent) => {
    // If click was on a secondary action button, don't navigate
    const target = e.target as HTMLElement;
    if (target.closest('.notif-inline-action')) return;

    if (!n.isRead) {
      markAsRead(n.id);
    }
    router.push(n.targetUrl);
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      // 1. Tab filter
      if (filter === 'unread' && n.isRead) return false;
      if (filter === 'outstanding' && (n.isResolved || !n.isActionable)) return false;

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = (n.title || '').toLowerCase().includes(q);
        const descMatch = (n.description || '').toLowerCase().includes(q);
        const projMatch = (n.projectName || '').toLowerCase().includes(q);
        const clientMatch = ((n as any).clientName || '').toLowerCase().includes(q);
        const eventMatch = (n.eventType || '').toLowerCase().includes(q);
        if (!titleMatch && !descMatch && !projMatch && !clientMatch && !eventMatch) {
          return false;
        }
      }

      return true;
    });
  }, [notifications, filter, searchQuery]);

  // Paginated Notifications (20 per page)
  const paginatedNotifications = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredNotifications.slice(start, start + PAGE_SIZE);
  }, [filteredNotifications, currentPage]);

  if (loading) {
    return <NotificationsSkeleton />;
  }

  return (
    <div className="notif-container">
      <PageTitle title="Notifications" />
      {/* HEADER BLOCK */}
      <header className="notif-header-block">
        <div>
          <h1 className="notif-title">Notifications</h1>
          <p className="notif-subtitle">
            Important client decisions, change requests, and milestone alerts across your projects.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
          <RefreshButton
            onRefresh={handleRefresh}
            refreshing={refreshing}
            label="Refresh"
          />
          {unreadCount > 0 && (
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={markAllAsRead}
              title="Mark all notifications as read"
            >
              <CheckCheck size={14} />
              <span>Mark all as read</span>
            </button>
          )}
        </div>
      </header>

      {/* FILTER & SEARCH CONTROLS */}
      <div className="notif-controls-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div className="notif-tabs-group" role="tablist" aria-label="Notification filters">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`notif-tab-btn ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <span>All</span>
            <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>({notifications.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            className={`notif-tab-btn ${filter === 'unread' ? 'is-active' : ''}`}
            onClick={() => setFilter('unread')}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  backgroundColor: 'var(--ds-emerald-subtle)',
                  color: 'var(--ds-emerald-light)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '9999px',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'outstanding'}
            className={`notif-tab-btn ${filter === 'outstanding' ? 'is-active' : ''}`}
            onClick={() => setFilter('outstanding')}
          >
            <span>Outstanding</span>
            {outstandingCount > 0 && (
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  backgroundColor: 'var(--ds-amber-subtle, rgba(245, 158, 11, 0.15))',
                  color: 'var(--ds-amber-light, #F59E0B)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '9999px',
                }}
              >
                {outstandingCount}
              </span>
            )}
          </button>
        </div>

        {/* Search Field */}
        <div style={{ minWidth: '220px', maxWidth: '300px', flex: '1 1 220px' }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search notifications..."
            size="sm"
            ariaLabel="Search notifications"
          />
        </div>
      </div>

      {/* NOTIFICATIONS LIST / STATES */}
      {filteredNotifications.length === 0 ? (
        <EmptyState
          icon={searchQuery ? <Search size={32} className="ds-empty-icon" /> : <Bell size={32} className="ds-empty-icon" />}
          title={
            searchQuery
              ? 'No matching notifications found'
              : filter === 'unread'
              ? 'No unread notifications'
              : filter === 'outstanding'
              ? 'No action items pending'
              : 'No notifications yet'
          }
          description={
            searchQuery
              ? 'No notifications match your current search terms. Try searching with different keywords.'
              : filter === 'unread'
              ? "You're all caught up on new notifications. Switch to 'All' or 'Outstanding' to view other alerts."
              : filter === 'outstanding'
              ? 'You have no unresolved change requests or scope revision tasks requiring attention.'
              : "You'll receive alerts when clients review scopes, approve deliverables, or submit change requests."
          }
          onClearFilters={
            searchQuery || filter !== 'all'
              ? () => {
                  setSearchQuery('');
                  setFilter('all');
                }
              : undefined
          }
        />
      ) : (
        <>
          <div className="notif-list">
            {paginatedNotifications.map((n) => {
              const icon = getNotificationIcon(n.eventType);

              return (
                <div
                  key={n.id}
                  onClick={(e) => handleNotificationClick(n, e)}
                  className={`notif-card ${!n.isRead && !n.isResolved ? 'is-unread' : ''} ${n.isResolved ? 'is-resolved' : ''}`}
                  style={{ cursor: 'pointer' }}
                  title={`Open ${n.projectName}`}
                >
                  {/* Indicator Dot */}
                  <div
                    className={
                      n.isResolved
                        ? 'notif-resolved-dot'
                        : !n.isRead
                        ? 'notif-unread-dot'
                        : 'notif-read-dot'
                    }
                  />

                  {/* Event Category Icon */}
                  <div className={`activity-icon-container ${n.themeClass}`} style={{ width: '38px', height: '38px', flexShrink: 0 }}>
                    {icon}
                  </div>

                  {/* Notification Content Body */}
                  <div className="activity-body-wrap">
                    {/* Top: Title & Project Pill */}
                    <div className="activity-top-row">
                      <h3 className="activity-event-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span>{n.title}</span>
                        {n.isResolved ? (
                          <span className="notif-status-badge is-resolved">
                            <Check size={10} />
                            <span>Resolved</span>
                          </span>
                        ) : !n.isRead ? (
                          <span className="notif-status-badge is-new">
                            New
                          </span>
                        ) : n.isActionable ? (
                          <span className="notif-status-badge is-pending">
                            Action required
                          </span>
                        ) : null}
                      </h3>

                      <span className="activity-project-pill" title={n.projectName}>
                        <span>{n.projectName}</span>
                        <ArrowRight size={11} />
                      </span>
                    </div>

                    {/* Description */}
                    <p className="activity-event-desc">{n.description}</p>

                    {/* Bottom Meta */}
                    <div className="activity-meta-bottom">
                      <span className="activity-time-tag" title={n.timestamp}>
                        <Clock size={12} />
                        <span>{formatRelativeTime(n.timestamp)}</span>
                      </span>

                      {n.isResolved ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Check size={11} />
                          <span>Handled in project workflow</span>
                        </span>
                      ) : !n.isRead ? (
                        <button
                          type="button"
                          className="notif-inline-action"
                          onClick={(e) => {
                            e.stopPropagation();
                            markAsRead(n.id);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--ds-text-muted)',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            padding: '0 0.25rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                          title="Mark notification as read"
                        >
                          <Check size={12} />
                          <span>Mark read</span>
                        </button>
                      ) : n.isActionable ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--ds-amber-light, #F59E0B)' }}>
                          Awaiting action in project
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)' }}>
                          Read
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <DataPagination
            currentPage={currentPage}
            totalItems={filteredNotifications.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemName="notifications"
          />
        </>
      )}
    </div>
  );
}
