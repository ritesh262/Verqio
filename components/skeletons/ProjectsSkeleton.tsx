'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function ProjectsSkeleton() {
  return (
    <div className="projects-container" role="status" aria-busy="true" aria-label="Loading projects...">
      {/* HEADER */}
      <header className="projects-header-block">
        <div>
          <Skeleton variant="text" width={160} height={28} style={{ marginBottom: '8px' }} />
          <Skeleton variant="text" width={280} height={14} />
        </div>
        <div className="projects-header-actions">
          <Skeleton variant="rect" width={90} height={34} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={110} height={34} style={{ borderRadius: '5px' }} />
        </div>
      </header>

      {/* FILTER & TABS BAR */}
      <div className="projects-filter-bar">
        <div className="projects-tabs-group" role="tablist" aria-label="Loading project tabs">
          {['Active', 'Scope Pending', 'Approved', 'Changes Requested', 'Completed'].map((tab, idx) => (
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

        <div className="projects-controls-group">
          <Skeleton variant="rect" width={220} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={140} height={32} style={{ borderRadius: '5px' }} />
        </div>
      </div>

      {/* PROJECT CARDS GRID */}
      <div className="projects-grid">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="project-card"
            style={{ pointerEvents: 'none', minHeight: '220px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div style={{ width: '65%' }}>
                  <Skeleton variant="text" width="85%" height={18} style={{ marginBottom: '6px' }} />
                  <Skeleton variant="text" width="55%" height={12} />
                </div>
                <Skeleton variant="pill" width={60} height={20} />
              </div>

              <div style={{ margin: '14px 0' }}>
                <Skeleton variant="text" width={100} height={24} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={70} height={11} />
              </div>

              <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                <Skeleton variant="pill" width={80} height={18} />
                <Skeleton variant="pill" width={70} height={18} />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '10px',
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <Skeleton variant="text" width={100} height={12} />
              <Skeleton variant="pill" width={80} height={20} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ProjectsSkeleton;
