'use client';

import React from 'react';
import { Card, CardHeader, CardBody, Button } from '@/components/ui';

interface ScopeSummaryProps {
  projectName: string;
  clientName: string;
  currency: string;
  price: number;
  sym: string;
  included: string[];
  excluded: string[];
  revisionRounds: number;
  deadline?: string;
  scopeViewedAt?: string;
  formatViewedDate: (isoStr?: string) => string;
  isApproved?: boolean;
  isDeclined?: boolean;
  isCompleted?: boolean;
  canEditScope?: boolean;
  canMarkComplete?: boolean;
  onOpenRevise?: () => void;
  onOpenComplete?: () => void;
}

export function ScopeSummary({
  projectName,
  clientName,
  currency,
  price,
  sym,
  included,
  excluded,
  revisionRounds,
  deadline,
  scopeViewedAt,
  formatViewedDate,
  isApproved = false,
  isDeclined = false,
  isCompleted = false,
  canEditScope = false,
  canMarkComplete = false,
  onOpenRevise,
  onOpenComplete,
}: ScopeSummaryProps) {
  return (
    <div className="fl-scope-tab-content">
      <Card surface="surface" padding="lg" className="fl-scope-document-card">
        {/* DOCUMENT HEADER */}
        <div className="fl-scope-doc-header">
          <div className="fl-scope-doc-header-left">
            <h2 className="fl-scope-doc-title">{projectName}</h2>
            <p className="fl-scope-doc-meta">
              Prepared for <strong>{clientName}</strong> &bull; Currency: <strong>{currency}</strong>
            </p>
            {scopeViewedAt && (
              <p className="fl-scope-doc-viewed">
                ✓ Viewed by client on {formatViewedDate(scopeViewedAt)}
              </p>
            )}
          </div>
          <div className="fl-scope-doc-price-box">
            <span className="fl-scope-doc-price-tag">
              {sym}{Number(price || 0).toLocaleString()}
            </span>
            <span className="fl-scope-doc-price-sub">Fixed Project Agreement</span>
          </div>
        </div>

        {/* INCLUDED / EXCLUDED GRID */}
        <div className="fl-scope-doc-grid">
          <div className="fl-scope-col fl-scope-col-included">
            <h4 className="fl-scope-col-title fl-title-success">
              <span className="fl-col-icon">✓</span> INCLUDED DELIVERABLES
            </h4>
            <ul className="fl-scope-list">
              {included.map((item, idx) => (
                <li key={idx} className="fl-scope-list-item">
                  <span className="fl-item-icon fl-icon-check">✓</span>
                  <span className="fl-item-text">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="fl-scope-col fl-scope-col-excluded">
            <h4 className="fl-scope-col-title fl-title-danger">
              <span className="fl-col-icon">✕</span> NOT INCLUDED (PROJECT BOUNDARIES)
            </h4>
            <ul className="fl-scope-list">
              {excluded.map((item, idx) => (
                <li key={idx} className="fl-scope-list-item">
                  <span className="fl-item-icon fl-icon-cross">✕</span>
                  <span className="fl-item-text">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* TERMS GRID (EXPLICIT VERTICAL COLUMNS PREVENTING TEXT COLLISION) */}
        <div className="fl-scope-doc-terms">
          <div className="fl-term-box">
            <span className="fl-term-label">Revision Rounds</span>
            <span className="fl-term-value">{revisionRounds} rounds included</span>
          </div>
          <div className="fl-term-box">
            <span className="fl-term-label">Target Deadline</span>
            <span className="fl-term-value">{deadline || 'Flexible'}</span>
          </div>
        </div>
      </Card>

      {/* FOOTER ACTIONS */}
      <div className="fl-scope-footer-actions">
        {canEditScope && onOpenRevise && (
          <Button
            variant="secondary"
            size="md"
            onClick={onOpenRevise}
            leftIcon={<span>✏️</span>}
          >
            {isDeclined ? 'Revise & Resend Plan' : 'Edit Project Plan'}
          </Button>
        )}

        {canMarkComplete && onOpenComplete && (
          <Button
            variant="primary"
            size="md"
            onClick={onOpenComplete}
            leftIcon={<span>✓</span>}
            className="fl-btn-complete"
          >
            Mark Project Complete
          </Button>
        )}
      </div>
    </div>
  );
}
