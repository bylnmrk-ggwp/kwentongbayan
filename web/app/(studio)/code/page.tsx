import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABEL, threadsOf, type CodeRun } from '@/lib/code';
import { CodeComposer } from '@/components/CodeComposer';
import { PcStatus } from '@/components/PcStatus';

export const metadata: Metadata = { title: 'Code' };

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const DOT: Record<CodeRun['status'], string> = {
  queued: 'bg-cream/40', running: 'bg-gold animate-pulse', done: 'bg-emerald-400', failed: 'bg-banig', stopped: 'bg-cream/25',
};

// The Code page: tell Claude Code on the PC what to change in the studio, small or big, and it changes the code,
// checks it and pushes it to main; or ask it for a new web app of your own, which it makes apart from the studio and
// gives as a ZIP. Files go both ways: the owner attaches any, and Claude sends some back. A new message starts a conversation; the conversations so far are below it.
export default function CodePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-gold sm:text-3xl">Code</h1>
        <p className="text-sm text-cream/60">
          Sabihin kay Claude ang babaguhin sa studio, maliit man o malaki: gagawin niya ito sa PC mo, susuriin, at ipu-push
          sa main. Pagkalipas ng 1 o 2 minuto, nasa website na ang pagbabago. O pumili ng Bagong web app: gagawa siya ng
          sariling app mo, hiwalay sa studio, at ibibigay ang code bilang ZIP. Puwede kayong magpadala ng file sa isa&apos;t
          isa: larawan, video, ZIP o dokumento.
        </p>
        <Suspense fallback={null}><PcStatus about="code" /></Suspense>
      </div>
      <CodeComposer />
      <Suspense fallback={<p className="text-cream/50">Loading the conversations…</p>}>
        <Threads />
      </Suspense>
    </div>
  );
}

async function Threads() {
  const supabase = await createClient();
  const { data } = await supabase.from('code_runs').select('id,thread,kind,prompt,status,created_at')
    .order('created_at', { ascending: false }).limit(500);
  const threads = threadsOf((data ?? []) as CodeRun[]);
  if (!threads.length) return <p className="text-sm text-cream/50">Wala pang usapan.</p>;
  return (
    <section aria-labelledby="threads-title" className="space-y-3">
      <h2 id="threads-title" className="text-lg font-bold text-gold">Mga usapan</h2>
      <ul className="space-y-2">
        {threads.map(t => (
          <li key={t.thread}>
            <Link href={`/code/${t.thread}`} className="card flex items-start gap-3 p-4 transition hover:border-gold/40">
              <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[t.status]}`} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] text-cream">{t.title}</span>
                <span className="mt-1 block text-xs text-cream/50">
                  {t.kind === 'app' && <span className="mr-1.5 rounded-full bg-gold/15 px-2 py-0.5 text-gold">Web app</span>}
                  {STATUS_LABEL[t.status]} · {when.format(new Date(t.at))}{t.messages > 1 && ` · ${t.messages} mensahe`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
