'use client';

import React from 'react';
import Image from 'next/image';
import { Badge } from '@/components/ui';
import { VerqioWordmark } from '@/components/Logo';

interface WorkspaceHeaderProps {
  projectName: string;
  clientName: string;
  freelancerName: string;
  status: string;
  scopeStatus: string;
  price?: number;
  totalValue?: number;
  currencySymbol?: string;
  deadline?: string;
  revisionRounds?: number;
  revisionRequestsUsed?: number;
}

export function WorkspaceHeader({
  projectName,
  clientName,
  freelancerName,
  status,
  scopeStatus,
  price,
  totalValue,
  currencySymbol = '$',
  deadline,
  revisionRounds,
  revisionRequestsUsed = 0,
}: WorkspaceHeaderProps) {
  const isCompleted = status === 'completed';
  const isApproved = scopeStatus === 'scope_approved';
  const isDeclined = scopeStatus === 'scope_declined';

  const displayPrice = totalValue !== undefined && totalValue !== null ? totalValue : (price || 0);
  const totalRounds = revisionRounds !== undefined ? revisionRounds : 2;
  const usedRounds = revisionRequestsUsed || 0;
  const remainingRounds = Math.max(0, totalRounds - usedRounds);
  const isLimitReached = usedRounds >= totalRounds;

  return (
    <div className="cl-workspace-header-card">
      {/* BRAND & CONTEXT ROW */}
      <div className="cl-workspace-card-top">
        <div className="cl-brand-row">
          <div className="cl-brand-logo" aria-label="Verqio">
            <VerqioWordmark height={22} />
          </div>
          <span className="cl-workspace-tag">Client Portal</span>
        </div>
      </div>

      {/* MAIN TITLE & STATUS BADGE */}
      <div className="cl-workspace-card-main">
        <div className="cl-workspace-info">
          <span className="cl-workspace-overline">PROJECT SCOPE AGREEMENT</span>
          <h1 className="cl-workspace-title">{projectName}</h1>
          <div className="cl-workspace-meta">
            <span className="cl-workspace-meta-item">
              Client: <strong>{clientName}</strong>
            </span>
            <span className="cl-meta-dot">&bull;</span>
            <span className="cl-workspace-meta-item">
              Freelancer: <strong>{freelancerName}</strong>
            </span>
          </div>
        </div>

        <div className="cl-workspace-badge-col">
          {isCompleted && (
            <Badge variant="success" size="md">
              ✓ Project Completed
            </Badge>
          )}
          {!isCompleted && isApproved && (
            <Badge variant="success" size="md">
              🔒 Scope Approved & Locked
            </Badge>
          )}
          {!isCompleted && isDeclined && (
            <Badge variant="danger" size="md">
              ✕ Scope Changes Requested
            </Badge>
          )}
          {!isCompleted && !isApproved && !isDeclined && (
            <Badge variant="warning" size="md">
              ⏳ Awaiting Your Approval
            </Badge>
          )}
        </div>
      </div>

      {/* QUICK TERMS OVERVIEW */}
      {price !== undefined && (
        <div className="cl-header-terms-strip">
          <div className="cl-header-term-item">
            <span className="cl-header-term-label">
              {totalValue !== undefined && totalValue > (price || 0) ? 'Current Total Value' : 'Agreed Price'}
            </span>
            <span className="cl-header-term-val cl-term-price">
              {currencySymbol}{Number(displayPrice).toLocaleString()}
            </span>
          </div>
          <div className="cl-header-term-item">
            <span className="cl-header-term-label">Target Deadline</span>
            <span className="cl-header-term-val">{deadline || 'Flexible'}</span>
          </div>
          {revisionRounds !== undefined && (
            <div className="cl-header-term-item">
              <span className="cl-header-term-label">Revision Allowance</span>
              <span className="cl-header-term-val">
                {isLimitReached ? (
                  <span style={{ color: 'var(--ds-rose, #F43F5E)' }}>
                    {usedRounds} of {totalRounds} used (Limit reached)
                  </span>
                ) : (
                  <span>
                    {usedRounds} of {totalRounds} used ({remainingRounds} remaining)
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

