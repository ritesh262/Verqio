import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

// Requires authentication within the last 15 minutes for sensitive operations
export async function POST(_req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
    const fifteenMinutesAgo = Date.now() - 15 * 60 * 1000;

    const isRecent = lastSignIn > fifteenMinutesAgo;

    return NextResponse.json({
      verified: isRecent,
      last_sign_in_at: user.last_sign_in_at,
    });
  } catch (err: any) {
    return NextResponse.json({ error: 'Re-authentication check failed' }, { status: 500 });
  }
}
