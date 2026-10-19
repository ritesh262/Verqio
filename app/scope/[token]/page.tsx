'use client';

import React, { useEffect, useState, use, useCallback } from 'react';
import { ApproveScopeModal } from '@/components/ApproveScopeModal';
import { DeclineScopeModal } from '@/components/DeclineScopeModal';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { WorkspaceHeader } from '@/components/client-workspace/WorkspaceHeader';
import { WorkspaceTabs, WorkspaceTabType } from '@/components/client-workspace/WorkspaceTabs';
import { ScopeTabContent } from '@/components/client-workspace/ScopeTabContent';
import { ChangeRequestsTabContent, WorkspaceChangeRequest } from '@/components/client-workspace/ChangeRequestsTabContent';
import { ActivityTabContent, WorkspaceActivity } from '@/components/client-workspace/ActivityTabContent';
import { StartProjectModal } from '@/components/client-workspace/StartProjectModal';
import { broadcastSync, REALTIME_SYNC_EVENT } from '@/lib/realtime/sync';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { PageTitle } from '@/components/PageTitle';
import { PublicWorkspaceSkeleton } from '@/components/skeletons/PublicWorkspaceSkeleton';

interface PublicScopeData {
  id?: string;
  freelancer_id?: string;
  project_name: string;
  client_name: string;
  client_email?: string;
  client_phone?: string | null;
  freelancer_name: string;
  freelancer_email?: string;
  currency: string;
  price: number;
  total_value: number;
  approved_changes_total: number;
  deadline?: string;
  status: string;
  scope_status: string;
  revision_rounds: number;
  revision_requests_used?: number;
  priority?: string;
  additional_rate: number;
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
  change_requests?: WorkspaceChangeRequest[];
  activities?: WorkspaceActivity[];
}

export default function PublicScopePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { showToast } = useToast();

  const [scope, setScope] = useState<PublicScopeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTabType>('scope');
  const [isLive, setIsLive] = useState(false);

  // Modals state
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isDeclineOpen, setIsDeclineOpen] = useState(false);
  const [isStartProjectOpen, setIsStartProjectOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const channelRef = React.useRef<RealtimeChannel | null>(null);

  // Authoritative data fetcher (side-effect free)
  const fetchScope = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const res = await fetch(`/api/public/scope/${token}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          throw new Error(errData?.error || 'Scope document not found');
        }
        const data = await res.json();
        const scopeData = data.scope || data.project;
        if (!scopeData) throw new Error('Scope document not found');
        setScope(scopeData);
        if (scopeData.decline_reason) {
          setFeedbackText(scopeData.decline_reason);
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
    [token, showToast]
  );

  // Initial fetch on mount or token change (data fetching ONLY, never creates activity)
  useEffect(() => {
    fetchScope(true);
  }, [fetchScope]);

  // Supabase Realtime subscription: sit idle until actual project/change-request events occur
  useEffect(() => {
    const supabase = createClient();
    const projectId = scope?.id;
    const syncChannelName = projectId ? `project:sync:${projectId}` : `scope:sync:${token}`;

    const channel = supabase
      .channel(syncChannelName, {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: REALTIME_SYNC_EVENT }, (payload) => {
        if (process.env.NODE_ENV === 'development') {
          console.log('[Realtime] Client received sync broadcast:', payload);
        }
        // Authoritative background refetch on peer event
        fetchScope(false);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects',
          filter: `share_token=eq.${token}`,
        },
        (payload) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[Realtime] Client postgres_changes on projects:', payload);
          }
          fetchScope(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'change_requests',
        },
        (payload) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[Realtime] Client postgres_changes on change_requests:', payload);
          }
          fetchScope(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'change_request_negotiations',
        },
        (payload) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[Realtime] Client postgres_changes on change_request_negotiations:', payload);
          }
          fetchScope(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'activity_events',
        },
        (payload) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[Realtime] Client postgres_changes on activity_events:', payload);
          }
          fetchScope(false);
        }
      )
      .subscribe((status) => {
        if (process.env.NODE_ENV === 'development') {
          console.log('[Realtime] Client subscription status:', status);
        }
        if (status === 'SUBSCRIBED') {
          setIsLive(true);
          broadcastSync(channel, {
            projectId: scope?.id,
            token,
            action: 'scope_opened',
            actor: 'client',
          });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsLive(false);
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [token, scope?.id, fetchScope]);

  const handleSyncSuccess = useCallback((action: string) => {
    broadcastSync(channelRef.current, {
      projectId: scope?.id,
      token,
      action,
      actor: 'client',
    });
    fetchScope(false);
  }, [scope?.id, token, fetchScope]);

  // Handle Decline Feedback Resubmission
  const handleUpdateFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) {
      showToast('Please enter what you would like changed.', 'error');
      return;
    }

    try {
      setSubmittingFeedback(true);
      const res = await fetch(`/api/public/scope/${token}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: feedbackText.trim(),
          client_name: scope?.client_name,
          client_email: scope?.client_email,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit requested changes');
      }

      showToast('Requested changes sent to the freelancer!', 'success');
      setScope((prev) =>
        prev
          ? {
            ...prev,
            scope_status: 'scope_declined',
            status: 'scope_declined',
            decline_reason: feedbackText.trim(),
            declined_at: data.declined_at,
          }
          : null
      );
      handleSyncSuccess('client_scope_feedback_updated');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  // Handle Change Request Approve/Decline from Change Requests tab
  const handleRespondCR = async (crToken: string, action: 'approve' | 'decline') => {
    try {
      const res = await fetch(`/api/public/change-request/${crToken}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          client_name: scope?.client_name || 'Client',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to respond to change request');
      }

      showToast(
        action === 'approve'
          ? 'Change request approved! Project total updated.'
          : 'Change request declined.',
        'success'
      );

      // Refresh workspace data and broadcast to freelancer
      handleSyncSuccess(action === 'approve' ? 'client_cr_approved' : 'client_cr_declined');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return <PublicWorkspaceSkeleton type="scope" />;
  }

  if (!scope) {
    return (
      <div className="client-page-wrapper" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <div className="client-scope-card" style={{ maxWidth: '480px' }}>
          <h2>Workspace not found</h2>
          <p className="text-secondary mt-2">
            This project link may have expired or is invalid. Please contact the freelancer for an updated link.
          </p>
        </div>
      </div>
    );
  }

  const currencyConfig = SUPPORTED_CURRENCIES[scope.currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;
  const isApproved = scope.scope_status === 'scope_approved';
  const isDeclined = scope.scope_status === 'scope_declined';
  const isCompleted = scope.status === 'completed';

  const changeRequests = scope.change_requests || [];
  const activities = scope.activities || [];

  // Identify if any change requests require client decision
  const pendingDecisionCR = changeRequests.find((cr) => cr.status === 'sent');

  return (
    <div className="client-page-wrapper">
      <PageTitle title="Review Project Plan" />
      <div className="client-container">
        {/* WORKSPACE HEADER */}
        <WorkspaceHeader
          projectName={scope.project_name}
          clientName={scope.client_name}
          freelancerName={scope.freelancer_name}
          status={scope.status}
          scopeStatus={scope.scope_status}
          price={scope.price}
          totalValue={scope.total_value}
          currencySymbol={sym}
          deadline={scope.deadline}
          revisionRounds={scope.revision_rounds}
          revisionRequestsUsed={scope.revision_requests_used || 0}
        />

        {/* PROMINENT TOP ACTION / STATUS BANNER */}
        {!isCompleted && !isApproved && !isDeclined && (
          <div className="cl-pending-action-banner cl-banner-action-required">
            <div className="cl-action-banner-content">
              <div className="cl-action-banner-badge">ACTION REQUIRED</div>
              <h3 className="cl-action-banner-title">Review and approve the project plan</h3>
              <p className="cl-action-banner-desc">
                Please review the deliverables, timeline, and project boundaries below. Once confirmed, this project plan becomes the agreed project baseline.
              </p>
            </div>
            <div className="cl-action-banner-buttons">
              <button
                type="button"
                className="cl-btn-action-primary"
                onClick={() => {
                  setActiveTab('scope');
                  setIsApproveOpen(true);
                }}
              >
                Approve Project Plan
              </button>
              {(scope.revision_requests_used || 0) < (scope.revision_rounds || 2) ? (
                <button
                  type="button"
                  className="cl-btn-action-secondary"
                  onClick={() => {
                    setActiveTab('scope');
                    setIsDeclineOpen(true);
                  }}
                >
                  Request Changes
                </button>
              ) : (
                <button
                  type="button"
                  className="cl-btn-action-secondary"
                  onClick={() => setActiveTab('changes')}
                  title="Revision limit reached. Submit a Change Request."
                >
                  Change Requests
                </button>
              )}
            </div>
          </div>
        )}

        {!isCompleted && isApproved && pendingDecisionCR && (
          <div className="cl-pending-action-banner cl-banner-action-required">
            <div className="cl-action-banner-content">
              <div className="cl-action-banner-badge">ACTION REQUIRED</div>
              <h3 className="cl-action-banner-title">
                Change Request #{String(pendingDecisionCR.request_number).padStart(3, '0')} awaiting your decision
              </h3>
              <p className="cl-action-banner-desc">
                The freelancer has submitted a quote (+{sym}{Number(pendingDecisionCR.additional_price).toLocaleString()}
                {pendingDecisionCR.additional_days > 0 ? `, +${pendingDecisionCR.additional_days} days` : ''}) for your review.
              </p>
            </div>
            <div className="cl-action-banner-buttons">
              <button
                type="button"
                className="cl-btn-action-primary"
                onClick={() => setActiveTab('changes')}
              >
                Review Change Request
              </button>
            </div>
          </div>
        )}

        {!isCompleted && isDeclined && (
          <div className="cl-pending-action-banner cl-banner-changes-requested">
            <div className="cl-action-banner-content">
              <div className="cl-action-banner-badge" style={{ background: 'rgba(239, 68, 68, 0.18)', color: '#F87171' }}>
                CHANGES REQUESTED
              </div>
              <h3 className="cl-action-banner-title">Revision request submitted to freelancer</h3>
              <p className="cl-action-banner-desc">
                You requested changes to the project plan. The freelancer has been notified and will revise the proposal.
              </p>
            </div>
            <div className="cl-action-banner-buttons">
              <button
                type="button"
                className="cl-btn-action-secondary"
                onClick={() => setActiveTab('scope')}
              >
                View Feedback
              </button>
            </div>
          </div>
        )}

        {!isCompleted && isApproved && !pendingDecisionCR && (
          <div className="cl-pending-action-banner cl-banner-all-caught-up">
            <div className="cl-action-banner-content">
              <div className="cl-action-banner-badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34D399' }}>
                STATUS
              </div>
              <h3 className="cl-action-banner-title">You're all caught up</h3>
              <p className="cl-action-banner-desc">
                Agreed project plan is locked and active. Deliverables are proceeding as agreed.
              </p>
            </div>
          </div>
        )}

        {isCompleted && (
          <div className="cl-pending-action-banner cl-banner-all-caught-up">
            <div className="cl-action-banner-content">
              <div className="cl-action-banner-badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34D399' }}>
                PROJECT COMPLETED
              </div>
              <h3 className="cl-action-banner-title">All deliverables finalized</h3>
              <p className="cl-action-banner-desc">
                This project has been completed.
              </p>
            </div>
          </div>
        )}

        {/* WORKSPACE NAVIGATION TABS */}
        <WorkspaceTabs
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          crCount={changeRequests.length}
          pendingCrCount={changeRequests.filter((cr) => cr.status === 'sent').length}
          activityCount={activities.length}
        />

        {/* MAIN PANEL CONTENT (TABBED) */}
        <div className="cl-workspace-content">
          {/* TAB 1: SCOPE */}
          {activeTab === 'scope' && (
            <ScopeTabContent
              scope={scope}
              sym={sym}
              isApproved={isApproved}
              isDeclined={isDeclined}
              isCompleted={isCompleted}
              onOpenApprove={() => setIsApproveOpen(true)}
              onOpenDecline={() => setIsDeclineOpen(true)}
              onNavigateToCR={() => setActiveTab('changes')}
              feedbackText={feedbackText}
              setFeedbackText={setFeedbackText}
              onSubmitFeedback={handleUpdateFeedback}
              submittingFeedback={submittingFeedback}
            />
          )}

          {/* TAB 2: CHANGE REQUESTS */}
          {activeTab === 'changes' && (
            <ChangeRequestsTabContent
              changeRequests={changeRequests}
              sym={sym}
              isScopeApproved={isApproved}
              isDeclined={isDeclined}
              isCompleted={isCompleted}
              deadline={scope.deadline}
              token={token}
              onRespondCR={handleRespondCR}
              onRefresh={() => handleSyncSuccess('client_cr_updated')}
            />
          )}

          {/* TAB 3: ACTIVITY */}
          {activeTab === 'activity' && (
            <ActivityTabContent
              activities={activities}
              sym={sym}
            />
          )}
        </div>
      </div>

      {/* APPROVE SCOPE MODAL */}
      <ApproveScopeModal
        isOpen={isApproveOpen}
        onClose={() => setIsApproveOpen(false)}
        token={token}
        defaultClientName={scope.client_name}
        defaultClientEmail={scope.client_email}
        defaultClientPhone={scope.client_phone || ''}
        onApproved={(approvedAt, name, email, phone) => {
          setScope((prev) =>
            prev
              ? {
                ...prev,
                scope_status: 'scope_approved',
                status: 'scope_approved',
                approved_at: approvedAt,
                approved_by_name: name,
                client_name: name || prev.client_name,
                client_email: email || prev.client_email,
                client_phone: phone || prev.client_phone,
              }
              : null
          );
          handleSyncSuccess('scope_approved');
        }}
      />

      {/* DECLINE SCOPE MODAL */}
      <DeclineScopeModal
        isOpen={isDeclineOpen}
        onClose={() => setIsDeclineOpen(false)}
        token={token}
        defaultClientName={scope.client_name}
        defaultClientEmail={scope.client_email}
        revisionRounds={scope.revision_rounds}
        revisionRequestsUsed={scope.revision_requests_used || 0}
        onDeclined={(declinedAt, reason, name) => {
          setScope((prev) =>
            prev
              ? {
                ...prev,
                scope_status: 'scope_declined',
                status: 'scope_declined',
                declined_at: declinedAt,
                declined_by_name: name,
                decline_reason: reason,
                revision_requests_used: (prev.revision_requests_used || 0) + 1,
              }
              : null
          );
          setFeedbackText(reason);
          handleSyncSuccess('scope_declined');
        }}
      />

      {/* START NEW PROJECT MODAL */}
      {scope.freelancer_id && (
        <StartProjectModal
          isOpen={isStartProjectOpen}
          onClose={() => setIsStartProjectOpen(false)}
          freelancerId={scope.freelancer_id}
          defaultClientName={scope.client_name}
          defaultClientEmail={scope.client_email}
          onSuccess={() => {
            showToast('Project proposal submitted to freelancer!', 'success');
          }}
        />
      )}
    </div>
  );
}
