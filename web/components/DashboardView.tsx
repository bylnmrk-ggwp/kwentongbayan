import Link from 'next/link';
import { Check, TriangleAlert } from 'lucide-react';
import { byPostHour, change, comparable, fixes, gained, holdAt, perThousand, top, watchRanking, watched, HOOK_AT, MIN_PLAYS, WEAK_HOOK, WEAK_WATCH, type Point, type ReelStat } from '@/lib/dashboard';
import type { Report } from '@/lib/reel';
import { LineChart } from '@/components/LineChart';
import { Retention } from '@/components/Retention';
import { BarList } from '@/components/BarList';
import { Weak } from '@/components/Weak';
import { NicheSuggestion, Suggestions } from '@/components/ReportBody';

// What the dashboard page reads from Supabase: the last 30 days of readings (oldest first), the newest reading with
// its reels, the newest one from at least 24 hours before it (for each reel's new plays), and the latest report.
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

  const followers: Point[] = rows.map(r => ({ at: r.taken_at, value: r.followers }));
  const plays: Point[] = rows.map(r => ({ at: r.taken_at, value: r.plays }));
  const reels = (latest.reels ?? []).toSorted((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
  const totalPlays = latest.plays ?? 0;
  const fromReels = reels.reduce((s, r) => s + (r.followers ?? 0), 0);
  const comments = reels.reduce((s, r) => s + (r.comments ?? 0), 0);
  // Each reel's new plays over the day before the latest reading, when there is a reading close to a day before it.
  const new24 = gained(reels, older && comparable(latest.taken_at, older.taken_at, 24) ? older.reels : null);
  const todo = fixes(reels, now);
  const stale = now - Date.parse(latest.taken_at) > 2 * HOUR;
  const chartable = (p: Point[]) => p.filter((x): x is { at: string; value: number } => x.value !== null);
  const judged = (r: ReelStat) => (r.plays ?? 0) >= MIN_PLAYS;
  const weak = (r: ReelStat, x: number | null, line: number) => judged(r) && x !== null && x < line;
  const perK = (x: number) => perThousand(x, totalPlays);
  const delta = (p: Point[], hours: number, what: string) => {
    const d = signed(change(p, hours));
    return d ? `${d} sa ${what}` : '';
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-cream/60">
        Huling basa: {when.format(new Date(latest.taken_at))}
        {stale && <span className="block text-[#f0a49b]"><TriangleAlert aria-hidden="true" className="icon mr-1" />Luma na: mukhang patay ang PC, kaya hindi pa ito na-update.</span>}
      </p>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Followers" value={n(latest.followers)} note={[delta(followers, 24, '24 oras'), delta(followers, 168, '7 araw')].filter(Boolean).join(' · ')} />
        <Tile label="Plays (lahat)" value={n(totalPlays)} note={delta(plays, 24, '24 oras')} />
        <Tile label="Followers mula sa reels" value={n(fromReels)} note={perK(fromReels) === null ? '' : `${perK(fromReels)!.toFixed(1)} bawat 1,000 plays`} />
        <Tile label="Comments" value={n(comments)} note={perK(comments) === null ? '' : `${perK(comments)!.toFixed(1)} bawat 1,000 plays`} />
      </section>

      <section className="card space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Ano ang dapat ayusin</h2>
        {todo.length ? (
          <ul className="space-y-3">
            {todo.map(f => (
              <li key={f.kind} className="rounded-lg border border-[#f0a49b]/40 bg-banig/15 p-3 text-sm sm:text-base">
                <p><TriangleAlert aria-hidden="true" className="icon mr-1.5 text-[#f0a49b]" /><span className="sr-only">Babala: </span>{f.text}</p>
                {f.reels.length > 0 && (
                  <p className="mt-1 text-xs text-cream/60 sm:text-sm">
                    {f.reels.slice(0, 3).join(' · ')}{f.reels.length > 3 && ` · at ${f.reels.length - 3} pa`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/80"><Check aria-hidden="true" className="icon mr-1.5 text-emerald-300" />Walang malaking problema sa mga numero ngayon.</p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="card">
          <BarList title="Pinakapinanood na reel" caption="Plays ng bawat reel, top 8"
            bars={top(reels, r => r.plays, 8).map(({ reel: r, value }) => ({ key: r.id, label: r.title || 'Reel', value, figure: num.format(value), href: r.link }))} />
        </div>
        <div className="card">
          <BarList title="Gaano katagal pinanood" max={1}
            caption={<>% ng reel na napapanood bawat play: ang 8 pinakamataas at lahat ng mahina (mga reel na may {MIN_PLAYS}+ plays). <Weak /> = wala pang {pct(WEAK_WATCH)}.</>}
            bars={watchRanking(reels, 8).map(({ reel: r, value }) => ({
              key: r.id, label: r.title || 'Reel', value: Math.min(1, value), figure: pct(value), weak: value < WEAK_WATCH, href: r.link }))} />
        </div>
        <div className="card">
          <BarList title="Followers na dinala" caption="Ang 8 reel na pinakamaraming followers na dinala"
            bars={top(reels, r => r.followers, 8).map(({ reel: r, value }) => ({ key: r.id, label: r.title || 'Reel', value, figure: num.format(value), href: r.link }))} />
        </div>
        <div className="card">
          <BarList title="Plays ayon sa oras ng post" caption="Karaniwang plays bawat reel, oras sa Manila (mga reel na isang araw na o higit). Maliit pa ang bilang, kaya gabay lang."
            bars={byPostHour(reels, now).map(s => ({ key: s.label, label: s.label, note: `${s.count} reel`, value: s.avg, figure: num.format(s.avg) }))} />
        </div>
      </section>

      <section className="card grid grid-cols-1 gap-6 md:grid-cols-2">
        {chartable(followers).length >= 2 && chartable(plays).length >= 2 ? (
          <>
            <LineChart label="Followers sa paglipas ng oras" points={chartable(followers)} />
            <LineChart label="Plays ng lahat ng reel" points={chartable(plays)} />
          </>
        ) : (
          <p className="text-sm text-cream/60 md:col-span-2">
            Lalabas ang chart ng followers at plays sa paglipas ng oras pagkatapos ng ikalawang basa (bawat oras habang
            bukas ang PC).
          </p>
        )}
      </section>

      {report && (
        <section className="card space-y-4">
          <h2 className="font-serif text-xl font-bold text-gold">Mula sa huling report</h2>
          {report.plan
            ? <NicheSuggestion plan={report.plan} />
            : report.niche && <p><span className="font-semibold text-gold">Niche: </span>{report.niche}</p>}
          <Suggestions report={report} />
          <Link href="/reports" className="btn-ghost w-full sm:w-auto">Basahin ang buong report</Link>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Mga reel</h2>
        <p className="text-xs text-cream/50">
          <Weak /> = mahina (wala pang {pct(WEAK_WATCH)} ang napanood, o wala pang {pct(WEAK_HOOK)} ang nanonood pa sa {HOOK_AT} segundo),
          kapag may {MIN_PLAYS}+ plays na.
        </p>

        <ul className="divide-y divide-white/10 md:hidden">
          {reels.map(r => {
            const w = watched(r), h = holdAt(r, HOOK_AT), plus = signed(new24.get(r.id) ?? null);
            return (
              <li key={r.id} className="space-y-2 py-3">
                <div>
                  {r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="-my-2.5 block py-2.5 font-semibold wrap-anywhere hover:text-gold">{r.title || 'Reel'}</a> : <span className="font-semibold wrap-anywhere">{r.title || 'Reel'}</span>}
                  <span className="block text-xs text-cream/50">
                    {r.posted ? day.format(new Date(r.posted)) : '—'}{r.seconds !== null && ` · ${Math.round(r.seconds)}s`}
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  <Stat label="Plays" value={n(r.plays)} note={plus ? `${plus} sa 24 oras` : undefined} />
                  <Stat label="Napanood" value={pct(w)} warn={weak(r, w, WEAK_WATCH)} />
                  <Stat label={`Sa ${HOOK_AT} s`} value={pct(h)} warn={weak(r, h, WEAK_HOOK)} />
                </dl>
                <div className="flex items-center justify-between gap-3 text-xs text-cream/70">
                  <span className="min-w-0">{n(r.followers)} followers · {n(r.reactions)} react · {n(r.comments)} com · {n(r.shares)} share</span>
                  <Retention graph={r.retention} />
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden md:block">
          <table className="w-full text-sm">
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
                const w = watched(r), h = holdAt(r, HOOK_AT), plus = signed(new24.get(r.id) ?? null);
                return (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-3 wrap-anywhere">
                      {r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="hover:text-gold">{r.title || 'Reel'}</a> : r.title || 'Reel'}
                      <span className="block text-xs text-cream/50">
                        {r.posted ? day.format(new Date(r.posted)) : '—'}{r.seconds !== null && ` · ${Math.round(r.seconds)}s`}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <span className="font-semibold">{n(r.plays)}</span>
                      {plus && <span className="block text-xs text-cream/50">{plus} sa 24 oras</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{weak(r, w, WEAK_WATCH) && <Weak />}{pct(w)}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{weak(r, h, WEAK_HOOK) && <Weak />}{pct(h)}</td>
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

function Stat({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-night/60 px-2 py-1.5">
      <dt className="text-[11px] text-cream/50">{label}</dt>
      <dd className="font-semibold">{warn && <Weak />}{value}</dd>
      {note && <dd className="text-[11px] text-cream/50">{note}</dd>}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card p-3 sm:p-4">
      <p className="text-xs text-cream/60">{label}</p>
      <p className="font-serif text-2xl font-bold text-cream sm:text-3xl">{value}</p>
      {note && <p className="text-[11px] leading-snug text-cream/60 sm:text-xs">{note}</p>}
    </div>
  );
}
