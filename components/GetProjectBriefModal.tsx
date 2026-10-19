'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Copy, Link as LinkIcon, Info, AlertCircle, RefreshCw } from 'lucide-react';
import { copyToClipboard } from '@/lib/clipboard';
import { useToast } from './ToastContext';

interface GetProjectBriefModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GetProjectBriefModal({ isOpen, onClose }: GetProjectBriefModalProps) {
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isFetchingRef = useRef(false);
  const fetchAttemptedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchBriefLink = useCallback(async (forceRegenerate: boolean = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const url = forceRegenerate ? '/api/freelancer/brief-link?regenerate=true' : '/api/freelancer/brief-link';
      const res = await fetch(url, {
        method: forceRegenerate ? 'POST' : 'GET',
      });
      const data = await res.json();

      if (!res.ok || !data.share_url) {
        throw new Error(data.error || 'Unable to create your project brief link. Please try again.');
      }

      setShareUrl(data.share_url);
      if (forceRegenerate) {
        showToast('New project brief link generated', 'success');
      }
    } catch (err: any) {
      console.error('[GetProjectBriefModal] Fetch error:', err);
      const msg = err?.message || 'Unable to create your project brief link. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, [showToast]);

  // Modal open lifecycle: fetch once on open if url is missing
  useEffect(() => {
    if (!isOpen) {
      fetchAttemptedRef.current = false;
      return;
    }

    if (!shareUrl && !fetchAttemptedRef.current && !isFetchingRef.current) {
      fetchAttemptedRef.current = true;
      fetchBriefLink(false);
    }
  }, [isOpen, shareUrl, fetchBriefLink]);

  // Background scroll lock & escape listener
  useEffect(() => {
    if (!isOpen) return;

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;

    try {
      const success = await copyToClipboard(shareUrl);
      if (success) {
        setCopied(true);
        showToast('Project brief link copied to clipboard', 'success');
        setTimeout(() => {
          setCopied(false);
        }, 2500);
      } else {
        showToast('Failed to copy link to clipboard', 'error');
      }
    } catch {
      showToast('Failed to copy link to clipboard', 'error');
    }
  };

  const handleRetry = () => {
    fetchAttemptedRef.current = true;
    fetchBriefLink();
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-brief-modal-title"
    >
      <div
        className="ds-modal-container ds-modal-md modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '540px' }}
      >
        {/* HEADER (FIXED) */}
        <div className="ds-modal-header modal-header">
          <div className="ds-modal-title-group">
            <h3 id="get-brief-modal-title" className="ds-modal-title">
              Get a Project Brief
            </h3>
            <p className="ds-modal-subtitle" style={{ fontSize: '0.875rem', lineHeight: 1.45, marginTop: '4px' }}>
              Share this form with your client so they can tell you exactly what they need before you start the project.
            </p>
          </div>
          <button
            type="button"
            className="ds-modal-close modal-close"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--ds-text-muted)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY (SCROLLABLE) */}
        <div className="ds-modal-body modal-body" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* SECTION HEADER & DESCRIPTION */}
          <div>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--ds-primary, #38BDF8)',
                display: 'block',
                marginBottom: '4px',
              }}
            >
              Client Project Brief
            </span>
            <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
              Your client can use this link to submit their project requirements.
            </p>
          </div>

          {/* SHAREABLE LINK BOX */}
          {loading ? (
            <div
              style={{
                padding: '14px',
                borderRadius: 'var(--ds-radius-md, 10px)',
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                textAlign: 'center',
                color: 'var(--ds-text-muted)',
                fontSize: '0.875rem',
              }}
            >
              Generating your secure shareable brief link...
            </div>
          ) : error ? (
            <div
              style={{
                padding: '14px',
                borderRadius: 'var(--ds-radius-md, 10px)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                color: 'var(--ds-rose-light, #F87171)',
                fontSize: '0.875rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{error}</span>
              </div>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={handleRetry}
                style={{ flexShrink: 0, gap: '4px' }}
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: 'var(--ds-radius-md, 10px)',
                backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flex: '1 1 220px',
                  minWidth: 0,
                  overflow: 'hidden',
                }}
              >
                <LinkIcon size={16} style={{ color: 'var(--ds-text-muted)', flexShrink: 0 }} />
                <span
                  style={{
                    fontFamily: 'var(--font-mono, monospace)',
                    fontSize: '0.8125rem',
                    color: 'var(--ds-text-primary, #F8FAFC)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    userSelect: 'all',
                  }}
                  title={shareUrl}
                >
                  {shareUrl}
                </span>
              </div>

              <button
                type="button"
                className={`ds-btn ${copied ? 'ds-btn-primary' : 'ds-btn-secondary'} ds-btn-sm`}
                onClick={handleCopy}
                style={{
                  flexShrink: 0,
                  minWidth: '105px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                }}
              >
                {copied ? (
                  <>
                    <Check size={14} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          )}

          {/* INFORMATIONAL EXPLANATION */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              padding: '12px 14px',
              backgroundColor: 'rgba(56, 189, 248, 0.05)',
              borderRadius: 'var(--ds-radius-md, 10px)',
              border: '1px solid rgba(56, 189, 248, 0.15)',
            }}
          >
            <Info size={16} style={{ color: 'var(--ds-primary, #38BDF8)', flexShrink: 0, marginTop: '2px' }} />
            <p
              style={{
                fontSize: '0.8125rem',
                lineHeight: 1.5,
                color: 'var(--ds-text-secondary, #94A3B8)',
                margin: 0,
              }}
            >
              Your client will submit their requirements through this form. You&apos;ll review the request before an official project is created.
            </p>
          </div>
        </div>

        {/* FOOTER (FIXED) */}
        <div
          className="ds-modal-footer modal-footer"
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.07))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            onClick={() => fetchBriefLink(true)}
            disabled={loading}
            title="Generate a new active link (invalidates the previous link)"
            style={{
              fontSize: '0.8125rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--ds-text-secondary, #94A3B8)',
              padding: '6px 10px',
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>Generate new link</span>
          </button>

          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined') {
    return modalContent;
  }

  return mounted ? createPortal(modalContent, document.body) : null;
}
