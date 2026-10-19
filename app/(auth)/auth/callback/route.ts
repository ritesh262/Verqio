import { NextRequest, NextResponse } from 'next/server';
import { type EmailOtpType } from '@supabase/supabase-js';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBaseUrlFromRequest } from '@/lib/url';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const token_hash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const rawNext = requestUrl.searchParams.get('next') || '/dashboard';
  const errorDescription = requestUrl.searchParams.get('error_description');

  const origin = getBaseUrlFromRequest(request);

  // Prevent open redirect vulnerabilities
  let next = rawNext;
  if (!next.startsWith('/') || next.startsWith('//')) {
    next = '/dashboard';
  }

  // Handle errors sent from Supabase Auth
  if (errorDescription) {
    console.error('Auth callback error description:', errorDescription);
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(errorDescription)}`, origin)
    );
  }

  // 1. Handle PKCE Code exchange (OAuth & passwordless code flows)
  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
    console.error('Code exchange error:', error);
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error.message || 'Authentication exchange failed')}`, origin)
    );
  }

  // 2. Handle Token Hash & OTP verification (Password recovery & Email confirmations)
  if (token_hash && type) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash, type });
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
    console.error('Token hash OTP verification error:', error);
    return NextResponse.redirect(
      new URL(
        type === 'recovery'
          ? `/forgot-password?error=${encodeURIComponent(error.message || 'Reset link expired or invalid')}`
          : `/login?error=${encodeURIComponent(error.message || 'Verification link expired')}`,
        origin
      )
    );
  }

  // Fallback if no valid code or token_hash was provided
  return NextResponse.redirect(new URL(`/login?error=invalid_auth_link`, origin));
}
