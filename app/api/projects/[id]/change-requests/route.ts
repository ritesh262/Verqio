import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createChangeRequestSchema } from '@/lib/validations/schemas';
import { checkChangeRequestLimit } from '@/lib/limits';
import { projectCreationRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { getBaseUrlFromRequest } from '@/lib/url';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Rate Limiting
    const rateLimit = await checkRateLimit(projectCreationRatelimit(), user.id);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    // Verify Project Ownership via RLS
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, project_name, client_name, client_email, currency, price, share_token')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Check Change Request Limit (10 per project for Free Plan, unlimited for Pro)
    const { data: changeRequests, error: countError } = await supabase
      .from('change_requests')
      .select('id')
      .eq('project_id', projectId);

    if (countError) {
      return NextResponse.json({ error: 'Failed to check change request limits' }, { status: 500 });
    }

    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('plan, status')
      .eq('user_id', user.id)
      .single();

    const plan = subscription?.status === 'active' ? subscription.plan : 'free';
    const limitCheck = checkChangeRequestLimit((changeRequests || []).length, plan);

    if (!limitCheck.allowed) {
      return NextResponse.json(
        { error: limitCheck.error || 'Change request limit reached.' },
        { status: 403 }
      );
    }

    // Validate Request Body
    const body = await req.json();
    const parseResult = createChangeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { title, description, additional_price, additional_days } = parseResult.data;

    // Calculate Next Request Number
    const { data: maxCR } = await supabase
      .from('change_requests')
      .select('request_number')
      .eq('project_id', projectId)
      .order('request_number', { ascending: false })
      .limit(1)
      .single();

    const nextReqNumber = (maxCR?.request_number || 0) + 1;
    const shareToken = 'cr_' + crypto.randomBytes(16).toString('hex');

    // Insert Change Request
    const { data: newCR, error: insertError } = await supabase
      .from('change_requests')
      .insert({
        project_id: projectId,
        request_number: nextReqNumber,
        title,
        description,
        additional_price,
        additional_days,
        share_token: shareToken,
        status: 'sent',
      })
      .select('id')
      .single();

    if (insertError || !newCR) {
      console.error('Error inserting change request:', insertError);
      return NextResponse.json({ error: 'Failed to create change request' }, { status: 500 });
    }

    // Log Activity Event
    await supabase.from('activity_events').insert({
      project_id: projectId,
      event_type: 'change_request_created',
      actor_type: 'freelancer',
      actor_id: user.id,
      metadata: {
        request_number: nextReqNumber,
        title,
        additional_price,
        additional_days,
        share_token: shareToken,
      },
    });

    // Touch project updated_at so client/freelancer Realtime listeners receive project WAL update
    await supabase.from('projects').update({ updated_at: new Date().toISOString() }).eq('id', projectId);

    // Send Notification Email if Client Email is Available
    if (project.client_email) {
      const appUrl = getBaseUrlFromRequest(req);
      const eventId = `cr_created_${newCR?.id || nextReqNumber}_${Date.now()}`;

      try {
        await dispatchActivityNotification({
          eventId,
          projectId: project.id,
          eventType: 'change_request_quoted',
          metadata: {
            request_number: nextReqNumber,
            additional_price,
            additional_days,
            description,
            title,
            client_name: project.client_name,
            client_email: project.client_email,
            share_token: project.share_token,
            appUrl,
          },
        });
      } catch (e) {
        console.error('CR email dispatch error:', e);
      }
    }

    return NextResponse.json(
      {
        change_request_id: newCR.id,
        share_token: shareToken,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Change request creation error:', err);
    return NextResponse.json({ error: 'Failed to create change request' }, { status: 500 });
  }
}
