'use client';

import React, { useState, useRef, useEffect } from 'react';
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
  ArrowRight,
  Clock,
  Check,
  DollarSign,
  Briefcase,
  ExternalLink,
} from 'lucide-react';
import { useNotifications, InScopeNotification } from './NotificationContext';

function formatRelativeTime(isoStr?: string): string {
  if (!isoStr) return '';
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
      return <Layers size={14} />;
    case 'change_request_approved':
      return <CheckCircle2 size={14} />;
    case 'change_request_declined':
      return <XCircle size={14} />;
    case 'change_request_revision_requested':
      return <MessageSquare size={14} />;
    case 'change_request_quoted':
      return <Layers size={14} />;
    case 'scope_approved':
      return <CheckCircle2 size={14} />;
    case 'scope_declined':
      return <XCircle size={14} />;
    case 'scope_viewed':
    case 'scope_sent':
      return <Eye size={14} />;
    case 'payment_received':
    case 'payment_scheduled':
      return <DollarSign size={14} />;
    case 'project_created':
    case 'project_completed':
      return <Briefcase size={14} />;
    default:
      return <Bell size={14} />;
  }
}

interface NotificationDropdownProps {
  align?: 'left' | 'right';
  className?: string;
}

export function NotificationDropdown({ align = 'right', className = '' }: NotificationDropdownProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleItemClick = (n: InScopeNotification, e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.notif-dropdown-inline-read')) {
      return; // Handled by inline button
    }

    if (!n.isRead) {
      markAsRead(n.id);
    }
    setIsOpen(false);
    router.push(n.targetUrl);
  };

  const recentNotifications = notifications.slice(0, 8);

  return (
    <div className={`notif-dropdown-wrapper ${className}`} ref={containerRef} style={{ position: 'relative' }}>
      {/* TRIGGER BUTTON */}
      <button
        type="button"
        className="notif-dropdown-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notifications"
        aria-expanded={isOpen}
        title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '36px',
          height: '36px',
          borderRadius: '5px',
          background: isOpen ? 'var(--ds-bg-surface-raised, #151F30)' : 'transparent',
          border: '1px solid',
          borderColor: isOpen ? 'var(--ds-border-default, #283C50)' : 'transparent',
          color: unreadCount > 0 ? 'var(--ds-text-primary, #FFFFFF)' : 'var(--ds-text-secondary, #94A3B8)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span
            className="notif-badge-pill"
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              minWidth: '16px',
              height: '16px',
              padding: '0 4px',
              borderRadius: '9999px',
              backgroundColor: 'var(--ds-emerald, #10B981)',
              color: '#022C22',
              fontSize: '0.625rem',
              fontWeight: 800,
              lineHeight: '16px',
              textAlign: 'center',
              boxShadow: '0 0 8px rgba(16, 185, 129, 0.4)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* DROPDOWN MENU */}
      {isOpen && (
        <div
          className={`notif-dropdown-panel ${align === 'left' ? 'align-left' : 'align-right'}`}
          role="region"
          aria-label="Notification list"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            [align === 'left' ? 'left' : 'right']: 0,
            width: '360px',
            maxWidth: 'calc(100vw - 24px)',
            backgroundColor: '#0F1726',
            border: '1px solid #1E3040',
            borderRadius: '6px',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)',
            zIndex: 'var(--ds-z-dropdown, 500)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: 'fadeIn 0.15s ease',
          }}
        >
          {/* HEADER */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1rem',
              borderBottom: '1px solid #1E3040',
              backgroundColor: '#0B111A',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#FFFFFF' }}>Notifications</span>
              {unreadCount > 0 && (
                <span
                  style={{
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    backgroundColor: 'rgba(16, 185, 129, 0.15)',
                    color: '#34D399',
                    padding: '0.1rem 0.45rem',
                    borderRadius: '9999px',
                  }}
                >
                  {unreadCount} new
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94A3B8',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.2rem 0.4rem',
                  borderRadius: '4px',
                }}
                title="Mark all notifications as read"
              >
                <CheckCheck size={13} />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* BODY / SCROLL AREA */}
          <div
            className="notification-dropdown-scroll"
            style={{
              maxHeight: '360px',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
            }}
          >
            {loading ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
                Loading alerts...
              </div>
            ) : recentNotifications.length === 0 ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748B' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 0.5rem',
                    color: '#64748B',
                  }}
                >
                  <Bell size={18} />
                </div>
                <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#E2E8F0', marginBottom: '0.2rem' }}>
                  All caught up!
                </div>
                <p style={{ fontSize: '0.75rem', margin: 0 }}>
                  You have no pending notification alerts.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {recentNotifications.map((n) => {
                  const icon = getNotificationIcon(n.eventType);

                  return (
                    <div
                      key={n.id}
                      onClick={(e) => handleItemClick(n, e)}
                      style={{
                        padding: '0.75rem 1rem',
                        borderBottom: '1px solid rgba(30, 48, 64, 0.6)',
                        backgroundColor: !n.isRead ? 'rgba(16, 185, 129, 0.04)' : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        gap: '0.75rem',
                        alignItems: 'flex-start',
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#151F30';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = !n.isRead ? 'rgba(16, 185, 129, 0.04)' : 'transparent';
                      }}
                    >
                      {/* Category Icon */}
                      <div
                        className={`activity-icon-container ${n.themeClass}`}
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '4px',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginTop: '2px',
                        }}
                      >
                        {icon}
                      </div>

                      {/* Content */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.2rem' }}>
                          <span
                            style={{
                              fontSize: '0.8125rem',
                              fontWeight: !n.isRead ? 700 : 600,
                              color: !n.isRead ? '#FFFFFF' : '#CBD5E1',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {n.title}
                          </span>
                          {!n.isRead && (
                            <span
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                backgroundColor: '#10B981',
                                flexShrink: 0,
                              }}
                            />
                          )}
                        </div>

                        <p
                          style={{
                            fontSize: '0.75rem',
                            color: '#94A3B8',
                            margin: '0 0 0.35rem',
                            lineHeight: 1.4,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            wordBreak: 'break-word',
                          }}
                        >
                          {n.description}
                        </p>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.6875rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Clock size={11} />
                            <span>{formatRelativeTime(n.timestamp)}</span>
                          </span>

                          {!n.isRead && (
                            <button
                              type="button"
                              className="notif-dropdown-inline-read"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(n.id);
                              }}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#64748B',
                                fontSize: '0.6875rem',
                                cursor: 'pointer',
                                padding: '0.1rem 0.3rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                              }}
                              title="Mark as read"
                            >
                              <Check size={11} />
                              <span>Mark read</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div
            style={{
              padding: '0.625rem 1rem',
              borderTop: '1px solid #1E3040',
              backgroundColor: '#0B111A',
              textAlign: 'center',
            }}
          >
            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#34D399',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <span>View all notifications</span>
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
