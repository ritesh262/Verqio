'use client';

import React from 'react';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

interface ProjectDeliverablesOverviewProps {
  deliverables: string[];
  shareUrl: string;
  onCopyLink: () => void;
  onViewScopeTab: () => void;
}

export function ProjectDeliverablesOverview({
  deliverables,
  shareUrl,
  onCopyLink,
  onViewScopeTab,
}: ProjectDeliverablesOverviewProps) {
  return (
    <div className="fl-overview-deliverables-section">
      <Card surface="surface" padding="lg" className="fl-deliverables-overview-card">
        <CardHeader className="fl-deliverables-header">
          <div>
            <h3 className="fl-deliverables-title">
              Agreed Deliverables ({deliverables.length})
            </h3>
            <p className="fl-deliverables-desc">
              Core items defined in the agreed project plan.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onViewScopeTab}
            rightIcon={<span>→</span>}
          >
            View Full Plan
          </Button>
        </CardHeader>

        <CardBody className="fl-deliverables-body">
          <div className="fl-deliverables-grid">
            {deliverables.map((item, idx) => (
              <div key={idx} className="fl-deliverable-item-box">
                <span className="fl-deliverable-bullet">•</span>
                <span className="fl-deliverable-text">{item}</span>
              </div>
            ))}
          </div>

          <div className="fl-share-box">
            <div className="fl-share-box-header">
              <label className="fl-share-label">Client Shareable Link</label>
              <span className="fl-share-hint">No login required for client</span>
            </div>
            <div className="fl-share-input-row">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="fl-share-input"
                aria-label="Client share link"
              />
              <Button variant="secondary" size="md" onClick={onCopyLink}>
                Copy Link
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
