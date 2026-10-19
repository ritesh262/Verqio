-- ==============================================================================
-- Migration: Dedicated Scope View Tracking Architecture
-- 1. Add scope_viewed_at column to projects
-- 2. Backfill existing first view timestamps from activity_events
-- 3. Purge obsolete scope_viewed telemetry from activity_events
-- 4. Drop old record_scope_view RPC
-- 5. Update get_public_scope_by_token to atomically record scope_viewed_at on first entry
-- ==============================================================================

-- 1. Add dedicated scope_viewed_at column
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS scope_viewed_at TIMESTAMPTZ DEFAULT NULL;

-- 2. Backfill earliest scope view timestamp for existing projects
UPDATE public.projects p
SET scope_viewed_at = sub.first_viewed
FROM (
    SELECT project_id, MIN(created_at) AS first_viewed
    FROM public.activity_events
    WHERE event_type = 'scope_viewed'
    GROUP BY project_id
) sub
WHERE p.id = sub.project_id
  AND p.scope_viewed_at IS NULL;

-- 3. Purge obsolete scope_viewed telemetry from activity_events table
DELETE FROM public.activity_events
WHERE event_type = 'scope_viewed';

-- 4. Drop old record_scope_view RPC
DROP FUNCTION IF EXISTS public.record_scope_view(TEXT);

-- 5. Update get_public_scope_by_token with atomic first-view persistence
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

GRANT EXECUTE ON FUNCTION public.get_public_scope_by_token(TEXT) TO anon, authenticated, service_role;
NOTIFY pgrst, 'reload schema';
