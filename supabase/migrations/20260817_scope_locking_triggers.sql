-- ==============================================================================
-- MIGRATION: SCOPE BASELINE LOCKING TRIGGERS (DEFENSE-IN-DEPTH)
-- Prevents direct SQL / child record modification once a scope is approved
-- ==============================================================================

-- 1. Function to enforce project baseline immutability after approval
CREATE OR REPLACE FUNCTION public.check_scope_lock_before_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- If project was already approved, prevent changing agreed scope baseline
    IF OLD.scope_status = 'scope_approved' THEN
        -- Check if any core baseline parameters are being altered
        IF (NEW.price IS DISTINCT FROM OLD.price OR
            NEW.project_name IS DISTINCT FROM OLD.project_name OR
            NEW.scope_status IS DISTINCT FROM OLD.scope_status OR
            NEW.revision_rounds IS DISTINCT FROM OLD.revision_rounds OR
            NEW.additional_rate IS DISTINCT FROM OLD.additional_rate) THEN
            RAISE EXCEPTION 'This project scope has already been approved and locked. Baseline modifications are not permitted. Please use Change Requests.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_modification ON public.projects;
CREATE TRIGGER trg_prevent_approved_scope_modification
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_lock_before_update();

-- 2. Function to enforce scope_items and scope_exclusions immutability after approval
CREATE OR REPLACE FUNCTION public.check_scope_items_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
BEGIN
    SELECT scope_status INTO v_status
    FROM public.projects
    WHERE id = COALESCE(NEW.project_id, OLD.project_id);

    IF v_status = 'scope_approved' THEN
        RAISE EXCEPTION 'Cannot modify scope items or exclusions for an approved project. Please use Change Requests for additional work.';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_items_modification ON public.scope_items;
CREATE TRIGGER trg_prevent_approved_scope_items_modification
    BEFORE INSERT OR UPDATE OR DELETE ON public.scope_items
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_items_lock();

DROP TRIGGER IF EXISTS trg_prevent_approved_scope_exclusions_modification ON public.scope_exclusions;
CREATE TRIGGER trg_prevent_approved_scope_exclusions_modification
    BEFORE INSERT OR UPDATE OR DELETE ON public.scope_exclusions
    FOR EACH ROW
    EXECUTE FUNCTION public.check_scope_items_lock();

-- Reload schema
NOTIFY pgrst, 'reload schema';
