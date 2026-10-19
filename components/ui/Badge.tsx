'use client';

import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type BadgeSize = 'sm' | 'md' | 'lg';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  pulse?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export function Badge({
  variant = 'neutral',
  size = 'md',
  dot = false,
  pulse = false,
  icon,
  className = '',
  children,
  ...props
}: BadgeProps) {
  const variantClass = `ds-badge-${variant}`;
  const sizeClass = `ds-badge-${size}`;

  return (
    <span
      className={`ds-badge ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {dot && <span className={`ds-badge-dot ${pulse ? 'ds-badge-dot-pulse' : ''}`} aria-hidden="true" />}
      {icon && <span className="ds-badge-icon" aria-hidden="true">{icon}</span>}
      <span className="ds-badge-text">{children}</span>
    </span>
  );
}
