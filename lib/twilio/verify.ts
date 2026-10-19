import crypto from 'crypto';
import { getTwilioConfig, sendTwilioSms } from './client';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const OTP_EXPIRY_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const SECRET_SALT = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'inscope_otp_salt_secure_2026';

function hashOtp(phone: string, code: string): string {
  return crypto
    .createHmac('sha256', SECRET_SALT)
    .update(`${phone.trim()}:${code.trim()}`)
    .digest('hex');
}

/**
 * Validates basic E.164 international phone number format (e.g. +12345678900, +919876543210)
 */
export function isValidPhoneNumber(phone: string): boolean {
  if (!phone) return false;
  const clean = phone.trim().replace(/[\s-()]/g, '');
  // Matches + followed by 7 to 15 digits
  return /^\+[1-9]\d{6,14}$/.test(clean);
}

export function formatPhoneNumber(phone: string): string {
  return phone.trim().replace(/[\s-()]/g, '');
}

/**
 * Step 1: Initiates phone verification by sending a secure OTP.
 * Uses Twilio Verify if configured, or secure hashed OTP storage via Twilio SMS.
 * Never stores plain text verification codes.
 */
export async function sendPhoneVerificationCode(params: {
  userId: string;
  phoneNumber: string;
  supabaseClient?: any;
}): Promise<{ success: boolean; error?: string }> {
  const { userId, phoneNumber, supabaseClient } = params;
  const cleanPhone = formatPhoneNumber(phoneNumber);

  if (!isValidPhoneNumber(cleanPhone)) {
    return {
      success: false,
      error: 'Please enter a valid international phone number including country code (e.g. +1... or +91...)',
    };
  }

  const twilioConfig = getTwilioConfig();
  if (!twilioConfig) {
    return {
      success: false,
      error: 'Twilio is not configured. Please set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER (or TWILIO_VERIFY_SERVICE_SID) in your environment.',
    };
  }

  const supabase = supabaseClient || createAdminSupabaseClient();
  if (!supabase) {
    return {
      success: false,
      error: 'Database client unavailable. Please ensure you are logged in.',
    };
  }

  // OPTION A: If Twilio Verify service is configured, use official Twilio Verify API
  if (twilioConfig.verifyServiceSid) {
    try {
      const authHeader = Buffer.from(
        `${twilioConfig.accountSid}:${twilioConfig.authToken}`
      ).toString('base64');
      const url = `https://verify.twilio.com/v2/Services/${twilioConfig.verifyServiceSid}/Verifications`;

      const formData = new URLSearchParams();
      formData.append('To', cleanPhone);
      formData.append('Channel', 'sms');

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.message || 'Failed to send verification code via Twilio Verify' };
      }

      // Record metadata only (NO codes stored) if table exists
      try {
        await supabase.from('phone_verifications').delete().eq('user_id', userId);
        await supabase.from('phone_verifications').insert({
          user_id: userId,
          phone_number: cleanPhone,
          status: 'pending',
          expires_at: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString(),
        });
      } catch {
        // Table metadata is auxiliary when using Twilio Verify as authority
      }

      return { success: true };
    } catch (err: any) {
      console.error('[TwilioVerify] Error:', err);
      return { success: false, error: err.message || 'Twilio Verify service error' };
    }
  }

  // OPTION B: Standard Twilio SMS with HMAC-SHA256 hashed OTP in database
  try {
    // 1. Rate limiting check: Ensure user hasn't requested an OTP in the last 45 seconds
    const { data: recentAttempts, error: checkError } = await supabase
      .from('phone_verifications')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (checkError) {
      if (checkError.code === 'PGRST205' || checkError.message?.includes('phone_verifications')) {
        return {
          success: false,
          error: "Database migration required: The 'phone_verifications' table does not exist. Please run migration 20260822_create_phone_verifications_table.sql in your Supabase SQL Editor.",
        };
      }
    }

    if (recentAttempts && recentAttempts.length > 0) {
      const lastCreated = new Date(recentAttempts[0].created_at).getTime();
      if (Date.now() - lastCreated < 45 * 1000) {
        return {
          success: false,
          error: 'Please wait 45 seconds before requesting another verification code.',
        };
      }
    }

    // 2. Generate secure 6-digit random code
    const rawOtp = crypto.randomInt(100000, 999999).toString();
    const codeHash = hashOtp(cleanPhone, rawOtp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

    // 3. Clear old pending verifications for this user and store new HMAC hash (never plaintext)
    await supabase.from('phone_verifications').delete().eq('user_id', userId);

    const { error: insertError } = await supabase.from('phone_verifications').insert({
      user_id: userId,
      phone_number: cleanPhone,
      code_hash: codeHash,
      status: 'pending',
      attempts: 0,
      expires_at: expiresAt,
    });

    if (insertError) {
      if (insertError.code === 'PGRST205' || insertError.message?.includes('phone_verifications')) {
        return {
          success: false,
          error: "Database migration required: The 'phone_verifications' table does not exist. Please run migration 20260822_create_phone_verifications_table.sql in your Supabase SQL Editor.",
        };
      }
      return { success: false, error: 'Failed to initiate phone verification: ' + insertError.message };
    }

    // 4. Send SMS via Twilio Messages API
    const smsText = `Your Verqio verification code is: ${rawOtp}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`;
    const sendRes = await sendTwilioSms({
      to: cleanPhone,
      body: smsText,
    });

    return {
      success: sendRes.success,
      error: sendRes.error,
    };
  } catch (err: any) {
    console.error('[PhoneVerify] Error generating OTP:', err);
    return { success: false, error: err.message || 'Internal verification error' };
  }
}

/**
 * Step 2: Validates the user's submitted 6-digit code.
 * If valid, updates profile to phone_verified = true.
 */
export async function verifyPhoneVerificationCode(params: {
  userId: string;
  phoneNumber: string;
  code: string;
  supabaseClient?: any;
}): Promise<{ success: boolean; verified?: boolean; error?: string }> {
  const { userId, phoneNumber, code, supabaseClient } = params;
  const cleanPhone = formatPhoneNumber(phoneNumber);
  const cleanCode = code.trim();

  if (!cleanCode || cleanCode.length < 4 || cleanCode.length > 8) {
    return { success: false, error: 'Please enter a valid verification code.' };
  }

  const twilioConfig = getTwilioConfig();
  const supabase = supabaseClient || createAdminSupabaseClient();

  if (!supabase) {
    return {
      success: false,
      error: 'Database client unavailable. Please ensure you are logged in.',
    };
  }

  // If Twilio Verify service is configured, check against Twilio Verify API
  if (twilioConfig?.verifyServiceSid) {
    try {
      const authHeader = Buffer.from(
        `${twilioConfig.accountSid}:${twilioConfig.authToken}`
      ).toString('base64');
      const url = `https://verify.twilio.com/v2/Services/${twilioConfig.verifyServiceSid}/VerificationCheck`;

      const formData = new URLSearchParams();
      formData.append('To', cleanPhone);
      formData.append('Code', cleanCode);

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      });

      const data = await res.json();

      if (!res.ok || data.status !== 'approved') {
        return { success: false, error: 'Invalid or expired verification code.' };
      }

      // Mark existing profile verified
      await supabase
        .from('profiles')
        .update({
          phone_number: cleanPhone,
          phone_verified: true,
          phone_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      try {
        await supabase.from('phone_verifications').delete().eq('user_id', userId);
      } catch { }

      return { success: true, verified: true };
    } catch (err: any) {
      console.error('[TwilioVerify] Verification check error:', err);
      return { success: false, error: err.message || 'Twilio verification failed' };
    }
  }

  // Otherwise: Validate against secure hashed OTP record
  try {
    const { data: record, error: findError } = await supabase
      .from('phone_verifications')
      .select('id, code_hash, attempts, expires_at, phone_number')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (findError) {
      if (findError.code === 'PGRST205' || findError.message?.includes('phone_verifications')) {
        return {
          success: false,
          error: "Database migration required: The 'phone_verifications' table does not exist. Please run migration 20260822_create_phone_verifications_table.sql in your Supabase SQL Editor.",
        };
      }
      return { success: false, error: findError.message };
    }

    if (!record) {
      return {
        success: false,
        error: 'No active verification code found. Please request a new code.',
      };
    }

    // Check expiration
    if (new Date(record.expires_at).getTime() < Date.now()) {
      await supabase.from('phone_verifications').delete().eq('id', record.id);
      return {
        success: false,
        error: 'Verification code has expired. Please request a new code.',
      };
    }

    // Check maximum attempts
    if (record.attempts >= MAX_ATTEMPTS) {
      await supabase.from('phone_verifications').delete().eq('id', record.id);
      return {
        success: false,
        error: 'Too many incorrect attempts. Please request a new verification code.',
      };
    }

    if (!record.code_hash) {
      return {
        success: false,
        error: 'Invalid verification record state. Please request a new code.',
      };
    }

    // Compare HMAC hashes with constant time comparison
    const incomingHash = hashOtp(record.phone_number, cleanCode);
    const isValid = crypto.timingSafeEqual(
      Buffer.from(incomingHash, 'hex'),
      Buffer.from(record.code_hash, 'hex')
    );

    if (!isValid) {
      // Increment attempt counter
      await supabase
        .from('phone_verifications')
        .update({ attempts: record.attempts + 1 })
        .eq('id', record.id);

      const remaining = MAX_ATTEMPTS - (record.attempts + 1);
      return {
        success: false,
        error: `Incorrect verification code. ${remaining} attempts remaining.`,
      };
    }

    // Code is valid: Mark user's phone verified on profile
    const nowIso = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        phone_number: record.phone_number,
        phone_verified: true,
        phone_verified_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', userId);

    if (updateError) {
      console.error('[PhoneVerify] Error updating profile phone verification:', updateError);
      return { success: false, error: 'Failed to save verified phone status: ' + updateError.message };
    }

    // Delete verification record upon success
    await supabase.from('phone_verifications').delete().eq('id', record.id);

    return { success: true, verified: true };
  } catch (err: any) {
    console.error('[PhoneVerify] Verification check exception:', err);
    return { success: false, error: err.message || 'Verification error' };
  }
}
