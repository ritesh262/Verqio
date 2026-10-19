import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getStripeServer, FILES_ADDON_NAME } from '@/lib/stripe/client';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  const stripe = getStripeServer();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET is not configured');
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  const signature = req.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    const rawBody = await req.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message);
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
  }

  const adminSupabase = createAdminSupabaseClient();
  if (!adminSupabase) {
    console.error('[Stripe Webhook] Failed to initialize Supabase admin client: missing server environment configuration');
    return NextResponse.json(
      { error: 'Database service unavailable' },
      { status: 500 }
    );
  }

  // 1. Idempotency Check: Prevent duplicate event processing
  const { data: existingEvent } = await adminSupabase
    .from('webhook_events')
    .select('id')
    .eq('event_id', event.id)
    .single();


  if (existingEvent) {
    console.log(`[Stripe Webhook] Event ${event.id} already processed. Skipping duplicate.`);
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id || session.metadata?.supabase_user_id;
        const customerId = session.customer as string;
        const subscriptionId = session.subscription as string;
        const addonType = session.metadata?.addon;

        if (userId) {
          let periodStart: string | null = null;
          let periodEnd: string | null = null;
          let cancelAtPeriodEnd = false;

          if (subscriptionId) {
            const sub: any = await stripe.subscriptions.retrieve(subscriptionId);
            if (sub?.current_period_start) {
              periodStart = new Date(sub.current_period_start * 1000).toISOString();
            }
            if (sub?.current_period_end) {
              periodEnd = new Date(sub.current_period_end * 1000).toISOString();
            }
            cancelAtPeriodEnd = sub?.cancel_at_period_end || false;
          }

          // Case A: Files Add-on Checkout (Target: public.user_addons)
          if (addonType === FILES_ADDON_NAME) {
            await adminSupabase.from('user_addons').upsert(
              {
                user_id: userId,
                addon: FILES_ADDON_NAME,
                status: 'active',
                stripe_subscription_id: subscriptionId,
                stripe_customer_id: customerId,
                current_period_start: periodStart,
                current_period_end: periodEnd,
                cancel_at_period_end: cancelAtPeriodEnd,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id,addon' }
            );

            console.log(`[Stripe Webhook] InScope Files Add-on activated for user ${userId}.`);
          } else {
            // Case B: Core Pro Subscription Checkout (Target: public.subscriptions)
            await adminSupabase
              .from('subscriptions')
              .upsert({
                user_id: userId,
                stripe_customer_id: customerId,
                stripe_subscription_id: subscriptionId,
                status: 'active',
                plan: 'pro',
                current_period_end: periodEnd,
                updated_at: new Date().toISOString(),
              });

            console.log(`[Stripe Webhook] User ${userId} upgraded to PRO plan.`);
          }
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription: any = event.data.object;
        const customerId = subscription.customer as string;
        const status = subscription.status;
        const periodStart = subscription.current_period_start
          ? new Date(subscription.current_period_start * 1000).toISOString()
          : null;
        const periodEnd = subscription.current_period_end
          ? new Date(subscription.current_period_end * 1000).toISOString()
          : null;
        const cancelAtPeriodEnd = subscription.cancel_at_period_end || false;
        const addonType = subscription.metadata?.addon;

        // Check if subscription belongs to user_addons (by metadata or existing subscription_id)
        let isAddon = addonType === FILES_ADDON_NAME;
        if (!isAddon) {
          const { data: addonRecord } = await adminSupabase
            .from('user_addons')
            .select('id')
            .eq('stripe_subscription_id', subscription.id)
            .maybeSingle();
          if (addonRecord) {
            isAddon = true;
          }
        }

        if (isAddon) {
          // Update user_addons table
          const { error: updateError, count } = await adminSupabase
            .from('user_addons')
            .update({
              status,
              current_period_start: periodStart,
              current_period_end: periodEnd,
              cancel_at_period_end: cancelAtPeriodEnd,
              updated_at: new Date().toISOString(),
            })
            .eq('stripe_subscription_id', subscription.id);

          // If not updated by subscription ID yet and metadata has user_id, upsert
          if ((!count || count === 0) && subscription.metadata?.supabase_user_id) {
            await adminSupabase.from('user_addons').upsert(
              {
                user_id: subscription.metadata.supabase_user_id,
                addon: FILES_ADDON_NAME,
                status,
                stripe_subscription_id: subscription.id,
                stripe_customer_id: customerId,
                current_period_start: periodStart,
                current_period_end: periodEnd,
                cancel_at_period_end: cancelAtPeriodEnd,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id,addon' }
            );
          }

          console.log(`[Stripe Webhook] Files add-on subscription updated: ${subscription.id} -> ${status}`);
        } else {
          // Core Plan Subscription update
          const isPro = status === 'active' || status === 'trialing';

          await adminSupabase
            .from('subscriptions')
            .update({
              status,
              plan: isPro ? 'pro' : 'free',
              current_period_end: periodEnd,
              updated_at: new Date().toISOString(),
            })
            .eq('stripe_customer_id', customerId);

          console.log(`[Stripe Webhook] Core subscription updated for customer ${customerId}: ${status}`);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = subscription.customer as string;
        const addonType = subscription.metadata?.addon;

        let isAddon = addonType === FILES_ADDON_NAME;
        if (!isAddon) {
          const { data: addonRecord } = await adminSupabase
            .from('user_addons')
            .select('id')
            .eq('stripe_subscription_id', subscription.id)
            .maybeSingle();
          if (addonRecord) {
            isAddon = true;
          }
        }

        if (isAddon) {
          await adminSupabase
            .from('user_addons')
            .update({
              status: 'canceled',
              updated_at: new Date().toISOString(),
            })
            .eq('stripe_subscription_id', subscription.id);

          console.log(`[Stripe Webhook] Files add-on subscription canceled: ${subscription.id}`);
        } else {
          await adminSupabase
            .from('subscriptions')
            .update({
              status: 'canceled',
              plan: 'free',
              updated_at: new Date().toISOString(),
            })
            .eq('stripe_customer_id', customerId);

          console.log(`[Stripe Webhook] Core subscription canceled for customer ${customerId}. Reverted to FREE plan.`);
        }
        break;
      }

      default:
        console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
    }

    // 2. Record Event in Webhook Idempotency Table
    await adminSupabase.from('webhook_events').insert({
      event_id: event.id,
      event_type: event.type,
    });

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error('Error handling Stripe webhook event:', err);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}
