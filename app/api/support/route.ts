import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createSupportRequestSchema } from '@/lib/validations/schemas';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const parseResult = createSupportRequestSchema.safeParse(body);

    if (!parseResult.success) {
      const errorMsg = parseResult.error.issues[0]?.message || 'Invalid input data.';
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const validated = parseResult.data;

    // Check user authentication
    const userSupabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await userSupabase.auth.getUser();

    // Verify project ownership if project_id is supplied by authenticated user
    let verifiedProjectId: string | null = null;
    if (user && validated.project_id) {
      const { data: proj, error: projErr } = await userSupabase
        .from('projects')
        .select('id, owner_id')
        .eq('id', validated.project_id)
        .eq('owner_id', user.id)
        .single();

      if (projErr || !proj) {
        return NextResponse.json(
          { error: 'Invalid project selected. Please choose a project you own.' },
          { status: 400 }
        );
      }
      verifiedProjectId = proj.id;
    }

    // Determine secure database client:
    // Authenticated users insert via their user client (enforcing RLS with user_id = auth.uid())
    // Public anonymous users insert via server admin client (with user_id = null)
    const adminSupabase = createAdminSupabaseClient();
    const dbClient = user ? userSupabase : (adminSupabase || userSupabase);

    // Durable duplicate protection: check for identical submission within the last 30 seconds
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000).toISOString();
    let dupBuilder = (adminSupabase || userSupabase)
      .from('support_requests')
      .select('*')
      .eq('email', validated.email)
      .eq('subject', validated.subject)
      .eq('message', validated.message);

    if (user) {
      dupBuilder = dupBuilder.eq('user_id', user.id);
    }

    const { data: existingDup } = await dupBuilder
      .gte('created_at', thirtySecondsAgo)
      .limit(1);
    if (existingDup && existingDup.length > 0) {
      return NextResponse.json(
        {
          success: true,
          duplicate: true,
          request: existingDup[0],
          message: 'Message sent successfully.',
        },
        { status: 200 }
      );
    }

    // Insert new support request directly into Supabase
    const { data: created, error: insertError } = await dbClient
      .from('support_requests')
      .insert({
        user_id: user ? user.id : null,
        name: validated.name,
        email: validated.email,
        issue_type: validated.issue_type,
        subject: validated.subject,
        message: validated.message,
        project_id: verifiedProjectId,
        priority: validated.priority || 'normal',
        status: 'open',
      })
      .select('*')
      .single();

    if (insertError) {
      console.error('[Support POST] Supabase insert failed:', insertError);
      return NextResponse.json(
        { error: 'Unable to send your message. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        request: created,
        message: 'Message sent successfully.',
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[Support POST] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Unable to send your message. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Query authenticated user's own support requests
    const { data: requests, error: queryError } = await supabase
      .from('support_requests')
      .select('*, projects(id, name)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (queryError) {
      console.error('[Support GET] Supabase query failed:', queryError);
      return NextResponse.json(
        { error: 'Unable to load support requests. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      requests: requests || [],
    });
  } catch (err: any) {
    console.error('[Support GET] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Unable to load support requests. Please try again.' },
      { status: 500 }
    );
  }
}
