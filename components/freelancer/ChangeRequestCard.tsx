'use client';

import React, { useState } from 'react';
import { Card, Button, Badge } from '@/components/ui';

export interface ChangeRequestItem {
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
  negotiations?: Array<{
    id: string;
    actor: 'client' | 'freelancer';
    action: string;
    proposed_price: number;
    proposed_days: number;
    message?: string;
    created_at: string;
  }>;
}

interface ChangeRequestCardProps {
  cr: ChangeRequestItem;
  sym: string;
  isCompleted?: boolean;
  onQuote?: (cr: ChangeRequestItem) => void;
  onDecline?: (cr: ChangeRequestItem) => void;
}

export function ChangeRequestCard({
  cr,
  sym,
  isCompleted = false,
  onQuote,
  onDecline,
}: ChangeRequestCardProps) {
  const [showHistory, setShowHistory] = useState(false);

  const isClientInitiated = cr.requested_by === 'client';
  const isPendingReview = cr.status === 'pending_freelancer_review';
  const isRevisionRequested = cr.status === 'client_revision_requested';
  const negotiations = cr.negotiations || [];

  return (
    <Card surface="surface" padding="md" className="fl-cr-card">
      <div className="fl-cr-card-main">
        {/* HEADER BAR */}
        <div className="fl-cr-card-header">
          <div className="fl-cr-num-group">
            <span className="fl-cr-num">
              CHANGE REQUEST #{String(cr.request_number).padStart(3, '0')}
            </span>
            <Badge variant="neutral" size="sm">
              {isClientInitiated ? 'Requested by Client' : 'Created by You'}
            </Badge>
          </div>

          <div className="fl-cr-status-group">
            {cr.status === 'approved' && <Badge variant="success" size="sm">✓ Approved</Badge>}
            {cr.status === 'declined' && (
              <Badge variant="danger" size="sm">
                ✕ Declined {cr.declined_by === 'freelancer' ? '(by You)' : '(by Client)'}
              </Badge>
            )}
            {isPendingReview && <Badge variant="warning" size="sm">⏳ Awaiting Your Review</Badge>}
            {isRevisionRequested && <Badge variant="warning" size="sm">💬 Client Requested Revision</Badge>}
            {cr.status === 'sent' && <Badge variant="info" size="sm">Waiting for Client Approval</Badge>}
          </div>
        </div>

        {/* TITLE */}
        {cr.title && <h4 className="fl-cr-title">{cr.title}</h4>}

        {/* DESCRIPTION */}
        <p className="fl-cr-desc">{cr.description}</p>

        {/* PROPOSAL NOTE */}
        {cr.freelancer_message && (
          <div className="fl-cr-callout fl-callout-freelancer">
            <span className="fl-callout-label">Your Proposal Note:</span>
            <p className="fl-callout-text">"{cr.freelancer_message}"</p>
          </div>
        )}

        {/* CLIENT FEEDBACK NOTE */}
        {cr.client_message && (
          <div className="fl-cr-callout fl-callout-client">
            <span className="fl-callout-label">Client Message:</span>
            <p className="fl-callout-text">"{cr.client_message}"</p>
          </div>
        )}

        {/* DECLINE REASON */}
        {cr.status === 'declined' && cr.decline_reason && (
          <div className="fl-cr-callout fl-callout-decline">
            <span className="fl-callout-label">Decline Reason:</span>
            <p className="fl-callout-text">"{cr.decline_reason}"</p>
          </div>
        )}

        {/* IMPACT STRIP */}
        <div className="fl-cr-impact-pill">
          <span className="fl-impact-price">
            {isPendingReview
              ? 'Awaiting your quote'
              : cr.additional_price > 0
              ? `+${sym}${Number(cr.additional_price).toLocaleString()}`
              : 'Included at no cost'}
          </span>
          {!isPendingReview && (
            <>
              <span className="fl-impact-dot">•</span>
              <span className="fl-impact-time">
                {cr.additional_days > 0
                  ? `+${cr.additional_days} ${cr.additional_days === 1 ? 'day' : 'days'}`
                  : '+0 days'}
              </span>
            </>
          )}
        </div>

        {/* FREELANCER ACTION BUTTONS */}
        {(isPendingReview || isRevisionRequested) && onQuote && onDecline && (
          <div className="fl-cr-actions">
            <Button
              variant="primary"
              size="sm"
              onClick={() => onQuote(cr)}
              leftIcon={<span>{isRevisionRequested ? '✏️' : '✓'}</span>}
            >
              {isRevisionRequested ? 'Revise Proposal' : 'Approve & Quote'}
            </Button>
            <Button
              variant="outline-danger"
              size="sm"
              onClick={() => onDecline(cr)}
              leftIcon={<span>✕</span>}
            >
              Decline Request
            </Button>
          </div>
        )}

        {/* NEGOTIATION HISTORY TIMELINE */}
        {negotiations.length > 0 && (
          <div className="fl-cr-history-section">
            <button
              type="button"
              className="fl-btn-history-toggle"
              onClick={() => setShowHistory(!showHistory)}
            >
              <span>{showHistory ? '▼ Hide History' : `▶ View History (${negotiations.length})`}</span>
            </button>

            {showHistory && (
              <div className="fl-cr-negotiation-timeline">
                {negotiations.map((neg, idx) => {
                  const dateStr = new Date(neg.created_at).toLocaleString();
                  return (
                    <div key={neg.id || idx} className="fl-cr-timeline-step">
                      <div className="fl-cr-step-dot" />
                      <div className="fl-cr-step-body">
                        <div className="fl-cr-step-header">
                          <strong>{neg.actor === 'client' ? 'Client' : 'You (Freelancer)'}</strong>
                          <span className="fl-cr-step-time">{dateStr}</span>
                        </div>
                        <div className="fl-cr-step-details">
                          {neg.action === 'client_requested' && 'Submitted change request'}
                          {neg.action === 'freelancer_proposed' &&
                            `Proposed +${sym}${Number(neg.proposed_price).toLocaleString()} • +${neg.proposed_days} days`}
                          {neg.action === 'client_revision_requested' && 'Requested proposal revision'}
                        </div>
                        {neg.message && <p className="fl-cr-step-msg">"{neg.message}"</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CARD SIDEBAR / PREVIEW ACTION */}
      <div className="fl-cr-card-sidebar">
        <a
          href={`/change-request/${cr.share_token}`}
          target="_blank"
          rel="noreferrer"
          className="ds-btn ds-btn-outline ds-btn-sm fl-btn-preview"
        >
          <span>Preview ↗</span>
        </a>
      </div>
    </Card>
  );
}
