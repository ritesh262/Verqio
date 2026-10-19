import {
  sendActivityEmailNotification,
  SendActivityEmailParams,
  SendNotificationResult,
  ActivityNotificationEventType,
} from './email';
import { sendActivitySmsNotification, SendActivitySmsParams } from './sms';

export interface DispatchNotificationParams {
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
    approved_at?: string;
    declined_at?: string;
    viewed_at?: string;
    [key: string]: any;
  };
}

export interface DispatchNotificationResult {
  email: SendNotificationResult;
  sms: SendNotificationResult;
}

/**
 * Unified Server-Side Notification Engine for Verqio.
 * Single entry point for external email notifications.
 * - Preserves in-app realtime feed as primary database event source
 * - Dispatches transactional email via Resend
 * - Independent channel preferences and idempotency tracking
 * - Total failure isolation: delivery failures never disrupt core business transactions
 */
export async function dispatchActivityNotification(
  params: DispatchNotificationParams
): Promise<DispatchNotificationResult> {
  const emailResult = await sendActivityEmailNotification(params);
  return {
    email: emailResult,
    sms: { success: true, skipped: true, reason: 'SMS notifications disabled' },
  };
}

export {
  sendActivityEmailNotification,
  sendActivitySmsNotification,
};
