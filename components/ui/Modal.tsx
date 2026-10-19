'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeOnBackdrop?: boolean;
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
  closeOnBackdrop = true,
  className = '',
}: ModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock scroll on open
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="ds-modal-backdrop" onClick={closeOnBackdrop ? onClose : undefined} role="dialog" aria-modal="true">
      <div
        className={`ds-modal-container ds-modal-${size} ${className}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || subtitle) && (
          <div className="ds-modal-header">
            <div className="ds-modal-title-group">
              {typeof title === 'string' ? <h3 className="ds-modal-title">{title}</h3> : title}
              {subtitle && <p className="ds-modal-subtitle">{subtitle}</p>}
            </div>
            <button
              type="button"
              className="ds-modal-close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>
        )}

        <div className="ds-modal-body">{children}</div>

        {footer && <div className="ds-modal-footer">{footer}</div>}
      </div>
    </div>
  );

  if (typeof window === 'undefined') return modalContent;
  return mounted ? createPortal(modalContent, document.body) : null;
}

export function ModalHeader({
  title,
  subtitle,
  onClose,
  children,
  className = '',
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose?: () => void;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`ds-modal-header ${className}`.trim()}>
      <div className="ds-modal-title-group">
        {title && (typeof title === 'string' ? <h3 className="ds-modal-title">{title}</h3> : title)}
        {subtitle && <p className="ds-modal-subtitle">{subtitle}</p>}
        {children}
      </div>
      {onClose && (
        <button
          type="button"
          className="ds-modal-close-btn"
          onClick={onClose}
          aria-label="Close modal"
        >
          ✕
        </button>
      )}
    </div>
  );
}

export function ModalBody({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`ds-modal-body ${className}`.trim()}>{children}</div>;
}

export function ModalFooter({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`ds-modal-footer ${className}`.trim()}>{children}</div>;
}
