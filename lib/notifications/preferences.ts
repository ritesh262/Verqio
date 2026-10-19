export interface ChannelPreferences {
  change_requests: boolean;
  scope_decisions: boolean;
  scope_views: boolean;
  payments: boolean;
  project_activity: boolean;
}

export interface SmsPreferences {
  change_requests: boolean;
  scope_decisions: boolean;
  payments: boolean;
}

export interface NotificationPreferences {
  in_app: ChannelPreferences;
  email: ChannelPreferences;
  sms: SmsPreferences;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  in_app: {
    change_requests: true,
    scope_decisions: true,
    scope_views: true,
    payments: true,
    project_activity: true,
  },
  email: {
    change_requests: true,
    scope_decisions: true,
    scope_views: false,
    payments: true,
    project_activity: false,
  },
  sms: {
    change_requests: true,
    scope_decisions: true,
    payments: true,
  },
};

/**
 * Safely parse and normalize raw notification preferences from database JSONB
 */
export function normalizeNotificationPreferences(raw?: any): NotificationPreferences {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }

  const inAppRaw = raw.in_app || {};
  const emailRaw = raw.email || {};
  const smsRaw = raw.sms || {};

  return {
    in_app: {
      change_requests:
        typeof inAppRaw.change_requests === 'boolean'
          ? inAppRaw.change_requests
          : DEFAULT_NOTIFICATION_PREFERENCES.in_app.change_requests,
      scope_decisions:
        typeof inAppRaw.scope_decisions === 'boolean'
          ? inAppRaw.scope_decisions
          : DEFAULT_NOTIFICATION_PREFERENCES.in_app.scope_decisions,
      scope_views:
        typeof inAppRaw.scope_views === 'boolean'
          ? inAppRaw.scope_views
          : DEFAULT_NOTIFICATION_PREFERENCES.in_app.scope_views,
      payments:
        typeof inAppRaw.payments === 'boolean'
          ? inAppRaw.payments
          : DEFAULT_NOTIFICATION_PREFERENCES.in_app.payments,
      project_activity:
        typeof inAppRaw.project_activity === 'boolean'
          ? inAppRaw.project_activity
          : DEFAULT_NOTIFICATION_PREFERENCES.in_app.project_activity,
    },
    email: {
      change_requests:
        typeof emailRaw.change_requests === 'boolean'
          ? emailRaw.change_requests
          : DEFAULT_NOTIFICATION_PREFERENCES.email.change_requests,
      scope_decisions:
        typeof emailRaw.scope_decisions === 'boolean'
          ? emailRaw.scope_decisions
          : DEFAULT_NOTIFICATION_PREFERENCES.email.scope_decisions,
      scope_views:
        typeof emailRaw.scope_views === 'boolean'
          ? emailRaw.scope_views
          : DEFAULT_NOTIFICATION_PREFERENCES.email.scope_views,
      payments:
        typeof emailRaw.payments === 'boolean'
          ? emailRaw.payments
          : DEFAULT_NOTIFICATION_PREFERENCES.email.payments,
      project_activity:
        typeof emailRaw.project_activity === 'boolean'
          ? emailRaw.project_activity
          : DEFAULT_NOTIFICATION_PREFERENCES.email.project_activity,
    },
    sms: {
      change_requests:
        typeof smsRaw.change_requests === 'boolean'
          ? smsRaw.change_requests
          : DEFAULT_NOTIFICATION_PREFERENCES.sms.change_requests,
      scope_decisions:
        typeof smsRaw.scope_decisions === 'boolean'
          ? smsRaw.scope_decisions
          : DEFAULT_NOTIFICATION_PREFERENCES.sms.scope_decisions,
      payments:
        typeof smsRaw.payments === 'boolean'
          ? smsRaw.payments
          : DEFAULT_NOTIFICATION_PREFERENCES.sms.payments,
    },
  };
}

/**
 * Determine whether an email notification should be sent for a given event type based on user preferences.
 */
export function shouldSendEmailNotification(
  preferences: NotificationPreferences,
  eventType: string
): boolean {
  const norm = normalizeNotificationPreferences(preferences);

  switch (eventType) {
    case 'change_request_created':
    case 'change_request_approved':
    case 'change_request_declined':
    case 'change_request_revision_requested':
    case 'change_request_quoted':
      return norm.email.change_requests;

    case 'scope_approved':
    case 'scope_declined':
      return norm.email.scope_decisions;

    case 'scope_viewed':
      return norm.email.scope_views;

    case 'payment_received':
    case 'payment_scheduled':
      return norm.email.payments;

    case 'project_created':
    case 'project_completed':
    case 'scope_sent':
    case 'project_request_submitted':
    case 'project_request_accepted':
    case 'project_request_declined':
    case 'project_request_clarification_requested':
    case 'project_request_clarification_received':
      return norm.email.project_activity;

    default:
      return false;
  }
}

/**
 * Determine whether an SMS notification should be sent for a given event type based on user preferences.
 * Note: SMS notifications are deactivated (Email only).
 */
export function shouldSendSmsNotification(
  _preferences: NotificationPreferences,
  _eventType: string
): boolean {
  return false;
}

/**
 * Determine whether an in-app notification should be displayed for a given event type based on user preferences.
 */
export function shouldShowInAppNotification(
  preferences: NotificationPreferences,
  eventType: string
): boolean {
  const norm = normalizeNotificationPreferences(preferences);

  switch (eventType) {
    case 'change_request_created':
    case 'change_request_approved':
    case 'change_request_declined':
    case 'change_request_revision_requested':
    case 'change_request_quoted':
      return norm.in_app.change_requests;

    case 'scope_approved':
    case 'scope_declined':
      return norm.in_app.scope_decisions;

    case 'scope_viewed':
      return norm.in_app.scope_views;

    case 'payment_received':
    case 'payment_scheduled':
      return norm.in_app.payments;

    case 'project_created':
    case 'project_completed':
    case 'scope_sent':
    case 'expense_added':
    case 'project_request_submitted':
    case 'project_request_accepted':
    case 'project_request_declined':
    case 'project_request_clarification_requested':
    case 'project_request_clarification_received':
      return norm.in_app.project_activity;

    default:
      return true;
  }
}
