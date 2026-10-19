import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getStripeServer, PRO_PLAN_PRICE_USD, PRO_PLAN_ANNUAL_PRICE_USD } from '@/lib/stripe/client';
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

    let interval: 'month' | 'year' = 'month';
    try {
      const body = await req.json();
      if (body?.interval === 'year' || body?.period === 'year') {
        interval = 'year';
      }
    } catch {
      // Body may be empty if called without JSON payload
    }

    const stripe = getStripeServer();
    const appUrl = getBaseUrlFromRequest(req);

    // 1. Check existing subscription record
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id, plan, status')
      .eq('user_id', user.id)
      .single();

    let customerId = sub?.stripe_customer_id;

    if (!customerId) {
      // Create Stripe Customer
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          supabase_user_id: user.id,
        },
      });
      customerId = customer.id;

      await supabase
        .from('subscriptions')
        .upsert({
          user_id: user.id,
          stripe_customer_id: customerId,
          status: 'free',
          plan: 'free',
          updated_at: new Date().toISOString(),
        });
    }

    const priceId = interval === 'year'
      ? (process.env.STRIPE_PRO_ANNUAL_PRICE_ID || process.env.STRIPE_PRO_PRICE_ID)
      : process.env.STRIPE_PRO_PRICE_ID;

    const isAnnual = interval === 'year';

    // Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: priceId
        ? [{ price: priceId, quantity: 1 }]
        : [
            {
              price_data: {
                currency: 'usd',
                product_data: {
                  name: isAnnual ? 'Verqio Pro Annual Subscription' : 'Verqio Pro Subscription',
                  description: isAnnual
                    ? 'Unlimited projects, unlimited clients, custom revisions, full finance management & priority support ($120/year).'
                    : 'Unlimited projects, unlimited clients, custom revisions, full finance management & priority support ($12/month).',
                },
                unit_amount: isAnnual ? PRO_PLAN_ANNUAL_PRICE_USD : PRO_PLAN_PRICE_USD,
                recurring: {
                  interval,
                },
              },
              quantity: 1,
            },
          ],
      success_url: `${appUrl}/dashboard?upgrade=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/dashboard?upgrade=cancelled`,
      client_reference_id: user.id,
      metadata: {
        supabase_user_id: user.id,
        plan: 'pro',
        interval,
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    console.error('Stripe Checkout Error:', err);
    return NextResponse.json(
      { error: "Couldn't create checkout session. Please try again." },
      { status: 500 }
    );
  }
}
