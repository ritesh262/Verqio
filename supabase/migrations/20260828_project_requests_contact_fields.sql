-- ==============================================================================
-- ADD CONTACT FIELDS (CLIENT_PHONE & WHATSAPP_NUMBER) TO PROJECT_REQUESTS
-- ==============================================================================

ALTER TABLE public.project_requests 
ADD COLUMN IF NOT EXISTS client_phone TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT NULL;

-- Indexes for fast client phone lookups
CREATE INDEX IF NOT EXISTS idx_project_requests_client_phone ON public.project_requests(client_phone);
CREATE INDEX IF NOT EXISTS idx_project_requests_whatsapp_number ON public.project_requests(whatsapp_number);
