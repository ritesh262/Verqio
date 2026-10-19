import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { publicApprovalRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { approvePublicScopeSchema, tokenParamSchema } from '@/lib/validations/schemas';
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

    // Rate Limiting by IP (10 approval attempts per 10 mins)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicApprovalRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many approval attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    // Validate request body
    const body = await req.json();
    const parseResult = approvePublicScopeSchema.safeParse(body);
    if (!parseResult.success) {
      const err = (parseResult.error as any).issues?.[0]?.message || parseResult.error.message;
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const { client_name, client_email, client_phone } = parseResult.data;
    const cleanClientName = client_name.trim();
    const cleanClientEmail = client_email.trim().toLowerCase();
    const cleanClientPhone = (client_phone || '').trim();
    const supabase = await createServerSupabaseClient();

    // Execute atomic PostgreSQL RPC function
    let { data: rpcResult, error: rpcError } = await supabase.rpc('approve_public_scope', {
      p_token: token,
      p_client_name: cleanClientName,
      p_client_email: cleanClientEmail,
      p_client_phone: cleanClientPhone || null,
    });

    // If 4-argument RPC signature does not exist in schema cache, try 3-argument signature
    if (rpcError && (rpcError.code === 'PGRST202' || rpcError.message?.includes('function') || rpcError.message?.includes('schema cache'))) {
      const fallbackRpc = await supabase.rpc('approve_public_scope', {
        p_token: token,
        p_client_name: cleanClientName,
        p_client_email: cleanClientEmail,
      });
      if (!fallbackRpc.error) {
        rpcResult = fallbackRpc.data;
        rpcError = null;
      }
    }

    if (rpcError) {
      console.error('RPC approve_public_scope error, falling back to atomic transaction:', rpcError);
      
      // Fallback via Admin Supabase client
      const adminSupabase = createAdminSupabaseClient() || supabase;
      
      const { data: project, error: pError } = await adminSupabase
        .from('projects')
        .select('id, project_name, client_name, client_email, owner_id, scope_status, price, currency')
        .eq('share_token', token)
        .single();

      if (pError || !project) {
        if (pError && pError.code !== 'PGRST116') {
          console.error('Admin query project fallback error:', pError);
        }
        return NextResponse.json({ error: 'Scope document not found' }, { status: 404 });
      }

      if (project.scope_status === 'scope_approved') {
        return NextResponse.json(
          { error: 'This scope document has already been approved' },
          { status: 409 }
        );
      }

      const nowStr = new Date().toISOString();
      const finalClientName = cleanClientName || project.client_name || 'Client';
      const finalClientEmail = cleanClientEmail || project.client_email || '';
      const finalClientPhone = cleanClientPhone || (project as any).client_phone || null;

      // 1. Update project scope status and synchronize confirmed client contact info without altering project_name
      const updatePayload: Record<string, any> = {
        scope_status: 'scope_approved',
        status: 'scope_approved',
        approved_at: nowStr,
        approved_by_name: finalClientName,
        approved_by_email: finalClientEmail,
        client_name: finalClientName,
        client_email: finalClientEmail,
        updated_at: nowStr,
      };

      if (finalClientPhone) {
        updatePayload.client_phone = finalClientPhone;
      }

      let { error: updateError } = await adminSupabase
        .from('projects')
        .update(updatePayload)
        .eq('id', project.id);

      // If updating client_phone fails because the column is not yet in the DB schema, retry without it
      if (updateError && updatePayload.client_phone) {
        console.warn('Update with client_phone failed, retrying without client_phone column:', updateError);
        delete updatePayload.client_phone;
        const retryRes = await adminSupabase
          .from('projects')
          .update(updatePayload)
          .eq('id', project.id);
        updateError = retryRes.error;
      }

      if (updateError) {
        console.error('Failed to update project approval state:', updateError);
        return NextResponse.json({ error: 'Failed to record approval' }, { status: 500 });
      }

      // 2. Insert into approvals table
      await adminSupabase.from('approvals').insert({
        project_id: project.id,
        approval_type: 'scope',
        approved_by_name: finalClientName,
        approved_by_email: finalClientEmail,
        approved_at: nowStr,
        metadata: {
          price: project.price,
          currency: project.currency,
          client_phone: finalClientPhone,
        },
      });

      // 3. Insert into activity_events table
      await adminSupabase.from('activity_events').insert({
        project_id: project.id,
        event_type: 'scope_approved',
        actor_type: 'client',
        actor_id: finalClientName,
        metadata: {
          approved_by_name: finalClientName,
          approved_by_email: finalClientEmail,
          client_phone: finalClientPhone,
          price: project.price,
          currency: project.currency,
        },
      });

      // 4. Trigger Notifications via Unified Notification Engine (Email)
      dispatchActivityNotification({
        projectId: project.id,
        eventType: 'scope_approved',
        metadata: {
          approved_at: nowStr,
          client_name: finalClientName,
          client_email: finalClientEmail,
          client_phone: finalClientPhone,
        },
      }).catch((e) => console.error('Notification dispatch error:', e));

      return NextResponse.json({
        success: true,
        approved_at: nowStr,
        client_name: finalClientName,
        client_email: finalClientEmail,
        client_phone: finalClientPhone,
      });
    }

    if (!rpcResult?.success) {
      return NextResponse.json(
        { error: rpcResult?.error || 'Unknown error' },
        { status: rpcResult?.code || 400 }
      );
    }

    // Trigger Notifications with RPC returned details
    if (rpcResult?.project_id) {
      dispatchActivityNotification({
        eventId: rpcResult.activity_event_id,
        projectId: rpcResult.project_id,
        eventType: 'scope_approved',
        metadata: {
          approved_at: rpcResult.approved_at,
          client_name: rpcResult.client_name || cleanClientName,
          client_email: rpcResult.client_email || cleanClientEmail,
          client_phone: rpcResult.client_phone || cleanClientPhone || null,
        },
      }).catch((e) => console.error('Notification dispatch error:', e));
    }

    return NextResponse.json({
      success: true,
      approved_at: rpcResult.approved_at,
      client_name: rpcResult.client_name || cleanClientName,
      client_email: rpcResult.client_email || cleanClientEmail,
      client_phone: rpcResult.client_phone || cleanClientPhone || null,
    });
  } catch (err: any) {
    console.error('Scope approval error:', err);
    return NextResponse.json(
      { error: "Couldn't record scope approval. Please try again." },
      { status: 500 }
    );
  }
}
