'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { getUserPlan } from '@/lib/limits';
import { useToast } from '@/components/ToastContext';
import { Sidebar, type ShellUser } from './Sidebar';
import { MobileHeader } from './MobileHeader';
import { MobileDrawer } from './MobileDrawer';
import { RequestProvider, useRequests } from '@/components/RequestContext';

interface AppShellProps {
  children: React.ReactNode;
  user?: ShellUser | null;
  pendingCRCount?: number;
}

// ─── Inner shell ─────────────────────────────────────────────────────────────
// Must be rendered inside RequestProvider so it can consume useRequests().

function AppShellInner({
  children,
  user,
  pendingCRCount,
  onSignOut,
  onUpgrade,
}: {
  children: React.ReactNode;
  user?: ShellUser | null;
  pendingCRCount: number;
  onSignOut: () => void;
  onUpgrade: () => void;
}) {
  const pathname = usePathname();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { pendingRequestCount } = useRequests();

  // Auto-close drawer on route change
  useEffect(() => {
    setIsDrawerOpen(false);
  }, [pathname]);

  return (
    <div className="app-shell">
      {/* DESKTOP PERSISTENT SIDEBAR */}
      <Sidebar
        user={user}
        pendingCRCount={pendingCRCount}
        pendingRequestCount={pendingRequestCount}
        onSignOut={onSignOut}
        onUpgrade={onUpgrade}
      />

      {/* MOBILE COMPACT HEADER */}
      <MobileHeader
        onOpenDrawer={() => setIsDrawerOpen(true)}
        isDrawerOpen={isDrawerOpen}
      />

      {/* MOBILE NAVIGATION DRAWER */}
      <MobileDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        user={user}
        pendingCRCount={pendingCRCount}
        pendingRequestCount={pendingRequestCount}
        onSignOut={onSignOut}
        onUpgrade={onUpgrade}
      />

      {/* MAIN CONTENT WORKSPACE */}
      <main id="main-content" className="app-main">
        <div className="app-main-content">{children}</div>
      </main>
    </div>
  );
}

// ─── Public export ───────────────────────────────────────────────────────────

export function AppShell({ children, user: initialUser, pendingCRCount = 0 }: AppShellProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState<ShellUser | null | undefined>(initialUser);

  // Sync state if initialUser prop updates
  useEffect(() => {
    setCurrentUser(initialUser);
  }, [initialUser]);

  // Synchronize client auth and subscription state
  useEffect(() => {
    const supabase = createClient();

    const syncPlan = async (userId: string) => {
      try {
        const plan = await getUserPlan(supabase, userId);
        setCurrentUser((prev) => (prev ? { ...prev, plan } : prev));
      } catch {
        // Fallback gracefully
      }
    };

    if (initialUser?.id) {
      syncPlan(initialUser.id);
    }

    const {
      data: { subscription: authListener },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        syncPlan(session.user.id);
      }
    });

    return () => {
      authListener?.unsubscribe();
    };
  }, [initialUser?.id]);

  const handleSignOut = async () => {
    try {
      const supabase = createClient();
      try {
        await supabase.auth.signOut();
      } catch {
        // Fallback to cookie clear
      }
      await fetch('/api/auth/signout', { method: 'POST' });
      showToast('Signed out successfully', 'info');
      router.push('/');
      router.refresh();
    } catch {
      showToast('Failed to sign out', 'error');
    }
  };

  const handleUpgrade = async () => {
    try {
      const res = await fetch('/api/stripe/checkout', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start upgrade');
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <RequestProvider userId={currentUser?.id}>
      <AppShellInner
        user={currentUser}
        pendingCRCount={pendingCRCount}
        onSignOut={handleSignOut}
        onUpgrade={handleUpgrade}
      >
        {children}
      </AppShellInner>
    </RequestProvider>
  );
}
