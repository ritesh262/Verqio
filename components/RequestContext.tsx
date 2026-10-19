'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';

interface RequestCounts {
  total: number;
  pending: number;
  clarification: number;
  accepted: number;
  declined: number;
}

interface RequestContextValue {
  /** Pending requests requiring freelancer attention (status = 'pending_review') */
  pendingRequestCount: number;
  counts: RequestCounts;
  refreshRequestCount: () => void;
}

const RequestContext = createContext<RequestContextValue>({
  pendingRequestCount: 0,
  counts: { total: 0, pending: 0, clarification: 0, accepted: 0, declined: 0 },
  refreshRequestCount: () => {},
});

export function RequestProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId?: string;
}) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<RequestCounts>({
    total: 0,
    pending: 0,
    clarification: 0,
    accepted: 0,
    declined: 0,
  });

  const abortRef = useRef<AbortController | null>(null);

  const fetchCounts = useCallback(async () => {
    if (!userId) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch('/api/project-requests?status=all', {
        signal: ctrl.signal,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
  }, [userId]);

  // Initial fetch
  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  // Refetch on route navigation
  useEffect(() => {
    fetchCounts();
  }, [pathname, fetchCounts]);

  // Refetch on window focus and on custom update events
  useEffect(() => {
    if (!userId) return;

    const handleUpdate = () => {
      fetchCounts();
    };

    window.addEventListener('project_requests_updated', handleUpdate);
    window.addEventListener('focus', handleUpdate);

    // Poll every 15s for live updates
    const id = setInterval(fetchCounts, 15_000);

    return () => {
      window.removeEventListener('project_requests_updated', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
      clearInterval(id);
    };
  }, [fetchCounts, userId]);

  // Requests requiring freelancer attention = pending_review
  const pendingRequestCount = counts.pending;

  return (
    <RequestContext.Provider
      value={{ pendingRequestCount, counts, refreshRequestCount: fetchCounts }}
    >
      {children}
    </RequestContext.Provider>
  );
}

export function useRequests(): RequestContextValue {
  return useContext(RequestContext);
}

