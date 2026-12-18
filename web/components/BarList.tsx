// Ranked horizontal bars for a phone screen: each row is the name and its figure on one line, then a thin gold bar
// under it, all on one baseline so the lengths compare. Bars run against `max` (the largest value by default, or a
// fixed whole such as 1 for a share). A row marked weak shows a warning icon beside its figure, so it isn't told by
// colour alone.
import { Weak } from '@/components/Weak';
export type Bar = { key: string; label: string; note?: string; value: number; figure: string; weak?: boolean; href?: string | null };

export function BarList({ title, caption, bars, max }: { title: string; caption?: React.ReactNode; bars: Bar[]; max?: number }) {
  const whole = max ?? Math.max(...bars.map(b => b.value), 1);
  return (
    <figure className="space-y-3">
      <figcaption>
        <span className="block font-semibold text-cream">{title}</span>
        {caption && <span className="block text-xs text-cream/50">{caption}</span>}
      </figcaption>
      {bars.length ? (
        <ol className="space-y-2.5">
          {bars.map(b => {
            const row = (
              <>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    {b.label}
                    {b.note && <span className="ml-1 text-xs text-cream/50">{b.note}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {b.weak && <Weak />}{b.figure}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-white/10" aria-hidden>
                  <div className="h-2 rounded-full bg-gold" style={{ width: `${Math.max(1.5, Math.min(100, (b.value / whole) * 100))}%` }} />
                </div>
              </>
            );
            // A row with a link is one tap target as a whole, the name and its bar, tall enough for a finger.
            return (
              <li key={b.key}>
                {b.href
                  ? <a href={b.href} target="_blank" rel="noreferrer" className="-my-1.5 block rounded-md py-1.5 hover:text-gold">{row}</a>
                  : row}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-cream/50">Wala pang sapat na numero.</p>
      )}
    </figure>
  );
}
