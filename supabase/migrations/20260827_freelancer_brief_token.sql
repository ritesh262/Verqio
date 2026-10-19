-- ==============================================================================
-- ADD STABLE BRIEF_TOKEN TO PROFILES FOR SHAREABLE CLIENT PROJECT BRIEF FORM
-- ==============================================================================

ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS brief_token TEXT UNIQUE;

-- Create index for fast token lookups
CREATE INDEX IF NOT EXISTS idx_profiles_brief_token ON public.profiles(brief_token);
