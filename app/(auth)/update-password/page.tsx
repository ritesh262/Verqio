'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { VerqioWordmark } from '@/components/Logo';
import { PageTitle } from '@/components/PageTitle';

export default function UpdatePasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const supabase = createClient();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        // 1. Check if active session exists from SSR auth cookie (established via /auth/callback)
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session && isMounted) {
          setHasSession(true);
          setCheckingSession(false);
          return;
        }

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user && isMounted) {
          setHasSession(true);
          setCheckingSession(false);
          return;
        }

        // 2. Listen for client-side auth events (e.g. PASSWORD_RECOVERY or URL hash parsing)
        const { data: authListener } = supabase.auth.onAuthStateChange(
          (event, currentSession) => {
            if (
              isMounted &&
              (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || currentSession)
            ) {
              setHasSession(true);
              setCheckingSession(false);
            }
          }
        );

        // Fallback timer in case no recovery session or hash exists
        const timer = setTimeout(() => {
          if (isMounted) {
            setCheckingSession(false);
          }
        }, 1500);

        return () => {
          authListener.subscription.unsubscribe();
          clearTimeout(timer);
        };
      } catch (err) {
        console.error('Session check error:', err);
        if (isMounted) setCheckingSession(false);
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (password.length < 6) {
      const msg = 'Password must be at least 6 characters long.';
      setErrorMessage(msg);
      showToast(msg, 'error');
      return;
    }

    if (password !== confirmPassword) {
      const msg = 'Passwords do not match.';
      setErrorMessage(msg);
      showToast(msg, 'error');
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        showToast(error.message, 'error');
        return;
      }

      setSuccess(true);
      showToast('Your password has been updated.', 'success');
    } catch (err: any) {
      const msg = err.message || 'Failed to update password. Please try again.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="auth-card-container">
        <div className="auth-card text-center" style={{ padding: '3rem 2rem' }}>
          <p className="text-secondary">Verifying reset link...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-card-container">
      <PageTitle title="Update Password" />
      <div className="auth-card">
        <div className="auth-logo text-center">
          <Link href="/" className="brand-logo justify-center" aria-label="Verqio Home">
            <VerqioWordmark height={26} />
          </Link>
        </div>

        {success ? (
          <div className="auth-form text-center">
            <div
              className="modal-icon-circle text-success"
              style={{ margin: '0 auto 1.25rem', background: '#ECFDF5' }}
            >
              ✓
            </div>
            <h2 className="auth-title">Password updated</h2>
            <p className="auth-subtitle mb-4">
              Your password has been updated. You can now sign in with your new credentials.
            </p>
            <Link href="/login" className="btn btn-primary btn-block btn-lg">
              Sign in
            </Link>
          </div>
        ) : !hasSession ? (
          <div className="auth-form text-center">
            <div
              className="modal-icon-circle text-danger"
              style={{ margin: '0 auto 1.25rem', background: '#FEF2F2' }}
            >
              ✕
            </div>
            <h2 className="auth-title">Invalid or expired link</h2>
            <p className="auth-subtitle mb-4">
              This password reset link is invalid or has expired. Please request a new one.
            </p>
            <Link href="/forgot-password" className="btn btn-primary btn-block btn-lg">
              Request new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <h2 className="auth-title">Set new password</h2>
            <p className="auth-subtitle">
              Enter your new password below.
            </p>

            {errorMessage && (
              <div
                style={{
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.625rem 0.875rem',
                  fontSize: '0.8125rem',
                  marginTop: '1rem',
                }}
              >
                {errorMessage}
              </div>
            )}

            <div className="form-group mt-4">
              <label htmlFor="update-password">New password</label>
              <input
                type="password"
                id="update-password"
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoFocus
              />
              <span className="field-help">Must be at least 6 characters</span>
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password">Confirm new password</label>
              <input
                type="password"
                id="confirm-password"
                className="form-input"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg mt-3"
              disabled={loading}
            >
              {loading ? 'Updating password...' : 'Reset password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
