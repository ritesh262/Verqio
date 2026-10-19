-- ==============================================================================
-- SMS NOTIFICATIONS & PHONE VERIFICATION ARCHITECTURE
-- Phase 2 External Notification Engine for InScope
-- ==============================================================================

-- 1. Add phone columns to profiles table if not present
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS phone_number TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;

-- 2. Create phone_verifications table for secure OTP hashing & rate-limiting
CREATE TABLE IF NOT EXISTS public.phone_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_phone_verifications_user_id ON public.phone_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_phone_verifications_phone ON public.phone_verifications(phone_number);

ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only manage their own phone verification records
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'phone_verifications' 
          AND policyname = 'Users can manage own phone verifications'
    ) THEN
        CREATE POLICY "Users can manage own phone verifications"
            ON public.phone_verifications FOR ALL
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;

GRANT ALL ON public.phone_verifications TO authenticated, service_role;

-- 3. Create sms_notifications table for delivery tracking & strict idempotency enforcement
CREATE TABLE IF NOT EXISTS public.sms_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID UNIQUE, -- Unique idempotency key linked to activity_events.id
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
    recipient_phone TEXT NOT NULL,
    event_type TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed', 'skipped', 'pending_configuration')),
    twilio_sid TEXT,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sms_notifications_event_id ON public.sms_notifications(event_id);
CREATE INDEX IF NOT EXISTS idx_sms_notifications_project_id ON public.sms_notifications(project_id);

ALTER TABLE public.sms_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view their own project SMS logs
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'sms_notifications' 
          AND policyname = 'Users can view own project SMS notifications'
    ) THEN
        CREATE POLICY "Users can view own project SMS notifications"
            ON public.sms_notifications FOR SELECT
            USING (
                EXISTS (
                    SELECT 1 FROM public.projects p
                    WHERE p.id = sms_notifications.project_id
                      AND p.owner_id = auth.uid()
                )
            );
    END IF;
END $$;

GRANT SELECT ON public.sms_notifications TO authenticated, service_role;
GRANT ALL ON public.sms_notifications TO service_role;

NOTIFY pgrst, 'reload schema';
