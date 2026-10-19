'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Copy, Check, X, ArrowRight, MessageSquare, Mail, AlertCircle, Info } from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { copyToClipboard } from '@/lib/clipboard';
import type { CommunicationChannelStatus } from '@/lib/notifications/communication';

interface SendForReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  clientName: string;
  clientEmail?: string;
  clientWhatsapp?: string | null;
  shareToken: string;
  channelStatus?: CommunicationChannelStatus;
}

export function SendForReviewModal({
  isOpen,
  onClose,
  projectName,
  clientName,
  clientEmail,
  clientWhatsapp,
  shareToken,
  channelStatus,
}: SendForReviewModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock background scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const projectUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/scope/${shareToken}`
    : `https://verqio.com/scope/${shareToken}`;

  const handleCopyLink = async () => {
    const success = await copyToClipboard(projectUrl);
    if (success) {
      setCopied(true);
      showToast('Permanent project link copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isWhatsappConfigured = channelStatus?.whatsapp === 'sent' || channelStatus?.whatsapp === 'ready';
  const isEmailConfigured = channelStatus?.email === 'sent' || channelStatus?.email === 'ready';

  const previewWhatsappMsg = channelStatus?.details?.whatsappMessage ||
    `Hi ${clientName},\n\nYour project "${projectName}" is ready for review.\n\nPlease review the official scope, timeline, deliverables and pricing here:\n${projectUrl}\n\n— Verqio`;

  const modalContent = (
    <div
      className="ds-modal-backdrop fin-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-review-title"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100dvh',
        zIndex: 'var(--ds-z-modal-backdrop, 1000)',
        backgroundColor: 'rgba(3, 7, 18, 0.82)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div
        className="ds-modal-container modal-card fin-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(640px, calc(100vw - 32px))',
          maxWidth: '640px',
          maxHeight: 'calc(100dvh - 48px)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
          borderRadius: 'var(--ds-radius-xl, 16px)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden',
          boxSizing: 'border-box',
          margin: 'auto',
          position: 'relative',
          color: 'var(--ds-text-primary, #F8FAFC)',
        }}
      >
        {/* MODAL HEADER */}
        <header
          style={{
            padding: '1.25rem 1.75rem 1rem',
            borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            backgroundColor: 'rgba(255, 255, 255, 0.015)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  fontWeight: 700,
                  color: 'var(--ds-emerald, #10B981)',
                }}
              >
                ✓ Status Updated • Awaiting Client Review
              </span>
            </div>
            <h2
              id="send-review-title"
              style={{
                fontSize: '1.25rem',
                fontWeight: 700,
                color: 'var(--ds-text-primary, #F8FAFC)',
                margin: 0,
                lineHeight: 1.25,
              }}
            >
              Project Sent to Client for Review
            </h2>
          </div>
          <button
            type="button"
            className="fin-modal-close"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--ds-text-muted, #94A3B8)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
        </header>

        {/* MODAL SCROLLABLE BODY */}
        <div
          className="ds-modal-body fin-modal-body"
          style={{
            padding: '1.5rem 1.75rem',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            WebkitOverflowScrolling: 'touch',
            flex: '1 1 auto',
            minHeight: 0,
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.25rem',
          }}
        >
          {/* Summary Banner */}
          <div
            style={{
              padding: '12px 14px',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              borderRadius: 'var(--ds-radius-md, 10px)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <CheckCircle2 size={20} style={{ color: 'var(--ds-emerald, #10B981)', flexShrink: 0 }} />
            <div style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>
              Project plan is now waiting for <strong>{clientName}</strong>&apos;s review. Share the permanent link below.
            </div>
          </div>

          {/* PERMANENT CLIENT LINK BOX */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '6px' }}>
              Permanent Client Project Link
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.4))',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                borderRadius: 'var(--ds-radius-md, 8px)',
              }}
            >
              <input
                type="text"
                readOnly
                value={projectUrl}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.85rem',
                  fontFamily: 'monospace',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="ds-btn ds-btn-primary ds-btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.8125rem',
                  padding: '6px 14px',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #64748B)', marginTop: '4px', display: 'block' }}>
              • Stable permanent link. Remains the same throughout any scope revisions or change requests.
            </span>
          </div>

          {/* COMMUNICATION CHANNELS BREAKDOWN */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '8px' }}>
              Communication Channels
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* WHATSAPP CHANNEL (PRIMARY) */}
              <div
                style={{
                  padding: '12px 14px',
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <span style={{ fontSize: '1.25rem' }}>💬</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>
                        WhatsApp
                      </span>
                      <span
                        style={{
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          color: 'var(--ds-emerald-light, #34D399)',
                          border: '1px solid rgba(16, 185, 129, 0.25)',
                          textTransform: 'uppercase',
                        }}
                      >
                        Primary
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary, #94A3B8)' }}>
                      {clientWhatsapp ? `Recipient: ${clientWhatsapp}` : 'No phone number provided'}
                    </div>
                  </div>
                </div>

                <div>
                  {isWhatsappConfigured ? (
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ● Ready / Sent
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ○ Not connected yet
                    </span>
                  )}
                </div>
              </div>

              {/* EMAIL CHANNEL (BACKUP) */}
              <div
                style={{
                  padding: '12px 14px',
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <span style={{ fontSize: '1.25rem' }}>✉️</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>
                        Email
                      </span>
                      <span
                        style={{
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(255, 255, 255, 0.06)',
                          color: 'var(--ds-text-secondary, #94A3B8)',
                          textTransform: 'uppercase',
                        }}
                      >
                        Backup
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary, #94A3B8)' }}>
                      {clientEmail ? `Recipient: ${clientEmail}` : 'No email provided'}
                    </div>
                  </div>
                </div>

                <div>
                  {isEmailConfigured ? (
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ● Ready / Sent
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ○ Not connected yet
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* WHATSAPP MESSAGE PREVIEW */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '6px' }}>
              WhatsApp Notification Template
            </div>
            <div
              style={{
                fontSize: '0.8125rem',
                lineHeight: 1.55,
                color: 'var(--ds-text-secondary, #94A3B8)',
                backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))',
                padding: '12px 14px',
                borderRadius: '8px',
                border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                whiteSpace: 'pre-wrap',
                fontFamily: 'system-ui, sans-serif',
              }}
            >
              {previewWhatsappMsg}
            </div>
          </div>

          {/* INTEGRATION NOTICE */}
          {!isWhatsappConfigured && (
            <div
              style={{
                padding: '10px 12px',
                backgroundColor: 'rgba(56, 189, 248, 0.04)',
                border: '1px solid rgba(56, 189, 248, 0.15)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78rem',
                color: 'var(--ds-text-secondary, #94A3B8)',
              }}
            >
              <Info size={16} style={{ color: 'var(--ds-sky-light, #38BDF8)', flexShrink: 0 }} />
              <span>
                Project review status has been updated successfully. Direct WhatsApp and Email delivery will automatically activate once provider credentials are configured.
              </span>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <footer
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
            backgroundColor: 'rgba(255, 255, 255, 0.015)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="ds-btn ds-btn-primary ds-btn-md"
            style={{
              padding: '8px 20px',
              fontWeight: 600,
            }}
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );

  if (mounted && typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}
