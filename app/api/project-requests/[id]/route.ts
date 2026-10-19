import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: request, error: fetchError } = await supabase
      .from('project_requests')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !request) {
      return NextResponse.json({ error: 'Project request not found' }, { status: 404 });
    }

    // Enforce authorization: user must be assigned freelancer or submitting client
    const isFreelancer = request.freelancer_id === user.id;
    const isClient = request.client_id === user.id || request.client_email === user.email;

    if (!isFreelancer && !isClient) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ request });
  } catch (err: any) {
    console.error('Project request GET by id error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
