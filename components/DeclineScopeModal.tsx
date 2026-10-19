'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from './ToastContext';
import { Button, Input, Textarea } from '@/components/ui';

interface DeclineScopeModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  defaultClientName?: string;
  defaultClientEmail?: string;
  revisionRounds?: number;
  revisionRequestsUsed?: number;
  onDeclined: (declinedAt: string, reason: string, clientName: string) => void;
}

const MAX_CHARS = 1000;

export function DeclineScopeModal({
  isOpen,
  onClose,
  token,
  defaultClientName = '',
  defaultClientEmail = '',
  revisionRounds,
  revisionRequestsUsed,
  onDeclined,
}: DeclineScopeModalProps) {
  const { showToast } = useToast();
  const [reason, setReason] = useState('');
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientEmail, setClientEmail] = useState(defaultClientEmail);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = reason.trim();
    if (!cleanReason || cleanReason.length < 3) {
      showToast('Please provide a reason explaining what you would like changed.', 'error');
      return;
    }

    if (cleanReason.length > MAX_CHARS) {
      showToast(`Reason exceeds maximum limit of ${MAX_CHARS.toLocaleString()} characters.`, 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`/api/public/scope/${token}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: cleanReason,
          client_name: clientName.trim() || undefined,
          client_email: clientEmail.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Couldn't record scope decline");
      }

      showToast('Requested changes submitted to the freelancer.', 'info');
      onDeclined(data.declined_at, cleanReason, data.client_name || clientName);
      onClose();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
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
      aria-labelledby="decline-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="ds-modal-container ds-modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="decline-modal-title" className="ds-modal-title">Request Changes to Plan</h3>
            <p className="ds-modal-subtitle">
              Explain what deliverables, timeline, or terms need adjustment so the freelancer can revise the project plan.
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

        <form onSubmit={handleDecline}>
          <div className="ds-modal-body">
            {revisionRounds !== undefined && (
              <div
                style={{
                  background: 'var(--ds-bg-surface-inner, rgba(255, 255, 255, 0.03))',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                  borderRadius: 'var(--ds-radius-sm, 6px)',
                  padding: '0.625rem 0.875rem',
                  marginBottom: '1rem',
                  fontSize: '0.8125rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', color: 'var(--ds-text-secondary)' }}>
                  <span>↻</span>
                  <span>Included Revision Allowance:</span>
                </div>
                <div style={{ fontWeight: 600, color: 'var(--ds-text-primary)' }}>
                  {(revisionRequestsUsed || 0) + 1} of {revisionRounds} will be used
                </div>
              </div>
            )}

            <Textarea
              label="Requested Changes & Feedback"
              required
              rows={4}
              placeholder="Tell the freelancer what you'd like changed..."
              value={reason}
              onChange={handleReasonChange}
              maxLength={MAX_CHARS}
              showCharCount
              maxChars={MAX_CHARS}
              disabled={loading}
              autoFocus
            />

            <div className="ds-form-grid-2">
              <Input
                label="Your Name (Optional)"
                placeholder="e.g. John Smith"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                disabled={loading}
              />
              <Input
                label="Your Email (Optional)"
                type="email"
                placeholder="john@acme.com"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="ds-modal-footer">
            <Button
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="md"
              type="submit"
              isLoading={loading}
              leftIcon={<span>💬</span>}
            >
              Send Requested Changes
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
