'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { VerqioWordmark } from '@/components/Logo';

export interface PublicWorkspaceSkeletonProps {
  type?: 'scope' | 'cr' | 'brief';
}

export function PublicWorkspaceSkeleton({ type = 'scope' }: PublicWorkspaceSkeletonProps) {
  // 1. PUBLIC CLIENT BRIEF SUBMISSION FORM SKELETON (/request/[token])
  if (type === 'brief') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading project brief..."
        style={{
          minHeight: '100vh',
          backgroundColor: 'var(--ds-bg-app, #080B12)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2.5rem 1rem',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ marginBottom: '1.75rem' }}>
          <VerqioWordmark height={26} />
        </div>

        <div
          style={{
            maxWidth: '560px',
            width: '100%',
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-xl, 8px)',
            padding: '2.25rem 2rem',
            boxSizing: 'border-box',
          }}
        >
          <Skeleton variant="text" width={200} height={22} style={{ marginBottom: '6px' }} />
          <Skeleton variant="text" width={320} height={13} style={{ marginBottom: '1.75rem' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginBottom: '1.75rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <Skeleton variant="text" width={80} height={12} style={{ marginBottom: '6px' }} />
                <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
              </div>
              <div>
                <Skeleton variant="text" width={75} height={12} style={{ marginBottom: '6px' }} />
                <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
              </div>
            </div>

            <div>
              <Skeleton variant="text" width={100} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
            </div>

            <div>
              <Skeleton variant="text" width={90} height={12} style={{ marginBottom: '6px' }} />
              <Skeleton variant="rect" width="100%" height={80} style={{ borderRadius: '5px' }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <Skeleton variant="text" width={110} height={12} style={{ marginBottom: '6px' }} />
                <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
              </div>
              <div>
                <Skeleton variant="text" width={115} height={12} style={{ marginBottom: '6px' }} />
                <Skeleton variant="rect" width="100%" height={38} style={{ borderRadius: '5px' }} />
              </div>
            </div>
          </div>

          <Skeleton variant="rect" width="100%" height={42} style={{ borderRadius: '5px' }} />
        </div>
      </div>
    );
  }

  // 2. PUBLIC CHANGE REQUEST REVIEW SKELETON (/change-request/[token])
  if (type === 'cr') {
    return (
      <div
        className="client-page-wrapper"
        role="status"
        aria-busy="true"
        aria-label="Loading change request..."
        style={{ padding: '2rem 1rem', maxWidth: '780px', margin: '0 auto' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <VerqioWordmark height={26} />
          <Skeleton variant="pill" width={110} height={24} />
        </div>

        <div
          style={{
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            borderRadius: 'var(--ds-radius-card, 6px)',
            padding: '2rem',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
            <div>
              <Skeleton variant="pill" width={75} height={20} style={{ marginBottom: '8px' }} />
              <Skeleton variant="text" width={260} height={24} style={{ marginBottom: '6px' }} />
              <Skeleton variant="text" width={160} height={13} />
            </div>
            <div style={{ textAlign: 'right' }}>
              <Skeleton variant="text" width={90} height={24} style={{ marginBottom: '4px' }} />
              <Skeleton variant="text" width={70} height={12} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1.5rem' }}>
            <Skeleton variant="text" width="100%" height={14} />
            <Skeleton variant="text" width="95%" height={14} />
            <Skeleton variant="text" width="75%" height={14} />
          </div>

          <div
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '6px',
              padding: '1rem',
              display: 'flex',
              justifyContent: 'space-around',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <Skeleton variant="text" width={80} height={11} style={{ marginBottom: '4px' }} />
              <Skeleton variant="text" width={60} height={18} />
            </div>
            <div>
              <Skeleton variant="text" width={90} height={11} style={{ marginBottom: '4px' }} />
              <Skeleton variant="text" width={75} height={18} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <Skeleton variant="rect" width={110} height={36} style={{ borderRadius: '5px' }} />
            <Skeleton variant="rect" width={130} height={36} style={{ borderRadius: '5px' }} />
          </div>
        </div>
      </div>
    );
  }

  // 3. PUBLIC SCOPE APPROVAL WORKSPACE SKELETON (/scope/[token])
  return (
    <div
      className="client-page-wrapper"
      role="status"
      aria-busy="true"
      aria-label="Loading client workspace..."
      style={{ padding: '2rem 1.5rem', maxWidth: '960px', margin: '0 auto' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <VerqioWordmark height={26} />
        <Skeleton variant="pill" width={120} height={26} />
      </div>

      {/* Hero card */}
      <div
        style={{
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
          borderRadius: 'var(--ds-radius-card, 6px)',
          padding: '2rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <Skeleton variant="text" width={280} height={26} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={180} height={14} />
          </div>
          <div style={{ textAlign: 'right' }}>
            <Skeleton variant="text" width={110} height={26} style={{ marginBottom: '4px' }} />
            <Skeleton variant="text" width={80} height={12} />
          </div>
        </div>

        {/* Overview Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '1rem',
            padding: '1rem',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            borderRadius: '6px',
            border: '1px solid rgba(255, 255, 255, 0.05)',
            marginBottom: '1.5rem',
          }}
        >
          {[1, 2, 3, 4].map((s) => (
            <div key={s}>
              <Skeleton variant="text" width={60} height={11} style={{ marginBottom: '4px' }} />
              <Skeleton variant="text" width={90} height={16} />
            </div>
          ))}
        </div>

        {/* Deliverables List */}
        <div style={{ marginBottom: '1.5rem' }}>
          <Skeleton variant="text" width={160} height={18} style={{ marginBottom: '1rem' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[1, 2, 3, 4].map((d) => (
              <div key={d} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Skeleton variant="circle" width={16} height={16} />
                <Skeleton variant="text" width={`${75 + (d % 3) * 10}%`} height={14} />
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', paddingTop: '1.25rem', borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
          <Skeleton variant="rect" width={120} height={38} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={140} height={38} style={{ borderRadius: '5px' }} />
        </div>
      </div>
    </div>
  );
}

export default PublicWorkspaceSkeleton;
