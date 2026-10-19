-- ==============================================================================
-- FIX PUBLIC PROJECT BRIEF TOKEN RESOLUTION AND ROTATION
-- Ensure public/unauthenticated access to active freelancer brief tokens
-- ==============================================================================

-- 1. Ensure public RPC for resolving freelancer metadata by active brief_token (SECURITY DEFINER)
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

GRANT EXECUTE ON FUNCTION public.get_public_brief_by_token(TEXT) TO anon, authenticated, service_role;

-- 2. Ensure public RPC for rotating brief token upon submission (SECURITY DEFINER)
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

GRANT EXECUTE ON FUNCTION public.rotate_freelancer_brief_token(UUID, TEXT) TO anon, authenticated, service_role;

-- 3. Add RLS policy on public.profiles to allow public SELECT lookups on brief_token
DROP POLICY IF EXISTS "Public can resolve active brief tokens" ON public.profiles;
CREATE POLICY "Public can resolve active brief tokens"
    ON public.profiles
    FOR SELECT
    TO anon, authenticated
    USING (brief_token IS NOT NULL);

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
