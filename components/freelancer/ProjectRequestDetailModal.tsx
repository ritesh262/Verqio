'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckCircle2,
  MessageSquare,
  AlertCircle,
  ArrowRight,
  Clock,
  Calendar,
  DollarSign,
  User,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { StoredProjectRequest } from '@/lib/project-requests/store';
import { useToast } from '@/components/ToastContext';
import { getCurrencySymbol } from '@/lib/currency';

interface ProjectRequestDetailModalProps {
  request: StoredProjectRequest | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onOpenCreateProject?: (request: StoredProjectRequest) => void;
}

export function ProjectRequestDetailModal({
  request,
  isOpen,
  onClose,
  onRefresh,
  onOpenCreateProject,
}: ProjectRequestDetailModalProps) {
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [isAccepting, setIsAccepting] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [isClarifying, setIsClarifying] = useState(false);

  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  const [showClarifyForm, setShowClarifyForm] = useState(false);
  const [clarifyMessage, setClarifyMessage] = useState('');

  const [createdProjectId, setCreatedProjectId] = useState<string | null>(request?.project_id || null);

  useEffect(() => {
    if (request?.project_id) {
      setCreatedProjectId(request.project_id);
    }
  }, [request]);

  // Background Scroll Lock & Escape Listener
  useEffect(() => {
    if (!isOpen || !request) return;

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAccepting && !isDeclining && !isClarifying) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, request, isAccepting, isDeclining, isClarifying, onClose]);

  if (!isOpen || !request) return null;

  const sym = getCurrencySymbol(request.currency || 'USD');

  // Handle Accept
  const handleAccept = async () => {
    try {
      setIsAccepting(true);
      const res = await fetch(`/api/project-requests/${request.id}/accept`, {
        method: 'POST',
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to accept project request');
      }

      setCreatedProjectId(data.project_id);
      showToast('Project request accepted! Official project initialized.', 'success');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project_requests_updated'));
      }
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsAccepting(false);
    }
  };

  // Handle Request Clarification
  const handleSendClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyMessage.trim()) return;

    try {
      setIsClarifying(true);
      const res = await fetch(`/api/project-requests/${request.id}/clarification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clarifyMessage.trim() }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to send clarification request');
      }

      showToast('Clarification request sent to client.', 'success');
      setShowClarifyForm(false);
      setClarifyMessage('');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project_requests_updated'));
      }
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsClarifying(false);
    }
  };

  // Handle Decline
  const handleDecline = async () => {
    try {
      setIsDeclining(true);
      const res = await fetch(`/api/project-requests/${request.id}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: declineReason.trim() }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to decline project request');
      }

      showToast('Project request declined.', 'info');
      setShowDeclineConfirm(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project_requests_updated'));
      }
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsDeclining(false);
    }
  };

  const isAccepted = request.status === 'accepted' || request.status === 'converted' || !!createdProjectId;
  const isDeclined = request.status === 'declined';
  const isClarification = request.status === 'clarification_requested';

  const modalContent = (
    <div
      className="ds-modal-backdrop modal-overlay fin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-detail-title"
      style={{
        position: 'fixed',
        inset: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 'var(--ds-z-modal-backdrop, 1000)',
        backgroundColor: 'rgba(8, 11, 18, 0.85)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        boxSizing: 'border-box',
        overflow: 'hidden',
        margin: 0,
      }}
    >
      <div
        className="ds-modal-container modal-card fin-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(760px, calc(100vw - 48px))',
          maxWidth: '760px',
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
        {/* FIXED HEADER */}
        <header
          className="ds-modal-header fin-modal-header"
          style={{
            padding: '1.25rem 1.75rem 1rem',
            borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            flexShrink: 0,
            boxSizing: 'border-box',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  fontWeight: 700,
                  color: 'var(--ds-text-muted, #94A3B8)',
                }}
              >
                Project Proposal
              </span>
              {isAccepted && (
                <span className="ds-status-pill is-emerald" style={{ fontSize: '0.7rem' }}>
                  ✓ Converted to Project
                </span>
              )}
              {isDeclined && (
                <span className="ds-status-pill is-rose" style={{ fontSize: '0.7rem' }}>
                  Declined
                </span>
              )}
              {isClarification && (
                <span className="ds-status-pill is-sky" style={{ fontSize: '0.7rem' }}>
                  Needs Clarification
                </span>
              )}
              {request.status === 'pending_review' && (
                <span className="ds-status-pill is-amber" style={{ fontSize: '0.7rem' }}>
                  Pending Review
                </span>
              )}
            </div>
            <h2
              id="request-detail-title"
              style={{
                fontSize: '1.25rem',
                fontWeight: 700,
                color: 'var(--ds-text-primary, #F8FAFC)',
                margin: 0,
                lineHeight: 1.3,
              }}
            >
              {request.title}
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

        {/* SCROLLABLE BODY CONTENT */}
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
          {/* Client Contact & Meta Cards */}
          <div
            style={{
              padding: '14px',
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderRadius: 'var(--ds-radius-lg, 12px)',
              border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-sky-light, #38BDF8)' }}>
                CLIENT CONTACT & DETAILS
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)' }}>
                Preserved Original Submission
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <User size={13} /> Name
                </div>
                <div style={{ fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>{request.client_name}</div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>✉️</span> Email
                  <span style={{ fontSize: '0.625rem', padding: '1px 5px', borderRadius: '4px', backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--ds-text-secondary, #94A3B8)' }}>
                    Backup
                  </span>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>{request.client_email}</div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>💬</span> WhatsApp
                  {(request.client_phone || (request as any).whatsapp_number) ? (
                    <span style={{ fontSize: '0.625rem', padding: '1px 5px', borderRadius: '4px', backgroundColor: 'rgba(16, 185, 129, 0.12)', color: 'var(--ds-emerald-light, #34D399)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                      Primary
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.625rem', padding: '1px 5px', borderRadius: '4px', backgroundColor: 'rgba(244, 63, 94, 0.1)', color: 'var(--ds-rose-light, #F87171)' }}>
                      Unavailable
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: (request.client_phone || (request as any).whatsapp_number) ? 'var(--ds-text-primary, #F8FAFC)' : 'var(--ds-text-muted, #64748B)' }}>
                  {request.client_phone || (request as any).whatsapp_number || 'Not provided'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <DollarSign size={13} /> Estimated Budget
                </div>
                <div style={{ fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)' }}>
                  {request.estimated_budget !== null && request.estimated_budget !== undefined
                    ? `${sym}${Number(request.estimated_budget).toLocaleString()}`
                    : 'Flexible / Not Specified'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Calendar size={13} /> Target Deadline
                </div>
                <div style={{ fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                  {request.target_deadline ? request.target_deadline : 'Not Specified'}
                </div>
              </div>
            </div>
          </div>

          {/* Project Brief */}
          <div>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)', marginBottom: '6px' }}>
              Project Brief
            </h4>
            <div
              style={{
                fontSize: '0.875rem',
                lineHeight: 1.6,
                color: 'var(--ds-text-secondary, #94A3B8)',
                backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))',
                padding: '14px',
                borderRadius: 'var(--ds-radius-md, 8px)',
                whiteSpace: 'pre-wrap',
                border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
              }}
            >
              {request.description}
            </div>
          </div>

          {/* Requested Deliverables */}
          {request.deliverables && (
            <div>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)', marginBottom: '6px' }}>
                Requested Deliverables
              </h4>
              <div
                style={{
                  fontSize: '0.875rem',
                  lineHeight: 1.6,
                  color: 'var(--ds-text-secondary, #94A3B8)',
                  backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))',
                  padding: '14px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  whiteSpace: 'pre-wrap',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                }}
              >
                {request.deliverables}
              </div>
            </div>
          )}

          {/* Additional Requirements */}
          {request.additional_requirements && (
            <div>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)', marginBottom: '6px' }}>
                Additional Requirements / Notes
              </h4>
              <div
                style={{
                  fontSize: '0.875rem',
                  lineHeight: 1.6,
                  color: 'var(--ds-text-secondary, #94A3B8)',
                  backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))',
                  padding: '14px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  whiteSpace: 'pre-wrap',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                }}
              >
                {request.additional_requirements}
              </div>
            </div>
          )}

          {/* Clarification Thread */}
          {(request.clarification_message || request.client_response) && (
            <div
              style={{
                padding: '14px',
                backgroundColor: 'rgba(56, 189, 248, 0.05)',
                border: '1px solid rgba(56, 189, 248, 0.2)',
                borderRadius: 'var(--ds-radius-md, 8px)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--ds-sky-light, #38BDF8)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '8px' }}>
                <MessageSquare size={16} /> Clarification Discussion
              </div>
              {request.clarification_message && (
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px' }}>Your Question:</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>{request.clarification_message}</div>
                </div>
              )}
              {request.client_response && (
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px' }}>Client Response:</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--ds-emerald-light, #34D399)', backgroundColor: 'rgba(16, 185, 129, 0.08)', padding: '8px', borderRadius: '4px' }}>
                    {request.client_response}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Decline Notice */}
          {request.decline_reason && (
            <div
              style={{
                padding: '14px',
                backgroundColor: 'rgba(239, 68, 68, 0.05)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: 'var(--ds-radius-md, 8px)',
              }}
            >
              <div style={{ color: 'var(--ds-rose-light, #F87171)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                Decline Reason
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ds-text-secondary, #94A3B8)' }}>{request.decline_reason}</div>
            </div>
          )}

          {/* Clarification Input Form */}
          {showClarifyForm && (
            <form onSubmit={handleSendClarification} style={{ display: 'flex', flexDirection: 'column', gap: '8px', backgroundColor: 'var(--ds-surface-sunken, rgba(0, 0, 0, 0.35))', padding: '14px', borderRadius: 'var(--ds-radius-md, 8px)', border: '1px solid var(--ds-sky-border, rgba(56, 189, 248, 0.3))' }}>
              <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                What would you like to clarify with {request.client_name}?
              </label>
              <textarea
                value={clarifyMessage}
                onChange={(e) => setClarifyMessage(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="E.g. Could you specify which platforms or integrations you need?"
                className="fin-input"
                style={{ width: '100%', resize: 'vertical' }}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums' }}>
                    {clarifyMessage.length} / 1000
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    onClick={() => setShowClarifyForm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                    disabled={isClarifying || !clarifyMessage.trim()}
                  >
                    {isClarifying ? 'Sending...' : 'Send Clarification Request'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Decline Confirmation Form */}
          {showDeclineConfirm && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', backgroundColor: 'rgba(239, 68, 68, 0.05)', padding: '14px', borderRadius: 'var(--ds-radius-md, 8px)', border: '1px solid var(--ds-rose-border, rgba(239, 68, 68, 0.3))' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--ds-rose-light, #F87171)', fontWeight: 600, fontSize: '0.875rem' }}>
                <ShieldAlert size={16} /> Decline this project request?
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--ds-text-secondary, #94A3B8)', margin: 0 }}>
                The client will be informed that you cannot take on this project right now.
              </p>
              <textarea
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Optional reason for the client (e.g. Schedule fully booked until next month)"
                className="fin-input"
                style={{ width: '100%', resize: 'vertical' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: declineReason.length >= 1000 ? 'var(--ds-rose-light, #F87171)' : 'var(--ds-text-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums' }}>
                    {declineReason.length} / 1000
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    onClick={() => setShowDeclineConfirm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                    onClick={handleDecline}
                    disabled={isDeclining}
                  >
                    {isDeclining ? 'Declining...' : 'Confirm Decline'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FIXED ACTION FOOTER */}
        <footer
          className="ds-modal-footer fin-modal-footer"
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
            backgroundColor: 'var(--ds-bg-surface-elevated, #151F30)',
            display: 'flex',
            alignItems: 'center',
            flexShrink: 0,
            boxSizing: 'border-box',
          }}
        >
          {isAccepted ? (
            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--ds-emerald-light, #34D399)', fontWeight: 600 }}>
                ✓ Official Project Active
              </span>
              <a
                href={`/projects/${createdProjectId || request.project_id}`}
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                View Project Workspace <ArrowRight size={16} />
              </a>
            </div>
          ) : isDeclined ? (
            <div style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ color: 'var(--ds-rose-light, #F87171)' }}
                onClick={() => {
                  setShowDeclineConfirm(true);
                  setShowClarifyForm(false);
                }}
              >
                Decline
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                {!showClarifyForm && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowClarifyForm(true);
                      setShowDeclineConfirm(false);
                    }}
                  >
                    <MessageSquare size={15} style={{ marginRight: '4px' }} />
                    Request Clarification
                  </button>
                )}
                {onOpenCreateProject ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      onClose();
                      onOpenCreateProject(request);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontWeight: 700,
                      color: '#080B12',
                    }}
                  >
                    Create Project from Request <ArrowRight size={15} color="#080B12" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleAccept}
                    disabled={isAccepting}
                    style={{ minWidth: '130px', fontWeight: 700, color: '#080B12' }}
                  >
                    {isAccepting ? 'Accepting...' : 'Create Project'}
                  </button>
                )}
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  );

  if (typeof window === 'undefined') {
    return modalContent;
  }

  return mounted ? createPortal(modalContent, document.body) : null;
}
