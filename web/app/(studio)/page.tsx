import { Suspense } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABEL, WORKING, type Reel } from '@/lib/reel';
import { PcStatus } from '@/components/PcStatus';
import { AutoRefresh } from '@/components/AutoRefresh';
import { ThinProgress } from '@/components/RenderProgress';
import { NewReelForm } from '@/components/NewReelForm';

export default function Home() {
  return (
    <div className="space-y-8">
      <Suspense fallback={<p className="text-cream/50">Loading your reels…</p>}>
        <Studio />
      </Suspense>
    </div>
  );
}

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const badge: Record<string, string> = {
  done: 'bg-emerald-400/15 text-emerald-300', failed: 'bg-banig/30 text-[#f0a49b]', script_ready: 'bg-gold/20 text-gold',
};

async function Studio() {
  const supabase = await createClient();
  const { data } = await supabase.from('reels').select('id,created_at,topic,title,engine,status,post,duration,step,step_times,length,episode')
    .order('created_at', { ascending: false }).limit(100);
  const reels = (data ?? []) as Pick<Reel, 'id' | 'created_at' | 'topic' | 'title' | 'engine' | 'status' | 'post' | 'duration' | 'step' | 'step_times' | 'length' | 'episode'>[];
  const done = reels.filter(r => r.status === 'done');
  const { data: signed } = done.length
    ? await supabase.storage.from('reels').createSignedUrls(done.map(r => `${r.id}/thumbnail.jpg`), 3600)
    : { data: [] };
  const thumbs = new Map(done.map((r, i) => [r.id, signed?.[i]?.signedUrl ?? undefined]));

  return (
    <>
      <PcStatus />
      <NewReelForm defaultVoice={process.env.NEXT_PUBLIC_DEFAULT_VOICE ?? ''} />
      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Mga reel</h2>
        {reels.length === 0 && <p className="text-cream/50">No reels yet. Start one above.</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {reels.map(r => (
            <li key={r.id}>
              <Link href={`/reels/${r.id}`} className="card flex gap-4 p-3 transition hover:border-gold/60">
                {thumbs.get(r.id)
                  // eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing
                  ? <img src={thumbs.get(r.id)} alt="" className="h-28 w-16 shrink-0 rounded-md object-cover" />
                  : <div className="flex h-28 w-16 shrink-0 items-center justify-center rounded-md bg-night/80 text-2xl">🌙</div>}
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-2 font-semibold">
                    {r.episode && !r.post && <span className="mr-1.5 text-gold">EP {r.episode}</span>}
                    {r.post?.titles[0] ?? r.title ?? r.topic}
                  </p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${badge[r.status] ?? 'bg-white/10 text-cream/70'}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                  {r.status === 'rendering' && <ThinProgress step={r.step} times={r.step_times} length={r.length} />}
                  <p className="text-xs text-cream/45">{when.format(new Date(r.created_at))}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {reels.some(r => WORKING.includes(r.status)) && <AutoRefresh />}
    </>
  );
}
