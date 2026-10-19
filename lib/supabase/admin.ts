import { createClient, SupabaseClient } from '@supabase/supabase-js';

// ADMIN CLIENT: Only to be used in secure server-side environments (e.g., Stripe webhooks, notification engine)
// NEVER import or use in client components or expose to the browser!
// NEVER use NEXT_PUBLIC_ for the service role key!
export function createAdminSupabaseClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    serviceRoleKey.startsWith('your_') ||
    serviceRoleKey === 'placeholder' ||
    serviceRoleKey.length < 20
  ) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
