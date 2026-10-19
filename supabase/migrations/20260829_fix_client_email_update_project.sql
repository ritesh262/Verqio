-- Migration: 20260829_fix_client_email_update_project.sql
-- Fix: Ensure client_email entered during public scope approval / decline persists to the original project record.

CREATE OR REPLACE FUNCTION public.approve_public_scope(
    p_token TEXT,
    p_client_name TEXT,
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
    v_event_id UUID;
    v_clean_email TEXT := TRIM(COALESCE(p_client_email, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_client_name, ''));
BEGIN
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
            'error', 'This scope has already been approved',
            'approved_at', v_project.approved_at,
            'client_name', COALESCE(v_project.approved_by_name, v_project.client_name),
            'client_email', COALESCE(v_project.approved_by_email, v_project.client_email),
            'code', 409
        );
    END IF;

    -- Update project scope status and persist client_email to the original project
    UPDATE public.projects
    SET scope_status = 'scope_approved',
        status = 'scope_approved',
        approved_at = v_now,
        approved_by_name = v_clean_name,
        approved_by_email = v_clean_email,
        client_name = CASE WHEN v_clean_name <> '' THEN v_clean_name ELSE client_name END,
        client_email = CASE WHEN v_clean_email <> '' THEN v_clean_email ELSE client_email END,
        updated_at = v_now
    WHERE id = v_project.id;

    -- Record approval entry
    INSERT INTO public.approvals (
        project_id,
        approval_type,
        approved_by_name,
        approved_by_email,
        approved_at,
        metadata
    ) VALUES (
        v_project.id,
        'scope',
        v_clean_name,
        v_clean_email,
        v_now,
        jsonb_build_object('price', v_project.price, 'currency', v_project.currency)
    );

    -- Record activity event (general project lifecycle)
    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata,
        created_at
    ) VALUES (
        v_project.id,
        'scope_approved',
        'client',
        v_clean_name,
        jsonb_build_object(
            'approved_by_name', v_clean_name,
            'approved_by_email', v_clean_email,
            'price', v_project.price,
            'currency', v_project.currency
        ),
        v_now
    ) RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'approved_at', v_now,
        'project_id', v_project.id,
        'client_name', v_clean_name,
        'client_email', v_clean_email,
        'activity_event_id', v_event_id
    );
END;
$$;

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
    v_event_id UUID;
    v_used INT;
    v_allowed INT;
    v_is_update BOOLEAN;
    v_clean_email TEXT := TRIM(COALESCE(p_client_email, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_client_name, ''));
BEGIN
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
            'error', 'This scope has already been approved and cannot be declined',
            'code', 409
        );
    END IF;

    v_is_update := (v_project.scope_status = 'scope_declined');
    v_used := COALESCE(v_project.revision_requests_used, 0);
    v_allowed := COALESCE(v_project.revision_rounds, 2);

    IF NOT v_is_update AND v_used >= v_allowed THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', format('Revision limit reached. You have used all %s included revision requests for this project.', v_allowed),
            'limit_reached', true,
            'revision_requests_used', v_used,
            'revision_rounds', v_allowed,
            'code', 400
        );
    END IF;

    IF NOT v_is_update THEN
        v_used := v_used + 1;
    END IF;

    UPDATE public.projects
    SET scope_status = 'scope_declined',
        status = 'scope_declined',
        revision_requests_used = v_used,
        declined_at = CASE WHEN v_is_update THEN COALESCE(declined_at, v_now) ELSE v_now END,
        declined_by_name = COALESCE(NULLIF(v_clean_name, ''), v_project.client_name),
        declined_by_email = COALESCE(NULLIF(v_clean_email, ''), v_project.client_email),
        client_name = CASE WHEN v_clean_name <> '' THEN v_clean_name ELSE client_name END,
        client_email = CASE WHEN v_clean_email <> '' THEN v_clean_email ELSE client_email END,
        decline_reason = TRIM(p_reason),
        updated_at = v_now
    WHERE id = v_project.id;

    IF NOT v_is_update THEN
        INSERT INTO public.activity_events (
            project_id,
            event_type,
            actor_type,
            actor_id,
            metadata,
            created_at
        ) VALUES (
            v_project.id,
            'scope_declined',
            'client',
            COALESCE(NULLIF(v_clean_name, ''), v_project.client_name),
            jsonb_build_object(
                'decline_reason', TRIM(p_reason),
                'client_name', COALESCE(NULLIF(v_clean_name, ''), v_project.client_name),
                'client_email', COALESCE(NULLIF(v_clean_email, ''), v_project.client_email),
                'declined_at', v_now,
                'revision_number', v_used,
                'revision_rounds', v_allowed
            ),
            v_now
        ) RETURNING id INTO v_event_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'declined_at', v_now,
        'project_id', v_project.id,
        'client_name', COALESCE(NULLIF(v_clean_name, ''), v_project.client_name),
        'client_email', COALESCE(NULLIF(v_clean_email, ''), v_project.client_email),
        'revision_requests_used', v_used,
        'revision_rounds', v_allowed,
        'activity_event_id', v_event_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.approve_public_scope(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decline_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
