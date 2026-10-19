# InScope — Production SaaS Architecture & Setup Guide

InScope is a production-grade scope-management SaaS tool for freelancers and creative studios. It allows freelancers to define deliverables and boundaries, lock baseline agreements with clients via secure unguessable tokens, and handle out-of-scope requests via formal change requests with live price/timeline recalculations.

---

## 1. Production Architecture Overview

- **Frontend**: Next.js (App Router, TypeScript, React)
- **Database**: Supabase PostgreSQL with strict Row Level Security (RLS) on all private tables
- **Authentication**: Supabase Auth (Email/Password + Google OAuth via `@supabase/ssr`)
- **Payments**: Stripe Billing (Checkout, Customer Portal, Webhooks with signature verification & idempotency)
- **Rate Limiting**: Upstash Redis (`@upstash/ratelimit`, sliding window per IP and authenticated user ID)
- **Background Jobs**: Inngest for asynchronous transactional email delivery and retry policies
- **Transactional Email**: Resend with clean HTML/text templates
- **Server PDF Export**: Server-side PDF generator using `jspdf`
- **Application Monitoring**: Sentry (`@sentry/nextjs`) with automatic secret and PII scrubbing
- **Deployment Target**: Vercel

---

## 2. Environment Variables Architecture

Create a `.env.local` file in the root directory (copied from `.env.example`). Never commit secret keys to version control.

```bash
# ------------------------------------------------------------------------------
# 1. APPLICATION
# ------------------------------------------------------------------------------
NEXT_PUBLIC_APP_URL=http://localhost:3000

# ------------------------------------------------------------------------------
# 2. SUPABASE (PostgreSQL & Auth)
# ------------------------------------------------------------------------------
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# ------------------------------------------------------------------------------
# 3. STRIPE (Billing & Webhooks)
# ------------------------------------------------------------------------------
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRO_PRICE_ID=price_...

# ------------------------------------------------------------------------------
# 4. UPSTASH REDIS (Rate Limiting & Cache)
# ------------------------------------------------------------------------------
UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-redis-token

# ------------------------------------------------------------------------------
# 5. RESEND (Transactional Emails)
# ------------------------------------------------------------------------------
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=InScope <notifications@inscope.app>

# ------------------------------------------------------------------------------
# 6. INNGEST (Background Workers)
# ------------------------------------------------------------------------------
INNGEST_EVENT_KEY=your-inngest-event-key
INNGEST_SIGNING_KEY=your-inngest-signing-key

# ------------------------------------------------------------------------------
# 7. SENTRY (Monitoring)
# ------------------------------------------------------------------------------
NEXT_PUBLIC_SENTRY_DSN=https://your-dsn@sentry.io/project
SENTRY_AUTH_TOKEN=your-sentry-auth-token
```

---

## 3. Database Schema & Supabase Setup

1. Create a project at [supabase.com](https://supabase.com).
2. Navigate to the **SQL Editor** in the Supabase Dashboard.
3. Paste and run the entire contents of [`supabase/schema.sql`](supabase/schema.sql).
4. The script creates:
   - Tables: `profiles`, `projects`, `scope_items`, `scope_exclusions`, `change_requests`, `approvals`, `activity_events`, `subscriptions`, `webhook_events`.
   - Complete indexes on query foreign keys and sort columns.
   - Row Level Security (RLS) enabled on **all** private tables.
   - Triggers for automatic profile creation on user signup.
   - Atomic PostgreSQL Security Definer RPC functions for public client views and approvals:
     - `get_public_scope_by_token(token)`
     - `approve_public_scope(token, name, email)`
     - `get_public_change_request_by_token(token)`
     - `respond_public_change_request(token, action, name, email)`

---

## 4. Third-Party Integrations Setup

### A. Google OAuth via Supabase
1. In the [Google Cloud Console](https://console.cloud.google.com/), create an OAuth 2.0 Client ID for a Web Application.
2. Add Authorized Redirect URI: `https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co/auth/v1/callback`.
3. In the Supabase Dashboard under **Authentication > Providers > Google**, enable Google, and paste your Client ID and Client Secret.

### B. Stripe Setup
1. In the [Stripe Dashboard](https://dashboard.stripe.com/test/products), create a recurring product: **Verqio Pro** ($12 USD/month or $120 USD/year). Copy the `Price ID` to `STRIPE_PRO_PRICE_ID`.
2. Configure Customer Portal under **Settings > Customer Portal** and enable subscription cancellation/updating.
3. For local webhook testing, run the Stripe CLI:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   Copy the output webhook signing secret to `STRIPE_WEBHOOK_SECRET`.

### C. Upstash Redis
1. Create a Redis database at [upstash.com](https://upstash.com).
2. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. Rate limits applied:
   - Public scope view: 60 req/min per IP
   - Scope approval: 10 attempts/10 min per IP
   - Project creation: 20 req/min per user

### D. Inngest Background Workers
1. Start the Inngest local dev server:
   ```bash
   npx inngest-cli@latest dev
   ```
2. Navigate to `http://localhost:8288` to inspect event streams and retry execution logs.

---

## 5. Local Development

```bash
# Install dependencies
npm install

# Run automated tests
npm test

# Start Next.js development server
npm run dev
```

Visit `http://localhost:3000` to interact with InScope.

---

## 6. Testing & Quality Verification

Run the full automated test suite:
```bash
npm test
```

Included tests:
- `tests/rls.test.ts`: Verifies PostgreSQL Row Level Security tenant isolation (User A cannot access or mutate User B data).
- `tests/plan-limits.test.ts`: Verifies Free tier enforcement (3 active projects limit, 3 change requests limit) vs Pro unlimited.
- `tests/public-scope.test.ts`: Verifies unguessable token parameter validation, input sanitization, and SQL injection resistance.
- `tests/stripe-webhook.test.ts`: Verifies webhook idempotency (duplicate events are ignored safely).

---

## 7. Load Testing Plan

Before high-concurrency production deployments:

1. **Target Endpoints**:
   - `GET /scope/[token]` (Public scope read)
   - `POST /api/public/scope/[token]/approve` (Atomic client approval)
   - `GET /dashboard` and `GET /api/projects` (Authenticated project aggregation)
2. **Tools**: Use `k6` or `autocannon` to simulate ramping from 10 to 500 concurrent virtual users.
3. **Validation Thresholds**:
   - 95th percentile response time < 250ms for public scope views.
   - Upstash rate limit triggers HTTP 429 when burst thresholds are exceeded.
   - PostgreSQL connection pool remains stable under read load.
   - Row-level lock (`FOR UPDATE`) in atomic approval RPC functions prevents duplicate records.

---

## 8. Production Checklist

- [x] Supabase PostgreSQL schema and triggers applied
- [x] Row Level Security (RLS) enabled on all private tables
- [x] Cryptographically unguessable share tokens (`sc_...`, `cr_...`)
- [x] Atomic scope and change request approvals with concurrency locking
- [x] Real Stripe Checkout and Customer Portal integration
- [x] Stripe webhook endpoint with signature verification & idempotency log
- [x] Server-side Free vs Pro plan limits enforcement
- [x] Upstash Redis rate limiters on public and mutation endpoints
- [x] Resend transactional emails dispatched via Inngest background jobs
- [x] Real server-side PDF generator (`/api/projects/[id]/pdf`)
- [x] Sentry monitoring with credential scrubbing
- [x] Strict security headers (CSP, X-Frame-Options, HSTS, nosniff)
- [x] Comprehensive automated test suite passing (Vitest)
