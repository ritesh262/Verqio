'use client';

import React, { useState, useCallback, useId } from 'react';
import Link from 'next/link';
import { DollarSign, ChevronDown, ChevronUp, X, ArrowRight, Info } from 'lucide-react';

export type FinancialCardKey =
  | 'base'
  | 'approved'
  | 'pending'
  | 'confirmed'
  | 'potential';

export interface FinancialCRItem {
  id?: string;
  projectId?: string;
  project_id?: string;
  request_number?: number | string;
  title?: string;
  description?: string;
  additional_price?: number | string | null;
  status: string;
  projectName?: string;
  clientName?: string;
  [key: string]: any;
}

export interface FinancialProjectItem {
  id: string;
  projectName: string;
  clientName?: string;
  basePrice: number;
  currency?: string;
}

export interface FinancialOverviewProps {
  title?: string;
  sym: string;
  baseValue: number;
  approvedChangesTotal: number;
  pendingChangesTotal: number;
  confirmedValue: number;
  potentialValue: number;
  approvedCRs?: FinancialCRItem[];
  pendingCRs?: FinancialCRItem[];
  projectsList?: FinancialProjectItem[];
  approvedBadgeCount?: number;
  pendingBadgeCount?: number;
  baseLabel?: string;
  approvedLabel?: string;
  pendingLabel?: string;
  confirmedLabel?: string;
  potentialLabel?: string;
  className?: string;
  containerId?: string;
}

export function FinancialOverview({
  title = 'Financial Overview',
  sym = '$',
  baseValue = 0,
  approvedChangesTotal = 0,
  pendingChangesTotal = 0,
  confirmedValue = 0,
  potentialValue = 0,
  approvedCRs = [],
  pendingCRs = [],
  projectsList = [],
  approvedBadgeCount,
  pendingBadgeCount,
  baseLabel = 'Base Project Value',
  approvedLabel = 'Approved Change Value',
  pendingLabel = 'Pending Change Value',
  confirmedLabel = 'Confirmed Project Value',
  potentialLabel = 'Potential Project Value',
  className = '',
  containerId,
}: FinancialOverviewProps) {
  const [openBreakdown, setOpenBreakdown] = useState<FinancialCardKey | null>(null);
  const [showAllItems, setShowAllItems] = useState(false);
  const generatedId = useId();
  const baseId = containerId || generatedId.replace(/:/g, '');
  const breakdownPanelId = `fin-breakdown-${baseId}`;

  const toggleBreakdown = useCallback((key: FinancialCardKey) => {
    setOpenBreakdown((current) => {
      setShowAllItems(false);
      return current === key ? null : key;
    });
  }, []);

  const approvedCount =
    typeof approvedBadgeCount === 'number'
      ? approvedBadgeCount
      : approvedCRs.length;

  const pendingCount =
    typeof pendingBadgeCount === 'number'
      ? pendingBadgeCount
      : pendingCRs.length;

  return (
    <section
      className={`pd-financials-card ${className}`.trim()}
      aria-label={title}
    >
      {/* SECTION HEADER */}
      <div className="pd-financials-header">
        <div className="pd-financials-title-wrap">
          <h2 className="pd-financials-title">
            <DollarSign size={18} color="var(--ds-emerald)" />
            {title}
          </h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span className="dash-col-badge">
            {approvedCount} {approvedCount === 1 ? 'Approved' : 'Approved Changes'}
          </span>
          {pendingCount > 0 && (
            <span
              className="dash-col-badge"
              style={{
                color: 'var(--ds-amber)',
                backgroundColor: 'var(--ds-amber-subtle)',
                borderColor: 'var(--ds-amber-border)',
              }}
            >
              {pendingCount} {pendingCount === 1 ? 'Pending' : 'Pending Changes'}
            </span>
          )}
        </div>
      </div>

      {/* INFORMATIONAL CALLOUT: PROJECT VALUE ≠ ACTUAL EARNINGS */}
      <div className="pd-financials-clarity-callout" role="note">
        <div className="pd-financials-clarity-icon">
          <Info size={16} aria-hidden="true" />
        </div>
        <div className="pd-financials-clarity-text">
          <strong className="pd-financials-clarity-title">
            These figures represent project values, not actual earnings.
          </strong>
          <span className="pd-financials-clarity-desc">
            Confirmed Project Value reflects your agreed project scope and approved changes. Actual earnings are based on payments received.
          </span>
        </div>
      </div>

      {/* 5 FINANCIAL SUMMARY CARDS (NATIVE INTERACTIVE BUTTONS) */}
      <div
        className="pd-financials-grid"
        role="group"
        aria-label="Financial Summary Cards. Click any card to open breakdown."
      >
        {/* 1. Base Project Value */}
        <button
          type="button"
          aria-expanded={openBreakdown === 'base'}
          aria-controls={openBreakdown === 'base' ? breakdownPanelId : undefined}
          aria-label={`${baseLabel}: ${sym}${baseValue.toLocaleString()}. Click to view calculation breakdown.`}
          className={`pd-financial-box ${openBreakdown === 'base' ? 'is-active' : ''}`}
          onClick={() => toggleBreakdown('base')}
        >
          <div className="pd-financial-box-top">
            <span className="pd-financial-label">{baseLabel}</span>
            <span className="pd-financial-expand-icon" aria-hidden="true">
              {openBreakdown === 'base' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          <div className="pd-financial-value">
            {sym}{baseValue.toLocaleString()}
          </div>
          <p className="pd-financial-subtext">Original agreed scope.</p>
        </button>

        {/* 2. Approved Change Value */}
        <button
          type="button"
          aria-expanded={openBreakdown === 'approved'}
          aria-controls={openBreakdown === 'approved' ? breakdownPanelId : undefined}
          aria-label={`${approvedLabel}: +${sym}${approvedChangesTotal.toLocaleString()}. Click to view calculation breakdown.`}
          className={`pd-financial-box ${openBreakdown === 'approved' ? 'is-active' : ''}`}
          onClick={() => toggleBreakdown('approved')}
        >
          <div className="pd-financial-box-top">
            <span className="pd-financial-label">{approvedLabel}</span>
            <span className="pd-financial-expand-icon" aria-hidden="true">
              {openBreakdown === 'approved' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          <div className="pd-financial-value is-emerald">
            +{sym}{approvedChangesTotal.toLocaleString()}
          </div>
          <p className="pd-financial-subtext">
            Additional value from approved scope changes.
          </p>
        </button>

        {/* 3. Pending Change Value */}
        <button
          type="button"
          aria-expanded={openBreakdown === 'pending'}
          aria-controls={openBreakdown === 'pending' ? breakdownPanelId : undefined}
          aria-label={`${pendingLabel}: +${sym}${pendingChangesTotal.toLocaleString()}. Click to view calculation breakdown.`}
          className={`pd-financial-box is-pending ${openBreakdown === 'pending' ? 'is-active' : ''}`}
          onClick={() => toggleBreakdown('pending')}
        >
          <div className="pd-financial-box-top">
            <span className="pd-financial-label" style={{ color: 'var(--ds-amber)' }}>
              {pendingLabel}
            </span>
            <span className="pd-financial-expand-icon is-amber" aria-hidden="true">
              {openBreakdown === 'pending' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          <div className="pd-financial-value is-amber">
            +{sym}{pendingChangesTotal.toLocaleString()}
          </div>
          <p className="pd-financial-subtext">
            Potential additional value awaiting approval.
          </p>
        </button>

        {/* 4. Confirmed Project Value */}
        <button
          type="button"
          aria-expanded={openBreakdown === 'confirmed'}
          aria-controls={openBreakdown === 'confirmed' ? breakdownPanelId : undefined}
          aria-label={`${confirmedLabel}: ${sym}${confirmedValue.toLocaleString()}. Click to view calculation breakdown.`}
          className={`pd-financial-box is-confirmed ${openBreakdown === 'confirmed' ? 'is-active' : ''}`}
          onClick={() => toggleBreakdown('confirmed')}
        >
          <div className="pd-financial-box-top">
            <span className="pd-financial-label" style={{ color: 'var(--ds-emerald-light)' }}>
              {confirmedLabel}
            </span>
            <span className="pd-financial-expand-icon is-emerald" aria-hidden="true">
              {openBreakdown === 'confirmed' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          <div className="pd-financial-value is-emerald">
            {sym}{confirmedValue.toLocaleString()}
          </div>
          <p className="pd-financial-subtext">Base project value + approved changes.</p>
        </button>

        {/* 5. Potential Project Value */}
        <button
          type="button"
          aria-expanded={openBreakdown === 'potential'}
          aria-controls={openBreakdown === 'potential' ? breakdownPanelId : undefined}
          aria-label={`${potentialLabel}: ${sym}${potentialValue.toLocaleString()}. Click to view calculation breakdown.`}
          className={`pd-financial-box is-potential ${openBreakdown === 'potential' ? 'is-active' : ''}`}
          onClick={() => toggleBreakdown('potential')}
        >
          <div className="pd-financial-box-top">
            <span className="pd-financial-label" style={{ color: 'var(--ds-sky)' }}>
              {potentialLabel}
            </span>
            <span className="pd-financial-expand-icon is-sky" aria-hidden="true">
              {openBreakdown === 'potential' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          <div className="pd-financial-value is-sky">
            {sym}{potentialValue.toLocaleString()}
          </div>
          <p className="pd-financial-subtext">Confirmed value + pending changes if approved.</p>
        </button>
      </div>

      {/* EXPANDABLE BREAKDOWN PANEL */}
      {openBreakdown !== null && (
        <div
          id={breakdownPanelId}
          className="pd-financial-breakdown-wrapper"
          role="region"
          aria-live="polite"
        >
          <div className="pd-financial-breakdown-panel">
            {/* PANEL HEADER */}
            <div className="pd-financial-breakdown-header">
              <div className="pd-financial-breakdown-title-wrap">
                <h3 className="pd-financial-breakdown-title">
                  {openBreakdown === 'base' && baseLabel}
                  {openBreakdown === 'approved' && 'Approved Changes Breakdown'}
                  {openBreakdown === 'pending' && 'Pending Changes Breakdown'}
                  {openBreakdown === 'confirmed' && 'Confirmed Value Calculation'}
                  {openBreakdown === 'potential' && 'Potential Value Calculation'}
                </h3>
                <span className="pd-financial-breakdown-subtitle">
                  {openBreakdown === 'base' && 'Source: Original contract baseline'}
                  {openBreakdown === 'approved' && 'Source: Signed & approved change requests'}
                  {openBreakdown === 'pending' && 'Source: Active quotes awaiting client approval'}
                  {openBreakdown === 'confirmed' && 'Formula: Base Value + Approved Changes'}
                  {openBreakdown === 'potential' && 'Formula: Confirmed Value + Pending Changes'}
                </span>
              </div>
              <button
                type="button"
                className="pd-financial-breakdown-close"
                onClick={() => setOpenBreakdown(null)}
                aria-label="Close calculation breakdown"
                title="Close breakdown"
              >
                <X size={15} />
              </button>
            </div>

            {/* PANEL CONTENT BY CARD TYPE */}

            {/* 1. BASE PROJECT VALUE BREAKDOWN */}
            {openBreakdown === 'base' && (
              <div className="pd-financial-breakdown-body">
                {projectsList && projectsList.length > 1 ? (
                  <>
                    <ul className="pd-financial-breakdown-list">
                      {(showAllItems ? projectsList : projectsList.slice(0, 5)).map((p) => (
                        <li key={p.id} className="pd-financial-breakdown-row">
                          <div className="pd-financial-breakdown-row-label">
                            <strong>{p.projectName}</strong>
                            {p.clientName && (
                              <span className="pd-financial-breakdown-project-tag">
                                ({p.clientName})
                              </span>
                            )}
                          </div>
                          <div className="pd-financial-breakdown-row-right">
                            <span className="pd-financial-breakdown-row-value">
                              {sym}{Number(p.basePrice || 0).toLocaleString()}
                            </span>
                            {p.id && (
                              <Link
                                href={`/projects/${p.id}`}
                                className="pd-financial-breakdown-action"
                                aria-label={`View project ${p.projectName}`}
                              >
                                <span>View project</span>
                                <ArrowRight size={12} aria-hidden="true" />
                              </Link>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                    {projectsList.length > 5 && (
                      <button
                        type="button"
                        className="pd-financial-breakdown-toggle-btn"
                        onClick={() => setShowAllItems((prev) => !prev)}
                        aria-expanded={showAllItems}
                      >
                        {showAllItems
                          ? 'Show less ↑'
                          : `Show all ${projectsList.length} projects ↓`}
                      </button>
                    )}
                  </>
                ) : (
                  <ul className="pd-financial-breakdown-list">
                    <li className="pd-financial-breakdown-row">
                      <div className="pd-financial-breakdown-row-label">
                        <span>Original agreed scope</span>
                      </div>
                      <div className="pd-financial-breakdown-row-right">
                        <span className="pd-financial-breakdown-row-value">
                          {sym}{baseValue.toLocaleString()}
                        </span>
                      </div>
                    </li>
                  </ul>
                )}

                <hr className="pd-financial-breakdown-divider" />

                <div className="pd-financial-breakdown-total-row">
                  <span>Total Base Value</span>
                  <span className="pd-financial-breakdown-total-value">
                    {sym}{baseValue.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* 2. APPROVED CHANGE REVENUE BREAKDOWN */}
            {openBreakdown === 'approved' && (
              <div className="pd-financial-breakdown-body">
                {approvedCRs.length === 0 ? (
                  <p className="pd-financial-breakdown-empty">No approved changes yet.</p>
                ) : (
                  <>
                    <ul className="pd-financial-breakdown-list">
                      {(showAllItems ? approvedCRs : approvedCRs.slice(0, 5)).map((cr, idx) => {
                        const projectId = cr.projectId || cr.project_id;
                        const crNum = String(cr.request_number || idx + 1).padStart(3, '0');
                        return (
                          <li key={cr.id || idx} className="pd-financial-breakdown-row">
                            <div className="pd-financial-breakdown-row-label">
                              <span>
                                CR #{crNum}
                                {cr.title ? ` — ${cr.title}` : ''}
                              </span>
                              {cr.projectName && (
                                <span className="pd-financial-breakdown-project-tag">
                                  ({cr.projectName})
                                </span>
                              )}
                            </div>
                            <div className="pd-financial-breakdown-row-right">
                              <span className="pd-financial-breakdown-row-value is-emerald">
                                +{sym}{Number(cr.additional_price || 0).toLocaleString()}
                              </span>
                              {projectId && (
                                <Link
                                  href={`/projects/${projectId}`}
                                  className="pd-financial-breakdown-action"
                                  aria-label={`View project for CR #${crNum}${cr.title ? ` — ${cr.title}` : ''}`}
                                >
                                  <span>View project</span>
                                  <ArrowRight size={12} aria-hidden="true" />
                                </Link>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {approvedCRs.length > 5 && (
                      <button
                        type="button"
                        className="pd-financial-breakdown-toggle-btn"
                        onClick={() => setShowAllItems((prev) => !prev)}
                        aria-expanded={showAllItems}
                      >
                        {showAllItems
                          ? 'Show less ↑'
                          : `Show all ${approvedCRs.length} approved changes ↓`}
                      </button>
                    )}
                  </>
                )}

                <hr className="pd-financial-breakdown-divider" />

                <div className="pd-financial-breakdown-total-row">
                  <span>Approved total</span>
                  <span className="pd-financial-breakdown-total-value is-emerald">
                    +{sym}{approvedChangesTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* 3. PENDING CHANGE REVENUE BREAKDOWN */}
            {openBreakdown === 'pending' && (
              <div className="pd-financial-breakdown-body">
                {pendingCRs.length === 0 ? (
                  <p className="pd-financial-breakdown-empty">No pending changes.</p>
                ) : (
                  <>
                    <ul className="pd-financial-breakdown-list">
                      {(showAllItems ? pendingCRs : pendingCRs.slice(0, 5)).map((cr, idx) => {
                        const projectId = cr.projectId || cr.project_id;
                        const crNum = String(cr.request_number || idx + 1).padStart(3, '0');
                        return (
                          <li key={cr.id || idx} className="pd-financial-breakdown-row">
                            <div className="pd-financial-breakdown-row-label">
                              <span>
                                CR #{crNum}
                                {cr.title ? ` — ${cr.title}` : ''}
                              </span>
                              {cr.projectName && (
                                <span className="pd-financial-breakdown-project-tag">
                                  ({cr.projectName})
                                </span>
                              )}
                            </div>
                            <div className="pd-financial-breakdown-row-right">
                              <span className="pd-financial-breakdown-row-value is-amber">
                                +{sym}{Number(cr.additional_price || 0).toLocaleString()}
                              </span>
                              {projectId && (
                                <Link
                                  href={`/projects/${projectId}`}
                                  className="pd-financial-breakdown-action"
                                  aria-label={`View project for CR #${crNum}${cr.title ? ` — ${cr.title}` : ''}`}
                                >
                                  <span>View project</span>
                                  <ArrowRight size={12} aria-hidden="true" />
                                </Link>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {pendingCRs.length > 5 && (
                      <button
                        type="button"
                        className="pd-financial-breakdown-toggle-btn"
                        onClick={() => setShowAllItems((prev) => !prev)}
                        aria-expanded={showAllItems}
                      >
                        {showAllItems
                          ? 'Show less ↑'
                          : `Show all ${pendingCRs.length} pending changes ↓`}
                      </button>
                    )}
                  </>
                )}

                <hr className="pd-financial-breakdown-divider" />

                <div className="pd-financial-breakdown-total-row">
                  <span>Pending total</span>
                  <span className="pd-financial-breakdown-total-value is-amber">
                    +{sym}{pendingChangesTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* 4. CONFIRMED PROJECT VALUE BREAKDOWN */}
            {openBreakdown === 'confirmed' && (
              <div className="pd-financial-breakdown-body">
                <ul className="pd-financial-breakdown-list">
                  <li className="pd-financial-breakdown-row">
                    <div className="pd-financial-breakdown-row-label">
                      <span>Base project value</span>
                    </div>
                    <div className="pd-financial-breakdown-row-right">
                      <span className="pd-financial-breakdown-row-value">
                        {sym}{baseValue.toLocaleString()}
                      </span>
                    </div>
                  </li>
                  <li className="pd-financial-breakdown-row">
                    <div className="pd-financial-breakdown-row-label">
                      <span>Approved changes ({approvedCount})</span>
                    </div>
                    <div className="pd-financial-breakdown-row-right">
                      <span className="pd-financial-breakdown-row-value is-emerald">
                        +{sym}{approvedChangesTotal.toLocaleString()}
                      </span>
                    </div>
                  </li>
                </ul>

                <hr className="pd-financial-breakdown-divider" />

                <div className="pd-financial-breakdown-total-row">
                  <span>Confirmed total</span>
                  <span className="pd-financial-breakdown-total-value is-emerald">
                    {sym}{confirmedValue.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* 5. POTENTIAL PROJECT VALUE BREAKDOWN */}
            {openBreakdown === 'potential' && (
              <div className="pd-financial-breakdown-body">
                <ul className="pd-financial-breakdown-list">
                  <li className="pd-financial-breakdown-row">
                    <div className="pd-financial-breakdown-row-label">
                      <span>Confirmed project value</span>
                    </div>
                    <div className="pd-financial-breakdown-row-right">
                      <span className="pd-financial-breakdown-row-value">
                        {sym}{confirmedValue.toLocaleString()}
                      </span>
                    </div>
                  </li>
                  <li className="pd-financial-breakdown-row">
                    <div className="pd-financial-breakdown-row-label">
                      <span>Pending changes ({pendingCount})</span>
                    </div>
                    <div className="pd-financial-breakdown-row-right">
                      <span className="pd-financial-breakdown-row-value is-sky">
                        +{sym}{pendingChangesTotal.toLocaleString()}
                      </span>
                    </div>
                  </li>
                </ul>

                <hr className="pd-financial-breakdown-divider" />

                <div className="pd-financial-breakdown-total-row">
                  <span>Potential total</span>
                  <span className="pd-financial-breakdown-total-value is-sky">
                    {sym}{potentialValue.toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
