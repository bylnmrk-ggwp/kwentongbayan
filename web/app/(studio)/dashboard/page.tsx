import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { DashboardView, type DashboardData } from '@/components/DashboardView';

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl font-bold text-gold sm:text-3xl">Dashboard ng page</h1>
      <p className="text-sm text-cream/60">
        Bawat oras habang bukas ang PC, binabasa nito ang Facebook page: followers, plays, at kung gaano katagal
        pinapanood ang bawat reel. Dito makikita kung umaangat ang page at kung ano ang dapat ayusin.
      </p>
      <Suspense fallback={<p className="text-cream/50">Loading the numbers…</p>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

const HOUR = 3_600_000;
// Read once per request, after the request's cookies (createClient): the dashboard is always rendered fresh.
const clock = () => Date.now();

async function Dashboard() {
  const supabase = await createClient();
  const now = clock();
  // Supabase hands back at most 1,000 rows: 30 days of hourly readings fit.
  const since = new Date(now - 30 * 24 * HOUR).toISOString();
  const [{ data: rows }, { data: latest }, { data: report }] = await Promise.all([
    supabase.from('page_stats').select('taken_at,followers,plays').gte('taken_at', since).order('taken_at', { ascending: false }).limit(1000),
    supabase.from('page_stats').select('taken_at,followers,plays,reels').not('reels', 'is', null)
      .order('taken_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('reports').select('id,for_date,niche,plan,suggestions').is('error', null)
      .order('for_date', { ascending: false }).limit(1).maybeSingle(),
  ]);
  // The reading a day before the latest one, not a day before now: the PC may have been off since the latest.
  const dayBefore = latest && new Date(Date.parse(latest.taken_at) - 24 * HOUR).toISOString();
  const { data: older } = dayBefore
    ? await supabase.from('page_stats').select('taken_at,reels').not('reels', 'is', null).lte('taken_at', dayBefore)
      .order('taken_at', { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  return <DashboardView data={{ now, rows: (rows ?? []).reverse(), latest, older, report } as DashboardData} />;
}
