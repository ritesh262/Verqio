'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from './ToastContext';
import { Button, Input } from '@/components/ui';

interface ApproveScopeModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  defaultClientName?: string;
  defaultClientEmail?: string;
  defaultClientPhone?: string;
  onApproved: (approvedAt: string, clientName: string, clientEmail: string, clientPhone?: string) => void;
}

export function ApproveScopeModal({
  isOpen,
  onClose,
  token,
  defaultClientName = '',
  defaultClientEmail = '',
  defaultClientPhone = '',
  onApproved,
}: ApproveScopeModalProps) {
  const { showToast } = useToast();
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientEmail, setClientEmail] = useState(defaultClientEmail);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setClientName(defaultClientName);
      setClientEmail(defaultClientEmail);
      setClientPhone(defaultClientPhone);
    }
  }, [isOpen, defaultClientName, defaultClientEmail, defaultClientPhone]);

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

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      showToast('Please enter your name.', 'error');
      return;
    }

    const cleanEmail = clientEmail.trim();
    if (!cleanEmail) {
      showToast('Please enter your email address.', 'error');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`/api/public/scope/${token}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: clientName.trim(),
          client_email: cleanEmail,
          client_phone: clientPhone.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Couldn't record scope approval");
      }

      showToast('Project plan successfully approved!', 'success');
      onApproved(
        data.approved_at,
        data.client_name || clientName.trim(),
        data.client_email || cleanEmail,
        data.client_phone || clientPhone.trim()
      );
      onClose();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="ds-modal-container ds-modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-header">
          <div className="ds-modal-title-group">
            <h3 id="approve-modal-title" className="ds-modal-title">Approve Project Plan</h3>
            <p className="ds-modal-subtitle">
              Confirm the project deliverables, timeline, and boundaries to establish the project baseline.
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

        <form onSubmit={handleApprove}>
          <div className="ds-modal-body">
            <Input
              label="Your Name"
              placeholder="e.g. Sarah Johnson"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              required
              disabled={loading}
              autoFocus
            />

            <div style={{ marginTop: '0.875rem' }}>
              <Input
                label="Your Email *"
                type="email"
                placeholder="e.g. sarah@example.com"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div style={{ marginTop: '0.875rem' }}>
              <Input
                label="Mobile Number (Optional)"
                type="tel"
                placeholder="e.g. +1 555 123 4567"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                disabled={loading}
              />
            </div>

            <div style={{ background: 'var(--ds-emerald-subtle)', borderRadius: 'var(--ds-radius-sm)', border: '1px solid var(--ds-emerald-border)', padding: '0.75rem 1rem', fontSize: '0.8125rem', color: 'var(--ds-emerald-light)', lineHeight: 1.45, marginTop: '1rem' }}>
              ✓ Once confirmed, this project plan becomes the agreed baseline in Verqio. Any subsequent additions or extra work can be handled via Change Requests.
            </div>
          </div>

          <div className="ds-modal-footer">
            <Button variant="secondary" size="md" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={loading} leftIcon={<span>✓</span>}>
              Confirm & Approve Plan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
