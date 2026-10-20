import { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserPlan } from '@/lib/limits';
import { SupportView } from '@/components/support/SupportView';

export const metadata: Metadata = {
  title: 'Support Center | Verqio',
  description: "Need help? We're here to help you get the most out of Verqio.",
  alternates: {
    canonical: '/support',
  },
};

export default async function SupportPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <SupportView user={null} projects={[]} initialRequests={[]} />;
  }

  let profile: { full_name?: string } | null = null;
  let plan: 'free' | 'pro' = 'free';
  let projects: Array<{ id: string; name: string }> = [];
  let supportRequests: any[] = [];

  try {
    const [profileRes, planRes, projectsRes, requestsRes] = await Promise.allSettled([
      supabase.from('profiles').select('full_name').eq('id', user.id).single(),
      getUserPlan(supabase, user.id),
      supabase.from('projects').select('id, project_name').eq('owner_id', user.id).order('created_at', { ascending: false }),
      supabase.from('support_requests').select('*, projects(id, name:project_name)').eq('user_id', user.id).order('created_at', { ascending: false }),
    ]);

    if (profileRes.status === 'fulfilled' && profileRes.value.data) {
      profile = profileRes.value.data;
    }
    if (planRes.status === 'fulfilled') {
      plan = planRes.value;
    }
    if (projectsRes.status === 'fulfilled' && projectsRes.value.data) {
      projects = projectsRes.value.data.map((p: any) => ({
        id: p.id,
        name: p.project_name || 'Untitled Project',
      }));
    }
    if (requestsRes.status === 'fulfilled' && requestsRes.value.data) {
      supportRequests = requestsRes.value.data;
    }
  } catch (err) {
    console.error('Error loading initial support data:', err);
  }

  const shellUser = {
    id: user.id,
    email: user.email,
    name: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name,
    plan,
  };

  return (
    <SupportView
      user={shellUser}
      projects={projects}
      initialRequests={supportRequests}
    />
  );
}
