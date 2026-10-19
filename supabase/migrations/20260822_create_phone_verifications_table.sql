-- ==============================================================================
-- MIGRATION: Create public.phone_verifications table with RLS & Schema Reload
-- ==============================================================================

-- 1. Create phone_verifications table
CREATE TABLE IF NOT EXISTS public.phone_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL,
    code_hash TEXT, -- HMAC-SHA256 hash (never plaintext); null if using Twilio Verify service
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'expired', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_phone_verifications_user_id ON public.phone_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_phone_verifications_phone ON public.phone_verifications(phone_number);

-- 3. Enable Row Level Security
ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;

-- 4. Row Level Security Policies
-- Users can only read, create, update, and delete their own verification sessions
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'phone_verifications' 
          AND policyname = 'Users can view own phone verifications'
    ) THEN
        CREATE POLICY "Users can view own phone verifications"
            ON public.phone_verifications FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'phone_verifications' 
          AND policyname = 'Users can insert own phone verifications'
    ) THEN
        CREATE POLICY "Users can insert own phone verifications"
            ON public.phone_verifications FOR INSERT
            TO authenticated
            WITH CHECK (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'phone_verifications' 
          AND policyname = 'Users can update own phone verifications'
    ) THEN
        CREATE POLICY "Users can update own phone verifications"
            ON public.phone_verifications FOR UPDATE
            TO authenticated
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'phone_verifications' 
          AND policyname = 'Users can delete own phone verifications'
    ) THEN
        CREATE POLICY "Users can delete own phone verifications"
            ON public.phone_verifications FOR DELETE
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
END $$;

-- 5. Grant Permissions
GRANT ALL ON public.phone_verifications TO authenticated, service_role;

-- 6. Reload Supabase PostgREST Schema Cache
NOTIFY pgrst, 'reload schema';
