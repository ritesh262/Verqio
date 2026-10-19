import { describe, it, expect } from 'vitest';
import {
  declinePublicScopeSchema,
  tokenParamSchema,
  updateProjectSchema,
  forgotPasswordSchema,
  updatePasswordSchema,
} from '../lib/validations/schemas';

describe('Scope Decline & Revision Schemas', () => {
  it('should validate declinePublicScopeSchema with required reason', () => {
    // Valid decline
    const valid = declinePublicScopeSchema.safeParse({
      reason: 'Need 2 extra pages and delivery date changed to next month.',
      client_name: 'John Doe',
      client_email: 'john@example.com',
    });
    expect(valid.success).toBe(true);

    // Missing reason
    const missingReason = declinePublicScopeSchema.safeParse({
      reason: '',
      client_name: 'John Doe',
    });
    expect(missingReason.success).toBe(false);

    // Reason too short (< 3 chars)
    const shortReason = declinePublicScopeSchema.safeParse({
      reason: 'No',
    });
    expect(shortReason.success).toBe(false);

    // Whitespace only reason
    const whitespaceReason = declinePublicScopeSchema.safeParse({
      reason: '     ',
    });
    expect(whitespaceReason.success).toBe(false);
  });

  it('should reject invalid or malformed tokens safely', () => {
    expect(tokenParamSchema.safeParse('sc_a1b2c3d4e5f67890abcdef1234567890').success).toBe(true);
    expect(tokenParamSchema.safeParse('123').success).toBe(false);
    expect(tokenParamSchema.safeParse('../malicious').success).toBe(false);
    expect(tokenParamSchema.safeParse('; DROP TABLE projects;').success).toBe(false);
  });

  it('should validate updateProjectSchema with revisions and resend flag', () => {
    const validRevision = updateProjectSchema.safeParse({
      name: 'Website Redesign v2',
      price: 1800,
      deliverables: ['5 pages', 'Contact form', 'SEO setup'],
      included: ['5 pages', 'Mobile responsive'],
      excluded: ['Hosting', 'Copywriting'],
      resend: true,
    });
    expect(validRevision.success).toBe(true);

    if (validRevision.success) {
      expect(validRevision.data.resend).toBe(true);
      expect(validRevision.data.deliverables?.length).toBe(3);
    }

    // Support both name and project_name property names
    const withProjectName = updateProjectSchema.safeParse({
      project_name: 'Branding Kit v3',
      price: 2400,
      deadline: '',
      resend: true,
    });
    expect(withProjectName.success).toBe(true);
    if (withProjectName.success) {
      expect(withProjectName.data.project_name).toBe('Branding Kit v3');
    }
  });

  it('should validate password reset schemas properly', () => {
    const validEmail = forgotPasswordSchema.safeParse({ email: 'user@example.com' });
    expect(validEmail.success).toBe(true);

    const invalidEmail = forgotPasswordSchema.safeParse({ email: 'not-an-email' });
    expect(invalidEmail.success).toBe(false);

    const matchingPasswords = updatePasswordSchema.safeParse({
      password: 'newPassword123!',
      confirmPassword: 'newPassword123!',
    });
    expect(matchingPasswords.success).toBe(true);

    const mismatchingPasswords = updatePasswordSchema.safeParse({
      password: 'newPassword123!',
      confirmPassword: 'differentPassword!',
    });
    expect(mismatchingPasswords.success).toBe(false);

    const shortPassword = updatePasswordSchema.safeParse({
      password: '123',
      confirmPassword: '123',
    });
    expect(shortPassword.success).toBe(false);
  });
});
