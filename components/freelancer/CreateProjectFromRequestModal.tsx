'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  X,
  CheckCircle2,
  Copy,
  Check,
  ArrowRight,
  User,
  Mail,
  DollarSign,
  Calendar,
  FileText,
  Plus,
  Trash2,
  Sparkles,
  Layers,
  ShieldCheck,
  Lock,
  ArrowLeft,
  ExternalLink,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { StoredProjectRequest } from '@/lib/project-requests/store';
import { useToast } from '@/components/ToastContext';
import { CURRENCIES_LIST, getCurrencySymbol, formatCurrencyLabel } from '@/lib/currency';
import { copyToClipboard } from '@/lib/clipboard';
import { CustomSelect, CustomSelectOption, PriorityBadge } from '@/components/ui';
import { getTodayDateString, isDateInPast } from '@/lib/date';

const PRIORITY_OPTIONS: CustomSelectOption<'standard' | 'high' | 'urgent'>[] = [
  {
    value: 'standard',
    label: 'Standard',
    description: 'Normal priority',
    dotColor: '#10B981',
  },
  {
    value: 'high',
    label: 'High',
    description: 'High priority',
    dotColor: '#F59E0B',
  },
  {
    value: 'urgent',
    label: 'Urgent',
    description: 'Highest priority',
    dotColor: '#EF4444',
  },
];

const REVISION_OPTIONS: CustomSelectOption<number>[] = [
  { value: 1, label: '1 Round of Revision' },
  { value: 2, label: '2 Rounds of Revision' },
  { value: 3, label: '3 Rounds of Revision' },
  { value: 5, label: '5 Rounds of Revision' },
];

interface CreateProjectFromRequestModalProps {
  request: StoredProjectRequest | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
  initialTab?: WorkspaceTab;
}

export type WorkspaceTab = 'requirements' | 'build';

const MAX_ITEMS_LIMIT = 10;
const MAX_ITEM_CHARS = 200;

function getInitialFormData(request: StoredProjectRequest | null) {
  if (!request) {
    return {
      formData: {
        name: '',
        client_name: '',
        client_email: '',
        price: '1500',
        currency: 'USD',
        deadline: '',
        description: '',
        revision_rounds: 2,
        priority: 'standard' as 'standard' | 'high' | 'urgent',
        deliverables: ['Custom responsive design', 'Frontend implementation & integrations', 'Testing & mobile optimization'],
        included: ['Desktop & mobile responsive layouts', 'Standard QA testing', '2 rounds of revision'],
        excluded: ['Copywriting and content creation', 'Domain & web hosting fees', 'Third-party API licensing costs'],
      },
      hadMoreThan10: false,
    };
  }

  let initialDeliverables: string[] = [];
  let hadMoreThan10 = false;

  if (request.deliverables && request.deliverables.trim().length > 0) {
    const rawItems = request.deliverables
      .split('\n')
      .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((s) => s.length > 0)
      .map((s) => s.slice(0, MAX_ITEM_CHARS));

    if (rawItems.length > MAX_ITEMS_LIMIT) {
      hadMoreThan10 = true;
      initialDeliverables = rawItems.slice(0, MAX_ITEMS_LIMIT);
    } else {
      initialDeliverables = rawItems;
    }
  }

  if (initialDeliverables.length === 0) {
    initialDeliverables = [
      `${request.title} — Core Implementation`.slice(0, MAX_ITEM_CHARS),
      'Responsive layout and UI design',
      'Final quality assurance testing and deployment',
    ];
  }

  const data = {
    name: request.title || '',
    client_name: request.client_name || '',
    client_email: request.client_email || '',
    price: request.estimated_budget !== null && request.estimated_budget !== undefined ? String(request.estimated_budget) : '1500',
    currency: request.currency || 'USD',
    deadline: request.target_deadline || '',
    description: request.description || '',
    revision_rounds: 2,
    priority: 'standard' as 'standard' | 'high' | 'urgent',
    deliverables: initialDeliverables,
    included: [
      'Desktop and mobile responsive layouts',
      'Standard cross-browser compatibility testing',
      'Agreed baseline deliverables with 2 revision rounds',
    ],
    excluded: [
      'Out-of-scope feature additions after scope lock',
      'Domain registration and third-party hosting charges',
      'Third-party software licensing & API usage fees',
    ],
  };

  return { formData: data, hadMoreThan10 };
}

export function CreateProjectFromRequestModal({
  request,
  isOpen,
  onClose,
  onRefresh,
  initialTab = 'requirements',
}: CreateProjectFromRequestModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdProject, setCreatedProject] = useState<{ id: string; share_token: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Active Workspace Tab: 'requirements' (01 Client Requirements) or 'build' (02 Build Project)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);

  // Confirmation dialog state for discarding unsaved changes
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const initialComputed = getInitialFormData(request);

  // Notice if client submitted > 10 items
  const [clientExceededLimitNotice, setClientExceededLimitNotice] = useState(initialComputed.hadMoreThan10);

  // Form State prefilled intelligently from client request
  const [formData, setFormData] = useState(initialComputed.formData);

  // Track initial prefilled form state to detect dirty edits
  const [initialFormData, setInitialFormData] = useState<string>(JSON.stringify(initialComputed.formData));

  useEffect(() => {
    setMounted(true);
  }, []);

  // Synchronize when request prop changes
  useEffect(() => {
    if (!request) return;

    const { formData: data, hadMoreThan10 } = getInitialFormData(request);
    setFormData(data);
    setInitialFormData(JSON.stringify(data));
    setClientExceededLimitNotice(hadMoreThan10);
    setCreatedProject(null);
    setShowDiscardConfirm(false);
    setActiveTab(initialTab);
  }, [request, initialTab]);

  // Check if freelancer has made any unsaved changes in Build Project
  const isFormDirty = useCallback(() => {
    if (!initialFormData) return false;
    return JSON.stringify(formData) !== initialFormData;
  }, [formData, initialFormData]);

  // Safe close handler that prompts if changes exist
  const handleRequestClose = useCallback(() => {
    if (createdProject) {
      onClose();
      return;
    }
    if (isFormDirty()) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }, [createdProject, isFormDirty, onClose]);

  // Lock background scroll when modal is open & Escape key listener
  useEffect(() => {
    if (!isOpen) return;

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          handleRequestClose();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loading, showDiscardConfirm, handleRequestClose]);

  if (!isOpen || !request) return null;

  const sym = getCurrencySymbol(formData.currency);

  const handleArrayChange = (field: 'deliverables' | 'included' | 'excluded', index: number, value: string) => {
    const truncated = value.slice(0, MAX_ITEM_CHARS);
    setFormData((prev) => {
      const updated = [...prev[field]];
      updated[index] = truncated;
      return { ...prev, [field]: updated };
    });
  };

  const handleAddItem = (field: 'deliverables' | 'included' | 'excluded') => {
    setFormData((prev) => {
      if (prev[field].length >= MAX_ITEMS_LIMIT) return prev;
      return {
        ...prev,
        [field]: [...prev[field], ''],
      };
    });
  };

  const handleRemoveItem = (field: 'deliverables' | 'included' | 'excluded', index: number) => {
    setFormData((prev) => {
      if (prev[field].length <= 1) return prev;
      const updated = prev[field].filter((_, i) => i !== index);
      return { ...prev, [field]: updated };
    });
  };

  const handleCopyLink = async (shareToken: string) => {
    const url = typeof window !== 'undefined'
      ? `${window.location.origin}/scope/${shareToken}`
      : `https://verqio.com/scope/${shareToken}`;
    const success = await copyToClipboard(url);
    if (success) {
      setCopied(true);
      showToast('Permanent project link copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!formData.name.trim()) {
      showToast('Project title is required.', 'error');
      setActiveTab('build');
      return;
    }
    if (!formData.client_name.trim()) {
      showToast('Client name is required.', 'error');
      setActiveTab('build');
      return;
    }
    if (!formData.price || Number(formData.price) <= 0) {
      showToast('Please specify a valid agreed contract value.', 'error');
      setActiveTab('build');
      return;
    }
    if (formData.deadline && isDateInPast(formData.deadline)) {
      showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
      setActiveTab('build');
      return;
    }

    // Filter out blank items and enforce 10 item max limit + 200 char max limit
    const filteredDeliverables = formData.deliverables
      .map((d) => d.trim().slice(0, MAX_ITEM_CHARS))
      .filter((d) => d.length > 0);

    if (filteredDeliverables.length === 0) {
      showToast('Please add at least one deliverable.', 'error');
      setActiveTab('build');
      return;
    }

    if (filteredDeliverables.length > MAX_ITEMS_LIMIT) {
      showToast(`Maximum ${MAX_ITEMS_LIMIT} deliverables allowed.`, 'error');
      setActiveTab('build');
      return;
    }

    const filteredIncluded = formData.included
      .map((i) => i.trim().slice(0, MAX_ITEM_CHARS))
      .filter((i) => i.length > 0);

    if (filteredIncluded.length > MAX_ITEMS_LIMIT) {
      showToast(`Maximum ${MAX_ITEMS_LIMIT} included items allowed.`, 'error');
      setActiveTab('build');
      return;
    }

    const filteredExcluded = formData.excluded
      .map((e) => e.trim().slice(0, MAX_ITEM_CHARS))
      .filter((e) => e.length > 0);

    if (filteredExcluded.length > MAX_ITEMS_LIMIT) {
      showToast(`Maximum ${MAX_ITEMS_LIMIT} excluded items allowed.`, 'error');
      setActiveTab('build');
      return;
    }

    try {
      setLoading(true);

      const payload = {
        name: formData.name.trim(),
        client_name: formData.client_name.trim(),
        client_email: formData.client_email.trim() || undefined,
        price: Number(formData.price),
        currency: formData.currency,
        deadline: formData.deadline || undefined,
        description: formData.description.trim() || undefined,
        revision_rounds: Number(formData.revision_rounds) || 2,
        priority: formData.priority || 'standard',
        additional_rate: 75,
        deliverables: filteredDeliverables,
        included: filteredIncluded,
        excluded: filteredExcluded,
      };

      const res = await fetch(`/api/project-requests/${request.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to create official project from request');
      }

      setCreatedProject({
        id: data.project_id,
        share_token: data.share_token,
      });

      showToast('Official project created successfully!', 'success');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project_requests_updated'));
      }
      onRefresh();
    } catch (err: any) {
      showToast(err.message || 'Something went wrong', 'error');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="ds-modal-backdrop fin-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-request-title"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100dvh',
        zIndex: 'var(--ds-z-modal-backdrop, 1000)',
        backgroundColor: 'rgba(3, 7, 18, 0.85)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <div
        className="ds-modal-container modal-card fin-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(860px, calc(100vw - 32px))',
          maxWidth: '860px',
          maxHeight: 'min(88vh, 820px)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
          borderRadius: 'var(--ds-radius-modal, 8px)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden',
          boxSizing: 'border-box',
          margin: 'auto',
          position: 'relative',
          color: 'var(--ds-text-primary, #F8FAFC)',
        }}
      >
        <style>{`
          .workspace-tab-btn {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: flex-start;
            gap: 12px;
            padding: 12px 18px;
            background: rgba(255, 255, 255, 0.02);
            border: none;
            border-bottom: 2px solid transparent;
            color: var(--ds-text-secondary, #94A3B8);
            cursor: pointer;
            text-align: left;
            transition: all 0.15s ease-in-out;
            outline: none;
          }
          .workspace-tab-btn:hover {
            background: rgba(255, 255, 255, 0.04);
            color: var(--ds-text-primary, #F8FAFC);
          }
          .workspace-tab-btn.is-active {
            background: rgba(16, 185, 129, 0.08);
            border-bottom: 2px solid var(--ds-emerald, #10B981);
            color: var(--ds-text-primary, #F8FAFC);
          }
          .workspace-tab-btn .tab-num {
            font-size: 0.75rem;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.06);
            color: var(--ds-text-muted, #94A3B8);
          }
          .workspace-tab-btn.is-active .tab-num {
            background: rgba(16, 185, 129, 0.2);
            color: var(--ds-emerald-light, #34D399);
          }
          .workspace-tab-btn .tab-title {
            font-size: 0.875rem;
            font-weight: 700;
            line-height: 1.2;
          }
          .workspace-tab-btn .tab-desc {
            font-size: 0.72rem;
            color: var(--ds-text-muted, #94A3B8);
            line-height: 1.2;
          }
          .req-card-wrap {
            overflow-wrap: anywhere;
            word-break: break-word;
            line-height: 1.6;
          }
          @media (max-width: 640px) {
            .workspace-tab-btn {
              padding: 10px 12px;
              gap: 8px;
            }
            .workspace-tab-btn .tab-desc {
              display: none;
            }
            .modal-workspace-footer {
              flex-direction: column-reverse;
              align-items: stretch !important;
              gap: 12px !important;
              padding: 1rem 1.25rem !important;
            }
            .modal-workspace-footer > div {
              width: 100%;
              justify-content: space-between;
            }
            .modal-workspace-footer .ds-btn {
              flex: 1;
              justify-content: center;
            }
          }
        `}</style>

        {/* WORKSPACE MODAL HEADER */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 22px',
            borderBottom: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ds-emerald-light, #34D399)',
              }}
            >
              <Sparkles size={16} />
            </div>
            <div>
              <h2
                id="create-project-request-title"
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 700,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  margin: 0,
                  letterSpacing: '-0.01em',
                }}
              >
                {createdProject ? 'Project Created Successfully' : 'Create Project from Client Request'}
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary, #94A3B8)', margin: '2px 0 0 0' }}>
                {createdProject
                  ? 'Your project has been established with an immutable scope baseline.'
                  : 'Review the client\'s original requirements and organize them into your official project.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Close workspace"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--ds-text-muted, #94A3B8)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '5px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* WORKSPACE NAVIGATION TABS */}
        {!createdProject && (
          <div
            role="tablist"
            aria-label="Project Workspace Steps"
            style={{
              display: 'flex',
              borderBottom: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
              backgroundColor: 'rgba(0, 0, 0, 0.2)',
              flexShrink: 0,
            }}
          >
            <button
              id="tab-requirements"
              type="button"
              role="tab"
              aria-selected={activeTab === 'requirements'}
              aria-controls="panel-requirements"
              className={`workspace-tab-btn ${activeTab === 'requirements' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('requirements')}
            >
              <span className="tab-num">01</span>
              <div>
                <div className="tab-title">Client Requirements</div>
                <div className="tab-desc">Original submission from client</div>
              </div>
            </button>

            <button
              id="tab-build"
              type="button"
              role="tab"
              aria-selected={activeTab === 'build'}
              aria-controls="panel-build"
              className={`workspace-tab-btn ${activeTab === 'build' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('build')}
            >
              <span className="tab-num">02</span>
              <div>
                <div className="tab-title">Build Project</div>
                <div className="tab-desc">Create the official project</div>
              </div>
            </button>
          </div>
        )}

        {/* WORKSPACE BODY CONTENT */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 24px',
            boxSizing: 'border-box',
          }}
        >
          {createdProject ? (
            /* ============================================================ */
            /* SUCCESS CONFIRMATION STATE                                   */
            /* ============================================================ */
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '16px 0 8px' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ds-emerald-light, #34D399)',
                  marginBottom: '16px',
                }}
              >
                <CheckCircle2 size={30} />
              </div>

              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ds-text-primary, #F8FAFC)', margin: '0 0 6px 0', letterSpacing: '-0.02em' }}>
                Project Established &amp; Ready
              </h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary, #94A3B8)', margin: '0 0 24px 0', maxWidth: '480px', lineHeight: 1.5 }}>
                Your project scope has been drafted with clear deliverables, inclusions, and exclusions.
              </p>

              {/* Shareable Token Link Card */}
              <div
                style={{
                  width: '100%',
                  maxWidth: '560px',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.1))',
                  borderRadius: '6px',
                  padding: '16px',
                  boxSizing: 'border-box',
                  marginBottom: '24px',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    Shareable Client Approval Link
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)' }}>
                    Token Protected
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    readOnly
                    value={
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/scope/${createdProject.share_token}`
                        : `https://verqio.com/scope/${createdProject.share_token}`
                    }
                    style={{
                      flex: 1,
                      height: '38px',
                      padding: '0 12px',
                      borderRadius: '5px',
                      backgroundColor: 'rgba(0, 0, 0, 0.3)',
                      border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.1))',
                      color: 'var(--ds-text-primary, #F8FAFC)',
                      fontSize: '0.8125rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyLink(createdProject.share_token)}
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    style={{ height: '38px', padding: '0 14px' }}
                  >
                    {copied ? <Check size={14} style={{ color: 'var(--ds-emerald-light, #34D399)' }} /> : <Copy size={14} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(`/projects/${createdProject.id}`);
                  }}
                  className="ds-btn ds-btn-primary ds-btn-md"
                  style={{ minWidth: '180px' }}
                >
                  <span>Open Project Workspace</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="ds-btn ds-btn-secondary ds-btn-md"
                >
                  <span>Close</span>
                </button>
              </div>
            </div>
          ) : activeTab === 'requirements' ? (
            /* ============================================================ */
            /* TAB 01 — CLIENT REQUIREMENTS (READ-ONLY VIEW)                */
            /* ============================================================ */
            <div
              id="panel-requirements"
              role="tabpanel"
              aria-labelledby="tab-requirements"
              style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
            >
              {/* Header banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.08))',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={16} style={{ color: 'var(--ds-emerald-light, #34D399)' }} />
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                    ORIGINAL CLIENT SUBMISSION
                  </span>
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', backgroundColor: 'rgba(255, 255, 255, 0.04)', padding: '2px 8px', borderRadius: '4px' }}>
                  Read-only
                </span>
              </div>

              {/* 1. Client Contact Card */}
              <div
                style={{
                  padding: '14px 16px',
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                  borderRadius: 'var(--ds-radius-card, 6px)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '14px',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <User size={13} /> Client Name
                  </div>
                  <div className="req-card-wrap" style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>
                    {request.client_name}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Mail size={13} /> Email
                  </div>
                  <div className="req-card-wrap" style={{ fontSize: '0.85rem', color: 'var(--ds-text-primary, #F8FAFC)' }}>
                    {request.client_email}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span>💬</span> WhatsApp
                  </div>
                  <div className="req-card-wrap" style={{ fontSize: '0.85rem', color: (request.client_phone || (request as any).whatsapp_number) ? 'var(--ds-text-primary, #F8FAFC)' : 'var(--ds-text-muted, #64748B)' }}>
                    {request.client_phone || (request as any).whatsapp_number || 'Not provided'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} /> Submitted On
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--ds-text-secondary, #94A3B8)' }}>
                    {new Date(request.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              </div>

              {/* 2. Request Title */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '4px' }}>
                  Project Title
                </div>
                <div className="req-card-wrap" style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                  {request.title}
                </div>
              </div>

              {/* 3. Project Brief Card */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '6px' }}>
                  Project Brief
                </div>
                <div
                  className="req-card-wrap"
                  style={{
                    fontSize: '0.875rem',
                    lineHeight: 1.6,
                    color: 'var(--ds-text-secondary, #94A3B8)',
                    backgroundColor: 'rgba(0, 0, 0, 0.35)',
                    padding: '14px 16px',
                    borderRadius: 'var(--ds-radius-card, 6px)',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                    maxHeight: '260px',
                    overflowY: 'auto',
                  }}
                >
                  {request.description}
                </div>
              </div>

              {/* 4. Requested Deliverables Card */}
              {request.deliverables && (
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '6px' }}>
                    Requested Deliverables
                  </div>
                  <div
                    className="req-card-wrap"
                    style={{
                      fontSize: '0.875rem',
                      lineHeight: 1.6,
                      color: 'var(--ds-text-secondary, #94A3B8)',
                      backgroundColor: 'rgba(0, 0, 0, 0.35)',
                      padding: '14px 16px',
                      borderRadius: 'var(--ds-radius-card, 6px)',
                      whiteSpace: 'pre-wrap',
                      border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                      maxHeight: '200px',
                      overflowY: 'auto',
                    }}
                  >
                    {request.deliverables}
                  </div>
                </div>
              )}

              {/* 5. Budget & Deadline Compact Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    padding: '12px 14px',
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                    borderRadius: 'var(--ds-radius-card, 6px)',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <DollarSign size={13} /> Estimated Budget
                  </div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)' }}>
                    {request.estimated_budget !== null && request.estimated_budget !== undefined
                      ? `${getCurrencySymbol(request.currency)}${Number(request.estimated_budget).toLocaleString()} ${request.currency}`
                      : 'Flexible / Not Specified'}
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                    borderRadius: 'var(--ds-radius-card, 6px)',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} /> Target Deadline
                  </div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                    {request.target_deadline ? request.target_deadline : 'Flexible / Not Specified'}
                  </div>
                </div>
              </div>

              {/* 6. Additional Requirements */}
              {request.additional_requirements && (
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ds-text-muted, #94A3B8)', marginBottom: '6px' }}>
                    Additional Requirements
                  </div>
                  <div
                    className="req-card-wrap"
                    style={{
                      fontSize: '0.85rem',
                      lineHeight: 1.55,
                      color: 'var(--ds-text-secondary, #94A3B8)',
                      backgroundColor: 'rgba(0, 0, 0, 0.35)',
                      padding: '12px 14px',
                      borderRadius: 'var(--ds-radius-card, 6px)',
                      whiteSpace: 'pre-wrap',
                      border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
                      maxHeight: '200px',
                      overflowY: 'auto',
                    }}
                  >
                    {request.additional_requirements}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ============================================================ */
            /* TAB 02 — BUILD PROJECT (FORM)                                */
            /* ============================================================ */
            <form
              id="panel-build"
              role="tabpanel"
              aria-labelledby="tab-build"
              onSubmit={handleSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}
            >
              {/* SECTION 1: PROJECT BASICS */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))', paddingBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    1. PROJECT BASICS
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                        Official Project Title <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                        <span
                          style={{
                            fontSize: '0.6875rem',
                            color: formData.name.length >= 150 ? 'var(--ds-rose-light, #F87171)' : formData.name.length >= 135 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formData.name.length} / 150
                        </span>
                      </div>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={150}
                      placeholder="e.g. Acme Corp Web Platform"
                      value={formData.name}
                      onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                      style={{
                        width: '100%',
                        height: '40px',
                        padding: '0 12px',
                        borderRadius: 'var(--ds-radius-input, 5px)',
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                        color: 'var(--ds-text-primary, #F8FAFC)',
                        fontSize: '0.875rem',
                        boxSizing: 'border-box',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)' }}>
                          Client Name <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              color: formData.client_name.length >= 150 ? 'var(--ds-rose-light, #F87171)' : formData.client_name.length >= 135 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formData.client_name.length} / 150
                          </span>
                        </div>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={150}
                        placeholder="e.g. Jane Doe"
                        value={formData.client_name}
                        onChange={(e) => setFormData((prev) => ({ ...prev, client_name: e.target.value }))}
                        style={{
                          width: '100%',
                          height: '40px',
                          padding: '0 12px',
                          borderRadius: 'var(--ds-radius-input, 5px)',
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                          color: 'var(--ds-text-primary, #F8FAFC)',
                          fontSize: '0.875rem',
                          boxSizing: 'border-box',
                          outline: 'none',
                        }}
                      />
                    </div>

                    <div>
                      <label htmlFor="client_email_input" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-text-primary, #F8FAFC)', marginBottom: '6px' }}>
                        Client Email <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #64748B)', fontWeight: 400 }}>(Optional)</span>
                      </label>
                      <input
                        id="client_email_input"
                        type="email"
                        maxLength={255}
                        placeholder="client@example.com"
                        value={formData.client_email}
                        onChange={(e) => setFormData((prev) => ({ ...prev, client_email: e.target.value }))}
                        style={{
                          width: '100%',
                          height: '40px',
                          padding: '0 12px',
                          borderRadius: 'var(--ds-radius-input, 5px)',
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                          color: 'var(--ds-text-primary, #F8FAFC)',
                          fontSize: '0.875rem',
                          boxSizing: 'border-box',
                          outline: 'none',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))', paddingBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    2. PRICING &amp; TIMELINE
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'start' }}>
                  <div>
                    <label
                      htmlFor="request_price"
                      style={{
                        display: 'block',
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        color: 'var(--ds-text-primary, #F8FAFC)',
                        margin: '0 0 6px 0',
                        padding: 0,
                        lineHeight: 1.25,
                        minHeight: '18px',
                        height: '18px',
                        boxSizing: 'border-box',
                      }}
                    >
                      Contract Value <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
                    </label>
                    <input
                      id="request_price"
                      type="number"
                      min="0"
                      step="any"
                      required
                      placeholder="e.g. 3500"
                      value={formData.price}
                      onChange={(e) => setFormData((prev) => ({ ...prev, price: e.target.value }))}
                      style={{
                        width: '100%',
                        height: '40px',
                        padding: '0 12px',
                        borderRadius: 'var(--ds-radius-input, 5px)',
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                        color: 'var(--ds-text-primary, #F8FAFC)',
                        fontSize: '0.875rem',
                        boxSizing: 'border-box',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div>
                    <CustomSelect<string>
                      id="request_currency"
                      label="Currency *"
                      options={CURRENCIES_LIST.map((c) => ({
                        value: c.code,
                        label: `${c.code} (${c.symbol})`,
                      }))}
                      value={formData.currency}
                      onChange={(val) => setFormData((prev) => ({ ...prev, currency: val }))}
                      preferPlacement="auto"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="request_deadline"
                      style={{
                        display: 'block',
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        color: 'var(--ds-text-primary, #F8FAFC)',
                        margin: '0 0 6px 0',
                        padding: 0,
                        lineHeight: 1.25,
                        minHeight: '18px',
                        height: '18px',
                        boxSizing: 'border-box',
                      }}
                    >
                      Target Deadline
                    </label>
                    <input
                      id="request_deadline"
                      type="date"
                      className="date-picker-input"
                      value={formData.deadline}
                      min={getTodayDateString()}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as any).showPicker?.();
                        } catch {}
                      }}
                      onChange={(e) => setFormData((prev) => ({ ...prev, deadline: e.target.value }))}
                      style={{
                        width: '100%',
                        height: '40px',
                        padding: '0 12px',
                        borderRadius: 'var(--ds-radius-input, 5px)',
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                        color: 'var(--ds-text-primary, #F8FAFC)',
                        fontSize: '0.875rem',
                        boxSizing: 'border-box',
                        outline: 'none',
                        colorScheme: 'dark',
                        cursor: 'pointer',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))', paddingBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    3. PROJECT DELIVERABLES
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {formData.deliverables.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                        <input
                          type="text"
                          maxLength={MAX_ITEM_CHARS}
                          placeholder={`Deliverable #${idx + 1}`}
                          value={item}
                          onChange={(e) => handleArrayChange('deliverables', idx, e.target.value)}
                          style={{
                            width: '100%',
                            height: '36px',
                            padding: '0 68px 0 10px',
                            borderRadius: 'var(--ds-radius-input, 5px)',
                            backgroundColor: 'rgba(255, 255, 255, 0.04)',
                            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                            color: 'var(--ds-text-primary, #F8FAFC)',
                            fontSize: '0.8125rem',
                            outline: 'none',
                            boxSizing: 'border-box',
                          }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            right: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          <span
                            style={{
                              width: '1px',
                              height: '14px',
                              backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))',
                            }}
                            aria-hidden="true"
                          />
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              color: item.length >= MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {item.length} / {MAX_ITEM_CHARS}
                          </span>
                        </div>
                      </div>
                      {formData.deliverables.length > 1 && (
                        <button type="button" onClick={() => handleRemoveItem('deliverables', idx)} style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer' }}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={() => handleAddItem('deliverables')} style={{ background: 'none', border: '1px dashed rgba(255,255,255,0.1)', color: 'var(--ds-text-muted)', padding: '6px', borderRadius: '5px', cursor: 'pointer', fontSize: '0.75rem' }}>
                    + Add Deliverable
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))', paddingBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    4. SCOPE BOUNDARIES
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)', marginBottom: '8px', display: 'block' }}>✓ What&apos;s Included</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {formData.included.map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                            <input
                              type="text"
                              maxLength={MAX_ITEM_CHARS}
                              placeholder="e.g. Standard QA testing"
                              value={item}
                              onChange={(e) => handleArrayChange('included', idx, e.target.value)}
                              style={{
                                width: '100%',
                                height: '34px',
                                padding: '0 68px 0 8px',
                                borderRadius: 'var(--ds-radius-input, 5px)',
                                backgroundColor: 'rgba(16, 185, 129, 0.04)',
                                border: '1px solid rgba(16, 185, 129, 0.2)',
                                color: 'var(--ds-text-primary, #F8FAFC)',
                                fontSize: '0.8125rem',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
                            <div
                              style={{
                                position: 'absolute',
                                right: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                pointerEvents: 'none',
                                userSelect: 'none',
                              }}
                            >
                              <span
                                style={{
                                  width: '1px',
                                  height: '14px',
                                  backgroundColor: 'rgba(16, 185, 129, 0.25)',
                                }}
                                aria-hidden="true"
                              />
                              <span
                                style={{
                                  fontSize: '0.6875rem',
                                  color: item.length >= MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {item.length} / {MAX_ITEM_CHARS}
                              </span>
                            </div>
                          </div>
                          {formData.included.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem('included', idx)}
                              aria-label={`Remove included item ${idx + 1}`}
                              style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '4px' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                      {formData.included.length < MAX_ITEMS_LIMIT && (
                        <button
                          type="button"
                          onClick={() => handleAddItem('included')}
                          style={{ background: 'none', border: '1px dashed rgba(16, 185, 129, 0.2)', color: 'var(--ds-emerald-light, #34D399)', padding: '5px', borderRadius: '5px', cursor: 'pointer', fontSize: '0.75rem', marginTop: '2px' }}
                        >
                          + Add Included Item
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--ds-rose-light, #F87171)', marginBottom: '8px', display: 'block' }}>✕ What&apos;s Excluded</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {formData.excluded.map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                            <input
                              type="text"
                              maxLength={MAX_ITEM_CHARS}
                              placeholder="e.g. Hosting costs"
                              value={item}
                              onChange={(e) => handleArrayChange('excluded', idx, e.target.value)}
                              style={{
                                width: '100%',
                                height: '34px',
                                padding: '0 68px 0 8px',
                                borderRadius: 'var(--ds-radius-input, 5px)',
                                backgroundColor: 'rgba(244, 63, 94, 0.04)',
                                border: '1px solid rgba(244, 63, 94, 0.2)',
                                color: 'var(--ds-text-primary, #F8FAFC)',
                                fontSize: '0.8125rem',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
                            <div
                              style={{
                                position: 'absolute',
                                right: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                pointerEvents: 'none',
                                userSelect: 'none',
                              }}
                            >
                              <span
                                style={{
                                  width: '1px',
                                  height: '14px',
                                  backgroundColor: 'rgba(244, 63, 94, 0.25)',
                                }}
                                aria-hidden="true"
                              />
                              <span
                                style={{
                                  fontSize: '0.6875rem',
                                  color: item.length >= MAX_ITEM_CHARS ? 'var(--ds-rose-light, #F87171)' : item.length >= 180 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {item.length} / {MAX_ITEM_CHARS}
                              </span>
                            </div>
                          </div>
                          {formData.excluded.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem('excluded', idx)}
                              aria-label={`Remove excluded item ${idx + 1}`}
                              style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '4px' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                      {formData.excluded.length < MAX_ITEMS_LIMIT && (
                        <button
                          type="button"
                          onClick={() => handleAddItem('excluded')}
                          style={{ background: 'none', border: '1px dashed rgba(244, 63, 94, 0.2)', color: 'var(--ds-rose-light, #F87171)', padding: '5px', borderRadius: '5px', cursor: 'pointer', fontSize: '0.75rem', marginTop: '2px' }}
                        >
                          + Add Excluded Item
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))', paddingBottom: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ds-emerald-light, #34D399)' }}>
                    TERMS &amp; PROJECT PRIORITY
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                  <div>
                    <CustomSelect<number>
                      id="revision_rounds"
                      label="Included Revision Rounds"
                      options={REVISION_OPTIONS}
                      value={formData.revision_rounds}
                      onChange={(val) => setFormData((prev) => ({ ...prev, revision_rounds: Number(val) }))}
                      preferPlacement="top"
                    />
                  </div>

                  <div>
                    <CustomSelect<'standard' | 'high' | 'urgent'>
                      id="project_priority"
                      label="Project Priority"
                      options={PRIORITY_OPTIONS}
                      value={formData.priority}
                      onChange={(val) => setFormData((prev) => ({ ...prev, priority: val }))}
                      preferPlacement="top"
                    />
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* WORKSPACE FOOTER (FIXED) */}
        {!createdProject && (
          <footer
            className="modal-workspace-footer"
            style={{
              padding: '1rem 24px',
              borderTop: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.015)',
              flexShrink: 0,
            }}
          >
            {/* LEFT: [ Cancel ] [ ← Client Requirements ] */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <button
                type="button"
                onClick={handleRequestClose}
                disabled={loading}
                className="ds-btn ds-btn-secondary ds-btn-md"
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                Cancel
              </button>

              {activeTab === 'build' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('requirements')}
                  disabled={loading}
                  className="ds-btn ds-btn-secondary ds-btn-md"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    fontSize: '0.85rem',
                  }}
                >
                  <ArrowLeft size={14} />
                  <span>Client Requirements</span>
                </button>
              )}
            </div>

            {/* RIGHT: [ Create Project → ] (or [ Next: Build Project → ] on tab 1) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {activeTab === 'requirements' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('build')}
                  className="ds-btn ds-btn-primary ds-btn-md"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 18px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                  }}
                >
                  <span>Next: Build Project</span>
                  <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmit()}
                  disabled={loading}
                  className="ds-btn ds-btn-primary ds-btn-md"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 20px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: '#080B12',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.75 : 1,
                  }}
                >
                  {loading ? (
                    <>Creating Official Project...</>
                  ) : (
                    <>
                      <span>Create Project</span>
                      <ArrowRight size={15} color="#080B12" />
                    </>
                  )}
                </button>
              )}
            </div>
          </footer>
        )}
      </div>

      {/* DISCARD CHANGES CONFIRMATION DIALOG */}
      {showDiscardConfirm && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 'var(--ds-z-nested-backdrop, 1100)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(4px)',
            padding: '16px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              width: '100%',
              backgroundColor: 'var(--ds-bg-surface, #0F1726)',
              border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.15))',
              borderRadius: 'var(--ds-radius-modal, 8px)',
              padding: '1.5rem',
              boxShadow: '0 20px 48px rgba(0, 0, 0, 0.9)',
              textAlign: 'center',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1rem',
                color: 'var(--ds-rose-light, #F87171)',
              }}
            >
              <AlertTriangle size={24} />
            </div>

            <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--ds-text-primary, #F8FAFC)', margin: '0 0 0.5rem' }}>
              Discard project changes?
            </h3>

            <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary, #94A3B8)', lineHeight: 1.5, margin: '0 0 1.5rem' }}>
              Your changes to this project have not been saved yet.
            </p>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="ds-btn ds-btn-secondary ds-btn-md"
                style={{ flex: 1, padding: '8px 14px' }}
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  onClose();
                }}
                className="ds-btn ds-btn-md"
                style={{
                  flex: 1,
                  padding: '8px 14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#FCA5A5',
                  fontWeight: 600,
                  borderRadius: 'var(--ds-radius-btn, 5px)',
                  cursor: 'pointer',
                }}
              >
                Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (mounted && typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}
