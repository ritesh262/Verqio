'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { VerqioWordmark } from '@/components/Logo';
import { PageTitle } from '@/components/PageTitle';
import { getBaseUrlFromRequest } from '@/lib/url';

export default function ForgotPasswordPage() {
  const { showToast } = useToast();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      showToast('Please enter your email address.', 'error');
      return;
    }

    try {
      setLoading(true);
      const origin = getBaseUrlFromRequest();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/auth/callback?next=/update-password`,
      });

      if (error) {
        console.error('Password reset error:', error);
      }

      // Always show success message to prevent user enumeration
      setSubmitted(true);
      showToast('Reset instructions sent if an account exists.', 'success');
    } catch (err: any) {
      console.error('Password reset catch:', err);
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-card-container">
      <PageTitle title="Forgot Password" />
      <div className="auth-card">
        <div className="auth-logo text-center">
          <Link href="/" className="brand-logo justify-center" aria-label="Verqio Home">
            <VerqioWordmark height={26} />
          </Link>
        </div>

        {submitted ? (
          <div className="auth-form text-center">
            <div className="modal-icon-circle text-success" style={{ margin: '0 auto 1.25rem', background: '#ECFDF5' }}>
              ✓
            </div>
            <h2 className="auth-title">Check your email</h2>
            <p className="auth-subtitle mb-4">
              If an account exists for <strong>{email}</strong>, we've sent a password reset link. Please check your inbox and click the link to set a new password.
            </p>
            <Link href="/login" className="btn btn-primary btn-block btn-lg">
              Return to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <h2 className="auth-title">Forgot your password?</h2>
            <p className="auth-subtitle">
              Enter your email and we'll send you a password reset link.
            </p>

            <div className="form-group mt-4">
              <label htmlFor="forgot-email">Email address</label>
              <input
                type="email"
                id="forgot-email"
                className="form-input"
                placeholder="alex@designer.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg mt-3"
              disabled={loading}
            >
              {loading ? 'Sending link...' : 'Send reset link'}
            </button>

            <div className="auth-switch text-center">
              Remember your password? <Link href="/login">Sign in</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
