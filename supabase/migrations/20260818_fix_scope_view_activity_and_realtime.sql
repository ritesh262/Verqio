-- ==============================================================================
-- INScope Migration: Decouple Scope View Logging & Prevent Activity Duplicate Spam
-- ==============================================================================

-- 1. Re-declare get_public_scope_by_token as pure read-only without activity INSERT
CREATE OR REPLACE FUNCTION public.get_public_scope_by_token(
    p_token TEXT
)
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
    v_approved_changes NUMERIC;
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

-- 2. Idempotent record_scope_view with 1-hour cooldown
CREATE OR REPLACE FUNCTION public.record_scope_view(
    p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project RECORD;
    v_recent_view RECORD;
BEGIN
    SELECT id INTO v_project
    FROM public.projects
    WHERE share_token = p_token;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Check if a scope_viewed event was logged in the last 1 hour
    SELECT id INTO v_recent_view
    FROM public.activity_events
    WHERE project_id = v_project.id
      AND event_type = 'scope_viewed'
      AND created_at > NOW() - INTERVAL '1 hour'
    LIMIT 1;

    IF v_recent_view IS NOT NULL THEN
        RETURN jsonb_build_object('success', true, 'recorded', false, 'message', 'Already recorded recently');
    END IF;

    -- Record in activity_events
    INSERT INTO public.activity_events (project_id, event_type, actor_type, metadata)
    VALUES (v_project.id, 'scope_viewed', 'client', jsonb_build_object('timestamp', NOW()));

    RETURN jsonb_build_object('success', true, 'recorded', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_scope_by_token(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_scope_view(TEXT) TO anon, authenticated, service_role;
