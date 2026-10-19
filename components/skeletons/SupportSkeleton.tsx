'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function SupportSkeleton() {
  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '2rem 1.5rem' }} role="status" aria-busy="true" aria-label="Loading support center...">
      {/* HEADER */}
      <div style={{ marginBottom: '2rem' }}>
        <Skeleton variant="text" width={200} height={28} style={{ marginBottom: '8px' }} />
        <Skeleton variant="text" width={380} height={14} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {/* Contact Form Card */}
        <div
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <Skeleton variant="text" width={160} height={20} style={{ marginBottom: '1.25rem' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
            <div>
              <Skeleton variant="text" width={80} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
            <div>
              <Skeleton variant="text" width={70} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
            <div>
              <Skeleton variant="text" width={90} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={80} style={{ borderRadius: '5px' }} />
            </div>
          </div>

          <Skeleton variant="rect" width={120} height={36} style={{ borderRadius: '5px' }} />
        </div>

        {/* FAQ / Info Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                backgroundColor: 'var(--ds-bg-surface, #0F1726)',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
                borderRadius: 'var(--ds-radius-card, 6px)',
                padding: '1.25rem',
              }}
            >
              <Skeleton variant="text" width="60%" height={16} style={{ marginBottom: '8px' }} />
              <Skeleton variant="text" width="90%" height={12} style={{ marginBottom: '4px' }} />
              <Skeleton variant="text" width="75%" height={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default SupportSkeleton;
