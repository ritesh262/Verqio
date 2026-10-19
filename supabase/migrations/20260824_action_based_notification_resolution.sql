-- ==============================================================================
-- ACTION-BASED NOTIFICATION RESOLUTION ARCHITECTURE
-- Real-time automatic resolution of actionable notifications on business events
-- ==============================================================================

-- 1. Create atomic helper RPC function for resolving notifications linked to entities
CREATE OR REPLACE FUNCTION public.resolve_action_notifications(
    p_project_id UUID DEFAULT NULL,
    p_event_type TEXT DEFAULT NULL,
    p_request_number INTEGER DEFAULT NULL,
    p_event_ids UUID[] DEFAULT NULL,
    p_reason TEXT DEFAULT 'handled'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_count INTEGER := 0;
    v_now_iso TEXT := to_jsonb(NOW()::TEXT);
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Case 1: Resolve by explicit event IDs
    IF p_event_ids IS NOT NULL AND array_length(p_event_ids, 1) > 0 THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(ae.metadata, '{resolved}', 'true'::jsonb),
                        '{resolved_at}',
                        to_jsonb(NOW()::TEXT)
                    ),
                    '{resolved_reason}',
                    to_jsonb(p_reason)
                ),
                '{read}',
                'true'::jsonb
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND ae.id = ANY(p_event_ids)
              AND (ae.metadata->>'resolved' IS NULL OR ae.metadata->>'resolved' = 'false')
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;

    -- Case 2: Resolve by Change Request on a project
    ELSIF p_project_id IS NOT NULL AND p_request_number IS NOT NULL THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(ae.metadata, '{resolved}', 'true'::jsonb),
                        '{resolved_at}',
                        to_jsonb(NOW()::TEXT)
                    ),
                    '{resolved_reason}',
                    to_jsonb(p_reason)
                ),
                '{read}',
                'true'::jsonb
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND ae.project_id = p_project_id
              AND ae.event_type IN ('change_request_created', 'change_request_revision_requested', 'change_request_approved', 'change_request_declined')
              AND (ae.metadata->>'request_number')::INTEGER = p_request_number
              AND (ae.metadata->>'resolved' IS NULL OR ae.metadata->>'resolved' = 'false')
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;

    -- Case 3: Resolve by Scope event on a project
    ELSIF p_project_id IS NOT NULL AND p_event_type = 'scope' THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(ae.metadata, '{resolved}', 'true'::jsonb),
                        '{resolved_at}',
                        to_jsonb(NOW()::TEXT)
                    ),
                    '{resolved_reason}',
                    to_jsonb(p_reason)
                ),
                '{read}',
                'true'::jsonb
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND ae.project_id = p_project_id
              AND ae.event_type IN ('scope_declined', 'scope_viewed')
              AND (ae.metadata->>'resolved' IS NULL OR ae.metadata->>'resolved' = 'false')
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;

    -- Case 4: Resolve all events for a project (e.g. on project completion)
    ELSIF p_project_id IS NOT NULL THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(ae.metadata, '{resolved}', 'true'::jsonb),
                        '{resolved_at}',
                        to_jsonb(NOW()::TEXT)
                    ),
                    '{resolved_reason}',
                    to_jsonb(p_reason)
                ),
                '{read}',
                'true'::jsonb
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND ae.project_id = p_project_id
              AND (ae.metadata->>'resolved' IS NULL OR ae.metadata->>'resolved' = 'false')
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;
    END IF;

    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_action_notifications(UUID, TEXT, INTEGER, UUID[], TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
