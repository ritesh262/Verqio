'use client';

import React from 'react';

interface RefreshButtonProps {
  onRefresh: () => void | Promise<void>;
  refreshing?: boolean;
  className?: string;
  label?: string;
}

export function RefreshButton({
  onRefresh,
  refreshing = false,
  className = '',
  label = 'Refresh',
}: RefreshButtonProps) {
  return (
    <button
      type="button"
      className={`ds-btn-refresh ${className}`}
      onClick={onRefresh}
      disabled={refreshing}
      title="Fetch latest updates from server"
      aria-label="Refresh project data"
    >
      <svg
        className={refreshing ? 'spinning' : ''}
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
      </svg>
      <span>{refreshing ? 'Refreshing...' : label}</span>
    </button>
  );
}
