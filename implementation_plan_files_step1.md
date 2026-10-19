# InScope Files — Step 1: Architecture & Supabase Audit

> **Status:** AUDIT COMPLETE (STEP 1 ONLY — No code/database modifications made)  
> **Add-on Scope:** InScope Files Paid Add-on (₹149/mo, 5 GB storage per account, 25 MB max per file, available to Free & Pro users)

---

## 1. Current Supabase Architecture

### Client Configuration
- **Browser Client** (`lib/supabase/client.ts`): Uses `@supabase/ssr` `createBrowserClient` with public URL and anon key.
- **Server Client** (`lib/supabase/server.ts`): Uses `@supabase/ssr` `createServerClient` with Next.js cookie store for authenticated server routes and server components.
- **Admin Client** (`lib/supabase/admin.ts`): Uses `@supabase/supabase-js` with `SUPABASE_SERVICE_ROLE_KEY` exclusively on backend server environments (webhooks, notifications, background jobs).
- **Session Middleware** (`lib/supabase/middleware.ts`): Guards authenticated paths (`/dashboard`, `/projects`, `/settings`, `/billing`, `/account`).

### Database Schema & Relational Structure
```
auth.users (Supabase Auth)
  ├── public.profiles (1:1, user settings, phone verification, notification prefs)
  ├── public.subscriptions (1:1, stripe_customer_id, plan: 'free'|'pro', status)
  ├── public.user_addons (1:N, user_id, addon: 'files', status, stripe_subscription_id, billing periods)
  └── public.projects (1:N via owner_id, project_name, share_token, scope_status, status)
        ├── public.scope_items (1:N, type: 'deliverable'|'included', sort_order)
        ├── public.scope_exclusions (1:N, description, sort_order)
        ├── public.change_requests (1:N, request_number, share_token, status, additional_price)
        │     └── public.change_request_negotiations (1:N, turn history)
        ├── public.approvals (1:N, type: 'scope'|'change_request', audit trail)
        └── public.activity_events (1:N, audit event logs)
```

### Existing RLS & RPC Setup
- All private tables have strict Row Level Security (RLS) enabled requiring `auth.uid() = owner_id` or `auth.uid() = id` or `auth.uid() = user_id`.
- Unauthenticated client workspace interactions operate securely through `SECURITY DEFINER` atomic PostgreSQL RPC functions (`get_public_scope_by_token`, `approve_public_scope`, `decline_public_scope`, `get_public_change_request_by_token`, `create_client_change_request`) that authenticate strictly by `share_token`.

### Existing Storage Buckets & Code
- **Storage Status**: Currently **zero** Supabase Storage buckets, **zero** storage RLS policies, and **zero** file upload code exist in the repository.

---

## 2. Current Plan & Add-on Entitlement Architecture

### Entitlement Separation Concept
- **`subscriptions` Table**: Strictly manages the core Free vs Pro InScope workspace plan (active project limits, CR caps).
- **`user_addons` Table**: Handles independent, modular add-on entitlements (such as InScope Files `addon = 'files'`).
- InScope Files is a paid add-on (₹149/mo, 5 GB storage, 25 MB max per file) available to **both Free and Pro users**.
- **Crucial Architectural Rule**: NO Files-specific columns (`has_files_addon`, `files_addon_subscription_id`, `files_addon_period_end`) will be added to `subscriptions`. All add-on lifecycle and entitlement data will reside exclusively in `user_addons`.

### Planned `user_addons` Schema (To be migrated in Step 2)
```sql
CREATE TABLE IF NOT EXISTS public.user_addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL, -- e.g. 'files'
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'trialing', 'past_due', 'canceled', 'incomplete', 'unpaid'
    stripe_subscription_id TEXT, -- Stripe subscription ID or subscription item ID for add-on
    stripe_customer_id TEXT,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_addons_user_addon UNIQUE (user_id, addon)
);

CREATE INDEX idx_user_addons_user_id ON public.user_addons(user_id);
CREATE INDEX idx_user_addons_lookup ON public.user_addons(user_id, addon, status);
```

### Entitlement Helpers (Step 2)
- In `lib/limits.ts` and `lib/storage/quota.ts`:
  ```typescript
  export async function hasFilesAddon(supabase: SupabaseClient, userId: string): Promise<boolean> {
    const { data } = await supabase
      .from('user_addons')
      .select('status, current_period_end')
      .eq('user_id', userId)
      .eq('addon', 'files')
      .in('status', ['active', 'trialing'])
      .maybeSingle();

    if (!data) return false;
    if (data.current_period_end && new Date(data.current_period_end) < new Date()) {
      return false;
    }
    return true;
  }

  export async function getUserStorageQuota(supabase: SupabaseClient, userId: string): Promise<{
    hasAddon: boolean;
    storageLimitBytes: number; // 5 GB = 5,368,709,120 bytes (0 if no addon)
    maxFileSizeBytes: number;  // 25 MB = 26,214,400 bytes
    storageUsedBytes: number;
    fileCount: number;
    usagePercentage: number;
  }>
  ```

---

## 3. Project Ownership & Access Model

| Entity | Primary ID | Owner / Freelancer Identification | Client Identification & Authorization |
| :--- | :--- | :--- | :--- |
| **Account / Freelancer** | `profiles.id` / `auth.users.id` (UUID) | `auth.uid()` from Supabase session | N/A |
| **Project** | `projects.id` (UUID) | `projects.owner_id = auth.uid()` | `projects.share_token` (Cryptographic unguessable token) |
| **Change Request** | `change_requests.id` (UUID) | Inherited from `project.owner_id` | `change_requests.share_token` or `project.share_token` |
| **Scope Baseline** | `projects.id` / `scope_items` | `projects.owner_id` | `projects.share_token` |
| **Activity Log** | `activity_events.id` (UUID) | `projects.owner_id` | Read-only access filtered by `project.share_token` |

### Key Authorization Takeaways for Attachments
1. **Quota Owner**: Every attachment belongs to the freelancer's account (`owner_id = projects.owner_id`).
2. **Freelancer Authorization**: Validated via Supabase session (`auth.uid() === project.owner_id`).
3. **Client Authorization**: Validated via `share_token` matching `projects.share_token` (or `change_requests.share_token`).

---

## 4. Existing File / Attachment Functionality Audit

- Exhaustive grep search across entire codebase for `attachment`, `attachments`, `upload`, `bucket`, `storage`, `signedUrl`, `getPublicUrl`, `createSignedUrl`:
  - **Results**: 0 existing storage implementations.
  - **Conclusion**: Clean slate. No legacy file handlers or conflicting patterns need refactoring.

---

## 5. Recommended Attachment Data Model

### Table: `public.attachments`
```sql
CREATE TABLE IF NOT EXISTS public.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('scope', 'change_request', 'activity', 'general')),
    entity_id UUID, -- NULL if scope/general, change_requests.id if CR, activity_events.id if activity
    storage_path TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    mime_type TEXT NOT NULL,
    uploaded_by_type TEXT NOT NULL CHECK (uploaded_by_type IN ('freelancer', 'client')),
    uploaded_by_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attachments_owner_id ON public.attachments(owner_id);
CREATE INDEX idx_attachments_project_id ON public.attachments(project_id);
CREATE INDEX idx_attachments_entity ON public.attachments(entity_type, entity_id);
```

### Storage Aggregation RPC Function
```sql
CREATE OR REPLACE FUNCTION public.get_account_storage_usage(p_owner_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_total_bytes BIGINT;
    v_file_count BIGINT;
BEGIN
    SELECT 
        COALESCE(SUM(file_size), 0),
        COUNT(*)
    INTO v_total_bytes, v_file_count
    FROM public.attachments
    WHERE owner_id = p_owner_id;

    RETURN jsonb_build_object(
        'storage_used_bytes', v_total_bytes,
        'file_count', v_file_count
    );
END;
$$;
```

---

## 6. Recommended Supabase Storage Structure

### Private Storage Bucket
- **Bucket ID**: `inscope-files` (or `project-files`)
- **Public**: `false` (Strictly private; direct public URL generation disabled).

### Folder Hierarchy Convention
```
inscope-files/
  └── <owner_id>/
        └── <project_id>/
              └── <attachment_id>/
                    └── <sanitized_filename>
```
- **Benefits**:
  - `owner_id` root allows single-prefix storage calculations and account deletion cleanup.
  - `project_id` nesting allows cascading deletions when a project is deleted.
  - `attachment_id` prevents naming collisions and eliminates guessable paths.

### Access & Delivery Mechanism
- **Downloads**: Private time-limited Signed URLs generated on-demand (`createSignedUrl(storage_path, 300)` — 5 minute TTL).
- **Uploads**: Pre-authenticated signed upload URLs or streaming endpoint validating MIME type, size <= 25 MB, and remaining quota < 5 GB.

---

## 7. Recommended RLS & Security Approach

1. **Storage Object RLS**:
   - `storage.objects` policies enforce that only the matching `owner_id` can read/delete files directly through Supabase Auth.
2. **Client Workspace Protection (Zero Cross-Tenant Leakage)**:
   - Clients have NO direct Supabase Auth session.
   - Client download requests pass through `/api/public/scope/[token]/attachments/[attachmentId]/download`.
   - The API verifies:
     `SELECT a.* FROM attachments a JOIN projects p ON a.project_id = p.id WHERE p.share_token = token AND a.id = attachmentId`
   - Only when this query returns a valid record does the server generate a short-lived (60s) signed download URL.
   - Client A cannot access Client B's files even with known file IDs, because the token check fails.
3. **Cross-Freelancer Isolation**:
   - Freelancers querying `/api/projects/[id]/attachments` are authenticated by session and verified against `projects.owner_id = auth.uid()`.

---

## 8. Storage Economics & Limits

| Metric | Target Limit | Enforcement Layer |
| :--- | :--- | :--- |
| **Storage per Account** | 5 GB (5,368,709,120 bytes) | Database quota check before issuing upload ticket |
| **Max Size per File** | 25 MB (26,214,400 bytes) | Client-side validation + API pre-upload check + Storage bucket limit |
| **Allowed File Types** | PDF, PNG, JPG/JPEG, WEBP, SVG, ZIP, DOCX, XLSX, TXT | MIME-type whitelist validation |
| **Signed URL Expiry** | 60 seconds (client workspace) / 300 seconds (dashboard) | Prevents hotlinking or persistent leaked URLs |

---

## 9. Recommended API Structure

```
Freelancer Dashboard APIs:
  GET    /api/projects/[id]/attachments                -> List project attachments & storage status
  POST   /api/projects/[id]/attachments/upload-ticket   -> Check quota & get presigned upload URL
  POST   /api/projects/[id]/attachments/confirm         -> Record completed attachment in DB
  GET    /api/projects/[id]/attachments/[id]/download   -> Get short-lived signed download URL
  DELETE /api/projects/[id]/attachments/[id]            -> Delete file from storage and database
  GET    /api/account/storage                          -> Total storage used, quota %, add-on status

Client Workspace Public APIs:
  GET    /api/public/scope/[token]/attachments         -> List visible attachments for scope/CR
  POST   /api/public/scope/[token]/attachments/upload  -> Upload attachment for client CR proposal
  GET    /api/public/scope/[token]/attachments/[id]/download -> Get short-lived signed download URL
```

---

## 10. Risks & Considerations

1. **Orphaned Storage Garbage Collection**: If an upload starts but fails or isn't confirmed in the database, storage can accumulate unused bytes. *Mitigation:* Two-step upload ticket + confirmation pattern, with scheduled background cleanup of unconfirmed objects.
2. **Serverless Payload Limits**: Next.js App Router API routes on serverless hosts have request body limits (typically 4.5MB–10MB). Uploading a 25MB file through Next.js serverless proxy will fail. *Mitigation:* Generate Supabase presigned upload URLs (`createSignedUploadUrl`) so the browser uploads directly to Supabase Storage.
3. **Realtime Sync**: When an attachment is added to a Scope or Change Request, broadcast an update via existing `lib/realtime/sync.ts` so both Freelancer Dashboard and Client Workspace update instantly.

---

## 11. STEP 2 Recommendation: Dedicated Add-on Foundation

When approved to begin **STEP 2**, we will implement the foundational backend and entitlement layer according to the clean add-on architecture:

1. **Database Migration Plan (SQL scripts prepared in codebase, to be applied with approval)**:
   - **`public.user_addons` Table**:
     - Columns: `id UUID`, `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`, `addon TEXT NOT NULL` (e.g. `'files'`), `status TEXT NOT NULL DEFAULT 'active'`, `stripe_subscription_id TEXT`, `stripe_customer_id TEXT`, `current_period_start TIMESTAMPTZ`, `current_period_end TIMESTAMPTZ`, `cancel_at_period_end BOOLEAN DEFAULT FALSE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
     - Unique constraint on `(user_id, addon)`.
     - Strict RLS policies: Users can SELECT their own add-ons (`auth.uid() = user_id`); INSERT/UPDATE/DELETE restricted to service role.
   - **`public.attachments` Table**:
     - Columns: `id`, `owner_id REFERENCES auth.users(id)`, `project_id REFERENCES projects(id)`, `entity_type`, `entity_id`, `storage_path`, `file_name`, `file_size`, `mime_type`, `uploaded_by_type`, `uploaded_by_name`, timestamps.
     - Indexes and RLS policies for project owner isolation.
   - **`get_account_storage_usage` RPC**:
     - Computes aggregated used bytes and file count for a given `owner_id`.
   - **Zero Changes to `subscriptions`**:
     - `subscriptions` remains solely responsible for core Free vs Pro tier plans.

2. **Add-on Entitlement & Quota Logic (`lib/storage/quota.ts` & `lib/limits.ts`)**:
   - `hasFilesAddon(supabase, userId)`: Evaluates whether `user_addons` contains an active/trialing entitlement for `'files'` within valid billing period.
   - `getUserStorageQuota(supabase, userId)`: Resolves effective storage limits (0 bytes without add-on; 5 GB / 5,368,709,120 bytes with add-on) and calculates remaining capacity.

3. **Storage Helper Library (`lib/storage/`)**:
   - File validation (MIME types, extensions, size limit max 25 MB).
   - Direct Supabase Storage signed upload ticket generation & signed download URL issuance with proper TTLs.

4. **Unit Tests**:
   - Comprehensive test suite in `tests/storage-quota-addons.test.ts` validating:
     - Free user without files add-on -> storage upload blocked.
     - Free user with active files add-on -> 5 GB quota allowed.
     - Pro user with active files add-on -> 5 GB quota allowed.
     - Expired or canceled add-on -> storage upload blocked.
     - Max file size (25 MB) and MIME whitelist rejection.
