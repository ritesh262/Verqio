'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Sparkles, CheckCircle2, AlertCircle, Calendar, DollarSign } from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { CustomSelect, CustomSelectOption } from '@/components/ui';
import { getTodayDateString, isDateInPast } from '@/lib/date';

const CURRENCY_SELECT_OPTIONS: CustomSelectOption<SupportedCurrency>[] = Object.values(SUPPORTED_CURRENCIES).map((c) => ({
  value: c.code as SupportedCurrency,
  label: `${c.code} (${c.symbol})`,
}));

interface StartProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  freelancerId: string;
  defaultClientName?: string;
  defaultClientEmail?: string;
  onSuccess?: (requestId: string) => void;
}

export function StartProjectModal({
  isOpen,
  onClose,
  freelancerId,
  defaultClientName = '',
  defaultClientEmail = '',
  onSuccess,
}: StartProjectModalProps) {
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [deadline, setDeadline] = useState('');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>('USD');
  const [additionalReqs, setAdditionalReqs] = useState('');
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientEmail, setClientEmail] = useState(defaultClientEmail);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      showToast('Project title is required', 'error');
      return;
    }
    if (!description.trim()) {
      showToast('Project brief is required', 'error');
      return;
    }
    if (!clientName.trim() || !clientEmail.trim()) {
      showToast('Your name and email are required', 'error');
      return;
    }
    if (deadline && isDateInPast(deadline)) {
      showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);

      const res = await fetch('/api/project-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          freelancer_id: freelancerId,
          client_name: clientName.trim(),
          client_email: clientEmail.trim(),
          title: title.trim(),
          description: description.trim(),
          deliverables: deliverables.trim() || undefined,
          target_deadline: deadline || undefined,
          estimated_budget: budget ? Number(budget) : undefined,
          currency,
          additional_requirements: additionalReqs.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit project request');
      }

      setIsSubmitted(true);
      setCreatedRequestId(data.request.id);
      showToast('Project request submitted successfully!', 'success');
      if (onSuccess) onSuccess(data.request.id);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setIsSubmitted(false);
    setTitle('');
    setDescription('');
    setDeliverables('');
    setDeadline('');
    setBudget('');
    setAdditionalReqs('');
    onClose();
  };

  const modalContent = (
    <div className="fin-modal-backdrop" onClick={handleResetAndClose}>
      <div
        className="fin-modal-card"
        style={{ maxWidth: '640px', maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="fin-modal-header">
          <div>
            <h2 className="fin-modal-title">Start a Project</h2>
            <p className="fin-modal-subtitle">
              Tell us what you'd like to build. Submit your requirements to get an official scope and proposal.
            </p>
          </div>
          <button
            type="button"
            className="fin-modal-close"
            onClick={handleResetAndClose}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </header>

        {isSubmitted ? (
          <div style={{ padding: '36px 24px', textAlign: 'center' }}>
            <CheckCircle2 size={48} style={{ color: 'var(--ds-emerald-light)', margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--ds-text-primary)', marginBottom: '8px' }}>
              Project Request Submitted
            </h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--ds-text-secondary)', maxWidth: '440px', margin: '0 auto 24px', lineHeight: 1.5 }}>
              Your request has been sent to the freelancer for review. Once accepted, you'll receive the official project scope for approval.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleResetAndClose}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            <div className="fin-modal-body" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Contact Info Row */}
              <div className="fin-form-grid">
                <div className="fin-form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="fin-label">
                      Your Name <span className="fin-required">*</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                      <span style={{ fontSize: '0.75rem', color: clientName.length >= 140 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        {clientName.length} / 150
                      </span>
                    </div>
                  </div>
                  <input
                    type="text"
                    className="fin-input"
                    placeholder="E.g. Sarah Connor"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    maxLength={150}
                    required
                  />
                </div>

                <div className="fin-form-group">
                  <label className="fin-label">
                    Your Email <span className="fin-required">*</span>
                  </label>
                  <input
                    type="email"
                    className="fin-input"
                    placeholder="sarah@acme.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    maxLength={255}
                    required
                  />
                </div>
              </div>

              {/* Project Title */}
              <div className="fin-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="fin-label">
                    Project Name <span className="fin-required">*</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.75rem', color: title.length >= 90 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {title.length} / 100
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  className="fin-input"
                  placeholder="E.g. Mobile App MVP or Website Redesign"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>

              {/* Project Brief */}
              <div className="fin-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="fin-label">
                    Project Brief / Overview <span className="fin-required">*</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.75rem', color: description.length >= 1900 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {description.length} / 2000
                    </span>
                  </div>
                </div>
                <textarea
                  className="fin-input"
                  rows={4}
                  placeholder="Tell us what you want to achieve, key goals, background, and target audience..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  style={{ resize: 'vertical' }}
                  required
                />
              </div>

              {/* Desired Deliverables */}
              <div className="fin-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="fin-label">
                    What would you like delivered? (Optional)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.75rem', color: deliverables.length >= 950 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {deliverables.length} / 1000
                    </span>
                  </div>
                </div>
                <textarea
                  className="fin-input"
                  rows={3}
                  placeholder="List specific pages, features, assets, or deliverables (one per line)..."
                  value={deliverables}
                  onChange={(e) => setDeliverables(e.target.value)}
                  maxLength={1000}
                  style={{ resize: 'vertical' }}
                />
              </div>

              {/* Budget & Deadline Row */}
              <div className="fin-form-grid">
                <div className="fin-form-group">
                  <label className="fin-label">
                    Estimated Budget (Optional)
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <div style={{ width: '110px', flexShrink: 0 }}>
                      <CustomSelect<SupportedCurrency>
                        options={CURRENCY_SELECT_OPTIONS}
                        value={currency}
                        onChange={setCurrency}
                        size="md"
                        ariaLabel="Currency"
                      />
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="fin-input"
                      placeholder="E.g. 5000"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </div>
                </div>

                <div className="fin-form-group">
                  <label htmlFor="client-start-deadline" className="fin-label">
                    Target Deadline (Optional)
                  </label>
                  <input
                    id="client-start-deadline"
                    type="date"
                    className="fin-input date-picker-input"
                    value={deadline}
                    min={getTodayDateString()}
                    onClick={(e) => {
                      try {
                        (e.currentTarget as any).showPicker?.();
                      } catch {}
                    }}
                    onChange={(e) => setDeadline(e.target.value)}
                    style={{ colorScheme: 'dark', cursor: 'pointer' }}
                  />
                </div>
              </div>

              {/* Additional Requirements */}
              <div className="fin-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="fin-label">
                    Additional Requirements (Optional)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.75rem', color: additionalReqs.length >= 1400 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {additionalReqs.length} / 1500
                    </span>
                  </div>
                </div>
                <textarea
                  className="fin-input"
                  rows={2}
                  placeholder="Tech preferences, branding guidelines, or special considerations..."
                  value={additionalReqs}
                  onChange={(e) => setAdditionalReqs(e.target.value)}
                  maxLength={1500}
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>

            <footer className="fin-modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleResetAndClose}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {isSubmitting ? 'Submitting...' : 'Submit Project Request →'}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
