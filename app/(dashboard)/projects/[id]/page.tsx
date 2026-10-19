'use client';

import React, { useEffect, useState, use, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  Download,
  Plus,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  Layers,
  Calendar,
  DollarSign,
  ShieldCheck,
  Check,
  X,
  Activity,
  ArrowRight,
  Send,
} from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { useNotifications } from '@/components/NotificationContext';
import { CreateChangeRequestModal } from '@/components/CreateChangeRequestModal';
import { FreelanceQuoteCRModal } from '@/components/FreelanceQuoteCRModal';
import { FreelanceDeclineCRModal } from '@/components/FreelanceDeclineCRModal';
import { ReviseScopeModal } from '@/components/ReviseScopeModal';
import { CompleteProjectModal } from '@/components/CompleteProjectModal';
import { SendForReviewModal } from '@/components/freelancer/SendForReviewModal';
import { RefreshButton } from '@/components/RefreshButton';
import { ProjectTabs, FreelancerTabType } from '@/components/freelancer/ProjectTabs';
import { ProjectFilesSummary } from '@/components/freelancer/ProjectFilesSummary';
import { AttachmentButton, ContextualAttachmentList } from '@/components/attachments';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { formatDateDisplay } from '@/lib/date';
import { copyToClipboard } from '@/lib/clipboard';
import { getBaseUrlFromRequest } from '@/lib/url';
import { broadcastSync, REALTIME_SYNC_EVENT } from '@/lib/realtime/sync';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Badge, PriorityBadge } from '@/components/ui';
import { ProjectDetailSkeleton } from '@/components/skeletons/ProjectDetailSkeleton';
import { calculateProjectFinancials } from '@/lib/financials';
import { FinancialOverview } from '@/components/financials/FinancialOverview';
import { PageTitle } from '@/components/PageTitle';

interface NegotiationItem {
  id: string;
  actor: 'client' | 'freelancer';
  action: string;
  proposed_price: number;
  proposed_days: number;
  message?: string;
  created_at: string;
}

interface ChangeRequestItem {
  id: string;
  request_number: number;
  title?: string;
  description: string;
  additional_price: number;
  additional_days: number;
  status: string;
  requested_by?: 'freelancer' | 'client';
  declined_by?: 'freelancer' | 'client';
  decline_reason?: string;
  freelancer_message?: string;
  client_message?: string;
  approved_at?: string;
  share_token: string;
  created_at?: string;
  negotiations?: NegotiationItem[];
}

interface ActivityEvent {
  id: string;
  event_type: string;
  actor_type: string;
  actor_id?: string;
  metadata: any;
  created_at: string;
}

interface ProjectDetail {
  id: string;
  project_name: string;
  client_name: string;
  client_email?: string;
  price: number;
  total_value?: number;
  confirmed_value?: number;
  potential_value?: number;
  approved_changes_total?: number;
  pending_changes_total?: number;
  currency: string;
  deadline?: string;
  status: string;
  scope_status: string;
  revision_rounds: number;
  revision_requests_used?: number;
  priority?: string;
  share_token: string;
  approved_at?: string;
  approved_by_name?: string;
  declined_at?: string;
  declined_by_name?: string;
  decline_reason?: string;
  completed_at?: string;
  scope_viewed_at?: string;
  deliverables: string[];
  included: string[];
  excluded: string[];
  change_requests: ChangeRequestItem[];
  activities: ActivityEvent[];
  created_at?: string;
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

function formatViewedDate(isoStr?: string): string {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    const datePart = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${datePart} · ${timePart}`;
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

function ProjectDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();

  const tabParam = searchParams.get('tab') as FreelancerTabType | null;

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [activeTab, setActiveTab] = useState<FreelancerTabType>(() => {
    if (tabParam && ['overview', 'scope', 'changes', 'activity'].includes(tabParam)) {
      return tabParam;
    }
    return 'overview';
  });

  useEffect(() => {
    if (tabParam && ['overview', 'scope', 'changes', 'activity'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  // Modals state
  const [isCRModalOpen, setIsCRModalOpen] = useState(false);
  const [isReviseOpen, setIsReviseOpen] = useState(false);
  const [isCompleteOpen, setIsCompleteOpen] = useState(false);
  const [isSendReviewOpen, setIsSendReviewOpen] = useState(false);
  const [sendingReview, setSendingReview] = useState(false);
  const [reviewChannelStatus, setReviewChannelStatus] = useState<any>(null);
  const [reviewClientData, setReviewClientData] = useState<{ name: string; email?: string; whatsapp?: string | null } | null>(null);
  const [completingProject, setCompletingProject] = useState(false);
  const [downloadingPDF, setDownloadingPDF] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [quoteCR, setQuoteCR] = useState<ChangeRequestItem | null>(null);
  const [declineCR, setDeclineCR] = useState<ChangeRequestItem | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  const channelRef = React.useRef<RealtimeChannel | null>(null);

  const fetchProject = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const res = await fetch(`/api/projects/${id}`);
        if (!res.ok) {
          if (res.status === 404) {
            router.push('/projects');
            return;
          }
          throw new Error('Failed to load project details');
        }
        const data = await res.json();
        setProject(data.project);
      } catch (err: any) {
        if (showLoadingSpinner) {
          showToast(err.message, 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, router, showToast]
  );

  // Initial fetch and Realtime subscriptions
  useEffect(() => {
    fetchProject(true);

    const supabase = createClient();
    const syncChannelName = `project:sync:${id}`;

    const channel = supabase
      .channel(syncChannelName, {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: REALTIME_SYNC_EVENT }, () => {
        fetchProject(false);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects',
          filter: `id=eq.${id}`,
        },
        (payload) => {
          if (payload.new && typeof payload.new === 'object') {
            const updated = payload.new as any;
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    ...updated,
                    scope_viewed_at: updated.scope_viewed_at ?? prev.scope_viewed_at,
                  }
                : null
            );
          }
          fetchProject(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'change_requests',
          filter: `project_id=eq.${id}`,
        },
        () => {
          fetchProject(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'change_request_negotiations',
        },
        () => {
          fetchProject(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'activity_events',
          filter: `project_id=eq.${id}`,
        },
        () => {
          fetchProject(false);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsLive(true);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsLive(false);
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [id, fetchProject]);

  const handleSyncSuccess = async (action: string) => {
    await fetchProject(false);
    try {
      await refreshNotifications();
    } catch {
      // Ignore notification refresh error
    }
    if (channelRef.current) {
      broadcastSync(channelRef.current, {
        projectId: id,
        token: project?.share_token,
        action,
        actor: 'freelancer',
      });
    }
  };

  const copyShareLink = async () => {
    if (!project) return;
    const url = `${getBaseUrlFromRequest()}/scope/${project.share_token}`;
    const success = await copyToClipboard(url);
    if (success) {
      showToast('Client link copied to clipboard!', 'success');
    } else {
      showToast('Link copied to clipboard', 'info');
    }
  };

  const handleSendForReview = async () => {
    if (!project) return;
    try {
      setSendingReview(true);
      const res = await fetch(`/api/projects/${project.id}/send-for-review`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send project for review');
      }
      setReviewChannelStatus(data.channel_status);
      setReviewClientData(data.client);
      setIsSendReviewOpen(true);
      await fetchProject(false);
      handleSyncSuccess('scope_sent');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSendingReview(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!project) return;
    try {
      setDownloadingPDF(true);
      const res = await fetch(`/api/projects/${project.id}/pdf`);
      if (!res.ok) {
        throw new Error('Failed to generate PDF');
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${project.project_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-scope.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      showToast('PDF downloaded successfully!', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDownloadingPDF(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    const confirmed = window.confirm(
      `Are you sure you want to delete "${project.project_name}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingProject(true);
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete project');
      }

      showToast('Project deleted successfully.', 'success');
      router.push('/projects');
    } catch (err: any) {
      showToast(err.message, 'error');
      setDeletingProject(false);
    }
  };

  const handleCompleteProject = async () => {
    if (!project) return;
    try {
      setCompletingProject(true);
      const res = await fetch(`/api/projects/${project.id}/complete`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to complete project');
      }

      showToast('Project marked as completed!', 'success');
      setIsCompleteOpen(false);
      await handleSyncSuccess('project_completed');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setCompletingProject(false);
    }
  };

  if (loading) {
    return <ProjectDetailSkeleton />;
  }

  if (!project) return null;

  const currencyConfig =
    SUPPORTED_CURRENCIES[project.currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;
  const isApproved = project.scope_status === 'scope_approved';
  const isDeclined = project.scope_status === 'scope_declined';
  const isCompleted = project.status === 'completed';
  const canMarkComplete = !isCompleted && isApproved;
  const canEditScope = !isApproved && !isCompleted;
  const completedDateFormatted = project.completed_at
    ? formatDateDisplay(project.completed_at, 'long')
    : null;
  const appUrl = getBaseUrlFromRequest();
  const shareUrl = `${appUrl}/scope/${project.share_token}`;

  const crList = project.change_requests || [];
  const financials = calculateProjectFinancials(project.price, crList);

  const {
    originalValue: baseProjectValue,
    approvedChangesTotal,
    pendingChangesTotal,
    confirmedValue: confirmedProjectValue,
    potentialValue: potentialProjectValue,
    approvedCRList,
    pendingCRList,
    actionRequiredCRList,
    waitingClientCRList,
  } = financials;
  const deadlineInfo = calculateDeadlineInfo(project.deadline);

  const activities = (project.activities || []).filter(
    (act) => act.event_type !== 'scope_viewed'
  );

  return (
    <div className="pd-container">
      <PageTitle title={project?.project_name || 'Project Details'} />
      {/* 1. PROJECT HEADER - FULL WIDTH CLEAN ARCHITECTURE */}
      <header className="pd-header-block">
        {/* Back Link */}
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && window.history.length > 1) {
              router.back();
            } else {
              router.push('/projects');
            }
          }}
          className="pd-back-link"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, font: 'inherit' }}
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>

        {/* Title Section */}
        <div className="pd-title-section">
          <div className="pd-title-row">
            <h1 className="pd-title">{project.project_name}</h1>
            {isLive && (
              <span className="pd-live-pill" title="Live sync active">
                <span className="pd-live-dot" /> Live
              </span>
            )}
            <div className="pd-title-badges">
              {isCompleted ? (
                <Badge variant="success" size="sm">✓ Project Completed</Badge>
              ) : isApproved ? (
                <Badge variant="success" size="sm">🔒 Scope Approved & Locked</Badge>
              ) : isDeclined ? (
                <Badge variant="danger" size="sm">✕ Scope Declined</Badge>
              ) : (
                <Badge variant="warning" size="sm">
                  {project.scope_viewed_at
                    ? `⏳ Waiting for Approval (Viewed ${formatViewedDate(project.scope_viewed_at)})`
                    : '⏳ Waiting for Approval'}
                </Badge>
              )}
            </div>
          </div>

          {/* Horizontal Metadata Bar & Scope Status Area */}
          <div
            className="pd-meta-bar"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>
              <div className="pd-meta-item">
                <span className="pd-meta-label">Client:</span>
                <strong className="pd-meta-value">{project.client_name}</strong>
              </div>
              {project.client_email && (
                <div className="pd-meta-item">
                  <span className="pd-meta-label">Email:</span>
                  <span className="pd-meta-value">{project.client_email}</span>
                </div>
              )}
              <div className="pd-meta-item">
                <span className="pd-meta-label">Currency:</span>
                <strong className="pd-meta-value">{project.currency}</strong>
              </div>
              <div className="pd-meta-item" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="pd-meta-label">Priority:</span>
                <PriorityBadge priority={project.priority} size="sm" />
              </div>
              <div className="pd-meta-item" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="pd-meta-label">Scope Status:</span>
                {isCompleted ? (
                  <span className="pd-meta-value" style={{ color: 'var(--ds-emerald-light)', fontWeight: 600 }}>
                    ✓ Completed
                  </span>
                ) : isApproved ? (
                  <span className="pd-meta-value" style={{ color: 'var(--ds-emerald-light)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <ShieldCheck size={14} /> Scope Approved ✓
                  </span>
                ) : isDeclined ? (
                  <span className="pd-meta-value" style={{ color: 'var(--ds-rose)', fontWeight: 600 }}>
                    Declined with Feedback
                  </span>
                ) : project.scope_viewed_at ? (
                  <span className="pd-meta-value" style={{ color: 'var(--ds-emerald-light)' }}>
                    Viewed on {formatViewedDate(project.scope_viewed_at)}
                  </span>
                ) : (
                  <span className="pd-meta-value" style={{ color: 'var(--ds-amber)', fontWeight: 600 }}>
                    Awaiting Client Action
                  </span>
                )}
              </div>
            </div>

            {/* Scope Review Action Button */}
            {canEditScope && !isApproved && !isCompleted && (
              <div className="pd-scope-review-cta" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={handleSendForReview}
                  disabled={sendingReview}
                  title="Send official scope to client"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                  }}
                >
                  <Send size={14} />
                  <span>
                    {sendingReview ? 'Sending...' : 'Send to Client'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Action Toolbar (Single Clean Row on Desktop) */}
        <div className="pd-action-toolbar">
          <div className="pd-action-group-left">
            <RefreshButton
              onRefresh={() => fetchProject(false)}
              refreshing={refreshing}
              label="Refresh"
            />
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={copyShareLink}
              title="Copy client scope workspace link"
            >
              <Copy size={14} />
              <span>Copy Client Link</span>
            </button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              title="Open Client Scope Workspace in new tab"
            >
              <ExternalLink size={14} />
              <span>Preview Client Workspace</span>
            </a>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={handleDownloadPDF}
              disabled={downloadingPDF}
              title="Export official project scope PDF"
            >
              <Download size={14} />
              <span>{downloadingPDF ? 'Generating...' : 'Export PDF'}</span>
            </button>
          </div>

          <div className="pd-action-group-right">
            {!isCompleted && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setIsCRModalOpen(true)}
              >
                <Plus size={14} />
                <span>New Change Request</span>
              </button>
            )}
            {canEditScope && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setIsReviseOpen(true)}
              >
                <Edit3 size={14} />
                <span>Revise Scope</span>
              </button>
            )}
            {canMarkComplete && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => setIsCompleteOpen(true)}
              >
                <CheckCircle2 size={14} />
                <span>Mark Complete</span>
              </button>
            )}
            <button
              type="button"
              className="ds-btn ds-btn-danger ds-btn-sm"
              onClick={handleDeleteProject}
              disabled={deletingProject}
              title="Delete project"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* 2. PROJECT OVERVIEW 4-CARD METRIC GRID */}
      <section className="pd-overview-grid" aria-label="Project Quick Metrics">
        {/* Card 1: Confirmed Project Value */}
        <div className="pd-overview-card">
          <div className="pd-overview-top">
            <span className="pd-overview-label">Project Value</span>
            <span className="pd-overview-icon">
              <DollarSign size={16} />
            </span>
          </div>
          <div className="pd-overview-value">
            {sym}{confirmedProjectValue.toLocaleString()}
          </div>
          <div className="pd-overview-sub">
            <span>Base: {sym}{baseProjectValue.toLocaleString()}</span>
            {approvedChangesTotal > 0 && (
              <span style={{ color: 'var(--ds-emerald-light)' }}>
                +{sym}{approvedChangesTotal.toLocaleString()} approved
              </span>
            )}
            {pendingChangesTotal > 0 && (
              <span style={{ color: 'var(--ds-amber)' }}>
                +{sym}{pendingChangesTotal.toLocaleString()} pending
              </span>
            )}
          </div>
        </div>

        {/* Card 2: Change Requests */}
        <div
          className="pd-overview-card"
          style={{ cursor: 'pointer' }}
          onClick={() => setActiveTab('changes')}
          title="Click to view Change Requests"
        >
          <div className="pd-overview-top">
            <span className="pd-overview-label">Change Requests</span>
            <span className="pd-overview-icon is-amber">
              <Layers size={16} />
            </span>
          </div>
          <div className="pd-overview-value">{crList.length}</div>
          <div className="pd-overview-sub">
            {actionRequiredCRList.length > 0 ? (
              <span style={{ color: 'var(--ds-amber)' }}>
                ● {actionRequiredCRList.length} need your review
              </span>
            ) : waitingClientCRList.length > 0 ? (
              <span style={{ color: 'var(--ds-sky)' }}>
                ● {waitingClientCRList.length} waiting for client
              </span>
            ) : (
              <span>All change requests resolved</span>
            )}
          </div>
        </div>

        {/* Card 3: Deadline */}
        <div className="pd-overview-card">
          <div className="pd-overview-top">
            <span className="pd-overview-label">Deadline</span>
            <span className="pd-overview-icon">
              <Calendar size={16} />
            </span>
          </div>
          <div className="pd-overview-value" style={{ fontSize: '1.375rem' }}>
            {deadlineInfo ? deadlineInfo.label : 'Flexible'}
          </div>
          <div className="pd-overview-sub">
            <span>{deadlineInfo ? deadlineInfo.formatted : 'No fixed target date'}</span>
          </div>
        </div>

        {/* Card 4: Scope Status */}
        <div
          className="pd-overview-card"
          style={{ cursor: 'pointer' }}
          onClick={() => setActiveTab('scope')}
          title="Click to view Scope"
        >
          <div className="pd-overview-top">
            <span className="pd-overview-label">Scope Status</span>
            <span className="pd-overview-icon is-sky">
              <ShieldCheck size={16} />
            </span>
          </div>
          <div className="pd-overview-value" style={{ fontSize: '1.25rem' }}>
            {isCompleted
              ? 'Completed'
              : isApproved
              ? 'Approved & Locked'
              : isDeclined
              ? 'Declined'
              : 'Pending Approval'}
          </div>
          <div className="pd-overview-sub">
            {isApproved && project.approved_at && (
              <span>Approved {formatRelativeTime(project.approved_at)}</span>
            )}
            {isDeclined && (
              <span style={{ color: 'var(--ds-rose)' }}>Client requested changes</span>
            )}
            {!isApproved && !isDeclined && project.scope_viewed_at && (
              <span>Viewed {formatRelativeTime(project.scope_viewed_at)}</span>
            )}
            {!isApproved && !isDeclined && !project.scope_viewed_at && (
              <span>Sent to client</span>
            )}
          </div>
        </div>
      </section>

      {/* 3. TOP-LEVEL PROJECT NAVIGATION TABS & CONTENT */}
      <section className="pd-tabs-section" aria-label="Project Tabs and Content">
        <ProjectTabs
          activeTab={activeTab}
          onChange={setActiveTab}
          changesCount={crList.length}
          activityCount={activities.length}
          isScopeApproved={isApproved}
          isCompleted={isCompleted}
        />

        {/* 4. TAB-SPECIFIC CONTENT PANELS */}

        {/* TAB A: OVERVIEW (HIGH-LEVEL SUMMARY ONLY, NO FULL CR LIST) */}
        {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
          {/* Scope Change Financials Section with Clickable Calculation Breakdown */}
          <FinancialOverview
            title="Scope Change Financials"
            sym={sym}
            baseValue={baseProjectValue}
            approvedChangesTotal={approvedChangesTotal}
            pendingChangesTotal={pendingChangesTotal}
            confirmedValue={confirmedProjectValue}
            potentialValue={potentialProjectValue}
            approvedCRs={approvedCRList}
            pendingCRs={pendingCRList}
            approvedBadgeCount={approvedCRList.length}
            pendingBadgeCount={pendingCRList.length}
            baseLabel="Original Value"
            approvedLabel="Approved Changes"
            pendingLabel="Pending Changes"
            confirmedLabel="Confirmed Value"
            potentialLabel="Potential Value"
            containerId="proj-overview-fin"
          />

          <div className="pd-two-col">
            {/* Left Column: Scope Status & Client Workspace Link */}
            <div className="pd-col-main">
              {/* Needs Attention / Action Card */}
              {isDeclined && !isCompleted && (
                <div className="pd-attention-card is-declined">
                  <div className="pd-attention-card-header">
                    <AlertTriangle size={16} color="var(--ds-rose)" />
                    <span>Scope Declined by Client</span>
                  </div>
                  <p className="pd-attention-card-text">
                    The client declined this scope and requested revisions before work begins.
                  </p>
                  {project.decline_reason && (
                    <div className="pd-callout pd-callout-decline">
                      <span className="pd-callout-label">Client Feedback:</span>
                      <span>"{project.decline_reason}"</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => setIsReviseOpen(true)}
                  >
                    <Edit3 size={14} />
                    <span>Revise & Resend Scope</span>
                  </button>
                </div>
              )}

              {actionRequiredCRList.length > 0 && !isCompleted && (
                <div className="pd-attention-card is-warning">
                  <div className="pd-attention-card-header">
                    <AlertTriangle size={16} color="var(--ds-amber)" />
                    <span>Change Requests Need Review ({actionRequiredCRList.length})</span>
                  </div>
                  <p className="pd-attention-card-text">
                    You have {actionRequiredCRList.length} change {actionRequiredCRList.length === 1 ? 'request' : 'requests'} requiring your quote or revision.
                  </p>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => setActiveTab('changes')}
                  >
                    <span>Review Change Requests</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}

              {isCompleted && (
                <div className="pd-attention-card is-success">
                  <div className="pd-attention-card-header">
                    <CheckCircle2 size={16} color="var(--ds-emerald)" />
                    <span>Project Completed</span>
                  </div>
                  <p className="pd-attention-card-text">
                    This project was successfully completed on {completedDateFormatted || 'recently'}.
                  </p>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={handleDownloadPDF}
                    disabled={downloadingPDF}
                  >
                    <Download size={14} />
                    <span>Download Final Scope PDF</span>
                  </button>
                </div>
              )}

              {!isDeclined && !isCompleted && actionRequiredCRList.length === 0 && isApproved && (
                <div className="pd-attention-card is-success">
                  <div className="pd-attention-card-header">
                    <CheckCircle2 size={16} color="var(--ds-emerald)" />
                    <span>All On Track</span>
                  </div>
                  <p className="pd-attention-card-text">
                    {waitingClientCRList.length > 0
                      ? `Scope is locked. ${waitingClientCRList.length} change request quote sent to client awaiting approval.`
                      : 'Scope is approved and locked. Deliverables and milestones are protected.'}
                  </p>
                </div>
              )}

              {!isDeclined && !isCompleted && actionRequiredCRList.length === 0 && !isApproved && (
                <div className="pd-attention-card is-info">
                  <div className="pd-attention-card-header">
                    <Clock size={16} color="var(--ds-sky)" />
                    <span>Waiting for Client Scope Approval</span>
                  </div>
                  <p className="pd-attention-card-text">
                    {project.scope_viewed_at
                      ? `Client reviewed the scope on ${formatViewedDate(project.scope_viewed_at)}. Awaiting formal approval.`
                      : 'Scope link has been sent to client. Awaiting review and approval.'}
                  </p>
                </div>
              )}

              {/* Client Workspace Link Card */}
              <div className="pd-panel-card">
                <div className="pd-panel-header">
                  <h2 className="pd-panel-title">
                    <ExternalLink size={16} color="var(--ds-emerald)" />
                    Client Workspace Link
                  </h2>
                </div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.4 }}>
                  Share this secure link with your client to view, approve, and request changes.
                </p>
                <div className="pd-share-box">
                  <span className="pd-share-url-text">{shareUrl}</span>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={copyShareLink}
                    title="Copy client link"
                  >
                    <Copy size={13} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Project Files & Recent Activity */}
            <div className="pd-col-side">
              {/* Project Files Compact Summary */}
              <ProjectFilesSummary projectId={project.id} />

              {/* Recent Activity Snapshot */}
              <div className="pd-panel-card">
                <div className="pd-panel-header">
                  <div className="pd-panel-title-wrap">
                    <h2 className="pd-panel-title">
                      <Activity size={16} color="var(--ds-emerald)" />
                      Recent Activity
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => setActiveTab('activity')}
                  >
                    <span>View All</span>
                  </button>
                </div>

                {activities.length === 0 ? (
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0, textAlign: 'center', padding: '0.75rem 0' }}>
                    No recent activity recorded yet.
                  </p>
                ) : (
                  <div className="pd-activity-timeline">
                    {activities.slice(0, 3).map((act) => (
                      <div key={act.id} className="pd-activity-item">
                        <span className="pd-activity-dot" />
                        <div className="pd-activity-content">
                          <p className="pd-activity-desc">
                            {act.event_type === 'project_created' && `Project created for ${project.client_name}`}
                            {act.event_type === 'scope_sent' && 'Scope document generated for client'}
                            {act.event_type === 'scope_approved' && 'Scope approved by client'}
                            {act.event_type === 'scope_declined' && 'Scope declined by client'}
                            {act.event_type === 'change_request_created' && `Change Request #${act.metadata?.request_number || ''} created`}
                            {act.event_type === 'change_request_quoted' && `Quote sent for CR #${act.metadata?.request_number || ''}`}
                            {act.event_type === 'change_request_approved' && `CR #${act.metadata?.request_number || ''} approved`}
                          </p>
                          <span className="pd-activity-time">{formatRelativeTime(act.created_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB B: SCOPE (FULL SPECIFICATIONS & DELIVERABLES) */}
      {activeTab === 'scope' && (
        <div className="pd-panel-card">
          <div className="pd-panel-header">
            <div className="pd-panel-title-wrap">
              <h2 className="pd-panel-title">
                <ShieldCheck size={18} color="var(--ds-emerald)" />
                Scope Specifications & Key Deliverables
              </h2>
            </div>
            <div>
              {isApproved ? (
                <Badge variant="success" size="sm">🔒 Scope Locked</Badge>
              ) : isDeclined ? (
                <Badge variant="danger" size="sm">✕ Scope Declined</Badge>
              ) : (
                <Badge variant="warning" size="sm">⏳ Pending Approval</Badge>
              )}
            </div>
          </div>

          {/* Key Deliverables */}
          <div>
            <h3
              style={{
                fontSize: '0.8125rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--ds-text-secondary)',
                margin: '0 0 0.625rem 0',
              }}
            >
              Key Deliverables
            </h3>
            <div className="pd-deliverables-list">
              {project.deliverables && project.deliverables.length > 0 ? (
                project.deliverables.map((deliv, idx) => (
                  <div key={idx} className="pd-deliverable-item">
                    <span className="pd-deliverable-check">✓</span>
                    <span>{deliv}</span>
                  </div>
                ))
              ) : (
                <div className="pd-deliverable-item" style={{ color: 'var(--ds-text-muted)' }}>
                  No specific deliverables defined.
                </div>
              )}
            </div>
          </div>

          {/* Included vs Excluded Full Split */}
          <div className="pd-scope-split-grid">
            <div className="pd-scope-box">
              <h4 className="pd-scope-box-title is-included">✓ What is Included</h4>
              <ul className="pd-scope-ul">
                {project.included && project.included.length > 0 ? (
                  project.included.map((item, idx) => (
                    <li key={idx} className="pd-scope-li">
                      <span style={{ color: 'var(--ds-emerald)', fontWeight: 700 }}>•</span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="pd-scope-li" style={{ color: 'var(--ds-text-muted)' }}>
                    No inclusions listed.
                  </li>
                )}
              </ul>
            </div>

            <div className="pd-scope-box">
              <h4 className="pd-scope-box-title is-excluded">✕ What is Excluded</h4>
              <ul className="pd-scope-ul">
                {project.excluded && project.excluded.length > 0 ? (
                  project.excluded.map((item, idx) => (
                    <li key={idx} className="pd-scope-li">
                      <span style={{ color: 'var(--ds-text-muted)', fontWeight: 700 }}>•</span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="pd-scope-li" style={{ color: 'var(--ds-text-muted)' }}>
                    No explicit exclusions.
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Scope Terms Strip */}
          <div className="pd-scope-meta-strip">
            <div>
              <strong>Revision Rounds:</strong>{' '}
              <span>
                {project.revision_requests_used || 0} / {project.revision_rounds || 2} used ({Math.max(0, (project.revision_rounds || 2) - (project.revision_requests_used || 0))} remaining)
              </span>
            </div>
            <div>
              <strong>Project Priority:</strong>{' '}
              <PriorityBadge priority={project.priority} size="sm" />
            </div>
            <div>
              <strong>Target Deadline:</strong>{' '}
              <span>{project.deadline ? formatDateDisplay(project.deadline) : 'Flexible'}</span>
            </div>
            <div>
              <strong>Fixed Scope Baseline:</strong>{' '}
              <span>{sym}{Number(project.price).toLocaleString()}</span>
            </div>
          </div>

          {/* Scope Attachments Affordance */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'var(--ds-bg-surface-inner)',
              border: '1px solid var(--ds-border-subtle)',
              borderRadius: 'var(--ds-radius-sm)',
              padding: '0.625rem 0.875rem',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-text-primary)' }}>
                Scope Attachments
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)' }}>
                Attach project briefs, reference designs, or technical specifications.
              </span>
            </div>
            <AttachmentButton
              projectId={project.id}
              entityType="scope"
              label="Attach files"
              variant="compact"
            />
          </div>


          {/* Scope Action Buttons */}
          <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
            {canEditScope && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => setIsReviseOpen(true)}
              >
                <Edit3 size={14} />
                <span>Revise Scope Specifications</span>
              </button>
            )}
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={copyShareLink}
            >
              <Copy size={14} />
              <span>Copy Client Link</span>
            </button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="ds-btn ds-btn-secondary ds-btn-sm"
            >
              <ExternalLink size={14} />
              <span>Preview Client Workspace</span>
            </a>
          </div>
        </div>
      )}

      {/* TAB C: CHANGES (FULL CHANGE REQUESTS MANAGEMENT INTERFACE) */}
      {activeTab === 'changes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
          {/* Scope Change Financials Summary with Clickable Calculation Breakdown */}
          <FinancialOverview
            title="Scope Change Financials"
            sym={sym}
            baseValue={baseProjectValue}
            approvedChangesTotal={approvedChangesTotal}
            pendingChangesTotal={pendingChangesTotal}
            confirmedValue={confirmedProjectValue}
            potentialValue={potentialProjectValue}
            approvedCRs={approvedCRList}
            pendingCRs={pendingCRList}
            approvedBadgeCount={approvedCRList.length}
            pendingBadgeCount={pendingCRList.length}
            baseLabel="Original Value"
            approvedLabel="Approved Changes"
            pendingLabel="Pending Changes"
            confirmedLabel="Confirmed Value"
            potentialLabel="Potential Value"
            containerId="proj-changes-fin"
          />

          <div className="pd-panel-card">
          <div className="pd-panel-header">
            <div className="pd-panel-title-wrap">
              <h2 className="pd-panel-title">
                <Layers size={18} color="var(--ds-amber)" />
                Change Requests & Scope Protection
              </h2>
              <span className="dash-col-badge">{crList.length}</span>
            </div>
            {!isCompleted && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => setIsCRModalOpen(true)}
              >
                <Plus size={14} />
                <span>New Change Request</span>
              </button>
            )}
          </div>

          {crList.length === 0 ? (
            <div
              style={{
                backgroundColor: 'var(--ds-bg-surface-raised)',
                border: '1px solid var(--ds-border-subtle)',
                borderRadius: 'var(--ds-radius-md)',
                padding: '3rem 1.5rem',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.875rem',
              }}
            >
              <div style={{ fontSize: '2rem' }}>⚡</div>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                  No change requests yet
                </h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, maxWidth: '420px', lineHeight: 1.45 }}>
                  {isCompleted
                    ? 'No change requests were logged for this project.'
                    : 'When the client requests extra work outside the agreed deliverables, create a change request here to protect your scope and adjust compensation.'}
                </p>
              </div>
              {!isCompleted && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => setIsCRModalOpen(true)}
                >
                  + Create change request
                </button>
              )}
            </div>
          ) : (
            <div className="pd-cr-list">
              {crList.map((cr) => {
                const isClientInitiated = cr.requested_by === 'client';
                const isPendingReview = cr.status === 'pending_freelancer_review';
                const isRevisionRequested = cr.status === 'client_revision_requested';
                const negotiations = cr.negotiations || [];
                const isHistoryOpen = Boolean(expandedHistory[cr.id]);

                return (
                  <div key={cr.id} className="pd-cr-card">
                    {/* CR Header */}
                    <div className="pd-cr-header">
                      <div className="pd-cr-num-group">
                        <span className="pd-cr-num">
                          CR #{String(cr.request_number).padStart(3, '0')}
                        </span>
                        <Badge variant="neutral" size="sm">
                          {isClientInitiated ? 'Requested by Client' : 'Created by You'}
                        </Badge>
                      </div>

                      <div className="pd-cr-badges-wrap" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {cr.status === 'approved' && (
                          <Badge variant="success" size="sm">✓ Approved</Badge>
                        )}
                        {cr.status === 'declined' && (
                          <Badge variant="danger" size="sm">
                            ✕ Declined {cr.declined_by === 'freelancer' ? '(by You)' : '(by Client)'}
                          </Badge>
                        )}
                        {isPendingReview && (
                          <Badge variant="warning" size="sm">⏳ Awaiting Your Review</Badge>
                        )}
                        {isRevisionRequested && (
                          <Badge variant="warning" size="sm">💬 Client Requested Revision</Badge>
                        )}
                        {cr.status === 'sent' && (
                          <Badge variant="info" size="sm">⏳ Waiting for Client Approval</Badge>
                        )}
                      </div>
                    </div>

                    {/* Title & Description */}
                    {cr.title && <h3 className="pd-cr-title">{cr.title}</h3>}
                    <p className="pd-cr-desc">{cr.description}</p>

                    {/* Callout Notes */}
                    {cr.freelancer_message && (
                      <div className="pd-callout pd-callout-freelancer">
                        <span className="pd-callout-label">Your Proposal Note:</span>
                        <span>"{cr.freelancer_message}"</span>
                      </div>
                    )}

                    {cr.client_message && (
                      <div className="pd-callout pd-callout-client">
                        <span className="pd-callout-label">Client Feedback Note:</span>
                        <span>"{cr.client_message}"</span>
                      </div>
                    )}

                    {cr.status === 'declined' && cr.decline_reason && (
                      <div className="pd-callout pd-callout-decline">
                        <span className="pd-callout-label">Decline Reason:</span>
                        <span>"{cr.decline_reason}"</span>
                      </div>
                    )}

                    {/* Impact Strip */}
                    <div className="pd-cr-impact-strip">
                      <div className="pd-cr-impact-group">
                        <div className="pd-cr-impact-item">
                          <span className="pd-cr-impact-label">Price Impact:</span>
                          <span className="pd-cr-impact-price">
                            {isPendingReview
                              ? 'Awaiting your quote'
                              : cr.additional_price > 0
                              ? `+${sym}${Number(cr.additional_price).toLocaleString()}`
                              : 'Included at no extra cost'}
                          </span>
                        </div>

                        <div className="pd-cr-impact-item">
                          <span className="pd-cr-impact-label">Timeline Impact:</span>
                          <span className="pd-cr-impact-days">
                            {cr.additional_days > 0
                              ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}`
                              : '+0 days'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <AttachmentButton
                          projectId={project.id}
                          entityType="change_request"
                          entityId={cr.id}
                          label="Attach files"
                          variant="compact"
                        />
                        <a
                          href={`/change-request/${cr.share_token}`}
                          target="_blank"
                          rel="noreferrer"
                          className="pd-cr-preview-link"
                        >
                          <span>Preview Client View</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>

                    {/* Action Buttons for Freelancer */}
                    {(isPendingReview || isRevisionRequested) && (
                      <div className="pd-cr-actions">
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          onClick={() => setQuoteCR(cr)}
                        >
                          <Check size={14} />
                          <span>{isRevisionRequested ? 'Revise Quote' : 'Review & Quote'}</span>
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-danger ds-btn-sm"
                          onClick={() => setDeclineCR(cr)}
                        >
                          <X size={14} />
                          <span>Decline Request</span>
                        </button>
                      </div>
                    )}

                    {/* Negotiation History */}
                    {negotiations.length > 0 && (
                      <div style={{ marginTop: '0.25rem' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistory((prev) => ({ ...prev, [cr.id]: !prev[cr.id] }))
                          }
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--ds-text-secondary)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                          }}
                        >
                          <span>{isHistoryOpen ? '▼ Hide History' : `▶ View History (${negotiations.length})`}</span>
                        </button>

                        {isHistoryOpen && (
                          <div className="pd-cr-timeline" style={{ marginTop: '0.5rem' }}>
                            {negotiations.map((neg, idx) => {
                              const dateStr = new Date(neg.created_at).toLocaleString();
                              return (
                                <div key={neg.id || idx} className="pd-cr-timeline-step">
                                  <div className="pd-cr-timeline-dot" />
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <strong style={{ color: 'var(--ds-text-primary)' }}>
                                        {neg.actor === 'client' ? 'Client' : 'You (Freelancer)'}
                                      </strong>
                                      <span style={{ color: 'var(--ds-text-muted)', fontSize: '0.6875rem' }}>
                                        {dateStr}
                                      </span>
                                    </div>
                                    <div style={{ color: 'var(--ds-text-secondary)' }}>
                                      {neg.action === 'client_requested' && 'Submitted change request'}
                                      {neg.action === 'freelancer_proposed' &&
                                        `Proposed +${sym}${Number(neg.proposed_price).toLocaleString()} • +${neg.proposed_days} days`}
                                      {neg.action === 'client_revision_requested' && 'Requested proposal revision'}
                                    </div>
                                    {neg.message && (
                                      <p style={{ color: 'var(--ds-text-primary)', fontStyle: 'italic', margin: '2px 0 0' }}>
                                        "{neg.message}"
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      )}

      {/* TAB D: ACTIVITY (FULL CHRONOLOGICAL ACTIVITY TIMELINE) */}
      {activeTab === 'activity' && (
        <div className="pd-panel-card">
          <div className="pd-panel-header">
            <div className="pd-panel-title-wrap">
              <h2 className="pd-panel-title">
                <Activity size={18} color="var(--ds-emerald)" />
                Project Activity Timeline
              </h2>
              <span className="dash-col-badge">{activities.length}</span>
            </div>
          </div>

          {activities.length === 0 ? (
            <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-muted)', margin: 0, textAlign: 'center', padding: '2rem 0' }}>
              No recorded activity events for this project yet.
            </p>
          ) : (
            <div className="pd-activity-timeline">
              {activities.map((act) => {
                const clientName = project.client_name;
                const isNegative =
                  act.event_type === 'scope_declined' ||
                  act.event_type === 'change_request_declined';
                const isWarning =
                  act.event_type === 'change_request_revision_requested' ||
                  act.event_type === 'change_request_created';

                return (
                  <div key={act.id} className="pd-activity-item">
                    <span
                      className={`pd-activity-dot ${
                        isNegative ? 'is-rose' : isWarning ? 'is-amber' : ''
                      }`}
                    />
                    <div className="pd-activity-content">
                      <p className="pd-activity-desc">
                        {act.event_type === 'project_created' && `Project created for ${clientName}`}
                        {act.event_type === 'scope_sent' &&
                          (act.metadata?.action === 'scope_revised_and_resent'
                            ? `Scope revised and resent to ${clientName}`
                            : `Scope document generated for ${clientName}`)}
                        {act.event_type === 'scope_updated' && 'Scope details updated'}
                        {act.event_type === 'scope_approved' &&
                          `Scope formally approved by ${clientName}`}
                        {act.event_type === 'scope_declined' && (
                          <span style={{ color: 'var(--ds-rose)' }}>
                            Scope declined by {clientName}
                          </span>
                        )}
                        {act.event_type === 'project_completed' &&
                          '✓ Project marked as completed'}
                        {act.event_type === 'change_request_created' &&
                          `Change Request #${act.metadata?.request_number || ''} submitted`}
                        {act.event_type === 'change_request_quoted' &&
                          `Quote sent for Change Request #${act.metadata?.request_number || ''} (+${sym}${act.metadata?.additional_price || ''})`}
                        {act.event_type === 'change_request_revised' &&
                          `Revised quote sent for Change Request #${act.metadata?.request_number || ''}`}
                        {act.event_type === 'change_request_revision_requested' &&
                          `Client requested revision on CR #${act.metadata?.request_number || ''}`}
                        {act.event_type === 'change_request_approved' &&
                          `Change Request #${act.metadata?.request_number || ''} approved`}
                        {act.event_type === 'change_request_declined' &&
                          `Change Request #${act.metadata?.request_number || ''} declined`}
                      </p>
                      <span className="pd-activity-time">
                        {formatRelativeTime(act.created_at)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </section>

      {/* MODALS */}
      {/* 1. Complete Project Modal */}
      <CompleteProjectModal
        isOpen={isCompleteOpen}
        onClose={() => setIsCompleteOpen(false)}
        onConfirm={async () => {
          await handleCompleteProject();
          handleSyncSuccess('project_completed');
        }}
        projectName={project.project_name}
        loading={completingProject}
      />

      {/* 2. Create Change Request Modal */}
      <CreateChangeRequestModal
        isOpen={isCRModalOpen}
        onClose={() => setIsCRModalOpen(false)}
        projectId={project.id}
        currency={project.currency}
        onSuccess={() => handleSyncSuccess('freelancer_cr_created')}
      />

      {/* 3. Freelancer Quote / Revise Proposal Modal */}
      <FreelanceQuoteCRModal
        isOpen={!!quoteCR}
        onClose={() => setQuoteCR(null)}
        projectId={project.id}
        cr={quoteCR}
        currency={project.currency}
        onSuccess={() => handleSyncSuccess('freelancer_quoted_cr')}
      />

      {/* 4. Freelancer Decline Modal */}
      <FreelanceDeclineCRModal
        isOpen={!!declineCR}
        onClose={() => setDeclineCR(null)}
        projectId={project.id}
        cr={declineCR}
        onSuccess={() => handleSyncSuccess('freelancer_declined_cr')}
      />

      {/* 5. Revise Scope Modal */}
      <ReviseScopeModal
        isOpen={isReviseOpen && canEditScope}
        onClose={() => setIsReviseOpen(false)}
        project={project}
        onSuccess={() => handleSyncSuccess('scope_revised')}
      />

      {/* 6. Send for Review Communication Modal */}
      <SendForReviewModal
        isOpen={isSendReviewOpen}
        onClose={() => setIsSendReviewOpen(false)}
        projectName={project.project_name}
        clientName={reviewClientData?.name || project.client_name}
        clientEmail={reviewClientData?.email || project.client_email}
        clientWhatsapp={reviewClientData?.whatsapp}
        shareToken={project.share_token}
        channelStatus={reviewChannelStatus}
      />
    </div>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div style={{ padding: '4rem 1rem', textAlign: 'center', color: 'var(--ds-text-muted)' }}>
          Loading project details...
        </div>
      }
    >
      <ProjectDetailContent id={id} />
    </Suspense>
  );
}
