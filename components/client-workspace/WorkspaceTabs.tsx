'use client';

import React from 'react';

export type ClientWorkspaceTabType = 'scope' | 'changes' | 'activity';
export type WorkspaceTabType = ClientWorkspaceTabType;

interface WorkspaceTabsProps {
  activeTab: ClientWorkspaceTabType;
  onTabChange?: (tab: ClientWorkspaceTabType) => void;
  onChangeTab?: (tab: ClientWorkspaceTabType) => void;
  changesCount?: number;
  crCount?: number;
  pendingCrCount?: number;
  activityCount?: number;
}

export function WorkspaceTabs({
  activeTab,
  onTabChange,
  onChangeTab,
  changesCount,
  crCount,
  activityCount = 0,
}: WorkspaceTabsProps) {
  const handleTab = onTabChange || onChangeTab || (() => {});
  const countChanges = changesCount !== undefined ? changesCount : (crCount || 0);

  return (
    <div className="cl-tabs-container" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'scope'}
        id="cl-tab-scope"
        className={`cl-tab-item ${activeTab === 'scope' ? 'cl-tab-active' : ''}`}
        onClick={() => handleTab('scope')}
      >
        <span>Scope</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'changes'}
        id="cl-tab-changes"
        className={`cl-tab-item ${activeTab === 'changes' ? 'cl-tab-active' : ''}`}
        onClick={() => handleTab('changes')}
      >
        <span className="cl-tab-label-full">Change Requests</span>
        <span className="cl-tab-label-short">Changes</span>
        {countChanges > 0 && (
          <span className={`cl-tab-count ${activeTab === 'changes' ? 'cl-tab-count-active' : ''}`}>
            {countChanges}
          </span>
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'activity'}
        id="cl-tab-activity"
        className={`cl-tab-item ${activeTab === 'activity' ? 'cl-tab-active' : ''}`}
        onClick={() => handleTab('activity')}
      >
        <span>Activity</span>
        {activityCount > 0 && (
          <span className={`cl-tab-count ${activeTab === 'activity' ? 'cl-tab-count-active' : ''}`}>
            {activityCount}
          </span>
        )}
      </button>
    </div>
  );
}
