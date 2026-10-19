-- ==============================================================================
-- MIGRATION: SCOPE DECLINE & REVISION SYSTEM
-- Adds decline tracking columns, extends scope status, creates decline RPC & enables Realtime
-- ==============================================================================

-- 1. Update Projects Check Constraints to allow 'scope_declined'
ALTER TABLE public.projects 
    DROP CONSTRAINT IF EXISTS projects_status_check;

ALTER TABLE public.projects 
    ADD CONSTRAINT projects_status_check 
    CHECK (status IN ('draft', 'pending_approval', 'scope_approved', 'scope_declined', 'completed', 'archived'));

ALTER TABLE public.projects 
    DROP CONSTRAINT IF EXISTS projects_scope_status_check;

ALTER TABLE public.projects 
    ADD CONSTRAINT projects_scope_status_check 
    CHECK (scope_status IN ('pending', 'scope_approved', 'scope_declined'));

-- 2. Add Decline Columns to Projects Table
ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS declined_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS declined_by_name TEXT,
    ADD COLUMN IF NOT EXISTS declined_by_email TEXT,
    ADD COLUMN IF NOT EXISTS decline_reason TEXT;

-- 3. Atomic Public Scope Decline RPC Function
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
    v_effective_email TEXT;
BEGIN
    -- Validate reason is provided
    IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'A reason for declining is required', 'code', 400);
    END IF;

    -- Validate project exists with row-level lock
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Prevent declining an already approved scope
    IF v_project.scope_status = 'scope_approved' THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'This scope has already been approved and cannot be declined',
            'code', 409
        );
    END IF;

    v_effective_name := COALESCE(NULLIF(TRIM(p_client_name), ''), v_project.client_name, 'Client');
    v_effective_email := COALESCE(NULLIF(TRIM(p_client_email), ''), v_project.client_email, '');

    -- Update project status atomically
    UPDATE public.projects
    SET scope_status = 'scope_declined',
        status = 'scope_declined',
        declined_at = v_now,
        declined_by_name = v_effective_name,
        declined_by_email = v_effective_email,
        decline_reason = TRIM(p_reason),
        updated_at = v_now
    WHERE id = v_project.id;

    -- Record in activity_events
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
            'client_email', v_effective_email,
            'declined_at', v_now
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'declined_at', v_now,
        'client_name', v_effective_name,
        'project_id', v_project.id,
        'owner_id', v_project.owner_id,
        'decline_reason', TRIM(p_reason)
    );
END;
$$;

-- Grant execution permissions on decline RPC to anon, authenticated, and service_role
GRANT EXECUTE ON FUNCTION public.decline_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 4. Update get_public_scope_by_token to return decline fields safely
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
    v_result JSONB;
BEGIN
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token;

    IF NOT FOUND THEN
        RETURN NULL;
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
        'additional_rate', v_project.additional_rate,
        'approved_at', v_project.approved_at,
        'approved_by_name', v_project.approved_by_name,
        'declined_at', v_project.declined_at,
        'declined_by_name', v_project.declined_by_name,
        'decline_reason', v_project.decline_reason,
        'deliverables', v_deliverables,
        'included', v_included,
        'excluded', v_excluded
    );

    RETURN v_result;
END;
$$;

-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.get_public_scope_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_public_scope(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 5. Enable Realtime Publications for scoped live updates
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

-- 6. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
