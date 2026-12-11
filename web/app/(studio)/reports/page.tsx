import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { ReportBody } from '@/components/ReportBody';
import type { Report } from '@/lib/reel';

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl font-bold text-gold sm:text-3xl">Mga report ng page</h1>
      <p className="text-sm text-cream/60">
        Gabi-gabi pagkalipas ng 9 PM (o pagbukas ng PC kung patay ito noon), binabasa ng PC ang Facebook page at isinusulat
        ni Claude kung aling mga kwento ang nagdadala ng views at followers, at kung ano ang susunod na gagawin.
      </p>
      <Suspense fallback={<p className="text-cream/50">Loading the reports…</p>}>
        <Reports />
      </Suspense>
    </div>
  );
}

async function Reports() {
  const supabase = await createClient();
  const { data } = await supabase.from('reports').select('id,created_at,for_date,followers,niche,plan,body,suggestions,error,seen_at')
    .order('for_date', { ascending: false }).limit(30);
  const reports = (data ?? []) as Report[];
  if (!reports.length) {
    return (
      <p className="card text-cream/70">
        Wala pang report. Lalabas ang una pagkalipas ng 9 PM, kapag nakakonekta na ang Facebook page sa PC
        (docs/facebook-page-token.md).
      </p>
    );
  }
  return reports.map(r => <article key={r.id} className="card"><ReportBody report={r} /></article>);
}
