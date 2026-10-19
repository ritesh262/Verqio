import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { publicViewRatelimit, checkRateLimit } from '@/lib/upstash/ratelimit';
import { tokenParamSchema } from '@/lib/validations/schemas';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    const tokenCheck = tokenParamSchema.safeParse(token);
    if (!tokenCheck.success) {
      return NextResponse.json({ error: 'Change request not found' }, { status: 404 });
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateLimit = await checkRateLimit(publicViewRatelimit(), ip);
    if (!rateLimit.success) {
      return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
    }

    const supabase = await createServerSupabaseClient();

    // Query Change Request with Project and Profile details
    const { data: cr, error: crError } = await supabase
      .from('change_requests')
      .select(`
        *,
        projects (
          id,
          project_name,
          client_name,
          price,
          currency,
          deadline,
          owner_id
        )
      `)
      .eq('share_token', token)
      .single();

    if (crError || !cr || !cr.projects) {
      return NextResponse.json({ error: 'Change request not found' }, { status: 404 });
    }

    const project = cr.projects as any;
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', project.owner_id)
      .single();

    // Fetch other approved change requests to compute accurate baseline
    const { data: approvedCRs } = await supabase
      .from('change_requests')
      .select('additional_price')
      .eq('project_id', project.id)
      .eq('status', 'approved')
      .neq('id', cr.id);

    const prevApprovedTotal = (approvedCRs || []).reduce(
      (sum, item) => sum + Number(item.additional_price || 0),
      0
    );

    const baseline = Number(project.price) + prevApprovedTotal;

    // Fetch negotiations for this CR
    const { data: negotiations } = await supabase
      .from('change_request_negotiations')
      .select('*')
      .eq('change_request_id', cr.id)
      .order('created_at', { ascending: true });

    return NextResponse.json({
      change_request: {
        id: cr.id,
        project_id: project.id,
        project_share_token: project.share_token,
        share_token: cr.share_token,
        request_number: cr.request_number,
        title: cr.title,
        description: cr.description,
        additional_price: Number(cr.additional_price || 0),
        additional_days: Number(cr.additional_days || 0),
        status: cr.status,
        requested_by: cr.requested_by || 'freelancer',
        declined_by: cr.declined_by || null,
        decline_reason: cr.decline_reason || null,
        freelancer_message: cr.freelancer_message || null,
        client_message: cr.client_message || null,
        approved_at: cr.approved_at,
        project_name: project.project_name,
        client_name: project.client_name,
        freelancer_name: profile?.full_name || 'Freelancer',
        currency: project.currency,
        deadline: project.deadline || null,
        original_price: Number(project.price),
        baseline_price: baseline,
        new_total_price: baseline + Number(cr.additional_price || 0),
        negotiations: negotiations || [],
      },
    });
  } catch (err: any) {
    console.error('Public CR GET error:', err);
    return NextResponse.json({ error: 'Failed to retrieve change request' }, { status: 500 });
  }
}
