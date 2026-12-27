import type { ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { pipeline, renderProgress, type PipelineRow, type Reel } from '@/lib/reel';

// A server component renders once per request, so the clock is read once. The page reloads every few seconds while
// the PC works, so the bar moves by itself.
const now = () => Date.now();

const SAY = { done: 'Tapos: ', now: 'Ngayon: ', next: 'Susunod: ', failed: 'Huminto: ' } as const;
// The status pill: the owner's turn in gold, a done reel green, a failed one red, the PC at work quiet.
const TONE: Partial<Record<Reel['status'], string>> = {
  script_ready: 'border-gold/40 bg-gold/10 text-gold',
  done: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  failed: 'border-banig/70 bg-banig/25 text-[#f0a49b]',
};

function Bar({ percent, label, className }: { percent: number; label: string; className: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      className={`overflow-hidden rounded-full bg-white/10 ${className}`}>
      <div className="h-full rounded-full bg-gold transition-[width] duration-1000" style={{ width: `${percent}%` }} />
    </div>
  );
}

// A check when done, a spinner round the number while the PC works on it (a still gold ring when it is the owner's
// turn, or the PC is off), the number in a ring next, a cross where it stopped.
function Mark({ row, still }: { row: PipelineRow; still: boolean }) {
  const base = 'relative grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums';
  if (row.state === 'done') return <span className={`${base} bg-gold/15 text-gold`}><Check aria-hidden="true" className="size-4" strokeWidth={3} /></span>;
  if (row.state === 'failed') return <span className={`${base} bg-banig/40 text-[#f0a49b]`}><X aria-hidden="true" className="size-4" strokeWidth={3} /></span>;
  if (row.state === 'now' && (row.badge === 'Ikaw' || still)) return <span className={`${base} border-2 border-gold text-gold`}>{row.n}</span>;
  if (row.state === 'now') {
    return (
      <span className={`${base} text-gold`}>
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-gold/20 border-t-gold motion-safe:animate-spin" />
        {row.n}
      </span>
    );
  }
  return <span className={`${base} border border-white/15 text-cream/55`}>{row.n}</span>;
}

// How long a done step took, or how long ago the current one started.
const time = (row: PipelineRow) =>
  row.took !== null ? (row.took === 0 ? '<1 min' : `${row.took} min`)
    : row.ago !== null ? (row.ago === 0 ? 'kasisimula' : `${row.ago} min na`) : null;

// The reel page: every step of making the reel, numbered, from the script to the upload. `children` goes under the
// steps (whether the PC is on, while it works), and `action` above them, where a phone shows it without scrolling. With the PC off (pcOnline false) nothing moves: the reel only waits.
export function RenderProgress({ reel, pcOnline, action, children }: { reel: Reel; pcOnline?: boolean; action?: ReactNode; children?: ReactNode }) {
  const p = pipeline(reel, now());
  const off = pcOnline === false;
  return (
    <section aria-labelledby="mga-hakbang" className="card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="mga-hakbang" className="text-sm font-semibold text-cream/70">Mga hakbang</h2>
        <p className="text-sm text-cream/60 tabular-nums">
          <span className="text-xl font-bold text-cream">{p.done}</span> / {p.total}
          <span className="sr-only"> na tapos</span>
        </p>
      </div>
      <Bar percent={p.percent} label="Paggawa ng reel" className="h-1" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${TONE[reel.status] ?? 'border-white/10 bg-white/5 text-cream/85'}`}>
          {!TONE[reel.status] && (
            <span aria-hidden="true" className={`size-1.5 rounded-full ${off ? 'bg-cream/50' : 'bg-gold motion-safe:animate-pulse'}`} />
          )}
          {p.status}
        </p>
        {!off && p.minutesLeft !== null && <p className="text-sm text-cream/70">mga {p.minutesLeft} minuto pa</p>}
      </div>
      {action}
      <ol className="space-y-1">
        {p.rows.map(row => (
          <li key={row.n} className={`flex items-start gap-3 rounded-xl px-2.5 py-2 ${
            row.state === 'now' ? 'bg-white/[0.04] ring-1 ring-gold/30' : row.state === 'failed' ? 'bg-banig/10 ring-1 ring-banig/60' : ''}`}>
            <Mark row={row} still={off} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className={`font-semibold ${row.state === 'next' ? 'text-cream/60' : 'text-cream'}`}>
                  <span className="sr-only">{SAY[row.state]}</span>{row.label}
                </span>
                <span className={`rounded-full border px-2 py-px text-[0.6875rem] font-semibold ${
                  row.badge === 'Ikaw' ? 'border-gold/40 bg-gold/10 text-gold' : 'border-white/10 text-cream/55'}`}>{row.badge}</span>
                {time(row) && <span className="ml-auto text-xs text-cream/60 tabular-nums">{time(row)}</span>}
              </p>
              <p className="text-xs text-cream/55">{row.note}</p>
            </div>
          </li>
        ))}
      </ol>
      {children && <div className="space-y-3 border-t border-white/10 pt-4">{children}</div>}
    </section>
  );
}

// The reels list: a thin bar with the video's percent.
export function ThinProgress({ step, times, length }: { step: Reel['step']; times: Reel['step_times']; length?: Reel['length'] }) {
  const { percent } = renderProgress(step, times, now(), length);
  return (
    <div className="flex items-center gap-2">
      <Bar percent={percent} label="Making the video" className="h-1.5 w-24" />
      <span className="text-xs text-gold">{percent}%</span>
    </div>
  );
}
