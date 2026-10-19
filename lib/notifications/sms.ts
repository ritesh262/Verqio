import { ActivityNotificationEventType, SendNotificationResult } from './email';

export interface SendActivitySmsParams {
  eventId?: string;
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
    amount?: number;
    received_amount?: number;
    [key: string]: any;
  };
}

/**
 * Server-side SMS notification engine (Deactivated - Email only).
 * All notifications flow exclusively through Email & in-app channels.
 */
export async function sendActivitySmsNotification(
  _params: SendActivitySmsParams
): Promise<SendNotificationResult> {
  return { success: true, skipped: true, reason: 'SMS notifications disabled' };
}
