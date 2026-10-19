'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';

export function SettingsSkeleton() {
  return (
    <div className="settings-container" role="status" aria-busy="true" aria-label="Loading settings...">
      {/* HEADER */}
      <header className="settings-header-block" style={{ marginBottom: '2rem' }}>
        <Skeleton variant="text" width={140} height={28} style={{ marginBottom: '6px' }} />
        <Skeleton variant="text" width={320} height={14} />
      </header>

      <div className="settings-stack" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* 1. PROFILE INFORMATION */}
        <section
          className="settings-card"
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <Skeleton variant="text" width={160} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={340} height={13} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <Skeleton variant="text" width={80} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
            <div>
              <Skeleton variant="text" width={90} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
          </div>

          <Skeleton variant="rect" width={110} height={32} style={{ borderRadius: '5px' }} />
        </section>

        {/* 2. CURRENCY PREFERENCES */}
        <section
          className="settings-card"
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <Skeleton variant="text" width={180} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={300} height={13} />
          </div>

          <Skeleton variant="rect" width={260} height={38} style={{ borderRadius: '5px' }} />
        </section>

        {/* 3. SECURITY SETTINGS */}
        <section
          className="settings-card"
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <Skeleton variant="text" width={140} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={280} height={13} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '360px', marginBottom: '1.25rem' }}>
            <div>
              <Skeleton variant="text" width={110} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
            <div>
              <Skeleton variant="text" width={90} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>
          </div>

          <Skeleton variant="rect" width={130} height={32} style={{ borderRadius: '5px' }} />
        </section>

        {/* 4. NOTIFICATION PREFERENCES (EMAIL & IN-APP ONLY - NO SMS) */}
        <section
          className="settings-card"
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <Skeleton variant="text" width={190} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={320} height={13} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {[1, 2, 3].map((k) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Skeleton variant="text" width={150} height={14} style={{ marginBottom: '4px' }} />
                  <Skeleton variant="text" width={220} height={11} />
                </div>
                <Skeleton variant="pill" width={38} height={22} />
              </div>
            ))}
          </div>
        </section>

        {/* 5. SUBSCRIPTION PLAN */}
        <section
          className="settings-card"
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1.25rem' }}>
            <Skeleton variant="text" width={150} height={20} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={260} height={13} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Skeleton variant="pill" width={70} height={22} style={{ marginBottom: '6px' }} />
              <Skeleton variant="text" width={180} height={13} />
            </div>
            <Skeleton variant="rect" width={120} height={34} style={{ borderRadius: '5px' }} />
          </div>
        </section>
      </div>
    </div>
  );
}

export default SettingsSkeleton;
