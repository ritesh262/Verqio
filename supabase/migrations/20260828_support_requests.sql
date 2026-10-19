-- ==============================================================================
-- VERQIO: SUPPORT SYSTEM (SUPPORT REQUESTS TABLE & ROW LEVEL SECURITY)
-- ==============================================================================

-- 1. SUPPORT REQUESTS TABLE
CREATE TABLE IF NOT EXISTS public.support_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
    email TEXT NOT NULL,
    issue_type TEXT NOT NULL CHECK (length(trim(issue_type)) > 0),
    subject TEXT NOT NULL CHECK (length(trim(subject)) >= 3),
    message TEXT NOT NULL CHECK (length(trim(message)) >= 10),
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'urgent')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_support_requests_user ON public.support_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_support_requests_project ON public.support_requests(project_id);
CREATE INDEX IF NOT EXISTS idx_support_requests_status ON public.support_requests(status);
CREATE INDEX IF NOT EXISTS idx_support_requests_created_at ON public.support_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_requests_email_dedup ON public.support_requests(email, created_at DESC);

-- 3. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;

-- Authenticated users can view ONLY their own support requests
DROP POLICY IF EXISTS "Users can view own support requests" ON public.support_requests;
CREATE POLICY "Users can view own support requests"
    ON public.support_requests FOR SELECT
    TO authenticated
    USING (auth.uid() IS NOT NULL AND auth.uid() = user_id);

-- Authenticated users can insert their own support requests
DROP POLICY IF EXISTS "Users can insert own support requests" ON public.support_requests;
CREATE POLICY "Users can insert own support requests"
    ON public.support_requests FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

-- Note: Anonymous users have ZERO SELECT or UPDATE access on support_requests.
-- Public anonymous submissions are handled exclusively through the secure server-side API.
