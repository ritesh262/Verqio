-- ==============================================================================
-- NOTIFICATION READ/UNREAD PERSISTENCE ARCHITECTURE
-- Real-time cross-device notification read state synchronization
-- ==============================================================================

-- 1. Ensure RLS Policy allows project owners to update activity events (e.g. read status)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'activity_events' 
          AND policyname = 'Users can update activity events for own projects'
    ) THEN
        CREATE POLICY "Users can update activity events for own projects"
            ON public.activity_events FOR UPDATE
            USING (
                EXISTS (
                    SELECT 1 FROM public.projects
                    WHERE projects.id = activity_events.project_id
                      AND projects.owner_id = auth.uid()
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.projects
                    WHERE projects.id = activity_events.project_id
                      AND projects.owner_id = auth.uid()
                )
            );
    END IF;
END $$;

-- 2. Create atomic helper RPC function for marking notifications read
CREATE OR REPLACE FUNCTION public.mark_notifications_read(
    p_event_ids UUID[] DEFAULT NULL,
    p_all BOOLEAN DEFAULT FALSE
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_count INTEGER := 0;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF p_all THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(ae.metadata, '{read}', 'true'::jsonb),
                '{read_at}',
                to_jsonb(NOW()::TEXT)
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND (ae.metadata->>'read' IS NULL OR ae.metadata->>'read' = 'false')
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;
    ELSIF p_event_ids IS NOT NULL AND array_length(p_event_ids, 1) > 0 THEN
        WITH updated AS (
            UPDATE public.activity_events ae
            SET metadata = jsonb_set(
                jsonb_set(ae.metadata, '{read}', 'true'::jsonb),
                '{read_at}',
                to_jsonb(NOW()::TEXT)
            )
            FROM public.projects p
            WHERE ae.project_id = p.id
              AND p.owner_id = v_user_id
              AND ae.id = ANY(p_event_ids)
            RETURNING ae.id
        )
        SELECT COUNT(*) INTO v_count FROM updated;
    END IF;

    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_notifications_read(UUID[], BOOLEAN) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
