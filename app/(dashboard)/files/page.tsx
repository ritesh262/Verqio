'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Paperclip,
  Plus,
  Download,
  Trash2,
  Lock,
  Search,
  FolderKanban,
  HardDrive,
  Loader2,
  AlertCircle,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileArchive,
  FileCode,
  File,
  X,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { formatFileSize, AttachmentItem, StorageQuotaInfo } from '@/components/freelancer/ProjectAttachments';
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage';
import { PageTitle } from '@/components/PageTitle';
import { ProjectSelect, SearchInput } from '@/components/ui';

interface ProjectOption {
  id: string;
  project_name: string;
  client_name: string;
}

interface HubAttachmentItem extends AttachmentItem {
  projectName?: string;
  clientName?: string;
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

function FilesHubContent() {
  const searchParams = useSearchParams();
  const initialProjectFilter = searchParams.get('project') || searchParams.get('projectId') || 'all';

  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [attachments, setAttachments] = useState<HubAttachmentItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [quota, setQuota] = useState<StorageQuotaInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState<string>(initialProjectFilter);
  const [uploadTargetProject, setUploadTargetProject] = useState<string>('');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Array<{ id: string; name: string; status: string }>>([]);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<HubAttachmentItem | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // 1. Fetch Projects, Quota, and Attachments
  const fetchData = useCallback(async () => {
    if (!FILES_FEATURE_AVAILABLE) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [attRes, quotaRes, projRes] = await Promise.all([
        fetch('/api/attachments'),
        fetch('/api/account/storage'),
        fetch('/api/projects'),
      ]);

      if (!attRes.ok) throw new Error('Failed to load attachments.');
      const attData = await attRes.json();
      setAttachments(attData.attachments || []);

      if (quotaRes.ok) {
        const quotaData = await quotaRes.json();
        setQuota(quotaData);
      }

      if (projRes.ok) {
        const projData = await projRes.json();
        setProjects(projData.projects || []);
      }
    } catch (err: any) {
      console.error('Error loading files hub:', err);
      setError(err?.message || 'Unable to load files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Update selected project if URL query changes
  useEffect(() => {
    const proj = searchParams.get('project') || searchParams.get('projectId');
    if (proj) {
      setSelectedProject(proj);
    }
  }, [searchParams]);

  // Check URL params for checkout return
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

  // 2. Stripe Checkout Trigger
  const handleEnableFilesCheckout = async () => {
    try {
      setCheckoutLoading(true);
      const res = await fetch('/api/stripe/checkout/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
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

  // 3. Initiate Add Files
  const handleAddFilesClick = () => {
    if (!hasFilesAddon) {
      handleEnableFilesCheckout();
      return;
    }
    if (selectedProject !== 'all' && selectedProject !== '') {
      setUploadTargetProject(selectedProject);
      fileInputRef.current?.click();
    } else if (projects.length === 1) {
      setUploadTargetProject(projects[0].id);
      fileInputRef.current?.click();
    } else {
      setIsUploadModalOpen(true);
    }
  };

  const handleSelectProjectForUpload = (projId: string) => {
    setUploadTargetProject(projId);
    setIsUploadModalOpen(false);
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 100);
  };

  // 4. Direct Upload Execution
  const processFileUpload = async (file: globalThis.File, projId: string, uploadId: string) => {
    try {
      // Step A: Upload ticket
      const ticketRes = await fetch(`/api/projects/${projId}/attachments/upload-ticket`, {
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
        throw new Error(ticketData.error || 'Failed to get upload ticket.');
      }

      // Step B: Direct Storage Upload
      setUploadingFiles((prev) =>
        prev.map((u) => (u.id === uploadId ? { ...u, status: 'Uploading...' } : u))
      );

      const storageUploadRes = await fetch(ticketData.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });

      if (!storageUploadRes.ok) {
        throw new Error('Failed to upload data to storage.');
      }

      // Step C: Confirm
      setUploadingFiles((prev) =>
        prev.map((u) => (u.id === uploadId ? { ...u, status: 'Confirming...' } : u))
      );

      const confirmRes = await fetch(`/api/projects/${projId}/attachments/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachmentId: ticketData.attachmentId,
          fileName: ticketData.sanitizedFileName || file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          entityType: 'general',
        }),
      });

      if (!confirmRes.ok) {
        throw new Error('Failed to confirm attachment.');
      }

      showToast(`Uploaded "${file.name}" successfully`, 'success');
      setUploadingFiles((prev) => prev.filter((u) => u.id !== uploadId));
      fetchData();
    } catch (err: any) {
      console.error(`Upload error for ${file.name}:`, err);
      showToast(err?.message || 'Upload failed.', 'error');
      setUploadingFiles((prev) => prev.filter((u) => u.id !== uploadId));
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !uploadTargetProject) return;

    const fileList = Array.from(files);
    fileList.forEach((file) => {
      if (file.size > 25 * 1024 * 1024) {
        showToast(`"${file.name}" exceeds 25 MB maximum size limit.`, 'error');
        return;
      }
      const uploadId = `up_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setUploadingFiles((prev) => [...prev, { id: uploadId, name: file.name, status: 'Starting...' }]);
      processFileUpload(file, uploadTargetProject, uploadId);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // 5. Download Action
  const handleDownload = async (att: HubAttachmentItem) => {
    try {
      setDownloadingId(att.id);
      const res = await fetch(`/api/projects/${att.projectId}/attachments/${att.id}/download`);
      const data = await res.json();

      if (!res.ok || !data.signedUrl) {
        throw new Error(data.error || 'Failed to generate download link.');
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
      showToast(err?.message || 'Download failed.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  // 6. Delete Action
  const handleDeleteConfirm = async () => {
    if (!confirmDeleteFile) return;
    const target = confirmDeleteFile;
    setConfirmDeleteFile(null);

    try {
      setDeletingId(target.id);
      const res = await fetch(`/api/projects/${target.projectId}/attachments/${target.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) throw new Error('Failed to delete attachment.');

      setAttachments((prev) => prev.filter((a) => a.id !== target.id));
      showToast(`Deleted "${target.fileName}"`, 'success');
      fetchData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete attachment.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  // 7. Filter & Group Attachments by Project
  const filteredAttachments = useMemo(() => {
    return attachments.filter((att) => {
      const matchProj = selectedProject === 'all' || att.projectId === selectedProject;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        att.fileName.toLowerCase().includes(q) ||
        (att.projectName && att.projectName.toLowerCase().includes(q)) ||
        (att.uploadedByName && att.uploadedByName.toLowerCase().includes(q));
      return matchProj && matchSearch;
    });
  }, [attachments, selectedProject, searchQuery]);

  const groupedByProject = useMemo(() => {
    const map = new Map<string, { projectName: string; clientName?: string; files: HubAttachmentItem[] }>();

    filteredAttachments.forEach((att) => {
      if (!map.has(att.projectId)) {
        map.set(att.projectId, {
          projectName: att.projectName || 'Untitled Project',
          clientName: att.clientName,
          files: [],
        });
      }
      map.get(att.projectId)!.files.push(att);
    });

    return Array.from(map.entries()).map(([projectId, data]) => ({
      projectId,
      projectName: data.projectName,
      clientName: data.clientName,
      files: data.files,
    }));
  }, [filteredAttachments]);

  const hasFilesAddon = quota?.hasAddon ?? false;

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageTitle title="Files" />
      {/* Hidden File Input (Only present when feature is live and unlocked) */}
      {FILES_FEATURE_AVAILABLE && hasFilesAddon && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.zip,.docx,.xlsx,.txt"
          style={{ display: 'none' }}
          onChange={handleFilesSelected}
          aria-label="Upload files"
        />
      )}

      {/* Header Block */}
      <div className="pd-header-block" style={{ padding: '1.25rem 1.5rem', marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className="pd-title" style={{ fontSize: '1.5rem', margin: '0 0 0.25rem 0' }}>
              Files
            </h1>
            <p style={{ color: 'var(--ds-text-secondary)', fontSize: '0.875rem', margin: 0, lineHeight: 1.4 }}>
              Keep project briefs, designs, references and documents organized in one place.
            </p>
          </div>

          {FILES_FEATURE_AVAILABLE && hasFilesAddon && (
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={handleAddFilesClick}
              disabled={projects.length === 0}
            >
              <Plus size={14} />
              <span>Add files</span>
            </button>
          )}
        </div>

        {/* Compact Storage Section (Subtle) */}
        {FILES_FEATURE_AVAILABLE && hasFilesAddon && quota && quota.storageLimitBytes > 0 && (
          <div
            style={{
              marginTop: '1rem',
              paddingTop: '0.875rem',
              borderTop: '1px solid var(--ds-border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
              fontSize: '0.75rem',
              color: 'var(--ds-text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <HardDrive size={14} color="var(--ds-text-muted)" />
              <span>
                Storage: <strong style={{ color: 'var(--ds-text-primary)' }}>{formatFileSize(quota.storageUsedBytes)}</strong> / {formatFileSize(quota.storageLimitBytes)} used
              </span>
              <span style={{ color: 'var(--ds-text-muted)' }}>·</span>
              <span>{formatFileSize(quota.remainingBytes)} remaining</span>
            </div>

            {/* Mini Progress Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '160px' }}>
              <div
                style={{
                  flex: 1,
                  height: '6px',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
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
                  }}
                />
              </div>
              <span style={{ fontSize: '0.6875rem', color: 'var(--ds-text-muted)', minWidth: '28px', textAlign: 'right' }}>
                {Math.round(quota.usagePercentage)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* STATE: Coming Soon State */}
      {!FILES_FEATURE_AVAILABLE && (
        <div
          className="pd-panel-card"
          style={{
            padding: '3.5rem 1.5rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.25rem',
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: 'var(--ds-radius-pill)',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid var(--ds-emerald-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ds-emerald)',
            }}
          >
            <Paperclip size={24} />
          </div>

          <div style={{ maxWidth: '460px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: 0 }}>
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

            <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', margin: '0 0 1rem', lineHeight: 1.5 }}>
              Keep project briefs, designs, references and documents together with your work.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <span
                style={{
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

            <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0, lineHeight: 1.45 }}>
              Coming soon — we're preparing this feature.
            </p>
          </div>
        </div>
      )}

      {/* When feature is available, render active / locked dashboard */}
      {FILES_FEATURE_AVAILABLE && (
        <>
          {uploadingFiles.length > 0 && (
            <div
              style={{
                backgroundColor: 'rgba(14, 165, 233, 0.08)',
                border: '1px solid var(--ds-sky-border)',
                borderRadius: 'var(--ds-radius-sm)',
                padding: '0.625rem 0.875rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.375rem',
              }}
            >
              {uploadingFiles.map((item) => (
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Loader2 size={13} className="animate-spin" />
                    <span>{item.name}</span>
                  </div>
                  <span>{item.status}</span>
                </div>
              ))}
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.625rem', padding: '4rem 1rem', color: 'var(--ds-text-muted)', fontSize: '0.875rem' }}>
              <Loader2 size={18} className="animate-spin" />
              <span>Loading project files...</span>
            </div>
          )}

          {/* Error State */}
          {!loading && error && (
            <div className="pd-panel-card" style={{ padding: '2.5rem 1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
              <AlertCircle size={24} color="var(--ds-rose)" />
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                  Unable to load files
                </h3>
                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-muted)', margin: 0 }}>{error}</p>
              </div>
              <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={fetchData}>
                <RefreshCw size={13} />
                <span>Try again</span>
              </button>
            </div>
          )}

          {/* STATE A: Locked State (Files Add-on Disabled) */}
          {!loading && !error && !hasFilesAddon && (
            <div className="pd-panel-card" style={{ padding: '3rem 1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: 'var(--ds-radius-pill)',
                  backgroundColor: 'var(--ds-emerald-subtle)',
                  border: '1px solid var(--ds-emerald-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ds-emerald-light)',
                }}
              >
                <Lock size={22} />
              </div>

              <div style={{ maxWidth: '440px' }}>
                <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.375rem' }}>
                  Verqio Files
                </h2>
                <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', margin: '0 0 0.625rem', lineHeight: 1.45 }}>
                  Keep project briefs, designs, references and documents together.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: 'var(--ds-emerald-light)',
                      backgroundColor: 'rgba(16, 185, 129, 0.08)',
                      padding: '0.2rem 0.6rem',
                      borderRadius: 'var(--ds-radius-pill)',
                      border: '1px solid var(--ds-emerald-border)',
                    }}
                  >
                    5 GB secure storage
                  </span>
                </div>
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

          {/* STATE B: Enabled Files Hub */}
          {!loading && !error && hasFilesAddon && (
            <>
              {/* Controls: Search & Project Filter */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                }}
              >
                {/* Search Input */}
                <div style={{ flex: '1 1 240px', maxWidth: '360px' }}>
                  <SearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search files or projects..."
                    size="sm"
                    ariaLabel="Search files"
                  />
                </div>

                {/* Project Filter Select */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: '220px', maxWidth: '340px' }}>
                  <ProjectSelect
                    id="project-filter-select"
                    projects={projects}
                    value={selectedProject}
                    onChange={setSelectedProject}
                    allowAll={true}
                    allValue="all"
                    allLabel="All Projects"
                    size="sm"
                    ariaLabel="Filter files by project"
                  />
                </div>
              </div>

              {/* Grouped Files List */}
              {groupedByProject.length === 0 ? (
                <div className="pd-panel-card" style={{ padding: '3rem 1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                  <Paperclip size={24} color="var(--ds-text-muted)" />
                  <div>
                    <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                      {searchQuery || selectedProject !== 'all' ? 'No matching files found' : 'No files attached yet'}
                    </h3>
                    <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, maxWidth: '380px', lineHeight: 1.4 }}>
                      {searchQuery || selectedProject !== 'all'
                        ? 'Try adjusting your search terms or project filter.'
                        : 'Add project briefs, designs, references or documents to keep your work organized.'}
                    </p>
                  </div>
                  {(!searchQuery && selectedProject === 'all') && (
                    <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={handleAddFilesClick}>
                      <Plus size={13} />
                      <span>Add files</span>
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {groupedByProject.map((group) => (
                    <div key={group.projectId} className="pd-panel-card" style={{ padding: '1rem 1.25rem' }}>
                      {/* Project Section Header */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingBottom: '0.625rem',
                          marginBottom: '0.625rem',
                          borderBottom: '1px solid var(--ds-border-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <FolderKanban size={16} color="var(--ds-emerald)" />
                          <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: 0 }}>
                            {group.projectName}
                          </h2>
                          {group.clientName && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)' }}>
                              · {group.clientName}
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/projects/${group.projectId}`}
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', height: '24px' }}
                          title="Open project"
                        >
                          <span>Project</span>
                          <ExternalLink size={11} />
                        </Link>
                      </div>

                      {/* Files List in Project */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                        {group.files.map((att) => {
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
                              }}
                            >
                              {/* File Details */}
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

                              {/* Actions */}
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
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* MODAL 1: Select Target Project for Upload */}
          {isUploadModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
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
                  maxWidth: '420px',
                  width: '100%',
                  padding: '1.5rem',
                  boxShadow: 'var(--ds-shadow-modal)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: 0 }}>
                    Select Target Project
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsUploadModalOpen(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer' }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
                  Choose which project these files should be attached to:
                </p>

                <div style={{ margin: '0.75rem 0' }}>
                  <ProjectSelect
                    id="files-upload-project-select"
                    projects={projects}
                    value=""
                    onChange={(projId) => {
                      if (projId) {
                        handleSelectProjectForUpload(projId);
                      }
                    }}
                    placeholder="Search and select project..."
                    size="md"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => setIsUploadModalOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 2: Confirm Delete Dialog */}
          {confirmDeleteFile && (
            <div
              role="dialog"
              aria-modal="true"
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
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.375rem' }}>
                    Delete "{confirmDeleteFile.fileName}"?
                  </h3>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.4 }}>
                    This file will be permanently removed from{' '}
                    <strong style={{ color: 'var(--ds-text-primary)' }}>{confirmDeleteFile.projectName}</strong>.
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
        </>
      )}
    </div>
  );
}

export default function FilesPage() {
  return (
    <Suspense
      fallback={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.625rem', padding: '4rem 1rem', color: 'var(--ds-text-muted)', fontSize: '0.875rem' }}>
          <Loader2 size={18} className="animate-spin" />
          <span>Loading Files Hub...</span>
        </div>
      }
    >
      <FilesHubContent />
    </Suspense>
  );
}
