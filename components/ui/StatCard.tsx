'use client';

import React from 'react';

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  highlight?: boolean;
  variant?: 'default' | 'success' | 'warning' | 'danger';
}

export function StatCard({
  label,
  value,
  subtitle,
  trend,
  highlight = false,
  variant = 'default',
  className = '',
  ...props
}: StatCardProps) {
  const variantClass = `ds-stat-card-${variant}`;
  const highlightClass = highlight ? 'ds-stat-card-highlight' : '';

  return (
    <div
      className={`ds-stat-card ${variantClass} ${highlightClass} ${className}`.trim()}
      {...props}
    >
      <span className="ds-stat-card-label">{label}</span>
      <div className="ds-stat-card-value-row">
        <div className="ds-stat-card-value">{value}</div>
        {trend && (
          <span
            className={`ds-stat-card-trend ${
              trend.isPositive ? 'ds-stat-card-trend-up' : 'ds-stat-card-trend-down'
            }`}
          >
            {trend.value}
          </span>
        )}
      </div>
      {subtitle && <span className="ds-stat-card-sub">{subtitle}</span>}
    </div>
  );
}
