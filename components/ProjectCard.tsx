'use client';

import React from 'react';
import Link from 'next/link';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { Badge } from '@/components/ui';

interface ProjectCardProps {
  project: {
    id: string;
    project_name: string;
    client_name: string;
    price: number;
    currency: string;
    status?: string;
    scope_status: string;
    total_value: number;
    change_count: number;
    deadline?: string;
    completed_at?: string;
    scope_viewed_at?: string;
  };
}

export function ProjectCard({ project }: ProjectCardProps) {
  const currencyConfig = SUPPORTED_CURRENCIES[project.currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;

  const isCompleted = project.status === 'completed';
  const isApproved = project.scope_status === 'scope_approved' || project.status === 'scope_approved';
  const isDeclined = project.scope_status === 'scope_declined' || project.status === 'scope_declined';

  const completedDateFormatted = project.completed_at
    ? new Date(project.completed_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <Link
      href={`/projects/${project.id}`}
      className={`fl-project-card ${isCompleted ? 'fl-project-card-completed' : ''}`}
      style={{ textDecoration: 'none' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
              {project.project_name}
            </h3>
            <span style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)' }}>
              Client: <strong style={{ color: 'var(--ds-text-primary)' }}>{project.client_name}</strong>
            </span>
          </div>
          <span style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--ds-emerald-light)', flexShrink: 0 }}>
            {sym}{Number(project.total_value).toLocaleString()}
          </span>
        </div>

        <div>
          {isCompleted && <Badge variant="success" size="sm">✓ Completed</Badge>}
          {!isCompleted && isApproved && <Badge variant="success" size="sm">🔒 Plan Approved</Badge>}
          {!isCompleted && isDeclined && <Badge variant="danger" size="sm">✕ Revisions Requested</Badge>}
          {!isCompleted && !isApproved && !isDeclined && <Badge variant="warning" size="sm">⏳ Waiting for approval</Badge>}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--ds-text-muted)', paddingTop: '0.75rem', borderTop: '1px solid var(--ds-border-subtle)', marginTop: '0.75rem' }}>
        <span>{project.change_count} change {project.change_count === 1 ? 'request' : 'requests'}</span>
        <span>
          {isCompleted ? (
            completedDateFormatted ? `Completed ${completedDateFormatted}` : '✓ Finished'
          ) : (
            project.deadline ? `Deadline: ${project.deadline}` : 'Flexible deadline'
          )}
        </span>
      </div>
    </Link>
  );
}
