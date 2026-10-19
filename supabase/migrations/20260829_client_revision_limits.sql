-- ==============================================================================
-- CLIENT REVISION REQUEST TRACKING & LIMIT ENFORCEMENT
-- ==============================================================================

-- 1. Ensure projects table has revision_rounds and revision_requests_used with constraints
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS revision_rounds INTEGER NOT NULL DEFAULT 2 CHECK (revision_rounds >= 0);

ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS revision_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (revision_requests_used >= 0);

-- 2. Update get_public_scope_by_token to expose revision_requests_used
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

-- 3. Update decline_public_scope with atomic client revision limit enforcement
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

GRANT EXECUTE ON FUNCTION public.get_public_scope_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decline_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
