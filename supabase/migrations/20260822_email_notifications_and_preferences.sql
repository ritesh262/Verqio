-- ==============================================================================
-- EMAIL NOTIFICATIONS & PREFERENCES ARCHITECTURE
-- Phase 1 External Notification Engine for InScope
-- ==============================================================================

-- 1. Add notification_preferences column to profiles table with sensible defaults
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL DEFAULT '{
  "in_app": {
    "change_requests": true,
    "scope_decisions": true,
    "scope_views": true
  },
  "email": {
    "change_requests": true,
    "scope_decisions": true,
    "scope_views": false
  }
}'::jsonb;

-- 2. Create email_notifications table for delivery tracking & idempotency enforcement
CREATE TABLE IF NOT EXISTS public.email_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID UNIQUE, -- Unique idempotency key (linked to activity_events.id)
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
    recipient_email TEXT NOT NULL,
    event_type TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed', 'skipped', 'pending_configuration')),
    resend_id TEXT,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_notifications_event_id ON public.email_notifications(event_id);
CREATE INDEX IF NOT EXISTS idx_email_notifications_project_id ON public.email_notifications(project_id);

ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policy: Users can view their own project email logs
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'email_notifications' 
          AND policyname = 'Users can view own project email notifications'
    ) THEN
        CREATE POLICY "Users can view own project email notifications"
            ON public.email_notifications FOR SELECT
            USING (
                EXISTS (
                    SELECT 1 FROM public.projects p
                    WHERE p.id = email_notifications.project_id
                      AND p.owner_id = auth.uid()
                )
            );
    END IF;
END $$;

GRANT SELECT ON public.email_notifications TO authenticated, service_role;
GRANT ALL ON public.email_notifications TO service_role;

-- 4. Update create_client_change_request to return activity_event_id
CREATE OR REPLACE FUNCTION public.create_client_change_request(
    p_token TEXT,
    p_description TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_project RECORD;
    v_cr_id UUID := gen_random_uuid();
    v_event_id UUID;
    v_share_token TEXT := 'cr_' || encode(gen_random_bytes(16), 'hex');
    v_next_req_number INTEGER;
    v_now TIMESTAMPTZ := NOW();
    v_clean_desc TEXT := TRIM(p_description);
BEGIN
    IF v_clean_desc IS NULL OR v_clean_desc = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Description is required', 'code', 400);
    END IF;

    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    IF v_project.status = 'completed' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot request changes on a completed project', 'code', 400);
    END IF;

    SELECT COALESCE(MAX(request_number), 0) + 1 INTO v_next_req_number
    FROM public.change_requests
    WHERE project_id = v_project.id;

    INSERT INTO public.change_requests (
        id,
        project_id,
        request_number,
        title,
        description,
        additional_price,
        additional_days,
        status,
        requested_by,
        share_token,
        client_message,
        created_at,
        updated_at
    ) VALUES (
        v_cr_id,
        v_project.id,
        v_next_req_number,
        'Change Request #' || v_next_req_number,
        v_clean_desc,
        0,
        0,
        'pending_freelancer_review',
        'client',
        v_share_token,
        v_clean_desc,
        v_now,
        v_now
    );

    INSERT INTO public.change_request_negotiations (
        change_request_id,
        actor,
        action,
        proposed_price,
        proposed_days,
        message,
        created_at
    ) VALUES (
        v_cr_id,
        'client',
        'client_requested',
        0,
        0,
        v_clean_desc,
        v_now
    );

    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata,
        created_at
    ) VALUES (
        v_project.id,
        'change_request_created',
        'client',
        COALESCE(v_project.client_name, 'Client'),
        jsonb_build_object(
            'request_number', v_next_req_number,
            'requested_by', 'client',
            'title', 'Change Request #' || v_next_req_number,
            'description', v_clean_desc,
            'share_token', v_share_token
        ),
        v_now
    )
    RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'change_request_id', v_cr_id,
        'request_number', v_next_req_number,
        'share_token', v_share_token,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'client_name', v_project.client_name,
        'description', v_clean_desc,
        'activity_event_id', v_event_id
    );
END;
$$;

-- 5. Update respond_public_change_request to return activity_event_id
CREATE OR REPLACE FUNCTION public.respond_public_change_request(
    p_token TEXT,
    p_action TEXT,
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
    v_event_id UUID;
    v_clean_msg TEXT := TRIM(COALESCE(p_message, ''));
    v_clean_email TEXT := TRIM(COALESCE(p_client_email, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_client_name, 'Client'));
BEGIN
    IF p_action NOT IN ('approve', 'request_revision', 'decline') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid action. Must be approve, request_revision, or decline.', 'code', 400);
    END IF;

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

    SELECT * INTO v_project
    FROM public.projects
    WHERE id = v_cr.project_id;

    IF p_action = 'approve' THEN
        v_new_status := 'approved';
        v_event_type := 'change_request_approved';
        v_neg_action := 'client_approved';

        UPDATE public.change_requests
        SET status = 'approved',
            approved_at = v_now,
            updated_at = v_now
        WHERE id = v_cr.id;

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
                'title', v_cr.title
            )
        );
    ELSIF p_action = 'request_revision' THEN
        v_new_status := 'client_revision_requested';
        v_event_type := 'change_request_revision_requested';
        v_neg_action := 'client_revision_requested';

        UPDATE public.change_requests
        SET status = 'client_revision_requested',
            client_message = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;
    ELSE
        v_new_status := 'declined';
        v_event_type := 'change_request_declined';
        v_neg_action := 'client_declined';

        UPDATE public.change_requests
        SET status = 'declined',
            declined_by = 'client',
            decline_reason = v_clean_msg,
            updated_at = v_now
        WHERE id = v_cr.id;
    END IF;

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
            'status', v_new_status,
            'message', v_clean_msg
        ),
        v_now
    )
    RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'status', v_new_status,
        'approved_at', v_now,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'request_number', v_cr.request_number,
        'additional_price', v_cr.additional_price,
        'additional_days', v_cr.additional_days,
        'activity_event_id', v_event_id
    );
END;
$$;

-- 6. Update approve_public_scope to return activity_event_id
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
            'code', 409
        );
    END IF;

    UPDATE public.projects
    SET scope_status = 'scope_approved',
        status = 'scope_approved',
        approved_at = v_now,
        approved_by_name = p_client_name,
        approved_by_email = p_client_email,
        updated_at = v_now
    WHERE id = v_project.id;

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
        p_client_name,
        p_client_email,
        v_now,
        jsonb_build_object('price', v_project.price, 'currency', v_project.currency)
    );

    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata
    ) VALUES (
        v_project.id,
        'scope_approved',
        'client',
        p_client_name,
        jsonb_build_object(
            'approved_by_name', p_client_name,
            'approved_by_email', p_client_email,
            'price', v_project.price,
            'currency', v_project.currency
        )
    )
    RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'approved_at', v_now,
        'client_name', p_client_name,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'activity_event_id', v_event_id
    );
END;
$$;

-- 7. Update decline_public_scope to return activity_event_id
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
    v_effective_name TEXT;
    v_event_id UUID;
BEGIN
    IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'A reason for declining is required', 'code', 400);
    END IF;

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

    v_effective_name := COALESCE(NULLIF(TRIM(p_client_name), ''), v_project.client_name, 'Client');

    UPDATE public.projects
    SET scope_status = 'scope_declined',
        status = 'scope_declined',
        declined_at = v_now,
        declined_by_name = v_effective_name,
        declined_by_email = COALESCE(p_client_email, v_project.client_email, ''),
        decline_reason = TRIM(p_reason),
        updated_at = v_now
    WHERE id = v_project.id;

    INSERT INTO public.activity_events (
        project_id,
        event_type,
        actor_type,
        actor_id,
        metadata
    ) VALUES (
        v_project.id,
        'scope_declined',
        'client',
        v_effective_name,
        jsonb_build_object(
            'decline_reason', TRIM(p_reason),
            'client_name', v_effective_name,
            'client_email', COALESCE(p_client_email, v_project.client_email, ''),
            'declined_at', v_now
        )
    )
    RETURNING id INTO v_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'declined_at', v_now,
        'client_name', v_effective_name,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'decline_reason', TRIM(p_reason),
        'activity_event_id', v_event_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_client_change_request(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_public_scope(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decline_public_scope(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
