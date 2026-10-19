'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';

interface ProjectActionsProps {
  onRefresh: () => void | Promise<void>;
  refreshing?: boolean;
  onCopyLink: () => void;
  previewUrl: string;
  onDownloadPDF: () => void;
  downloadingPDF?: boolean;
  onOpenRevise?: () => void;
  canEditScope?: boolean;
  isDeclined?: boolean;
  onOpenNewCR?: () => void;
  canCreateCR?: boolean;
  onOpenComplete?: () => void;
  canMarkComplete?: boolean;
  onDeleteProject: () => void;
  deletingProject?: boolean;
}

export function ProjectActions({
  onRefresh,
  refreshing = false,
  onCopyLink,
  previewUrl,
  onDownloadPDF,
  downloadingPDF = false,
  onOpenRevise,
  canEditScope = false,
  isDeclined = false,
  onOpenNewCR,
  canCreateCR = false,
  onOpenComplete,
  canMarkComplete = false,
  onDeleteProject,
  deletingProject = false,
}: ProjectActionsProps) {
  return (
    <div className="fl-actions">
      <div className="fl-actions-toolbar">
        {/* UTILITY ACTIONS (Strict Order 1 to 5) */}
        <div className="fl-utility-group">
          {/* 1. Refresh */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
            leftIcon={
              <svg
                className={refreshing ? 'fl-spinning' : ''}
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
            }
          >
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>

          {/* 2. Copy Client Link */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onCopyLink}
            leftIcon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            }
          >
            Copy Client Link
          </Button>

          {/* 3. Preview Client Page */}
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="ds-btn ds-btn-outline ds-btn-sm fl-btn-preview"
          >
            <span>Preview Client Page ↗</span>
          </a>

          {/* 4. PDF Export */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onDownloadPDF}
            disabled={downloadingPDF}
            leftIcon={<span style={{ fontSize: '0.875rem' }}>📄</span>}
          >
            {downloadingPDF ? 'Generating...' : 'PDF Export'}
          </Button>

          {/* 5. Edit Scope (when available) */}
          {canEditScope && onOpenRevise && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenRevise}
              leftIcon={<span style={{ fontSize: '0.875rem' }}>✏️</span>}
            >
              {isDeclined ? 'Revise & Resend' : 'Edit Scope'}
            </Button>
          )}
        </div>

        {/* PROJECT ACTIONS (Strict Order 6 to 8) */}
        <div className="fl-primary-group">
          {/* 6. New Change Request */}
          {canCreateCR && onOpenNewCR && (
            <Button
              variant="primary"
              size="sm"
              className="fl-btn-cr"
              onClick={onOpenNewCR}
              leftIcon={<span style={{ fontSize: '1rem', fontWeight: 800 }}>+</span>}
            >
              New Change Request
            </Button>
          )}

          {/* 7. Mark Project Complete (when available) */}
          {canMarkComplete && onOpenComplete && (
            <Button
              variant="primary"
              size="sm"
              className="fl-btn-complete"
              onClick={onOpenComplete}
              leftIcon={<span>✓</span>}
            >
              Mark Project Complete
            </Button>
          )}

          {/* 8. Delete Project */}
          <Button
            variant="outline-danger"
            size="sm"
            className="fl-btn-delete"
            onClick={onDeleteProject}
            disabled={deletingProject}
            leftIcon={<span style={{ fontSize: '0.875rem' }}>🗑️</span>}
          >
            {deletingProject ? 'Deleting...' : 'Delete Project'}
          </Button>
        </div>
      </div>
    </div>
  );
}
