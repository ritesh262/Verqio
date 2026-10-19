'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from './ToastContext';
import { Plus, Trash2, Info, AlertTriangle } from 'lucide-react';
import {
  SCOPE_MAX_ITEMS,
  SCOPE_MAX_ITEM_CHARS,
  SCOPE_MAX_NAME_CHARS,
  SCOPE_MAX_DESC_CHARS,
  SCOPE_MAX_REVISION_ROUNDS,
  SCOPE_MIN_REVISION_ROUNDS,
} from '@/lib/limits';
import { getTodayDateString, isDateInPast } from '@/lib/date';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ReviseScopeModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: {
    id: string;
    project_name: string;
    client_name: string;
    client_email?: string;
    price: number;
    currency: string;
    deadline?: string;
    status?: string;
    scope_status?: string;
    revision_rounds?: number;
    additional_rate?: number;
    decline_reason?: string;
    description?: string;
    deliverables: string[];
    included: string[];
    excluded: string[];
  };
  onSuccess: () => void;
}

// ─── Shared input style (Verqio dark palette) ─────────────────────────────────

const INPUT: React.CSSProperties = {
  width: '100%',
  height: '36px',
  padding: '0 10px',
  borderRadius: 'var(--ds-radius-md, 6px)',
  backgroundColor: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
  color: 'var(--ds-text-primary, #F8FAFC)',
  fontSize: '0.8125rem',
  outline: 'none',
  boxSizing: 'border-box' as const,
  fontFamily: 'inherit',
};

const LABEL: React.CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 600,
  textTransform: 'uppercase' as const,
  letterSpacing: '0.06em',
  color: 'var(--ds-text-muted, #94A3B8)',
  margin: 0,
};

const counter = (atLimit: boolean): React.CSSProperties => ({
  fontSize: '0.7rem',
  color: atLimit ? 'var(--ds-emerald-light, #34D399)' : 'var(--ds-text-muted, #64748B)',
  userSelect: 'none',
  pointerEvents: 'none',
  flexShrink: 0,
});

// ─── Component ────────────────────────────────────────────────────────────────

export function ReviseScopeModal({
  isOpen,
  onClose,
  project,
  onSuccess,
}: ReviseScopeModalProps) {
  const [mounted, setMounted] = useState(false);
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const initFormData = () => ({
    name: project.project_name || '',
    price: String(project.price || ''),
    deadline: project.deadline || '',
    revision_rounds: Math.min(
      Math.max(project.revision_rounds ?? 2, SCOPE_MIN_REVISION_ROUNDS),
      SCOPE_MAX_REVISION_ROUNDS
    ),
    additional_rate: project.additional_rate ?? 75,
    description: project.description || '',
    deliverables:
      project.deliverables && project.deliverables.length > 0
        ? [...project.deliverables]
        : [''],
    included:
      project.included && project.included.length > 0
        ? [...project.included]
        : [''],
    excluded:
      project.excluded && project.excluded.length > 0
        ? [...project.excluded]
        : [''],
  });

  const [formData, setFormData] = useState(initFormData);

  useEffect(() => {
    if (!isOpen) return;
    setFormData(initFormData());

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey, true);

    return () => {
      document.removeEventListener('keydown', handleKey, true);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, project]);

  if (!isOpen) return null;

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const setArray = (
    field: 'deliverables' | 'included' | 'excluded',
    index: number,
    value: string
  ) => {
    const clamped = value.slice(0, SCOPE_MAX_ITEM_CHARS);
    setFormData((prev) => {
      const next = [...prev[field]];
      next[index] = clamped;
      return { ...prev, [field]: next };
    });
  };

  const addItem = (field: 'deliverables' | 'included' | 'excluded') => {
    setFormData((prev) => {
      if (prev[field].length >= SCOPE_MAX_ITEMS) return prev;
      return { ...prev, [field]: [...prev[field], ''] };
    });
  };

  const removeItem = (
    field: 'deliverables' | 'included' | 'excluded',
    index: number
  ) => {
    setFormData((prev) => {
      if (prev[field].length <= 1) return prev;
      return { ...prev, [field]: prev[field].filter((_, i) => i !== index) };
    });
  };

  // ─── Save handler (business logic preserved exactly) ──────────────────────

  const handleSave = async (resend: boolean) => {
    if (
      project.scope_status === 'scope_approved' ||
      project.status === 'scope_approved'
    ) {
      showToast(
        'Approved scopes are locked. Please create a change request for extra work.',
        'error'
      );
      onClose();
      return;
    }

    if (!formData.name.trim() || !formData.price || Number(formData.price) <= 0) {
      showToast('Please enter a valid project name and price.', 'error');
      return;
    }

    if (formData.name.trim().length > SCOPE_MAX_NAME_CHARS) {
      showToast(`Project name must be ${SCOPE_MAX_NAME_CHARS} characters or fewer.`, 'error');
      return;
    }

    if (formData.deadline && formData.deadline !== project.deadline && isDateInPast(formData.deadline)) {
      showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
      return;
    }

    if (formData.description.length > SCOPE_MAX_DESC_CHARS) {
      showToast(`Description must be ${SCOPE_MAX_DESC_CHARS.toLocaleString()} characters or fewer.`, 'error');
      return;
    }

    const activeDeliverables = formData.deliverables
      .map((d) => d.trim().slice(0, SCOPE_MAX_ITEM_CHARS))
      .filter((d) => d.length > 0)
      .slice(0, SCOPE_MAX_ITEMS);

    if (activeDeliverables.length === 0) {
      showToast('Please add at least one deliverable.', 'error');
      return;
    }

    const activeIncluded = formData.included
      .map((i) => i.trim().slice(0, SCOPE_MAX_ITEM_CHARS))
      .filter((i) => i.length > 0)
      .slice(0, SCOPE_MAX_ITEMS);

    const activeExcluded = formData.excluded
      .map((e) => e.trim().slice(0, SCOPE_MAX_ITEM_CHARS))
      .filter((e) => e.length > 0)
      .slice(0, SCOPE_MAX_ITEMS);

    const revRounds = Math.min(
      Math.max(Number(formData.revision_rounds) || 0, SCOPE_MIN_REVISION_ROUNDS),
      SCOPE_MAX_REVISION_ROUNDS
    );

    try {
      setLoading(true);
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim().slice(0, SCOPE_MAX_NAME_CHARS),
          price: Number(formData.price),
          deadline: formData.deadline || undefined,
          revision_rounds: revRounds,
          additional_rate: Number(formData.additional_rate) || 0,
          description: formData.description.trim() || undefined,
          deliverables: activeDeliverables,
          included: activeIncluded,
          excluded: activeExcluded,
          resend,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update scope');

      showToast(
        resend
          ? 'Project plan revised and resent to client!'
          : 'Project plan saved successfully.',
        'success'
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ─── List section helper ───────────────────────────────────────────────────

  function ListSection({
    field,
    label,
    labelColor,
    addLabel,
    placeholder,
    addBtnColor,
  }: {
    field: 'deliverables' | 'included' | 'excluded';
    label: string;
    labelColor?: string;
    addLabel: string;
    placeholder: (i: number) => string;
    addBtnColor?: string;
  }) {
    const items = formData[field];
    const atLimit = items.length >= SCOPE_MAX_ITEMS;

    return (
      <div style={{ marginBottom: '1.25rem' }}>
        {/* Header row: label left, count + add button right */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '6px',
            gap: '8px',
          }}
        >
          <span style={{ ...LABEL, color: labelColor || LABEL.color }}>
            {label}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
            <span style={counter(atLimit)}>
              {items.length} / {SCOPE_MAX_ITEMS}
            </span>
            <button
              type="button"
              onClick={() => addItem(field)}
              disabled={atLimit}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: atLimit
                  ? 'var(--ds-text-muted, #64748B)'
                  : (addBtnColor || 'var(--ds-emerald-light, #34D399)'),
                background: 'transparent',
                border: 'none',
                cursor: atLimit ? 'not-allowed' : 'pointer',
                opacity: atLimit ? 0.5 : 1,
                padding: 0,
              }}
              title={atLimit ? `Maximum ${SCOPE_MAX_ITEMS} items` : undefined}
            >
              <Plus size={12} />
              {addLabel}
            </button>
          </div>
        </div>

        {atLimit && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.7rem',
              color: 'var(--ds-text-muted, #94A3B8)',
              marginBottom: '6px',
            }}
          >
            <Info size={11} style={{ color: 'var(--ds-emerald-light, #34D399)', flexShrink: 0 }} />
            Maximum {SCOPE_MAX_ITEMS} items allowed.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map((item, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              {/* Input + counter stacked vertically */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <input
                  type="text"
                  maxLength={SCOPE_MAX_ITEM_CHARS}
                  value={item}
                  onChange={(e) => setArray(field, idx, e.target.value)}
                  placeholder={placeholder(idx)}
                  style={{
                    ...INPUT,
                    /* normal padding — no right-padding needed for the counter */
                    paddingRight: '10px',
                  }}
                />
                {/* Counter below the input — same container width, so flex-end = right edge of input */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={counter(item.length >= SCOPE_MAX_ITEM_CHARS)}>
                    {item.length} / {SCOPE_MAX_ITEM_CHARS}
                  </span>
                </div>
              </div>
              {/* Trash button aligns with the input row, not the counter */}
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeItem(field, idx)}
                  aria-label={`Remove item ${idx + 1}`}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--ds-text-muted, #94A3B8)',
                    cursor: 'pointer',
                    padding: '4px',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    /* nudge button to center it against the 36px input, not the counter */
                    marginTop: '7px',
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revise-modal-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="ds-modal-container ds-modal-lg"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}
      >
        {/* HEADER */}
        <div className="ds-modal-header" style={{ flexShrink: 0 }}>
          <div className="ds-modal-title-group">
            <h3 id="revise-modal-title" className="ds-modal-title">
              Revise Project Plan
            </h3>
            <p className="ds-modal-subtitle">
              Adjust deliverables, pricing, and boundaries for{' '}
              <strong>{project.client_name}</strong>.
            </p>
          </div>
          <button
            type="button"
            className="ds-modal-close-btn"
            onClick={onClose}
            aria-label="Close"
            disabled={loading}
          >
            ✕
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave(true);
          }}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        >
          {/* SCROLLABLE BODY */}
          <div
            className="ds-modal-body"
            style={{
              overflowY: 'auto',
              flex: '1 1 auto',
              minHeight: 0,
              padding: '1.25rem 1.5rem',
              boxSizing: 'border-box',
            }}
          >
            {/* Client decline reason */}
            {project.decline_reason && (
              <div
                style={{
                  background: 'var(--ds-rose-subtle, rgba(239,68,68,.12))',
                  border: '1px solid var(--ds-rose-border, rgba(239,68,68,.28))',
                  borderRadius: 'var(--ds-radius-sm, 6px)',
                  padding: '0.875rem 1rem',
                  marginBottom: '1.25rem',
                }}
              >
                <h4
                  style={{
                    color: 'var(--ds-rose-light, #F87171)',
                    margin: '0 0 0.25rem',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <AlertTriangle size={14} />
                  Client Feedback &amp; Requested Changes:
                </h4>
                <div
                  style={{
                    color: 'var(--ds-text-primary, #F8FAFC)',
                    fontSize: '0.875rem',
                    fontStyle: 'italic',
                    overflowWrap: 'anywhere',
                  }}
                >
                  &ldquo;{project.decline_reason}&rdquo;
                </div>
              </div>
            )}

            {/* ── ROW 1: Name / Price / Deadline ── */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
                gap: '0.875rem',
                marginBottom: '1rem',
              }}
            >
              {/* Project Name */}
              <div>
                <div style={{ marginBottom: '5px' }}>
                  <span style={LABEL}>
                    Project Name{' '}
                    <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
                  </span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={SCOPE_MAX_NAME_CHARS}
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value.slice(0, SCOPE_MAX_NAME_CHARS) })
                  }
                  placeholder="e.g. Website Redesign"
                  style={INPUT}
                />
                {/* Counter is a sibling of the input inside the same div → guaranteed identical width */}
                <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={counter(formData.name.length >= SCOPE_MAX_NAME_CHARS)}>
                    {formData.name.length} / {SCOPE_MAX_NAME_CHARS}
                  </span>
                </div>
              </div>

              {/* Price */}
              <div>
                <div style={{ marginBottom: '5px' }}>
                  <span style={LABEL}>
                    Price ({project.currency}){' '}
                    <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
                  </span>
                </div>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  style={INPUT}
                />
              </div>

              {/* Deadline */}
              <div>
                <div style={{ marginBottom: '5px' }}>
                  <label htmlFor="revise-scope-deadline" style={LABEL}>Target Deadline</label>
                </div>
                <input
                  id="revise-scope-deadline"
                  type="date"
                  className="date-picker-input"
                  value={formData.deadline}
                  min={getTodayDateString()}
                  onClick={(e) => {
                    try {
                      (e.currentTarget as any).showPicker?.();
                    } catch {}
                  }}
                  onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                  style={{ ...INPUT, cursor: 'pointer', colorScheme: 'dark' }}
                />
              </div>
            </div>

            {/* ── ROW 2: Revision Rounds / Additional Rate ── */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
                gap: '0.875rem',
                marginBottom: '1.25rem',
              }}
            >
              {/* Revision Rounds */}
              <div>
                <div style={{ marginBottom: '5px' }}>
                  <span style={LABEL}>Revision Rounds</span>
                </div>
                <input
                  type="number"
                  min={SCOPE_MIN_REVISION_ROUNDS}
                  max={SCOPE_MAX_REVISION_ROUNDS}
                  step="1"
                  value={formData.revision_rounds}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setFormData({ ...formData, revision_rounds: 0 });
                      return;
                    }
                    const n = parseInt(raw, 10);
                    if (isNaN(n)) return;
                    setFormData({
                      ...formData,
                      revision_rounds: Math.min(
                        Math.max(n, SCOPE_MIN_REVISION_ROUNDS),
                        SCOPE_MAX_REVISION_ROUNDS
                      ),
                    });
                  }}
                  style={INPUT}
                />
                {/* Range hint below input — sibling of input, same width guaranteed */}
                <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end', marginTop: '3px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ds-text-muted, #64748B)', userSelect: 'none', pointerEvents: 'none' }}>
                    0 – {SCOPE_MAX_REVISION_ROUNDS}
                  </span>
                </div>
              </div>

              {/* Additional Rate */}
              <div>
                <div style={{ marginBottom: '5px' }}>
                  <span style={LABEL}>
                    Additional Rate ({project.currency}/hr)
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.additional_rate}
                  onChange={(e) =>
                    setFormData({ ...formData, additional_rate: Number(e.target.value) || 0 })
                  }
                  style={INPUT}
                />
              </div>
            </div>

            {/* ── Description ── */}
            <div style={{ marginBottom: '1.25rem' }}>
              {/* Label only — counter is rendered below the textarea for pixel-perfect right-edge alignment */}
              <div style={{ marginBottom: '5px' }}>
                <span style={LABEL}>Project Overview &amp; Description</span>
              </div>
              <textarea
                maxLength={SCOPE_MAX_DESC_CHARS}
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value.slice(0, SCOPE_MAX_DESC_CHARS) })
                }
                placeholder="Outline what this project plan revision covers…"
                style={{
                  ...INPUT,
                  height: 'auto',
                  minHeight: '120px',
                  padding: '8px 10px',
                  resize: 'vertical',
                  lineHeight: '1.5',
                }}
              />
              {/* Counter shares the same parent width as the textarea → flex-end = textarea right edge */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span style={counter(formData.description.length >= SCOPE_MAX_DESC_CHARS)}>
                  {formData.description.length} / {SCOPE_MAX_DESC_CHARS.toLocaleString()}
                </span>
              </div>
            </div>

            {/* ── Deliverables ── */}
            <ListSection
              field="deliverables"
              label="Deliverables (Core Outputs) *"
              addLabel="Add Deliverable"
              placeholder={(i) => `e.g. Deliverable #${i + 1}`}
            />

            {/* ── What's Included ── */}
            <ListSection
              field="included"
              label="What's Included"
              labelColor="var(--ds-emerald-light, #34D399)"
              addBtnColor="var(--ds-emerald-light, #34D399)"
              addLabel="Add Item"
              placeholder={() => 'e.g. Responsive mobile layouts'}
            />

            {/* ── What's NOT Included ── */}
            <ListSection
              field="excluded"
              label="What's NOT Included (Project Boundaries)"
              labelColor="var(--ds-rose-light, #F87171)"
              addBtnColor="var(--ds-rose-light, #F87171)"
              addLabel="Add Item"
              placeholder={() => 'e.g. Backend custom API development'}
            />
          </div>

          {/* FOOTER */}
          <div
            className="ds-modal-footer"
            style={{
              flexShrink: 0,
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              padding: '1rem 1.5rem',
              borderTop: '1px solid var(--ds-border-default, rgba(255,255,255,0.08))',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-md"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-outline ds-btn-md"
              onClick={() => handleSave(false)}
              disabled={loading}
            >
              {loading ? 'Saving…' : 'Save Draft'}
            </button>
            <button
              type="submit"
              className="ds-btn ds-btn-primary ds-btn-md"
              disabled={loading}
            >
              {loading ? 'Saving…' : 'Save & Resend'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
