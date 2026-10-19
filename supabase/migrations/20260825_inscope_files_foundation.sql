-- ==============================================================================
-- INSCOPE FILES: STEP 2 FOUNDATION MIGRATION
-- Adds user_addons table, attachments metadata table, storage usage RPC,
-- and private inscope-files storage bucket configuration with strict RLS.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. USER ADDONS TABLE (Independent Add-on Entitlements)
-- Note: subscriptions table is NOT modified and remains exclusively for Free vs Pro.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL, -- e.g. 'files'
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'incomplete', 'unpaid')),
    stripe_subscription_id TEXT,
    stripe_customer_id TEXT,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_addons_user_addon UNIQUE (user_id, addon)
);

-- Indexes for user_addons
CREATE INDEX IF NOT EXISTS idx_user_addons_user_id ON public.user_addons(user_id);
CREATE INDEX IF NOT EXISTS idx_user_addons_lookup ON public.user_addons(user_id, addon, status);

-- Enable RLS on user_addons
ALTER TABLE public.user_addons ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Authenticated users can view their own add-ons
DROP POLICY IF EXISTS "Users can view own addons" ON public.user_addons;
CREATE POLICY "Users can view own addons"
    ON public.user_addons FOR SELECT
    USING (auth.uid() = user_id);

-- Note: INSERT, UPDATE, DELETE on user_addons are restricted to backend / service_role.


-- ------------------------------------------------------------------------------
-- 2. ATTACHMENTS TABLE (File Metadata & Project Association)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('scope', 'change_request', 'activity', 'general')),
    entity_id UUID,
    storage_path TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    mime_type TEXT NOT NULL,
    uploaded_by_type TEXT NOT NULL CHECK (uploaded_by_type IN ('freelancer', 'client')),
    uploaded_by_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for attachments
CREATE INDEX IF NOT EXISTS idx_attachments_owner_id ON public.attachments(owner_id);
CREATE INDEX IF NOT EXISTS idx_attachments_project_id ON public.attachments(project_id);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON public.attachments(entity_type, entity_id);

-- Enable RLS on attachments
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Freelancers must only access attachments belonging to their own account
DROP POLICY IF EXISTS "Freelancers can view own attachments" ON public.attachments;
CREATE POLICY "Freelancers can view own attachments"
    ON public.attachments FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Freelancers can insert own attachments" ON public.attachments;
CREATE POLICY "Freelancers can insert own attachments"
    ON public.attachments FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Freelancers can update own attachments" ON public.attachments;
CREATE POLICY "Freelancers can update own attachments"
    ON public.attachments FOR UPDATE
    USING (auth.uid() = owner_id)
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Freelancers can delete own attachments" ON public.attachments;
CREATE POLICY "Freelancers can delete own attachments"
    ON public.attachments FOR DELETE
    USING (auth.uid() = owner_id);


-- ------------------------------------------------------------------------------
-- 3. STORAGE USAGE RPC (Aggregated Usage & Strict Account Isolation)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_account_storage_usage(p_owner_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_is_service_role BOOLEAN := COALESCE((auth.jwt()->>'role' = 'service_role'), false);
    v_total_bytes BIGINT;
    v_file_count BIGINT;
BEGIN
    -- Security guard: Prevent users from inspecting other accounts' storage
    IF NOT v_is_service_role AND (v_caller_id IS NULL OR v_caller_id <> p_owner_id) THEN
        RAISE EXCEPTION 'Access denied: Cannot query storage usage for another account';
    END IF;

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

GRANT EXECUTE ON FUNCTION public.get_account_storage_usage(UUID) TO authenticated, service_role;


-- ------------------------------------------------------------------------------
-- 4. PRIVATE SUPABASE STORAGE BUCKET (inscope-files)
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'inscope-files',
    'inscope-files',
    false,
    26214400, -- 25 MB max per file
    ARRAY[
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/svg+xml',
        'application/zip',
        'application/x-zip-compressed',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 26214400,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage object policies for inscope-files bucket:
-- Path convention: <owner_id>/<project_id>/<attachment_id>/<filename>
DROP POLICY IF EXISTS "Freelancers can view own storage objects" ON storage.objects;
CREATE POLICY "Freelancers can view own storage objects"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'inscope-files'
        AND (auth.uid())::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "Freelancers can upload own storage objects" ON storage.objects;
CREATE POLICY "Freelancers can upload own storage objects"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'inscope-files'
        AND (auth.uid())::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "Freelancers can update own storage objects" ON storage.objects;
CREATE POLICY "Freelancers can update own storage objects"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'inscope-files'
        AND (auth.uid())::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "Freelancers can delete own storage objects" ON storage.objects;
CREATE POLICY "Freelancers can delete own storage objects"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'inscope-files'
        AND (auth.uid())::text = (storage.foldername(name))[1]
    );

NOTIFY pgrst, 'reload schema';
