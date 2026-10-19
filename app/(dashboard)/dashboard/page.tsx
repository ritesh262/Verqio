'use client';

import React, { useEffect, useState, Suspense, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  FolderKanban,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Calendar,
  DollarSign,
  FileText,
} from 'lucide-react';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { GetProjectBriefModal } from '@/components/GetProjectBriefModal';
import { RefreshButton } from '@/components/RefreshButton';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { Badge, PriorityBadge } from '@/components/ui';
import { FinancialOverview, FinancialCRItem } from '@/components/financials/FinancialOverview';
import { PageTitle } from '@/components/PageTitle';
import { DashboardSkeleton } from '@/components/skeletons/DashboardSkeleton';

interface ProjectItem {
  id: string;
  project_name: string;
  client_name: string;
  client_email?: string;
  price: number;
  currency: string;
  status: string;
  scope_status: string;
  priority?: string;
  total_value: number;
  change_count: number;
  approved_changes_total?: number;
  pending_changes_total?: number;
  change_requests?: Array<{
    id: string;
    request_number?: number;
    title?: string;
    additional_price: number;
    status: string;
  }>;
  deadline?: string;
  completed_at?: string;
  scope_viewed_at?: string;
  created_at?: string;
}

interface ActivityItem {
  id: string;
  project_id: string;
  event_type: string;
  actor_type: string;
  metadata: any;
  created_at: string;
  projects?: {
    id: string;
    project_name: string;
    client_name: string;
    currency: string;
  } | null;
}

interface ChangeRequestItem {
  id: string;
  project_id: string;
  request_number: number;
  title: string;
  description: string;
  additional_price: number;
  additional_days: number;
  status: string;
  requested_by: string;
  created_at: string;
  projects?: {
    id: string;
    project_name: string;
    client_name: string;
    currency: string;
  } | null;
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

function calculateDeadlineDays(deadlineStr?: string): {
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
      label = `In ${diffDays} days`;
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

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const supabase = createClient();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [pendingCRs, setPendingCRs] = useState<ChangeRequestItem[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);

  const fetchDashboardData = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        // 1. Fetch Projects
        const res = await fetch('/api/projects');
        if (!res.ok) throw new Error('Failed to fetch projects');
        const data = await res.json();
        const activeProjectsList: ProjectItem[] = data.projects || [];
        setProjects(activeProjectsList);
        setCompletedCount(data.completed_count || 0);

        // 2. Fetch Recent Activities across projects
        try {
          const { data: actData } = await supabase
            .from('activity_events')
            .select(`
              id,
              project_id,
              event_type,
              actor_type,
              metadata,
              created_at,
              projects:project_id (
                id,
                project_name,
                client_name,
                currency
              )
            `)
            .order('created_at', { ascending: false })
            .limit(8);

          setActivities((actData as any) || []);
        } catch {
          // Fallback
        }

        // 3. Fetch Pending Change Requests
        try {
          const { data: crData } = await supabase
            .from('change_requests')
            .select(`
              id,
              project_id,
              request_number,
              title,
              description,
              additional_price,
              additional_days,
              status,
              requested_by,
              created_at,
              projects:project_id (
                id,
                project_name,
                client_name,
                currency
              )
            `)
            .in('status', ['pending_freelancer_review', 'client_revision_requested', 'sent'])
            .order('created_at', { ascending: false });

          setPendingCRs((crData as any) || []);
        } catch {
          // Fallback
        }
      } catch (err: any) {
        if (showLoadingSpinner) {
          showToast(err.message, 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast, supabase]
  );

  useEffect(() => {
    fetchDashboardData(true);

    const channel = supabase
      .channel('freelancer:dashboard:command-center')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
        fetchDashboardData(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'change_requests' }, () => {
        fetchDashboardData(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_events' }, () => {
        fetchDashboardData(false);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchDashboardData, supabase]);

  useEffect(() => {
    if (searchParams.get('upgrade') === 'success') {
      showToast('🎉 Welcome to Verqio Pro! Your plan has been upgraded.', 'success');
    }
  }, [searchParams, showToast]);

  // Derived Summary Metrics
  const activeProjectsCount = projects.length;

  const pendingChangeRequestsCount = useMemo(() => {
    return pendingCRs.filter(
      (cr) =>
        cr.status === 'pending_freelancer_review' ||
        cr.status === 'client_revision_requested'
    ).length;
  }, [pendingCRs]);

  const awaitingClientActionCount = useMemo(() => {
    const scopePending = projects.filter(
      (p) => p.scope_status === 'pending' || p.status === 'pending_approval'
    ).length;
    const crSent = pendingCRs.filter((cr) => cr.status === 'sent').length;
    return scopePending + crSent;
  }, [projects, pendingCRs]);

  const upcomingDeadlinesCount = useMemo(() => {
    return projects.filter((p) => {
      if (!p.deadline) return false;
      const d = calculateDeadlineDays(p.deadline);
      return d && d.daysRemaining >= 0 && d.daysRemaining <= 30;
    }).length;
  }, [projects]);

  // Financial Overview Aggregations across active projects
  const totalBaseValue = useMemo(() => {
    return projects.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
  }, [projects]);

  const totalApprovedChangeRevenue = useMemo(() => {
    return projects.reduce(
      (sum, p) => sum + (Number(p.approved_changes_total) || 0),
      0
    );
  }, [projects]);

  const totalPendingChangeRevenue = useMemo(() => {
    return projects.reduce(
      (sum, p) => sum + (Number(p.pending_changes_total) || 0),
      0
    );
  }, [projects]);

  const totalConfirmedValue = totalBaseValue + totalApprovedChangeRevenue;
  const totalPotentialValue = totalConfirmedValue + totalPendingChangeRevenue;

  const totalApprovedCRsCount = useMemo(() => {
    return projects.reduce((sum, p) => {
      const crs = p.change_requests || [];
      return sum + crs.filter((cr) => cr.status === 'approved').length;
    }, 0);
  }, [projects]);

  const dominantCurrencySymbol = useMemo(() => {
    return getCurrencySymbol(projects[0]?.currency);
  }, [projects]);

  const dashboardProjectsList = useMemo(() => {
    return projects.map((p) => ({
      id: p.id,
      projectName: p.project_name,
      clientName: p.client_name,
      basePrice: Number(p.price) || 0,
      currency: p.currency,
    }));
  }, [projects]);

  const dashboardApprovedCRs = useMemo(() => {
    const list: FinancialCRItem[] = [];
    projects.forEach((p) => {
      (p.change_requests || []).forEach((cr) => {
        if (cr.status === 'approved') {
          list.push({
            id: cr.id,
            projectId: p.id,
            request_number: cr.request_number,
            title: cr.title,
            additional_price: Number(cr.additional_price || 0),
            status: cr.status,
            projectName: p.project_name,
            clientName: p.client_name,
          });
        }
      });
    });
    return list;
  }, [projects]);

  const dashboardPendingCRs = useMemo(() => {
    return pendingCRs.map((cr) => ({
      id: cr.id,
      projectId: cr.project_id || cr.projects?.id,
      request_number: cr.request_number,
      title: cr.title,
      description: cr.description,
      additional_price: Number(cr.additional_price || 0),
      status: cr.status,
      projectName: cr.projects?.project_name,
      clientName: cr.projects?.client_name,
    }));
  }, [pendingCRs]);

  // Limit Recent Activity to strictly the latest 8 events for a compact dashboard snapshot
  const recentActivities = useMemo(() => {
    return activities.slice(0, 8);
  }, [activities]);

  // Needs Attention Action Items
  const attentionItems = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'scope_declined' | 'cr_pending_review' | 'cr_revision_requested' | 'scope_viewed';
      title: string;
      subtitle: string;
      projectName: string;
      projectId: string;
      actionLabel: string;
      actionHref: string;
      badgeText: string;
      badgeVariant: 'danger' | 'warning' | 'info';
    }> = [];

    // 1. Projects where scope was declined
    projects.forEach((p) => {
      if (p.scope_status === 'scope_declined' || p.status === 'scope_declined') {
        items.push({
          id: `scope-dec-${p.id}`,
          type: 'scope_declined',
          title: `Scope declined by client`,
          subtitle: `Client requested revisions before approving the project scope.`,
          projectName: p.project_name,
          projectId: p.id,
          actionLabel: 'Revise Scope',
          actionHref: `/projects/${p.id}?tab=scope`,
          badgeText: 'Scope Declined',
          badgeVariant: 'danger',
        });
      }
    });

    // 2. Change requests submitted by client awaiting review
    pendingCRs.forEach((cr) => {
      if (cr.status === 'pending_freelancer_review') {
        items.push({
          id: `cr-rev-${cr.id}`,
          type: 'cr_pending_review',
          title: `CR #${cr.request_number}: ${cr.title}`,
          subtitle: `Client requested new work. Needs your quote and timeline estimate.`,
          projectName: cr.projects?.project_name || 'Project',
          projectId: cr.project_id,
          actionLabel: 'Review & Quote',
          actionHref: `/projects/${cr.project_id}?tab=changes`,
          badgeText: 'Client Request',
          badgeVariant: 'warning',
        });
      } else if (cr.status === 'client_revision_requested') {
        items.push({
          id: `cr-quote-rev-${cr.id}`,
          type: 'cr_revision_requested',
          title: `CR #${cr.request_number}: Revision requested on quote`,
          subtitle: `Client requested adjustments to your proposed quote for "${cr.title}".`,
          projectName: cr.projects?.project_name || 'Project',
          projectId: cr.project_id,
          actionLabel: 'Revise Quote',
          actionHref: `/projects/${cr.project_id}?tab=changes`,
          badgeText: 'Revision Requested',
          badgeVariant: 'warning',
        });
      }
    });

    // 3. Projects viewed by client recently but not approved yet
    projects.forEach((p) => {
      if (
        (p.scope_status === 'pending' || p.status === 'pending_approval') &&
        p.scope_viewed_at
      ) {
        items.push({
          id: `scope-view-${p.id}`,
          type: 'scope_viewed',
          title: `Scope viewed by ${p.client_name}`,
          subtitle: `Client viewed the scope ${formatRelativeTime(p.scope_viewed_at)}. Awaiting approval.`,
          projectName: p.project_name,
          projectId: p.id,
          actionLabel: 'View Project',
          actionHref: `/projects/${p.id}`,
          badgeText: 'Scope Viewed',
          badgeVariant: 'info',
        });
      }
    });

    return items;
  }, [projects, pendingCRs]);

  // Projects sorted by priority for the Dashboard compact rail (Max 4 projects)
  const dashboardProjects = useMemo(() => {
    const sorted = [...projects].sort((a, b) => {
      // 1. Projects requiring attention/action (highest priority)
      const aNeedsAction =
        a.scope_status === 'scope_declined' ||
        a.status === 'scope_declined' ||
        a.scope_status === 'pending' ||
        a.status === 'pending_approval' ||
        (a.change_requests &&
          a.change_requests.some(
            (cr) =>
              cr.status === 'pending_freelancer_review' ||
              cr.status === 'client_revision_requested' ||
              cr.status === 'sent'
          ));

      const bNeedsAction =
        b.scope_status === 'scope_declined' ||
        b.status === 'scope_declined' ||
        b.scope_status === 'pending' ||
        b.status === 'pending_approval' ||
        (b.change_requests &&
          b.change_requests.some(
            (cr) =>
              cr.status === 'pending_freelancer_review' ||
              cr.status === 'client_revision_requested' ||
              cr.status === 'sent'
          ));

      if (aNeedsAction && !bNeedsAction) return -1;
      if (!aNeedsAction && bNeedsAction) return 1;

      // 2. Active / in-progress projects vs completed/archived
      const aActive = a.status !== 'completed' && a.status !== 'archived';
      const bActive = b.status !== 'completed' && b.status !== 'archived';
      if (aActive && !bActive) return -1;
      if (!aActive && bActive) return 1;

      // 3. Projects with closest upcoming deadline
      const aDeadlineDays = a.deadline ? calculateDeadlineDays(a.deadline)?.daysRemaining ?? null : null;
      const bDeadlineDays = b.deadline ? calculateDeadlineDays(b.deadline)?.daysRemaining ?? null : null;

      if (aDeadlineDays !== null && bDeadlineDays !== null) {
        if (aDeadlineDays !== bDeadlineDays) return aDeadlineDays - bDeadlineDays;
      } else if (aDeadlineDays !== null && bDeadlineDays === null) {
        return -1;
      } else if (aDeadlineDays === null && bDeadlineDays !== null) {
        return 1;
      }

      // 4. Recently updated / created projects
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bTime - aTime;
    });

    return sorted.slice(0, 4);
  }, [projects]);

  // Projects sorted by upcoming deadline
  const deadlineProjects = useMemo(() => {
    return projects
      .filter((p) => Boolean(p.deadline))
      .map((p) => ({
        ...p,
        deadlineInfo: calculateDeadlineDays(p.deadline),
      }))
      .filter((p) => Boolean(p.deadlineInfo))
      .sort((a, b) => a.deadlineInfo!.daysRemaining - b.deadlineInfo!.daysRemaining);
  }, [projects]);

  const handleCreateDemo = async () => {
    try {
      setCreatingDemo(true);
      const payload = {
        name: 'Website Redesign & CMS Integration',
        client_name: 'Acme Corp (John Smith)',
        client_email: 'john@acme.com',
        price: 1500,
        currency: 'USD',
        deadline: new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0],
        revision_rounds: 2,
        additional_rate: 75,
        deliverables: [
          '5 Custom Page Layouts (Home, About, Services, Case Studies, Contact)',
          'Responsive optimization across Mobile, Tablet, and Desktop',
          'Custom Contact Form with validation & instant email notification',
          'Basic Google Analytics and SEO Meta Tags setup',
        ],
        included: [
          '5 designed and coded pages',
          'Mobile & tablet responsive optimization',
          '2 rounds of revisions on deliverables',
          'Contact form setup',
        ],
        excluded: [
          'Copywriting and marketing text creation',
          'SEO keyword strategy & content writing',
          'Domain registration & Web hosting costs',
          'Custom ecommerce checkout or user accounts',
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
    return <DashboardSkeleton />;
  }

  return (
    <div className="dash-container">
      <PageTitle title="Dashboard" />
      {/* DASHBOARD HEADER */}
      <header className="dash-header-block">
        <div>
          <h1 className="dash-title">Dashboard</h1>
          <p className="dash-subtitle">Here is the scope status of your active projects.</p>
        </div>
        <div className="dash-header-actions">
          <RefreshButton
            onRefresh={() => fetchDashboardData(false)}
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

      {/* FIRST-TIME EMPTY DASHBOARD WELCOME STATE */}
      {!loading && projects.length === 0 ? (
        <section className="dash-empty-welcome-card" aria-label="Welcome to Verqio">
          <div className="dash-empty-hero">
            <div className="dash-empty-hero-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Image
                src="/verqio-logo.png"
                alt="Verqio Logo"
                width={100}
                height={32}
                style={{ height: '32px', width: 'auto', objectFit: 'contain' }}
              />
            </div>
            <h2 className="dash-empty-title">Welcome to Verqio</h2>
            <p className="dash-empty-desc">
              Manage your project scope, client approvals, and change requests in one place. Protect your time and get paid for extra work.
            </p>
            <div className="dash-empty-actions">
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-md"
                onClick={() => setIsModalOpen(true)}
              >
                <span>+ Create Your First Project</span>
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-md"
                onClick={handleCreateDemo}
                disabled={creatingDemo}
              >
                <span>{creatingDemo ? 'Creating demo...' : 'Try Demo Project'}</span>
              </button>
            </div>
          </div>

          <div className="dash-empty-steps-grid">
            <div className="dash-empty-step-item">
              <div className="dash-empty-step-num">1</div>
              <div className="dash-empty-step-content">
                <strong>Create a project</strong>
                <p>Define key deliverables, baseline price, target deadline, and boundaries.</p>
              </div>
            </div>

            <div className="dash-empty-step-item">
              <div className="dash-empty-step-num">2</div>
              <div className="dash-empty-step-content">
                <strong>Share the scope</strong>
                <p>Send your client a secure, interactive workspace link to review deliverables.</p>
              </div>
            </div>

            <div className="dash-empty-step-item">
              <div className="dash-empty-step-num">3</div>
              <div className="dash-empty-step-content">
                <strong>Get client approval</strong>
                <p>Clients officially approve specifications before project kickoff.</p>
              </div>
            </div>

            <div className="dash-empty-step-item">
              <div className="dash-empty-step-num">4</div>
              <div className="dash-empty-step-content">
                <strong>Manage changes</strong>
                <p>Quote extra client requests with Change Requests and keep your budget protected.</p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* SECTION 1 — QUICK OVERVIEW SUMMARY CARDS */}
          <section className="dash-overview-grid" aria-label="Dashboard Overview Summary">
            {/* Card 1: Active Projects */}
            <div className="dash-overview-card">
              <div className="dash-overview-top">
                <span className="dash-overview-label">Active Projects</span>
                <span className="dash-overview-icon">
                  <FolderKanban size={16} />
                </span>
              </div>
              <div className="dash-overview-value">{activeProjectsCount}</div>
              <div className="dash-overview-sub">
                <span>{completedCount} completed overall</span>
              </div>
            </div>

            {/* Card 2: Pending Change Requests */}
            <div className="dash-overview-card">
              <div className="dash-overview-top">
                <span className="dash-overview-label">Pending Changes</span>
                <span className="dash-overview-icon is-amber">
                  <RefreshCw size={16} />
                </span>
              </div>
              <div className="dash-overview-value">{pendingChangeRequestsCount}</div>
              <div className="dash-overview-sub">
                {pendingChangeRequestsCount > 0 ? (
                  <span style={{ color: 'var(--ds-amber)' }}>● In negotiation or review</span>
                ) : (
                  <span>All change requests resolved</span>
                )}
              </div>
            </div>

            {/* Card 3: Awaiting Client Action */}
            <div className="dash-overview-card">
              <div className="dash-overview-top">
                <span className="dash-overview-label">Awaiting Client</span>
                <span className="dash-overview-icon is-sky">
                  <Clock size={16} />
                </span>
              </div>
              <div className="dash-overview-value">{awaitingClientActionCount}</div>
              <div className="dash-overview-sub">
                <span>Scopes & quotes awaiting approval</span>
              </div>
            </div>

            {/* Card 4: Upcoming Deadlines */}
            <div className="dash-overview-card">
              <div className="dash-overview-top">
                <span className="dash-overview-label">Upcoming Deadlines</span>
                <span className="dash-overview-icon">
                  <Calendar size={16} />
                </span>
              </div>
              <div className="dash-overview-value">{upcomingDeadlinesCount}</div>
              <div className="dash-overview-sub">
                <span>Due within the next 30 days</span>
              </div>
            </div>
          </section>

          {/* SECTION 2 — FINANCIAL OVERVIEW & CLICKABLE CALCULATION BREAKDOWN */}
          <FinancialOverview
            title="Financial Overview"
            sym={dominantCurrencySymbol}
            baseValue={totalBaseValue}
            approvedChangesTotal={totalApprovedChangeRevenue}
            pendingChangesTotal={totalPendingChangeRevenue}
            confirmedValue={totalConfirmedValue}
            potentialValue={totalPotentialValue}
            approvedCRs={dashboardApprovedCRs}
            pendingCRs={dashboardPendingCRs}
            projectsList={dashboardProjectsList}
            approvedBadgeCount={totalApprovedCRsCount}
            pendingBadgeCount={pendingChangeRequestsCount}
            containerId="dash-fin"
          />

          {/* SECTION 3 — NEEDS ATTENTION */}
          <section
            className={`dash-attention-panel ${attentionItems.length === 0 ? 'is-all-clear' : ''}`}
            aria-label="Items Requiring Attention"
          >
            <div className="dash-attention-header">
              <div className="dash-attention-title-wrap">
                <h2 className="dash-attention-title">
                  {attentionItems.length > 0 ? (
                    <>
                      <AlertTriangle size={16} color="var(--ds-amber)" />
                      Needs Attention
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} color="var(--ds-emerald)" />
                      Status: All On Track
                    </>
                  )}
                </h2>
                {attentionItems.length > 0 && (
                  <span className="dash-attention-count-badge">{attentionItems.length}</span>
                )}
              </div>
            </div>

            {attentionItems.length > 0 ? (
              <div className="dash-attention-list">
                {attentionItems.map((item) => (
                  <div key={item.id} className="dash-attention-item">
                    <div className="dash-attention-item-left">
                      <div className="dash-attention-item-meta">
                        <Badge variant={item.badgeVariant} size="sm">
                          {item.badgeText}
                        </Badge>
                        <span className="dash-attention-item-title">{item.title}</span>
                      </div>
                      <span className="dash-attention-item-sub">
                        Project: <strong style={{ color: 'var(--ds-text-primary)' }}>{item.projectName}</strong> &bull;{' '}
                        {item.subtitle}
                      </span>
                    </div>
                    <div className="dash-attention-item-action">
                      <Link
                        href={item.actionHref}
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="dash-attention-empty">
                <div className="dash-attention-empty-icon">✓</div>
                <div>
                  <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)', display: 'block', marginBottom: '0.15rem' }}>
                    All caught up
                  </strong>
                  <p className="dash-attention-empty-text" style={{ margin: 0 }}>
                    No actions currently require your attention.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 4 — PROJECTS (COMPACT HORIZONTAL RAIL, MAX 4 CARDS) */}
          <section className="dash-projects-section" aria-label="Projects">
            <div className="dash-projects-header">
              <div className="dash-projects-title-wrap">
                <h2 className="dash-projects-title">Projects</h2>
                {projects.length > 0 && (
                  <span className="dash-col-badge">{projects.length}</span>
                )}
              </div>
              <Link href="/projects" className="dash-projects-show-all">
                <span>Show all</span>
                <span aria-hidden="true" style={{ fontSize: '0.875rem' }}>→</span>
              </Link>
            </div>

            {loading ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--ds-text-muted)' }}>
                Loading projects...
              </div>
            ) : projects.length === 0 ? (
              <div className="dash-projects-empty">
                <div style={{ fontSize: '2rem' }}>📁</div>
                <div>
                  <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                    No active projects
                  </h3>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
                    Define your deliverables and get client scope approval before work begins.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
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
                    {creatingDemo ? 'Loading...' : 'Load demo project'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="dash-projects-rail">
                {dashboardProjects.map((p) => {
                  const sym = getCurrencySymbol(p.currency);
                  const isCompleted = p.status === 'completed';
                  const isApproved = p.scope_status === 'scope_approved' || p.status === 'scope_approved';
                  const isDeclined = p.scope_status === 'scope_declined' || p.status === 'scope_declined';
                  const baseVal = Number(p.price) || 0;
                  const approvedChanges = Number(p.approved_changes_total) || 0;
                  const confirmedVal = baseVal + approvedChanges;
                  const dInfo = calculateDeadlineDays(p.deadline);

                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="dash-compact-project-card"
                    >
                      <div className="dash-compact-card-top">
                        <div className="dash-compact-card-header">
                          <h3 className="dash-compact-card-name" title={p.project_name}>
                            {p.project_name}
                          </h3>
                          <span className="dash-compact-card-client" title={p.client_name}>
                            {p.client_name}
                          </span>
                        </div>

                        <div className="dash-compact-card-value">
                          {sym}{confirmedVal.toLocaleString()}
                        </div>
                      </div>

                      <div className="dash-compact-card-footer">
                        <div className="dash-compact-card-status" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <PriorityBadge priority={p.priority} size="sm" />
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
                        </div>

                        <div className="dash-compact-card-deadline">
                          {dInfo ? (
                            <span
                              className={`dash-compact-deadline-text ${dInfo.urgency === 'overdue'
                                  ? 'is-overdue'
                                  : dInfo.urgency === 'urgent'
                                    ? 'is-urgent'
                                    : ''
                                }`}
                            >
                              {dInfo.urgency === 'overdue' ? `Overdue by ${Math.abs(dInfo.daysRemaining)}d` : `Due ${dInfo.formatted}`}
                            </span>
                          ) : (
                            <span className="dash-compact-deadline-text is-flexible">
                              Flexible deadline
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* SECTION 5 — RECENT ACTIVITY + UPCOMING DEADLINES (2-COLUMN CSS GRID ROW) */}
          <section className="dash-two-col">
            {/* LEFT COLUMN: RECENT ACTIVITY (UP TO 8 EVENTS SNAPSHOT) */}
            <div className="dash-col-panel">
              <div className="dash-col-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                  <h2 className="dash-col-title">Recent Activity</h2>
                  <span className="dash-col-badge">{recentActivities.length}</span>
                </div>
                <Link href="/activity" className="dash-completed-link">
                  <span>Full history</span>
                  <span style={{ fontSize: '0.875rem' }}>→</span>
                </Link>
              </div>

              <div className="dash-activity-panel">
                {recentActivities.length === 0 ? (
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0, textAlign: 'center', padding: '1.5rem 0' }}>
                    No recent project activity recorded yet.
                  </p>
                ) : (
                  <div className="dash-activity-list">
                    {recentActivities.map((act) => {
                      const clientName = act.projects?.client_name || 'Client';
                      const projectName = act.projects?.project_name || 'Project';
                      const sym = getCurrencySymbol(act.projects?.currency);
                      const isNegative = act.event_type === 'scope_declined' || act.event_type === 'change_request_declined';
                      const isWarning = act.event_type === 'change_request_revision_requested' || act.event_type === 'change_request_created';

                      return (
                        <div key={act.id} className="dash-activity-item">
                          <span
                            className={`dash-activity-dot ${isNegative ? 'is-rose' : isWarning ? 'is-amber' : ''}`}
                          />
                          <div className="dash-activity-content">
                            <p className="dash-activity-desc">
                              {act.event_type === 'project_created' && `Project created for ${clientName}`}
                              {act.event_type === 'scope_sent' &&
                                (act.metadata?.action === 'scope_revised_and_resent'
                                  ? `Project plan revised and resent to ${clientName}`
                                  : `Project plan sent to ${clientName}`)}
                              {act.event_type === 'scope_updated' && 'Project plan updated'}
                              {act.event_type === 'scope_approved' && `${clientName} approved the project plan`}
                              {act.event_type === 'scope_declined' && (
                                <span style={{ color: 'var(--ds-rose)' }}>
                                  {clientName} requested revisions to project plan
                                </span>
                              )}
                              {act.event_type === 'project_completed' && '✓ Project marked as completed'}
                              {act.event_type === 'change_request_created' &&
                                `Change Request #${act.metadata?.request_number || ''} submitted`}
                              {act.event_type === 'change_request_quoted' &&
                                `Quote sent for Change Request #${act.metadata?.request_number || ''} (+${sym}${act.metadata?.additional_price || ''})`}
                              {act.event_type === 'change_request_revised' &&
                                `Revised quote sent for Change Request #${act.metadata?.request_number || ''}`}
                              {act.event_type === 'change_request_revision_requested' &&
                                `Revision requested on CR #${act.metadata?.request_number || ''}`}
                              {act.event_type === 'change_request_approved' &&
                                `${clientName} approved Change Request #${act.metadata?.request_number || ''}`}
                              {act.event_type === 'change_request_declined' &&
                                `Change Request #${act.metadata?.request_number || ''} declined`}
                              {act.event_type === 'payment_received' &&
                                `Payment of ${sym}${Number(act.metadata?.received_amount || act.metadata?.amount || 0).toLocaleString()} recorded`}
                            </p>
                            <div className="dash-activity-meta-row">
                              <Link
                                href={`/projects/${act.project_id}`}
                                className="dash-activity-project-link"
                                title={projectName}
                              >
                                {projectName}
                              </Link>
                              <span>{formatRelativeTime(act.created_at)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: UPCOMING DEADLINES */}
            <div className="dash-col-panel">
              <div className="dash-col-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                  <h2 className="dash-col-title">Upcoming Deadlines</h2>
                  <span className="dash-col-badge">{deadlineProjects.length}</span>
                </div>
              </div>

              <div className="dash-deadlines-panel">
                {deadlineProjects.length === 0 ? (
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0, textAlign: 'center', padding: '1.5rem 0' }}>
                    No upcoming deadlines set for your active projects.
                  </p>
                ) : (
                  <div className="dash-deadlines-grid">
                    {deadlineProjects.slice(0, 4).map((p) => {
                      const info = p.deadlineInfo!;
                      const isApproved = p.scope_status === 'scope_approved' || p.status === 'scope_approved';

                      return (
                        <Link
                          key={p.id}
                          href={`/projects/${p.id}`}
                          className="dash-deadline-item"
                        >
                          <div className="dash-deadline-top">
                            <div>
                              <h3 className="dash-deadline-title">{p.project_name}</h3>
                              <div className="dash-deadline-client">Client: {p.client_name}</div>
                            </div>
                            {isApproved ? (
                              <Badge variant="success" size="sm">🔒 Locked</Badge>
                            ) : (
                              <Badge variant="warning" size="sm">⏳ Scope Pending</Badge>
                            )}
                          </div>

                          <div className="dash-deadline-bottom">
                            <span>Due: {info.formatted}</span>
                            <span
                              className={`dash-deadline-countdown ${info.urgency === 'overdue'
                                  ? 'is-overdue'
                                  : info.urgency === 'urgent'
                                    ? 'is-urgent'
                                    : 'is-good'
                                }`}
                            >
                              {info.label}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* CREATE PROJECT MODAL */}
      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          fetchDashboardData(false);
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

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
