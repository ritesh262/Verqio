'use client';

import React from 'react';

export type FreelancerTabType = 'overview' | 'scope' | 'changes' | 'activity';

interface ProjectTabsProps {
  activeTab: FreelancerTabType;
  onChange: (tab: FreelancerTabType) => void;
  changesCount: number;
  activityCount: number;
  isScopeApproved?: boolean;
  isCompleted?: boolean;
}

export function ProjectTabs({
  activeTab,
  onChange,
  changesCount,
  activityCount,
  isScopeApproved = false,
  isCompleted = false,
}: ProjectTabsProps) {
  const scopeBadge = isCompleted ? '✓' : isScopeApproved ? '🔒' : '';

  return (
    <div className="fl-tabs-container" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'overview'}
        id="fl-tab-overview"
        className={`fl-tab-item ${activeTab === 'overview' ? 'fl-tab-active' : ''}`}
        onClick={() => onChange('overview')}
      >
        <span className="fl-tab-label">Overview</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'scope'}
        id="fl-tab-scope"
        className={`fl-tab-item ${activeTab === 'scope' ? 'fl-tab-active' : ''}`}
        onClick={() => onChange('scope')}
      >
        <span className="fl-tab-label">
          Plan {scopeBadge && <span className="fl-tab-lock">{scopeBadge}</span>}
        </span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'changes'}
        id="fl-tab-changes"
        className={`fl-tab-item ${activeTab === 'changes' ? 'fl-tab-active' : ''}`}
        onClick={() => onChange('changes')}
      >
        <span className="fl-tab-label">Changes</span>
        {changesCount > 0 && (
          <span className={`fl-tab-count ${activeTab === 'changes' ? 'fl-tab-count-active' : ''}`}>
            {changesCount}
          </span>
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'activity'}
        id="fl-tab-activity"
        className={`fl-tab-item ${activeTab === 'activity' ? 'fl-tab-active' : ''}`}
        onClick={() => onChange('activity')}
      >
        <span className="fl-tab-label">Activity</span>
        {activityCount > 0 && (
          <span className={`fl-tab-count ${activeTab === 'activity' ? 'fl-tab-count-active' : ''}`}>
            {activityCount}
          </span>
        )}
      </button>
    </div>
  );
}
