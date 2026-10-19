'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui';

interface CompleteProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  projectName: string;
  loading?: boolean;
}

export function CompleteProjectModal({
  isOpen,
  onClose,
  onConfirm,
  projectName,
  loading = false,
}: CompleteProjectModalProps) {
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

  const modalContent = (
    <div
      className="ds-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="ds-modal-container ds-modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: 'var(--ds-emerald-subtle)',
                color: 'var(--ds-emerald-light)',
                border: '1px solid var(--ds-emerald-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1rem',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              ✓
            </div>
            <div>
              <h3 id="complete-modal-title" className="ds-modal-title">
                Mark project as completed?
              </h3>
            </div>
          </div>
          <button
            type="button"
            className="ds-modal-close-btn"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div className="ds-modal-body">
          <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', lineHeight: 1.5, margin: 0 }}>
            Confirm that the agreed scope for <strong style={{ color: 'var(--ds-text-primary)' }}>{projectName}</strong> has been delivered and the project is finished.
          </p>
          <div
            style={{
              padding: '0.75rem 1rem',
              backgroundColor: 'var(--ds-bg-surface-inner)',
              borderRadius: 'var(--ds-radius-sm)',
              border: '1px solid var(--ds-border-default)',
              fontSize: '0.8125rem',
              color: 'var(--ds-text-secondary)',
              lineHeight: 1.5,
              marginTop: '1rem',
            }}
          >
            <span>🔒 The project will move to <strong>Completed Projects</strong> and become read-only to preserve your final baseline record.</span>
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
            variant="primary"
            size="md"
            onClick={onConfirm}
            isLoading={loading}
            leftIcon={<span>✓</span>}
          >
            Mark Project Complete
          </Button>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
