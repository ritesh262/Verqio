'use client';

import React from 'react';
import { Card } from '@/components/ui';

export interface WorkspaceActivity {
  id: string;
  event_type: string;
  actor_type: string;
  actor_id?: string;
  metadata?: any;
  created_at: string;
}

interface ActivityTabContentProps {
  activities: WorkspaceActivity[];
  sym: string;
}

export function ActivityTabContent({ activities, sym }: ActivityTabContentProps) {
  const formatEvent = (act: WorkspaceActivity) => {
    const meta = act.metadata || {};

    switch (act.event_type) {
      case 'scope_created':
      case 'scope_sent':
        return {
          icon: '→',
          title: 'Scope agreement sent',
          desc: 'The freelancer prepared and sent the baseline scope agreement for your review.',
        };
      case 'scope_approved':
        return {
          icon: '✓',
          title: 'Baseline scope formally approved & locked',
          desc: `Approved by ${meta.approved_by_name || 'Client'}. Deliverables and terms are locked.`,
        };
      case 'scope_declined':
        return {
          icon: '✕',
          title: 'Scope declined with requested changes',
          desc: meta.decline_reason
            ? `Feedback provided: "${meta.decline_reason}"`
            : 'Requested revisions sent to freelancer.',
        };
      case 'scope_revised':
      case 'scope_resent':
        return {
          icon: '↻',
          title: 'Revised scope sent by freelancer',
          desc: 'The freelancer updated the deliverables and sent a revised scope agreement for review.',
        };
      case 'change_request_created':
      case 'change_request_sent':
        return {
          icon: '+',
          title: `Change Request #${meta.request_number || ''} submitted`,
          desc: meta.additional_price
            ? `Proposed addition: +${sym}${Number(meta.additional_price).toLocaleString()}`
            : 'Formal variation created for client review.',
        };
      case 'change_request_approved':
        return {
          icon: '✓',
          title: `Change Request #${meta.request_number || ''} approved`,
          desc: meta.additional_price
            ? `Project value updated by +${sym}${Number(meta.additional_price).toLocaleString()}. Baseline scope remains locked.`
            : 'Change request formally signed and approved.',
        };
      case 'change_request_declined':
        return {
          icon: '✕',
          title: `Change Request #${meta.request_number || ''} declined`,
          desc: 'The change was declined. Baseline project scope and pricing remain unchanged.',
        };
      case 'project_completed':
        return {
          icon: '✓',
          title: 'Project marked as completed',
          desc: 'The freelancer finalized and completed all agreed scope deliverables.',
        };
      default:
        return {
          icon: '•',
          title: act.event_type.replace(/_/g, ' '),
          desc: 'Project update recorded.',
        };
    }
  };

  const visibleActivities = (activities || []).filter((act) => act.event_type !== 'scope_viewed');

  return (
    <div className="cl-workspace-tab-panel">
      <div style={{ marginBottom: '1.25rem' }}>
        <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
          Project Activity
        </h3>
        <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
          Chronological audit log of all project scope milestones, decisions, and updates.
        </p>
      </div>

      {visibleActivities.length === 0 ? (
        <Card surface="elevated" padding="lg" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🕒</div>
          <h4 style={{ color: 'var(--ds-text-primary)', margin: '0 0 0.5rem' }}>No activity recorded yet</h4>
          <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0 }}>
            Timeline history will populate automatically as project milestones and approvals occur.
          </p>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {visibleActivities.map((act) => {
            const ev = formatEvent(act);
            const dateStr = new Date(act.created_at).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div key={act.id} className="cl-activity-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.375rem', marginBottom: '0.375rem' }}>
                  <span className="cl-activity-title">
                    {ev.icon} {ev.title}
                  </span>
                  <span className="cl-activity-time" style={{ flexShrink: 0 }}>{dateStr}</span>
                </div>
                <p className="cl-activity-text">{ev.desc}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
