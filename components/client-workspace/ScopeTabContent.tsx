'use client';

import React from 'react';
import { Button, Card, Textarea } from '@/components/ui';

interface ScopeTabContentProps {
  scope: {
    project_name: string;
    client_name: string;
    client_email?: string;
    freelancer_name: string;
    freelancer_email?: string;
    currency: string;
    price: number;
    total_value: number;
    approved_changes_total?: number;
    deadline?: string;
    status: string;
    scope_status: string;
    revision_rounds: number;
    revision_requests_used?: number;
    additional_rate: number;
    approved_at?: string;
    approved_by_name?: string;
    declined_at?: string;
    declined_by_name?: string;
    decline_reason?: string;
    completed_at?: string;
    deliverables: string[];
    included: string[];
    excluded: string[];
  };
  sym: string;
  isApproved: boolean;
  isDeclined: boolean;
  isCompleted: boolean;
  onOpenApprove: () => void;
  onOpenDecline: () => void;
  onNavigateToCR?: () => void;
  feedbackText: string;
  setFeedbackText: (text: string) => void;
  onSubmitFeedback: (e: React.FormEvent) => void;
  submittingFeedback: boolean;
}

export function ScopeTabContent({
  scope,
  sym,
  isApproved,
  isDeclined,
  isCompleted,
  onOpenApprove,
  onOpenDecline,
  onNavigateToCR,
  feedbackText,
  setFeedbackText,
  onSubmitFeedback,
  submittingFeedback,
}: ScopeTabContentProps) {
  const isAwaitingApproval = !isApproved && !isDeclined && !isCompleted;
  const revisionRounds = scope.revision_rounds || 2;
  const revisionUsed = scope.revision_requests_used || 0;
  const revisionRemaining = Math.max(0, revisionRounds - revisionUsed);
  const isLimitReached = revisionUsed >= revisionRounds;

  return (
    <div className="cl-scope-panel">
      {/* 1. STATE BANNERS */}
      {isCompleted && (
        <div className="cl-banner cl-banner-success">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <div>
            <div className="cl-banner-title">Project Completed</div>
            <div className="cl-banner-desc">
              Finished on {scope.completed_at ? new Date(scope.completed_at).toLocaleDateString() : 'N/A'}. All agreed deliverables have been finalized.
            </div>
          </div>
        </div>
      )}

      {!isCompleted && isApproved && (
        <div className="cl-banner cl-banner-success">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <div>
            <div className="cl-banner-title">Scope Formally Approved</div>
            <div className="cl-banner-desc">
              Approved on {new Date(scope.approved_at || Date.now()).toLocaleDateString()} by {scope.approved_by_name || scope.client_name}. Baseline deliverables and pricing are locked.
            </div>
          </div>
        </div>
      )}

      {!isCompleted && isDeclined && (
        <div className="cl-banner cl-banner-danger">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <div>
            <div className="cl-banner-title">Changes Requested</div>
            <div className="cl-banner-desc">
              Requested on {new Date(scope.declined_at || Date.now()).toLocaleDateString()}. The freelancer has been notified to revise the project plan.
            </div>
          </div>
        </div>
      )}

      {/* 2. DELIVERABLES SECTION ("WHAT IS INCLUDED") */}
      <div className="cl-deliverables-card">
        <div className="cl-section-header">
          <h3 className="cl-deliverables-title">WHAT IS INCLUDED</h3>
          <span className="cl-section-subtitle">
            The specific items and outcomes the freelancer will deliver for this project:
          </span>
        </div>
        <ul className="cl-deliverables-list">
          {scope.deliverables.map((item, idx) => (
            <li key={idx} className="cl-deliverable-item">
              <span className="cl-deliverable-bullet" aria-hidden="true">✓</span>
              <span className="cl-deliverable-text">{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 3. INCLUDED & NOT INCLUDED BOUNDARIES */}
      {(scope.included.length > 0 || scope.excluded.length > 0) && (
        <div
          className={`cl-bounds-grid ${
            scope.included.length > 0 && scope.excluded.length > 0 ? 'is-two-col' : 'is-single-col'
          }`}
        >
          {scope.included.length > 0 && (
            <div className="cl-bounds-col cl-bounds-included">
              <h4 className="cl-bounds-title cl-bounds-included-title">
                <span aria-hidden="true">✓</span> INCLUDED IN SCOPE
              </h4>
              <ul className="cl-bounds-list">
                {scope.included.map((item, idx) => (
                  <li key={idx} className="cl-bounds-item">
                    <span className="cl-item-icon-included" aria-hidden="true">✓</span>
                    <span className="cl-bounds-item-text">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {scope.excluded.length > 0 && (
            <div className="cl-bounds-col cl-bounds-excluded">
              <h4 className="cl-bounds-title cl-bounds-excluded-title">
                <span aria-hidden="true">✕</span> NOT INCLUDED (OUT OF SCOPE)
              </h4>
              <ul className="cl-bounds-list">
                {scope.excluded.map((item, idx) => (
                  <li key={idx} className="cl-bounds-item">
                    <span className="cl-item-icon-excluded" aria-hidden="true">✕</span>
                    <span className="cl-bounds-item-text">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 4. EXPECTATIONS & CLARIFICATIONS (REVISION ALLOWANCE + PROJECT BOUNDARY) */}
      <div className="cl-expectations-strip">
        <div className="cl-expectation-item">
          <span className="cl-expectation-label">REVISION ALLOWANCE</span>
          <div className="cl-expectation-val">
            <div className="cl-expectation-primary-text">
              {revisionUsed} of {revisionRounds} used
            </div>
            <div className="cl-expectation-sub-text">
              {isLimitReached ? (
                <span style={{ color: 'var(--ds-rose-light, #F87171)', fontWeight: 600 }}>
                  No revisions remaining
                </span>
              ) : (
                <span>
                  {revisionRemaining} {revisionRemaining === 1 ? 'revision' : 'revisions'} remaining
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="cl-expectation-item">
          <span className="cl-expectation-label">PROJECT BOUNDARY</span>
          <div className="cl-expectation-val">
            <div className="cl-expectation-boundary-text">
              Any work outside the deliverables above can be requested as a Change Request.
            </div>
          </div>
        </div>
      </div>

      {/* 5. AWAITING APPROVAL: CLEAR ACTION BAR */}
      {isAwaitingApproval && (
        <div className="cl-approval-action-card">
          <div className="cl-approval-action-text">
            <h4>Ready to approve this scope?</h4>
            <p>
              Confirming this scope sets the agreed baseline for the project. If any items need adjustment, you can request changes.
            </p>
          </div>
          <div className="cl-approval-actions-wrap">
            <div className="cl-approval-bar">
              <Button
                variant="primary"
                size="lg"
                onClick={onOpenApprove}
                leftIcon={<span>✓</span>}
              >
                Approve Scope
              </Button>
              {!isLimitReached && (
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={onOpenDecline}
                  leftIcon={<span>✕</span>}
                >
                  Request Changes
                </Button>
              )}
            </div>

            {isLimitReached && (
              <div className="cl-approval-limit-note">
                <span style={{ color: 'var(--ds-rose-light, #F87171)', fontWeight: 600 }}>Revision limit reached:</span> You've used all {revisionRounds} included revision requests for this project. Additional changes can be submitted as a Change Request.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. DECLINE / REVISION FEEDBACK (WHEN CHANGES REQUESTED) */}
      {isDeclined && !isCompleted && (
        <Card surface="elevated" padding="md" className="mb-4">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '1.125rem' }}>💬</span>
            <h4 style={{ color: 'var(--ds-text-primary)', fontWeight: 700, margin: 0 }}>
              Your Requested Changes
            </h4>
          </div>
          <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: '0 0 1rem' }}>
            The freelancer has been notified with your feedback. You can update your requested changes below if needed:
          </p>

          <form onSubmit={onSubmitFeedback}>
            <Textarea
              label="Requested Changes"
              rows={3}
              placeholder="Tell the freelancer what you'd like changed..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              required
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                isLoading={submittingFeedback}
              >
                Update requested changes
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* 7. BASELINE PLAN LOCKED INDICATOR */}
      {isApproved && (
        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <span className="ds-badge ds-badge-success" style={{ padding: '0.5rem 1rem', fontSize: '0.8125rem' }}>
            🔒 Baseline Scope Locked
          </span>
        </div>
      )}
    </div>
  );
}

