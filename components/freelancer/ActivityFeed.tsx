'use client';

import React from 'react';
import { Card } from '@/components/ui';

export interface ActivityItem {
  id: string;
  event_type: string;
  actor_type: string;
  actor_id?: string;
  metadata: any;
  created_at: string;
}

interface ActivityFeedProps {
  activities: ActivityItem[];
  clientName: string;
  sym: string;
  price: number;
}

export function ActivityFeed({
  activities,
  clientName,
  sym,
  price,
}: ActivityFeedProps) {
  const filteredActivities = (activities || []).filter(
    (act) => act.event_type !== 'scope_viewed'
  );

  return (
    <div className="fl-activity-section">
      <h3 className="fl-activity-heading">Activity Timeline</h3>

      {filteredActivities.length === 0 ? (
        <Card surface="elevated" padding="lg" className="fl-activity-empty">
          <p className="fl-empty-text">No activity recorded for this project yet.</p>
        </Card>
      ) : (
        <div className="fl-activity-timeline-list">
          {filteredActivities.map((act) => {
            const dateFormatted = new Date(act.created_at).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            });

            return (
              <div key={act.id} className="fl-activity-item-box">
                <span className="fl-activity-time">{dateFormatted}</span>
                <p className="fl-activity-text">
                  {act.event_type === 'project_created' && `Project created for ${clientName}`}
                  {act.event_type === 'scope_sent' &&
                    (act.metadata?.action === 'scope_revised_and_resent'
                      ? `Project plan revised and resent to ${clientName} (${sym}${act.metadata?.price || price})`
                      : `Project plan sent to ${clientName}`)}
                  {act.event_type === 'scope_updated' && 'Project plan updated'}
                  {act.event_type === 'scope_approved' &&
                    `${clientName} approved the project plan (${sym}${price} baseline established)`}
                  {act.event_type === 'scope_declined' && (
                    <span className="text-danger">
                      {clientName} requested revisions &bull; "{act.metadata?.decline_reason || 'Changes requested'}"
                    </span>
                  )}
                  {act.event_type === 'project_completed' && (
                    <span className="text-success font-bold">
                      ✓ Project marked as completed
                    </span>
                  )}
                  {act.event_type === 'change_request_created' &&
                    `Change Request #${act.metadata?.request_number || ''} submitted ${
                      act.metadata?.additional_price
                        ? `(+${sym}${act.metadata?.additional_price})`
                        : ''
                    }`}
                  {act.event_type === 'change_request_quoted' &&
                    `Quote sent for Change Request #${act.metadata?.request_number || ''} (+${sym}${
                      act.metadata?.additional_price || ''
                    })`}
                  {act.event_type === 'change_request_revised' &&
                    `Revised quote sent for Change Request #${act.metadata?.request_number || ''} (+${sym}${
                      act.metadata?.additional_price || ''
                    })`}
                  {act.event_type === 'change_request_revision_requested' &&
                    `Revision requested for Change Request #${act.metadata?.request_number || ''}`}
                  {act.event_type === 'change_request_approved' &&
                    `${clientName} approved Change Request #${act.metadata?.request_number || ''}`}
                  {act.event_type === 'change_request_declined' &&
                    `Change Request #${act.metadata?.request_number || ''} declined`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
