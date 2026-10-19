'use client';

import React, { useEffect, useState, use, useCallback } from 'react';
import Image from 'next/image';
import { RefreshButton } from '@/components/RefreshButton';
import { ClientRevisionModal } from '@/components/client-workspace/ClientRevisionModal';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { addDaysToDateString, formatDateDisplay } from '@/lib/date';
import { Button, Badge } from '@/components/ui';
import { VerqioWordmark } from '@/components/Logo';
import { PageTitle } from '@/components/PageTitle';
import { PublicWorkspaceSkeleton } from '@/components/skeletons/PublicWorkspaceSkeleton';

interface CRNegotiation {
  id: string;
  actor: 'client' | 'freelancer';
  action: string;
  proposed_price: number;
  proposed_days: number;
  message?: string;
  created_at: string;
}

interface PublicCRData {
  id: string;
  project_id?: string;
  project_share_token?: string;
  share_token?: string;
  request_number: number;
  title: string;
  description: string;
  additional_price: number;
  additional_days: number;
  status: 'draft' | 'pending_freelancer_review' | 'sent' | 'client_revision_requested' | 'approved' | 'declined' | 'cancelled';
  requested_by?: 'freelancer' | 'client';
  declined_by?: 'freelancer' | 'client';
  decline_reason?: string;
  freelancer_message?: string;
  client_message?: string;
  approved_at?: string;
  project_name: string;
  client_name: string;
  freelancer_name: string;
  currency: string;
  deadline?: string | null;
  original_price: number;
  baseline_price: number;
  new_total_price: number;
  negotiations?: CRNegotiation[];
}

import { broadcastSync, REALTIME_SYNC_EVENT } from '@/lib/realtime/sync';
import type { RealtimeChannel } from '@supabase/supabase-js';

export default function PublicChangeRequestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { showToast } = useToast();

  const [cr, setCr] = useState<PublicCRData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [responding, setResponding] = useState(false);
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const channelRef = React.useRef<RealtimeChannel | null>(null);

  const fetchCR = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const res = await fetch(`/api/public/change-request/${token}`);
        if (!res.ok) throw new Error('Change request not found');
        const data = await res.json();
        setCr(data.change_request);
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

  useEffect(() => {
    fetchCR(true);
  }, [fetchCR]);

  useEffect(() => {
    const supabase = createClient();
    const projectId = cr?.project_id;
    const syncChannelName = projectId ? `project:sync:${projectId}` : `cr:sync:${token}`;

    const channel = supabase
      .channel(syncChannelName, {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: REALTIME_SYNC_EVENT }, (payload) => {
        if (process.env.NODE_ENV === 'development') {
          console.log('[Realtime] Public CR page received sync broadcast:', payload);
        }
        fetchCR(false);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'change_requests',
          filter: `share_token=eq.${token}`,
        },
        (payload) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[Realtime] Public CR page postgres_changes on change_requests:', payload);
          }
          fetchCR(false);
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
            console.log('[Realtime] Public CR page postgres_changes on negotiations:', payload);
          }
          fetchCR(false);
        }
      )
      .subscribe((status) => {
        if (process.env.NODE_ENV === 'development') {
          console.log('[Realtime] Public CR page subscription status:', status);
        }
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
  }, [token, cr?.project_id, fetchCR]);

  const handleSyncSuccess = useCallback((action: string) => {
    broadcastSync(channelRef.current, {
      projectId: cr?.project_id,
      token,
      action,
      actor: 'client',
    });
    fetchCR(false);
  }, [cr?.project_id, token, fetchCR]);

  const handleRespond = async (action: 'approve' | 'decline') => {
    try {
      setResponding(true);
      const res = await fetch(`/api/public/change-request/${token}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          client_name: cr?.client_name || 'Client',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit response');
      }

      showToast(
        action === 'approve'
          ? 'Change request approved! The project total has been updated.'
          : 'Change request declined.',
        'success'
      );

      handleSyncSuccess(action === 'approve' ? 'client_cr_approved' : 'client_cr_declined');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setResponding(false);
    }
  };

  if (loading) {
    return <PublicWorkspaceSkeleton type="cr" />;
  }

  if (!cr) {
    return (
      <div className="client-page-wrapper" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <div className="client-scope-card" style={{ maxWidth: '480px' }}>
          <h2>Change Request not found</h2>
          <p className="text-secondary mt-2">
            This change request link may have expired or is invalid. Please contact the freelancer.
          </p>
        </div>
      </div>
    );
  }

  const currencyConfig = SUPPORTED_CURRENCIES[cr.currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;
  const negotiations = cr.negotiations || [];

  return (
    <div className="client-page-wrapper">
      <PageTitle title="Review Change Request" />
      <div className="client-container">
        {/* BRAND HEADER */}
        <div className="ds-workspace-header" style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <div className="ds-brand-logo" style={{ justifyContent: 'center' }} aria-label="Verqio">
            <VerqioWordmark height={24} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', marginTop: '0.375rem' }}>
            <span className="ds-workspace-overline" style={{ margin: 0 }}>FORMAL CHANGE REQUEST</span>
            {isLive && (
              <span className="ds-live-pill" title="Realtime updates active">
                <span className="ds-live-dot"></span> Live
              </span>
            )}
          </div>
        </div>

        {/* CHANGE REQUEST CARD */}
        <div className="client-scope-card">
          {/* HEADER STRIP */}
          <div className="csc-header-layout">
            <div className="csc-header-main">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span className="change-num" style={{ fontSize: '0.875rem' }}>
                  CHANGE REQUEST #{String(cr.request_number).padStart(3, '0')}
                </span>
                <span className="badge badge-subtle" style={{ fontSize: '0.75rem' }}>
                  {cr.requested_by === 'client' ? 'Requested by You' : 'Proposed by Freelancer'}
                </span>
                {cr.status === 'approved' && <span className="badge badge-approved">✓ Approved</span>}
                {cr.status === 'declined' && (
                  <span className="badge badge-danger">
                    ✕ Declined {cr.declined_by === 'freelancer' ? '(by Freelancer)' : '(by You)'}
                  </span>
                )}
                {cr.status === 'pending_freelancer_review' && (
                  <span className="badge badge-warning">⏳ Awaiting Freelancer Review</span>
                )}
                {cr.status === 'sent' && (
                  <span className="badge badge-warning">⏳ Awaiting Your Decision</span>
                )}
                {cr.status === 'client_revision_requested' && (
                  <span className="badge badge-info" style={{ background: 'var(--ds-sky-subtle, rgba(14, 165, 233, 0.12))', color: 'var(--ds-sky, #0EA5E9)', border: '1px solid var(--ds-sky-border, rgba(14, 165, 233, 0.28))' }}>
                    ↻ Revision Requested
                  </span>
                )}
                <RefreshButton
                  onRefresh={() => fetchCR(false)}
                  refreshing={refreshing}
                  label="Refresh"
                />
              </div>
              <h1 className="csc-project-title mt-2">
                {cr.title && cr.title !== 'Change Request' && !cr.title.startsWith('Change Request #')
                  ? cr.title
                  : `Change Request #${String(cr.request_number).padStart(3, '0')}`}
              </h1>
              <p className="csc-meta mb-0">
                Project: <strong>{cr.project_name}</strong> &bull; Client: <strong>{cr.client_name}</strong> &bull; Freelancer: <strong>{cr.freelancer_name}</strong>
              </p>
            </div>

            <div className="csc-cost-highlight-card">
              <span className="csc-price-label">
                {cr.status === 'pending_freelancer_review' ? 'PROPOSED COST' : 'ADDITIONAL COST'}
              </span>
              <div className="csc-price-val text-accent">
                {cr.status === 'pending_freelancer_review'
                  ? 'Awaiting quote'
                  : `+${sym}${Number(cr.additional_price).toLocaleString()}`}
              </div>
              {cr.status !== 'pending_freelancer_review' && (
                <div className="csc-timeline-subtext">
                  Timeline Impact: <strong>{cr.additional_days > 0 ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}` : '+0 days'}</strong>
                </div>
              )}
            </div>
          </div>

          {/* STATUS BANNERS */}
          {cr.status === 'approved' && (
            <div className="approved-banner mt-3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <div>
                <strong>Change Request Approved</strong>
                <div className="banner-sub">
                  Approved on {new Date(cr.approved_at || Date.now()).toLocaleString()}. New project total: {sym}{Number(cr.new_total_price).toLocaleString()}
                </div>
              </div>
            </div>
          )}

          {cr.status === 'declined' && (
            <div className="declined-banner mt-3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
              <div>
                <strong>Change Request Declined {cr.declined_by === 'freelancer' ? '(by Freelancer)' : '(by You)'}</strong>
                <div className="banner-sub">
                  {cr.decline_reason ? `Reason: "${cr.decline_reason}"` : 'The original scope and baseline budget remain unchanged.'}
                </div>
              </div>
            </div>
          )}

          {cr.status === 'client_revision_requested' && (
            <div style={{ background: 'var(--ds-sky-subtle, rgba(14, 165, 233, 0.12))', border: '1px solid var(--ds-sky-border, rgba(14, 165, 233, 0.28))', borderRadius: 'var(--radius-md)', padding: '0.875rem 1.125rem', marginTop: '1rem' }}>
              <strong style={{ color: 'var(--ds-sky, #0EA5E9)' }}>↻ Revision Requested</strong>
              <p className="text-sm mt-1" style={{ color: 'var(--ds-text-primary, #F8FAFC)', margin: 0 }}>
                You requested a revision: "{cr.client_message || 'Adjustment requested'}". Waiting for freelancer proposal.
              </p>
            </div>
          )}

          {/* REQUESTED CHANGE (PROMINENT & AUTHORITATIVE DESCRIPTION) */}
          <div className="csc-section mt-4">
            <h4 style={{ color: 'var(--text-primary)', fontSize: '0.875rem', letterSpacing: '0.05em' }}>
              REQUESTED CHANGE
            </h4>
            <div className="cr-description-box">
              {cr.description || 'No description provided.'}
            </div>
          </div>

          {/* IMPACT & METRICS STRIP */}
          <div className="cr-metrics-grid">
            <div className="cr-metric-card">
              <span className="cr-metric-label">Additional Cost</span>
              <span className="cr-metric-value text-accent">
                +{sym}{Number(cr.additional_price).toLocaleString()}
              </span>
            </div>
            <div className="cr-metric-card">
              <span className="cr-metric-label">Timeline Impact</span>
              <span className="cr-metric-value">
                {cr.additional_days > 0 ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}` : '0 days'}
              </span>
              {cr.additional_days > 0 && cr.deadline && cr.status === 'sent' && (
                <span className="text-xs text-muted" style={{ display: 'block', marginTop: '0.25rem' }}>
                  {formatDateDisplay(cr.deadline)} → <strong style={{ color: 'var(--color-primary)' }}>{formatDateDisplay(addDaysToDateString(cr.deadline, cr.additional_days))}</strong>
                </span>
              )}
            </div>
            <div className="cr-metric-card">
              <span className="cr-metric-label">Status</span>
              <span className="cr-metric-value" style={{ fontSize: '1.0625rem' }}>
                {cr.status === 'sent' && '⏳ Awaiting Decision'}
                {cr.status === 'pending_freelancer_review' && '⏳ Awaiting Freelancer Review'}
                {cr.status === 'client_revision_requested' && '↻ Revision Requested'}
                {cr.status === 'approved' && '✓ Approved'}
                {cr.status === 'declined' && '✕ Declined'}
                {cr.status === 'cancelled' && 'Cancelled'}
              </span>
            </div>
          </div>

          {/* PRICING BREAKDOWN */}
          <div className="csc-section">
            <h4 style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
              UPDATED PROJECT TOTAL IMPACT
            </h4>
            <div className="cr-pricing-table">
              <div className="cr-price-row">
                <span>Previous Agreed Baseline</span>
                <span>{sym}{Number(cr.baseline_price).toLocaleString()}</span>
              </div>
              <div className="cr-price-row highlight-add">
                <span>+ This Change Request</span>
                <span>+{sym}{Number(cr.additional_price).toLocaleString()}</span>
              </div>
              <div className="cr-price-row total">
                <span>New Total Project Value</span>
                <span>{sym}{Number(cr.new_total_price).toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* LEGAL NOTE */}
          <div className="csc-legal-note">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="12" />
            </svg>
            <span>
              By approving this change request, the project scope, total price, and estimated delivery timeline will be officially updated to reflect the new agreement.
            </span>
          </div>

          {/* CLIENT ACTION BAR */}
          {cr.status === 'sent' && (
            <div className="cl-cr-actions-row">
              <Button
                variant="primary"
                size="lg"
                onClick={() => handleRespond('approve')}
                disabled={responding}
                isLoading={responding}
                leftIcon={<span>✓</span>}
                className="cl-btn-approve-cr"
              >
                Approve Change (+{sym}{Number(cr.additional_price).toLocaleString()})
              </Button>
              <div className="cl-cr-sub-actions">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setIsRevisionOpen(true)}
                  disabled={responding}
                  leftIcon={<span>💬</span>}
                  className="cl-btn-revision-cr"
                >
                  Request Revision
                </Button>
                <Button
                  variant="outline-danger"
                  size="lg"
                  onClick={() => handleRespond('decline')}
                  disabled={responding}
                  leftIcon={<span>✕</span>}
                  className="cl-btn-decline-cr"
                >
                  Decline
                </Button>
              </div>
            </div>
          )}

          {cr.status !== 'sent' && (
            <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
              <Badge
                variant={cr.status === 'approved' ? 'success' : 'danger'}
                size="md"
              >
                {cr.status === 'approved'
                  ? '✓ Change Formally Signed'
                  : cr.status === 'client_revision_requested'
                    ? '↻ Waiting for Revised Proposal'
                    : '✕ Request Closed'}
              </Badge>
            </div>
          )}

          {/* NEGOTIATION HISTORY */}
          {negotiations.length > 0 && (
            <div className="cr-history-container mt-4 pt-3" style={{ borderTop: '1px dashed var(--border-color)' }}>
              <button
                type="button"
                className="btn-history-toggle"
                onClick={() => setShowHistory(!showHistory)}
              >
                <span>{showHistory ? '▼ Hide History' : `▶ View History (${negotiations.length})`}</span>
              </button>

              {showHistory && (
                <div className="cr-negotiation-timeline mt-2">
                  {negotiations.map((neg, idx) => {
                    const dateStr = new Date(neg.created_at).toLocaleString();
                    return (
                      <div key={neg.id || idx} className="cr-negotiation-step">
                        <div className="cr-neg-dot" />
                        <div className="cr-neg-body">
                          <div className="cr-neg-header">
                            <strong>
                              {neg.action === 'client_requested' && 'Client submitted request'}
                              {neg.action === 'freelancer_proposed' && `Freelancer proposed +${sym}${Number(neg.proposed_price).toLocaleString()} (+${neg.proposed_days} days)`}
                              {neg.action === 'client_revision_requested' && 'Client requested revision'}
                              {neg.action === 'freelancer_revised' && `Freelancer revised proposal (+${sym}${Number(neg.proposed_price).toLocaleString()} (+${neg.proposed_days} days)`}
                              {neg.action === 'client_approved' && 'Client approved proposal'}
                              {neg.action === 'client_declined' && 'Client declined proposal'}
                              {neg.action === 'freelancer_declined' && 'Freelancer declined request'}
                            </strong>
                            <span className="cr-neg-date">{dateStr}</span>
                          </div>
                          {neg.message && (
                            <p className="cr-neg-msg text-xs text-secondary mt-1">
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
      </div>

      {/* REVISION MODAL */}
      <ClientRevisionModal
        isOpen={isRevisionOpen}
        onClose={() => setIsRevisionOpen(false)}
        crToken={token}
        requestNumber={cr.request_number}
        onSuccess={() => handleSyncSuccess('client_revision_requested')}
      />
    </div>
  );
}
