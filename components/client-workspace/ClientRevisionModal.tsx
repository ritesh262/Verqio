'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/components/ToastContext';
import { Button, Textarea } from '@/components/ui';

interface ClientRevisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  crToken: string;
  requestNumber: number;
  onSuccess: () => void;
}

const MAX_CHARS = 1000;

export function ClientRevisionModal({
  isOpen,
  onClose,
  crToken,
  requestNumber,
  onSuccess,
}: ClientRevisionModalProps) {
  const { showToast } = useToast();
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

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = message.trim();

    if (cleanMsg.length > MAX_CHARS) {
      showToast(`Revision message exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/public/change-request/${crToken}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_revision',
          message: cleanMsg,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to request revision');
      }

      showToast('Revision request sent to the freelancer!', 'success');
      setMessage('');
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
      aria-labelledby="client-revision-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ds-modal-container ds-modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="client-revision-title" className="ds-modal-title">Request Revision</h3>
            <p className="ds-modal-subtitle">
              Change Request #{String(requestNumber).padStart(3, '0')}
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
            <Textarea
              label="Your Message / Counter-Offer (Optional)"
              rows={4}
              placeholder="e.g. Could you do this for a slightly lower price or deliver by Friday?"
              value={message}
              onChange={handleMessageChange}
              maxLength={MAX_CHARS}
              showCharCount
              maxChars={MAX_CHARS}
              disabled={submitting}
              autoFocus
            />

            <div style={{ background: 'var(--ds-sky-subtle)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-sky-border)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-sky)', lineHeight: 1.45, marginTop: '1rem' }}>
              The freelancer will be notified and can send a revised proposal for your review.
            </div>
          </div>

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
              leftIcon={<span>💬</span>}
            >
              Send Revision Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
