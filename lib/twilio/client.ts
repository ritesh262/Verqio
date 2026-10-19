export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  verifyServiceSid?: string;
}

export function getTwilioConfig(): TwilioConfig | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_PHONE_NUMBER?.trim();
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();

  // If verifyServiceSid is set along with account credentials, fromNumber is optional
  if (accountSid && authToken && verifyServiceSid && !verifyServiceSid.startsWith('VA_your') && !accountSid.startsWith('AC_your')) {
    return {
      accountSid,
      authToken,
      fromNumber: fromNumber || '',
      verifyServiceSid,
    };
  }

  if (
    !accountSid ||
    !authToken ||
    !fromNumber ||
    accountSid.startsWith('AC_your') ||
    accountSid === 'AC_...' ||
    authToken.startsWith('your_') ||
    fromNumber.startsWith('+1000')
  ) {
    return null;
  }

  return {
    accountSid,
    authToken,
    fromNumber,
    verifyServiceSid: verifyServiceSid && !verifyServiceSid.startsWith('VA_your') ? verifyServiceSid : undefined,
  };
}

export interface SendSmsResult {
  success: boolean;
  sid?: string;
  error?: string;
}

/**
 * Server-side Twilio SMS delivery using Twilio REST API.
 * Safely executes without exposing credentials to the client.
 */
export async function sendTwilioSms(params: {
  to: string;
  body: string;
}): Promise<SendSmsResult> {
  const { to, body } = params;
  const config = getTwilioConfig();

  if (!config || !config.fromNumber) {
    return {
      success: false,
      error: 'Twilio SMS service is not configured. Please set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in your environment variables.',
    };
  }

  try {
    const authHeader = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`;

    const formData = new URLSearchParams();
    formData.append('To', to);
    formData.append('From', config.fromNumber);
    formData.append('Body', body);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('[Twilio] REST API Error:', data.message || data);
      return {
        success: false,
        error: data.message || `Twilio HTTP error ${response.status}`,
      };
    }

    console.log(`[Twilio] SMS successfully dispatched to ${to}. SID: ${data.sid}`);
    return {
      success: true,
      sid: data.sid,
    };
  } catch (err: any) {
    console.error('[Twilio] Network/Transport exception:', err.message);
    return {
      success: false,
      error: err.message || 'Twilio network request failed',
    };
  }
}
