import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { z } from 'zod';
import { currencySchema, futureOrTodayDateStringSchema } from '@/lib/validations/schemas';

const publicBriefSubmitSchema = z.object({
  client_name: z.string().trim().min(1, 'Your name is required').max(100, 'Name cannot exceed 100 characters'),
  client_email: z.string().trim().email('Valid email is required').max(255),
  client_phone: z.string().trim().max(30).optional().or(z.literal('')).nullable(),
  whatsapp_number: z.string().trim().max(30).optional().or(z.literal('')).nullable(),
  title: z.string().trim().min(1, 'Project name is required').max(100, 'Project name cannot exceed 100 characters'),
  description: z.string().trim().min(1, 'Project brief is required').max(2000, 'Project brief cannot exceed 2,000 characters'),
  deliverables: z.string().trim().max(1000, 'Deliverables cannot exceed 1,000 characters').optional().default(''),
  target_deadline: futureOrTodayDateStringSchema.optional().or(z.literal('')).nullable(),
  estimated_budget: z.coerce.number().min(0, 'Budget cannot be negative').max(10000000, 'Budget exceeds limit').optional().nullable(),
  currency: currencySchema.default('USD'),
  additional_requirements: z.string().trim().max(1500, 'Additional requirements cannot exceed 1,500 characters').optional().default(''),
});

async function resolveFreelancerByToken(token: string) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const cleanToken = decodeURIComponent(token).trim();
  if (cleanToken.length < 4) {
    return null;
  }

  // 1. Try createAdminSupabaseClient if service role key is configured
  const adminClient = createAdminSupabaseClient();
  if (adminClient) {
    try {
      const { data: profile, error } = await adminClient
        .from('profiles')
        .select('id, full_name, currency')
        .eq('brief_token', cleanToken)
        .maybeSingle();

      if (!error && profile) {
        return {
          freelancer_id: profile.id,
          freelancer_name: profile.full_name || 'Freelancer',
          currency: profile.currency || 'USD',
        };
      }
    } catch (err) {
      console.error('[Public Brief API] Admin client lookup error:', err);
    }
  }

  // 2. Try PostgreSQL SECURITY DEFINER RPC 'get_public_brief_by_token'
  try {
    const supabase = await createServerSupabaseClient();
    if (typeof supabase?.rpc === 'function') {
      const { data: rpcData, error: rpcError } = await supabase.rpc('get_public_brief_by_token', {
        p_token: cleanToken,
      });

      if (!rpcError && rpcData) {
        const parsed = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
        if (parsed?.freelancer_id) {
          return {
            freelancer_id: parsed.freelancer_id,
            freelancer_name: parsed.freelancer_name || 'Freelancer',
            currency: parsed.currency || 'USD',
          };
        }
      }
    }
  } catch (err) {
    console.error('[Public Brief API] RPC lookup error:', err);
  }

  // 3. Fallback to direct SELECT on profiles via server client (works if RLS policy allows brief_token select)
  try {
    const supabase = await createServerSupabaseClient();
    const query = supabase
      .from('profiles')
      .select('id, full_name, currency')
      .eq('brief_token', cleanToken);

    const { data: profile, error } = typeof query?.maybeSingle === 'function'
      ? await query.maybeSingle()
      : typeof query?.single === 'function'
      ? await query.single()
      : { data: null, error: { message: 'Query method not supported' } };

    if (!error && profile) {
      return {
        freelancer_id: profile.id,
        freelancer_name: profile.full_name || 'Freelancer',
        currency: profile.currency || 'USD',
      };
    }
  } catch (err) {
    console.error('[Public Brief API] Direct select error:', err);
  }

  return null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> | { token: string } }
) {
  try {
    const resolvedParams = await params;
    const rawToken = resolvedParams?.token || '';
    const cleanToken = decodeURIComponent(rawToken).trim();

    const resolved = await resolveFreelancerByToken(cleanToken);

    if (!resolved) {
      console.warn(`[Public Brief GET] Token invalid or expired: "${cleanToken}"`);
      return NextResponse.json(
        { valid: false, already_submitted: false, error: 'This project brief link is no longer available.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      valid: true,
      already_submitted: false,
      freelancer_name: resolved.freelancer_name,
      currency: resolved.currency,
    });
  } catch (err: any) {
    console.error('[Public Brief GET] Unexpected fatal error:', err);
    return NextResponse.json(
      { valid: false, already_submitted: false, error: 'This project brief link is no longer available.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> | { token: string } }
) {
  try {
    const resolvedParams = await params;
    const rawToken = resolvedParams?.token || '';
    const cleanToken = decodeURIComponent(rawToken).trim();

    const resolved = await resolveFreelancerByToken(cleanToken);

    if (!resolved) {
      console.warn(`[Public Brief POST] Token invalid or expired: "${cleanToken}"`);
      return NextResponse.json(
        { error: 'This project brief link is no longer available or has expired.' },
        { status: 404 }
      );
    }

    const rawBody = await req.json();
    const validation = publicBriefSubmitSchema.safeParse(rawBody);

    if (!validation.success) {
      const firstError = validation.error.issues?.[0]?.message || 'Invalid project brief details';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const {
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
    const adminClient = createAdminSupabaseClient();
    const supabase = adminClient || (await createServerSupabaseClient());

    // 1. Strictly insert into Supabase project_requests
    const { data: createdRequest, error: insertError } = await supabase
      .from('project_requests')
      .insert({
        freelancer_id: resolved.freelancer_id,
        client_id: null,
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
        currency: currency || resolved.currency,
        additional_requirements: additional_requirements || '',
        status: 'pending_review',
      })
      .select()
      .single();

    if (insertError || !createdRequest) {
      console.error('[Public Brief POST] Database insert error:', insertError);
      return NextResponse.json(
        { error: "Unable to save project request in database. Please try again." },
        { status: 500 }
      );
    }

    // 2. Rotate freelancer's active brief token in profiles to close intake session
    const nextToken = `req_${crypto.randomBytes(12).toString('hex')}`;
    try {
      if (adminClient) {
        await adminClient
          .from('profiles')
          .update({
            brief_token: nextToken,
            updated_at: new Date().toISOString(),
          })
          .eq('id', resolved.freelancer_id);
      } else {
        const serverClient = await createServerSupabaseClient();
        try {
          if (typeof serverClient?.rpc === 'function') {
            await serverClient.rpc('rotate_freelancer_brief_token', {
              p_freelancer_id: resolved.freelancer_id,
              p_new_token: nextToken,
            });
          }
        } catch {
          // Fallback to direct update
        }
        await serverClient
          .from('profiles')
          .update({
            brief_token: nextToken,
            updated_at: new Date().toISOString(),
          })
          .eq('id', resolved.freelancer_id);
      }
    } catch (tokenErr) {
      console.error('[Public Brief POST] Error rotating brief token in profile:', tokenErr);
    }

    // 3. Dispatch activity notification to freelancer
    void (async () => {
      try {
        await supabase.from('activity_events').insert({
          project_id: null,
          event_type: 'project_request_submitted',
          actor_type: 'client',
          actor_id: 'guest',
          metadata: {
            request_id: createdRequest.id,
            freelancer_id: resolved.freelancer_id,
            client_name,
            client_email,
            client_phone: phone,
            whatsapp_number: phone,
            title,
            estimated_budget,
            currency: currency || resolved.currency,
          },
        });
      } catch {
        // Isolation
      }

      try {
        await dispatchActivityNotification({
          eventId: `project_request_submitted_${createdRequest.id}`,
          projectId: createdRequest.id,
          eventType: 'project_request_submitted' as any,
          metadata: {
            request_id: createdRequest.id,
            freelancer_id: resolved.freelancer_id,
            client_name,
            client_email,
            client_phone: phone,
            whatsapp_number: phone,
            title,
            description,
            estimated_budget,
            currency: currency || resolved.currency,
          },
        });
      } catch {
        // Isolation
      }
    })();

    return NextResponse.json({
      success: true,
      request_id: createdRequest.id,
      client_name: createdRequest.client_name,
      submitted_at: createdRequest.created_at,
    }, { status: 201 });
  } catch (err: any) {
    console.error('[Public Brief POST] Fatal error:', err);
    return NextResponse.json(
      { error: "We couldn't submit your project brief. Please try again." },
      { status: 500 }
    );
  }
}
