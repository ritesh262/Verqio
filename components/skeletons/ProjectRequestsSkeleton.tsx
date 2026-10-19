'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function ProjectRequestsSkeleton() {
  return (
    <div className="app-main-container" role="status" aria-busy="true" aria-label="Loading project requests...">
      {/* HEADER */}
      <header className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <Skeleton variant="pill" width={110} height={20} style={{ marginBottom: '8px' }} />
          <Skeleton variant="text" width={220} height={32} style={{ marginBottom: '6px' }} />
          <Skeleton variant="text" width={420} height={14} />
        </div>
      </header>

      {/* FILTER CONTROLS & TABS */}
      <div className="projects-filter-bar" style={{ marginBottom: '20px' }}>
        <div className="projects-tabs-group" role="tablist" aria-label="Loading status tabs">
          {['All', 'Pending', 'Clarification', 'Accepted', 'Declined'].map((tab, idx) => (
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', justifyContent: 'flex-end', minWidth: '240px' }}>
          <Skeleton variant="rect" width={240} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={80} height={32} style={{ borderRadius: '5px' }} />
        </div>
      </div>

      {/* REQUESTS CARD GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            style={{
              backgroundColor: 'var(--ds-surface-card, #0F1726)',
              borderRadius: 'var(--ds-radius-card, 6px)',
              border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <Skeleton variant="pill" width={85} height={20} />
                <Skeleton variant="text" width={65} height={12} />
              </div>

              <Skeleton variant="text" width="80%" height={18} style={{ marginBottom: '6px' }} />
              <Skeleton variant="text" width="50%" height={13} style={{ marginBottom: '14px' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
                <Skeleton variant="text" width="100%" height={12} />
                <Skeleton variant="text" width="90%" height={12} />
                <Skeleton variant="text" width="70%" height={12} />
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <Skeleton variant="pill" width={75} height={18} />
                <Skeleton variant="pill" width={90} height={18} />
                <Skeleton variant="pill" width={60} height={18} />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '12px',
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <div>
                <Skeleton variant="text" width={60} height={10} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={80} height={16} />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Skeleton variant="rect" width={75} height={28} style={{ borderRadius: '5px' }} />
                <Skeleton variant="rect" width={95} height={28} style={{ borderRadius: '5px' }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ProjectRequestsSkeleton;
