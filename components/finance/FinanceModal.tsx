'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface FinanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  className?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function FinanceModal({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth,
  className = '',
  children,
  footer,
}: FinanceModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll while modal is open & listen for ESC key
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalElement = (
    <div
      className="fin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fin-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`fin-modal-card ${className}`.trim()}
        style={maxWidth ? { maxWidth } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. FIXED HEADER */}
        <header className="fin-modal-header">
          <div className="fin-modal-title-group">
            <h3 id="fin-modal-heading" className="fin-modal-title">
              {title}
            </h3>
            {subtitle && <p className="fin-modal-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="fin-modal-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </header>

        {/* 2. ONLY SCROLLABLE BODY */}
        <div className="fin-modal-body">{children}</div>

        {/* 3. FIXED FOOTER */}
        {footer && <footer className="fin-modal-footer">{footer}</footer>}
      </div>
    </div>
  );

  if (mounted && typeof document !== 'undefined' && document.body) {
    return createPortal(modalElement, document.body);
  }

  return modalElement;
}
