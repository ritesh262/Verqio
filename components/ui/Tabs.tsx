'use client';

import React from 'react';

export interface TabItemProps {
  id: string;
  label: React.ReactNode;
  shortLabel?: React.ReactNode;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  tabs: TabItemProps[];
  activeTab: string;
  onChange: (tabId: string) => void;
  variant?: 'segmented' | 'pills' | 'underline';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  className?: string;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = 'segmented',
  size = 'md',
  fullWidth = false,
  className = '',
}: TabsProps) {
  const variantClass = `ds-tabs-${variant}`;
  const sizeClass = `ds-tabs-${size}`;
  const widthClass = fullWidth ? 'ds-tabs-full' : '';

  return (
    <div className={`ds-tabs ${variantClass} ${sizeClass} ${widthClass} ${className}`.trim()} role="tablist">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            className={`ds-tab-item ${isActive ? 'ds-tab-active' : ''}`}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
          >
            {tab.icon && <span className="ds-tab-icon">{tab.icon}</span>}
            {tab.shortLabel ? (
              <>
                <span className="ds-tab-label-full">{tab.label}</span>
                <span className="ds-tab-label-short">{tab.shortLabel}</span>
              </>
            ) : (
              <span className="ds-tab-label">{tab.label}</span>
            )}
            {tab.count !== undefined && (
              <span className={`ds-tab-badge ${isActive ? 'ds-tab-badge-active' : ''}`}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
