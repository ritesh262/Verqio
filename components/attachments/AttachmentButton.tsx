'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Paperclip, Lock, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { FilesUpgradeModal } from './FilesUpgradeModal';
import { FilesComingSoonModal } from './FilesComingSoonModal';
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage';

export interface AttachmentButtonProps {
  projectId: string;
  entityType?: 'scope' | 'change_request' | 'activity' | 'general';
  entityId?: string;
  onUploaded?: (newAttachment: any) => void;
  label?: string;
  variant?: 'button' | 'compact' | 'link' | 'icon';
  hasFilesAddon?: boolean;
  disabled?: boolean;
}

export function AttachmentButton({
  projectId,
  entityType = 'general',
  entityId,
  onUploaded,
  label = 'Attach files',
  variant = 'compact',
  hasFilesAddon: initialHasAddon,
  disabled = false,
}: AttachmentButtonProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [hasAddon, setHasAddon] = useState<boolean | null>(
    typeof initialHasAddon === 'boolean' ? initialHasAddon : null
  );
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isComingSoonModalOpen, setIsComingSoonModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // If hasFilesAddon was not provided via props, fetch from storage quota endpoint (only if feature is active)
  useEffect(() => {
    if (!FILES_FEATURE_AVAILABLE) {
      return;
    }

    if (typeof initialHasAddon === 'boolean') {
      setHasAddon(initialHasAddon);
      return;
    }

    let isMounted = true;
    async function checkQuota() {
      try {
        const res = await fetch('/api/account/storage');
        if (res.ok && isMounted) {
          const data = await res.json();
          setHasAddon(data.hasAddon === true);
        } else if (isMounted) {
          setHasAddon(false);
        }
      } catch {
        if (isMounted) setHasAddon(false);
      }
    }
    checkQuota();

    return () => {
      isMounted = false;
    };
  }, [initialHasAddon]);

  // Click Handler: Respect Coming Soon mode and Entitlement
  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (disabled || isUploading) return;

    // 1. If feature is in Coming Soon mode, show Coming Soon dialog
    if (!FILES_FEATURE_AVAILABLE) {
      setIsComingSoonModalOpen(true);
      return;
    }

    // 2. Feature is available: evaluate entitlement
    let currentStatus = hasAddon;

    if (currentStatus === null) {
      try {
        const res = await fetch('/api/account/storage');
        if (res.ok) {
          const data = await res.json();
          currentStatus = data.hasAddon === true;
          setHasAddon(currentStatus);
        } else {
          currentStatus = false;
          setHasAddon(false);
        }
      } catch {
        currentStatus = false;
        setHasAddon(false);
      }
    }

    if (currentStatus !== true) {
      setIsUpgradeModalOpen(true);
      return;
    }

    // Entitled user: Open native file picker
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Direct Upload Lifecycle
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!FILES_FEATURE_AVAILABLE) return;
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);

      // 1. Request Signed Upload Ticket
      const ticketRes = await fetch(`/api/projects/${projectId}/attachments/upload-ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          entityType,
          entityId,
        }),
      });

      const ticketData = await ticketRes.json();

      if (!ticketRes.ok) {
        if (ticketData.code === 'UPGRADE_REQUIRED') {
          setIsUpgradeModalOpen(true);
          return;
        }
        throw new Error(ticketData.error || 'Failed to initialize upload ticket.');
      }

      // 2. Direct Storage Upload
      const storageUploadRes = await fetch(ticketData.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });

      if (!storageUploadRes.ok) {
        throw new Error('Failed to upload file data to storage.');
      }

      // 3. Confirm Attachment in Database
      const confirmRes = await fetch(`/api/projects/${projectId}/attachments/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachmentId: ticketData.attachmentId,
          fileName: ticketData.sanitizedFileName || file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          entityType,
          entityId,
        }),
      });

      const confirmData = await confirmRes.json();

      if (!confirmRes.ok) {
        throw new Error(confirmData.error || 'Failed to confirm attachment.');
      }

      showToast(`Attached "${file.name}" successfully`, 'success');
      if (confirmData.attachment && onUploaded) {
        onUploaded(confirmData.attachment);
      }
    } catch (err: any) {
      console.error('Attachment upload error:', err);
      showToast(err?.message || 'Failed to attach file.', 'error');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const isComingSoon = !FILES_FEATURE_AVAILABLE;
  const isLocked = !isComingSoon && hasAddon !== true;

  return (
    <>
      {/* Hidden File Input (Used strictly when unlocked) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.zip,.docx,.xlsx,.txt"
        style={{ display: 'none' }}
        onChange={handleFileChange}
        aria-label="Attach file"
      />

      {/* Trigger Button */}
      {variant === 'link' ? (
        <button
          type="button"
          onClick={handleClick}
          disabled={disabled || isUploading}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--ds-emerald-light)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            padding: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.375rem',
          }}
          title={isComingSoon ? 'Attachments — Coming soon' : isLocked ? 'Verqio Files (5 GB storage) · Unlock' : label}
        >
          {isUploading ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Paperclip size={12} />
          )}
          <span>{label}</span>
          {isComingSoon ? (
            <span
              style={{
                fontSize: '0.625rem',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                color: 'var(--ds-text-muted)',
                padding: '0.05rem 0.35rem',
                borderRadius: 'var(--ds-radius-pill)',
                fontWeight: 600,
              }}
            >
              Coming soon
            </span>
          ) : isLocked ? (
            <Lock size={10} style={{ color: 'var(--ds-amber)' }} />
          ) : null}
        </button>
      ) : variant === 'icon' ? (
        <button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={handleClick}
          disabled={disabled || isUploading}
          style={{ padding: '0.25rem', height: '28px', width: '28px', justifyContent: 'center' }}
          title={isComingSoon ? 'Attachments — Coming soon' : isLocked ? 'Verqio Files (5 GB storage) · Unlock' : label}
          aria-label={label}
        >
          {isUploading ? (
            <Loader2 size={13} className="animate-spin" />
          ) : isComingSoon ? (
            <Paperclip size={13} />
          ) : isLocked ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <Paperclip size={12} />
              <Lock size={9} style={{ color: 'var(--ds-amber)' }} />
            </div>
          ) : (
            <Paperclip size={13} />
          )}
        </button>
      ) : (
        <button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={handleClick}
          disabled={disabled || isUploading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.375rem',
            padding: variant === 'compact' ? '0.2rem 0.5rem' : '0.35rem 0.75rem',
            fontSize: '0.75rem',
            height: variant === 'compact' ? '26px' : '30px',
          }}
          title={isComingSoon ? 'Attachments — Coming soon' : isLocked ? 'Verqio Files (5 GB storage) · Unlock' : label}
        >
          {isUploading ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Paperclip size={13} color="var(--ds-emerald)" />
          )}
          <span>{label}</span>
          {isComingSoon ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                color: 'var(--ds-text-muted)',
                padding: '0.1rem 0.35rem',
                borderRadius: 'var(--ds-radius-pill)',
                fontSize: '0.6875rem',
                fontWeight: 600,
                marginLeft: '2px',
              }}
            >
              Coming soon
            </span>
          ) : isLocked ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                color: 'var(--ds-amber)',
                padding: '0.1rem 0.35rem',
                borderRadius: 'var(--ds-radius-pill)',
                fontSize: '0.6875rem',
                fontWeight: 600,
                marginLeft: '2px',
              }}
            >
              <Lock size={9} style={{ marginRight: '2px' }} />
              Locked
            </span>
          ) : null}
        </button>
      )}

      {/* Modals */}
      <FilesComingSoonModal
        isOpen={isComingSoonModalOpen}
        onClose={() => setIsComingSoonModalOpen(false)}
      />

      <FilesUpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        projectId={projectId}
      />
    </>
  );
}
