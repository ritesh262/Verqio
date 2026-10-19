'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { Button, Input, Select, Card } from '@/components/ui';
import { VerqioWordmark } from '@/components/Logo';
import { PageTitle } from '@/components/PageTitle';

export default function SignupPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const supabase = createClient();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      showToast('Please fill out all required fields.', 'error');
      return;
    }

    if (password.length < 6) {
      showToast('Password must be at least 6 characters.', 'error');
      return;
    }

    try {
      setLoading(true);
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://verqio1.vercel.app';
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
          data: {
            full_name: name.trim(),
            currency,
          },
        },
      });

      if (error) {
        showToast(error.message || 'Signup failed.', 'error');
        return;
      }

      if (data.session) {
        showToast('Account created successfully! Welcome to Verqio.', 'success');
        router.replace('/dashboard');
        router.refresh();
      } else if (data.user) {
        showToast('Please check your email inbox to confirm your account.', 'info');
        router.replace('/login');
      }
    } catch (err: any) {
      showToast('Could not create account. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    try {
      setGoogleLoading(true);
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${origin}/auth/callback?next=/dashboard`,
        },
      });

      if (error) {
        showToast(error.message, 'error');
        setGoogleLoading(false);
      }
    } catch (err: any) {
      showToast('Google signup failed. Please try again.', 'error');
      setGoogleLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
      <PageTitle title="Sign Up" />
      <div style={{ width: '100%', maxWidth: '460px' }}>
        {/* LOGO */}
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', color: 'var(--ds-text-primary)', fontWeight: 800, fontSize: '1.25rem' }} aria-label="Verqio Home">
            <VerqioWordmark height={28} />
          </Link>
        </div>

        <Card surface="elevated" padding="lg">
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--ds-text-primary)', margin: '0 0 0.375rem', textAlign: 'center' }}>
            Create your account
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--ds-text-secondary)', margin: '0 0 1.5rem', textAlign: 'center' }}>
            Start protecting your project scope in 2 minutes
          </p>

          {/* Google OAuth Button */}
          <Button
            variant="secondary"
            size="lg"
            type="button"
            onClick={handleGoogleSignup}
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
              OR SIGN UP WITH EMAIL
            </span>
            <div style={{ flex: 1, height: '1px', background: 'var(--ds-border-subtle)' }} />
          </div>

          <form onSubmit={handleSignup} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <Input
              label="Your Full Name"
              placeholder="e.g. Alex Rivera"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Email address"
              type="email"
              placeholder="alex@designer.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password (min. 6 characters)"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Select
              label="Default Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              options={[
                { value: 'USD', label: 'USD ($) — US Dollar' },
                { value: 'EUR', label: 'EUR (€) — Euro' },
                { value: 'GBP', label: 'GBP (£) — British Pound' },
                { value: 'CAD', label: 'CAD ($) — Canadian Dollar' },
                { value: 'AUD', label: 'AUD ($) — Australian Dollar' },
                { value: 'INR', label: 'INR (₹) — Indian Rupee' },
              ]}
            />

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              style={{ width: '100%', marginTop: '0.5rem' }}
            >
              Create free account
            </Button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--ds-text-secondary)' }}>
            Already have an account?{' '}
            <Link href="/login" style={{ color: 'var(--ds-emerald-light)', fontWeight: 700, textDecoration: 'none' }}>
              Sign in
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
