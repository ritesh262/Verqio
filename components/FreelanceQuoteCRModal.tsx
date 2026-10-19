'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/components/ToastContext';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { Button, Textarea } from '@/components/ui';

interface FreelanceQuoteCRModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  cr: {
    id: string;
    request_number: number;
    description: string;
    additional_price?: number;
    additional_days?: number;
    client_message?: string;
    status: string;
  } | null;
  currency: string;
  onSuccess: () => void;
}

const MAX_CHARS = 1000;

export function FreelanceQuoteCRModal({
  isOpen,
  onClose,
  projectId,
  cr,
  currency,
  onSuccess,
}: FreelanceQuoteCRModalProps) {
  const { showToast } = useToast();
  const [price, setPrice] = useState<string>(cr?.additional_price ? String(cr.additional_price) : '');
  const [days, setDays] = useState<string>(cr?.additional_days ? String(cr.additional_days) : '0');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen || !cr) return null;

  const isRevision = cr.status === 'client_revision_requested';
  const currencyConfig = SUPPORTED_CURRENCIES[currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = Number(price);
    const numDays = Number(days);

    if (isNaN(numPrice) || numPrice < 0) {
      showToast('Please enter a valid price (0 or greater).', 'error');
      return;
    }

    if (message.trim().length > MAX_CHARS) {
      showToast(`Message exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/projects/${projectId}/change-requests/${cr.id}/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          additional_price: numPrice,
          additional_days: isNaN(numDays) || numDays < 0 ? 0 : numDays,
          message: message.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit proposal');
      }

      showToast(
        isRevision ? 'Revised proposal sent to client!' : 'Proposal sent to client for approval!',
        'success'
      );
      onClose();
      onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMessageChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length <= MAX_CHARS) {
      setMessage(e.target.value);
    }
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ds-modal-container ds-modal-md" onClick={(e) => e.stopPropagation()}>
        {/* HEADER */}
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="quote-modal-title" className="ds-modal-title">
              {isRevision ? 'Revise Change Proposal' : 'Approve & Quote Change Request'}
            </h3>
            <p className="ds-modal-subtitle">
              Change Request #{String(cr.request_number).padStart(3, '0')}
            </p>
          </div>
          <button
            type="button"
            className="ds-modal-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ds-modal-body">
            {/* CLIENT REQUESTED WORK */}
            <div>
              <span style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ds-text-muted)', display: 'block', marginBottom: '0.375rem' }}>
                Client Requested Work
              </span>
              <div style={{ background: 'var(--ds-bg-surface-inner)', border: '1px solid var(--ds-border-default)', borderRadius: 'var(--ds-radius-sm)', padding: '0.75rem 1rem', fontSize: '0.875rem', color: 'var(--ds-text-primary)', lineHeight: 1.45, maxHeight: '130px', overflowY: 'auto', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                {cr.description}
              </div>
            </div>

            {/* CLIENT REVISION MESSAGE (IF REVISING) */}
            {isRevision && cr.client_message && (
              <div style={{ background: 'var(--ds-sky-subtle)', border: '1px solid var(--ds-sky-border)', padding: '0.75rem 1rem', borderRadius: 'var(--ds-radius-sm)', marginTop: '0.875rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--ds-sky)', fontWeight: 700, display: 'block' }}>
                  Client Message:
                </span>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-primary)', margin: '0.25rem 0 0', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                  "{cr.client_message}"
                </p>
              </div>
            )}

            {/* COST & TIMELINE INPUTS */}
            <div className="ds-form-grid-2">
              <div className="ds-form-group">
                <label className="ds-form-label">
                  Additional Cost ({sym}) <span className="ds-form-required">*</span>
                </label>
                <div className="ds-input-wrapper">
                  <span className="ds-input-icon ds-input-icon-left" style={{ fontWeight: 700, color: 'var(--ds-emerald)' }}>
                    {sym}
                  </span>
                  <input
                    id="quote-price"
                    type="number"
                    step="any"
                    min="0"
                    className="ds-input ds-input-with-left-icon"
                    placeholder="0.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    disabled={submitting}
                    autoFocus
                  />
                </div>
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Timeline Impact (Days)</label>
                <input
                  id="quote-days"
                  type="number"
                  min="0"
                  className="ds-input"
                  placeholder="e.g. 2"
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            {/* MESSAGE TO CLIENT */}
            <div style={{ marginTop: '0.875rem' }}>
              <Textarea
                label="Message to Client (Optional)"
                rows={3}
                placeholder="e.g. Includes full category filtering, author archives, and RSS feed setup."
                value={message}
                onChange={handleMessageChange}
                maxLength={MAX_CHARS}
                showCharCount
                maxChars={MAX_CHARS}
                disabled={submitting}
              />
            </div>

            {/* INFO CALLOUT */}
            <div style={{ background: 'var(--ds-bg-surface-inner)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-border-default)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', lineHeight: 1.45, marginTop: '1rem' }}>
              🔒 The baseline project scope remains locked. This additional amount and timeline will only take effect after client formal approval.
            </div>
          </div>

          {/* FOOTER */}
          <div className="ds-modal-footer">
            <Button
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              isLoading={submitting}
              leftIcon={<span>✓</span>}
            >
              {submitting ? 'Sending...' : 'Send Proposal'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
