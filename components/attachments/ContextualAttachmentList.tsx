'use client';

import React, { useState } from 'react';
import {
  Download,
  Trash2,
  Loader2,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileArchive,
  FileCode,
  File,
} from 'lucide-react';
import { formatFileSize, AttachmentItem } from '@/components/freelancer/ProjectAttachments';
import { useToast } from '@/components/ToastContext';

export interface ContextualAttachmentListProps {
  attachments: AttachmentItem[];
  projectId: string;
  isReadOnly?: boolean;
  onDeleted?: (deletedId: string) => void;
}

function getFileIcon(fileName: string, mimeType?: string) {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext) || mimeType?.startsWith('image/')) {
    return <ImageIcon size={14} style={{ color: 'var(--ds-sky)' }} />;
  }
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    return <FileText size={14} style={{ color: 'var(--ds-rose-light)' }} />;
  }
  if (['docx', 'doc'].includes(ext)) {
    return <FileText size={14} style={{ color: 'var(--ds-sky)' }} />;
  }
  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    return <FileSpreadsheet size={14} style={{ color: 'var(--ds-emerald)' }} />;
  }
  if (['zip', 'rar', 'tar', 'gz'].includes(ext)) {
    return <FileArchive size={14} style={{ color: 'var(--ds-amber)' }} />;
  }
  if (['txt', 'md', 'json'].includes(ext)) {
    return <FileCode size={14} style={{ color: 'var(--ds-text-secondary)' }} />;
  }
  return <File size={14} style={{ color: 'var(--ds-text-secondary)' }} />;
}

export function ContextualAttachmentList({
  attachments,
  projectId,
  isReadOnly = false,
  onDeleted,
}: ContextualAttachmentListProps) {
  const { showToast } = useToast();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!attachments || attachments.length === 0) return null;

  const handleDownload = async (att: AttachmentItem) => {
    try {
      setDownloadingId(att.id);
      const res = await fetch(`/api/projects/${projectId}/attachments/${att.id}/download`);
      const data = await res.json();

      if (!res.ok || !data.signedUrl) {
        throw new Error(data.error || 'Failed to get download URL.');
      }

      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.download = att.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      console.error('Attachment download error:', err);
      showToast(err?.message || 'Download failed.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (att: AttachmentItem) => {
    try {
      setDeletingId(att.id);
      const res = await fetch(`/api/projects/${projectId}/attachments/${att.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        throw new Error('Failed to delete attachment.');
      }

      showToast(`Removed "${att.fileName}"`, 'success');
      onDeleted?.(att.id);
    } catch (err: any) {
      console.error('Attachment delete error:', err);
      showToast(err?.message || 'Failed to remove file.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.375rem' }}>
      {attachments.map((att) => (
        <div
          key={att.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--ds-bg-surface-inner)',
            border: '1px solid var(--ds-border-subtle)',
            borderRadius: 'var(--ds-radius-xs)',
            padding: '0.3rem 0.5rem',
            gap: '0.5rem',
            fontSize: '0.75rem',
          }}
        >
          {/* File Icon & Name */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, flex: 1 }}>
            <span style={{ flexShrink: 0 }}>{getFileIcon(att.fileName, att.mimeType)}</span>
            <span
              title={att.fileName}
              style={{
                color: 'var(--ds-text-primary)',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                fontWeight: 500,
              }}
            >
              {att.fileName}
            </span>
            <span style={{ color: 'var(--ds-text-muted)', fontSize: '0.6875rem', flexShrink: 0 }}>
              ({formatFileSize(att.fileSize)})
            </span>
            {att.uploadedByType === 'client' && (
              <span
                style={{
                  fontSize: '0.625rem',
                  backgroundColor: 'rgba(59, 130, 246, 0.1)',
                  color: 'var(--ds-sky)',
                  padding: '0.05rem 0.35rem',
                  borderRadius: 'var(--ds-radius-pill)',
                  fontWeight: 500,
                  flexShrink: 0,
                }}
              >
                {att.uploadedByName ? `Uploaded by ${att.uploadedByName}` : 'Client'}
              </span>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
            <button
              type="button"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--ds-text-secondary)',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
              }}
              onClick={() => handleDownload(att)}
              disabled={downloadingId === att.id}
              title={`Download ${att.fileName}`}
              aria-label={`Download ${att.fileName}`}
            >
              {downloadingId === att.id ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Download size={12} />
              )}
            </button>

            {!isReadOnly && (
              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ds-rose)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                }}
                onClick={() => handleDelete(att)}
                disabled={deletingId === att.id}
                title={`Delete ${att.fileName}`}
                aria-label={`Delete ${att.fileName}`}
              >
                {deletingId === att.id ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Trash2 size={12} />
                )}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
