import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { publicApprovalRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { declinePublicScopeSchema, tokenParamSchema } from '@/lib/validations/schemas';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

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

    // Rate Limiting by IP (10 attempts per 10 mins)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicApprovalRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    // Validate request body
    const body = await req.json();
    const parseResult = declinePublicScopeSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { reason, client_name, client_email } = parseResult.data;
    const supabase = await createServerSupabaseClient();

    // 1. Execute atomic PostgreSQL RPC function (Security Definer)
    const { data: rpcResult, error: rpcError } = await supabase.rpc('decline_public_scope', {
      p_token: token,
      p_reason: reason.trim(),
      p_client_name: (client_name || '').trim(),
      p_client_email: (client_email || '').trim(),
    });

    if (rpcError) {
      console.error('RPC decline_public_scope error, attempting admin client fallback:', rpcError);

      const adminSupabase = createAdminSupabaseClient() || supabase;

      if (adminSupabase) {
        const { data: project, error: pError } = await adminSupabase
          .from('projects')
          .select('id, project_name, client_name, client_email, owner_id, scope_status, price, currency, revision_requests_used, revision_rounds, declined_at')
          .eq('share_token', token)
          .single();

        if (pError || !project) {
          return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
        }

        if (project.scope_status === 'scope_approved') {
          return NextResponse.json(
            { error: 'This scope has already been approved and cannot be declined' },
            { status: 409 }
          );
        }

        const nowStr = new Date().toISOString();
        const effectiveName = client_name?.trim() || project.client_name || 'Client';
        const effectiveEmail = client_email?.trim() || project.client_email || '';
        const isUpdate = project.scope_status === 'scope_declined';

        if (!isUpdate) {
          const used = project.revision_requests_used || 0;
          const allowed = project.revision_rounds || 2;

          if (used >= allowed) {
            return NextResponse.json(
              {
                error: `Revision limit reached. You've used all ${allowed} included revision requests for this project. Additional changes can be submitted as a Change Request.`,
                limit_reached: true,
                revision_requests_used: used,
                revision_rounds: allowed,
              },
              { status: 400 }
            );
          }
        }

        const newUsed = isUpdate ? (project.revision_requests_used || 0) : ((project.revision_requests_used || 0) + 1);

        // Update project status (non-destructive)
        const { error: updateError } = await adminSupabase
          .from('projects')
          .update({
            scope_status: 'scope_declined',
            status: 'scope_declined',
            revision_requests_used: newUsed,
            declined_at: isUpdate ? (project.declined_at || nowStr) : nowStr,
            declined_by_name: effectiveName,
            declined_by_email: effectiveEmail,
            client_name: effectiveName,
            client_email: effectiveEmail,
            decline_reason: reason.trim(),
            updated_at: nowStr,
          })
          .eq('id', project.id);

        if (updateError) {
          console.error('Admin update project error:', updateError);
          return NextResponse.json(
            { error: updateError.message || 'Failed to record scope decline' },
            { status: 500 }
          );
        }

        // Insert into activity_events table
        if (!isUpdate) {
          await adminSupabase.from('activity_events').insert({
            project_id: project.id,
            event_type: 'scope_declined',
            actor_type: 'client',
            actor_id: effectiveName,
            metadata: {
              decline_reason: reason.trim(),
              client_name: effectiveName,
              client_email: client_email?.trim() || project.client_email || '',
              declined_at: nowStr,
              revision_number: newUsed,
              revision_rounds: project.revision_rounds || 2,
            },
          });

          // Trigger Notifications via Unified Notification Engine (Email & SMS)
          dispatchActivityNotification({
            projectId: project.id,
            eventType: 'scope_declined',
            metadata: {
              decline_reason: reason.trim(),
              client_name: effectiveName,
              declined_at: nowStr,
            },
          }).catch((e) => console.error('Notification dispatch error:', e));
        }

        return NextResponse.json({
          success: true,
          declined_at: nowStr,
          client_name: effectiveName,
          decline_reason: reason.trim(),
          revision_requests_used: newUsed,
          revision_rounds: project.revision_rounds || 2,
        });
      }

      // If adminSupabase is not available, surface the actual database error message
      return NextResponse.json(
        { error: rpcError.message || 'Database error while recording scope decline.' },
        { status: 400 }
      );
    }

    if (!rpcResult?.success) {
      return NextResponse.json(
        {
          error: rpcResult?.error || 'Failed to record scope decline',
          limit_reached: rpcResult?.limit_reached,
          revision_requests_used: rpcResult?.revision_requests_used,
          revision_rounds: rpcResult?.revision_rounds,
        },
        { status: rpcResult?.code || 400 }
      );
    }

    // Trigger Notifications with RPC returned details
    if (rpcResult?.project_id && !rpcResult?.is_update) {
      dispatchActivityNotification({
        eventId: rpcResult.activity_event_id,
        projectId: rpcResult.project_id,
        eventType: 'scope_declined',
        metadata: {
          decline_reason: reason.trim(),
          client_name: rpcResult.client_name,
          declined_at: rpcResult.declined_at,
        },
      }).catch((e) => console.error('Notification dispatch error:', e));
    }

    return NextResponse.json({
      success: true,
      declined_at: rpcResult.declined_at,
      client_name: rpcResult.client_name,
      decline_reason: rpcResult.decline_reason,
      revision_requests_used: rpcResult.revision_requests_used,
      revision_rounds: rpcResult.revision_rounds,
    });
  } catch (err: any) {
    console.error('Scope decline unhandled error:', err);
    return NextResponse.json(
      { error: err.message || "Couldn't record scope decline. Please try again." },
      { status: 500 }
    );
  }
}
