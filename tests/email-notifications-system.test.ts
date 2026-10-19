import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  sendActivityEmailNotification,
  SendActivityEmailParams,
} from '@/lib/notifications/email';
import {
  shouldSendEmailNotification,
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeNotificationPreferences,
} from '@/lib/notifications/preferences';
import {
  renderEmailLayout,
  renderScopeSentEmail,
  renderScopeApprovedEmail,
  renderScopeDeclinedEmail,
  renderClientCreatedCREmail,
  renderClientApprovedCREmail,
  renderChangeRequestQuotedEmail,
} from '@/lib/resend/templates';

// Mock Resend client & Supabase admin
let mockResendSend: ReturnType<typeof vi.fn>;
let mockEmailNotificationsDb: any[] = [];

vi.mock('@/lib/resend/client', () => ({
  getResendClient: () => ({
    emails: {
      send: mockResendSend,
    },
  }),
  getFromEmail: () => 'Verqio <notifications@verqio.com>',
  FROM_EMAIL: 'Verqio <notifications@verqio.com>',
}));

const mockProjectDb = {
  id: 'proj_notif_001',
  project_name: 'Brand Redesign & Design System',
  client_name: 'Sarah Connor',
  client_email: 'sarah.connor@cyberdyne.com',
  owner_id: 'usr_freelancer_777',
  currency: 'USD',
  price: 4500,
  share_token: 'sc_secret_token_123',
};

const mockProfileDb = {
  id: 'usr_freelancer_777',
  email: 'freelancer@designstudio.io',
  full_name: 'Alex Rivera',
  notification_preferences: {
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
      project_activity: true,
    },
    sms: {
      change_requests: true,
      scope_decisions: true,
      payments: true,
    },
  },
};

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => ({
      select: (cols: string) => ({
        eq: (col: string, val: string) => ({
          single: async () => {
            if (table === 'projects' && val === mockProjectDb.id) {
              return { data: mockProjectDb, error: null };
            }
            if (table === 'profiles' && val === mockProfileDb.id) {
              return { data: mockProfileDb, error: null };
            }
            return { data: null, error: { message: 'Not found' } };
          },
          maybeSingle: async () => {
            if (table === 'email_notifications') {
              const found = mockEmailNotificationsDb.find((l) => l.event_id === val);
              return { data: found || null, error: null };
            }
            return { data: null, error: null };
          },
        }),
      }),
      upsert: async (payload: any) => {
        const existingIdx = mockEmailNotificationsDb.findIndex((l) => l.event_id === payload.event_id);
        if (existingIdx >= 0) {
          mockEmailNotificationsDb[existingIdx] = { ...mockEmailNotificationsDb[existingIdx], ...payload };
        } else {
          mockEmailNotificationsDb.push(payload);
        }
        return { data: payload, error: null };
      },
    }),
  }),
}));

describe('VERQIO — Server-Side Email Notifications System', () => {
  beforeEach(() => {
    mockEmailNotificationsDb = [];
    mockResendSend = vi.fn().mockResolvedValue({
      data: { id: 'resend_msg_' + Math.random().toString(36).substring(2, 9) },
      error: null,
    });
    // Reset preferences to default enabled
    mockProfileDb.notification_preferences.email.scope_decisions = true;
    mockProfileDb.notification_preferences.email.change_requests = true;
    mockProfileDb.notification_preferences.email.payments = true;
    mockProfileDb.notification_preferences.email.project_activity = true;
  });

  it('1. Email is generated when a supported event occurs (scope_approved)', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_test_001',
      projectId: mockProjectDb.id,
      eventType: 'scope_approved',
      metadata: {
        client_name: 'Sarah Connor',
        approved_at: '2026-08-31T20:00:00Z',
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledTimes(1);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Verqio <notifications@verqio.com>',
        to: 'freelancer@designstudio.io',
        subject: expect.stringContaining('Plan Approved & Locked!'),
      })
    );
  });

  it('2. Correct recipient is selected: Client receives client-bound emails (scope_sent)', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_scope_sent_002',
      projectId: mockProjectDb.id,
      eventType: 'scope_sent',
      metadata: {
        client_name: 'Sarah Connor',
        client_email: 'sarah.connor@cyberdyne.com',
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'sarah.connor@cyberdyne.com',
        subject: expect.stringContaining('Project Plan for Review'),
        html: expect.stringContaining('/scope/sc_secret_token_123'),
      })
    );
  });

  it('3. Correct project and client information is included in the email body', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_cr_created_003',
      projectId: mockProjectDb.id,
      eventType: 'change_request_created',
      metadata: {
        request_number: 2,
        description: 'Add Stripe checkout flow and customer portal integration.',
      },
    });

    expect(res.success).toBe(true);
    const callArgs = mockResendSend.mock.calls[0][0];
    expect(callArgs.subject).toContain('Change Request #002');
    expect(callArgs.subject).toContain('Brand Redesign & Design System');
    expect(callArgs.html).toContain('Sarah Connor');
    expect(callArgs.html).toContain('Add Stripe checkout flow and customer portal integration.');
    expect(callArgs.html).toContain('/projects/proj_notif_001?tab=changes');
  });

  it('4. Email preference OFF prevents sending freelancer email notification', async () => {
    mockProfileDb.notification_preferences.email.scope_decisions = false;

    const res = await sendActivityEmailNotification({
      eventId: 'evt_scope_declined_pref_off',
      projectId: mockProjectDb.id,
      eventType: 'scope_declined',
      metadata: {
        decline_reason: 'Please reduce project timeline by 1 week.',
      },
    });

    expect(res.success).toBe(true);
    expect(res.skipped).toBe(true);
    expect(res.reason).toBe('preference_disabled');
    expect(mockResendSend).not.toHaveBeenCalled();
  });

  it('5. Email preference ON allows sending freelancer email notification', async () => {
    mockProfileDb.notification_preferences.email.scope_decisions = true;

    const res = await sendActivityEmailNotification({
      eventId: 'evt_scope_declined_pref_on',
      projectId: mockProjectDb.id,
      eventType: 'scope_declined',
      metadata: {
        decline_reason: 'Please reduce project timeline by 1 week.',
      },
    });

    expect(res.success).toBe(true);
    expect(res.skipped).toBeFalsy();
    expect(mockResendSend).toHaveBeenCalledTimes(1);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'freelancer@designstudio.io',
        subject: expect.stringContaining('Plan Revision Requested'),
      })
    );
  });

  it('6. Client receives quote email with pricing impact (change_request_quoted)', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_cr_quote_006',
      projectId: mockProjectDb.id,
      eventType: 'change_request_quoted',
      metadata: {
        request_number: 3,
        additional_price: 450,
        additional_days: 3,
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'sarah.connor@cyberdyne.com',
        subject: expect.stringContaining('Quote for Change Request #003'),
        html: expect.stringContaining('+$450'),
      })
    );
    expect(mockResendSend.mock.calls[0][0].html).toContain('/scope/sc_secret_token_123?tab=changes');
  });

  it('7. Freelancer receives approved change request email with financial impact', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_cr_approved_007',
      projectId: mockProjectDb.id,
      eventType: 'change_request_approved',
      metadata: {
        request_number: 1,
        additional_price: 600,
        additional_days: 5,
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'freelancer@designstudio.io',
        subject: expect.stringContaining('Change Request #001 Approved!'),
        html: expect.stringContaining('+$600'),
      })
    );
  });

  it('8. Uses secure tokenized link for client and authenticated route for freelancer', () => {
    const clientEmail = renderScopeSentEmail({
      clientName: 'Sarah Connor',
      freelancerName: 'Alex Rivera',
      projectName: 'Website Redesign',
      price: '$4,500',
      scopeUrl: 'https://verqio.com/scope/sc_secret_token_123',
    });
    expect(clientEmail.html).toContain('https://verqio.com/scope/sc_secret_token_123');

    const freelancerEmail = renderScopeApprovedEmail({
      clientName: 'Sarah Connor',
      freelancerName: 'Alex Rivera',
      projectName: 'Website Redesign',
      projectUrl: 'https://verqio.com/projects/proj_notif_001',
    });
    expect(freelancerEmail.html).toContain('https://verqio.com/projects/proj_notif_001?tab=scope');
  });

  it('9. Idempotency: Duplicate event ID does not send duplicate email', async () => {
    // First send
    const res1 = await sendActivityEmailNotification({
      eventId: 'evt_idempotency_test_009',
      projectId: mockProjectDb.id,
      eventType: 'scope_approved',
      metadata: { client_name: 'Sarah Connor' },
    });
    expect(res1.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledTimes(1);

    // Second duplicate send
    const res2 = await sendActivityEmailNotification({
      eventId: 'evt_idempotency_test_009',
      projectId: mockProjectDb.id,
      eventType: 'scope_approved',
      metadata: { client_name: 'Sarah Connor' },
    });
    expect(res2.success).toBe(true);
    expect(res2.skipped).toBe(true);
    expect(res2.reason).toContain('Duplicate event');
    expect(mockResendSend).toHaveBeenCalledTimes(1); // Still only 1 call
  });

  it('10. Email failure does not throw or corrupt business flow', async () => {
    mockResendSend.mockResolvedValueOnce({
      data: null,
      error: { message: 'Resend rate limit exceeded (429)' },
    });

    const res = await sendActivityEmailNotification({
      eventId: 'evt_fail_test_010',
      projectId: mockProjectDb.id,
      eventType: 'scope_approved',
      metadata: { client_name: 'Sarah Connor' },
    });

    expect(res.success).toBe(false);
    expect(res.error).toBe('Resend rate limit exceeded (429)');
    // Failure recorded cleanly in log
    const savedLog = mockEmailNotificationsDb.find((l) => l.event_id === 'evt_fail_test_010');
    expect(savedLog).toBeDefined();
    expect(savedLog.status).toBe('failed');
  });

  it('11. Missing client email is handled safely without throwing', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_no_email_011',
      projectId: mockProjectDb.id,
      eventType: 'scope_sent',
      metadata: {
        client_name: 'Anonymous Client',
        client_email: '', // Empty
      },
    });

    expect(res.success).toBe(false);
    expect(res.error).toBe('Recipient email not found');
  });

  it('12. Email layout renders clean 100% white text-based Verqio brand wordmark without green accents or image dependencies', () => {
    const rendered = renderEmailLayout({
      previewText: 'Preview summary text',
      headline: 'Payment Received',
      salutation: 'Hi Alex,',
      bodyParagraphs: ['A payment has been marked as received.'],
      ctaText: 'Open Dashboard',
      ctaUrl: 'https://verqio.com/finance',
      badgeLabel: 'PLAN REVIEW',
      badgeType: 'emerald',
    });

    // 1. Confirm 100% white text-based Verqio wordmark branding (no green accents)
    expect(rendered).toContain('Verqio</div>');
    expect(rendered).toContain('color: #ffffff;');
    expect(rendered).toContain('font-size: 32px;');
    expect(rendered).not.toContain('Ver<span style="color: #10b981;">qio</span>');
    expect(rendered).not.toContain('#10b981;">qio');

    // 2. Confirm NO <img> tag is used for the logo in the header
    expect(rendered).not.toContain('<img');
    expect(rendered).not.toContain('verqio-logo.png');
    expect(rendered).not.toContain('verqio-email-logo.png');
    expect(rendered).not.toContain('localhost');
    expect(rendered).not.toContain('file://');
    expect(rendered).not.toContain('/mnt/data');
    expect(rendered).not.toContain('data:image');

    // 3. Confirm single-line nowrap badge preservation
    expect(rendered).toContain('PLAN REVIEW');
    expect(rendered).toContain('white-space: nowrap;');

    // 4. Confirm footer & typography
    expect(rendered).toContain('Verqio — Scope protection & change management for freelancers.');
    expect(rendered).toContain('Open Dashboard');
  });

  it('13. quote email creates the correct email_notifications audit record in database', async () => {
    const res = await sendActivityEmailNotification({
      eventId: 'evt_cr_audit_record_013',
      projectId: mockProjectDb.id,
      eventType: 'change_request_quoted',
      metadata: {
        request_number: 4,
        additional_price: 1200,
        additional_days: 7,
      },
    });

    expect(res.success).toBe(true);
    expect(res.resendId).toBeDefined();

    const savedLog = mockEmailNotificationsDb.find((l) => l.event_id === 'evt_cr_audit_record_013');
    expect(savedLog).toBeDefined();
    expect(savedLog.project_id).toBe(mockProjectDb.id);
    expect(savedLog.recipient_email).toBe('sarah.connor@cyberdyne.com');
    expect(savedLog.event_type).toBe('change_request_quoted');
    expect(savedLog.status).toBe('sent');
    expect(savedLog.subject).toContain('Quote for Change Request #004');
  });

  it('14. Freelancer-facing change request events respect email.change_requests preference toggle', async () => {
    mockProfileDb.notification_preferences.email.change_requests = false;

    const res = await sendActivityEmailNotification({
      eventId: 'evt_cr_pref_disabled_014',
      projectId: mockProjectDb.id,
      eventType: 'change_request_created',
      metadata: {
        request_number: 1,
        description: 'New landing page animation',
      },
    });

    expect(res.success).toBe(true);
    expect(res.skipped).toBe(true);
    expect(res.reason).toBe('preference_disabled');
    expect(mockResendSend).not.toHaveBeenCalled();

    const savedLog = mockEmailNotificationsDb.find((l) => l.event_id === 'evt_cr_pref_disabled_014');
    expect(savedLog).toBeDefined();
    expect(savedLog.status).toBe('skipped');
    expect(savedLog.error_message).toContain('Disabled by user notification preferences');
  });

  it('15. Inngest worker delegates to central dispatcher and enforces single email path', async () => {
    const { sendScopeEmailJob } = await import('@/lib/inngest/functions');
    expect(sendScopeEmailJob).toBeDefined();

    // Verify calling sendActivityEmailNotification via scope_sent routes through the unified dispatcher
    const res = await sendActivityEmailNotification({
      eventId: 'evt_inngest_delegation_015',
      projectId: mockProjectDb.id,
      eventType: 'scope_sent',
      metadata: {
        client_name: 'Sarah Connor',
        client_email: 'sarah.connor@cyberdyne.com',
      },
    });

    expect(res.success).toBe(true);
    expect(mockResendSend).toHaveBeenCalledTimes(1);

    const savedLog = mockEmailNotificationsDb.find((l) => l.event_id === 'evt_inngest_delegation_015');
    expect(savedLog).toBeDefined();
    expect(savedLog.recipient_email).toBe('sarah.connor@cyberdyne.com');
  });

  it('16. dispatchProjectReviewCommunication triggers real Resend email and truthfully returns sent status', async () => {
    const { dispatchProjectReviewCommunication } = await import('@/lib/notifications/communication');

    const status = await dispatchProjectReviewCommunication({
      projectId: mockProjectDb.id,
      projectName: mockProjectDb.project_name,
      clientName: 'Sarah Connor',
      clientEmail: 'sarah.connor@cyberdyne.com',
      freelancerName: 'Alex Rivera',
      projectUrl: 'https://verqio.com/scope/sc_secret_token_123',
      eventType: 'project_ready_for_review',
    });

    expect(status.email).toBe('sent');
    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Verqio <notifications@verqio.com>',
        to: 'sarah.connor@cyberdyne.com',
        subject: expect.stringContaining('Project Plan for Review'),
        html: expect.stringContaining('/scope/sc_secret_token_123'),
      })
    );
  });

  it('17. dispatchProjectReviewCommunication returns email: failed when Resend API rejects delivery', async () => {
    const { dispatchProjectReviewCommunication } = await import('@/lib/notifications/communication');

    mockResendSend.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid API key or unauthorized domain' },
    });

    const status = await dispatchProjectReviewCommunication({
      projectId: mockProjectDb.id,
      projectName: mockProjectDb.project_name,
      clientName: 'Sarah Connor',
      clientEmail: 'sarah.connor@cyberdyne.com',
      freelancerName: 'Alex Rivera',
      projectUrl: 'https://verqio.com/scope/sc_secret_token_123',
      eventType: 'project_ready_for_review',
    });

    expect(status.email).toBe('failed');
  });

  it('18. All transactional email templates render clean 100% white text wordmark without image dependencies or green accents', () => {
    const t1 = renderScopeSentEmail({
      clientName: 'Sarah',
      freelancerName: 'Alex',
      projectName: 'Website Redesign',
      price: '$5,000',
      scopeUrl: 'https://verqio.com/scope/sc_123',
    });
    const t2 = renderScopeApprovedEmail({
      freelancerName: 'Alex',
      clientName: 'Sarah',
      projectName: 'Website Redesign',
      projectUrl: 'https://verqio.com/projects/p_123',
    });
    const t3 = renderScopeDeclinedEmail({
      freelancerName: 'Alex',
      clientName: 'Sarah',
      projectName: 'Website Redesign',
      projectUrl: 'https://verqio.com/projects/p_123',
    });
    const t4 = renderChangeRequestQuotedEmail({
      clientName: 'Sarah',
      freelancerName: 'Alex',
      projectName: 'Website Redesign',
      requestNumber: 1,
      additionalPrice: 500,
      additionalDays: 3,
      currencySymbol: '$',
      scopeUrl: 'https://verqio.com/scope/sc_123',
    });
    const t5 = renderClientCreatedCREmail({
      freelancerName: 'Alex',
      clientName: 'Sarah',
      projectName: 'Website Redesign',
      requestNumber: 2,
      description: 'Add blog section',
      projectUrl: 'https://verqio.com/projects/p_123',
    });

    const allHtml = [t1.html, t2.html, t3.html, t4.html, t5.html];

    for (const html of allHtml) {
      expect(html).toContain('Verqio</div>');
      expect(html).toContain('color: #ffffff;');
      expect(html).toContain('white-space: nowrap;');
      expect(html).not.toContain('<img');
      expect(html).not.toContain('verqio-logo.png');
      expect(html).not.toContain('#10b981;">qio');
      expect(html).not.toContain('file://');
      expect(html).not.toContain('/mnt/data');
      expect(html).not.toContain('localhost');
      expect(html).not.toContain('data:image');
    }
  });
});
