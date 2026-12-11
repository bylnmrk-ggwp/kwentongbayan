// A reel's retention graph as a small line: how many viewers are still watching, from the start to the end.
const W = 80, H = 28;

export function Retention({ graph }: { graph: number[] }) {
  if (graph.length < 2) return <span className="text-cream/40">—</span>;
  const pct = (i: number) => `${Math.round(graph[i] * 100)}%`;
  const d = graph.map((v, i) => `${i ? 'L' : 'M'}${((i / (graph.length - 1)) * W).toFixed(1)},${(2 + (1 - v) * (H - 4)).toFixed(1)}`).join('');
  const summary = `Nanonood pa: ${pct(0)} sa simula, ${pct(Math.round((graph.length - 1) / 2))} sa gitna, ${pct(graph.length - 1)} sa dulo`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={summary}>
      <title>{summary}</title>
      <line x1={0} x2={W} y1={H - 2} y2={H - 2} stroke="currentColor" className="text-white/10" />
      <path d={d} fill="none" stroke="#ecbd52" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
