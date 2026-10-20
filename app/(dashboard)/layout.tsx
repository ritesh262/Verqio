import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserPlan } from '@/lib/limits';
import { AppShell } from '@/components/shell';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  let profile: { full_name?: string; currency?: string } | null = null;
  try {
    const { data: prof } = await supabase
      .from('profiles')
      .select('full_name, currency')
      .eq('id', user.id)
      .maybeSingle();
    profile = prof;
  } catch {
    // Graceful fallback to user metadata
  }

  let plan: 'free' | 'pro' = 'free';
  try {
    plan = await getUserPlan(supabase, user.id);
  } catch {
    // Fallback to free
  }

  const shellUser = {
    id: user.id,
    email: user.email,
    name: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name,
    plan,
  };

  return <AppShell user={shellUser}>{children}</AppShell>;
}

