'use client';

import React from 'react';

export interface ListSkeletonProps {
  rows?: number;
  type?: 'table' | 'cards' | 'list';
  className?: string;
}

export function ListSkeleton({
  rows = 5,
  type = 'table',
  className = '',
}: ListSkeletonProps) {
  const rowArray = Array.from({ length: rows }, (_, i) => i);

  if (type === 'cards') {
    return (
      <div className={`ds-skeleton-grid ${className}`.trim()} aria-busy="true" aria-label="Loading content...">
        {rowArray.map((idx) => (
          <div key={idx} className="ds-skeleton-card">
            <div className="ds-skeleton-line ds-skeleton-title" style={{ width: '60%' }} />
            <div className="ds-skeleton-line" style={{ width: '40%', marginBottom: '1rem' }} />
            <div className="ds-skeleton-line" style={{ width: '85%' }} />
            <div className="ds-skeleton-line" style={{ width: '70%' }} />
            <div className="ds-skeleton-footer">
              <div className="ds-skeleton-pill" />
              <div className="ds-skeleton-pill" style={{ width: '60px' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'list') {
    return (
      <div className={`ds-skeleton-list ${className}`.trim()} aria-busy="true" aria-label="Loading items...">
        {rowArray.map((idx) => (
          <div key={idx} className="ds-skeleton-row">
            <div className="ds-skeleton-avatar" />
            <div className="ds-skeleton-content">
              <div className="ds-skeleton-line ds-skeleton-title" style={{ width: '45%' }} />
              <div className="ds-skeleton-line" style={{ width: '75%' }} />
            </div>
            <div className="ds-skeleton-action" />
          </div>
        ))}
      </div>
    );
  }

  // Default Table Rows
  return (
    <div className={`ds-skeleton-table ${className}`.trim()} aria-busy="true" aria-label="Loading table data...">
      {rowArray.map((idx) => (
        <div key={idx} className="ds-skeleton-table-row">
          <div className="ds-skeleton-line" style={{ width: '28%' }} />
          <div className="ds-skeleton-line" style={{ width: '18%' }} />
          <div className="ds-skeleton-line" style={{ width: '14%' }} />
          <div className="ds-skeleton-line" style={{ width: '14%' }} />
          <div className="ds-skeleton-line" style={{ width: '12%' }} />
        </div>
      ))}
    </div>
  );
}
