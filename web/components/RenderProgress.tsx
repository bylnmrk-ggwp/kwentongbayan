import { CircleCheck, CircleDot, Circle } from 'lucide-react';
import { renderProgress, type Reel } from '@/lib/reel';

// A server component renders once per request, so the clock is read once. The page reloads every few seconds while
// the PC works, so the bar moves by itself.
const now = () => Date.now();

const MARK = { done: CircleCheck, now: CircleDot, next: Circle } as const;
const SAY = { done: 'Done: ', now: 'Now: ', next: 'Next: ' } as const;

type Props = { step: Reel['step']; times: Reel['step_times']; length?: Reel['length'] };

function Bar({ percent, className }: { percent: number; className: string }) {
  return (
    <div role="progressbar" aria-label="Making the video" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      className={`overflow-hidden rounded-full bg-white/10 ${className}`}>
      <div className="h-full rounded-full bg-gold transition-[width] duration-1000" style={{ width: `${percent}%` }} />
    </div>
  );
}

// The reel page: each step, the bar, the percent and about how long is left.
export function RenderProgress({ step, times, length }: Props) {
  const p = renderProgress(step, times, now(), length);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">Making the video</p>
        <p className="font-serif text-2xl font-bold text-gold">{p.percent}%</p>
      </div>
      <Bar percent={p.percent} className="h-3" />
      <p className="text-sm text-cream/70">about {p.minutesLeft} min left</p>
      <ol className="space-y-1.5 text-sm">
        {p.steps.map(s => {
          const Mark = MARK[s.state];
          return (
            <li key={s.label} className={`flex items-center gap-2 ${
              s.state === 'now' ? 'font-semibold text-gold' : s.state === 'done' ? 'text-cream/80' : 'text-cream/40'}`}>
              <Mark aria-hidden="true" className={`size-4 shrink-0 ${s.state === 'now' ? 'animate-pulse' : s.state === 'done' ? 'text-emerald-300' : ''}`} />
              <span><span className="sr-only">{SAY[s.state]}</span>{s.label}</span>
              {s.took !== null && (
                <span className="ml-auto text-xs text-cream/50">{s.took === 0 ? 'under 1 min' : `${s.took} min`}</span>
              )}
              {s.ago !== null && (
                <span className="ml-auto text-xs font-normal text-cream/60">
                  started {s.ago === 0 ? 'just now' : `${s.ago} min ago`}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// The reels list: a thin bar with the percent.
export function ThinProgress({ step, times, length }: Props) {
  const { percent } = renderProgress(step, times, now(), length);
  return (
    <div className="flex items-center gap-2">
      <Bar percent={percent} className="h-1.5 w-24" />
      <span className="text-xs text-gold">{percent}%</span>
    </div>
  );
}
