'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/components/ToastContext';
import { Button, Textarea } from '@/components/ui';

interface ClientCreateCRModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  onSuccess: () => void;
}

const MAX_CHARS = 1000;

export function ClientCreateCRModal({
  isOpen,
  onClose,
  token,
  onSuccess,
}: ClientCreateCRModalProps) {
  const { showToast } = useToast();
  const [description, setDescription] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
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

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = description.trim();
    const cleanDetails = additionalDetails.trim();

    if (!cleanDesc || cleanDesc.length < 3) {
      showToast('Please describe what you would like changed (at least 3 characters).', 'error');
      return;
    }

    if (cleanDesc.length > MAX_CHARS) {
      showToast(`Main description exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    if (cleanDetails.length > MAX_CHARS) {
      showToast(`Additional details exceed maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/public/scope/${token}/change-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: cleanDesc,
          additional_details: cleanDetails,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit change request');
      }

      showToast('Change request submitted to the freelancer!', 'success');
      setDescription('');
      setAdditionalDetails('');
      onClose();
      onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDescChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length <= MAX_CHARS) {
      setDescription(e.target.value);
    }
  };

  const handleDetailsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length <= MAX_CHARS) {
      setAdditionalDetails(e.target.value);
    }
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-cr-modal-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ds-modal-container ds-modal-md" onClick={(e) => e.stopPropagation()}>
        {/* HEADER */}
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="client-cr-modal-title" className="ds-modal-title">Request a Change</h3>
            <p className="ds-modal-subtitle">
              Ask for features or adjustments outside the agreed baseline scope.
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

        {/* BODY */}
        <form onSubmit={handleSubmit}>
          <div className="ds-modal-body">
            <Textarea
              label="What would you like changed?"
              required
              rows={4}
              placeholder="e.g. Add an interactive blog section with category filtering and author tags."
              value={description}
              onChange={handleDescChange}
              maxLength={MAX_CHARS}
              showCharCount
              maxChars={MAX_CHARS}
              disabled={submitting}
              autoFocus
            />

            <div style={{ marginTop: '0.875rem' }}>
              <Textarea
                label="Additional details (optional)"
                rows={3}
                placeholder="e.g. We have existing Markdown posts ready to import."
                value={additionalDetails}
                onChange={handleDetailsChange}
                maxLength={MAX_CHARS}
                showCharCount
                maxChars={MAX_CHARS}
                disabled={submitting}
              />
            </div>

            {/* INFO BOX */}
            <div style={{ background: 'var(--ds-bg-surface-inner)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-border-default)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', lineHeight: 1.45, marginTop: '1rem' }}>
              ℹ️ The freelancer will review your request and send a proposal with pricing and timeline adjustments for your approval.
            </div>
          </div>

          {/* FOOTER */}
          <div className="ds-modal-footer">
            <Button
              variant="secondary"
              size="md"
              type="button"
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
              leftIcon={<span>+</span>}
            >
              Submit Change Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
