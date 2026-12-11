'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { newestUnseenReport } from '@/app/actions';

const EVERY = 120_000;

// Lets tonight's report pop up on a studio page that was opened before it was written: every 2 minutes it asks for
// the newest report not yet closed, and reloads the page's data when it isn't the one already showing.
// When the question itself fails, it reloads the page's data too. After a new deploy a page opened before it can no
// longer call the server (Next throws UnrecognizedActionError), and a refresh across a deploy loads the page anew,
// so the watcher keeps working; after a network blip the refresh just fails quietly and the next tick tries again.
export function ReportWatcher({ shown }: { shown: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      let id: string | null;
      try {
        id = await newestUnseenReport();
      } catch {
        router.refresh();
        return;
      }
      if (id && id !== shown) router.refresh();
    }, EVERY);
    return () => clearInterval(t);
  }, [router, shown]);
  return null;
}
