'use client';

import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';

interface ProjectHeroProps {
  projectName: string;
  clientName: string;
  clientEmail?: string;
  currency: string;
  status: string;
  scopeStatus: string;
  isLive?: boolean;
  scopeViewedAt?: string;
  formatViewedDate: (isoStr?: string) => string;
}

export function ProjectHero({
  projectName,
  clientName,
  clientEmail,
  currency,
  status,
  scopeStatus,
  isLive = false,
  scopeViewedAt,
  formatViewedDate,
}: ProjectHeroProps) {
  const isCompleted = status === 'completed';
  const isApproved = scopeStatus === 'scope_approved';
  const isDeclined = scopeStatus === 'scope_declined';

  return (
    <div className="fl-hero">
      <Link href="/dashboard" className="fl-hero-back">
        ← Back to Projects
      </Link>

      <div className="fl-hero-title-row">
        <h1 className="fl-hero-title">{projectName}</h1>
        {isLive && (
          <span className="fl-live-indicator" title="Realtime updates active">
            <span className="fl-live-dot" /> Live
          </span>
        )}
      </div>

      <div className="fl-hero-status-row">
        {isCompleted && (
          <Badge variant="success" size="md">
            ✓ Project Completed
          </Badge>
        )}
        {!isCompleted && isApproved && (
          <Badge variant="success" size="md">
            🔒 Plan Approved
          </Badge>
        )}
        {!isCompleted && isDeclined && (
          <Badge variant="danger" size="md">
            ✕ Revisions Requested
          </Badge>
        )}
        {!isCompleted && !isApproved && !isDeclined && (
          <Badge variant="warning" size="md">
            ⏳ Waiting for Approval
          </Badge>
        )}
      </div>

      <div className="fl-hero-meta-row">
        <span className="fl-meta-item">
          Client: <strong>{clientName}</strong>
        </span>
        <span className="fl-meta-dot">•</span>
        <span className="fl-meta-item">
          Currency: <strong>{currency}</strong>
        </span>
        <span className="fl-meta-dot">•</span>
        <span className="fl-meta-item">
          Plan:{' '}
          {scopeViewedAt ? (
            <span className="fl-viewed-pill">
              ✓ Viewed by client ({formatViewedDate(scopeViewedAt)})
            </span>
          ) : (
            <span className="fl-unviewed-pill">Not viewed yet</span>
          )}
        </span>
      </div>
    </div>
  );
}
