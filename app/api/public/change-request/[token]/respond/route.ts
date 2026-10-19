import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { publicApprovalRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { respondChangeRequestSchema, tokenParamSchema } from '@/lib/validations/schemas';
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
      return NextResponse.json({ error: 'Change request not found' }, { status: 404 });
    }

    // 2. Rate Limiting by IP (10 attempts per 10 mins)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicApprovalRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    // 3. Parse and validate input
    const body = await req.json();
    const parseResult = respondChangeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { action, client_name, client_email, message } = parseResult.data;
    const supabase = await createServerSupabaseClient();

    // 4. Call atomic PostgreSQL RPC (SECURITY DEFINER)
    const { data: rpcResult, error: rpcError } = await supabase.rpc('respond_public_change_request', {
      p_token: token,
      p_action: action,
      p_client_name: client_name || 'Client',
      p_client_email: client_email || '',
      p_message: message || '',
    });

    if (rpcError) {
      console.error('RPC respond_public_change_request error:', rpcError);
      return NextResponse.json({ error: 'Failed to submit response' }, { status: 500 });
    }

    if (!rpcResult?.success) {
      const statusCode = rpcResult?.code || 400;
      return NextResponse.json({ error: rpcResult?.error || 'Failed to submit response' }, { status: statusCode });
    }

    // 5. Asynchronously dispatch Notifications via Unified Notification Engine (Email & SMS)
    if (rpcResult.project_id) {
      const eventTypeMap: Record<string, any> = {
        approve: 'change_request_approved',
        decline: 'change_request_declined',
        request_revision: 'change_request_revision_requested',
      };
      const eventType = eventTypeMap[action] || 'change_request_approved';

      dispatchActivityNotification({
        eventId: rpcResult.activity_event_id,
        projectId: rpcResult.project_id,
        eventType,
        metadata: {
          request_number: rpcResult.request_number,
          additional_price: rpcResult.additional_price,
          additional_days: rpcResult.additional_days,
          message: message || '',
          decline_reason: action === 'decline' ? message : undefined,
          client_name: client_name || 'Client',
          project_name: rpcResult.project_name,
        },
      }).catch((e) => console.error('Notification dispatch error:', e));
    }

    return NextResponse.json({
      success: true,
      status: rpcResult.status,
      approved_at: rpcResult.approved_at,
    });
  } catch (err: any) {
    console.error('Public CR respond error:', err);
    return NextResponse.json({ error: 'Failed to submit response' }, { status: 500 });
  }
}
