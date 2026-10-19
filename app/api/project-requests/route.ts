import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createProjectRequestSchema } from '@/lib/validations/schemas';
import { dispatchActivityNotification } from '@/lib/notifications/engine';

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

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get('status') || 'all';
    const roleParam = searchParams.get('role'); // 'freelancer' | 'client' | null

    let query = supabase.from('project_requests').select('*');

    if (roleParam === 'client') {
      if (user.email) {
        query = query.or(`client_id.eq.${user.id},client_email.eq.${user.email}`);
      } else {
        query = query.eq('client_id', user.id);
      }
    } else if (roleParam === 'freelancer') {
      query = query.eq('freelancer_id', user.id);
    } else {
      // Default: match user as either assigned freelancer or submitting client
      if (user.email) {
        query = query.or(`freelancer_id.eq.${user.id},client_id.eq.${user.id},client_email.eq.${user.email}`);
      } else {
        query = query.or(`freelancer_id.eq.${user.id},client_id.eq.${user.id}`);
      }
    }

    query = query.order('created_at', { ascending: false });

    const { data: allUserRequests, error: queryError } = await query;

    if (queryError) {
      console.error('[ProjectRequests GET] Supabase query failure:', {
        code: queryError.code,
        message: queryError.message,
        details: queryError.details,
        hint: queryError.hint,
        userId: user.id,
      });
      return NextResponse.json(
        { error: 'Unable to load project requests. Please try again.' },
        { status: 500 }
      );
    }

    const requests = allUserRequests || [];

    // Compute accurate global counts across ALL user requests from database
    const pendingCount = requests.filter((r) => r.status === 'pending_review').length;
    const clarificationCount = requests.filter((r) => r.status === 'clarification_requested').length;
    const acceptedCount = requests.filter((r) => r.status === 'accepted' || r.status === 'converted').length;
    const declinedCount = requests.filter((r) => r.status === 'declined').length;

    // Filter requests for response by requested status if specified
    const normalizedStatus = (statusParam || 'all').toLowerCase().trim();
    const filteredRequests =
      normalizedStatus !== 'all' && normalizedStatus !== ''
        ? requests.filter((r) => {
            if (normalizedStatus === 'accepted' || normalizedStatus === 'converted') {
              return r.status === 'accepted' || r.status === 'converted';
            }
            if (normalizedStatus === 'pending' || normalizedStatus === 'pending_review') {
              return r.status === 'pending_review';
            }
            if (normalizedStatus === 'clarification' || normalizedStatus === 'clarification_requested') {
              return r.status === 'clarification_requested';
            }
            if (normalizedStatus === 'declined') {
              return r.status === 'declined';
            }
            return r.status === normalizedStatus;
          })
        : requests;

    return NextResponse.json({
      requests: filteredRequests,
      counts: {
        total: requests.length,
        pending: pendingCount,
        clarification: clarificationCount,
        accepted: acceptedCount,
        declined: declinedCount,
      },
    });
  } catch (err: any) {
    console.error('[ProjectRequests GET] Fatal server error:', err);
    return NextResponse.json(
      { error: 'Unable to load project requests. Please try again.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const rawBody = await req.json();
    const validation = createProjectRequestSchema.safeParse(rawBody);

    if (!validation.success) {
      const firstError = validation.error.issues?.[0]?.message || 'Invalid project request data';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const {
      freelancer_id,
      client_name,
      client_email,
      client_phone,
      whatsapp_number,
      title,
      description,
      deliverables,
      target_deadline,
      estimated_budget,
      currency,
      additional_requirements,
    } = validation.data;

    const phone = whatsapp_number || client_phone || null;

    // Strictly persist to Supabase project_requests
    const { data: createdRequest, error: insertError } = await supabase
      .from('project_requests')
      .insert({
        freelancer_id,
        client_id: user?.id || null,
        project_id: null,
        client_name,
        client_email,
        client_phone: phone,
        whatsapp_number: phone,
        title,
        description,
        deliverables: deliverables || '',
        target_deadline: target_deadline || null,
        estimated_budget: estimated_budget !== undefined ? estimated_budget : null,
        currency,
        additional_requirements: additional_requirements || '',
        status: 'pending_review',
      })
      .select()
      .single();

    if (insertError || !createdRequest) {
      console.error('[ProjectRequests POST] Supabase insert failure:', {
        code: insertError?.code,
        message: insertError?.message,
        details: insertError?.details,
        hint: insertError?.hint,
      });
      return NextResponse.json(
        { error: 'Unable to save project request. Please try again.' },
        { status: 500 }
      );
    }

    // Only dispatch notification and activity event after confirmed database persistence
    void (async () => {
      try {
        await supabase.from('activity_events').insert({
          project_id: null,
          event_type: 'project_request_submitted',
          actor_type: 'client',
          actor_id: user?.id || 'guest',
          metadata: {
            request_id: createdRequest.id,
            freelancer_id,
            client_name,
            client_email,
            client_phone: phone,
            whatsapp_number: phone,
            title,
            estimated_budget,
            currency,
          },
        });
      } catch {
        // Failure isolation
      }

      try {
        await dispatchActivityNotification({
          eventId: `project_request_submitted_${createdRequest.id}`,
          projectId: createdRequest.id,
          eventType: 'project_request_submitted' as any,
          metadata: {
            request_id: createdRequest.id,
            freelancer_id,
            client_name,
            client_email,
            client_phone: phone,
            whatsapp_number: phone,
            title,
            description,
            estimated_budget,
            currency,
          },
        });
      } catch {
        // Failure isolation
      }
    })();

    return NextResponse.json({ request: createdRequest }, { status: 201 });
  } catch (err: any) {
    console.error('[ProjectRequests POST] Fatal server error:', err);
    return NextResponse.json(
      { error: 'Unable to save project request. Please try again.' },
      { status: 500 }
    );
  }
}
