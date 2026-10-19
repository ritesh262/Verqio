import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { verifyPhoneVerificationCode } from '@/lib/twilio/verify';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { phoneNumber, code } = body;

    if (!phoneNumber || !code) {
      return NextResponse.json({ error: 'Phone number and verification code are required' }, { status: 400 });
    }

    const result = await verifyPhoneVerificationCode({
      userId: user.id,
      phoneNumber: String(phoneNumber).trim(),
      code: String(code).trim(),
      supabaseClient: supabase,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Verification failed' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      verified: true,
      message: 'Phone number successfully verified!',
    });
  } catch (err: any) {
    console.error('Verify code API error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
