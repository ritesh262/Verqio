'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function DashboardSkeleton() {
  return (
    <div className="dash-container" role="status" aria-busy="true" aria-label="Loading dashboard...">
      {/* 1. HEADER */}
      <header className="dash-header-block">
        <div>
          <Skeleton variant="text" width={160} height={28} style={{ marginBottom: '8px' }} />
          <Skeleton variant="text" width={280} height={16} />
        </div>
        <div className="dash-header-actions">
          <Skeleton variant="rect" width={90} height={34} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={130} height={34} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={120} height={34} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={110} height={34} style={{ borderRadius: '5px' }} />
        </div>
      </header>

      {/* 2. OVERVIEW 4-STAT CARDS */}
      <section className="dash-overview-grid" aria-label="Loading overview summary">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="dash-overview-card">
            <div className="dash-overview-top">
              <Skeleton variant="text" width="60%" height={12} />
              <Skeleton variant="rect" width={28} height={28} style={{ borderRadius: '5px' }} />
            </div>
            <Skeleton variant="text" width="40%" height={32} style={{ margin: '8px 0' }} />
            <div className="dash-overview-sub">
              <Skeleton variant="text" width="75%" height={12} />
            </div>
          </div>
        ))}
      </section>

      {/* 3. FINANCIAL OVERVIEW CARD */}
      <section
        style={{
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.09))',
          borderRadius: 'var(--ds-radius-lg, 6px)',
          padding: '1.25rem 1.5rem',
          margin: '1.5rem 0',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div>
            <Skeleton variant="text" width={180} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={240} height={13} />
          </div>
          <Skeleton variant="pill" width={90} height={24} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid rgba(255, 255, 255, 0.05)',
                borderRadius: '6px',
                padding: '1rem',
              }}
            >
              <Skeleton variant="text" width="50%" height={12} style={{ marginBottom: '8px' }} />
              <Skeleton variant="text" width="70%" height={24} style={{ marginBottom: '6px' }} />
              <Skeleton variant="text" width="85%" height={11} />
            </div>
          ))}
        </div>
      </section>

      {/* 4. NEEDS ATTENTION PANEL */}
      <section
        className="dash-attention-panel"
        style={{ margin: '1.5rem 0', minHeight: '90px' }}
      >
        <div className="dash-attention-header">
          <div className="dash-attention-title-wrap">
            <Skeleton variant="rect" width={20} height={20} style={{ borderRadius: '4px', display: 'inline-block', marginRight: '8px' }} />
            <Skeleton variant="text" width={140} height={18} style={{ display: 'inline-block' }} />
          </div>
        </div>
        <div style={{ padding: '0.75rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <div style={{ flex: 1 }}>
              <Skeleton variant="text" width="35%" height={14} style={{ marginBottom: '6px' }} />
              <Skeleton variant="text" width="60%" height={12} />
            </div>
            <Skeleton variant="rect" width={90} height={28} style={{ borderRadius: '5px' }} />
          </div>
        </div>
      </section>

      {/* 5. PROJECTS RAIL */}
      <section className="dash-projects-section" style={{ margin: '1.5rem 0' }}>
        <div className="dash-projects-header">
          <div className="dash-projects-title-wrap">
            <Skeleton variant="text" width={100} height={20} />
            <Skeleton variant="pill" width={24} height={18} style={{ marginLeft: '8px' }} />
          </div>
          <Skeleton variant="text" width={70} height={14} />
        </div>

        <div className="dash-projects-rail">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="dash-compact-project-card"
              style={{ pointerEvents: 'none' }}
            >
              <div className="dash-compact-card-top">
                <div className="dash-compact-card-header" style={{ width: '65%' }}>
                  <Skeleton variant="text" width="85%" height={16} style={{ marginBottom: '6px' }} />
                  <Skeleton variant="text" width="60%" height={12} />
                </div>
                <div className="dash-compact-card-value">
                  <Skeleton variant="text" width={70} height={18} />
                </div>
              </div>
              <div className="dash-compact-card-footer">
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <Skeleton variant="pill" width={55} height={18} />
                  <Skeleton variant="pill" width={110} height={18} />
                </div>
                <Skeleton variant="text" width={80} height={12} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. RECENT ACTIVITY & UPCOMING DEADLINES (2-COLUMN) */}
      <section className="dash-two-col" style={{ marginTop: '1.5rem' }}>
        {/* Left Col: Activity */}
        <div className="dash-col-panel">
          <div className="dash-col-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <Skeleton variant="text" width={120} height={18} />
              <Skeleton variant="pill" width={24} height={18} />
            </div>
            <Skeleton variant="text" width={80} height={14} />
          </div>
          <div className="dash-activity-panel">
            <div className="dash-activity-list">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="dash-activity-item">
                  <Skeleton variant="circle" width={10} height={10} style={{ flexShrink: 0, marginTop: '4px' }} />
                  <div className="dash-activity-content">
                    <Skeleton variant="text" width={`${70 + (i % 3) * 10}%`} height={13} style={{ marginBottom: '6px' }} />
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <Skeleton variant="text" width={90} height={11} />
                      <Skeleton variant="text" width={50} height={11} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Col: Deadlines */}
        <div className="dash-col-panel">
          <div className="dash-col-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <Skeleton variant="text" width={140} height={18} />
              <Skeleton variant="pill" width={24} height={18} />
            </div>
          </div>
          <div className="dash-deadlines-panel">
            <div className="dash-deadlines-grid">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="dash-deadline-item"
                  style={{ pointerEvents: 'none' }}
                >
                  <div className="dash-deadline-top">
                    <div style={{ width: '60%' }}>
                      <Skeleton variant="text" width="80%" height={15} style={{ marginBottom: '6px' }} />
                      <Skeleton variant="text" width="50%" height={12} />
                    </div>
                    <Skeleton variant="pill" width={70} height={18} />
                  </div>
                  <div className="dash-deadline-bottom">
                    <Skeleton variant="text" width={90} height={12} />
                    <Skeleton variant="text" width={60} height={12} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default DashboardSkeleton;
