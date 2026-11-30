'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

interface FocusRefreshOnReturnProps {
  /** Minimum interval in ms between automatic refreshes when returning to the tab. */
  minIntervalMs?: number;
}

/**
 * Triggers a lightweight Next.js RSC refresh when the user returns to an open tab
 * (after editing in Merchant, for example), without keeping WebSockets open.
 */
export function FocusRefreshOnReturn({ minIntervalMs = 20_000 }: FocusRefreshOnReturnProps) {
  const router = useRouter();
  const lastRefreshAtRef = useRef<number>(Date.now());
  const wasInactiveRef = useRef<boolean>(false);

  useEffect(() => {
    const markInactive = () => {
      wasInactiveRef.current = true;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasInactiveRef.current = true;
        return;
      }
      maybeRefresh();
    };

    const maybeRefresh = () => {
      if (document.visibilityState !== 'visible' || !wasInactiveRef.current) return;
      const now = Date.now();
      if (now - lastRefreshAtRef.current < minIntervalMs) return;
      wasInactiveRef.current = false;
      lastRefreshAtRef.current = now;
      router.refresh();
    };

    window.addEventListener('blur', markInactive);
    window.addEventListener('focus', maybeRefresh);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('blur', markInactive);
      window.removeEventListener('focus', maybeRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [router, minIntervalMs]);

  return null;
}
