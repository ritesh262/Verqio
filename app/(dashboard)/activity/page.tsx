'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Activity as ActivityIcon,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Layers,
  FileText,
  Send,
  Eye,
  CheckCheck,
  DollarSign,
  MessageSquare,
  RefreshCw,
  FolderPlus,
  Ban,
  User,
  ShieldCheck,
  Clock,
  ArrowRight,
  Filter,
  AlertCircle,
  Search,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { RefreshButton } from '@/components/RefreshButton';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { PageTitle } from '@/components/PageTitle';
import { ProjectSelect, DataPagination, EmptyState, ListSkeleton, SearchInput } from '@/components/ui';
import { ActivitySkeleton } from '@/components/skeletons/ActivitySkeleton';

interface ProjectInfo {
  id: string;
  project_name: string;
  client_name: string;
  currency: string;
}

interface ActivityEventRecord {
  id: string;
  project_id: string;
  event_type: string;
  actor_type: string;
  actor_id?: string;
  metadata: any;
  created_at: string;
  projects?: ProjectInfo | null;
}

function getCurrencySymbol(curr?: string): string {
  if (!curr) return '$';
  const c = SUPPORTED_CURRENCIES[curr as SupportedCurrency];
  return c ? c.symbol : '$';
}

function formatEventTime(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    return d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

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

    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return isoStr;
  }
}

function getDateGroupKey(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    const now = new Date();

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const eventDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((today.getTime() - eventDate.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) {
      return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Earlier Activity';
  }
}

interface EventDisplayInfo {
  title: string;
  desc: string;
  icon: React.ReactNode;
  themeClass: 'is-emerald' | 'is-amber' | 'is-rose' | 'is-sky' | 'is-neutral';
  actorLabel: string;
}

function getEventDisplayInfo(act: ActivityEventRecord): EventDisplayInfo {
  const clientName = act.projects?.client_name || 'Client';
  const sym = getCurrencySymbol(act.projects?.currency);
  const meta = act.metadata || {};
  const reqNum = meta.request_number ? `#${meta.request_number}` : '';

  let actorLabel = 'System';
  if (act.actor_type === 'client') {
    actorLabel = `Client (${clientName})`;
  } else if (act.actor_type === 'freelancer') {
    actorLabel = 'You (Freelancer)';
  }

  switch (act.event_type) {
    case 'project_created':
      return {
        title: 'Project Created',
        desc: `Project workspace created for ${clientName}.`,
        icon: <FolderPlus size={18} />,
        themeClass: 'is-sky',
        actorLabel: 'You (Freelancer)',
      };

    case 'scope_sent':
      if (meta.action === 'scope_revised_and_resent') {
        return {
          title: 'Scope Revised & Resent',
          desc: `Updated project plan was re-sent to ${clientName} for review.`,
          icon: <Send size={18} />,
          themeClass: 'is-sky',
          actorLabel: 'You (Freelancer)',
        };
      }
      return {
        title: 'Project Plan Sent',
        desc: `Project plan sent to ${clientName}.`,
        icon: <Send size={18} />,
        themeClass: 'is-sky',
        actorLabel: 'You (Freelancer)',
      };

    case 'scope_viewed':
      return {
        title: 'Scope Viewed by Client',
        desc: `${clientName} opened and viewed the scope document.`,
        icon: <Eye size={18} />,
        themeClass: 'is-sky',
        actorLabel: `Client (${clientName})`,
      };

    case 'scope_updated':
      return {
        title: 'Project Plan Updated',
        desc: 'Project plan deliverables, timeline, or price details were updated.',
        icon: <FileText size={18} />,
        themeClass: 'is-neutral',
        actorLabel: 'You (Freelancer)',
      };

    case 'scope_approved':
      return {
        title: 'Scope Approved',
        desc: `${clientName} approved the project plan.`,
        icon: <CheckCircle2 size={18} />,
        themeClass: 'is-emerald',
        actorLabel: `Client (${clientName})`,
      };

    case 'scope_declined':
      return {
        title: 'Revisions Requested',
        desc: meta.feedback
          ? `${clientName} requested adjustments: "${meta.feedback}"`
          : `${clientName} requested revisions to the project plan.`,
        icon: <XCircle size={18} />,
        themeClass: 'is-rose',
        actorLabel: `Client (${clientName})`,
      };

    case 'project_completed':
      return {
        title: 'Project Completed',
        desc: 'Project scope and all approved deliverables marked as completed.',
        icon: <CheckCheck size={18} />,
        themeClass: 'is-emerald',
        actorLabel: 'You (Freelancer)',
      };

    case 'change_request_created':
      return {
        title: `Change Request ${reqNum} Submitted`,
        desc: meta.title
          ? `Work requested: "${meta.title}"`
          : `New change request ${reqNum} was submitted for evaluation.`,
        icon: <Layers size={18} />,
        themeClass: 'is-amber',
        actorLabel: meta.requested_by === 'freelancer' ? 'You (Freelancer)' : `Client (${clientName})`,
      };

    case 'change_request_quoted':
      return {
        title: `Quote Sent for Change Request ${reqNum}`,
        desc: `Quoted +${sym}${Number(meta.additional_price || 0).toLocaleString()}${
          meta.additional_days ? ` (+${meta.additional_days} days)` : ''
        } and sent to client for approval.`,
        icon: <DollarSign size={18} />,
        themeClass: 'is-sky',
        actorLabel: 'You (Freelancer)',
      };

    case 'change_request_revised':
      return {
        title: `Revised Quote Sent for CR ${reqNum}`,
        desc: `Adjusted quote sent: +${sym}${Number(meta.additional_price || 0).toLocaleString()}${
          meta.additional_days ? ` (+${meta.additional_days} days)` : ''
        }.`,
        icon: <RefreshCw size={18} />,
        themeClass: 'is-sky',
        actorLabel: 'You (Freelancer)',
      };

    case 'change_request_revision_requested':
      return {
        title: `Revision Requested on CR ${reqNum}`,
        desc: meta.message
          ? `${clientName} requested quote revisions: "${meta.message}"`
          : `${clientName} requested adjustments on the proposed quote.`,
        icon: <MessageSquare size={18} />,
        themeClass: 'is-amber',
        actorLabel: `Client (${clientName})`,
      };

    case 'change_request_approved':
      return {
        title: `Change Request ${reqNum} Approved`,
        desc: `${clientName} approved Change Request ${reqNum}${
          meta.additional_price ? ` (+${sym}${Number(meta.additional_price).toLocaleString()} added to confirmed value)` : ''
        }.`,
        icon: <CheckCircle2 size={18} />,
        themeClass: 'is-emerald',
        actorLabel: `Client (${clientName})`,
      };

    case 'change_request_declined':
      return {
        title: `Change Request ${reqNum} Declined`,
        desc: `${clientName} declined Change Request ${reqNum}. No changes made to project value.`,
        icon: <XCircle size={18} />,
        themeClass: 'is-rose',
        actorLabel: `Client (${clientName})`,
      };

    case 'change_request_cancelled':
      return {
        title: `Change Request ${reqNum} Cancelled`,
        desc: `Change Request ${reqNum} was withdrawn.`,
        icon: <Ban size={18} />,
        themeClass: 'is-neutral',
        actorLabel: 'You (Freelancer)',
      };

    default:
      return {
        title: 'Project Activity',
        desc: `Activity milestone logged for ${clientName}.`,
        icon: <ActivityIcon size={18} />,
        themeClass: 'is-neutral',
        actorLabel,
      };
  }
}

export default function ActivityPage() {
  const { showToast } = useToast();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [activities, setActivities] = useState<ActivityEventRecord[]>([]);
  const [projectsList, setProjectsList] = useState<{ id: string; project_name: string; client_name?: string }[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [eventCategoryFilter, setEventCategoryFilter] = useState<'all' | 'scopes' | 'changes' | 'projects'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 10;

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedProjectId, searchQuery, eventCategoryFilter]);

  const fetchActivities = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setHasError(false);

        // 1. Fetch user projects (RLS automatically filters by authenticated user)
        const { data: userProjects, error: projError } = await supabase
          .from('projects')
          .select('id, project_name, client_name, currency')
          .order('created_at', { ascending: false });

        if (projError) {
          console.error('Failed to load projects for activity:', projError);
          throw projError;
        }

        const projects: ProjectInfo[] = userProjects || [];
        setProjectsList(
          projects.map((p) => ({
            id: p.id,
            project_name: p.project_name,
            client_name: p.client_name,
          }))
        );

        if (projects.length === 0) {
          setActivities([]);
          return;
        }

        // Map for fast project lookup
        const projectsMap = new Map<string, ProjectInfo>();
        projects.forEach((p) => projectsMap.set(p.id, p));

        // 2. Fetch all activity events across user projects
        const { data: eventsData, error: eventsError } = await supabase
          .from('activity_events')
          .select('*')
          .order('created_at', { ascending: false });

        if (eventsError) {
          console.error('Failed to load activity events:', eventsError);
          throw eventsError;
        }

        // Attach project metadata to each event
        const formattedEvents: ActivityEventRecord[] = (eventsData || [])
          .filter((evt) => projectsMap.has(evt.project_id))
          .map((evt) => ({
            ...evt,
            projects: projectsMap.get(evt.project_id) || null,
          }));

        setActivities(formattedEvents);
      } catch (err: any) {
        console.error('Activity history fetch error:', err);
        setHasError(true);
        if (!showLoadingSpinner) {
          showToast('Unable to refresh activity history', 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast, supabase]
  );

  useEffect(() => {
    fetchActivities(true);

    const channel = supabase
      .channel('freelancer:activity:full-history')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_events' },
        () => {
          fetchActivities(false);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        () => {
          fetchActivities(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchActivities, supabase]);

  // Filter activities by selected project, category, and search query
  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      // 1. Project filter
      if (selectedProjectId !== 'all' && a.project_id !== selectedProjectId) return false;

      // 2. Category filter
      if (eventCategoryFilter === 'scopes' && !a.event_type.startsWith('scope_')) return false;
      if (eventCategoryFilter === 'changes' && !a.event_type.startsWith('change_request_')) return false;
      if (eventCategoryFilter === 'projects' && !a.event_type.startsWith('project_')) return false;

      // 3. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const eventTypeMatch = (a.event_type || '').toLowerCase().includes(q);
        const actorMatch = (a.actor_type || '').toLowerCase().includes(q);
        const projNameMatch = (a.projects?.project_name || '').toLowerCase().includes(q);
        const clientNameMatch = (a.projects?.client_name || '').toLowerCase().includes(q);
        const metaTitleMatch = (a.metadata?.title || '').toLowerCase().includes(q);
        const metaFeedbackMatch = (a.metadata?.feedback || '').toLowerCase().includes(q);
        const metaDescMatch = (a.metadata?.description || '').toLowerCase().includes(q);

        if (
          !eventTypeMatch &&
          !actorMatch &&
          !projNameMatch &&
          !clientNameMatch &&
          !metaTitleMatch &&
          !metaFeedbackMatch &&
          !metaDescMatch
        ) {
          return false;
        }
      }

      return true;
    });
  }, [activities, selectedProjectId, eventCategoryFilter, searchQuery]);

  // Paginated Activities (20 per page)
  const paginatedActivities = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredActivities.slice(start, start + PAGE_SIZE);
  }, [filteredActivities, currentPage]);

  // Group paginated activities chronologically
  const groupedActivities = useMemo(() => {
    const groups: { [key: string]: ActivityEventRecord[] } = {};

    for (const act of paginatedActivities) {
      const groupKey = getDateGroupKey(act.created_at);
      if (!groups[groupKey]) {
        groups[groupKey] = [];
      }
      groups[groupKey].push(act);
    }

    return Object.entries(groups).map(([dateLabel, items]) => ({
      dateLabel,
      items,
    }));
  }, [paginatedActivities]);

  if (loading) {
    return <ActivitySkeleton />;
  }

  return (
    <div className="activity-container">
      <PageTitle title="Activity" />
      {/* HEADER BLOCK */}
      <header className="activity-header-block">
        <div>
          <h1 className="activity-title">Activity</h1>
          <p className="activity-subtitle">
            Complete chronological audit history and milestones across your projects.
          </p>
        </div>

        <RefreshButton
          onRefresh={() => fetchActivities(false)}
          refreshing={refreshing}
          label="Refresh history"
        />
      </header>

      {/* FILTER & SEARCH CONTROLS BAR */}
      {!hasError && !loading && (
        <div className="activity-controls-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 auto' }}>
            {/* Search */}
            <div style={{ minWidth: '220px', maxWidth: '300px', flex: '1 1 220px' }}>
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search activity..."
                size="sm"
                ariaLabel="Search activity"
              />
            </div>

            {/* Project Dropdown */}
            <div style={{ minWidth: '200px', maxWidth: '280px', flex: '1 1 200px' }}>
              <ProjectSelect
                projects={projectsList}
                value={selectedProjectId}
                onChange={setSelectedProjectId}
                allowAll={true}
                allValue="all"
                allLabel={`All Projects (${activities.length})`}
                size="sm"
                ariaLabel="Filter activity by project"
              />
            </div>

            {/* Category Filter */}
            <select
              className="fin-form-select ds-select-sm"
              value={eventCategoryFilter}
              onChange={(e) => setEventCategoryFilter(e.target.value as any)}
              style={{ width: 'auto', height: '32px', fontSize: '0.78rem', padding: '0 0.75rem' }}
              aria-label="Filter activity by event category"
            >
              <option value="all">All Event Categories</option>
              <option value="scopes">Scope Milestones</option>
              <option value="changes">Change Requests</option>
              <option value="projects">Project Life Cycle</option>
            </select>

            {/* Reset Filters */}
            {(searchQuery || selectedProjectId !== 'all' || eventCategoryFilter !== 'all') && (
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProjectId('all');
                  setEventCategoryFilter('all');
                }}
                style={{ color: '#F87171', fontSize: '0.75rem', padding: '0 0.5rem', height: '32px' }}
              >
                <X size={12} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      )}

      {hasError ? (
        /* 2. ERROR STATE */
        <div className="activity-empty-box" style={{ borderColor: 'var(--ds-rose-border)' }}>
          <div
            className="activity-empty-icon"
            style={{ backgroundColor: 'var(--ds-rose-subtle)', color: 'var(--ds-rose)' }}
          >
            <AlertCircle size={24} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
              Unable to load activity history
            </h3>
            <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, maxWidth: '440px' }}>
              There was a problem retrieving your project activity history. Please check your connection and try again.
            </p>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => fetchActivities(true)}
            style={{ marginTop: '0.5rem' }}
          >
            <RefreshCw size={14} />
            <span>Try Again</span>
          </button>
        </div>
      ) : filteredActivities.length === 0 ? (
        /* 3. ZERO EVENTS */
        <EmptyState
          icon={searchQuery ? <Search size={32} className="ds-empty-icon" /> : <ActivityIcon size={32} className="ds-empty-icon" />}
          title={
            searchQuery || selectedProjectId !== 'all' || eventCategoryFilter !== 'all'
              ? 'No matching activity events found'
              : 'No project activity recorded yet'
          }
          description={
            searchQuery || selectedProjectId !== 'all' || eventCategoryFilter !== 'all'
              ? 'No events match your current search or category filters.'
              : 'Your project activity will appear here as clients interact with your projects.'
          }
          onClearFilters={
            searchQuery || selectedProjectId !== 'all' || eventCategoryFilter !== 'all'
              ? () => {
                  setSearchQuery('');
                  setSelectedProjectId('all');
                  setEventCategoryFilter('all');
                }
              : undefined
          }
        />
      ) : (
        /* 4. SUCCESS WITH EVENTS */
        <>
          <div className="activity-timeline-wrapper">
            {groupedActivities.map(({ dateLabel, items }) => (
              <section key={dateLabel} className="activity-date-group" aria-label={dateLabel}>
                <h2 className="activity-date-heading">{dateLabel}</h2>

                <div className="activity-items-list">
                  {items.map((act) => {
                    const info = getEventDisplayInfo(act);
                    const projectName = act.projects?.project_name || 'Project';

                    return (
                      <Link
                        key={act.id}
                        href={`/projects/${act.project_id}`}
                        className="activity-row-card"
                        title={`Open project: ${projectName}`}
                      >
                        {/* Icon */}
                        <div className={`activity-icon-container ${info.themeClass}`}>
                          {info.icon}
                        </div>

                        {/* Content */}
                        <div className="activity-body-wrap">
                          {/* Top: Event Title + Project Pill */}
                          <div className="activity-top-row">
                            <h3 className="activity-event-title">{info.title}</h3>
                            <span className="activity-project-pill" title={projectName}>
                              <span>{projectName}</span>
                              <ArrowRight size={11} />
                            </span>
                          </div>

                          {/* Description */}
                          <p className="activity-event-desc">{info.desc}</p>

                          {/* Meta: Actor + Timestamp */}
                          <div className="activity-meta-bottom">
                            <span className="activity-actor-tag">
                              {act.actor_type === 'client' ? (
                                <User size={13} color="var(--ds-sky)" />
                              ) : act.actor_type === 'freelancer' ? (
                                <ShieldCheck size={13} color="var(--ds-emerald)" />
                              ) : (
                                <Clock size={13} />
                              )}
                              <span>{info.actorLabel}</span>
                            </span>

                            <span className="activity-time-tag" title={act.created_at}>
                              <Clock size={12} />
                              <span>
                                {formatRelativeTime(act.created_at)} ({formatEventTime(act.created_at)})
                              </span>
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* Pagination */}
          <DataPagination
            currentPage={currentPage}
            totalItems={filteredActivities.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemName="activity events"
          />
        </>
      )}
    </div>
  );
}
