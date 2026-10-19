-- ==============================================================================
-- FIX PROJECT REQUEST TO PROJECT ATOMIC CONVERSION
-- Ensure projects table columns, idempotency, and robust atomic RPC
-- ==============================================================================

-- 1. Ensure projects table has revision_requests_used, revision_rounds, and priority
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS revision_rounds INTEGER NOT NULL DEFAULT 2 CHECK (revision_rounds >= 0);

ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS revision_requests_used INTEGER NOT NULL DEFAULT 0 CHECK (revision_requests_used >= 0);

ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'standard' CHECK (priority IN ('standard', 'high', 'urgent'));

-- 2. Drop existing overloaded versions of convert_project_request_to_project to prevent ambiguous signatures
DROP FUNCTION IF EXISTS public.convert_project_request_to_project(UUID, UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, DATE, INT, NUMERIC, JSONB, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.convert_project_request_to_project(UUID, UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, DATE, INT, NUMERIC, JSONB, JSONB, JSONB, TEXT);

-- 3. Create unified, robust atomic conversion function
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
    v_revision_rounds INT;
BEGIN
    -- Validate priority
    v_priority := lower(trim(COALESCE(p_priority, 'standard')));
    IF v_priority NOT IN ('standard', 'high', 'urgent') THEN
        v_priority := 'standard';
    END IF;

    -- Validate revision rounds
    v_revision_rounds := GREATEST(COALESCE(p_revision_rounds, 2), 0);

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
        v_revision_rounds,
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
            (v_project_id, 'included', v_revision_rounds || ' rounds of revision', 102);
    END IF;

    -- 8. Insert Excluded Items
    v_idx := 200;
    IF p_excluded IS NOT NULL AND jsonb_typeof(p_excluded) = 'array' AND jsonb_array_length(p_excluded) > 0 THEN
        FOR v_item IN SELECT jsonb_array_elements_text(p_excluded)
        LOOP
            IF length(trim(v_item)) > 0 THEN
                INSERT INTO public.scope_items (project_id, type, description, sort_order)
                VALUES (v_project_id, 'included', '[OUT OF SCOPE] ' || trim(v_item), v_idx);
                v_idx := v_idx + 1;
            END IF;
        END LOOP;
    ELSE
        INSERT INTO public.scope_items (project_id, type, description, sort_order)
        VALUES 
            (v_project_id, 'included', '[OUT OF SCOPE] Additional features beyond this agreement', 200),
            (v_project_id, 'included', '[OUT OF SCOPE] Domain and hosting registration fees', 201),
            (v_project_id, 'included', '[OUT OF SCOPE] Third-party API subscription costs', 202);
    END IF;

    -- 9. Update project request status atomically
    UPDATE public.project_requests
    SET 
        status = 'accepted',
        project_id = v_project_id,
        updated_at = NOW()
    WHERE id = p_request_id
    RETURNING * INTO v_request;

    RETURN jsonb_build_object(
        'success', true,
        'already_converted', false,
        'already_accepted', false,
        'project_id', v_project_id,
        'share_token', v_share_token,
        'request', row_to_json(v_request)
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.convert_project_request_to_project FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_project_request_to_project TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_project_request_to_project TO service_role;
