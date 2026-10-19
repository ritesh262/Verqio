import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { publicApprovalRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { clientCreateChangeRequestSchema, tokenParamSchema } from '@/lib/validations/schemas';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    // 1. Validate token format
    const tokenCheck = tokenParamSchema.safeParse(token);
    if (!tokenCheck.success) {
      return NextResponse.json({ error: 'Scope document not found', stage: 'token_validation' }, { status: 404 });
    }

    // 2. Rate Limiting by IP (10 attempts per 10 mins)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicApprovalRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment.', stage: 'rate_limiting' },
        { status: 429 }
      );
    }

    // 3. Parse and validate body
    const body = await req.json();
    const parseResult = clientCreateChangeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err, stage: 'payload_validation' }, { status: 400 });
    }

    const { description, additional_details } = parseResult.data;
    const fullDescription = additional_details && additional_details.trim()
      ? `${description.trim()}\n\nAdditional Details:\n${additional_details.trim()}`
      : description.trim();

    const supabase = await createServerSupabaseClient();

    // 4. Call atomic PostgreSQL RPC (SECURITY DEFINER)
    const { data: rpcResult, error: rpcError } = await supabase.rpc('create_client_change_request', {
      p_token: token,
      p_description: fullDescription,
    });

    if (rpcError) {
      console.error('RPC create_client_change_request error:', rpcError);
      return NextResponse.json(
        {
          error: rpcError.message || 'Database RPC create_client_change_request failed',
          code: rpcError.code || 'RPC_ERROR',
          stage: 'rpc_execution',
        },
        { status: 500 }
      );
    }

    if (!rpcResult?.success) {
      const statusCode = rpcResult?.code || (rpcResult?.error === 'Scope document not found' ? 404 : 400);
      return NextResponse.json(
        {
          error: rpcResult?.error || 'Failed to submit change request',
          code: rpcResult?.code || 'VALIDATION_ERROR',
          stage: 'eligibility_check',
        },
        { status: statusCode }
      );
    }

    // 5. Asynchronously dispatch Notifications via Unified Notification Engine (Email & SMS)
    if (rpcResult.project_id) {
      dispatchActivityNotification({
        eventId: rpcResult.activity_event_id,
        projectId: rpcResult.project_id,
        eventType: 'change_request_created',
        metadata: {
          request_number: rpcResult.request_number,
          description: fullDescription,
          client_name: rpcResult.client_name,
          project_name: rpcResult.project_name,
        },
      }).catch((e) => console.error('Notification dispatch error:', e));
    }

    return NextResponse.json(
      {
        success: true,
        change_request_id: rpcResult.change_request_id,
        share_token: rpcResult.share_token,
        request_number: rpcResult.request_number,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Client change request submission error:', err);
    return NextResponse.json(
      {
        error: err.message || 'Failed to submit change request',
        stage: 'server_error',
      },
      { status: 500 }
    );
  }
}
