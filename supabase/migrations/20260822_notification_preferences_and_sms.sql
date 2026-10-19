-- ==============================================================================
-- MIGRATION: Notification Preferences, Phone Verification & External Notifications
-- Phase 1 (Email) & Phase 2 (SMS) Consolidated & Idempotent Migration
-- ==============================================================================

-- 1. PROFILES: Add notification_preferences, phone_number, phone_verified, phone_verified_at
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
  },
  "sms": {
    "change_requests": true,
    "scope_decisions": true
  }
}'::jsonb;

ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS phone_number TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;

-- Backfill any existing rows where notification_preferences might be null
UPDATE public.profiles
SET notification_preferences = '{
  "in_app": {
    "change_requests": true,
    "scope_decisions": true,
    "scope_views": true
  },
  "email": {
    "change_requests": true,
    "scope_decisions": true,
    "scope_views": false
  },
  "sms": {
    "change_requests": true,
    "scope_decisions": true
  }
}'::jsonb
WHERE notification_preferences IS NULL;

-- 2. PHONE VERIFICATIONS TABLE: For secure OTP verification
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

-- 3. EMAIL NOTIFICATIONS TABLE: Delivery logs & Idempotency
CREATE TABLE IF NOT EXISTS public.email_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID UNIQUE,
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

-- 4. SMS NOTIFICATIONS TABLE: Delivery logs & Idempotency
CREATE TABLE IF NOT EXISTS public.sms_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID UNIQUE,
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

-- Force PostgREST to reload its schema cache
NOTIFY pgrst, 'reload schema';
