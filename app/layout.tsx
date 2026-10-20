import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import './design-system.css';
import './app-shell.css';
import './freelancer.css';
import './client-workspace.css';
import './finance.css';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserPlan } from '@/lib/limits';
import { Header } from '@/components/Header';
import { ToastProvider } from '@/components/ToastContext';
import { CurrencyProvider } from '@/components/CurrencyContext';
import { NotificationProvider } from '@/components/NotificationContext';

import { getBaseUrlFromRequest } from '@/lib/url';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: {
    default: "Verqio · Know what's included. Before the work begins.",
    template: '%s | Verqio',
  },
  description:
    'Verqio is a freelance project management and protection platform. Define deliverables, get client approvals, manage change requests, and protect project scope.',
  keywords: [
    'freelance project management',
    'client approvals',
    'revision management',
    'change requests',
    'project clarity',
    'scope management',
    'freelance scope protection',
    'client workspace',
    'deliverable tracking',
    'freelance contracts',
  ],
  metadataBase: new URL(getBaseUrlFromRequest()),
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icon.png', type: 'image/png' },
      { url: '/verqio-icon.png', type: 'image/png' },
      { url: '/verqio-logo.png', type: 'image/png' },
      { url: '/inscope-logo.png', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      { url: '/verqio-icon.png', sizes: '180x180', type: 'image/png' },
      { url: '/verqio-logo.png', sizes: '180x180', type: 'image/png' },
      { url: '/inscope-logo.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
  },
  openGraph: {
    title: 'Verqio — Freelance Project Management & Protection',
    description: 'Define deliverables, get official client plan approval, and handle extra work via change requests.',
    type: 'website',
    images: ['/verqio-logo.png'],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user: { id: string; email?: string; name?: string; plan: 'free' | 'pro' } | null = null;

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (authUser) {
      let profile: { full_name?: string; currency?: string } | null = null;
      try {
        const { data: prof } = await supabase
          .from('profiles')
          .select('full_name, currency')
          .eq('id', authUser.id)
          .maybeSingle();
        profile = prof;
      } catch {
        // Fallback to metadata
      }

      let plan: 'free' | 'pro' = 'free';
      try {
        plan = await getUserPlan(supabase, authUser.id);
      } catch {
        // Fallback to free
      }

      user = {
        id: authUser.id,
        email: authUser.email,
        name: profile?.full_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name,
        plan,
      };
    }
  } catch {
    // Unauthenticated or server error
  }

  return (
    <html lang="en" className={inter.variable}>
      <body>
        <ToastProvider>
          <CurrencyProvider>
            <NotificationProvider userId={user?.id}>
              <Header user={user} />
              <main id="app-viewport">
                {children}
              </main>
            </NotificationProvider>
          </CurrencyProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
