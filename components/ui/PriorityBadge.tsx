'use client';

import React from 'react';

export type PriorityLevel = 'standard' | 'high' | 'urgent' | string;

export interface PriorityBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  priority?: PriorityLevel;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

export function PriorityBadge({
  priority = 'standard',
  size = 'sm',
  showLabel = true,
  className = '',
  ...props
}: PriorityBadgeProps) {
  const norm = (priority || 'standard').toLowerCase();
  const effectivePriority: 'urgent' | 'high' | 'standard' =
    norm === 'urgent' ? 'urgent' : norm === 'high' ? 'high' : 'standard';

  const label =
    effectivePriority === 'urgent'
      ? 'Urgent'
      : effectivePriority === 'high'
      ? 'High'
      : 'Standard';

  return (
    <span
      className={`ds-priority-badge is-${effectivePriority} ds-priority-${size} ${className}`.trim()}
      data-priority={effectivePriority}
      {...props}
    >
      <span className="ds-priority-dot" aria-hidden="true" />
      {showLabel && <span className="ds-priority-text">{label}</span>}
    </span>
  );
}
