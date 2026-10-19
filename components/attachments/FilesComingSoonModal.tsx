'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Paperclip, X } from 'lucide-react';

interface FilesComingSoonModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FilesComingSoonModal({
  isOpen,
  onClose,
}: FilesComingSoonModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="files-coming-soon-title"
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
          maxWidth: '420px',
          width: '100%',
          padding: '1.75rem',
          boxShadow: 'var(--ds-shadow-modal)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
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
          }}
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>

        {/* Icon */}
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: 'var(--ds-radius-pill)',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid var(--ds-emerald-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ds-emerald)',
            marginBottom: '1rem',
          }}
        >
          <Paperclip size={22} />
        </div>

        {/* Title & Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <h2
            id="files-coming-soon-title"
            style={{
              fontSize: '1.125rem',
              fontWeight: 700,
              color: 'var(--ds-text-primary)',
              margin: 0,
            }}
          >
            Verqio Files
          </h2>
          <span
            style={{
              fontSize: '0.6875rem',
              fontWeight: 600,
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              color: 'var(--ds-emerald-light)',
              padding: '0.15rem 0.5rem',
              borderRadius: 'var(--ds-radius-pill)',
              border: '1px solid var(--ds-emerald-border)',
            }}
          >
            Coming soon
          </span>
        </div>

        {/* Copy */}
        <p
          style={{
            fontSize: '0.875rem',
            color: 'var(--ds-text-secondary)',
            margin: '0 0 0.75rem',
            lineHeight: 1.5,
          }}
        >
          Keep project briefs, designs, references and documents together with your projects.
        </p>

        <p
          style={{
            fontSize: '0.8125rem',
            color: 'var(--ds-text-muted)',
            margin: '0 0 1.5rem',
            lineHeight: 1.45,
          }}
        >
          We're preparing secure project file storage for Verqio.
        </p>

        {/* Action */}
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-md"
          onClick={onClose}
          style={{
            minWidth: '110px',
            padding: '0.45rem 1.5rem',
            justifyContent: 'center',
          }}
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}
