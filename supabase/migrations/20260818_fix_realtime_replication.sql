-- ==============================================================================
-- FIX SUPABASE REALTIME REPLICATION & PUBLICATION
-- ==============================================================================

-- 1. Ensure REPLICA IDENTITY FULL is enabled so UPDATE/DELETE payloads contain full row data for filters
ALTER TABLE public.projects REPLICA IDENTITY FULL;
ALTER TABLE public.change_requests REPLICA IDENTITY FULL;
ALTER TABLE public.change_request_negotiations REPLICA IDENTITY FULL;
ALTER TABLE public.activity_events REPLICA IDENTITY FULL;

-- 2. Add change_request_negotiations to supabase_realtime publication if not already present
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
END $$;

-- 3. Ensure get_public_scope_by_token returns id and share_token for Realtime channel identification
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
        'additional_rate', v_project.additional_rate,
        'approved_at', v_project.approved_at,
        'approved_by_name', v_project.approved_by_name,
        'declined_at', v_project.declined_at,
        'declined_by_name', v_project.declined_by_name,
        'decline_reason', v_project.decline_reason,
        'completed_at', v_project.completed_at,
        'deliverables', v_deliverables,
        'included', v_included,
        'excluded', v_excluded
    );

    RETURN v_result;
END;
$$;

-- 4. Ensure record_scope_view uses atomic IF EXISTS for 1-hour view cooldown
CREATE OR REPLACE FUNCTION public.record_scope_view(
    p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_project_id UUID;
BEGIN
    SELECT id INTO v_project_id
    FROM public.projects
    WHERE share_token = p_token;

    IF v_project_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Atomically check if a scope_viewed event was logged in the last 1 hour
    IF EXISTS (
        SELECT 1 FROM public.activity_events
        WHERE project_id = v_project_id
          AND event_type = 'scope_viewed'
          AND created_at > NOW() - INTERVAL '1 hour'
    ) THEN
        RETURN jsonb_build_object('success', true, 'recorded', false, 'message', 'Already recorded recently');
    END IF;

    -- Record single activity event
    INSERT INTO public.activity_events (project_id, event_type, actor_type, metadata)
    VALUES (v_project_id, 'scope_viewed', 'client', jsonb_build_object('timestamp', NOW()));

    RETURN jsonb_build_object('success', true, 'recorded', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_scope_view(TEXT) TO anon, authenticated, service_role;

