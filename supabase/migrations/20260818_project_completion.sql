-- ==============================================================================
-- MIGRATION: ADD PROJECT COMPLETION TIMESTAMP
-- ==============================================================================
-- Description: Adds completed_at column to public.projects to track when an
-- approved scope is fully delivered and completed by the freelancer.
-- Note: 'completed' status is already supported in public.projects check constraint.

ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- Create index on status and completed_at for fast completed projects querying
CREATE INDEX IF NOT EXISTS idx_projects_status_completed 
ON public.projects(owner_id, status, completed_at DESC);
