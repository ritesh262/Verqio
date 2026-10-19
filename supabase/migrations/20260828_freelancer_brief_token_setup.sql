-- ==============================================================================
-- ADD STABLE BRIEF_TOKEN TO PROFILES FOR SHAREABLE CLIENT PROJECT BRIEF FORM
-- ==============================================================================

-- 1. Add brief_token column to public.profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS brief_token TEXT UNIQUE;

-- 2. Create unique index for fast token lookups
CREATE INDEX IF NOT EXISTS idx_profiles_brief_token ON public.profiles(brief_token);

-- 3. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
