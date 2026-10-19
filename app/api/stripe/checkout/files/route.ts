import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getStripeServer, FILES_ADDON_PRICE_INR, FILES_ADDON_NAME } from '@/lib/stripe/client';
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

    let projectId: string | undefined;
    try {
      const body = await req.json();
      projectId = body?.projectId;
    } catch {
      // Body is optional
    }

    // 1. Duplicate Subscription Check: Prevent duplicate active Files subscriptions
    const { data: existingAddon } = await supabase
      .from('user_addons')
      .select('id, status, stripe_subscription_id')
      .eq('user_id', user.id)
      .eq('addon', FILES_ADDON_NAME)
      .maybeSingle();

    if (
      existingAddon &&
      (existingAddon.status === 'active' || existingAddon.status === 'trialing')
    ) {
      return NextResponse.json(
        {
          error: 'Verqio Files is already active on your account.',
          code: 'ALREADY_ACTIVE',
        },
        { status: 400 }
      );
    }

    // 2. Stripe Client Setup
    let stripe;
    try {
      stripe = getStripeServer();
    } catch (err: any) {
      console.error('Stripe initialization error:', err);
      return NextResponse.json(
        {
          error: 'Stripe payments are not configured. Please set STRIPE_SECRET_KEY in server environment.',
          code: 'STRIPE_NOT_CONFIGURED',
        },
        { status: 500 }
      );
    }

    const appUrl = getBaseUrlFromRequest(req);

    // 3. Retrieve or Create Stripe Customer (Reuse existing customer across core and add-ons)
    let customerId: string | null = null;

    // Check subscriptions table
    const { data: coreSub } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (coreSub?.stripe_customer_id) {
      customerId = coreSub.stripe_customer_id;
    }

    // Check existing user_addons record
    if (!customerId && existingAddon) {
      const { data: addonWithCustomer } = await supabase
        .from('user_addons')
        .select('stripe_customer_id')
        .eq('user_id', user.id)
        .eq('addon', FILES_ADDON_NAME)
        .maybeSingle();
      if (addonWithCustomer?.stripe_customer_id) {
        customerId = addonWithCustomer.stripe_customer_id;
      }
    }

    // Create new Stripe customer if not found
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          supabase_user_id: user.id,
        },
      });
      customerId = customer.id;
    }

    const priceId = process.env.STRIPE_FILES_PRICE_ID;

    // 4. Construct Return URLs
    const successPath = projectId
      ? `/projects/${projectId}?files_addon=success&session_id={CHECKOUT_SESSION_ID}`
      : `/dashboard?files_addon=success&session_id={CHECKOUT_SESSION_ID}`;

    const cancelPath = projectId
      ? `/projects/${projectId}?files_addon=cancelled`
      : `/dashboard?files_addon=cancelled`;

    // 5. Create Checkout Session for InScope Files Add-on
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: priceId
        ? [{ price: priceId, quantity: 1 }]
        : [
            {
              price_data: {
                currency: 'inr',
                product_data: {
                  name: 'InScope Files Add-on',
                  description: '5 GB secure project storage with 25 MB max file size for all your projects.',
                },
                unit_amount: FILES_ADDON_PRICE_INR,
                recurring: {
                  interval: 'month',
                },
              },
              quantity: 1,
            },
          ],
      success_url: `${appUrl}${successPath}`,
      cancel_url: `${appUrl}${cancelPath}`,
      client_reference_id: user.id,
      metadata: {
        supabase_user_id: user.id,
        addon: FILES_ADDON_NAME,
        project_id: projectId || '',
      },
      subscription_data: {
        metadata: {
          supabase_user_id: user.id,
          addon: FILES_ADDON_NAME,
        },
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    console.error('InScope Files Stripe Checkout Error:', err);
    return NextResponse.json(
      { error: err?.message || "Couldn't create checkout session. Please try again." },
      { status: 500 }
    );
  }
}
