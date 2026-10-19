-- ==============================================================================
-- VERQIO CLIENT-FIRST PROJECT REQUESTS SCHEMA & RLS MIGRATION
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.project_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    deliverables TEXT DEFAULT '',
    target_deadline DATE,
    estimated_budget NUMERIC(12, 2) CHECK (estimated_budget IS NULL OR estimated_budget >= 0),
    currency TEXT NOT NULL DEFAULT 'USD',
    additional_requirements TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'clarification_requested', 'accepted', 'declined', 'converted')),
    clarification_message TEXT DEFAULT NULL,
    client_response TEXT DEFAULT NULL,
    decline_reason TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_project_requests_freelancer_id ON public.project_requests(freelancer_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_id ON public.project_requests(client_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_email ON public.project_requests(client_email);
CREATE INDEX IF NOT EXISTS idx_project_requests_status ON public.project_requests(status);
CREATE INDEX IF NOT EXISTS idx_project_requests_created_at ON public.project_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_requests_project_id ON public.project_requests(project_id);

-- Enable Row Level Security
ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Freelancers can view and manage requests assigned to them
CREATE POLICY "Freelancers can manage assigned project requests"
    ON public.project_requests
    FOR ALL
    TO authenticated
    USING (auth.uid() = freelancer_id)
    WITH CHECK (auth.uid() = freelancer_id);

-- RLS Policy: Clients can view requests they created (by auth uid or client_email)
CREATE POLICY "Clients can view their own project requests"
    ON public.project_requests
    FOR SELECT
    TO authenticated
    USING (auth.uid() = client_id OR auth.jwt() ->> 'email' = client_email);

-- RLS Policy: Anyone (including public guest clients) can insert a project request
CREATE POLICY "Public/Clients can create project requests"
    ON public.project_requests
    FOR INSERT
    TO public
    WITH CHECK (true);
