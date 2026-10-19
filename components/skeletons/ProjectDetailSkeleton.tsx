'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function ProjectDetailSkeleton() {
  return (
    <div className="pd-container" role="status" aria-busy="true" aria-label="Loading project details...">
      {/* 1. HEADER */}
      <header className="pd-header-block" style={{ marginBottom: '1.5rem' }}>
        <Skeleton variant="text" width={60} height={14} style={{ marginBottom: '12px' }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <Skeleton variant="text" width={240} height={28} />
              <Skeleton variant="pill" width={110} height={22} />
            </div>
            <Skeleton variant="text" width={180} height={14} />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Skeleton variant="rect" width={90} height={34} style={{ borderRadius: '5px' }} />
            <Skeleton variant="rect" width={110} height={34} style={{ borderRadius: '5px' }} />
            <Skeleton variant="rect" width={120} height={34} style={{ borderRadius: '5px' }} />
          </div>
        </div>
      </header>

      {/* 2. FINANCIAL SUMMARY BANNER */}
      <section
        style={{
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.09))',
          borderRadius: 'var(--ds-radius-lg, 6px)',
          padding: '1.25rem 1.5rem',
          marginBottom: '1.5rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {[1, 2, 3, 4].map((i) => (
          <div key={i}>
            <Skeleton variant="text" width="60%" height={12} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width="80%" height={24} style={{ marginBottom: '4px' }} />
            <Skeleton variant="text" width="50%" height={11} />
          </div>
        ))}
      </section>

      {/* 3. TABS BAR */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', marginBottom: '1.5rem', paddingBottom: '2px' }}>
        {['Overview', 'Scope Specification', 'Change Requests', 'Financials', 'Activity'].map((tab, idx) => (
          <div key={tab} style={{ padding: '8px 16px', borderBottom: idx === 0 ? '2px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.2))' : 'none' }}>
            <Skeleton variant="text" width={idx === 1 ? 130 : idx === 2 ? 110 : 75} height={16} />
          </div>
        ))}
      </div>

      {/* 4. MAIN CONTENT AREA (2-COLUMN) */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
        {/* Left Col: Scope & Deliverables */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div
            style={{
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              borderRadius: 'var(--ds-radius-lg, 6px)',
              padding: '1.5rem',
            }}
          >
            <Skeleton variant="text" width={140} height={20} style={{ marginBottom: '1rem' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[1, 2, 3, 4].map((j) => (
                <div key={j} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Skeleton variant="circle" width={16} height={16} />
                  <Skeleton variant="text" width={`${75 + (j % 3) * 8}%`} height={14} />
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              borderRadius: 'var(--ds-radius-lg, 6px)',
              padding: '1.5rem',
            }}
          >
            <Skeleton variant="text" width={120} height={20} style={{ marginBottom: '1rem' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Skeleton variant="text" width="100%" height={12} />
              <Skeleton variant="text" width="92%" height={12} />
              <Skeleton variant="text" width="85%" height={12} />
            </div>
          </div>
        </div>

        {/* Right Col: Timeline & Client Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div
            style={{
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              borderRadius: 'var(--ds-radius-lg, 6px)',
              padding: '1.25rem',
            }}
          >
            <Skeleton variant="text" width={100} height={18} style={{ marginBottom: '12px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <Skeleton variant="text" width={60} height={11} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={120} height={14} />
              </div>
              <div>
                <Skeleton variant="text" width={60} height={11} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={140} height={14} />
              </div>
              <div>
                <Skeleton variant="text" width={60} height={11} style={{ marginBottom: '4px' }} />
                <Skeleton variant="text" width={90} height={14} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProjectDetailSkeleton;
