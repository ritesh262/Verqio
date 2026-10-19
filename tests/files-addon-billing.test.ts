import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// 1. In-memory Mock State
interface MockBillingState {
  currentUser: { id: string; email: string } | null;
  subscriptions: Record<string, any>;
  userAddons: Record<string, any>;
  webhookEvents: Record<string, any>;
  createdCustomers: any[];
  createdSessions: any[];
  stripeSubscriptions: Record<string, any>;
}

const billingState: MockBillingState = {
  currentUser: null,
  subscriptions: {},
  userAddons: {},
  webhookEvents: {},
  createdCustomers: [],
  createdSessions: [],
  stripeSubscriptions: {},
};

// 2. Top-level Module Mocks
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => {
        if (!billingState.currentUser) {
          return { data: { user: null }, error: new Error('Unauthorized') };
        }
        return { data: { user: billingState.currentUser }, error: null };
      },
    },
    from: (table: string) => {
      let filters: Array<{ col: string; val: any }> = [];

      const queryObj: any = {
        select: vi.fn(() => queryObj),
        eq: vi.fn((col: string, val: any) => {
          filters.push({ col, val });
          return queryObj;
        }),
        maybeSingle: vi.fn(async () => {
          let rows: any[] = [];
          if (table === 'subscriptions') rows = Object.values(billingState.subscriptions);
          if (table === 'user_addons') rows = Object.values(billingState.userAddons);
          for (const f of filters) {
            rows = rows.filter((r) => r[f.col] === f.val);
          }
          return { data: rows[0] || null, error: null };
        }),
        single: vi.fn(async () => {
          let rows: any[] = [];
          if (table === 'subscriptions') rows = Object.values(billingState.subscriptions);
          if (table === 'user_addons') rows = Object.values(billingState.userAddons);
          for (const f of filters) {
            rows = rows.filter((r) => r[f.col] === f.val);
          }
          return { data: rows[0] || null, error: rows[0] ? null : new Error('Not found') };
        }),
        upsert: vi.fn(async (payload: any) => {
          if (table === 'subscriptions') {
            billingState.subscriptions[payload.user_id] = { ...payload };
          }
          if (table === 'user_addons') {
            const key = `${payload.user_id}_${payload.addon}`;
            billingState.userAddons[key] = { ...payload };
          }
          return { data: payload, error: null };
        }),
      };
      return queryObj;
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      let filters: Array<{ col: string; val: any }> = [];

      const adminQueryObj: any = {
        select: vi.fn(() => adminQueryObj),
        eq: vi.fn((col: string, val: any) => {
          filters.push({ col, val });
          return adminQueryObj;
        }),
        single: vi.fn(async () => {
          let rows: any[] = [];
          if (table === 'webhook_events') rows = Object.values(billingState.webhookEvents);
          if (table === 'user_addons') rows = Object.values(billingState.userAddons);
          if (table === 'subscriptions') rows = Object.values(billingState.subscriptions);
          for (const f of filters) {
            rows = rows.filter((r) => r[f.col] === f.val);
          }
          return { data: rows[0] || null, error: rows[0] ? null : new Error('Not found') };
        }),
        maybeSingle: vi.fn(async () => {
          let rows: any[] = [];
          if (table === 'webhook_events') rows = Object.values(billingState.webhookEvents);
          if (table === 'user_addons') rows = Object.values(billingState.userAddons);
          if (table === 'subscriptions') rows = Object.values(billingState.subscriptions);
          for (const f of filters) {
            rows = rows.filter((r) => r[f.col] === f.val);
          }
          return { data: rows[0] || null, error: null };
        }),
        insert: vi.fn(async (payload: any) => {
          if (table === 'webhook_events') {
            billingState.webhookEvents[payload.event_id] = payload;
          }
          return { data: payload, error: null };
        }),
        upsert: vi.fn(async (payload: any) => {
          if (table === 'user_addons') {
            const key = `${payload.user_id}_${payload.addon}`;
            billingState.userAddons[key] = { ...payload };
          }
          if (table === 'subscriptions') {
            billingState.subscriptions[payload.user_id] = { ...payload };
          }
          return { data: payload, error: null };
        }),
        update: vi.fn((payload: any) => ({
          eq: vi.fn(async (col: string, val: any) => {
            let updatedCount = 0;
            if (table === 'user_addons') {
              for (const k of Object.keys(billingState.userAddons)) {
                if (billingState.userAddons[k][col] === val) {
                  billingState.userAddons[k] = { ...billingState.userAddons[k], ...payload };
                  updatedCount++;
                }
              }
            }
            if (table === 'subscriptions') {
              for (const k of Object.keys(billingState.subscriptions)) {
                if (billingState.subscriptions[k][col] === val) {
                  billingState.subscriptions[k] = { ...billingState.subscriptions[k], ...payload };
                  updatedCount++;
                }
              }
            }
            return { data: null, error: null, count: updatedCount };
          }),
        })),
      };
      return adminQueryObj;
    },
  }),
}));

vi.mock('@/lib/stripe/client', () => ({
  getStripeServer: () => ({
    customers: {
      create: async (data: any) => {
        const id = `cus_${Math.random().toString(36).substring(2, 9)}`;
        const customer = { id, ...data };
        billingState.createdCustomers.push(customer);
        return customer;
      },
    },
    checkout: {
      sessions: {
        create: async (data: any) => {
          const session = {
            id: `cs_test_${Math.random().toString(36).substring(2, 9)}`,
            url: `https://checkout.stripe.com/c/pay/cs_${Math.random().toString(36).substring(2, 9)}`,
            ...data,
          };
          billingState.createdSessions.push(session);
          return session;
        },
      },
    },
    subscriptions: {
      retrieve: async (subId: string) => {
        return (
          billingState.stripeSubscriptions[subId] || {
            id: subId,
            current_period_start: 1724580000,
            current_period_end: 1727172000,
            cancel_at_period_end: false,
          }
        );
      },
    },
    webhooks: {
      constructEvent: (body: string, sig: string, secret: string) => {
        if (!sig || sig !== 'valid_sig') {
          throw new Error('Invalid signature');
        }
        return JSON.parse(body);
      },
    },
  }),
  FILES_ADDON_NAME: 'files',
  FILES_ADDON_PRICE_INR: 14900,
  PRO_PLAN_PRICE_USD: 1200,
  PRO_PLAN_ANNUAL_PRICE_USD: 12000,
}));

// Import route handlers and quota helpers
import { POST as filesCheckoutPOST } from '@/app/api/stripe/checkout/files/route';
import { POST as webhookPOST } from '@/app/api/stripe/webhook/route';
import { hasFilesAddon, getUserStorageQuota } from '@/lib/storage/quota';

describe('InScope Files: Step 5 Add-on Billing & Webhook Synchronization Tests', () => {
  beforeEach(() => {
    billingState.currentUser = null;
    billingState.subscriptions = {};
    billingState.userAddons = {};
    billingState.webhookEvents = {};
    billingState.createdCustomers = [];
    billingState.createdSessions = [];
    billingState.stripeSubscriptions = {};
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
  });

  // 1. Unauthenticated Checkout Protection
  it('1. User without authentication cannot start Files checkout (returns 401)', async () => {
    billingState.currentUser = null;

    const req = new NextRequest('http://localhost:3000/api/stripe/checkout/files', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'proj-123' }),
    });

    const res = await filesCheckoutPOST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
  });

  // 2. Free User Starting Files Checkout
  it('2. Free user can start Files checkout (creates ₹149/mo line item, keeps Free core plan)', async () => {
    billingState.currentUser = { id: 'usr-free-1', email: 'free@example.com' };
    billingState.subscriptions['usr-free-1'] = {
      user_id: 'usr-free-1',
      plan: 'free',
      status: 'free',
      stripe_customer_id: null,
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/checkout/files', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'proj-free-project' }),
    });

    const res = await filesCheckoutPOST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toContain('https://checkout.stripe.com/c/pay/');

    // Verify Stripe customer was created
    expect(billingState.createdCustomers.length).toBe(1);
    expect(billingState.createdCustomers[0].email).toBe('free@example.com');
    expect(billingState.createdCustomers[0].metadata.supabase_user_id).toBe('usr-free-1');

    // Verify checkout session line items and metadata
    const createdSession = billingState.createdSessions[0];
    expect(createdSession.mode).toBe('subscription');
    expect(createdSession.client_reference_id).toBe('usr-free-1');
    expect(createdSession.metadata.addon).toBe('files');
    expect(createdSession.line_items[0].price_data.currency).toBe('inr');
    expect(createdSession.line_items[0].price_data.unit_amount).toBe(14900);
    expect(createdSession.line_items[0].price_data.product_data.name).toBe('InScope Files Add-on');
  });

  // 3. Pro User Starting Files Checkout
  it('3. Pro user can start Files checkout independently without altering Pro subscription', async () => {
    billingState.currentUser = { id: 'usr-pro-1', email: 'pro@example.com' };
    billingState.subscriptions['usr-pro-1'] = {
      user_id: 'usr-pro-1',
      plan: 'pro',
      status: 'active',
      stripe_customer_id: 'cus_existing_pro_cust',
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/checkout/files', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'proj-pro-project' }),
    });

    const res = await filesCheckoutPOST(req);
    expect(res.status).toBe(200);

    // Verify existing customer ID was reused
    expect(billingState.createdCustomers.length).toBe(0);
    const createdSession = billingState.createdSessions[0];
    expect(createdSession.customer).toBe('cus_existing_pro_cust');
    expect(createdSession.client_reference_id).toBe('usr-pro-1');
    expect(createdSession.metadata.addon).toBe('files');
  });

  // 4. Duplicate Subscription Protection
  it('4. Existing active Files subscription prevents duplicate checkout (returns 400 ALREADY_ACTIVE)', async () => {
    billingState.currentUser = { id: 'usr-active-files', email: 'files@example.com' };
    billingState.userAddons['usr-active-files_files'] = {
      user_id: 'usr-active-files',
      addon: 'files',
      status: 'active',
      stripe_subscription_id: 'sub_files_active_1',
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/checkout/files', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'proj-any' }),
    });

    const res = await filesCheckoutPOST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('ALREADY_ACTIVE');
    expect(body.error).toContain('already active');
    expect(billingState.createdSessions.length).toBe(0);
  });

  // 5. Stripe Customer Reuse
  it('5. Reuses existing Stripe customer ID instead of creating duplicate customers', async () => {
    billingState.currentUser = { id: 'usr-reuse-cust', email: 'reuse@example.com' };
    billingState.subscriptions['usr-reuse-cust'] = {
      user_id: 'usr-reuse-cust',
      stripe_customer_id: 'cus_known_cust_999',
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/checkout/files', {
      method: 'POST',
    });

    await filesCheckoutPOST(req);
    expect(billingState.createdCustomers.length).toBe(0);
    expect(billingState.createdSessions[0].customer).toBe('cus_known_cust_999');
  });

  // 6. Webhook Signature Validation
  it('6. Webhook rejects request when stripe-signature header is missing or secret is invalid', async () => {
    // Missing signature header
    const reqWithoutSig = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      body: JSON.stringify({ id: 'evt_123' }),
    });

    const res1 = await webhookPOST(reqWithoutSig);
    expect(res1.status).toBe(400);
    const body1 = await res1.json();
    expect(body1.error).toContain('Missing stripe-signature');

    // Invalid signature
    const reqInvalidSig = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'invalid_sig' },
      body: JSON.stringify({ id: 'evt_123' }),
    });

    const res2 = await webhookPOST(reqInvalidSig);
    expect(res2.status).toBe(400);
    const body2 = await res2.json();
    expect(body2.error).toContain('Webhook Error');
  });

  // 7. Webhook Idempotency
  it('7. Webhook processing is strictly idempotent using webhook_events table', async () => {
    billingState.webhookEvents['evt_duplicate_id'] = {
      event_id: 'evt_duplicate_id',
      event_type: 'checkout.session.completed',
    };

    const eventPayload = {
      id: 'evt_duplicate_id',
      type: 'checkout.session.completed',
      data: { object: {} },
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'valid_sig' },
      body: JSON.stringify(eventPayload),
    });

    const res = await webhookPOST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.duplicate).toBe(true);
  });

  // 8. Webhook checkout.session.completed Updates user_addons NOT subscriptions
  it('8. checkout.session.completed with addon=files updates user_addons and leaves subscriptions untouched', async () => {
    const eventPayload = {
      id: 'evt_checkout_files_success_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: 'usr_buyer_100',
          customer: 'cus_buyer_100',
          subscription: 'sub_files_buyer_100',
          metadata: {
            supabase_user_id: 'usr_buyer_100',
            addon: 'files',
          },
        },
      },
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'valid_sig' },
      body: JSON.stringify(eventPayload),
    });

    const res = await webhookPOST(req);
    expect(res.status).toBe(200);

    // Verify user_addons contains the active Files add-on
    const addon = billingState.userAddons['usr_buyer_100_files'];
    expect(addon).toBeDefined();
    expect(addon.user_id).toBe('usr_buyer_100');
    expect(addon.addon).toBe('files');
    expect(addon.status).toBe('active');
    expect(addon.stripe_subscription_id).toBe('sub_files_buyer_100');
    expect(addon.stripe_customer_id).toBe('cus_buyer_100');

    // Verify subscriptions table is NOT created/modified
    expect(billingState.subscriptions['usr_buyer_100']).toBeUndefined();
  });

  // 9. Active Files Subscription Grants 5 GB Entitlement
  it('9. Active Files subscription grants 5 GB entitlement for Free or Pro user', async () => {
    const mockQueryObj: any = {
      select: vi.fn(() => mockQueryObj),
      eq: vi.fn(() => mockQueryObj),
      in: vi.fn(() => mockQueryObj),
      order: vi.fn(() => mockQueryObj),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: 'addon-1',
          status: 'active',
          addon: 'files',
          current_period_end: new Date(Date.now() + 86400000).toISOString(),
        },
        error: null,
      }),
    };

    const mockSupabaseActive = {
      from: vi.fn(() => mockQueryObj),
      rpc: vi.fn().mockResolvedValue({
        data: { storage_used_bytes: 1048576, file_count: 1 },
        error: null,
      }),
    };

    const hasAddon = await hasFilesAddon(mockSupabaseActive as any, 'usr-active-user');
    expect(hasAddon).toBe(true);

    const quota = await getUserStorageQuota(mockSupabaseActive as any, 'usr-active-user');
    expect(quota.hasAddon).toBe(true);
    expect(quota.storageLimitBytes).toBe(5368709120); // 5 GB
    expect(quota.remainingBytes).toBe(5368709120 - 1048576);
  });

  // 10. Canceled Subscription Removes Entitlement
  it('10. Canceled Files subscription removes entitlement (0 GB limit, hasAddon=false)', async () => {
    const mockQueryObj: any = {
      select: vi.fn(() => mockQueryObj),
      eq: vi.fn(() => mockQueryObj),
      in: vi.fn(() => mockQueryObj),
      order: vi.fn(() => mockQueryObj),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: 'addon-canceled',
          status: 'canceled',
          addon: 'files',
          current_period_end: new Date(Date.now() - 86400000).toISOString(),
        },
        error: null,
      }),
    };

    const mockSupabaseCanceled = {
      from: vi.fn(() => mockQueryObj),
      rpc: vi.fn().mockResolvedValue({
        data: { storage_used_bytes: 0, file_count: 0 },
        error: null,
      }),
    };

    const hasAddon = await hasFilesAddon(mockSupabaseCanceled as any, 'usr-canceled-user');
    expect(hasAddon).toBe(false);

    const quota = await getUserStorageQuota(mockSupabaseCanceled as any, 'usr-canceled-user');
    expect(quota.hasAddon).toBe(false);
    expect(quota.storageLimitBytes).toBe(0);
    expect(quota.remainingBytes).toBe(0);
  });

  // 11. Past-Due Subscription Handling
  it('11. Past-due Files subscription is handled correctly (non-entitled)', async () => {
    const mockQueryObj: any = {
      select: vi.fn(() => mockQueryObj),
      eq: vi.fn(() => mockQueryObj),
      in: vi.fn(() => mockQueryObj),
      order: vi.fn(() => mockQueryObj),
      maybeSingle: vi.fn().mockResolvedValue({
        data: null,
        error: null,
      }),
    };

    const mockSupabasePastDue = {
      from: vi.fn(() => mockQueryObj),
      rpc: vi.fn().mockResolvedValue({
        data: { storage_used_bytes: 0, file_count: 0 },
        error: null,
      }),
    };

    const hasAddon = await hasFilesAddon(mockSupabasePastDue as any, 'usr-pastdue-user');
    expect(hasAddon).toBe(false);
  });


  // 12. Webhook customer.subscription.deleted updates user_addons
  it('12. customer.subscription.deleted marks user_addons as canceled', async () => {
    billingState.userAddons['usr_del_files'] = {
      user_id: 'usr_del',
      addon: 'files',
      status: 'active',
      stripe_subscription_id: 'sub_files_to_delete',
    };

    const eventPayload = {
      id: 'evt_deleted_sub_1',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_files_to_delete',
          customer: 'cus_test_123',
          metadata: { addon: 'files' },
        },
      },
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'valid_sig' },
      body: JSON.stringify(eventPayload),
    });

    const res = await webhookPOST(req);
    expect(res.status).toBe(200);

    expect(billingState.userAddons['usr_del_files'].status).toBe('canceled');
  });

  // 13. Webhook customer.subscription.updated handles status transitions
  it('13. customer.subscription.updated synchronizes renewal and status transitions', async () => {
    billingState.userAddons['usr_renew_files'] = {
      user_id: 'usr_renew',
      addon: 'files',
      status: 'active',
      stripe_subscription_id: 'sub_files_renew',
    };

    const eventPayload = {
      id: 'evt_updated_sub_1',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_files_renew',
          customer: 'cus_test_renew',
          status: 'past_due',
          current_period_start: 1724580000,
          current_period_end: 1727172000,
          cancel_at_period_end: true,
          metadata: { addon: 'files' },
        },
      },
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'valid_sig' },
      body: JSON.stringify(eventPayload),
    });

    const res = await webhookPOST(req);
    expect(res.status).toBe(200);

    const updated = billingState.userAddons['usr_renew_files'];
    expect(updated.status).toBe('past_due');
    expect(updated.cancel_at_period_end).toBe(true);
  });

  // 14. Core Free/Pro Subscriptions are unaffected by Files Add-on Lifecycle
  it('14. Core Free/Pro subscriptions remain completely unaffected by Files add-on lifecycle', async () => {
    // Pro user purchases Files add-on
    billingState.subscriptions['usr_pro_combo'] = {
      user_id: 'usr_pro_combo',
      plan: 'pro',
      status: 'active',
      stripe_customer_id: 'cus_pro_combo',
      stripe_subscription_id: 'sub_core_pro_combo',
    };

    const eventPayload = {
      id: 'evt_files_sub_addon',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: 'usr_pro_combo',
          customer: 'cus_pro_combo',
          subscription: 'sub_files_addon_combo',
          metadata: {
            supabase_user_id: 'usr_pro_combo',
            addon: 'files',
          },
        },
      },
    };

    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'valid_sig' },
      body: JSON.stringify(eventPayload),
    });

    await webhookPOST(req);

    // Verify core subscription is STILL PRO and active
    const coreSub = billingState.subscriptions['usr_pro_combo'];
    expect(coreSub.plan).toBe('pro');
    expect(coreSub.status).toBe('active');
    expect(coreSub.stripe_subscription_id).toBe('sub_core_pro_combo');

    // Verify user_addons holds the files addon
    const addon = billingState.userAddons['usr_pro_combo_files'];
    expect(addon.status).toBe('active');
    expect(addon.stripe_subscription_id).toBe('sub_files_addon_combo');
  });
});
