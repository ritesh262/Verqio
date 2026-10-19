-- Migration: 20260902_add_client_phone_to_projects_and_update_approve_rpc.sql
-- Description: Ensure client_phone column exists on public.projects and update approve_public_scope RPC function to persist client_phone while strictly isolating project_name.

-- 1. Ensure client_phone column exists on public.projects
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS client_phone TEXT DEFAULT NULL;

-- 2. Update approve_public_scope RPC to accept p_client_phone and never overwrite project_name
CREATE OR REPLACE FUNCTION public.approve_public_scope(
    p_token TEXT,
    p_client_name TEXT,
    p_client_email TEXT DEFAULT '',
    p_client_phone TEXT DEFAULT NULL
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
    v_clean_phone TEXT := TRIM(COALESCE(p_client_phone, ''));
    v_final_name TEXT;
    v_final_email TEXT;
    v_final_phone TEXT;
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
            'client_phone', v_project.client_phone,
            'code', 409
        );
    END IF;

    v_final_name := CASE WHEN v_clean_name <> '' THEN v_clean_name ELSE v_project.client_name END;
    v_final_email := CASE WHEN v_clean_email <> '' THEN v_clean_email ELSE v_project.client_email END;
    v_final_phone := CASE WHEN v_clean_phone <> '' THEN v_clean_phone ELSE v_project.client_phone END;

    -- Update project scope status and persist client contact details.
    -- NOTE: project_name is strictly preserved and NEVER modified by client approval.
    UPDATE public.projects
    SET scope_status = 'scope_approved',
        status = 'scope_approved',
        approved_at = v_now,
        approved_by_name = v_clean_name,
        approved_by_email = v_clean_email,
        client_name = v_final_name,
        client_email = v_final_email,
        client_phone = v_final_phone,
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
        jsonb_build_object(
            'price', v_project.price,
            'currency', v_project.currency,
            'client_phone', v_final_phone
        )
    );

    -- Record activity event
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
            'client_phone', v_final_phone,
            'price', v_project.price,
            'currency', v_project.currency
        ),
        v_now
    ) RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'approved_at', v_now,
        'project_id', v_project.id,
        'client_name', v_final_name,
        'client_email', v_final_email,
        'client_phone', v_final_phone,
        'activity_event_id', v_event_id
    );
END;
$$;

-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.approve_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
