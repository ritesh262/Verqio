-- ==============================================================================
-- INScope: Atomic Project Deadline Update on Change Request Approval
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.respond_public_change_request(
    p_token TEXT,
    p_action TEXT, -- 'approve', 'request_revision', or 'decline'
    p_client_name TEXT,
    p_client_email TEXT,
    p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_cr RECORD;
    v_project RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_new_status TEXT;
    v_event_type TEXT;
    v_neg_action TEXT;
    v_new_deadline DATE;
    v_clean_msg TEXT := TRIM(COALESCE(p_message, ''));
    v_clean_email TEXT := TRIM(COALESCE(p_client_email, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_client_name, 'Client'));
BEGIN
    IF p_action NOT IN ('approve', 'request_revision', 'decline') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid action. Must be approve, request_revision, or decline.', 'code', 400);
    END IF;

    -- Lock the Change Request
    SELECT * INTO v_cr
    FROM public.change_requests
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Change request not found', 'code', 404);
    END IF;

    IF v_cr.status = 'approved' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This change request has already been approved', 'code', 409);
    END IF;

    IF v_cr.status = 'declined' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This change request has already been declined', 'code', 409);
    END IF;

    -- Lock the Project for atomic update
    SELECT * INTO v_project
    FROM public.projects
    WHERE id = v_cr.project_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Associated project not found', 'code', 404);
    END IF;

    IF p_action = 'approve' THEN
        v_new_status := 'approved';
        v_event_type := 'change_request_approved';
        v_neg_action := 'client_approved';

        -- Update Change Request status
        UPDATE public.change_requests
        SET status = 'approved',
            approved_at = v_now,
            updated_at = v_now
        WHERE id = v_cr.id;

        -- Atomically update project deadline if additional_days > 0 and project has deadline
        IF COALESCE(v_cr.additional_days, 0) > 0 AND v_project.deadline IS NOT NULL THEN
            v_new_deadline := v_project.deadline + v_cr.additional_days;
            UPDATE public.projects
            SET deadline = v_new_deadline,
                updated_at = v_now
            WHERE id = v_project.id;
        ELSE
            v_new_deadline := v_project.deadline;
        END IF;

        -- Record in approvals table
        INSERT INTO public.approvals (
            project_id,
            approval_type,
            reference_id,
            approved_by_name,
            approved_by_email,
            approved_at,
            metadata
        ) VALUES (
            v_project.id,
            'change_request',
            v_cr.id,
            COALESCE(NULLIF(v_clean_name, ''), 'Client'),
            COALESCE(NULLIF(v_clean_email, ''), v_project.client_email, ''),
            v_now,
            jsonb_build_object(
                'request_number', v_cr.request_number,
                'additional_price', v_cr.additional_price,
                'additional_days', v_cr.additional_days,
                'new_deadline', v_new_deadline,
                'title', v_cr.title
            )
        );
    ELSIF p_action = 'request_revision' THEN
        v_new_status := 'client_revision_requested';
        v_event_type := 'change_request_revision_requested';
        v_neg_action := 'client_revision_requested';
        v_new_deadline := v_project.deadline;

        UPDATE public.change_requests
        SET status = 'client_revision_requested',
            client_message = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;

        UPDATE public.projects
        SET updated_at = v_now
        WHERE id = v_project.id;
    ELSE
        v_new_status := 'declined';
        v_event_type := 'change_request_declined';
        v_neg_action := 'client_declined';
        v_new_deadline := v_project.deadline;

        UPDATE public.change_requests
        SET status = 'declined',
            declined_by = 'client',
            decline_reason = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;

        UPDATE public.projects
        SET updated_at = v_now
        WHERE id = v_project.id;
    END IF;

    -- Record in negotiation history
    INSERT INTO public.change_request_negotiations (
        change_request_id,
        actor,
        action,
        proposed_price,
        proposed_days,
        message,
        created_at
    ) VALUES (
        v_cr.id,
        'client',
        v_neg_action,
        v_cr.additional_price,
        v_cr.additional_days,
        v_clean_msg,
        v_now
    );

    -- Record in activity events
    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata,
        created_at
    ) VALUES (
        v_project.id,
        v_event_type,
        'client',
        COALESCE(NULLIF(v_clean_name, ''), 'Client'),
        jsonb_build_object(
            'request_number', v_cr.request_number,
            'additional_price', v_cr.additional_price,
            'additional_days', v_cr.additional_days,
            'new_deadline', v_new_deadline,
            'status', v_new_status,
            'message', v_clean_msg
        ),
        v_now
    );

    RETURN jsonb_build_object(
        'success', true,
        'status', v_new_status,
        'approved_at', v_now,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'additional_price', v_cr.additional_price,
        'additional_days', v_cr.additional_days,
        'new_deadline', v_new_deadline,
        'request_number', v_cr.request_number
    );
END;
$$;

-- Backward-Compatible 4-argument Wrapper
CREATE OR REPLACE FUNCTION public.respond_public_change_request(
    p_token TEXT,
    p_action TEXT,
    p_client_name TEXT DEFAULT 'Client',
    p_client_email TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    RETURN public.respond_public_change_request(p_token, p_action, p_client_name, p_client_email, '');
END;
$$;

GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
