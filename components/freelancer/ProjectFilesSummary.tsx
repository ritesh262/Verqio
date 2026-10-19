'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Paperclip,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileArchive,
  FileCode,
  File,
  ArrowRight,
  Loader2,
  Lock,
} from 'lucide-react';
import { formatFileSize, AttachmentItem } from './ProjectAttachments';
import { FilesUpgradeModal } from '@/components/attachments/FilesUpgradeModal';
import { FilesComingSoonModal } from '@/components/attachments/FilesComingSoonModal';
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage';

interface ProjectFilesSummaryProps {
  projectId: string;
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

export function ProjectFilesSummary({ projectId }: ProjectFilesSummaryProps) {
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasAddon, setHasAddon] = useState<boolean | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isComingSoonModalOpen, setIsComingSoonModalOpen] = useState(false);

  useEffect(() => {
    if (!FILES_FEATURE_AVAILABLE) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function loadData() {
      try {
        const [attRes, quotaRes] = await Promise.all([
          fetch(`/api/projects/${projectId}/attachments`),
          fetch('/api/account/storage'),
        ]);

        if (attRes.ok && isMounted) {
          const data = await attRes.json();
          setAttachments(data.attachments || []);
        }

        if (quotaRes.ok && isMounted) {
          const quota = await quotaRes.json();
          setHasAddon(quota.hasAddon ?? false);
        }
      } catch (err) {
        console.error('Error loading project files summary:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [projectId]);

  // COMING SOON VIEW: Compact, restrained contextual section
  if (!FILES_FEATURE_AVAILABLE) {
    return (
      <>
        <div className="pd-panel-card" style={{ padding: '1rem' }}>
          {/* Header */}
          <div className="pd-panel-header" style={{ marginBottom: '0.625rem' }}>
            <div className="pd-panel-title-wrap">
              <h2 className="pd-panel-title" style={{ fontSize: '0.875rem' }}>
                <Paperclip size={15} color="var(--ds-emerald)" />
                <span>Attachments</span>
              </h2>
            </div>
            <span
              style={{
                fontSize: '0.625rem',
                fontWeight: 600,
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                color: 'var(--ds-text-muted)',
                padding: '0.1rem 0.4rem',
                borderRadius: 'var(--ds-radius-pill)',
              }}
            >
              Coming soon
            </span>
          </div>

          {/* Contextual Body */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.375rem',
              backgroundColor: 'var(--ds-bg-surface-inner)',
              padding: '0.625rem 0.75rem',
              borderRadius: 'var(--ds-radius-sm)',
              border: '1px solid var(--ds-border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-text-primary)' }}>
              <Paperclip size={12} style={{ color: 'var(--ds-emerald)' }} />
              <span>Verqio Files — Coming soon</span>
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.4 }}>
              Keep briefs, designs and documents with the project.
            </p>
          </div>
        </div>

        <FilesComingSoonModal
          isOpen={isComingSoonModalOpen}
          onClose={() => setIsComingSoonModalOpen(false)}
        />
      </>
    );
  }

  // ACTIVE / ENTITLEMENT VIEW (When feature is available)
  return (
    <>
      <div className="pd-panel-card" style={{ padding: '1rem' }}>
        {/* Header */}
        <div className="pd-panel-header" style={{ marginBottom: '0.75rem' }}>
          <div className="pd-panel-title-wrap">
            <h2 className="pd-panel-title" style={{ fontSize: '0.875rem' }}>
              <Paperclip size={15} color="var(--ds-emerald)" />
              <span>Files</span>
              {hasAddon === false && (
                <Lock size={12} style={{ color: 'var(--ds-amber)', marginLeft: '2px' }} />
              )}
            </h2>
            {attachments.length > 0 && (
              <span className="dash-col-badge">{attachments.length}</span>
            )}
          </div>

          <Link
            href={`/files?project=${projectId}`}
            className="ds-btn ds-btn-secondary ds-btn-sm"
            style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', height: '26px' }}
          >
            <span>View all</span>
            <ArrowRight size={12} />
          </Link>
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 0', color: 'var(--ds-text-muted)', fontSize: '0.75rem' }}>
            <Loader2 size={13} className="animate-spin" />
            <span>Loading files...</span>
          </div>
        ) : hasAddon === false ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              backgroundColor: 'var(--ds-bg-surface-inner)',
              padding: '0.625rem 0.75rem',
              borderRadius: 'var(--ds-radius-sm)',
              border: '1px solid var(--ds-border-subtle)',
            }}
          >
            <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.4 }}>
              Attach project briefs, designs and documents.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', height: '26px' }}
                onClick={() => setIsUpgradeModalOpen(true)}
              >
                <Lock size={11} />
                <span>Unlock Files</span>
              </button>
            </div>
          </div>
        ) : attachments.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0', fontSize: '0.75rem', color: 'var(--ds-text-muted)' }}>
            <span>No files attached yet.</span>
            <Link
              href={`/files?project=${projectId}`}
              style={{ color: 'var(--ds-emerald-light)', fontWeight: 600, textDecoration: 'none' }}
            >
              + Add file
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            {attachments.slice(0, 3).map((att) => (
              <div
                key={att.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: 'var(--ds-bg-surface-inner)',
                  border: '1px solid var(--ds-border-subtle)',
                  borderRadius: 'var(--ds-radius-xs)',
                  padding: '0.375rem 0.5rem',
                  gap: '0.5rem',
                  fontSize: '0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, flex: 1 }}>
                  <span style={{ flexShrink: 0 }}>{getFileIcon(att.fileName, att.mimeType)}</span>
                  <span
                    title={att.fileName}
                    style={{
                      color: 'var(--ds-text-primary)',
                      textOverflow: 'ellipsis',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {att.fileName}
                  </span>
                </div>
                <span style={{ color: 'var(--ds-text-muted)', fontSize: '0.6875rem', flexShrink: 0 }}>
                  {formatFileSize(att.fileSize)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <FilesUpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        projectId={projectId}
      />
    </>
  );
}
