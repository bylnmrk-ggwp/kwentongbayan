'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { newestUnseenReport } from '@/app/actions';

const EVERY = 120_000;

// Lets tonight's report pop up on a studio page that was opened before it was written: every 2 minutes it asks for
// the newest report not yet closed, and reloads the page's data when it isn't the one already showing.
export function ReportWatcher({ shown }: { shown: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      const id = await newestUnseenReport().catch(() => null);
      if (id && id !== shown) router.refresh();
    }, EVERY);
    return () => clearInterval(t);
  }, [router, shown]);
  return null;
}
