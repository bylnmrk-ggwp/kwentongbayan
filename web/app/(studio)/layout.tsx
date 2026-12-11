import { Suspense } from 'react';
import Link from 'next/link';
import { signOut } from '@/app/actions';
import { createClient } from '@/lib/supabase/server';
import { ReportModal } from '@/components/ReportModal';
import { ReportBody } from '@/components/ReportBody';
import { ReportWatcher } from '@/components/ReportWatcher';
import type { Report } from '@/lib/reel';

const navItem = 'block shrink-0 whitespace-nowrap rounded-full px-3 py-2 hover:bg-white/10 hover:text-gold';

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <nav className="-mx-4 mb-6 flex items-center gap-1 overflow-x-auto px-4 text-sm text-cream/70 sm:mx-0 sm:justify-end sm:px-0">
        <Link href="/" className={navItem}>Mga reel</Link>
        <Link href="/dashboard" className={navItem}>Dashboard</Link>
        <Link href="/reports" className={navItem}>Mga report</Link>
        <Link href="/account" className={navItem}>Account</Link>
        <form action={signOut} className="shrink-0"><button type="submit" className={navItem}>Sign out</button></form>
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
