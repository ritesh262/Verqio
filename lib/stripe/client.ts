import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

export function getStripeServer(): Stripe {
  if (!stripeInstance) {
    const apiKey = process.env.STRIPE_SECRET_KEY;
    if (!apiKey) {
      throw new Error('STRIPE_SECRET_KEY is required for Stripe operations.');
    }
    stripeInstance = new Stripe(apiKey, {
      apiVersion: '2025-02-24.acacia' as any,
      appInfo: {
        name: 'InScope SaaS',
        version: '1.0.0',
      },
    });
  }
  return stripeInstance;
}

export const PRO_PLAN_PRICE_USD = 1200; // $12.00 in cents
export const PRO_PLAN_ANNUAL_PRICE_USD = 12000; // $120.00 in cents
export const FILES_ADDON_PRICE_INR = 14900; // ₹149 in paise
export const FILES_ADDON_NAME = 'files';
