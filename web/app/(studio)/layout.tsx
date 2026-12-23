import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { ReportModal } from '@/components/ReportModal';
import { ReportBody } from '@/components/ReportBody';
import { ReportWatcher } from '@/components/ReportWatcher';
import { StudioNav } from '@/components/StudioNav';
import type { Report } from '@/lib/reel';

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <div className="lg:flex">
        <StudioNav />
        {/* overflow-x-clip: a page sliding in (components/Slide.tsx) never makes the screen scroll sideways. */}
        <main className="min-w-0 overflow-x-clip flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-4xl">{children}</div>
        </main>
      </div>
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
