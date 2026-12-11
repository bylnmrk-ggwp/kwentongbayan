import Link from 'next/link';
import { change, fixes, gained, holdAt, perThousand, watched, HOOK_AT, MIN_PLAYS, WEAK_HOOK, WEAK_WATCH, type Point, type ReelStat } from '@/lib/dashboard';
import type { Report } from '@/lib/reel';
import { LineChart } from '@/components/LineChart';
import { Retention } from '@/components/Retention';
import { NicheSuggestion, Suggestions } from '@/components/ReportBody';

// What the dashboard page reads from Supabase: the last 30 days of readings (oldest first), the newest reading with
// its reels, the newest one from at least 24 hours ago (for each reel's new plays), and the latest report.
export type DashboardData = {
  now: number;
  rows: { taken_at: string; followers: number | null; plays: number | null }[];
  latest: { taken_at: string; followers: number | null; plays: number | null; reels: ReelStat[] | null } | null;
  older: { taken_at: string; reels: ReelStat[] | null } | null;
  report: (Pick<Report, 'id' | 'for_date' | 'niche' | 'plan' | 'suggestions'>) | null;
};

const HOUR = 3_600_000;
const num = new Intl.NumberFormat('en-PH');
const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const day = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'Asia/Manila' });
const pct = (x: number | null) => (x === null ? '—' : x > 1 ? '100%+' : `${Math.round(x * 100)}%`);
const n = (x: number | null) => (x === null ? '—' : num.format(x));
const signed = (x: number | null) => (x === null ? null : `${x >= 0 ? '+' : ''}${num.format(x)}`);

// The page's progress and what to fix, from the hourly readings.
export function DashboardView({ data: { now, rows, latest, older, report } }: { data: DashboardData }) {
  if (!latest) {
    return (
      <p className="card text-cream/70">
        Wala pang numero. Babasahin ng PC ang page sa loob ng isang oras habang bukas ito at nakakonekta ang Facebook
        page (worker\connect-facebook.cmd).
      </p>
    );
  }

  const series = rows;
  const followers: Point[] = series.map(r => ({ at: r.taken_at, value: r.followers }));
  const plays: Point[] = series.map(r => ({ at: r.taken_at, value: r.plays }));
  const reels = (latest.reels ?? []).toSorted((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
  const totalPlays = latest.plays ?? 0;
  const fromReels = reels.reduce((s, r) => s + (r.followers ?? 0), 0);
  const comments = reels.reduce((s, r) => s + (r.comments ?? 0), 0);
  const new24 = gained(reels, older?.reels ?? null);
  const todo = fixes(reels, now);
  const stale = now - Date.parse(latest.taken_at) > 2 * HOUR;
  const chartable = (p: Point[]) => p.filter((x): x is { at: string; value: number } => x.value !== null);

  return (
    <div className="space-y-6">
      <p className="text-sm text-cream/60">
        Huling basa: {when.format(new Date(latest.taken_at))}
        {stale && <span className="ml-2 text-[#f0a49b]">⚠ Luma na: mukhang patay ang PC, kaya hindi pa ito na-update.</span>}
      </p>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Followers" value={n(latest.followers)}
          note={[signed(change(followers, now, 24)) && `${signed(change(followers, now, 24))} sa 24 oras`, signed(change(followers, now, 168)) && `${signed(change(followers, now, 168))} sa 7 araw`].filter(Boolean).join(' · ')} />
        <Tile label="Plays (lahat ng reel)" value={n(totalPlays)}
          note={signed(change(plays, now, 24)) ? `${signed(change(plays, now, 24))} sa 24 oras` : ''} />
        <Tile label="Followers mula sa reels" value={n(fromReels)}
          note={perThousand(fromReels, totalPlays) === null ? '' : `${perThousand(fromReels, totalPlays)!.toFixed(1)} bawat 1,000 plays`} />
        <Tile label="Comments" value={n(comments)}
          note={perThousand(comments, totalPlays) === null ? '' : `${perThousand(comments, totalPlays)!.toFixed(1)} bawat 1,000 plays`} />
      </section>

      <section className="card grid gap-6 md:grid-cols-2">
        {chartable(followers).length >= 2 && chartable(plays).length >= 2 ? (
          <>
            <LineChart label="Followers" points={chartable(followers)} />
            <LineChart label="Plays ng lahat ng reel" points={chartable(plays)} />
          </>
        ) : (
          <p className="text-sm text-cream/60 md:col-span-2">
            Lalabas ang mga chart pagkatapos ng ikalawang basa (bawat oras habang bukas ang PC).
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Ano ang dapat ayusin</h2>
        {todo.length ? (
          <ul className="space-y-3">
            {todo.map(f => (
              <li key={f.kind} className="rounded-lg border border-[#f0a49b]/40 bg-banig/15 p-3">
                <p><span aria-hidden>⚠ </span><span className="sr-only">Babala: </span>{f.text}</p>
                {f.reels.length > 0 && (
                  <p className="mt-1 text-sm text-cream/60">
                    {f.reels.slice(0, 3).join(' · ')}{f.reels.length > 3 && ` · at ${f.reels.length - 3} pa`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/80"><span aria-hidden>✓ </span>Walang malaking problema sa mga numero ngayon.</p>
        )}
      </section>

      {report && (
        <section className="card space-y-4">
          <h2 className="font-serif text-xl font-bold text-gold">Mula sa huling report</h2>
          {report.plan
            ? <NicheSuggestion plan={report.plan} />
            : report.niche && <p><span className="font-semibold text-gold">Niche: </span>{report.niche}</p>}
          <Suggestions report={report} />
          <Link href="/reports" className="btn-ghost">Basahin ang buong report</Link>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Mga reel</h2>
        <p className="text-xs text-cream/50">
          ⚠ = mahina (wala pang {pct(WEAK_WATCH)} ang napanood, o wala pang {pct(WEAK_HOOK)} ang nanonood pa sa {HOOK_AT} segundo),
          kapag may {MIN_PLAYS}+ plays na.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-left text-xs text-cream/60">
              <tr>
                <th className="py-2 pr-3 font-medium">Reel</th>
                <th className="py-2 pr-3 text-right font-medium">Plays</th>
                <th className="py-2 pr-3 text-right font-medium">Napanood</th>
                <th className="py-2 pr-3 text-right font-medium">Sa {HOOK_AT} s</th>
                <th className="py-2 pr-3 text-right font-medium">Followers</th>
                <th className="py-2 pr-3 text-right font-medium" title="Reactions · Comments · Shares">React · Com · Share</th>
                <th className="py-2 font-medium">Nanonood pa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {reels.map(r => {
                const judged = (r.plays ?? 0) >= MIN_PLAYS;
                const w = watched(r), h = holdAt(r, HOOK_AT);
                const weak = (x: number | null, line: number) => judged && x !== null && x < line;
                const plus = signed(new24.get(r.id) ?? null);
                return (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-3">
                      {r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="hover:text-gold">{r.title || 'Reel'}</a> : r.title || 'Reel'}
                      <span className="block text-xs text-cream/50">
                        {r.posted ? day.format(new Date(r.posted)) : '—'}{r.seconds !== null && ` · ${Math.round(r.seconds)}s`}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <span className="font-semibold">{n(r.plays)}</span>
                      {plus && <span className="block text-xs text-cream/50">{plus} sa 24 oras</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{weak(w, WEAK_WATCH) && <span aria-label="mahina">⚠ </span>}{pct(w)}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{weak(h, WEAK_HOOK) && <span aria-label="mahina">⚠ </span>}{pct(h)}</td>
                    <td className="py-2 pr-3 text-right">{n(r.followers)}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{n(r.reactions)} · {n(r.comments)} · {n(r.shares)}</td>
                    <td className="py-2"><Retention graph={r.retention} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-cream/60">{label}</p>
      <p className="font-serif text-3xl font-bold text-cream">{value}</p>
      {note && <p className="text-xs text-cream/60">{note}</p>}
    </div>
  );
}
