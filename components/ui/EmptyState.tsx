'use client';

import React from 'react';
import { FolderKanban, SearchX, X } from 'lucide-react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  onClearFilters?: () => void;
  clearFiltersLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  onClearFilters,
  clearFiltersLabel = 'Clear filters',
  action,
  className = '',
}: EmptyStateProps) {
  const defaultIcon = onClearFilters ? (
    <SearchX size={36} className="ds-empty-icon" />
  ) : (
    <FolderKanban size={36} className="ds-empty-icon" />
  );

  return (
    <div className={`ds-empty-state ${className}`.trim()} role="status">
      <div className="ds-empty-icon-wrap">{icon || defaultIcon}</div>
      <h3 className="ds-empty-title">{title}</h3>
      {description && <p className="ds-empty-desc">{description}</p>}

      {(onClearFilters || action) && (
        <div className="ds-empty-actions">
          {onClearFilters && (
            <button
              type="button"
              className="ds-btn ds-btn-outline ds-btn-sm ds-empty-clear-btn"
              onClick={onClearFilters}
            >
              <X size={14} aria-hidden="true" />
              <span>{clearFiltersLabel}</span>
            </button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
