'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function NotificationsSkeleton() {
  return (
    <div className="dash-container" role="status" aria-busy="true" aria-label="Loading notifications...">
      {/* HEADER */}
      <header className="dash-header-block" style={{ marginBottom: '1.5rem' }}>
        <div>
          <Skeleton variant="text" width={160} height={28} style={{ marginBottom: '6px' }} />
          <Skeleton variant="text" width={300} height={14} />
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <Skeleton variant="rect" width={90} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={130} height={32} style={{ borderRadius: '5px' }} />
        </div>
      </header>

      {/* TABS & SEARCH */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {['All', 'Unread', 'Needs Action'].map((tab, idx) => (
            <div
              key={tab}
              className={`projects-tab-btn ${idx === 0 ? 'is-active' : ''}`}
              style={{ pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <span>{tab}</span>
              <Skeleton variant="pill" width={18} height={16} />
            </div>
          ))}
        </div>
        <Skeleton variant="rect" width={220} height={32} style={{ borderRadius: '5px' }} />
      </div>

      {/* NOTIFICATION ROWS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            style={{
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              borderRadius: '6px',
              padding: '1rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
              <Skeleton variant="circle" width={32} height={32} style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <Skeleton variant="text" width={`${50 + (i % 3) * 15}%`} height={15} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={`${70 + (i % 2) * 10}%`} height={12} />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
              <Skeleton variant="text" width={60} height={11} />
              <Skeleton variant="rect" width={80} height={28} style={{ borderRadius: '5px' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default NotificationsSkeleton;
