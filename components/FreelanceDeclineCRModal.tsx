'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/components/ToastContext';
import { Button, Textarea } from '@/components/ui';

interface FreelanceDeclineCRModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  cr: {
    id: string;
    request_number: number;
    description: string;
  } | null;
  onSuccess: () => void;
}

const MAX_CHARS = 1000;

export function FreelanceDeclineCRModal({
  isOpen,
  onClose,
  projectId,
  cr,
  onSuccess,
}: FreelanceDeclineCRModalProps) {
  const { showToast } = useToast();
  const [reason, setReason] = useState('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = reason.trim();
    if (!cleanReason || cleanReason.length < 3) {
      showToast('Please provide a reason for declining (at least 3 characters).', 'error');
      return;
    }

    if (cleanReason.length > MAX_CHARS) {
      showToast(`Reason exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/projects/${projectId}/change-requests/${cr.id}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: cleanReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to decline change request');
      }

      showToast('Change request declined.', 'success');
      setReason('');
      onClose();
      onSuccess();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReasonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length <= MAX_CHARS) {
      setReason(e.target.value);
    }
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="freelance-decline-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ds-modal-container ds-modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="freelance-decline-title" className="ds-modal-title">Decline Change Request</h3>
            <p className="ds-modal-subtitle">
              Provide an explanation to the client why this requested change cannot be completed.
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
              label="Reason for Declining"
              required
              rows={4}
              placeholder="e.g. I cannot include this within the current project because it requires an external API integration beyond the agreed architecture."
              value={reason}
              onChange={handleReasonChange}
              maxLength={MAX_CHARS}
              showCharCount
              maxChars={MAX_CHARS}
              disabled={submitting}
              autoFocus
            />

            <div style={{ background: 'var(--ds-bg-surface-inner)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-border-default)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', lineHeight: 1.45, marginTop: '1rem' }}>
              🔒 Declining this request keeps the agreed baseline scope and pricing unchanged.
            </div>
          </div>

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
              variant="danger"
              size="md"
              type="submit"
              isLoading={submitting}
              leftIcon={<span>✕</span>}
            >
              Decline Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
