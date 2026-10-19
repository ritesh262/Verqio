import { inngest } from './client';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

// 1. Send Scope Email Job (delegates to central notification dispatcher)
export const sendScopeEmailJob = inngest.createFunction(
  { id: 'send-scope-email', retries: 3, triggers: [{ event: 'inscope/scope.sent' }] } as any,
  async ({ event, step }: any) => {
    const { projectId, eventId, to, clientName, freelancerName, projectName, price, scopeUrl, metadata } =
      event.data || {};

    return await step.run('dispatch-scope-notification', async () => {
      if (projectId) {
        return await dispatchActivityNotification({
          eventId: eventId || `inngest_scope_sent_${projectId}`,
          projectId,
          eventType: 'scope_sent',
          metadata: {
            client_name: clientName,
            client_email: to,
            projectName,
            price,
            scopeUrl,
            ...metadata,
          },
        });
      }
      return { skipped: true, reason: 'No projectId provided' };
    });
  }
);

// 2. Send Scope Approved Email Job (delegates to central notification dispatcher)
export const sendScopeApprovedEmailJob = inngest.createFunction(
  { id: 'send-scope-approved-email', retries: 3, triggers: [{ event: 'inscope/scope.approved' }] } as any,
  async ({ event, step }: any) => {
    const { projectId, eventId, freelancerEmail, freelancerName, clientName, clientEmail, projectName, approvedAt, projectUrl, metadata } =
      event.data || {};

    return await step.run('dispatch-scope-approved-notification', async () => {
      if (projectId) {
        return await dispatchActivityNotification({
          eventId: eventId || `inngest_scope_approved_${projectId}`,
          projectId,
          eventType: 'scope_approved',
          metadata: {
            client_name: clientName,
            client_email: clientEmail,
            approved_at: approvedAt,
            projectUrl,
            ...metadata,
          },
        });
      }
      return { skipped: true, reason: 'No projectId provided' };
    });
  }
);

// 3. Send Change Request Email Job (delegates to central notification dispatcher)
export const sendChangeRequestEmailJob = inngest.createFunction(
  { id: 'send-change-request-email', retries: 3, triggers: [{ event: 'inscope/change_request.created' }] } as any,
  async ({ event, step }: any) => {
    const { projectId, eventId, to, clientName, freelancerName, projectName, requestNumber, description, additionalPrice, additionalDays, crUrl, metadata } =
      event.data || {};

    return await step.run('dispatch-cr-created-notification', async () => {
      if (projectId) {
        return await dispatchActivityNotification({
          eventId: eventId || `inngest_cr_created_${projectId}_${requestNumber || 1}`,
          projectId,
          eventType: 'change_request_quoted',
          metadata: {
            request_number: requestNumber,
            description,
            additional_price: typeof additionalPrice === 'number' ? additionalPrice : undefined,
            additional_days: typeof additionalDays === 'number' ? additionalDays : undefined,
            client_name: clientName,
            client_email: to,
            ...metadata,
          },
        });
      }
      return { skipped: true, reason: 'No projectId provided' };
    });
  }
);

// 4. Send Change Request Response Email Job (delegates to central notification dispatcher)
export const sendChangeRequestResponseEmailJob = inngest.createFunction(
  { id: 'send-change-request-response-email', retries: 3, triggers: [{ event: 'inscope/change_request.responded' }] } as any,
  async ({ event, step }: any) => {
    const { projectId, eventId, freelancerEmail, freelancerName, clientName, projectName, requestNumber, action, newTotal, projectUrl, reason, metadata } =
      event.data || {};

    return await step.run('dispatch-cr-response-notification', async () => {
      if (projectId) {
        const eventType =
          action === 'approved'
            ? 'change_request_approved'
            : action === 'declined'
            ? 'change_request_declined'
            : 'change_request_revision_requested';

        return await dispatchActivityNotification({
          eventId: eventId || `inngest_cr_resp_${projectId}_${requestNumber || 1}`,
          projectId,
          eventType,
          metadata: {
            request_number: requestNumber,
            client_name: clientName,
            decline_reason: reason,
            projectUrl,
            ...metadata,
          },
        });
      }
      return { skipped: true, reason: 'No projectId provided' };
    });
  }
);

export const inngestFunctions = [
  sendScopeEmailJob,
  sendScopeApprovedEmailJob,
  sendChangeRequestEmailJob,
  sendChangeRequestResponseEmailJob,
];
