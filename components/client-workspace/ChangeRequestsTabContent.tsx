'use client';

import React, { useState } from 'react';
import { ClientCreateCRModal } from '@/components/client-workspace/ClientCreateCRModal';
import { ClientRevisionModal } from '@/components/client-workspace/ClientRevisionModal';
import { Button, Badge, Card } from '@/components/ui';
import { addDaysToDateString, formatDateDisplay } from '@/lib/date';

export interface CRNegotiation {
  id: string;
  change_request_id: string;
  actor: 'client' | 'freelancer';
  action: 'client_requested' | 'freelancer_proposed' | 'freelancer_declined' | 'client_revision_requested' | 'freelancer_revised' | 'client_approved' | 'client_declined';
  proposed_price: number;
  proposed_days: number;
  message?: string;
  created_at: string;
}

export interface WorkspaceChangeRequest {
  id: string;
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
  share_token: string;
  approved_at?: string;
  created_at?: string;
  negotiations?: CRNegotiation[];
}

interface ChangeRequestsTabContentProps {
  changeRequests: WorkspaceChangeRequest[];
  sym: string;
  isScopeApproved: boolean;
  isDeclined?: boolean;
  isCompleted: boolean;
  deadline?: string;
  token: string;
  onRespondCR: (crToken: string, action: 'approve' | 'decline') => Promise<void>;
  onRefresh: () => void;
}

export function ChangeRequestsTabContent({
  changeRequests,
  sym,
  isScopeApproved,
  isDeclined = false,
  isCompleted,
  deadline,
  token,
  onRespondCR,
  onRefresh,
}: ChangeRequestsTabContentProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [revisionCR, setRevisionCR] = useState<WorkspaceChangeRequest | null>(null);
  const [respondingToken, setRespondingToken] = useState<string | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  const handleAction = async (crToken: string, action: 'approve' | 'decline') => {
    try {
      setRespondingToken(crToken);
      await onRespondCR(crToken, action);
    } finally {
      setRespondingToken(null);
    }
  };

  const toggleHistory = (crId: string) => {
    setExpandedHistory((prev) => ({ ...prev, [crId]: !prev[crId] }));
  };

  const approvedSum = changeRequests
    .filter((cr) => cr.status === 'approved')
    .reduce((sum, cr) => sum + Number(cr.additional_price || 0), 0);

  const canRequestChange = !isCompleted && !isDeclined;

  return (
    <div className="cl-workspace-tab-panel">
      {/* TAB HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
            Change Requests
          </h3>
          <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
            Formal additions and variations to the original baseline scope.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {approvedSum > 0 && (
            <div className="cl-cr-impact-box">
              <span className="cl-cr-impact-label">Approved Additions:</span>
              <strong className="cl-cr-impact-val">+{sym}{approvedSum.toLocaleString()}</strong>
            </div>
          )}
          {canRequestChange && (
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsCreateOpen(true)}
              leftIcon={<span>+</span>}
            >
              Request a Change
            </Button>
          )}
        </div>
      </div>

      {changeRequests.length === 0 ? (
        <Card surface="elevated" padding="lg" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚡</div>
          <h4 style={{ color: 'var(--ds-text-primary)', margin: '0 0 0.5rem' }}>No change requests yet</h4>
          <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', maxWidth: '420px', margin: '0 auto 1.25rem' }}>
            All work is currently adhering to the agreed baseline scope agreement.
          </p>
          {canRequestChange && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              leftIcon={<span>+</span>}
            >
              Request a Change
            </Button>
          )}
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {changeRequests.map((cr) => {
            const isResponding = respondingToken === cr.share_token;
            const isClientInitiated = cr.requested_by === 'client';
            const negotiations = cr.negotiations || [];
            const showHistory = expandedHistory[cr.id];

            return (
              <div key={cr.id} className="cl-cr-card">
                {/* HEADER STRIP */}
                <div className="cl-cr-header">
                  <div className="cl-cr-header-left">
                    <span className="cl-cr-num">
                      CHANGE REQUEST #{String(cr.request_number).padStart(3, '0')}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {isClientInitiated ? 'Requested by You' : 'Proposed by Freelancer'}
                    </Badge>
                    {cr.status === 'approved' && <Badge variant="success" size="sm">✓ Approved</Badge>}
                    {cr.status === 'declined' && (
                      <Badge variant="danger" size="sm">
                        ✕ Declined {cr.declined_by === 'freelancer' ? '(by Freelancer)' : '(by You)'}
                      </Badge>
                    )}
                    {cr.status === 'pending_freelancer_review' && (
                      <Badge variant="warning" size="sm">⏳ Awaiting Freelancer Review</Badge>
                    )}
                    {cr.status === 'sent' && (
                      <Badge variant="warning" size="sm">⏳ Awaiting Your Decision</Badge>
                    )}
                    {cr.status === 'client_revision_requested' && (
                      <Badge variant="info" size="sm">↻ Revision Requested</Badge>
                    )}
                    {cr.status === 'draft' && <Badge variant="neutral" size="sm">Draft</Badge>}
                  </div>

                  <div className="cl-cr-impact-box">
                    <span className="cl-impact-price">
                      {cr.status === 'pending_freelancer_review'
                        ? 'Awaiting quote'
                        : `+${sym}${Number(cr.additional_price).toLocaleString()}`}
                    </span>
                    {cr.status !== 'pending_freelancer_review' && (
                      <>
                        <span className="cl-impact-dot">•</span>
                        <span className="cl-impact-time">
                          {cr.additional_days > 0 ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}` : '+0 days'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* DESCRIPTION */}
                <div style={{ marginTop: '0.75rem', minWidth: 0 }}>
                  <span className="cl-callout-label">
                    {isClientInitiated ? 'Your Requested Work' : 'Proposed Scope Change'}
                  </span>
                  <div className="cl-cr-desc">
                    {cr.description || 'No description provided.'}
                  </div>
                </div>

                {/* FREELANCER PROPOSAL BLOCK (WHEN SENT) */}
                {cr.status === 'sent' && (
                  <div className="cl-callout cl-callout-inner" style={{ marginTop: '0.875rem' }}>
                    <div className="cl-proposal-title-row">
                      <span className="cl-proposal-title">
                        ✓ Freelancer Proposal
                      </span>
                    </div>
                    <div className="cl-proposal-metrics">
                      <div className="cl-proposal-metric-item">
                        <span className="cl-proposal-metric-label">Additional Cost:</span>
                        <strong className="cl-proposal-metric-value cl-metric-price">
                          +{sym}{Number(cr.additional_price).toLocaleString()}
                        </strong>
                      </div>
                      <div className="cl-proposal-metric-item">
                        <span className="cl-proposal-metric-label">Timeline Impact:</span>
                        <strong className="cl-proposal-metric-value">
                          {cr.additional_days > 0 ? `+${cr.additional_days} days` : 'No added days'}
                        </strong>
                      </div>
                      {deadline && cr.additional_days > 0 && (
                        <div className="cl-proposal-metric-item">
                          <span className="cl-proposal-metric-label">New Target Deadline:</span>
                          <strong className="cl-proposal-metric-value">
                            {formatDateDisplay(addDaysToDateString(deadline, cr.additional_days))}
                          </strong>
                        </div>
                      )}
                    </div>

                    {cr.freelancer_message && (
                      <div className="cl-proposal-note-row">
                        <span className="cl-callout-label" style={{ fontWeight: 600 }}>Freelancer Note:</span>
                        <p className="cl-callout-text">"{cr.freelancer_message}"</p>
                      </div>
                    )}
                  </div>
                )}

                {/* CLIENT REVISION CALLOUT */}
                {cr.status === 'client_revision_requested' && cr.client_message && (
                  <div className="cl-callout cl-callout-sky">
                    <span className="cl-callout-label" style={{ color: 'var(--ds-sky)' }}>
                      Your Revision Request to Freelancer:
                    </span>
                    <p className="cl-callout-text">
                      "{cr.client_message}"
                    </p>
                  </div>
                )}

                {/* DECLINE REASON CALLOUT */}
                {cr.status === 'declined' && cr.decline_reason && (
                  <div className="cl-callout cl-callout-rose">
                    <span className="cl-callout-label" style={{ color: 'var(--ds-rose-light)' }}>
                      {cr.declined_by === 'freelancer' ? 'Freelancer Reason for Declining:' : 'Decline Reason:'}
                    </span>
                    <p className="cl-callout-text">
                      "{cr.decline_reason}"
                    </p>
                  </div>
                )}

                {/* TIMELINE IMPACT & STATUS INFO (FOR APPROVED/ARCHIVED) */}
                {cr.status !== 'sent' && cr.status !== 'pending_freelancer_review' && (
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', marginTop: '0.75rem' }}>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      <strong>Timeline Impact:</strong> {cr.additional_days > 0 ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}` : '0 days'}
                    </span>
                    {cr.approved_at && (
                      <span style={{ whiteSpace: 'nowrap' }}>
                        <strong>Approved on:</strong> {new Date(cr.approved_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}

                {/* ACTION BUTTONS (WHEN STATUS IS 'sent') */}
                {cr.status === 'sent' && (
                  <div className="cl-cr-actions-row" style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--ds-border-subtle)' }}>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => handleAction(cr.share_token, 'approve')}
                      disabled={isResponding}
                      isLoading={isResponding}
                      leftIcon={<span>✓</span>}
                      className="cl-btn-approve-cr"
                    >
                      Approve Change (+{sym}{Number(cr.additional_price).toLocaleString()})
                    </Button>
                    <div className="cl-cr-sub-actions">
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => setRevisionCR(cr)}
                        disabled={isResponding}
                        leftIcon={<span>💬</span>}
                      >
                        Request Revision
                      </Button>
                      <Button
                        variant="outline-danger"
                        size="md"
                        onClick={() => handleAction(cr.share_token, 'decline')}
                        disabled={isResponding}
                        leftIcon={<span>✕</span>}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                )}

                {/* NEGOTIATION HISTORY TOGGLE */}
                {negotiations.length > 0 && (
                  <div style={{ marginTop: '0.875rem', paddingTop: '0.625rem', borderTop: '1px dashed var(--ds-border-subtle)' }}>
                    <button
                      type="button"
                      style={{ background: 'transparent', border: 'none', color: 'var(--ds-text-muted)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      onClick={() => toggleHistory(cr.id)}
                    >
                      <span>{showHistory ? '▼ Hide Negotiation History' : `▶ View Negotiation History (${negotiations.length})`}</span>
                    </button>

                    {showHistory && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem', marginTop: '0.625rem' }}>
                        {negotiations.map((neg, idx) => {
                          const dateStr = new Date(neg.created_at).toLocaleString();

                          return (
                            <div key={neg.id || idx} style={{ display: 'flex', gap: '0.625rem', alignItems: 'flex-start', minWidth: 0 }}>
                              <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--ds-emerald)', marginTop: '6px', flexShrink: 0 }} />
                              <div style={{ flex: 1, minWidth: 0, background: 'var(--ds-bg-surface-inner)', border: '1px solid var(--ds-border-subtle)', borderRadius: 'var(--ds-radius-sm)', padding: '0.625rem 0.875rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--ds-text-secondary)', marginBottom: '0.25rem', flexWrap: 'wrap', gap: '0.25rem' }}>
                                  <strong style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                                    {neg.action === 'client_requested' && 'Client submitted request'}
                                    {neg.action === 'freelancer_proposed' && `Freelancer proposal (+${sym}${Number(neg.proposed_price).toLocaleString()} / +${neg.proposed_days} days)`}
                                    {neg.action === 'client_revision_requested' && 'Client requested revision'}
                                    {neg.action === 'freelancer_revised' && `Freelancer revised proposal (+${sym}${Number(neg.proposed_price).toLocaleString()} / +${neg.proposed_days} days)`}
                                    {neg.action === 'client_approved' && 'Client approved proposal'}
                                    {neg.action === 'client_declined' && 'Client declined proposal'}
                                    {neg.action === 'freelancer_declined' && 'Freelancer declined request'}
                                  </strong>
                                  <span style={{ color: 'var(--ds-text-muted)', flexShrink: 0 }}>{dateStr}</span>
                                </div>
                                {neg.message && (
                                  <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.25rem 0 0', fontStyle: 'italic', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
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

      {/* CLIENT CREATE CHANGE REQUEST MODAL */}
      <ClientCreateCRModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        token={token}
        onSuccess={onRefresh}
      />

      {/* CLIENT REQUEST REVISION MODAL */}
      {revisionCR && (
        <ClientRevisionModal
          isOpen={!!revisionCR}
          onClose={() => setRevisionCR(null)}
          crToken={revisionCR.share_token}
          requestNumber={revisionCR.request_number}
          onSuccess={onRefresh}
        />
      )}
    </div>
  );
}
