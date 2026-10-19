'use client';

import React, { useEffect, useState, Suspense, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  X,
  FolderKanban,
  Calendar,
  Activity,
  Layers,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { GetProjectBriefModal } from '@/components/GetProjectBriefModal';
import { RefreshButton } from '@/components/RefreshButton';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { Badge, PriorityBadge, CustomSelect, CustomSelectOption, DataPagination, EmptyState, ListSkeleton, SearchInput } from '@/components/ui';
import { calculateProjectFinancials } from '@/lib/financials';
import { PageTitle } from '@/components/PageTitle';
import { ProjectsSkeleton } from '@/components/skeletons/ProjectsSkeleton';

interface ActivityEvent {
  id: string;
  event_type: string;
  created_at: string;
  metadata?: any;
}

interface ChangeRequest {
  id: string;
  request_number: number;
  title: string;
  additional_price: number;
  status: string;
  created_at: string;
}

interface ProjectRecord {
  id: string;
  project_name: string;
  client_name: string;
  client_email?: string;
  price: number;
  currency: string;
  status: string;
  scope_status: string;
  priority?: string;
  total_value?: number;
  change_count?: number;
  approved_changes_total?: number;
  pending_changes_total?: number;
  deadline?: string;
  completed_at?: string;
  scope_viewed_at?: string;
  created_at?: string;
  updated_at?: string;
  change_requests?: ChangeRequest[];
  activity_events?: ActivityEvent[];
}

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

function calculateDeadlineInfo(deadlineStr?: string): {
  formatted: string;
  daysRemaining: number;
  label: string;
  urgency: 'good' | 'urgent' | 'overdue';
} | null {
  if (!deadlineStr) return null;
  try {
    const deadline = new Date(deadlineStr);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    deadline.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const formatted = deadline.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    let label = '';
    let urgency: 'good' | 'urgent' | 'overdue' = 'good';

    if (diffDays < 0) {
      label = `Overdue by ${Math.abs(diffDays)}d`;
      urgency = 'overdue';
    } else if (diffDays === 0) {
      label = 'Due today';
      urgency = 'urgent';
    } else if (diffDays === 1) {
      label = 'Due tomorrow';
      urgency = 'urgent';
    } else if (diffDays <= 5) {
      label = `Due in ${diffDays} days`;
      urgency = 'urgent';
    } else {
      label = `Due in ${diffDays} days`;
      urgency = 'good';
    }

    return { formatted, daysRemaining: diffDays, label, urgency };
  } catch {
    return null;
  }
}

function getCurrencySymbol(currencyStr?: string): string {
  const cfg = SUPPORTED_CURRENCIES[currencyStr as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  return cfg.symbol;
}

function formatLastActivity(
  events?: ActivityEvent[],
  fallbackDate?: string
): { text: string; time: string } {
  if (!events || events.length === 0) {
    return {
      text: 'Project created',
      time: formatRelativeTime(fallbackDate),
    };
  }

  const sorted = [...events].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const latest = sorted[0];

  let text = 'Project updated';
  switch (latest.event_type) {
    case 'project_created':
      text = 'Project created';
      break;
    case 'scope_sent':
      text =
        latest.metadata?.action === 'scope_revised_and_resent'
          ? 'Scope revised & resent'
          : 'Project plan sent';
      break;
    case 'scope_updated':
      text = 'Project plan updated';
      break;
    case 'scope_approved':
      text = 'Scope approved';
      break;
    case 'scope_declined':
      text = 'Revisions requested';
      break;
    case 'project_completed':
      text = 'Project completed';
      break;
    case 'change_request_created':
      text = `CR #${latest.metadata?.request_number || ''} submitted`;
      break;
    case 'change_request_quoted':
      text = `Quote sent for CR #${latest.metadata?.request_number || ''}`;
      break;
    case 'change_request_revised':
      text = `Quote revised for CR #${latest.metadata?.request_number || ''}`;
      break;
    case 'change_request_revision_requested':
      text = `Revision requested on CR #${latest.metadata?.request_number || ''}`;
      break;
    case 'change_request_approved':
      text = `CR #${latest.metadata?.request_number || ''} approved`;
      break;
    case 'change_request_declined':
      text = `CR #${latest.metadata?.request_number || ''} declined`;
      break;
    default:
      text = 'Activity recorded';
  }

  return {
    text,
    time: formatRelativeTime(latest.created_at),
  };
}

const PRIORITY_FILTER_OPTIONS: CustomSelectOption<'all' | 'urgent' | 'high' | 'standard'>[] = [
  { value: 'all', label: 'All Priorities' },
  { value: 'urgent', label: 'Urgent', dotColor: '#EF4444' },
  { value: 'high', label: 'High', dotColor: '#F59E0B' },
  { value: 'standard', label: 'Standard', dotColor: '#10B981' },
];

type TabType = 'active' | 'approved' | 'changes_requested' | 'completed' | 'archived';

function ProjectsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const supabase = createClient();

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'high' | 'standard'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 10;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);

  // Reset pagination on tab / search / filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, priorityFilter]);

  const fetchProjects = useCallback(
    async (showSpinner = true) => {
      try {
        if (showSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const { data, error } = await supabase
          .from('projects')
          .select(`
            *,
            change_requests (
              id,
              request_number,
              title,
              additional_price,
              status,
              created_at
            ),
            activity_events (
              id,
              event_type,
              created_at,
              metadata
            )
          `)
          .order('created_at', { ascending: false });

        if (error) throw error;
        setProjects((data as any) || []);
      } catch (err: any) {
        if (showSpinner) {
          showToast(err.message, 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supabase, showToast]
  );

  useEffect(() => {
    fetchProjects(true);

    const channel = supabase
      .channel('freelancer:projects-overview-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
        fetchProjects(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'change_requests' }, () => {
        fetchProjects(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_events' }, () => {
        fetchProjects(false);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchProjects]);

  // Tab counts
  const counts = useMemo(() => {
    let active = 0;
    let approved = 0;
    let changes_requested = 0;
    let completed = 0;
    let archived = 0;

    projects.forEach((p) => {
      if (p.status === 'completed') {
        completed++;
      } else if (p.status === 'archived') {
        archived++;
      } else {
        active++;
        if (p.scope_status === 'scope_approved' || p.status === 'scope_approved') {
          approved++;
        }
        const hasUnresolvedCR = p.change_requests?.some(
          (cr) => cr.status === 'pending' || cr.status === 'revision_requested'
        );
        if (p.scope_status === 'scope_declined' || p.status === 'scope_declined' || hasUnresolvedCR) {
          changes_requested++;
        }
      }
    });

    return { active, approved, changes_requested, completed, archived, total: projects.length };
  }, [projects]);

  // Filtered projects by Tab and Search Query
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      // 1. Tab filter
      if (activeTab === 'active') {
        if (p.status === 'completed' || p.status === 'archived') return false;
      } else if (activeTab === 'approved') {
        if (p.status === 'completed' || p.status === 'archived') return false;
        if (p.scope_status !== 'scope_approved' && p.status !== 'scope_approved') return false;
      } else if (activeTab === 'changes_requested') {
        if (p.status === 'completed' || p.status === 'archived') return false;
        const hasUnresolvedCR = p.change_requests?.some(
          (cr) => cr.status === 'pending' || cr.status === 'revision_requested'
        );
        if (p.scope_status !== 'scope_declined' && p.status !== 'scope_declined' && !hasUnresolvedCR) return false;
      } else if (activeTab === 'completed') {
        if (p.status !== 'completed') return false;
      } else if (activeTab === 'archived') {
        if (p.status !== 'archived') return false;
      }

      // 2. Priority filter
      if (priorityFilter !== 'all') {
        const pPriority = (p.priority || 'standard').toLowerCase();
        if (pPriority !== priorityFilter) return false;
      }

      // 3. Search query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const nameMatch = p.project_name?.toLowerCase().includes(q);
      const clientMatch = p.client_name?.toLowerCase().includes(q);
      const emailMatch = p.client_email?.toLowerCase().includes(q);

      return Boolean(nameMatch || clientMatch || emailMatch);
    });
  }, [projects, activeTab, searchQuery, priorityFilter]);

  // Paginated Projects (20 per page)
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProjects.slice(start, start + PAGE_SIZE);
  }, [filteredProjects, currentPage]);

  const handleCreateDemo = async () => {
    try {
      setCreatingDemo(true);
      const payload = {
        name: 'Brand Identity & Design System',
        client_name: 'Apex Innovations (Sarah Chen)',
        client_email: 'sarah@apex.io',
        price: 3200,
        currency: 'USD',
        deadline: new Date(Date.now() + 18 * 86400000).toISOString().split('T')[0],
        revision_rounds: 2,
        additional_rate: 85,
        deliverables: [
          'Full Visual Identity Kit (Logo variants, typography, color palette)',
          'Complete Brand Guidelines Document (PDF format, 25+ pages)',
          'Component UI Library in Figma (Buttons, forms, navigation, modals)',
          'Social Media & Pitch Deck Presentation Templates',
        ],
        included: [
          'Vector source files in Figma and Illustrator format',
          'Exported web-ready SVGs, PNGs, and responsive favicons',
          '2 rounds of revisions on all delivered assets',
        ],
        excluded: [
          'Frontend code implementation',
          'Custom font licensing purchases',
          'Printed merchandise production costs',
        ],
      };

      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create demo project');
      }

      showToast('Demo project created!', 'success');
      router.push(`/projects/${data.project_id}`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setCreatingDemo(false);
    }
  };

  if (loading) {
    return <ProjectsSkeleton />;
  }

  return (
    <div className="projects-container">
      <PageTitle title="Projects" />
      {/* HEADER BLOCK */}
      <header className="projects-header-block">
        <div>
          <h1 className="projects-title">Projects</h1>
          <p className="projects-subtitle">
            Manage your projects, deadlines, scope status, and change requests.
          </p>
        </div>
        <div className="projects-header-actions">
          <RefreshButton
            onRefresh={() => fetchProjects(false)}
            refreshing={refreshing}
            label="Refresh"
          />
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={handleCreateDemo}
            disabled={creatingDemo || loading}
          >
            {creatingDemo ? 'Creating demo...' : 'Try demo project'}
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => setIsBriefModalOpen(true)}
            disabled={loading}
          >
            <FileText size={14} style={{ marginRight: '4px' }} />
            Get Project Brief
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => setIsModalOpen(true)}
          >
            + New project
          </button>
        </div>
      </header>

      {/* FILTER & SEARCH BAR */}
      <div className="projects-filter-bar">
        {/* TABS */}
        <div className="projects-tabs-group" role="tablist" aria-label="Project Status Tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            className={`projects-tab-btn ${activeTab === 'active' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('active')}
          >
            <span>Active Projects</span>
            <span className="projects-tab-count">{counts.active}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'approved'}
            className={`projects-tab-btn ${activeTab === 'approved' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('approved')}
          >
            <span>Approved</span>
            <span className="projects-tab-count">{counts.approved}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'changes_requested'}
            className={`projects-tab-btn ${activeTab === 'changes_requested' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('changes_requested')}
          >
            <span>Changes Requested</span>
            <span className="projects-tab-count">{counts.changes_requested}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'completed'}
            className={`projects-tab-btn ${activeTab === 'completed' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('completed')}
          >
            <span>Completed</span>
            <span className="projects-tab-count">{counts.completed}</span>
          </button>

          {counts.archived > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'archived'}
              className={`projects-tab-btn ${activeTab === 'archived' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('archived')}
            >
              <span>Archived</span>
              <span className="projects-tab-count">{counts.archived}</span>
            </button>
          )}
        </div>

        {/* CONTROLS: SEARCH INPUT + PRIORITY FILTER */}
        <div className="projects-controls-group">
          <div className="projects-search-wrapper">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search projects or clients..."
              size="sm"
              ariaLabel="Search projects or clients"
            />
          </div>

          <div className="projects-priority-filter-wrap">
            <CustomSelect<'all' | 'urgent' | 'high' | 'standard'>
              options={PRIORITY_FILTER_OPTIONS}
              value={priorityFilter}
              onChange={setPriorityFilter}
              size="sm"
              ariaLabel="Filter by project priority"
            />
          </div>
        </div>
      </div>

      {/* PROJECT CARDS GRID */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={searchQuery || priorityFilter !== 'all' ? <Search size={32} className="ds-empty-icon" /> : <FolderKanban size={32} className="ds-empty-icon" />}
          title={
            searchQuery || priorityFilter !== 'all'
              ? 'No matching projects found'
              : activeTab === 'active'
              ? 'No active projects'
              : activeTab === 'completed'
              ? 'No completed projects yet'
              : activeTab === 'approved'
              ? 'No approved projects yet'
              : activeTab === 'changes_requested'
              ? 'No change requests needing action'
              : 'No archived projects'
          }
          description={
            searchQuery || priorityFilter !== 'all'
              ? 'No projects match your current search or priority filter. Try resetting your filters.'
              : activeTab === 'active'
              ? 'Create your first project to start managing scope and client approvals.'
              : 'Projects in this status category will appear here.'
          }
          onClearFilters={
            searchQuery || priorityFilter !== 'all'
              ? () => {
                  setSearchQuery('');
                  setPriorityFilter('all');
                }
              : undefined
          }
          action={
            !searchQuery && priorityFilter === 'all' && activeTab === 'active' ? (
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => setIsModalOpen(true)}
                >
                  + Create project
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={handleCreateDemo}
                  disabled={creatingDemo}
                >
                  {creatingDemo ? 'Loading...' : 'Try demo project'}
                </button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="projects-cards-grid">
            {paginatedProjects.map((p) => {
            const sym = getCurrencySymbol(p.currency);
            const isApproved =
              p.scope_status === 'scope_approved' || p.status === 'scope_approved';
            const isDeclined =
              p.scope_status === 'scope_declined' || p.status === 'scope_declined';
            const isCompleted = p.status === 'completed';
            const isArchived = p.status === 'archived';

            // Calculate change requests counts
            const crList = p.change_requests || [];
            const totalCRCount = p.change_count ?? crList.length;
            const crFinancials = calculateProjectFinancials(p.price, crList);
            const {
              actionRequiredCRList,
              waitingClientCRList,
              approvedCRList,
              originalValue: baseProjectValue,
              approvedChangesTotal: approvedCRSum,
              pendingChangesTotal,
              confirmedValue: confirmedProjectValue,
            } = crFinancials;

            const actionRequiredCRCount = actionRequiredCRList.length;
            const waitingClientCRCount = waitingClientCRList.length;
            const approvedCRCount = approvedCRList.length;

            let crLabel = '0 change requests';
            if (actionRequiredCRCount > 0) {
              crLabel = `${actionRequiredCRCount} ${actionRequiredCRCount === 1 ? 'needs review' : 'need review'}`;
            } else if (waitingClientCRCount > 0) {
              crLabel = `${waitingClientCRCount} waiting for client`;
            } else if (approvedCRCount > 0) {
              crLabel = `${approvedCRCount} approved`;
            } else if (totalCRCount > 0) {
              crLabel = `${totalCRCount} ${totalCRCount === 1 ? 'change request' : 'change requests'}`;
            }

            // Deadline info
            const deadlineInfo = calculateDeadlineInfo(p.deadline);

            // Last activity
            const lastActivity = formatLastActivity(p.activity_events, p.created_at);

            return (
              <Link
                key={p.id}
                href={`/projects/${p.id}`}
                className={`project-overview-card ${isCompleted ? 'is-completed' : ''}`}
              >
                {/* Top: Name, Client & Confirmed Price */}
                <div className="project-card-header">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h3 className="project-card-name">{p.project_name}</h3>
                    <p className="project-card-client">
                      Client: <strong style={{ color: 'var(--ds-text-primary)' }}>{p.client_name}</strong>
                    </p>
                  </div>
                  <div className="project-card-price-wrap">
                    <div className="project-card-price">
                      {sym}{confirmedProjectValue.toLocaleString()}
                    </div>
                    <div className="project-card-price-label">Confirmed Value</div>
                  </div>
                </div>

                {/* Middle Badges Row: Statuses + Priority */}
                <div className="project-card-badges-row">
                  {/* Priority Badge */}
                  <PriorityBadge priority={p.priority} size="sm" />

                  {/* Status Badge */}
                  {isCompleted ? (
                    <Badge variant="success" size="sm">✓ Completed</Badge>
                  ) : isApproved ? (
                    <Badge variant="success" size="sm">🔒 Scope Approved</Badge>
                  ) : isDeclined ? (
                    <Badge variant="danger" size="sm">✕ Scope Declined</Badge>
                  ) : (
                    <Badge variant="warning" size="sm">
                      {p.scope_viewed_at ? '⏳ Waiting for approval (Viewed)' : '⏳ Waiting for approval'}
                    </Badge>
                  )}

                  {/* Change Requests Badge */}
                  <span
                    className={`project-card-cr-badge ${
                      actionRequiredCRCount > 0
                        ? 'has-pending'
                        : waitingClientCRCount > 0
                        ? 'has-waiting'
                        : ''
                    }`}
                  >
                    <Layers size={13} />
                    <span>{crLabel}</span>
                  </span>
                </div>

                {/* Financial Breakdown Strip */}
                <div className="project-card-financials">
                  <span>Base: {sym}{baseProjectValue.toLocaleString()}</span>
                  {approvedCRSum > 0 && (
                    <span style={{ color: 'var(--ds-emerald-light)' }}>
                      +{sym}{approvedCRSum.toLocaleString()} approved
                    </span>
                  )}
                  {pendingChangesTotal > 0 && (
                    <span style={{ color: 'var(--ds-amber)' }}>
                      +{sym}{pendingChangesTotal.toLocaleString()} pending
                    </span>
                  )}
                </div>

                {/* META BOX: DEADLINE & LAST ACTIVITY */}
                <div className="project-card-meta-box">
                  {/* Deadline Row */}
                  <div className="project-card-meta-row">
                    {isCompleted ? (
                      <div className="project-card-deadline" style={{ color: 'var(--ds-text-muted)' }}>
                        <CheckCircle2 size={13} color="var(--ds-emerald)" />
                        <span>
                          {p.completed_at
                            ? `Completed ${new Date(p.completed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                            : 'Completed project'}
                        </span>
                      </div>
                    ) : (
                      <div
                        className={`project-card-deadline ${
                          deadlineInfo?.urgency === 'overdue'
                            ? 'is-overdue'
                            : deadlineInfo?.urgency === 'urgent'
                            ? 'is-urgent'
                            : ''
                        }`}
                      >
                        <Calendar size={13} />
                        <span>
                          {deadlineInfo
                            ? `Deadline: ${deadlineInfo.formatted}${deadlineInfo.label ? ` (${deadlineInfo.label})` : ''}`
                            : 'Flexible deadline'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Last Activity Row */}
                  <div className="project-card-meta-row">
                    <div className="project-card-last-activity" title={`Latest activity: ${lastActivity.text} · ${lastActivity.time}`}>
                      <Activity size={13} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        Latest activity: {lastActivity.text}
                      </span>
                    </div>
                    <span style={{ flexShrink: 0, color: 'var(--ds-text-muted)' }}>
                      {lastActivity.time}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

          {/* Pagination */}
          <DataPagination
            currentPage={currentPage}
            totalItems={filteredProjects.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemName={
              activeTab === 'active'
                ? 'active projects'
                : activeTab === 'approved'
                ? 'approved projects'
                : activeTab === 'changes_requested'
                ? 'change-requested projects'
                : activeTab === 'completed'
                ? 'completed projects'
                : 'archived projects'
            }
          />
        </>
      )}

      {/* CREATE PROJECT MODAL */}
      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          fetchProjects(false);
        }}
      />

      {/* GET PROJECT BRIEF MODAL */}
      <GetProjectBriefModal
        isOpen={isBriefModalOpen}
        onClose={() => setIsBriefModalOpen(false)}
      />
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--ds-text-muted)' }}>
          Loading projects...
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
