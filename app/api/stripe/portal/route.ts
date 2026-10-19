import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getStripeServer } from '@/lib/stripe/client';
import { getBaseUrlFromRequest } from '@/lib/url';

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

    const { data: sub } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id, plan')
      .eq('user_id', user.id)
      .single();

    if (!sub || !sub.stripe_customer_id) {
      return NextResponse.json(
        { error: 'No active Stripe billing customer found for this account.' },
        { status: 400 }
      );
    }

    const stripe = getStripeServer();
    const appUrl = getBaseUrlFromRequest(req);

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${appUrl}/settings`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err: any) {
    console.error('Stripe Portal Error:', err);
    return NextResponse.json(
      { error: "Couldn't open billing portal. Please try again." },
      { status: 500 }
    );
  }
}
