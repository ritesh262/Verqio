-- ==============================================================================
-- FIX SUPABASE REALTIME RLS & PUBLICATIONS FOR PUBLIC CLIENT WORKSPACE
-- Enables Postgres Changes events to be delivered to unauthenticated / anon clients
-- ==============================================================================

-- 1. Ensure REPLICA IDENTITY FULL is enabled for all real-time replicated tables
ALTER TABLE IF EXISTS public.projects REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.change_requests REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.change_request_negotiations REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.activity_events REPLICA IDENTITY FULL;

-- 2. Ensure tables are in supabase_realtime publication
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

-- 3. Grant SELECT to anon and authenticated roles for realtime replication inspection
GRANT SELECT ON public.projects TO anon, authenticated;
GRANT SELECT ON public.change_requests TO anon, authenticated;
GRANT SELECT ON public.change_request_negotiations TO anon, authenticated;
GRANT SELECT ON public.activity_events TO anon, authenticated;

-- 4. Create RLS policies allowing anonymous clients to receive realtime events for shared projects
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

NOTIFY pgrst, 'reload schema';
