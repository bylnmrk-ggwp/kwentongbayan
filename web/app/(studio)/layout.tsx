import { Suspense } from 'react';
import Link from 'next/link';
import { signOut } from '@/app/actions';
import { createClient } from '@/lib/supabase/server';
import { ReportModal } from '@/components/ReportModal';
import { ReportBody } from '@/components/ReportBody';
import { ReportWatcher } from '@/components/ReportWatcher';
import type { Report } from '@/lib/reel';

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <nav className="mb-6 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm text-cream/70">
        <Link href="/" className="hover:text-gold">Mga reel</Link>
        <Link href="/dashboard" className="hover:text-gold">Dashboard</Link>
        <Link href="/reports" className="hover:text-gold">Mga report</Link>
        <Link href="/account" className="hover:text-gold">Account</Link>
        <form action={signOut}><button type="submit" className="hover:text-gold">Sign out</button></form>
      </nav>
      {children}
      <Suspense fallback={null}>
        <NewReport />
      </Suspense>
    </>
  );
}

// The newest report the owner hasn't closed yet pops up on any studio page, and the watcher brings up one written
// while the page is open.
async function NewReport() {
  const supabase = await createClient();
  const { data } = await supabase.from('reports').select('id,created_at,for_date,followers,niche,plan,body,suggestions,error,seen_at')
    .is('seen_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!data) return <ReportWatcher shown={null} />;
  const report = data as Report;
  return (
    <>
      <ReportWatcher shown={report.id} />
      <ReportModal key={report.id} report={report}><ReportBody report={report} /></ReportModal>
    </>
  );
}
