'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from './ToastContext';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { Button } from '@/components/ui/Button';
import { AttachmentButton } from '@/components/attachments';


interface CreateChangeRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  currency: string;
  onSuccess: () => void;
}

const MAX_CHARS = 1000;

export function CreateChangeRequestModal({
  isOpen,
  onClose,
  projectId,
  currency,
  onSuccess,
}: CreateChangeRequestModalProps) {
  const { showToast } = useToast();
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [extraDays, setExtraDays] = useState(2);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll while modal is open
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

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = description.trim();
    const numPrice = Number(price);

    if (!cleanDesc || cleanDesc.length < 3) {
      showToast('Please enter a description (at least 3 characters).', 'error');
      return;
    }

    if (cleanDesc.length > MAX_CHARS) {
      showToast(`Description exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    if (isNaN(numPrice) || numPrice < 0) {
      showToast('Please enter a valid price (0 or greater).', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`/api/projects/${projectId}/change-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: cleanDesc,
          additional_price: numPrice,
          additional_days: Number(extraDays) || 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Couldn't create change request");
      }

      showToast('Change request created and client link ready!', 'success');
      setDescription('');
      setPrice('');
      setExtraDays(2);
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDescChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length <= MAX_CHARS) {
      setDescription(e.target.value);
    }
  };

  const currencyConfig = SUPPORTED_CURRENCIES[currency as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  const sym = currencyConfig.symbol;

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-cr-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="ds-modal-container ds-modal-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="create-cr-title" className="ds-modal-title">+ New Change Request</h3>
            <p className="ds-modal-subtitle">
              Specify additional scope items, price, and timeline impact for client approval.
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

        <form onSubmit={handleSubmit}>
          <div className="ds-modal-body">
            <div className="ds-form-group">
              <label htmlFor="cr-description" className="ds-form-label">
                Description of Additional Scope / Work <span className="ds-form-required">*</span>
              </label>
              <textarea
                id="cr-description"
                className="ds-textarea"
                required
                rows={4}
                placeholder="Describe the additional deliverables, changes, or extra revisions..."
                value={description}
                onChange={handleDescChange}
                maxLength={MAX_CHARS}
                disabled={loading}
                autoFocus
              />
              <div className="ds-form-char-count" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #64748B)', fontVariantNumeric: 'tabular-nums' }}>
                  {description.length} / {MAX_CHARS}
                </span>
              </div>
            </div>

            <div className="ds-form-grid-2">
              <div className="ds-form-group">
                <label htmlFor="cr-price" className="ds-form-label">
                  Additional Price ({sym}) <span className="ds-form-required">*</span>
                </label>
                <input
                  id="cr-price"
                  className="ds-input"
                  type="number"
                  required
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="ds-form-group">
                <label htmlFor="cr-days" className="ds-form-label">
                  Timeline Impact (Days) <span className="ds-form-required">*</span>
                </label>
                <input
                  id="cr-days"
                  className="ds-input"
                  type="number"
                  required
                  min="0"
                  placeholder="e.g. 3"
                  value={extraDays}
                  onChange={(e) => setExtraDays(parseInt(e.target.value) || 0)}
                  disabled={loading}
                />
              </div>
            </div>

            {/* Optional Attachments / Design Mockups for this CR */}
            <div className="ds-form-group" style={{ marginBottom: 0 }}>
              <label className="ds-form-label">
                Attachments & Reference Files (Optional)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.375rem' }}>
                <AttachmentButton
                  projectId={projectId}
                  onFilesChange={() => {}}
                  variant="compact"
                />
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', margin: 0 }}>
                Attach design specs, reference mockups, or requirements for this change request.
              </p>
            </div>

            <div style={{ background: 'var(--ds-bg-surface-inner)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-border-default)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', lineHeight: 1.45, marginTop: '0.75rem' }}>
              🔒 The baseline project scope remains locked. This additional amount and timeline will only take effect after client formal approval.
            </div>
          </div>

          <div className="ds-modal-footer">
            <Button variant="secondary" size="md" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={loading}>
              Create Change Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
