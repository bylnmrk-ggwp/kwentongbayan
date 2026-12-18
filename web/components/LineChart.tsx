'use client';
import { useRef, useState } from 'react';

type P = { at: string; value: number };

// L leaves room for a six-digit tick like 101,950 in Plus Jakarta Sans; a longer one may run into the card's padding.
const W = 320, H = 150, L = 52, R = 8, T = 10, B = 22;
const num = new Intl.NumberFormat('en-PH');
const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const date = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' });

// One measure over time: a 2px gold line on a recessive grid, a crosshair and tooltip on hover, and the same numbers
// as a table (the last reading of each day) for anyone who can't use the chart.
export function LineChart({ points, label }: { points: P[]; label: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const xs = points.map(p => Date.parse(p.at));
  const ys = points.map(p => p.value);
  const [x0, x1] = [xs[0], xs.at(-1)!];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (y0 === y1) [y0, y1] = [y0 - 1, y1 + 1];
  const sx = (x: number) => L + (x1 === x0 ? (W - L - R) / 2 : ((x - x0) / (x1 - x0)) * (W - L - R));
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.value).toFixed(1)}`).join('');
  const ticks = [y0, (y0 + y1) / 2, y1];

  const move = (e: React.PointerEvent) => {
    const box = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(sx(v) - x) < Math.abs(sx(xs[best]) - x)) best = i; });
    setHover(best);
  };

  const days = new Map<string, P>();
  for (const p of points) days.set(manilaDay.format(new Date(p.at)), p);

  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-semibold text-cream/80">{label}</figcaption>
      <div className="relative">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y overflow-visible select-none" role="img"
          aria-label={`${label}: mula ${num.format(ys[0])} hanggang ${num.format(ys.at(-1)!)}`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="currentColor" className="text-white/10" />
              <text x={L - 8} y={sy(t) + 4} textAnchor="end" className="fill-cream/50 text-[11px]">{num.format(Math.round(t))}</text>
            </g>
          ))}
          <text x={L} y={H - 6} className="fill-cream/50 text-[11px]">{date.format(new Date(x0))}</text>
          <text x={W - R} y={H - 6} textAnchor="end" className="fill-cream/50 text-[11px]">{date.format(new Date(x1))}</text>
          <path d={path} fill="none" stroke="#ecbd52" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover === null && (
            <circle cx={sx(xs.at(-1)!)} cy={sy(ys.at(-1)!)} r={4} strokeWidth={2} className="fill-gold stroke-dusk" />
          )}
          {hover !== null && (
            <g>
              <line x1={sx(xs[hover])} x2={sx(xs[hover])} y1={T} y2={H - B} stroke="currentColor" className="text-cream/30" />
              <circle cx={sx(xs[hover])} cy={sy(ys[hover])} r={5} strokeWidth={2} className="fill-gold stroke-dusk" />
            </g>
          )}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-white/15 bg-night/95 px-2 py-1 text-xs"
            style={{ left: `${Math.min(85, Math.max(15, (sx(xs[hover]) / W) * 100))}%` }}>
            <span className="font-semibold">{num.format(ys[hover])}</span> <span className="text-cream/60">{when.format(new Date(xs[hover]))}</span>
          </div>
        )}
      </div>
      <details className="text-xs text-cream/60">
        <summary className="cursor-pointer hover:text-gold touch:py-3.5">Tingnan bilang table</summary>
        <table className="mt-2">
          <tbody>
            {[...days].reverse().map(([day, p]) => (
              <tr key={day}><td className="pr-4">{day}</td><td className="text-right text-cream/80">{num.format(p.value)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
