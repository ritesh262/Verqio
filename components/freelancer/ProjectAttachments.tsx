'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Paperclip,
  Plus,
  Download,
  Trash2,
  Lock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileArchive,
  FileCode,
  File,
  HardDrive,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';

export interface AttachmentItem {
  id: string;
  projectId: string;
  entityType: 'scope' | 'change_request' | 'activity' | 'general';
  entityId?: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedByType: 'freelancer' | 'client';
  uploadedByName?: string;
  createdAt: string;
}

export interface StorageQuotaInfo {
  hasAddon: boolean;
  storageLimitBytes: number;
  storageUsedBytes: number;
  fileCount: number;
  remainingBytes: number;
  usagePercentage: number;
  maxFileSizeBytes: number;
}

interface UploadingFileState {
  id: string;
  fileName: string;
  fileSize: number;
  status: 'uploading' | 'confirming' | 'completed' | 'error';
  errorMessage?: string;
  progress?: number;
}

interface ProjectAttachmentsProps {
  projectId: string;
  isReadOnly?: boolean;
}

export function formatFileSize(bytes: number): string {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getFileIcon(fileName: string, mimeType?: string) {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext) || mimeType?.startsWith('image/')) {
    return <ImageIcon size={18} style={{ color: 'var(--ds-sky)' }} />;
  }
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    return <FileText size={18} style={{ color: 'var(--ds-rose-light)' }} />;
  }
  if (['docx', 'doc'].includes(ext)) {
    return <FileText size={18} style={{ color: 'var(--ds-sky)' }} />;
  }
  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    return <FileSpreadsheet size={18} style={{ color: 'var(--ds-emerald)' }} />;
  }
  if (['zip', 'rar', 'tar', 'gz'].includes(ext)) {
    return <FileArchive size={18} style={{ color: 'var(--ds-amber)' }} />;
  }
  if (['txt', 'md', 'json'].includes(ext)) {
    return <FileCode size={18} style={{ color: 'var(--ds-text-secondary)' }} />;
  }
  return <File size={18} style={{ color: 'var(--ds-text-secondary)' }} />;
}

export function ProjectAttachments({ projectId, isReadOnly = false }: ProjectAttachmentsProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [quota, setQuota] = useState<StorageQuotaInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadQueue, setUploadQueue] = useState<UploadingFileState[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<AttachmentItem | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // 1. Fetch Attachments and Quota
  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [attRes, quotaRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/attachments`),
        fetch(`/api/account/storage`),
      ]);

      if (!attRes.ok) {
        throw new Error('Unable to load project files.');
      }

      const attData = await attRes.json();
      setAttachments(attData.attachments || []);

      if (quotaRes.ok) {
        const quotaData = await quotaRes.json();
        setQuota(quotaData);
      }
    } catch (err: any) {
      console.error('Error loading attachments:', err);
      setError(err?.message || 'Unable to load project files.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Check URL params for post-checkout redirection
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('files_addon') === 'success') {
        showToast('Verqio Files is being activated.', 'success');
        const newUrl = window.location.pathname;
        window.history.replaceState({}, '', newUrl);
        fetchData();
      } else if (params.get('files_addon') === 'cancelled') {
        const newUrl = window.location.pathname;
        window.history.replaceState({}, '', newUrl);
      }
    }
  }, [fetchData, showToast]);

  // 2. Stripe Checkout for Files Add-on
  const handleEnableFilesCheckout = async () => {
    try {
      setCheckoutLoading(true);
      const res = await fetch('/api/stripe/checkout/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'ALREADY_ACTIVE') {
          showToast('Verqio Files is already active on your account.', 'info');
          fetchData();
          return;
        }
        if (data.code === 'STRIPE_NOT_CONFIGURED') {
          showToast('Stripe checkout is not configured yet. Set STRIPE_SECRET_KEY in server environment.', 'error');
          return;
        }
        throw new Error(data.error || 'Failed to start checkout session.');
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      console.error('Files checkout error:', err);
      showToast(err?.message || 'Failed to start checkout.', 'error');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // 2. Client-side Validation Helper
  const validateFileClient = (file: globalThis.File): { valid: boolean; error?: string } => {
    const MAX_SIZE = 25 * 1024 * 1024; // 25 MB
    const ALLOWED_EXTS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'zip', 'docx', 'xlsx', 'txt'];

    if (file.size <= 0) {
      return { valid: false, error: 'File cannot be empty.' };
    }
    if (file.size > MAX_SIZE) {
      return { valid: false, error: 'Files must be 25 MB or smaller.' };
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTS.includes(ext)) {
      return { valid: false, error: "That file type isn't supported." };
    }

    if (quota && quota.storageLimitBytes > 0) {
      const projectedUsed = quota.storageUsedBytes + file.size;
      if (projectedUsed > quota.storageLimitBytes) {
        return { valid: false, error: "You've reached your 5 GB storage limit." };
      }
    }

    return { valid: true };
  };

  // 3. Upload Execution (Direct-to-Storage via Signed Ticket)
  const processFileUpload = async (file: globalThis.File, uploadId: string) => {
    try {
      // Step A: Request Upload Ticket
      const ticketRes = await fetch(`/api/projects/${projectId}/attachments/upload-ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          entityType: 'general',
        }),
      });

      const ticketData = await ticketRes.json();

      if (!ticketRes.ok) {
        if (ticketData.code === 'UPGRADE_REQUIRED') {
          throw new Error('File attachments are available with Verqio Files.');
        }
        if (ticketData.code === 'QUOTA_EXCEEDED') {
          throw new Error("You've reached your 5 GB storage limit.");
        }
        throw new Error(ticketData.error || 'Failed to initialize upload ticket.');
      }

      const { attachmentId, signedUrl, sanitizedFileName } = ticketData;

      // Step B: Direct Upload to Supabase Storage
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === uploadId ? { ...item, status: 'uploading', progress: 50 } : item
        )
      );

      const storageUploadRes = await fetch(signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
        },
        body: file,
      });

      if (!storageUploadRes.ok) {
        throw new Error('Failed to upload file data to storage.');
      }

      // Step C: Confirm Upload & Record in Database
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === uploadId ? { ...item, status: 'confirming', progress: 90 } : item
        )
      );

      const confirmRes = await fetch(`/api/projects/${projectId}/attachments/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachmentId,
          fileName: sanitizedFileName || file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          entityType: 'general',
        }),
      });

      const confirmData = await confirmRes.json();

      if (!confirmRes.ok) {
        throw new Error(confirmData.error || 'Failed to confirm attachment.');
      }

      // Mark completed
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === uploadId ? { ...item, status: 'completed', progress: 100 } : item
        )
      );

      // Add to attachments list
      if (confirmData.attachment) {
        setAttachments((prev) => [confirmData.attachment, ...prev]);
      }

      showToast(`Uploaded "${file.name}" successfully`, 'success');

      // Refresh quota in background
      fetchData();
    } catch (err: any) {
      console.error(`Upload error for ${file.name}:`, err);
      const friendlyMsg = err?.message || 'Upload failed. Please try again.';
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === uploadId ? { ...item, status: 'error', errorMessage: friendlyMsg } : item
        )
      );
      showToast(friendlyMsg, 'error');
    }
  };

  // 4. Handle File Selection
  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);

    fileList.forEach((file) => {
      const uploadId = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const validation = validateFileClient(file);

      if (!validation.valid) {
        showToast(validation.error || 'Invalid file.', 'error');
        setUploadQueue((prev) => [
          {
            id: uploadId,
            fileName: file.name,
            fileSize: file.size,
            status: 'error',
            errorMessage: validation.error,
          },
          ...prev,
        ]);
        return;
      }

      setUploadQueue((prev) => [
        {
          id: uploadId,
          fileName: file.name,
          fileSize: file.size,
          status: 'uploading',
          progress: 10,
        },
        ...prev,
      ]);

      processFileUpload(file, uploadId);
    });

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 5. Download Attachment
  const handleDownload = async (attachment: AttachmentItem) => {
    try {
      setDownloadingId(attachment.id);
      const res = await fetch(`/api/projects/${projectId}/attachments/${attachment.id}/download`);
      const data = await res.json();

      if (!res.ok || !data.signedUrl) {
        throw new Error(data.error || 'Failed to generate download link.');
      }

      // Trigger download
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.download = attachment.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      showToast(err?.message || 'Download failed.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  // 6. Delete Attachment
  const handleDeleteConfirm = async () => {
    if (!confirmDeleteFile) return;
    const target = confirmDeleteFile;
    setConfirmDeleteFile(null);

    try {
      setDeletingId(target.id);
      const res = await fetch(`/api/projects/${projectId}/attachments/${target.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete attachment.');
      }

      setAttachments((prev) => prev.filter((a) => a.id !== target.id));
      showToast(`Deleted "${target.fileName}"`, 'success');
      fetchData(); // Refresh quota
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete attachment.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const hasFilesAddon = quota?.hasAddon ?? false;

  return (
    <div className="pd-panel-card" style={{ marginTop: '0.5rem' }}>
      {/* Hidden Native File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.zip,.docx,.xlsx,.txt"
        style={{ display: 'none' }}
        onChange={handleFilesSelected}
        aria-label="Upload project attachments"
      />

      {/* Header Row */}
      <div className="pd-panel-header">
        <div className="pd-panel-title-wrap">
          <h2 className="pd-panel-title">
            <Paperclip size={18} color="var(--ds-emerald)" />
            <span>Attachments</span>
          </h2>
          {attachments.length > 0 && (
            <span className="dash-col-badge">{attachments.length}</span>
          )}
        </div>

        {hasFilesAddon && !isReadOnly && (
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus size={14} />
            <span>Add files</span>
          </button>
        )}
      </div>

      <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: '-0.25rem 0 0.875rem 0', lineHeight: 1.4 }}>
        Keep project files where the work happens.
      </p>

      {/* STATE A: Loading */}
      {loading && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.625rem',
            padding: '2.5rem 1rem',
            color: 'var(--ds-text-muted)',
            fontSize: '0.875rem',
          }}
        >
          <Loader2 size={16} className="animate-spin" />
          <span>Loading project files...</span>
        </div>
      )}

      {/* STATE B: Error */}
      {!loading && error && (
        <div
          style={{
            backgroundColor: 'var(--ds-bg-surface-raised)',
            border: '1px solid var(--ds-border-subtle)',
            borderRadius: 'var(--ds-radius-md)',
            padding: '2rem 1rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <AlertCircle size={22} color="var(--ds-rose)" />
          <div>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem 0' }}>
              Unable to load project files.
            </h3>
            <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0 }}>
              {error}
            </p>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={fetchData}
          >
            <RefreshCw size={13} />
            <span>Try again</span>
          </button>
        </div>
      )}

      {/* STATE C: Files Add-on Locked State */}
      {!loading && !error && !hasFilesAddon && (
        <div
          style={{
            backgroundColor: 'var(--ds-bg-surface-raised)',
            border: '1px solid var(--ds-border-subtle)',
            borderRadius: 'var(--ds-radius-md)',
            padding: '2rem 1.5rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.875rem',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--ds-radius-pill)',
              backgroundColor: 'var(--ds-emerald-subtle)',
              border: '1px solid var(--ds-emerald-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ds-emerald-light)',
            }}
          >
            <Lock size={20} />
          </div>

          <div style={{ maxWidth: '420px' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.375rem 0' }}>
              Verqio Files
            </h3>
            <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: '0 0 0.5rem 0', lineHeight: 1.45 }}>
              Attach briefs, designs, references and documents directly to your projects.
            </p>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--ds-emerald-light)',
                backgroundColor: 'rgba(16, 185, 129, 0.08)',
                padding: '0.2rem 0.6rem',
                borderRadius: 'var(--ds-radius-pill)',
                border: '1px solid var(--ds-emerald-border)',
              }}
            >
              5 GB secure project storage
            </span>
          </div>

          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={handleEnableFilesCheckout}
            disabled={checkoutLoading}
          >
            {checkoutLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                <Loader2 size={13} className="animate-spin" />
                <span>Starting checkout...</span>
              </div>
            ) : (
              <span>Enable Verqio Files — ₹149/month</span>
            )}
          </button>
        </div>
      )}

      {/* STATE D: Enabled Files State */}
      {!loading && !error && hasFilesAddon && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          {/* Subtle Storage Usage Meter */}
          {quota && quota.storageLimitBytes > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: 'var(--ds-bg-surface-inner)',
                padding: '0.5rem 0.75rem',
                borderRadius: 'var(--ds-radius-sm)',
                border: '1px solid var(--ds-border-subtle)',
                fontSize: '0.75rem',
                color: 'var(--ds-text-secondary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                <HardDrive size={13} color="var(--ds-text-muted)" />
                <span>
                  Storage: <strong style={{ color: 'var(--ds-text-primary)' }}>{formatFileSize(quota.storageUsedBytes)}</strong> of {formatFileSize(quota.storageLimitBytes)} used
                </span>
              </div>

              {/* Mini Progress Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '120px' }}>
                <div
                  style={{
                    flex: 1,
                    height: '5px',
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    borderRadius: 'var(--ds-radius-pill)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, quota.usagePercentage)}%`,
                      backgroundColor:
                        quota.usagePercentage > 90
                          ? 'var(--ds-rose)'
                          : quota.usagePercentage > 75
                            ? 'var(--ds-amber)'
                            : 'var(--ds-emerald)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
                <span style={{ fontSize: '0.6875rem', color: 'var(--ds-text-muted)', minWidth: '24px', textAlign: 'right' }}>
                  {Math.round(quota.usagePercentage)}%
                </span>
              </div>
            </div>
          )}

          {/* Active Uploads Indicator Bar */}
          {uploadQueue.some((u) => u.status === 'uploading' || u.status === 'confirming') && (
            <div
              style={{
                backgroundColor: 'rgba(14, 165, 233, 0.08)',
                border: '1px solid var(--ds-sky-border)',
                borderRadius: 'var(--ds-radius-sm)',
                padding: '0.5rem 0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.375rem',
              }}
            >
              {uploadQueue
                .filter((u) => u.status === 'uploading' || u.status === 'confirming')
                .map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.75rem',
                      color: 'var(--ds-sky)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', overflow: 'hidden' }}>
                      <Loader2 size={12} className="animate-spin" />
                      <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', maxWidth: '240px' }}>
                        {item.fileName}
                      </span>
                    </div>
                    <span>{item.status === 'confirming' ? 'Confirming...' : 'Uploading...'}</span>
                  </div>
                ))}
            </div>
          )}

          {/* Empty State */}
          {attachments.length === 0 && uploadQueue.length === 0 && (
            <div
              style={{
                backgroundColor: 'var(--ds-bg-surface-raised)',
                border: '1px solid var(--ds-border-subtle)',
                borderRadius: 'var(--ds-radius-md)',
                padding: '2.5rem 1.5rem',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <Paperclip size={24} color="var(--ds-text-muted)" />
              <div>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem 0' }}>
                  No files attached yet.
                </h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, maxWidth: '360px', lineHeight: 1.4 }}>
                  Add project briefs, designs, references or documents here.
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus size={13} />
                  <span>Add files</span>
                </button>
              )}
            </div>
          )}

          {/* Attachments List */}
          {attachments.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.375rem',
              }}
            >
              {attachments.map((att) => {
                const isDeleting = deletingId === att.id;
                const isDownloading = downloadingId === att.id;
                const uploadDate = new Date(att.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <div
                    key={att.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'var(--ds-bg-surface-inner)',
                      border: '1px solid var(--ds-border-subtle)',
                      borderRadius: 'var(--ds-radius-sm)',
                      padding: '0.5rem 0.75rem',
                      gap: '0.75rem',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    {/* Left: Icon + File Details */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: 'var(--ds-radius-xs)',
                          backgroundColor: 'var(--ds-bg-surface-raised)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {getFileIcon(att.fileName, att.mimeType)}
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          title={att.fileName}
                          style={{
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            color: 'var(--ds-text-primary)',
                            textOverflow: 'ellipsis',
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {att.fileName}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                          <span>{formatFileSize(att.fileSize)}</span>
                          <span style={{ margin: '0 0.375rem' }}>·</span>
                          <span>{att.uploadedByType === 'freelancer' ? 'Uploaded by you' : att.uploadedByName || 'Client'}</span>
                          <span style={{ margin: '0 0.375rem' }}>·</span>
                          <span>{uploadDate}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', height: '28px' }}
                        onClick={() => handleDownload(att)}
                        disabled={isDownloading}
                        title={`Download ${att.fileName}`}
                        aria-label={`Download ${att.fileName}`}
                      >
                        {isDownloading ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Download size={13} />
                        )}
                        <span style={{ marginLeft: '4px' }}>Download</span>
                      </button>

                      {!isReadOnly && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-danger ds-btn-sm"
                          style={{ padding: '0.25rem 0.5rem', height: '28px' }}
                          onClick={() => setConfirmDeleteFile(att)}
                          disabled={isDeleting}
                          title={`Delete ${att.fileName}`}
                          aria-label={`Delete ${att.fileName}`}
                        >
                          {isDeleting ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Trash2 size={13} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Delete Dialog */}
      {confirmDeleteFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-file-title"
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
        >
          <div
            style={{
              backgroundColor: 'var(--ds-bg-surface)',
              border: '1px solid var(--ds-border-default)',
              borderRadius: 'var(--ds-radius-lg)',
              maxWidth: '400px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: 'var(--ds-shadow-modal)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            <div>
              <h3
                id="delete-file-title"
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  color: 'var(--ds-text-primary)',
                  margin: '0 0 0.375rem 0',
                }}
              >
                Delete "{confirmDeleteFile.fileName}"?
              </h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.4 }}>
                This file will be permanently removed from the project and free up {formatFileSize(confirmDeleteFile.fileSize)} of storage.
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.625rem' }}>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setConfirmDeleteFile(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-danger ds-btn-sm"
                onClick={handleDeleteConfirm}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
