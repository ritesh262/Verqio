import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { publicViewRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { tokenParamSchema } from '@/lib/validations/schemas';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    // Validate token format
    const tokenCheck = tokenParamSchema.safeParse(token);
    if (!tokenCheck.success) {
      return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
    }

    // Rate Limiting by IP
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicViewRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429 }
      );
    }

    const adminSupabase = createAdminSupabaseClient() || await createServerSupabaseClient();

    // 1. Try atomic PostgreSQL RPC function with 1-hour cooldown
    const { data: rpcResult, error: rpcError } = await adminSupabase.rpc('record_scope_view', {
      p_token: token,
    });

    if (!rpcError && rpcResult) {
      return NextResponse.json(rpcResult);
    }

    // 2. Fallback if RPC function is not yet migrated in database
    const { data: project } = await adminSupabase
      .from('projects')
      .select('id')
      .eq('share_token', token)
      .single();

    if (!project) {
      return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
    }

    // Check for recent view event (1 hour cooldown)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recentViews } = await adminSupabase
      .from('activity_events')
      .select('id')
      .eq('project_id', project.id)
      .eq('event_type', 'scope_viewed')
      .gte('created_at', oneHourAgo)
      .limit(1);

    if (recentViews && recentViews.length > 0) {
      return NextResponse.json({
        success: true,
        recorded: false,
        message: 'Already recorded recently',
      });
    }

    // Insert single idempotent activity event
    await adminSupabase.from('activity_events').insert({
      project_id: project.id,
      event_type: 'scope_viewed',
      actor_type: 'client',
      metadata: { timestamp: new Date().toISOString() },
    });

    return NextResponse.json({ success: true, recorded: true });
  } catch (err: any) {
    console.error('Record scope view error:', err);
    return NextResponse.json({ error: 'Failed to record view' }, { status: 500 });
  }
}
