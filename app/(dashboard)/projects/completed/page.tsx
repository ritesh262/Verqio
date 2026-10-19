'use client';

import React, { useEffect, useState, Suspense, useCallback } from 'react';
import Link from 'next/link';
import { ProjectCard } from '@/components/ProjectCard';
import { RefreshButton } from '@/components/RefreshButton';
import { useToast } from '@/components/ToastContext';
import { createClient } from '@/lib/supabase/client';
import { PageTitle } from '@/components/PageTitle';
import { ProjectsSkeleton } from '@/components/skeletons/ProjectsSkeleton';

interface CompletedProjectItem {
  id: string;
  project_name: string;
  client_name: string;
  price: number;
  currency: string;
  status: string;
  scope_status: string;
  total_value: number;
  change_count: number;
  deadline?: string;
  completed_at?: string;
}

function CompletedProjectsContent() {
  const { showToast } = useToast();
  const [projects, setProjects] = useState<CompletedProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLive, setIsLive] = useState(false);

  const fetchCompletedProjects = useCallback(
    async (showLoadingSpinner = true) => {
      try {
        if (showLoadingSpinner) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const res = await fetch('/api/projects?status=completed');
        if (!res.ok) throw new Error('Failed to fetch completed projects');
        const data = await res.json();
        setProjects(data.projects || []);
      } catch (err: any) {
        if (showLoadingSpinner) {
          showToast(err.message, 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchCompletedProjects(true);

    const supabase = createClient();
    const channelName = 'freelancer:completed:projects';

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects',
        },
        () => {
          fetchCompletedProjects(false);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsLive(true);
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsLive(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchCompletedProjects]);

  if (loading) {
    return <ProjectsSkeleton />;
  }

  return (
    <div className="container dashboard-container">
      <PageTitle title="Completed Projects" />
      {/* HEADER */}
      <div className="dashboard-top">
        <div>
          <Link href="/projects" className="back-link" style={{ marginBottom: '0.5rem', display: 'inline-block' }}>
            ← Back to Projects
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <h1 className="dash-title">Completed Projects</h1>
            {isLive && (
              <span className="live-indicator-pill" title="Live updates active">
                <span className="live-indicator-dot"></span> Live
              </span>
            )}
          </div>
          <p className="dash-sub">Projects you've finished.</p>
        </div>
        <div className="dash-header-actions">
          <div className="dash-util-row">
            <RefreshButton
              onRefresh={() => fetchCompletedProjects(false)}
              refreshing={refreshing}
              label="Refresh"
            />
          </div>
          <Link href="/projects" className="btn btn-outline">
            Active Projects →
          </Link>
        </div>
      </div>

      {/* COMPLETED PROJECTS LIST */}
      <div className="dash-section">
        <div className="dash-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <h3>COMPLETED ARCHIVE</h3>
            <span className="projects-count-pill">
              {projects.length} {projects.length === 1 ? 'completed project' : 'completed projects'}
            </span>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            Loading completed projects...
          </div>
        ) : projects.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-icon">✓</div>
            <h3>No completed projects yet</h3>
            <p>Projects you finish will appear here once you mark them complete.</p>
            <div className="empty-actions">
              <Link href="/projects" className="btn btn-primary">
                View Active Projects
              </Link>
            </div>
          </div>
        ) : (
          <div className="projects-grid">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CompletedProjectsPage() {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <CompletedProjectsContent />
    </Suspense>
  );
}
