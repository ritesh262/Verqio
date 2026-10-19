-- ==============================================================================
-- INSCOPE POSTGRESQL PRODUCTION SCHEMA
-- Comprehensive schema with Row Level Security (RLS), triggers & atomic RPCs
-- ==============================================================================

-- Enable UUID generation extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. PROFILES TABLE
-- Linked directly to Supabase auth.users
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL UNIQUE,
    phone_number TEXT DEFAULT '',
    phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    phone_verified_at TIMESTAMPTZ,
    avatar_url TEXT,
    currency TEXT NOT NULL DEFAULT 'USD',
    notification_preferences JSONB NOT NULL DEFAULT '{"in_app":{"change_requests":true,"scope_decisions":true,"scope_views":true},"email":{"change_requests":true,"scope_decisions":true,"scope_views":false},"sms":{"change_requests":true,"scope_decisions":true}}'::jsonb,
    brief_token TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. PROJECTS TABLE
-- Freelancer project definitions
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_name TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_email TEXT DEFAULT '',
    description TEXT DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    deadline DATE,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'scope_approved', 'scope_declined', 'completed', 'archived')),
    scope_status TEXT NOT NULL DEFAULT 'pending' CHECK (scope_status IN ('pending', 'scope_approved', 'scope_declined')),
    revision_rounds INTEGER NOT NULL DEFAULT 2 CHECK (revision_rounds >= 0),
    revision_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (revision_requests_used >= 0),
    additional_rate NUMERIC(12, 2) NOT NULL DEFAULT 75.00 CHECK (additional_rate >= 0),
    priority TEXT NOT NULL DEFAULT 'standard' CHECK (priority IN ('standard', 'high', 'urgent')),
    share_token TEXT UNIQUE NOT NULL,
    approved_at TIMESTAMPTZ,
    approved_by_name TEXT,
    approved_by_email TEXT,
    declined_at TIMESTAMPTZ,
    declined_by_name TEXT,
    declined_by_email TEXT,
    decline_reason TEXT,
    completed_at TIMESTAMPTZ,
    scope_viewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 3. SCOPE ITEMS TABLE (Deliverables and Included components)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scope_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('deliverable', 'included')),
    description TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 4. SCOPE EXCLUSIONS TABLE (Explicit boundaries)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scope_exclusions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 5. CHANGE REQUESTS TABLE
-- Formal variations to agreed baseline
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    request_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    additional_price NUMERIC(12, 2) NOT NULL CHECK (additional_price >= 0),
    additional_days INTEGER NOT NULL DEFAULT 0 CHECK (additional_days >= 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_freelancer_review', 'sent', 'client_revision_requested', 'approved', 'declined', 'cancelled')),
    requested_by TEXT NOT NULL DEFAULT 'freelancer' CHECK (requested_by IN ('freelancer', 'client')),
    declined_by TEXT DEFAULT NULL CHECK (declined_by IS NULL OR declined_by IN ('freelancer', 'client')),
    decline_reason TEXT DEFAULT NULL,
    freelancer_message TEXT DEFAULT NULL,
    client_message TEXT DEFAULT NULL,
    share_token TEXT UNIQUE NOT NULL,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_project_request_number UNIQUE (project_id, request_number)
);

-- ------------------------------------------------------------------------------
-- 5B. CHANGE REQUEST NEGOTIATIONS TABLE
-- Chronological turn-by-turn history of proposals, revisions, and decisions
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.change_request_negotiations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    change_request_id UUID NOT NULL REFERENCES public.change_requests(id) ON DELETE CASCADE,
    actor TEXT NOT NULL CHECK (actor IN ('client', 'freelancer')),
    action TEXT NOT NULL CHECK (action IN (
        'client_requested',
        'freelancer_proposed',
        'freelancer_declined',
        'client_revision_requested',
        'freelancer_revised',
        'client_approved',
        'client_declined'
    )),
    proposed_price NUMERIC(12, 2) DEFAULT 0,
    proposed_days INTEGER DEFAULT 0,
    message TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. APPROVALS TABLE
-- Immutable baseline audit records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    approval_type TEXT NOT NULL CHECK (approval_type IN ('scope', 'change_request')),
    reference_id UUID, -- NULL for scope, change_requests.id for change request
    approved_by_name TEXT NOT NULL,
    approved_by_email TEXT DEFAULT '',
    approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB
);

-- ------------------------------------------------------------------------------
-- 7. ACTIVITY EVENTS TABLE
-- Immutable audit log for freelancer projects
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    actor_type TEXT NOT NULL CHECK (actor_type IN ('freelancer', 'client', 'system')),
    actor_id TEXT DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 8. SUBSCRIPTIONS TABLE
-- Stripe subscription state (FREE vs PRO)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
    stripe_customer_id TEXT UNIQUE,
    stripe_subscription_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'free', -- 'free', 'active', 'trialing', 'past_due', 'canceled', 'unpaid'
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
    current_period_end TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 9. WEBHOOK EVENTS TABLE (Idempotency Guard)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id TEXT UNIQUE NOT NULL,
    event_type TEXT NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 10. PROJECT REQUESTS TABLE (Public Intake / Client Request Submissions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL,
    client_phone TEXT DEFAULT NULL,
    whatsapp_number TEXT DEFAULT NULL,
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

-- ==============================================================================
-- INDEXES FOR HIGH-PERFORMANCE QUERYING
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON public.projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_share_token ON public.projects(share_token);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON public.projects(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_scope_items_project_id ON public.scope_items(project_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_scope_exclusions_project_id ON public.scope_exclusions(project_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_change_requests_project_id ON public.change_requests(project_id);
CREATE INDEX IF NOT EXISTS idx_change_requests_share_token ON public.change_requests(share_token);

CREATE INDEX IF NOT EXISTS idx_approvals_project_id ON public.approvals(project_id);
CREATE INDEX IF NOT EXISTS idx_activity_events_project_id ON public.activity_events(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_cust ON public.subscriptions(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_sub ON public.subscriptions(stripe_subscription_id);

CREATE INDEX IF NOT EXISTS idx_webhook_events_event_id ON public.webhook_events(event_id);

CREATE INDEX IF NOT EXISTS idx_project_requests_freelancer_id ON public.project_requests(freelancer_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_id ON public.project_requests(client_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_email ON public.project_requests(client_email);
CREATE INDEX IF NOT EXISTS idx_project_requests_status ON public.project_requests(status);
CREATE INDEX IF NOT EXISTS idx_project_requests_project_id ON public.project_requests(project_id);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

-- Enable RLS on every private table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scope_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scope_exclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Freelancers can manage assigned project requests" ON public.project_requests;
CREATE POLICY "Freelancers can manage assigned project requests"
    ON public.project_requests
    FOR ALL
    TO authenticated
    USING (auth.uid() = freelancer_id)
    WITH CHECK (auth.uid() = freelancer_id);

DROP POLICY IF EXISTS "Clients can view their own project requests" ON public.project_requests;
CREATE POLICY "Clients can view their own project requests"
    ON public.project_requests
    FOR SELECT
    TO authenticated
    USING (auth.uid() = client_id OR auth.jwt() ->> 'email' = client_email);

DROP POLICY IF EXISTS "Public/Clients can create project requests" ON public.project_requests;
CREATE POLICY "Public/Clients can create project requests"
    ON public.project_requests
    FOR INSERT
    TO public
    WITH CHECK (true);

-- 1. Profiles Policies
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Public can resolve active brief tokens" ON public.profiles;
CREATE POLICY "Public can resolve active brief tokens"
    ON public.profiles FOR SELECT
    TO anon, authenticated
    USING (brief_token IS NOT NULL);

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

-- 2. Projects Policies
CREATE POLICY "Users can view own projects"
    ON public.projects FOR SELECT
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can insert own projects"
    ON public.projects FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update own projects"
    ON public.projects FOR UPDATE
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete own projects"
    ON public.projects FOR DELETE
    USING (auth.uid() = owner_id);

-- 3. Scope Items Policies
CREATE POLICY "Users can view scope items for own projects"
    ON public.scope_items FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_items.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can insert scope items for own projects"
    ON public.scope_items FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_items.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can update scope items for own projects"
    ON public.scope_items FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_items.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can delete scope items for own projects"
    ON public.scope_items FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_items.project_id
        AND projects.owner_id = auth.uid()
    ));

-- 4. Scope Exclusions Policies
CREATE POLICY "Users can view scope exclusions for own projects"
    ON public.scope_exclusions FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_exclusions.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can insert scope exclusions for own projects"
    ON public.scope_exclusions FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_exclusions.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can update scope exclusions for own projects"
    ON public.scope_exclusions FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_exclusions.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can delete scope exclusions for own projects"
    ON public.scope_exclusions FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = scope_exclusions.project_id
        AND projects.owner_id = auth.uid()
    ));

-- 5. Change Requests Policies
CREATE POLICY "Users can view change requests for own projects"
    ON public.change_requests FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = change_requests.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can insert change requests for own projects"
    ON public.change_requests FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = change_requests.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can update change requests for own projects"
    ON public.change_requests FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = change_requests.project_id
        AND projects.owner_id = auth.uid()
    ));

CREATE POLICY "Users can delete change requests for own projects"
    ON public.change_requests FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = change_requests.project_id
        AND projects.owner_id = auth.uid()
    ));

-- 6. Approvals Policies (Read-only to owner, written via system/RPC)
CREATE POLICY "Users can view approvals for own projects"
    ON public.approvals FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = approvals.project_id
        AND projects.owner_id = auth.uid()
    ));

-- 7. Activity Events Policies (Read-only to owner, written via system/RPC)
CREATE POLICY "Users can view activity events for own projects"
    ON public.activity_events FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = activity_events.project_id
        AND projects.owner_id = auth.uid()
    ));

-- 8. Subscriptions Policies
CREATE POLICY "Users can view own subscription"
    ON public.subscriptions FOR SELECT
    USING (auth.uid() = user_id);

-- ==============================================================================
-- AUTOMATIC PROFILE & SUBSCRIPTION CREATION ON SIGNUP
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, avatar_url, currency)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.email,
        NEW.raw_user_meta_data->>'avatar_url',
        'USD'
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        updated_at = NOW();

    INSERT INTO public.subscriptions (user_id, status, plan)
    VALUES (NEW.id, 'free', 'free')
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- ATOMIC SECURITY DEFINER RPC FUNCTIONS FOR PUBLIC CLIENTS
-- Public client pages call these functions safely without exposing RLS or tokens
-- ==============================================================================

-- 1. Get Public Scope Document (Exposes NO internal owner_id or secrets)
CREATE OR REPLACE FUNCTION public.get_public_scope_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project RECORD;
    v_freelancer RECORD;
    v_deliverables JSONB;
    v_included JSONB;
    v_excluded JSONB;
    v_approved_changes NUMERIC(12, 2);
    v_scope_viewed_at TIMESTAMPTZ;
    v_result JSONB;
BEGIN
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Record first scope view if never viewed before (atomic one-time transition)
    IF v_project.scope_viewed_at IS NULL THEN
        UPDATE public.projects
        SET scope_viewed_at = NOW()
        WHERE id = v_project.id AND scope_viewed_at IS NULL
        RETURNING scope_viewed_at INTO v_scope_viewed_at;

        IF v_scope_viewed_at IS NULL THEN
            v_scope_viewed_at := NOW();
        END IF;
    ELSE
        v_scope_viewed_at := v_project.scope_viewed_at;
    END IF;

    SELECT full_name, email INTO v_freelancer
    FROM public.profiles
    WHERE id = v_project.owner_id;

    SELECT COALESCE(jsonb_agg(description ORDER BY sort_order), '[]'::jsonb) INTO v_deliverables
    FROM public.scope_items
    WHERE project_id = v_project.id AND type = 'deliverable';

    SELECT COALESCE(jsonb_agg(description ORDER BY sort_order), '[]'::jsonb) INTO v_included
    FROM public.scope_items
    WHERE project_id = v_project.id AND type = 'included';

    SELECT COALESCE(jsonb_agg(description ORDER BY sort_order), '[]'::jsonb) INTO v_excluded
    FROM public.scope_exclusions
    WHERE project_id = v_project.id;

    SELECT COALESCE(SUM(additional_price), 0) INTO v_approved_changes
    FROM public.change_requests
    WHERE project_id = v_project.id AND status = 'approved';

    v_result := jsonb_build_object(
        'id', v_project.id,
        'share_token', v_project.share_token,
        'project_name', v_project.project_name,
        'client_name', v_project.client_name,
        'client_email', v_project.client_email,
        'freelancer_name', COALESCE(v_freelancer.full_name, 'Freelancer'),
        'freelancer_email', COALESCE(v_freelancer.email, ''),
        'currency', v_project.currency,
        'price', v_project.price,
        'approved_changes_total', v_approved_changes,
        'total_value', v_project.price + v_approved_changes,
        'deadline', v_project.deadline,
        'status', v_project.status,
        'scope_status', v_project.scope_status,
        'revision_rounds', v_project.revision_rounds,
        'revision_requests_used', COALESCE(v_project.revision_requests_used, 0),
        'priority', v_project.priority,
        'additional_rate', v_project.additional_rate,
        'approved_at', v_project.approved_at,
        'approved_by_name', v_project.approved_by_name,
        'declined_at', v_project.declined_at,
        'declined_by_name', v_project.declined_by_name,
        'decline_reason', v_project.decline_reason,
        'completed_at', v_project.completed_at,
        'scope_viewed_at', v_scope_viewed_at,
        'deliverables', v_deliverables,
        'included', v_included,
        'excluded', v_excluded
    );

    RETURN v_result;
END;
$$;

-- 2. Atomic Public Scope Decline & Revision Request
CREATE OR REPLACE FUNCTION public.decline_public_scope(
    p_token TEXT,
    p_reason TEXT,
    p_client_name TEXT DEFAULT '',
    p_client_email TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_effective_name TEXT;
    v_new_used INT;
BEGIN
    IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'A reason for requesting revisions is required', 'code', 400);
    END IF;

    -- Row-level lock to prevent race conditions & double-submissions
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    IF v_project.scope_status = 'scope_approved' THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'This scope has already been approved and locked. Additional changes can be submitted as a Change Request.',
            'code', 409
        );
    END IF;

    v_effective_name := COALESCE(NULLIF(TRIM(p_client_name), ''), v_project.client_name, 'Client');

    -- If already in scope_declined, this is a message update before freelancer resends scope
    IF v_project.scope_status = 'scope_declined' THEN
        UPDATE public.projects
        SET decline_reason = TRIM(p_reason),
            declined_by_name = v_effective_name,
            declined_by_email = COALESCE(NULLIF(TRIM(p_client_email), ''), v_project.client_email, ''),
            updated_at = v_now
        WHERE id = v_project.id;

        RETURN jsonb_build_object(
            'success', true,
            'declined_at', v_project.declined_at,
            'client_name', v_effective_name,
            'project_id', v_project.id,
            'owner_id', v_project.owner_id,
            'decline_reason', TRIM(p_reason),
            'revision_requests_used', COALESCE(v_project.revision_requests_used, 0),
            'revision_rounds', COALESCE(v_project.revision_rounds, 2),
            'is_update', true
        );
    END IF;

    -- Enforce Revision Limit: check if used >= allowed
    IF COALESCE(v_project.revision_requests_used, 0) >= COALESCE(v_project.revision_rounds, 2) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Revision limit reached. You''ve used all ' || v_project.revision_rounds || ' included revision requests for this project. Additional changes can be submitted as a Change Request.',
            'code', 400,
            'limit_reached', true,
            'revision_requests_used', v_project.revision_requests_used,
            'revision_rounds', v_project.revision_rounds
        );
    END IF;

    -- Increment revision count atomically
    v_new_used := COALESCE(v_project.revision_requests_used, 0) + 1;

    UPDATE public.projects
    SET scope_status = 'scope_declined',
        status = 'scope_declined',
        revision_requests_used = v_new_used,
        declined_at = v_now,
        declined_by_name = v_effective_name,
        declined_by_email = COALESCE(NULLIF(TRIM(p_client_email), ''), v_project.client_email, ''),
        decline_reason = TRIM(p_reason),
        updated_at = v_now
    WHERE id = v_project.id;

    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata
    ) VALUES (
        v_project.id,
        'scope_declined',
        'client',
        v_effective_name,
        jsonb_build_object(
            'decline_reason', TRIM(p_reason),
            'client_name', v_effective_name,
            'client_email', COALESCE(NULLIF(TRIM(p_client_email), ''), v_project.client_email, ''),
            'declined_at', v_now,
            'revision_number', v_new_used,
            'revision_rounds', v_project.revision_rounds
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'declined_at', v_now,
        'client_name', v_effective_name,
        'project_id', v_project.id,
        'owner_id', v_project.owner_id,
        'decline_reason', TRIM(p_reason),
        'revision_requests_used', v_new_used,
        'revision_rounds', v_project.revision_rounds
    );
END;
$$;

-- 2. Atomic Public Scope Approval
CREATE OR REPLACE FUNCTION public.approve_public_scope(
    p_token TEXT,
    p_client_name TEXT,
    p_client_email TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project RECORD;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    -- Validate project exists
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE; -- Row-level lock to prevent concurrent double approvals

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Confirm scope has not already been approved
    IF v_project.scope_status = 'scope_approved' THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'This scope has already been approved',
            'approved_at', v_project.approved_at,
            'code', 409
        );
    END IF;

    -- Update project status and synchronize confirmed client identity atomically
    UPDATE public.projects
    SET scope_status = 'scope_approved',
        status = 'scope_approved',
        approved_at = v_now,
        approved_by_name = TRIM(p_client_name),
        approved_by_email = TRIM(COALESCE(p_client_email, '')),
        client_name = CASE WHEN TRIM(p_client_name) <> '' THEN TRIM(p_client_name) ELSE client_name END,
        client_email = CASE WHEN TRIM(COALESCE(p_client_email, '')) <> '' THEN TRIM(p_client_email) ELSE client_email END,
        updated_at = v_now
    WHERE id = v_project.id;

    -- Record in approvals table
    INSERT INTO public.approvals (
        project_id,
        approval_type,
        approved_by_name,
        approved_by_email,
        approved_at,
        metadata
    ) VALUES (
        v_project.id,
        'scope',
        p_client_name,
        p_client_email,
        v_now,
        jsonb_build_object('price', v_project.price, 'currency', v_project.currency)
    );

    -- Record in activity_events
    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata
    ) VALUES (
        v_project.id,
        'scope_approved',
        'client',
        p_client_name,
        jsonb_build_object(
            'approved_by_name', p_client_name,
            'approved_by_email', p_client_email,
            'price', v_project.price,
            'currency', v_project.currency
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'approved_at', v_now,
        'client_name', p_client_name,
        'project_id', v_project.id,
        'owner_id', v_project.owner_id
    );
END;
$$;

-- 3. Get Public Change Request Document
CREATE OR REPLACE FUNCTION public.get_public_change_request_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cr RECORD;
    v_project RECORD;
    v_freelancer RECORD;
    v_baseline NUMERIC(12, 2);
    v_prev_approved NUMERIC(12, 2);
BEGIN
    SELECT * INTO v_cr
    FROM public.change_requests
    WHERE share_token = p_token;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT * INTO v_project
    FROM public.projects
    WHERE id = v_cr.project_id;

    SELECT full_name, email INTO v_freelancer
    FROM public.profiles
    WHERE id = v_project.owner_id;

    -- Sum of previously approved changes excluding this one
    SELECT COALESCE(SUM(additional_price), 0) INTO v_prev_approved
    FROM public.change_requests
    WHERE project_id = v_project.id
      AND status = 'approved'
      AND id != v_cr.id;

    v_baseline := v_project.price + v_prev_approved;

    RETURN jsonb_build_object(
        'id', v_cr.id,
        'request_number', v_cr.request_number,
        'title', v_cr.title,
        'description', v_cr.description,
        'additional_price', v_cr.additional_price,
        'additional_days', v_cr.additional_days,
        'status', v_cr.status,
        'approved_at', v_cr.approved_at,
        'project_name', v_project.project_name,
        'client_name', v_project.client_name,
        'freelancer_name', COALESCE(v_freelancer.full_name, 'Freelancer'),
        'currency', v_project.currency,
        'original_price', v_project.price,
        'baseline_price', v_baseline,
        'new_total_price', v_baseline + v_cr.additional_price
    );
END;
$$;

-- 4. Atomic Public Client Change Request Creation (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.create_client_change_request(
    p_token TEXT,
    p_description TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project RECORD;
    v_next_req_number INTEGER;
    v_share_token TEXT;
    v_cr_id UUID;
    v_now TIMESTAMPTZ := NOW();
    v_clean_desc TEXT := TRIM(p_description);
BEGIN
    IF v_clean_desc IS NULL OR LENGTH(v_clean_desc) < 3 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Please provide a valid description (at least 3 characters)', 'code', 400);
    END IF;

    -- Acquire row-level lock on the project matching the share_token
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Check scope approval eligibility
    IF v_project.scope_status != 'scope_approved' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Change requests can only be submitted after the baseline scope is approved.', 'code', 400);
    END IF;

    -- Check completion status
    IF v_project.status = 'completed' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot request changes on a completed project.', 'code', 400);
    END IF;

    -- Calculate next request number for this project
    SELECT COALESCE(MAX(request_number), 0) + 1 INTO v_next_req_number
    FROM public.change_requests
    WHERE project_id = v_project.id;

    -- Generate unique cryptographic token using built-in CSPRNG UUID
    v_share_token := 'cr_' || replace(gen_random_uuid()::text, '-', '');

    -- Insert the Change Request
    INSERT INTO public.change_requests (
        project_id,
        request_number,
        title,
        description,
        additional_price,
        additional_days,
        status,
        requested_by,
        share_token,
        created_at,
        updated_at
    ) VALUES (
        v_project.id,
        v_next_req_number,
        'Change Request #' || v_next_req_number,
        v_clean_desc,
        0,
        0,
        'pending_freelancer_review',
        'client',
        v_share_token,
        v_now,
        v_now
    )
    RETURNING id INTO v_cr_id;

    -- Insert initial negotiation history turn
    INSERT INTO public.change_request_negotiations (
        change_request_id,
        actor,
        action,
        proposed_price,
        proposed_days,
        message,
        created_at
    ) VALUES (
        v_cr_id,
        'client',
        'client_requested',
        0,
        0,
        v_clean_desc,
        v_now
    );

    -- Insert activity event
    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata,
        created_at
    ) VALUES (
        v_project.id,
        'change_request_created',
        'client',
        COALESCE(v_project.client_name, 'Client'),
        jsonb_build_object(
            'request_number', v_next_req_number,
            'requested_by', 'client',
            'title', 'Change Request #' || v_next_req_number,
            'description', v_clean_desc,
            'share_token', v_share_token
        ),
        v_now
    );

    RETURN jsonb_build_object(
        'success', true,
        'change_request_id', v_cr_id,
        'request_number', v_next_req_number,
        'share_token', v_share_token,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'client_name', v_project.client_name,
        'description', v_clean_desc
    );
END;
$$;

-- 5. Atomic Public Change Request Response (Approve / Request Revision / Decline)
-- Full 5-parameter signature with genuine message parameter
CREATE OR REPLACE FUNCTION public.respond_public_change_request(
    p_token TEXT,
    p_action TEXT, -- 'approve', 'request_revision', or 'decline'
    p_client_name TEXT,
    p_client_email TEXT,
    p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_cr RECORD;
    v_project RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_new_status TEXT;
    v_event_type TEXT;
    v_neg_action TEXT;
    v_new_deadline DATE;
    v_clean_msg TEXT := TRIM(COALESCE(p_message, ''));
    v_clean_email TEXT := TRIM(COALESCE(p_client_email, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_client_name, 'Client'));
BEGIN
    IF p_action NOT IN ('approve', 'request_revision', 'decline') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid action. Must be approve, request_revision, or decline.', 'code', 400);
    END IF;

    -- Lock the Change Request
    SELECT * INTO v_cr
    FROM public.change_requests
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Change request not found', 'code', 404);
    END IF;

    IF v_cr.status = 'approved' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This change request has already been approved', 'code', 409);
    END IF;

    IF v_cr.status = 'declined' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This change request has already been declined', 'code', 409);
    END IF;

    -- Lock the Project for atomic update
    SELECT * INTO v_project
    FROM public.projects
    WHERE id = v_cr.project_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Associated project not found', 'code', 404);
    END IF;

    IF p_action = 'approve' THEN
        v_new_status := 'approved';
        v_event_type := 'change_request_approved';
        v_neg_action := 'client_approved';

        -- Update Change Request status
        UPDATE public.change_requests
        SET status = 'approved',
            approved_at = v_now,
            updated_at = v_now
        WHERE id = v_cr.id;

        -- Atomically update project deadline if additional_days > 0 and project has deadline
        IF COALESCE(v_cr.additional_days, 0) > 0 AND v_project.deadline IS NOT NULL THEN
            v_new_deadline := v_project.deadline + v_cr.additional_days;
            UPDATE public.projects
            SET deadline = v_new_deadline,
                updated_at = v_now
            WHERE id = v_project.id;
        ELSE
            v_new_deadline := v_project.deadline;
        END IF;

        -- Record in approvals table with true client email
        INSERT INTO public.approvals (
            project_id,
            approval_type,
            reference_id,
            approved_by_name,
            approved_by_email,
            approved_at,
            metadata
        ) VALUES (
            v_project.id,
            'change_request',
            v_cr.id,
            COALESCE(NULLIF(v_clean_name, ''), 'Client'),
            COALESCE(NULLIF(v_clean_email, ''), v_project.client_email, ''),
            v_now,
            jsonb_build_object(
                'request_number', v_cr.request_number,
                'additional_price', v_cr.additional_price,
                'additional_days', v_cr.additional_days,
                'new_deadline', v_new_deadline,
                'title', v_cr.title
            )
        );
    ELSIF p_action = 'request_revision' THEN
        v_new_status := 'client_revision_requested';
        v_event_type := 'change_request_revision_requested';
        v_neg_action := 'client_revision_requested';
        v_new_deadline := v_project.deadline;

        UPDATE public.change_requests
        SET status = 'client_revision_requested',
            client_message = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;

        UPDATE public.projects
        SET updated_at = v_now
        WHERE id = v_project.id;
    ELSE
        v_new_status := 'declined';
        v_event_type := 'change_request_declined';
        v_neg_action := 'client_declined';
        v_new_deadline := v_project.deadline;

        UPDATE public.change_requests
        SET status = 'declined',
            declined_by = 'client',
            decline_reason = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;

        UPDATE public.projects
        SET updated_at = v_now
        WHERE id = v_project.id;
    END IF;

    -- Record in negotiation history
    INSERT INTO public.change_request_negotiations (
        change_request_id,
        actor,
        action,
        proposed_price,
        proposed_days,
        message,
        created_at
    ) VALUES (
        v_cr.id,
        'client',
        v_neg_action,
        v_cr.additional_price,
        v_cr.additional_days,
        v_clean_msg,
        v_now
    );

    -- Record in activity events
    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata,
        created_at
    ) VALUES (
        v_project.id,
        v_event_type,
        'client',
        COALESCE(NULLIF(v_clean_name, ''), 'Client'),
        jsonb_build_object(
            'request_number', v_cr.request_number,
            'additional_price', v_cr.additional_price,
            'additional_days', v_cr.additional_days,
            'new_deadline', v_new_deadline,
            'status', v_new_status,
            'message', v_clean_msg
        ),
        v_now
    );

    RETURN jsonb_build_object(
        'success', true,
        'status', v_new_status,
        'approved_at', v_now,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'additional_price', v_cr.additional_price,
        'additional_days', v_cr.additional_days,
        'new_deadline', v_new_deadline,
        'request_number', v_cr.request_number
    );
END;
$$;

-- 6. Backward-Compatible 4-argument Wrapper
-- Preserves EXACT live signature and parameter defaults (DEFAULT 'Client', DEFAULT '')
CREATE OR REPLACE FUNCTION public.respond_public_change_request(
    p_token TEXT,
    p_action TEXT,
    p_client_name TEXT DEFAULT 'Client',
    p_client_email TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN public.respond_public_change_request(p_token, p_action, p_client_name, p_client_email, '');
END;
$$;

-- Ensure public RPC for resolving freelancer metadata by active brief_token (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.get_public_brief_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_profile RECORD;
BEGIN
    IF p_token IS NULL OR length(trim(p_token)) < 4 THEN
        RETURN NULL;
    END IF;

    SELECT id, full_name, currency INTO v_profile
    FROM public.profiles
    WHERE brief_token = trim(p_token);

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'freelancer_id', v_profile.id,
        'freelancer_name', COALESCE(NULLIF(trim(v_profile.full_name), ''), 'Freelancer'),
        'currency', COALESCE(v_profile.currency, 'USD')
    );
END;
$$;

-- Ensure public RPC for rotating brief token upon submission (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.rotate_freelancer_brief_token(p_freelancer_id UUID, p_new_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    IF p_freelancer_id IS NULL OR p_new_token IS NULL THEN
        RETURN FALSE;
    END IF;

    UPDATE public.profiles
    SET brief_token = trim(p_new_token),
        updated_at = NOW()
    WHERE id = p_freelancer_id;

    RETURN FOUND;
END;
$$;

-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.decline_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_scope_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_public_scope(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_change_request_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_client_change_request(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_brief_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rotate_freelancer_brief_token(UUID, TEXT) TO anon, authenticated, service_role;

-- Enable Realtime publication & Replica Identity for full update payload delivery
ALTER TABLE public.projects REPLICA IDENTITY FULL;
ALTER TABLE public.change_requests REPLICA IDENTITY FULL;
ALTER TABLE public.change_request_negotiations REPLICA IDENTITY FULL;
ALTER TABLE public.activity_events REPLICA IDENTITY FULL;

DO $$
BEGIN
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.change_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.change_request_negotiations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_events;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.scope_items;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.scope_exclusions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
END $$;

-- Grant SELECT to anon and authenticated for Realtime WAL delivery
GRANT SELECT ON public.projects TO anon, authenticated;
GRANT SELECT ON public.change_requests TO anon, authenticated;
GRANT SELECT ON public.change_request_negotiations TO anon, authenticated;
GRANT SELECT ON public.activity_events TO anon, authenticated;

-- Allow public / anon clients to view shared project realtime events
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'projects' 
          AND policyname = 'Public clients can view projects with share_token'
    ) THEN
        CREATE POLICY "Public clients can view projects with share_token"
            ON public.projects
            FOR SELECT
            TO anon, authenticated
            USING (share_token IS NOT NULL);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'change_requests' 
          AND policyname = 'Public clients can view change requests'
    ) THEN
        CREATE POLICY "Public clients can view change requests"
            ON public.change_requests
            FOR SELECT
            TO anon, authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.projects p
                    WHERE p.id = change_requests.project_id
                      AND p.share_token IS NOT NULL
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'change_request_negotiations' 
          AND policyname = 'Public clients can view change request negotiations'
    ) THEN
        CREATE POLICY "Public clients can view change request negotiations"
            ON public.change_request_negotiations
            FOR SELECT
            TO anon, authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.change_requests cr
                    JOIN public.projects p ON cr.project_id = p.id
                    WHERE cr.id = change_request_negotiations.change_request_id
                      AND p.share_token IS NOT NULL
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'activity_events' 
          AND policyname = 'Public clients can view activity events'
    ) THEN
        CREATE POLICY "Public clients can view activity events"
            ON public.activity_events
            FOR SELECT
            TO anon, authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.projects p
                    WHERE p.id = activity_events.project_id
                      AND p.share_token IS NOT NULL
                )
            );
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 10. SCOPE IMMUTABILITY ENFORCEMENT TRIGGERS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_scope_lock_before_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.scope_status = 'scope_approved' THEN
        IF (NEW.price IS DISTINCT FROM OLD.price OR
            NEW.project_name IS DISTINCT FROM OLD.project_name OR
            NEW.scope_status IS DISTINCT FROM OLD.scope_status OR
            NEW.revision_rounds IS DISTINCT FROM OLD.revision_rounds OR
            NEW.additional_rate IS DISTINCT FROM OLD.additional_rate) THEN
            RAISE EXCEPTION 'This project scope has already been approved and locked. Baseline modifications are not permitted. Please use Change Requests.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_modification ON public.projects;
CREATE TRIGGER trg_prevent_approved_scope_modification
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_lock_before_update();

CREATE OR REPLACE FUNCTION public.check_scope_items_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
BEGIN
    SELECT scope_status INTO v_status
    FROM public.projects
    WHERE id = COALESCE(NEW.project_id, OLD.project_id);

    IF v_status = 'scope_approved' THEN
        RAISE EXCEPTION 'Cannot modify scope items or exclusions for an approved project. Please use Change Requests for additional work.';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_items_modification ON public.scope_items;
CREATE TRIGGER trg_prevent_approved_scope_items_modification
    BEFORE INSERT OR UPDATE OR DELETE ON public.scope_items
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_items_lock();

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_exclusions_modification ON public.scope_exclusions;
CREATE TRIGGER trg_prevent_approved_scope_exclusions_modification
    BEFORE INSERT OR UPDATE OR DELETE ON public.scope_exclusions
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_items_lock();

-- ==============================================================================
-- 11. INSCOPE FILES & ADD-ONS FOUNDATION
-- ==============================================================================

-- 11.1 User Addons (Independent Entitlements)
CREATE TABLE IF NOT EXISTS public.user_addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL,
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

CREATE INDEX IF NOT EXISTS idx_user_addons_user_id ON public.user_addons(user_id);
CREATE INDEX IF NOT EXISTS idx_user_addons_lookup ON public.user_addons(user_id, addon, status);

ALTER TABLE public.user_addons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own addons" ON public.user_addons;
CREATE POLICY "Users can view own addons"
    ON public.user_addons FOR SELECT
    USING (auth.uid() = user_id);

-- 11.2 Attachments (Metadata)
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

CREATE INDEX IF NOT EXISTS idx_attachments_owner_id ON public.attachments(owner_id);
CREATE INDEX IF NOT EXISTS idx_attachments_project_id ON public.attachments(project_id);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON public.attachments(entity_type, entity_id);

ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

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

-- 11.3 Storage Usage RPC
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
-- 15. EXPENSES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (length(trim(category)) > 0),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 16. PROJECT PAYMENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    received_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT NOT NULL DEFAULT 'Project Payment',
    status TEXT NOT NULL DEFAULT 'received' CHECK (status IN (
        'received',
        'pending',
        'partial',
        'overdue'
    )),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_expenses_owner ON public.expenses(owner_id);
CREATE INDEX IF NOT EXISTS idx_expenses_project ON public.expenses(project_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);

CREATE INDEX IF NOT EXISTS idx_payments_owner ON public.project_payments(owner_id);
CREATE INDEX IF NOT EXISTS idx_payments_project ON public.project_payments(project_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.project_payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.project_payments(date);

-- Row Level Security
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own expenses"
    ON public.expenses FOR SELECT
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can insert own expenses"
    ON public.expenses FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update own expenses"
    ON public.expenses FOR UPDATE
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete own expenses"
    ON public.expenses FOR DELETE
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can view own payments"
    ON public.project_payments FOR SELECT
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can insert own payments"
    ON public.project_payments FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update own payments"
    ON public.project_payments FOR UPDATE
    USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete own payments"
    ON public.project_payments FOR DELETE
    USING (auth.uid() = owner_id);

-- ------------------------------------------------------------------------------
-- 15. PROJECT REQUESTS TABLE
-- Client-first project proposals & requirements
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL,
    client_phone TEXT DEFAULT NULL,
    whatsapp_number TEXT DEFAULT NULL,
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

CREATE INDEX IF NOT EXISTS idx_project_requests_freelancer_id ON public.project_requests(freelancer_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_id ON public.project_requests(client_id);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_email ON public.project_requests(client_email);
CREATE INDEX IF NOT EXISTS idx_project_requests_client_phone ON public.project_requests(client_phone);
CREATE INDEX IF NOT EXISTS idx_project_requests_whatsapp_number ON public.project_requests(whatsapp_number);
CREATE INDEX IF NOT EXISTS idx_project_requests_status ON public.project_requests(status);
CREATE INDEX IF NOT EXISTS idx_project_requests_created_at ON public.project_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_requests_project_id ON public.project_requests(project_id);

ALTER TABLE public.project_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Freelancers can manage assigned project requests"
    ON public.project_requests
    FOR ALL
    TO authenticated
    USING (auth.uid() = freelancer_id)
    WITH CHECK (auth.uid() = freelancer_id);

CREATE POLICY "Clients can view their own project requests"
    ON public.project_requests
    FOR SELECT
    TO authenticated
    USING (auth.uid() = client_id OR auth.jwt() ->> 'email' = client_email);

CREATE POLICY "Public/Clients can create project requests"
    ON public.project_requests
    FOR INSERT
    TO public
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 16. ATOMIC CONVERSION OF PROJECT REQUEST TO OFFICIAL PROJECT RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.convert_project_request_to_project(
    p_request_id UUID,
    p_user_id UUID,
    p_name TEXT DEFAULT NULL,
    p_client_name TEXT DEFAULT NULL,
    p_client_email TEXT DEFAULT '',
    p_description TEXT DEFAULT '',
    p_price NUMERIC DEFAULT 0,
    p_currency TEXT DEFAULT 'USD',
    p_deadline DATE DEFAULT NULL,
    p_revision_rounds INT DEFAULT 2,
    p_additional_rate NUMERIC DEFAULT 75,
    p_deliverables JSONB DEFAULT '[]'::jsonb,
    p_included JSONB DEFAULT '[]'::jsonb,
    p_excluded JSONB DEFAULT '[]'::jsonb,
    p_priority TEXT DEFAULT 'standard'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_request RECORD;
    v_project RECORD;
    v_project_id UUID;
    v_share_token TEXT;
    v_item TEXT;
    v_idx INT := 0;
    v_priority TEXT;
BEGIN
    -- Validate priority
    v_priority := lower(trim(COALESCE(p_priority, 'standard')));
    IF v_priority NOT IN ('standard', 'high', 'urgent') THEN
        v_priority := 'standard';
    END IF;

    -- 1. Lock project request with exclusive row-level lock (FOR UPDATE)
    SELECT * INTO v_request
    FROM public.project_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Project request not found',
            'code', 404
        );
    END IF;

    -- 2. Authorization check: freelancer must own this request
    IF v_request.freelancer_id != p_user_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized to convert this project request',
            'code', 403
        );
    END IF;

    -- 3. Idempotency check: If already converted/accepted, return existing official project
    IF (v_request.status IN ('accepted', 'converted')) AND v_request.project_id IS NOT NULL THEN
        SELECT * INTO v_project
        FROM public.projects
        WHERE id = v_request.project_id;

        RETURN jsonb_build_object(
            'success', true,
            'already_converted', true,
            'already_accepted', true,
            'project_id', v_request.project_id,
            'share_token', COALESCE(v_project.share_token, ''),
            'request', row_to_json(v_request)
        );
    END IF;

    -- 4. Generate unique unguessable share token
    v_share_token := 'sc_' || replace(gen_random_uuid()::text, '-', '');

    -- 5. Create official project record
    INSERT INTO public.projects (
        owner_id,
        project_name,
        client_name,
        client_email,
        description,
        price,
        currency,
        deadline,
        status,
        scope_status,
        revision_rounds,
        revision_requests_used,
        additional_rate,
        priority,
        share_token,
        created_at,
        updated_at
    ) VALUES (
        p_user_id,
        COALESCE(NULLIF(trim(p_name), ''), v_request.title, 'Untitled Project'),
        COALESCE(NULLIF(trim(p_client_name), ''), v_request.client_name, 'Client'),
        COALESCE(NULLIF(trim(p_client_email), ''), v_request.client_email, ''),
        COALESCE(NULLIF(trim(p_description), ''), v_request.description, ''),
        GREATEST(COALESCE(p_price, v_request.estimated_budget, 0), 0),
        COALESCE(NULLIF(trim(p_currency), ''), v_request.currency, 'USD'),
        COALESCE(p_deadline, v_request.target_deadline),
        'pending_approval',
        'pending',
        GREATEST(COALESCE(p_revision_rounds, 2), 0),
        0,
        GREATEST(COALESCE(p_additional_rate, 75), 0),
        v_priority,
        v_share_token,
        NOW(),
        NOW()
    )
    RETURNING id INTO v_project_id;

    -- 6. Insert Scope Items (deliverables)
    v_idx := 0;
    IF p_deliverables IS NOT NULL AND jsonb_typeof(p_deliverables) = 'array' AND jsonb_array_length(p_deliverables) > 0 THEN
        FOR v_item IN SELECT jsonb_array_elements_text(p_deliverables)
        LOOP
            IF length(trim(v_item)) > 0 THEN
                INSERT INTO public.scope_items (project_id, type, description, sort_order)
                VALUES (v_project_id, 'deliverable', trim(v_item), v_idx);
                v_idx := v_idx + 1;
            END IF;
        END LOOP;
    ELSIF v_request.deliverables IS NOT NULL AND length(trim(v_request.deliverables)) > 0 THEN
        FOR v_item IN SELECT regexp_split_to_table(v_request.deliverables, '\n+')
        LOOP
            v_item := regexp_replace(v_item, '^[-*•\d.)\s]+', '');
            IF length(trim(v_item)) > 0 THEN
                INSERT INTO public.scope_items (project_id, type, description, sort_order)
                VALUES (v_project_id, 'deliverable', trim(v_item), v_idx);
                v_idx := v_idx + 1;
            END IF;
        END LOOP;
    END IF;

    -- 7. Insert Scope Items (included)
    v_idx := 100;
    IF p_included IS NOT NULL AND jsonb_typeof(p_included) = 'array' AND jsonb_array_length(p_included) > 0 THEN
        FOR v_item IN SELECT jsonb_array_elements_text(p_included)
        LOOP
            IF length(trim(v_item)) > 0 THEN
                INSERT INTO public.scope_items (project_id, type, description, sort_order)
                VALUES (v_project_id, 'included', trim(v_item), v_idx);
                v_idx := v_idx + 1;
            END IF;
        END LOOP;
    ELSE
        INSERT INTO public.scope_items (project_id, type, description, sort_order)
        VALUES 
            (v_project_id, 'included', 'Mobile & desktop responsiveness', 100),
            (v_project_id, 'included', 'Standard quality assurance testing', 101),
            (v_project_id, 'included', COALESCE(p_revision_rounds, 2) || ' rounds of revisions', 102);
    END IF;

    -- 8. Insert Scope Exclusions
    v_idx := 0;
    IF p_excluded IS NOT NULL AND jsonb_typeof(p_excluded) = 'array' AND jsonb_array_length(p_excluded) > 0 THEN
        FOR v_item IN SELECT jsonb_array_elements_text(p_excluded)
        LOOP
            IF length(trim(v_item)) > 0 THEN
                INSERT INTO public.scope_exclusions (project_id, description, sort_order)
                VALUES (v_project_id, trim(v_item), v_idx);
                v_idx := v_idx + 1;
            END IF;
        END LOOP;
    ELSE
        INSERT INTO public.scope_exclusions (project_id, description, sort_order)
        VALUES 
            (v_project_id, 'Content copywriting and translation', 0),
            (v_project_id, 'Third-party API / hosting licensing costs', 1),
            (v_project_id, 'Additional scope changes outside this agreement', 2);
    END IF;

    -- 9. Update Project Request: Set status to accepted and link project_id permanently
    UPDATE public.project_requests
    SET status = 'accepted',
        project_id = v_project_id,
        updated_at = NOW()
    WHERE id = p_request_id;

    -- 10. Record Activity Events atomically
    INSERT INTO public.activity_events (project_id, event_type, actor_type, actor_id, metadata, created_at)
    VALUES 
        (
            v_project_id,
            'project_created',
            'freelancer',
            p_user_id::text,
            jsonb_build_object(
                'client_name', COALESCE(NULLIF(trim(p_client_name), ''), v_request.client_name),
                'price', GREATEST(COALESCE(p_price, v_request.estimated_budget, 0), 0),
                'currency', COALESCE(NULLIF(trim(p_currency), ''), v_request.currency, 'USD'),
                'from_request_id', p_request_id
            ),
            NOW()
        ),
        (
            v_project_id,
            'project_request_accepted',
            'freelancer',
            p_user_id::text,
            jsonb_build_object(
                'request_id', p_request_id,
                'title', v_request.title,
                'client_name', v_request.client_name,
                'client_email', v_request.client_email
            ),
            NOW()
        );

    -- 11. Retrieve refreshed request record
    SELECT * INTO v_request
    FROM public.project_requests
    WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success', true,
        'project_id', v_project_id,
        'share_token', v_share_token,
        'request', row_to_json(v_request)
    );
END;
$$;

-- Explicitly secure execution privileges for SECURITY DEFINER RPC
REVOKE EXECUTE ON FUNCTION public.convert_project_request_to_project FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_project_request_to_project TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_project_request_to_project TO service_role;


