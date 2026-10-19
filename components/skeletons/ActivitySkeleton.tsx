'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function ActivitySkeleton() {
  return (
    <div className="activity-container" role="status" aria-busy="true" aria-label="Loading activity history...">
      {/* HEADER */}
      <header className="activity-header-block">
        <div>
          <Skeleton variant="text" width={140} height={28} style={{ marginBottom: '6px' }} />
          <Skeleton variant="text" width={340} height={14} />
        </div>
        <Skeleton variant="rect" width={120} height={32} style={{ borderRadius: '5px' }} />
      </header>

      {/* FILTER & SEARCH CONTROLS BAR */}
      <div className="activity-controls-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 auto' }}>
          <Skeleton variant="rect" width={240} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={180} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={140} height={32} style={{ borderRadius: '5px' }} />
        </div>
      </div>

      {/* TIMELINE ROWS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div
            key={i}
            style={{
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              borderRadius: '6px',
              padding: '1rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '1rem',
            }}
          >
            <Skeleton variant="circle" width={10} height={10} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <Skeleton variant="text" width={`${60 + (i % 4) * 10}%`} height={14} style={{ marginBottom: '6px' }} />
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <Skeleton variant="text" width={110} height={11} />
                <Skeleton variant="text" width={60} height={11} />
              </div>
            </div>
            <Skeleton variant="pill" width={70} height={20} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default ActivitySkeleton;
