import { Resend } from 'resend';

let resendInstance: Resend | null = null;

export function getResendClient(): Resend | null {
  if (resendInstance) return resendInstance;

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey.startsWith('re_your') || apiKey === 're_...' || apiKey === 'your-resend-api-key') {
    return null;
  }

  resendInstance = new Resend(apiKey);
  return resendInstance;
}

export function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL || 'Verqio <notifications@verqio.com>';
}

export const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Verqio <notifications@verqio.com>';
