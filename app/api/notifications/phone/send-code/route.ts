import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { sendPhoneVerificationCode } from '@/lib/twilio/verify';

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
    const { phoneNumber } = body;

    if (!phoneNumber || typeof phoneNumber !== 'string') {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    const result = await sendPhoneVerificationCode({
      userId: user.id,
      phoneNumber: phoneNumber.trim(),
      supabaseClient: supabase,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to send verification code' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: 'Verification code sent successfully',
      simulated: (result as any).simulated,
    });
  } catch (err: any) {
    console.error('Send verification code API error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
