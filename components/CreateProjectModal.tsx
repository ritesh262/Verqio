'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useToast } from './ToastContext';
import { CURRENCIES_LIST, formatCurrencyLabel } from '@/lib/currency';
import { SCOPE_MAX_ITEM_CHARS, SCOPE_MAX_NAME_CHARS, SCOPE_MAX_ITEMS } from '@/lib/limits';
import { CustomSelect, CustomSelectOption, PriorityBadge } from '@/components/ui';
import { getTodayDateString, isDateInPast } from '@/lib/date';

const PRIORITY_OPTIONS: CustomSelectOption<'standard' | 'high' | 'urgent'>[] = [
  { value: 'standard', label: 'Standard', description: 'Normal priority', dotColor: '#10B981' },
  { value: 'high', label: 'High', description: 'High priority', dotColor: '#F59E0B' },
  { value: 'urgent', label: 'Urgent', description: 'Highest priority', dotColor: '#EF4444' },
];

const REVISION_OPTIONS: CustomSelectOption<number>[] = [
  { value: 0, label: '0 Rounds' },
  { value: 1, label: '1 Round' },
  { value: 2, label: '2 Rounds (Standard)' },
  { value: 3, label: '3 Rounds' },
  { value: 5, label: '5 Rounds' },
];

const CURRENCY_OPTIONS: CustomSelectOption<string>[] = CURRENCIES_LIST.map((c) => ({
  value: c.code,
  label: `${c.code} (${c.symbol})`,
}));

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCurrency?: string;
}

export function CreateProjectModal({ isOpen, onClose, defaultCurrency = 'USD' }: CreateProjectModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    client_name: '',
    client_email: '',
    price: '',
    currency: defaultCurrency,
    deadline: '',
    revision_rounds: 2,
    priority: 'standard' as 'standard' | 'high' | 'urgent',
    additional_rate: 75,
    deliverables: ['5-page responsive website design', 'Custom contact form with validation', 'Mobile & tablet layout optimization'],
    included: ['5 custom page layouts', 'Mobile & desktop responsiveness', '2 rounds of revisions'],
    excluded: ['Copywriting and content creation', 'SEO keyword research', 'Domain purchase and web hosting fees'],
  });

  // Background Scroll Lock & Escape Listener
  useEffect(() => {
    if (!isOpen) return;

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleNext = () => {
    if (step === 1) {
      if (!formData.name.trim() || !formData.client_name.trim() || !formData.price || Number(formData.price) <= 0) {
        showToast('Please fill out Project Name, Client Name, and a valid Price.', 'error');
        return;
      }
      if (formData.deadline && isDateInPast(formData.deadline)) {
        showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
        return;
      }
    }
    if (step === 2) {
      const activeDeliverables = formData.deliverables.filter((d) => d.trim().length > 0);
      if (activeDeliverables.length === 0) {
        showToast('Please add at least one deliverable.', 'error');
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 5));
  };

  const handleBack = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleArrayChange = (field: 'deliverables' | 'included' | 'excluded', index: number, value: string) => {
    const truncated = value.slice(0, SCOPE_MAX_ITEM_CHARS);
    setFormData((prev) => {
      const updated = [...prev[field]];
      updated[index] = truncated;
      return { ...prev, [field]: updated };
    });
  };

  const handleAddItem = (field: 'deliverables' | 'included' | 'excluded') => {
    setFormData((prev) => {
      if (prev[field].length >= SCOPE_MAX_ITEMS) return prev;
      return {
        ...prev,
        [field]: [...prev[field], ''],
      };
    });
  };

  const handleRemoveItem = (field: 'deliverables' | 'included' | 'excluded', index: number) => {
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async () => {
    try {
      if (formData.deadline && isDateInPast(formData.deadline)) {
        showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
        return;
      }
      setLoading(true);
      const activeDeliverables = formData.deliverables.filter((d) => d.trim().length > 0);
      const activeIncluded = formData.included.filter((i) => i.trim().length > 0);
      const activeExcluded = formData.excluded.filter((e) => e.trim().length > 0);

      const payload = {
        name: formData.name.trim().slice(0, 150),
        client_name: formData.client_name.trim().slice(0, 150),
        client_email: formData.client_email.trim() || undefined,
        price: Number(formData.price),
        currency: formData.currency,
        deadline: formData.deadline || undefined,
        revision_rounds: Number(formData.revision_rounds),
        priority: formData.priority,
        additional_rate: Number(formData.additional_rate) || 75.0,
        deliverables: activeDeliverables.map((d) => d.slice(0, SCOPE_MAX_ITEM_CHARS)),
        included: activeIncluded.map((i) => i.slice(0, SCOPE_MAX_ITEM_CHARS)),
        excluded: activeExcluded.map((e) => e.slice(0, SCOPE_MAX_ITEM_CHARS)),
      };

      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || 'Failed to create project');
      }

      showToast('Project created successfully!', 'success');
      onClose();
      router.push(`/projects/${json.id}`);
    } catch (err: any) {
      showToast(err.message || 'Error creating project', 'error');
    } finally {
      setLoading(false);
    }
  };

  const sym = formatCurrencyLabel(CURRENCIES_LIST.find((c) => c.code === formData.currency) || CURRENCIES_LIST[0]).split(' ')[0];

  const modalContent = (
    <div className="modal-backdrop modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card wiz-modal-card">
        {/* HEADER & STEPS */}
        <div className="modal-header">
          <div>
            <h3 className="text-lg font-bold">Create New Project</h3>
            <span className="text-xs text-secondary">Step {step} of 5 &bull; Project details</span>
          </div>
          <button className="modal-close-btn modal-close" onClick={onClose} disabled={loading} aria-label="Close">
            &times;
          </button>
        </div>

        {/* STEP PROGRESS BAR */}
        <div className="wiz-progress-bar">
          <div className="wiz-progress-fill" style={{ width: `${(step / 5) * 100}%` }} />
        </div>

        {/* BODY */}
        <div className="modal-body">
          {/* STEP 1: BASICS */}
          {step === 1 && (
            <div>
              <div className="form-row">
                <div className="form-group col-6">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ margin: 0 }}>Project Name *</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                      <span style={{ fontSize: '0.72rem', color: formData.name.length >= 150 ? 'var(--ds-rose-light, #F87171)' : 'var(--ds-text-muted, #64748B)', fontVariantNumeric: 'tabular-nums' }}>
                        {formData.name.length} / 150
                      </span>
                    </div>
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={150}
                    placeholder="e.g. Website Redesign"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group col-6">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ margin: 0 }}>Client Name *</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                      <span style={{ fontSize: '0.72rem', color: formData.client_name.length >= 150 ? 'var(--ds-rose-light, #F87171)' : 'var(--ds-text-muted, #64748B)', fontVariantNumeric: 'tabular-nums' }}>
                        {formData.client_name.length} / 150
                      </span>
                    </div>
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={150}
                    placeholder="e.g. John Smith"
                    value={formData.client_name}
                    onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group col-6">
                  <label>Client Email (Optional)</label>
                  <input
                    type="email"
                    className="form-input"
                    maxLength={255}
                    placeholder="john@acme.com"
                    value={formData.client_email}
                    onChange={(e) => setFormData({ ...formData, client_email: e.target.value })}
                  />
                </div>
                <div className="form-group col-6">
                  <label htmlFor="create-project-deadline">Target Deadline</label>
                  <div style={{ position: 'relative', width: '100%' }}>
                    <input
                      id="create-project-deadline"
                      type="date"
                      className="form-input date-picker-input"
                      value={formData.deadline}
                      min={getTodayDateString()}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as any).showPicker?.();
                        } catch {}
                      }}
                      onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                      style={{
                        width: '100%',
                        colorScheme: 'dark',
                        cursor: 'pointer',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group col-6">
                  <label>Agreed Price *</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="1500"
                    min="1"
                    step="any"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group col-6">
                  <CustomSelect<string>
                    id="wiz-currency"
                    label="Currency *"
                    options={CURRENCY_OPTIONS}
                    value={formData.currency}
                    onChange={(c) => setFormData({ ...formData, currency: c })}
                    preferPlacement="auto"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: DELIVERABLES */}
          {step === 2 && (
            <div>
              <p className="wiz-instruction text-sm text-secondary mb-2">
                What specific deliverables are you producing for this project?
              </p>
              <div className="dynamic-inputs-list">
                {formData.deliverables.map((item, idx) => (
                  <div key={idx} className="dynamic-input-row">
                    <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={SCOPE_MAX_ITEM_CHARS}
                        placeholder={`Deliverable #${idx + 1}`}
                        value={item}
                        onChange={(e) => handleArrayChange('deliverables', idx, e.target.value)}
                        style={{ paddingRight: '68px', width: '100%', boxSizing: 'border-box' }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          right: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      >
                        <span
                          style={{
                            width: '1px',
                            height: '14px',
                            backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))',
                          }}
                          aria-hidden="true"
                        />
                        <span
                          style={{
                            fontSize: '0.6875rem',
                            color: item.length >= SCOPE_MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {item.length} / {SCOPE_MAX_ITEM_CHARS}
                        </span>
                      </div>
                    </div>
                    {formData.deliverables.length > 1 && (
                      <button
                        type="button"
                        className="remove-input-btn"
                        onClick={() => handleRemoveItem('deliverables', idx)}
                        aria-label={`Remove deliverable ${idx + 1}`}
                      >
                        &times;
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {formData.deliverables.length < SCOPE_MAX_ITEMS && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm mt-2"
                  onClick={() => handleAddItem('deliverables')}
                >
                  + Add deliverable
                </button>
              )}
            </div>
          )}

          {/* STEP 3: BOUNDARIES */}
          {step === 3 && (
            <div>
              <div className="mb-4">
                <h4 className="text-success mb-1 text-sm font-semibold">What's included?</h4>
                <div className="dynamic-inputs-list">
                  {formData.included.map((item, idx) => (
                    <div key={idx} className="dynamic-input-row">
                      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="form-input"
                          maxLength={SCOPE_MAX_ITEM_CHARS}
                          placeholder="e.g. 5 custom page layouts"
                          value={item}
                          onChange={(e) => handleArrayChange('included', idx, e.target.value)}
                          style={{ paddingRight: '68px', width: '100%', boxSizing: 'border-box' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            right: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          <span
                            style={{
                              width: '1px',
                              height: '14px',
                              backgroundColor: 'rgba(16, 185, 129, 0.25)',
                            }}
                            aria-hidden="true"
                          />
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              color: item.length >= SCOPE_MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {item.length} / {SCOPE_MAX_ITEM_CHARS}
                          </span>
                        </div>
                      </div>
                      {formData.included.length > 1 && (
                        <button
                          type="button"
                          className="remove-input-btn"
                          onClick={() => handleRemoveItem('included', idx)}
                          aria-label={`Remove included item ${idx + 1}`}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {formData.included.length < SCOPE_MAX_ITEMS && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm mt-1"
                    onClick={() => handleAddItem('included')}
                  >
                    + Add included item
                  </button>
                )}
              </div>

              <div>
                <h4 className="text-danger mb-1 text-sm font-semibold">What's NOT included?</h4>
                <p className="text-subtle text-xs mb-2">Crucial for eliminating scope creep before work starts.</p>
                <div className="dynamic-inputs-list">
                  {formData.excluded.map((item, idx) => (
                    <div key={idx} className="dynamic-input-row">
                      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="form-input"
                          maxLength={SCOPE_MAX_ITEM_CHARS}
                          placeholder="e.g. Copywriting and content creation"
                          value={item}
                          onChange={(e) => handleArrayChange('excluded', idx, e.target.value)}
                          style={{ paddingRight: '68px', width: '100%', boxSizing: 'border-box' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            right: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          <span
                            style={{
                              width: '1px',
                              height: '14px',
                              backgroundColor: 'rgba(244, 63, 94, 0.25)',
                            }}
                            aria-hidden="true"
                          />
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              color: item.length >= SCOPE_MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {item.length} / {SCOPE_MAX_ITEM_CHARS}
                          </span>
                        </div>
                      </div>
                      {formData.excluded.length > 1 && (
                        <button
                          type="button"
                          className="remove-input-btn"
                          onClick={() => handleRemoveItem('excluded', idx)}
                          aria-label={`Remove excluded item ${idx + 1}`}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {formData.excluded.length < SCOPE_MAX_ITEMS && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm mt-1"
                    onClick={() => handleAddItem('excluded')}
                  >
                    + Add excluded item
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: REVISIONS & RATE & PRIORITY */}
          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-row">
                <div className="form-group col-6">
                  <CustomSelect<number>
                    id="wiz-revision-rounds"
                    label="Included Revision Rounds"
                    options={REVISION_OPTIONS}
                    value={formData.revision_rounds}
                    onChange={(val) => setFormData({ ...formData, revision_rounds: Number(val) })}
                    preferPlacement="auto"
                  />
                  <span className="field-help">Baseline revision rounds included in this scope.</span>
                </div>

                <div className="form-group col-6">
                  <CustomSelect<'standard' | 'high' | 'urgent'>
                    id="wiz-priority"
                    label="Project Priority"
                    options={PRIORITY_OPTIONS}
                    value={formData.priority}
                    onChange={(val) => setFormData({ ...formData, priority: val })}
                    preferPlacement="auto"
                  />
                  <span className="field-help">Delivery urgency badge across project overview.</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: REVIEW */}
          {step === 5 && (
            <div className="review-scope-card">
              <div className="rsc-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span className="rsc-tag">FINAL SCOPE PREVIEW</span>
                    <PriorityBadge priority={formData.priority} />
                  </div>
                  <h3 className="text-lg font-bold">{formData.name || 'Untitled Project'}</h3>
                  <p className="text-sm text-secondary">Client: <strong>{formData.client_name}</strong></p>
                </div>
                <div className="rsc-price text-xl font-bold">{sym}{Number(formData.price || 0).toLocaleString()}</div>
              </div>

              <div className="rsc-body">
                <div className="mb-2">
                  <h5 className="text-xs font-bold text-muted">DELIVERABLES</h5>
                  <ul className="rsc-list">
                    {formData.deliverables.filter((d) => d.trim()).map((d, i) => (
                      <li key={i}>
                        <span className="rsc-list-icon text-muted">•</span>
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rsc-grid">
                  <div>
                    <h5 className="text-success text-xs font-bold">INCLUDED</h5>
                    <ul className="rsc-list">
                      {formData.included.filter((inc) => inc.trim()).map((inc, i) => (
                        <li key={i}>
                          <span className="rsc-list-icon text-success">✓</span>
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h5 className="text-danger text-xs font-bold">NOT INCLUDED</h5>
                    <ul className="rsc-list">
                      {formData.excluded.filter((exc) => exc.trim()).map((exc, i) => (
                        <li key={i}>
                          <span className="rsc-list-icon text-danger">×</span>
                          <span>{exc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER CONTROLS */}
        <div className="modal-footer justify-between">
          <button className="btn btn-secondary" onClick={handleBack} disabled={step === 1 || loading}>
            Back
          </button>
          <div>
            {step < 5 ? (
              <button className="btn btn-primary" onClick={handleNext}>
                Continue
              </button>
            ) : (
              <button className="btn btn-success" onClick={handleSubmit} disabled={loading}>
                {loading ? 'Creating project...' : 'Generate and Send Project Plan'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined') {
    return modalContent;
  }

  return mounted ? createPortal(modalContent, document.body) : null;
}
