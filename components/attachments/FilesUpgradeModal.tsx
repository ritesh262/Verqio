'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Loader2, X, Check, Shield } from 'lucide-react';
import { useToast } from '@/components/ToastContext';

interface FilesUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId?: string;
}

export function FilesUpgradeModal({ isOpen, onClose, projectId }: FilesUpgradeModalProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen) return null;

  const handleUpgrade = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/stripe/checkout/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'ALREADY_ACTIVE') {
          showToast('Verqio Files is already active on your account.', 'info');
          onClose();
          return;
        }
        if (data.code === 'STRIPE_NOT_CONFIGURED') {
          showToast('Stripe checkout is not configured yet. Set STRIPE_SECRET_KEY in server environment.', 'error');
          return;
        }
        throw new Error(data.error || 'Failed to initialize checkout session.');
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      console.error('Upgrade checkout error:', err);
      showToast(err?.message || 'Failed to start checkout.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="files-upgrade-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--ds-bg-overlay)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 'var(--ds-z-modal-backdrop, 1000)',
        padding: '1rem',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--ds-bg-surface)',
          border: '1px solid var(--ds-border-default)',
          borderRadius: 'var(--ds-radius-lg)',
          maxWidth: '440px',
          width: '100%',
          padding: '1.75rem',
          boxShadow: 'var(--ds-shadow-modal)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          position: 'relative',
        }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1rem',
            background: 'transparent',
            border: 'none',
            color: 'var(--ds-text-muted)',
            cursor: 'pointer',
            padding: '0.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          aria-label="Close modal"
        >
          <X size={16} />
        </button>

        {/* Icon & Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: 'var(--ds-radius-pill)',
              backgroundColor: 'var(--ds-emerald-subtle)',
              border: '1px solid var(--ds-emerald-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ds-emerald-light)',
              flexShrink: 0,
            }}
          >
            <Lock size={18} />
          </div>

          <div>
            <h2
              id="files-upgrade-modal-title"
              style={{
                fontSize: '1.125rem',
                fontWeight: 700,
                color: 'var(--ds-text-primary)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '0.375rem',
              }}
            >
              <span>Verqio Files</span>
            </h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--ds-emerald-light)', fontWeight: 600 }}>
              ₹149 / month
            </span>
          </div>
        </div>

        {/* Description */}
        <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.45 }}>
          Keep briefs, designs, screenshots and documents directly with your projects and change requests.
        </p>

        {/* Highlights */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            backgroundColor: 'var(--ds-bg-surface-inner)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--ds-radius-sm)',
            border: '1px solid var(--ds-border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--ds-text-primary)' }}>
            <Check size={14} color="var(--ds-emerald)" />
            <span><strong>5 GB</strong> secure project storage</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--ds-text-primary)' }}>
            <Check size={14} color="var(--ds-emerald)" />
            <span>Up to <strong>25 MB</strong> per file</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--ds-text-primary)' }}>
            <Check size={14} color="var(--ds-emerald)" />
            <span>Attached to Scopes, Change Requests & Deliverables</span>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.25rem' }}>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={onClose}
            disabled={loading}
          >
            Maybe later
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={handleUpgrade}
            disabled={loading}
          >
            {loading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                <Loader2 size={13} className="animate-spin" />
                <span>Starting checkout...</span>
              </div>
            ) : (
              <span>Unlock Verqio Files</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
