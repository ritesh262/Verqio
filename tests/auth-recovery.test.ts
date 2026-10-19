import { describe, it, expect } from 'vitest';
import { forgotPasswordSchema, updatePasswordSchema } from '../lib/validations/schemas';

describe('Password Recovery & Auth Callback Validation', () => {
  it('validates forgotPasswordSchema correctly', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'freelancer@example.com' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'invalid-email' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: '' }).success).toBe(false);
  });

  it('validates updatePasswordSchema matching and length', () => {
    const valid = updatePasswordSchema.safeParse({
      password: 'securePassword123!',
      confirmPassword: 'securePassword123!',
    });
    expect(valid.success).toBe(true);

    const mismatch = updatePasswordSchema.safeParse({
      password: 'securePassword123!',
      confirmPassword: 'otherPassword!',
    });
    expect(mismatch.success).toBe(false);

    const tooShort = updatePasswordSchema.safeParse({
      password: '123',
      confirmPassword: '123',
    });
    expect(tooShort.success).toBe(false);
  });

  it('sanitizes auth callback redirect next parameter to prevent open redirects', () => {
    const sanitizeNext = (rawNext: string | null) => {
      let next = rawNext || '/dashboard';
      if (!next.startsWith('/') || next.startsWith('//')) {
        next = '/dashboard';
      }
      return next;
    };

    expect(sanitizeNext('/update-password')).toBe('/update-password');
    expect(sanitizeNext('/dashboard')).toBe('/dashboard');
    expect(sanitizeNext('https://evil.com')).toBe('/dashboard');
    expect(sanitizeNext('//evil.com/phishing')).toBe('/dashboard');
    expect(sanitizeNext(null)).toBe('/dashboard');
  });
});
