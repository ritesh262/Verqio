import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBaseUrlFromRequest } from '@/lib/url';

async function handleBriefLink(req: NextRequest, forceRegenerate: boolean = false) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized. Please sign in to get your project brief link.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const shouldRegenerate = forceRegenerate || searchParams.get('regenerate') === 'true';

    let briefToken: string | null = null;

    // 1. Check Supabase profiles table for existing brief_token
    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('id, brief_token, full_name, email, currency')
      .eq('id', user.id)
      .maybeSingle();

    if (profError) {
      console.error('[Freelancer Brief-Link] Supabase profiles SELECT error:', {
        httpStatus: 500,
        code: profError.code,
        message: profError.message,
        details: profError.details,
        hint: profError.hint,
        userId: user.id,
      });
      return NextResponse.json(
        { error: 'Unable to load your project brief link. Please try again.' },
        { status: 500 }
      );
    }

    if (profile?.brief_token && !shouldRegenerate) {
      briefToken = profile.brief_token;
    }

    // 2. If no token exists in database or regeneration was requested, generate a fresh token and persist it
    if (!briefToken || shouldRegenerate) {
      const generatedToken = `req_${crypto.randomBytes(12).toString('hex')}`;

      if (profile) {
        // Profile row exists -> update brief_token
        const { data: updatedProfile, error: updateError } = await supabase
          .from('profiles')
          .update({
            brief_token: generatedToken,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id)
          .select('brief_token')
          .single();

        if (updateError) {
          console.error('[Freelancer Brief-Link] Supabase profiles UPDATE error:', {
            httpStatus: 500,
            code: updateError.code,
            message: updateError.message,
            details: updateError.details,
            hint: updateError.hint,
            userId: user.id,
          });
          return NextResponse.json(
            { error: 'Unable to save your project brief link. Please try again.' },
            { status: 500 }
          );
        }

        briefToken = updatedProfile?.brief_token || generatedToken;
      } else {
        // Profile row does not exist yet -> create profile row with brief_token
        const fullName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Freelancer';

        const { data: insertedProfile, error: insertError } = await supabase
          .from('profiles')
          .insert({
            id: user.id,
            email: user.email || '',
            full_name: fullName,
            currency: 'USD',
            brief_token: generatedToken,
            updated_at: new Date().toISOString(),
          })
          .select('brief_token')
          .single();

        if (insertError) {
          console.error('[Freelancer Brief-Link] Supabase profiles INSERT error:', {
            httpStatus: 500,
            code: insertError.code,
            message: insertError.message,
            details: insertError.details,
            hint: insertError.hint,
            userId: user.id,
          });
          return NextResponse.json(
            { error: 'Unable to create your profile and project brief link. Please try again.' },
            { status: 500 }
          );
        }

        briefToken = insertedProfile?.brief_token || generatedToken;
      }
    }

    // Compute base URL dynamically from incoming request
    const appUrl = getBaseUrlFromRequest(req);
    const cleanBaseUrl = appUrl.replace(/\/+$/, '');
    const shareUrl = `${cleanBaseUrl}/request/${briefToken}`;

    return NextResponse.json({
      token: briefToken,
      share_url: shareUrl,
      regenerated: shouldRegenerate,
    });
  } catch (err: any) {
    console.error('[Freelancer Brief-Link] Unexpected fatal error:', err);
    return NextResponse.json(
      { error: 'Unable to create your project brief link. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleBriefLink(req, false);
}

export async function POST(req: NextRequest) {
  return handleBriefLink(req, true);
}
