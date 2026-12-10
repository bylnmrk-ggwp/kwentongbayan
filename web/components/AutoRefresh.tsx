'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Reloads the page's data every few seconds while the PC is working, so a new status shows up by itself.
export function AutoRefresh({ every = 10_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
