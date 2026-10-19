'use client';

import React from 'react';
import { StatCard } from '@/components/ui/StatCard';
import { formatDateDisplay } from '@/lib/date';

interface ProjectStatsProps {
  sym: string;
  price: number;
  approvedChangesTotal: number;
  totalValue: number;
  deadline?: string;
  isCompleted?: boolean;
  completedAt?: string;
  scopeViewedAt?: string;
  formatViewedDate: (isoStr?: string) => string;
}

export function ProjectStats({
  sym,
  price,
  approvedChangesTotal,
  totalValue,
  deadline,
  isCompleted = false,
  completedAt,
  scopeViewedAt,
  formatViewedDate,
}: ProjectStatsProps) {
  const completedDateFormatted = completedAt ? formatDateDisplay(completedAt.split('T')[0], 'long') : '';
  const deadlineFormatted = isCompleted
    ? completedDateFormatted || 'Completed'
    : formatDateDisplay(deadline, 'long');

  return (
    <div className="fl-stats-section">
      {/* 4 STAT METRIC CARDS */}
      <div className="fl-stats-grid">
        <StatCard
          label="Agreed Plan Price"
          value={`${sym}${Number(price || 0).toLocaleString()}`}
        />

        <StatCard
          label="Approved Changes"
          value={`+${sym}${Number(approvedChangesTotal || 0).toLocaleString()}`}
          variant={approvedChangesTotal > 0 ? 'success' : 'default'}
          className={approvedChangesTotal > 0 ? 'fl-stat-success' : ''}
        />

        <StatCard
          label={isCompleted ? 'Final Project Value' : 'Total Project Value'}
          value={`${sym}${Number(totalValue || price || 0).toLocaleString()}`}
          highlight
        />

        <StatCard
          label={isCompleted ? 'Completed Date' : 'Target Deadline'}
          value={deadlineFormatted || 'Flexible'}
        />
      </div>

      {/* DEDICATED PLAN STATUS BANNER */}
      <div className="fl-scope-status-banner">
        <div className="fl-scope-status-left">
          <div className="fl-scope-status-icon-box">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <div className="fl-scope-status-content">
            <span className="fl-scope-status-label">PROJECT PLAN STATUS</span>
            <div className="fl-scope-status-title">
              {scopeViewedAt ? '✓ Viewed by client' : 'Awaiting client review'}
            </div>
            <div className="fl-scope-status-time">
              {scopeViewedAt ? `First viewed: ${formatViewedDate(scopeViewedAt)}` : 'The client has not opened the project workspace link yet.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
