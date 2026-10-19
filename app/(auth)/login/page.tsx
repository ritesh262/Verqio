'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { Button, Input, Card } from '@/components/ui';
import { VerqioWordmark } from '@/components/Logo';
import { PageTitle } from '@/components/PageTitle';
import { getBaseUrlFromRequest } from '@/lib/url';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect_to') || '/dashboard';
  const { showToast } = useToast();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Please enter your email and password.', 'error');
      return;
    }

    try {
      setLoading(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        showToast(error.message || 'Invalid email or password.', 'error');
        return;
      }

      if (data.user) {
        showToast('Signed in successfully', 'success');
        router.replace(redirectTo);
        router.refresh();
      }
    } catch (err: any) {
      showToast('Could not sign in. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setGoogleLoading(true);
      const origin = getBaseUrlFromRequest();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
        },
      });

      if (error) {
        showToast(error.message, 'error');
        setGoogleLoading(false);
      }
    } catch (err: any) {
      showToast('Google authentication failed. Please try again.', 'error');
      setGoogleLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
      <PageTitle title="Login" />
      <div style={{ width: '100%', maxWidth: '440px' }}>
        {/* LOGO */}
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', color: 'var(--ds-text-primary)', fontWeight: 800, fontSize: '1.25rem' }} aria-label="Verqio Home">
            <VerqioWordmark height={28} />
          </Link>
        </div>

        <Card surface="elevated" padding="lg">
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--ds-text-primary)', margin: '0 0 0.375rem', textAlign: 'center' }}>
            Welcome back
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', margin: '0 0 1.5rem', textAlign: 'center' }}>
            Sign in to your freelancer workspace
          </p>

          {/* Google OAuth Button */}
          <Button
            variant="secondary"
            size="lg"
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
            style={{ width: '100%', marginBottom: '1.25rem' }}
            leftIcon={
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            }
          >
            {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
          </Button>

          <div style={{ display: 'flex', alignItems: 'center', margin: '1.25rem 0', gap: '0.75rem' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--ds-border-subtle)' }} />
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ds-text-muted)', textTransform: 'uppercase' }}>
              OR SIGN IN WITH EMAIL
            </span>
            <div style={{ flex: 1, height: '1px', background: 'var(--ds-border-subtle)' }} />
          </div>

          <form onSubmit={handleEmailLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <Input
              label="Email address"
              type="email"
              placeholder="alex@designer.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
                <label className="ds-form-label" style={{ margin: 0 }}>Password</label>
                <Link
                  href="/forgot-password"
                  style={{ fontSize: '0.75rem', color: 'var(--ds-sky)', textDecoration: 'none', fontWeight: 600 }}
                >
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                className="ds-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              style={{ width: '100%', marginTop: '0.5rem' }}
            >
              Sign in to Verqio
            </Button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--ds-text-secondary)' }}>
            Don't have an account?{' '}
            <Link href="/signup" style={{ color: 'var(--ds-emerald-light)', fontWeight: 700, textDecoration: 'none' }}>
              Sign up free
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ padding: '3rem', textAlign: 'center', color: 'var(--ds-text-muted)' }}>Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
