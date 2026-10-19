import { getResendClient, getFromEmail, FROM_EMAIL } from '@/lib/resend/client';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  shouldSendEmailNotification,
  normalizeNotificationPreferences,
} from '@/lib/notifications/preferences';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import {
  renderClientCreatedCREmail,
  renderClientApprovedCREmail,
  renderClientDeclinedCREmail,
  renderClientRevisionRequestedCREmail,
  renderChangeRequestQuotedEmail,
  renderScopeApprovedEmail,
  renderScopeDeclinedEmail,
  renderScopeViewedEmail,
  renderScopeSentEmail,
} from '@/lib/resend/templates';
import { getBaseUrlFromRequest } from '@/lib/url';

export type ActivityNotificationEventType =
  | 'change_request_created'
  | 'change_request_approved'
  | 'change_request_declined'
  | 'change_request_revision_requested'
  | 'change_request_quoted'
  | 'scope_approved'
  | 'scope_declined'
  | 'scope_viewed'
  | 'scope_sent'
  | 'project_ready_for_review'
  | 'project_created'
  | 'project_completed'
  | 'payment_received'
  | 'payment_scheduled'
  | 'expense_added'
  | 'project_request_submitted'
  | 'project_request_accepted'
  | 'project_request_declined'
  | 'project_request_clarification_requested'
  | 'project_request_clarification_received';

export interface SendActivityEmailParams {
  eventId?: string; // activity_events.id as idempotency key
  projectId: string;
  eventType: ActivityNotificationEventType;
  metadata?: {
    request_number?: number;
    title?: string;
    description?: string;
    message?: string;
    feedback?: string;
    decline_reason?: string;
    additional_price?: number;
    additional_days?: number;
    client_name?: string;
    client_email?: string;
    freelancer_name?: string;
    freelancer_email?: string;
    approved_at?: string;
    declined_at?: string;
    viewed_at?: string;
    amount?: number;
    received_amount?: number;
    [key: string]: any;
  };
}

export interface SendNotificationResult {
  success: boolean;
  skipped?: boolean;
  simulated?: boolean;
  reason?: string;
  resendId?: string;
  error?: string;
}

function getCurrencySymbol(curr?: string): string {
  if (!curr) return '$';
  const c = SUPPORTED_CURRENCIES[curr as SupportedCurrency];
  return c ? c.symbol : '$';
}

/**
 * Server-side transactional email dispatcher for meaningful client/project activity events.
 * Features:
 * - Strict server-side execution only
 * - Dynamic recipient determination (Client vs Freelancer)
 * - Automatic idempotency key verification via event_id
 * - Freelancer notification preference checks for owner-bound events
 * - Verqio branded HTML & Plain-text formatting
 * - Safe fallback if Resend credentials are not configured
 */
export async function sendActivityEmailNotification(
  params: SendActivityEmailParams
): Promise<SendNotificationResult> {
  const { eventId, projectId, eventType, metadata = {} } = params;

  const supabase = createAdminSupabaseClient();

  // 1. Idempotency Check: Prevent duplicate email deliveries for the same activity event
  if (eventId && supabase) {
    try {
      const { data: existingLog } = await supabase
        .from('email_notifications')
        .select('id, status, resend_id')
        .eq('event_id', eventId)
        .maybeSingle();

      if (existingLog) {
        if (existingLog.status === 'sent') {
          console.log(`[NotificationEngine] Email already sent for event ${eventId} (Resend ID: ${existingLog.resend_id}). Skipping.`);
          return { success: true, skipped: true, reason: 'Duplicate event (idempotent)', resendId: existingLog.resend_id };
        }
        if (existingLog.status === 'skipped') {
          return { success: true, skipped: true, reason: 'Previously skipped' };
        }
      }
    } catch (idempErr) {
      console.warn('[NotificationEngine] Idempotency table check failed, proceeding safely:', idempErr);
    }
  }

  // 2. Fetch Project & Owner Profile (if database client is available)
  let project: any = null;
  let profile: any = null;

  if (supabase) {
    try {
      const pQuery = supabase
        .from('projects')
        .select('id, project_name, client_name, client_email, owner_id, currency, price, share_token')
        .eq('id', projectId);
      const { data: pData } = typeof (pQuery as any).single === 'function' ? await (pQuery as any).single() : await pQuery;
      project = pData;

      if (project?.owner_id) {
        const profQuery = supabase
          .from('profiles')
          .select('id, email, full_name, notification_preferences')
          .eq('id', project.owner_id);
        const { data: profData } = typeof (profQuery as any).single === 'function' ? await (profQuery as any).single() : await profQuery;
        profile = profData;
      }
    } catch (dbErr) {
      console.warn(`[NotificationEngine] Database lookup error for project ${projectId}:`, dbErr);
    }
  }

  // 3. Determine Recipient Logic (Client-facing vs Freelancer-facing)
  const isClientFacingEvent =
    eventType === 'scope_sent' ||
    eventType === 'project_ready_for_review' ||
    eventType === 'change_request_quoted' ||
    eventType === 'project_request_accepted' ||
    eventType === 'project_request_declined' ||
    eventType === 'project_request_clarification_requested';

  let targetRecipientEmail = '';
  const clientName = metadata.client_name || metadata.clientName || project?.client_name || 'Client';
  const freelancerName = metadata.freelancer_name || metadata.freelancerName || profile?.full_name || 'Freelancer';

  if (isClientFacingEvent) {
    const rawEmail = metadata.client_email !== undefined
      ? metadata.client_email
      : (metadata.clientEmail !== undefined ? metadata.clientEmail : project?.client_email);
    targetRecipientEmail = (rawEmail || '').trim().toLowerCase();
    if (!targetRecipientEmail) {
      console.log(`[NotificationEngine] Client email not found for event '${eventType}' on project ${projectId}. Skipping.`);
      return { success: false, error: 'Recipient email not found' };
    }
  } else {
    const rawEmail = profile?.email || metadata.freelancer_email || metadata.freelancerEmail;
    targetRecipientEmail = (rawEmail || '').trim().toLowerCase();
    if (!targetRecipientEmail) {
      console.warn(`[NotificationEngine] Owner email not found for project ${projectId}.`);
      return { success: false, error: 'Recipient email not found' };
    }

    // Evaluate User Notification Preferences for freelancer notifications
    if (profile?.notification_preferences) {
      const preferences = normalizeNotificationPreferences(profile.notification_preferences);
      const isEnabled = shouldSendEmailNotification(preferences, eventType);

      if (!isEnabled) {
        console.log(`[NotificationEngine] Email for event '${eventType}' disabled by user preferences for ${profile.email}.`);
        if (eventId && supabase) {
          await supabase
            .from('email_notifications')
            .upsert(
              {
                event_id: eventId,
                project_id: project?.id || projectId,
                recipient_email: targetRecipientEmail,
                event_type: eventType,
                subject: `[Skipped] ${eventType}`,
                status: 'skipped',
                error_message: 'Disabled by user notification preferences',
              },
              { onConflict: 'event_id' }
            )
            .then(undefined, () => {});
        }
        return { success: true, skipped: true, reason: 'preference_disabled' };
      }
    }
  }

  // 4. Render Branded Email Template
  let derivedAppUrl = (metadata as any)?.appUrl || (metadata as any)?.baseUrl;
  if (!derivedAppUrl && (metadata.projectUrl || metadata.scopeUrl)) {
    try {
      const u = new URL(metadata.projectUrl || metadata.scopeUrl);
      if (u.origin && u.origin !== 'null' && (!u.origin.includes('localhost') || process.env.NODE_ENV !== 'production')) {
        derivedAppUrl = u.origin;
      }
    } catch {
      // Fall through
    }
  }
  const appUrl = (derivedAppUrl || getBaseUrlFromRequest()).replace(/\/+$/, '');
  const projectUrl = `${appUrl}/projects/${project?.id || projectId}`;
  const rawShareToken = project?.share_token || metadata.share_token || metadata.shareToken;
  const publicScopeUrl = rawShareToken ? `${appUrl}/scope/${rawShareToken}` : (metadata.projectUrl || metadata.scopeUrl || `${appUrl}/scope/${projectId}`);
  const sym = getCurrencySymbol(project?.currency || metadata.currency);

  let rendered: { subject: string; html: string; text: string };

  switch (eventType) {
    case 'scope_sent':
    case 'project_ready_for_review':
      rendered = renderScopeSentEmail({
        clientName,
        freelancerName,
        projectName: project?.project_name || metadata.projectName || metadata.project_name || 'Project Plan',
        price: project?.price ? `${sym}${Number(project.price).toLocaleString()}` : (metadata.price ? String(metadata.price) : ''),
        scopeUrl: publicScopeUrl,
      });
      break;

    case 'change_request_quoted':
      rendered = renderChangeRequestQuotedEmail({
        clientName,
        freelancerName,
        projectName: project.project_name,
        requestNumber: Number(metadata.request_number) || 1,
        additionalPrice: Number(metadata.additional_price) || 0,
        additionalDays: Number(metadata.additional_days) || 0,
        currencySymbol: sym,
        scopeUrl: `${publicScopeUrl}?tab=changes`,
      });
      break;

    case 'change_request_created':
      rendered = renderClientCreatedCREmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        requestNumber: Number(metadata.request_number) || 1,
        description: metadata.description || metadata.title || 'Client requested additional work.',
        projectUrl,
      });
      break;

    case 'change_request_approved':
      rendered = renderClientApprovedCREmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        requestNumber: Number(metadata.request_number) || 1,
        additionalPrice: Number(metadata.additional_price) || 0,
        additionalDays: Number(metadata.additional_days) || 0,
        currencySymbol: sym,
        projectUrl,
      });
      break;

    case 'change_request_declined':
      rendered = renderClientDeclinedCREmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        requestNumber: Number(metadata.request_number) || 1,
        declineReason: metadata.decline_reason || metadata.message || '',
        projectUrl,
      });
      break;

    case 'change_request_revision_requested':
      rendered = renderClientRevisionRequestedCREmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        requestNumber: Number(metadata.request_number) || 1,
        message: metadata.message || metadata.feedback || '',
        projectUrl,
      });
      break;

    case 'scope_approved':
      rendered = renderScopeApprovedEmail({
        freelancerName,
        clientName,
        clientEmail: metadata.client_email || project.client_email,
        projectName: project.project_name,
        approvedAt: metadata.approved_at || new Date().toLocaleString(),
        projectUrl,
      });
      break;

    case 'scope_declined':
      rendered = renderScopeDeclinedEmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        feedback: metadata.decline_reason || metadata.feedback || '',
        projectUrl,
      });
      break;

    case 'scope_viewed':
      rendered = renderScopeViewedEmail({
        freelancerName,
        clientName,
        projectName: project.project_name,
        viewedAt: metadata.viewed_at || new Date().toLocaleString(),
        projectUrl,
      });
      break;

    case 'payment_received':
      const recAmt = metadata.amount ? `${sym}${Number(metadata.received_amount || metadata.amount).toLocaleString()}` : '';
      rendered = {
        subject: `Payment Received: ${recAmt} for ${metadata.description || project.project_name}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Payment Received</h2>
          <p>A payment of <strong>${recAmt}</strong> for <strong>${metadata.description || project.project_name}</strong> has been marked as received.</p>
          <p><a href="${appUrl}/finance?tab=payments" style="display: inline-block; padding: 10px 18px; background-color: #10B981; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View in Finance Hub</a></p>
        </div>`,
        text: `Payment Received: A payment of ${recAmt} for ${metadata.description || project.project_name} has been recorded as received.\nView in Finance: ${appUrl}/finance?tab=payments`,
      };
      break;

    case 'payment_scheduled':
      const schedAmt = metadata.amount ? `${sym}${Number(metadata.amount).toLocaleString()}` : '';
      rendered = {
        subject: `Payment Scheduled: ${schedAmt} for ${metadata.description || project.project_name}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Payment Scheduled</h2>
          <p>A pending payment of <strong>${schedAmt}</strong> for <strong>${metadata.description || project.project_name}</strong> has been recorded.</p>
          <p><a href="${appUrl}/finance?tab=payments" style="display: inline-block; padding: 10px 18px; background-color: #3B82F6; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View in Finance Hub</a></p>
        </div>`,
        text: `Payment Scheduled: A pending payment of ${schedAmt} for ${metadata.description || project.project_name} has been recorded.\nView in Finance: ${appUrl}/finance?tab=payments`,
      };
      break;

    case 'project_completed':
      rendered = {
        subject: `Project Completed: ${project.project_name}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Project Completed</h2>
          <p>The project <strong>${project.project_name}</strong> has been marked as completed and locked.</p>
          <p><a href="${projectUrl}" style="display: inline-block; padding: 10px 18px; background-color: #10B981; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View Project</a></p>
        </div>`,
        text: `Project Completed: ${project.project_name} has been marked as completed and locked.\nView Project: ${projectUrl}`,
      };
      break;

    case 'project_request_submitted':
      rendered = {
        subject: `New Project Request: ${metadata.title || 'Project Request'}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>New Project Request Received</h2>
          <p><strong>${metadata.client_name || 'A client'}</strong> has submitted a new project request: <strong>${metadata.title || 'Project Request'}</strong>.</p>
          <p><a href="${appUrl}/project-requests" style="display: inline-block; padding: 10px 18px; background-color: #3B82F6; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">Review Request</a></p>
        </div>`,
        text: `New Project Request: ${metadata.client_name || 'A client'} has submitted "${metadata.title || 'Project Request'}".\nReview at: ${appUrl}/project-requests`,
      };
      break;

    case 'project_request_accepted':
      rendered = {
        subject: `Project Request Accepted: ${metadata.title || project.project_name}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Project Request Accepted</h2>
          <p>Your project request for <strong>${metadata.title || project.project_name}</strong> has been accepted!</p>
          <p><a href="${appUrl}/scope/${metadata.share_token || project.share_token}" style="display: inline-block; padding: 10px 18px; background-color: #10B981; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">Review Scope & Terms</a></p>
        </div>`,
        text: `Project Request Accepted: Your project request for ${metadata.title || project.project_name} has been accepted.\nReview Scope: ${appUrl}/scope/${metadata.share_token || project.share_token}`,
      };
      break;

    case 'project_request_declined':
      rendered = {
        subject: `Project Request Update: ${metadata.title || 'Project Request'}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Project Request Update</h2>
          <p>Your project request <strong>${metadata.title || 'Project Request'}</strong> could not be accepted at this time.</p>
          ${metadata.reason ? `<p><strong>Reason:</strong> ${metadata.reason}</p>` : ''}
        </div>`,
        text: `Project Request Update: Your project request ${metadata.title || 'Project Request'} could not be accepted at this time.${metadata.reason ? ` Reason: ${metadata.reason}` : ''}`,
      };
      break;

    case 'project_request_clarification_requested':
      rendered = {
        subject: `More Information Requested: ${metadata.title || 'Project Request'}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>More Information Requested</h2>
          <p>The freelancer requested more information regarding your project request:</p>
          <p style="background: #F1F5F9; padding: 12px; border-radius: 6px;"><em>${metadata.message || ''}</em></p>
        </div>`,
        text: `More Information Requested: The freelancer requested clarification regarding "${metadata.title || 'Project Request'}":\n${metadata.message || ''}`,
      };
      break;

    case 'project_request_clarification_received':
      rendered = {
        subject: `Clarification Received: ${metadata.title || 'Project Request'}`,
        html: `<div style="font-family: sans-serif; color: #1E293B;">
          <h2>Client Provided Clarification</h2>
          <p><strong>${metadata.client_name || 'Client'}</strong> responded with clarification for <strong>${metadata.title || 'Project Request'}</strong>:</p>
          <p style="background: #F1F5F9; padding: 12px; border-radius: 6px;"><em>${metadata.response || ''}</em></p>
          <p><a href="${appUrl}/project-requests" style="display: inline-block; padding: 10px 18px; background-color: #3B82F6; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View in Project Requests</a></p>
        </div>`,
        text: `Clarification Received: ${metadata.client_name || 'Client'} provided clarification for "${metadata.title || 'Project Request'}":\n${metadata.response || ''}\nView at: ${appUrl}/project-requests`,
      };
      break;

    default:
      return { success: false, error: `Unknown or unconfigured email event type: ${eventType}` };
  }

  // 5. Send via Resend or Handle Missing Key Safely
  const resend = getResendClient();

  if (!resend) {
    console.log(
      `[NotificationEngine] (SIMULATED) RESEND_API_KEY not configured. Would send email to "${targetRecipientEmail}" with subject: "${rendered.subject}"`
    );

    if (eventId && supabase) {
      await supabase
        .from('email_notifications')
        .upsert(
          {
            event_id: eventId,
            project_id: project?.id || projectId,
            recipient_email: targetRecipientEmail,
            event_type: eventType,
            subject: rendered.subject,
            status: 'pending_configuration',
            error_message: 'RESEND_API_KEY environment variable is not configured',
          },
          { onConflict: 'event_id' }
        )
        .then(undefined, () => {});
    }

    return {
      success: true,
      simulated: true,
      reason: 'RESEND_API_KEY not configured (simulated mode)',
    };
  }

  try {
    const fromAddress = getFromEmail();
    const { data: resendData, error: sendError } = await resend.emails.send({
      from: fromAddress,
      to: targetRecipientEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (sendError) {
      console.error('[NotificationEngine] Resend send error:', sendError);

      if (eventId && supabase) {
        await supabase
          .from('email_notifications')
          .upsert(
            {
              event_id: eventId,
              project_id: project?.id || projectId,
              recipient_email: targetRecipientEmail,
              event_type: eventType,
              subject: rendered.subject,
              status: 'failed',
              error_message: sendError.message || 'Resend API error',
            },
            { onConflict: 'event_id' }
          )
          .then(undefined, () => {});
      }

      return { success: false, error: sendError.message };
    }

    // 6. Record successful dispatch
    if (eventId && resendData?.id && supabase) {
      await supabase
        .from('email_notifications')
        .upsert(
          {
            event_id: eventId,
            project_id: project?.id || projectId,
            recipient_email: targetRecipientEmail,
            event_type: eventType,
            subject: rendered.subject,
            status: 'sent',
            resend_id: resendData.id,
          },
          { onConflict: 'event_id' }
        )
        .then(undefined, () => {});
    }

    return { success: true, resendId: resendData?.id };
  } catch (err: any) {
    console.error('[NotificationEngine] Unexpected error sending email:', err);

    if (eventId && supabase) {
      await supabase
        .from('email_notifications')
        .upsert(
          {
            event_id: eventId,
            project_id: project?.id || projectId,
            recipient_email: targetRecipientEmail,
            event_type: eventType,
            subject: rendered?.subject || `[Error] ${eventType}`,
            status: 'failed',
            error_message: err.message || 'Network error',
          },
          { onConflict: 'event_id' }
        )
        .then(undefined, () => {});
    }

    return { success: false, error: err.message || 'Unexpected email error' };
  }
}
