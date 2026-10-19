'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Inbox,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  ArrowRight,
  Filter,
  Calendar,
  DollarSign,
  User,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { StoredProjectRequest } from '@/lib/project-requests/store';
import { ProjectRequestDetailModal } from '@/components/freelancer/ProjectRequestDetailModal';
import { CreateProjectFromRequestModal } from '@/components/freelancer/CreateProjectFromRequestModal';
import { RefreshButton } from '@/components/RefreshButton';
import { getCurrencySymbol } from '@/lib/currency';
import { PageTitle } from '@/components/PageTitle';
import { DataPagination, EmptyState, ListSkeleton, SearchInput } from '@/components/ui';
import { ProjectRequestsSkeleton } from '@/components/skeletons/ProjectRequestsSkeleton';

export default function ProjectRequestsPage() {
  const [requests, setRequests] = useState<StoredProjectRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending_review' | 'clarification_requested' | 'accepted' | 'declined'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  // Reset pagination on filter or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilter, searchQuery]);
  const [selectedRequest, setSelectedRequest] = useState<StoredProjectRequest | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [requestForCreation, setRequestForCreation] = useState<StoredProjectRequest | null>(null);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

  const [counts, setCounts] = useState({
    total: 0,
    pending: 0,
    clarification: 0,
    accepted: 0,
    declined: 0,
  });

  const fetchRequests = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      const res = await fetch(`/api/project-requests?status=${activeFilter}`);
      if (!res.ok) throw new Error('Failed to load project requests');
      const data = await res.json();
      setRequests(data.requests || []);
      if (data.counts) {
        setCounts(data.counts);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project_requests_updated'));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeFilter]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleOpenDetail = (req: StoredProjectRequest) => {
    setSelectedRequest(req);
    setIsModalOpen(true);
  };

  const handleOpenCreateProject = (req: StoredProjectRequest) => {
    setRequestForCreation(req);
    setIsCreateProjectOpen(true);
  };

  const filteredRequests = requests.filter((req) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      req.title.toLowerCase().includes(q) ||
      req.client_name.toLowerCase().includes(q) ||
      req.client_email.toLowerCase().includes(q) ||
      req.description.toLowerCase().includes(q)
    );
  });

  // Paginated Requests (20 per page)
  const paginatedRequests = filteredRequests.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  if (loading) {
    return <ProjectRequestsSkeleton />;
  }

  return (
    <div className="app-main-container">
      <PageTitle title="Project Requests" />
      {/* HEADER */}
      <header className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="ds-status-pill is-primary" style={{ fontSize: '0.75rem' }}>
              Client Inquiries
            </span>
          </div>
          <h1 className="page-title" style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0 }}>
            Project Requests
          </h1>
          <p style={{ color: 'var(--ds-text-secondary)', fontSize: '0.875rem', margin: '4px 0 0' }}>
            Manage client requests, convert client briefs into structured scopes, and keep requirements organized.
          </p>
        </div>
      </header>

      {/* FILTER CONTROLS & SEARCH & REFRESH */}
      <div className="projects-filter-bar" style={{ marginBottom: '20px' }}>
        {/* STATUS TABS */}
        <div className="projects-tabs-group" role="tablist" aria-label="Filter requests by status">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`projects-tab-btn ${activeFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            <span>All</span>
            <span className="projects-tab-count">{counts.total}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'pending_review'}
            className={`projects-tab-btn ${activeFilter === 'pending_review' ? 'is-active' : ''}`}
            onClick={() => setActiveFilter('pending_review')}
          >
            <span>Pending</span>
            <span className="projects-tab-count">{counts.pending}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'clarification_requested'}
            className={`projects-tab-btn ${activeFilter === 'clarification_requested' ? 'is-active' : ''}`}
            onClick={() => setActiveFilter('clarification_requested')}
          >
            <span>Clarification</span>
            <span className="projects-tab-count">{counts.clarification}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'accepted'}
            className={`projects-tab-btn ${activeFilter === 'accepted' ? 'is-active' : ''}`}
            onClick={() => setActiveFilter('accepted')}
          >
            <span>Accepted</span>
            <span className="projects-tab-count">{counts.accepted}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'declined'}
            className={`projects-tab-btn ${activeFilter === 'declined' ? 'is-active' : ''}`}
            onClick={() => setActiveFilter('declined')}
          >
            <span>Declined</span>
            <span className="projects-tab-count">{counts.declined}</span>
          </button>
        </div>

        {/* SEARCH INPUT & REFRESH ACTION */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', justifyContent: 'flex-end', minWidth: '240px' }}>
          <div style={{ flex: '1 1 auto', maxWidth: '320px' }}>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search project requests..."
              size="sm"
              ariaLabel="Search project requests"
            />
          </div>

          <RefreshButton
            onRefresh={() => fetchRequests(true)}
            refreshing={refreshing}
            label="Refresh"
          />
        </div>
      </div>

      {/* REQUESTS LIST GRID */}
      {filteredRequests.length === 0 ? (
        <EmptyState
          icon={searchQuery ? <Search size={36} className="ds-empty-icon" /> : <Inbox size={36} className="ds-empty-icon" />}
          title={searchQuery ? 'No matching project requests' : 'No Project Requests Found'}
          description={
            searchQuery
              ? 'No project requests match your search criteria. Try a different search term.'
              : activeFilter !== 'all'
              ? `No requests match the "${activeFilter.replace('_', ' ')}" filter.`
              : 'When clients submit project proposals or briefs, they will appear here for your review and scope creation.'
          }
          onClearFilters={
            searchQuery || activeFilter !== 'all'
              ? () => {
                  setSearchQuery('');
                  setActiveFilter('all');
                }
              : undefined
          }
        />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
            {paginatedRequests.map((req) => {
              const sym = getCurrencySymbol(req.currency || 'USD');
              const isAccepted = req.status === 'accepted' || req.status === 'converted' || !!req.project_id;
              const isDeclined = req.status === 'declined';
              const isClarification = req.status === 'clarification_requested';

              return (
                <div
                  key={req.id}
                  style={{
                    backgroundColor: 'var(--ds-surface-card)',
                    borderRadius: 'var(--ds-radius-lg)',
                    border: '1px solid var(--ds-border-subtle)',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px',
                    transition: 'border-color 0.15s ease, transform 0.15s ease',
                    cursor: 'pointer',
                  }}
                  onClick={() => handleOpenDetail(req)}
                  className="hover-card"
                >
                  <div>
                    {/* Top Status & Date */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      {isAccepted ? (
                        <span className="ds-status-pill is-emerald" style={{ fontSize: '0.7rem' }}>
                          ✓ Accepted / Project Created
                        </span>
                      ) : isDeclined ? (
                        <span className="ds-status-pill is-rose" style={{ fontSize: '0.7rem' }}>
                          Declined
                        </span>
                      ) : isClarification ? (
                        <span className="ds-status-pill is-sky" style={{ fontSize: '0.7rem' }}>
                          Needs Clarification
                        </span>
                      ) : (
                        <span className="ds-status-pill is-amber" style={{ fontSize: '0.7rem' }}>
                          Pending Review
                        </span>
                      )}

                      <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} />
                        {new Date(req.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    {/* Title */}
                    <h3
                      style={{
                        fontSize: '1.05rem',
                        fontWeight: 600,
                        color: 'var(--ds-text-primary)',
                        marginBottom: '6px',
                        lineHeight: 1.3,
                      }}
                    >
                      {req.title}
                    </h3>

                    {/* Client Info */}
                    <div style={{ fontSize: '0.825rem', color: 'var(--ds-text-secondary)', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <div>
                        From: <strong style={{ color: 'var(--ds-text-primary)' }}>{req.client_name}</strong> ({req.client_email})
                      </div>
                      {(req.client_phone || (req as any).whatsapp_number) ? (
                        <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: 'var(--ds-emerald-light, #34D399)', backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                          WhatsApp available
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.6875rem', color: 'var(--ds-text-muted, #94A3B8)', backgroundColor: 'rgba(255, 255, 255, 0.04)', padding: '2px 6px', borderRadius: '4px' }}>
                          WhatsApp unavailable
                        </span>
                      )}
                    </div>

                    {/* Brief snippet */}
                    <p
                      style={{
                        fontSize: '0.85rem',
                        lineHeight: 1.5,
                        color: 'var(--ds-text-muted)',
                        margin: 0,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      &ldquo;{req.description}&rdquo;
                    </p>
                  </div>

                  {/* Bottom Meta & Action */}
                  <div style={{ paddingTop: '12px', borderTop: '1px solid var(--ds-border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      {req.estimated_budget !== null && req.estimated_budget !== undefined && (
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ds-emerald-light)' }}>
                          {sym}{Number(req.estimated_budget).toLocaleString()}
                        </span>
                      )}
                      {req.target_deadline && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Calendar size={12} /> {req.target_deadline}
                        </span>
                      )}
                    </div>

                    {isAccepted ? (
                      <a
                        href={`/projects/${req.project_id}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: 'var(--ds-emerald-light)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        View Project <ArrowRight size={14} />
                      </a>
                    ) : !isDeclined ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCreateProject(req);
                        }}
                        className="btn btn-primary"
                        style={{
                          padding: '5px 12px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          color: '#080B12',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        Create Project <ArrowRight size={12} color="#080B12" />
                      </button>
                    ) : (
                      <span
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: 'var(--ds-primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        View Request <ArrowRight size={14} />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <DataPagination
            currentPage={currentPage}
            totalItems={filteredRequests.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemName="project requests"
          />
        </>
      )}

      {/* REQUEST DETAIL MODAL */}
      <ProjectRequestDetailModal
        request={selectedRequest}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedRequest(null);
        }}
        onOpenCreateProject={(req) => {
          setIsModalOpen(false);
          handleOpenCreateProject(req);
        }}
        onRefresh={fetchRequests}
      />

      {/* CREATE PROJECT FROM REQUEST WORKSPACE MODAL */}
      <CreateProjectFromRequestModal
        request={requestForCreation}
        isOpen={isCreateProjectOpen}
        onClose={() => {
          setIsCreateProjectOpen(false);
          setRequestForCreation(null);
        }}
        onRefresh={fetchRequests}
      />
    </div>
  );
}
