-- ==============================================================================
-- INScope: Two-Sided Change Request Negotiation System & Public RPCs
-- ==============================================================================

-- 0. Ensure pgcrypto extension is available
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Extend change_requests status constraint and add initiator/message columns
DO $$
BEGIN
    -- Drop old status check constraint
    ALTER TABLE public.change_requests DROP CONSTRAINT IF EXISTS change_requests_status_check;
    
    -- Add updated status check constraint supporting negotiation statuses
    ALTER TABLE public.change_requests ADD CONSTRAINT change_requests_status_check 
        CHECK (status IN ('draft', 'pending_freelancer_review', 'sent', 'client_revision_requested', 'approved', 'declined', 'cancelled'));

    -- Add requested_by column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'change_requests' AND column_name = 'requested_by') THEN
        ALTER TABLE public.change_requests ADD COLUMN requested_by TEXT NOT NULL DEFAULT 'freelancer' CHECK (requested_by IN ('freelancer', 'client'));
    END IF;

    -- Add declined_by column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'change_requests' AND column_name = 'declined_by') THEN
        ALTER TABLE public.change_requests ADD COLUMN declined_by TEXT DEFAULT NULL CHECK (declined_by IS NULL OR declined_by IN ('freelancer', 'client'));
    END IF;

    -- Add decline_reason column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'change_requests' AND column_name = 'decline_reason') THEN
        ALTER TABLE public.change_requests ADD COLUMN decline_reason TEXT DEFAULT NULL;
    END IF;

    -- Add freelancer_message column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'change_requests' AND column_name = 'freelancer_message') THEN
        ALTER TABLE public.change_requests ADD COLUMN freelancer_message TEXT DEFAULT NULL;
    END IF;

    -- Add client_message column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'change_requests' AND column_name = 'client_message') THEN
        ALTER TABLE public.change_requests ADD COLUMN client_message TEXT DEFAULT NULL;
    END IF;
END $$;

-- 2. Create change_request_negotiations child table for step-by-step history
CREATE TABLE IF NOT EXISTS public.change_request_negotiations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    change_request_id UUID NOT NULL REFERENCES public.change_requests(id) ON DELETE CASCADE,
    actor TEXT NOT NULL CHECK (actor IN ('client', 'freelancer')),
    action TEXT NOT NULL CHECK (action IN (
        'client_requested',
        'freelancer_proposed',
        'freelancer_declined',
        'client_revision_requested',
        'freelancer_revised',
        'client_approved',
        'client_declined'
    )),
    proposed_price NUMERIC(12, 2) DEFAULT 0,
    proposed_days INTEGER DEFAULT 0,
    message TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cr_negotiations_cr_id ON public.change_request_negotiations(change_request_id);

-- Enable RLS on change_request_negotiations
ALTER TABLE public.change_request_negotiations ENABLE ROW LEVEL SECURITY;

-- Policy: Freelancers can read negotiations for projects they own
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'change_request_negotiations' 
          AND policyname = 'Freelancers can view change request negotiations for their projects'
    ) THEN
        CREATE POLICY "Freelancers can view change request negotiations for their projects"
            ON public.change_request_negotiations
            FOR SELECT
            USING (
                EXISTS (
                    SELECT 1 FROM public.change_requests cr
                    JOIN public.projects p ON cr.project_id = p.id
                    WHERE cr.id = change_request_negotiations.change_request_id
                      AND p.owner_id = auth.uid()
                )
            );
    END IF;
END $$;

-- Policy: Freelancers can insert negotiations for projects they own
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'change_request_negotiations' 
          AND policyname = 'Freelancers can insert change request negotiations for their projects'
    ) THEN
        CREATE POLICY "Freelancers can insert change request negotiations for their projects"
            ON public.change_request_negotiations
            FOR INSERT
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.change_requests cr
                    JOIN public.projects p ON cr.project_id = p.id
                    WHERE cr.id = change_request_negotiations.change_request_id
                      AND p.owner_id = auth.uid()
                )
            );
    END IF;
END $$;

-- 3. Atomic Public Client Change Request Creation (SECURITY DEFINER)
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
    v_next_req_number INTEGER;
    v_share_token TEXT;
    v_cr_id UUID;
    v_now TIMESTAMPTZ := NOW();
    v_clean_desc TEXT := TRIM(p_description);
BEGIN
    IF v_clean_desc IS NULL OR LENGTH(v_clean_desc) < 3 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Please provide a valid description (at least 3 characters)', 'code', 400);
    END IF;

    -- Acquire row-level lock on project
    SELECT * INTO v_project
    FROM public.projects
    WHERE share_token = p_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scope document not found', 'code', 404);
    END IF;

    -- Check scope approval eligibility
    IF v_project.scope_status != 'scope_approved' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Change requests can only be submitted after the baseline scope is approved.', 'code', 400);
    END IF;

    -- Check completion status
    IF v_project.status = 'completed' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot request changes on a completed project.', 'code', 400);
    END IF;

    -- Calculate next request number
    SELECT COALESCE(MAX(request_number), 0) + 1 INTO v_next_req_number
    FROM public.change_requests
    WHERE project_id = v_project.id;

    -- Generate unique cryptographic token using built-in CSPRNG UUID
    v_share_token := 'cr_' || replace(gen_random_uuid()::text, '-', '');

    -- Insert Change Request
    INSERT INTO public.change_requests (
        project_id,
        request_number,
        title,
        description,
        additional_price,
        additional_days,
        status,
        requested_by,
        share_token,
        created_at,
        updated_at
    ) VALUES (
        v_project.id,
        v_next_req_number,
        'Change Request #' || v_next_req_number,
        v_clean_desc,
        0,
        0,
        'pending_freelancer_review',
        'client',
        v_share_token,
        v_now,
        v_now
    )
    RETURNING id INTO v_cr_id;

    -- Insert initial negotiation history turn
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

    -- Insert activity event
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
    );

    RETURN jsonb_build_object(
        'success', true,
        'change_request_id', v_cr_id,
        'request_number', v_next_req_number,
        'share_token', v_share_token,
        'project_id', v_project.id,
        'project_name', v_project.project_name,
        'owner_id', v_project.owner_id,
        'client_name', v_project.client_name,
        'description', v_clean_desc
    );
END;
$$;

-- 4. New 5-Parameter Change Request Response Function
-- Handles genuine p_message without overloading or modifying p_client_email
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

        -- Record in approvals table with true client email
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
        'request_number', v_cr.request_number
    );
END;
$$;

-- 5. Existing 4-Parameter Backward-Compatible Function
-- Preserves EXACT live signature and parameter defaults (DEFAULT 'Client', DEFAULT '')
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

-- 6. Grant execution permissions to anon, authenticated, and service_role
GRANT EXECUTE ON FUNCTION public.create_client_change_request(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_public_change_request(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
