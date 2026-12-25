'use client';
import { useDeferredValue, useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Check, Moon, Plus, Search } from 'lucide-react';
import { CopyButton } from '@/components/CopyButton';

export type OpenReel = { id: string; title: string; date: string; cover: string; caption: string; titles: string; comment: string };

// The studio on the owner's PC (studio-pc/server.mjs), where a reel can be made without the sign-in. It answers only on
// that PC, so this link does nothing for anyone else.
const PC_STUDIO = 'http://127.0.0.1:47494';

const day = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

// "Na-post na", kept in this browser only.
const posted = {
  key: (id: string) => `post:${id}`,
  watch(tell: () => void) {
    window.addEventListener('storage', tell);
    return () => window.removeEventListener('storage', tell);
  },
  all: () => { try { return Object.keys(localStorage).filter(k => k.startsWith('post:')).sort().join(); } catch { return ''; } },
  set(id: string, on: boolean) {
    try { if (on) localStorage.setItem(posted.key(id), '1'); else localStorage.removeItem(posted.key(id)); } catch { return; }
    window.dispatchEvent(new Event('storage'));
  },
};
// The reel that is open is in the address (#id), so the phone's Back button closes it.
const hash = {
  watch(tell: () => void) {
    window.addEventListener('hashchange', tell);
    return () => window.removeEventListener('hashchange', tell);
  },
  now: () => location.hash.slice(1),
};

export function OpenReels({ reels }: { reels: OpenReel[] }) {
  const open = useSyncExternalStore(hash.watch, hash.now, () => '');
  const done = new Set(useSyncExternalStore(posted.watch, posted.all, () => '').split(','));
  const [text, setText] = useState('');
  const [hide, setHide] = useState(false);
  const [maker, setMaker] = useState(false);
  const q = useDeferredValue(text).trim().toLowerCase();
  const reel = reels.find(r => r.id === open);
  const isDone = (r: OpenReel) => done.has(posted.key(r.id));
  const shown = reels.filter(r => (!hide || !isDone(r)) && `${r.title} ${r.caption}`.toLowerCase().includes(q));

  if (reel) return <OneReel key={reel.id} reel={reel} done={isDone(reel)} />;
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <button type="button" onClick={() => setMaker(!maker)} aria-expanded={maker} className="btn-gold w-full py-3 text-base sm:w-auto">
          <Plus aria-hidden="true" className="icon" />Bagong reel
        </button>
        {maker && (
          <div className="card space-y-3">
            <p className="font-semibold">Ginagawa ang bagong reel sa studio ng PC mo.</p>
            <p className="text-sm text-cream/70">Walang login doon. Sa PC mo lang ito bubukas, hindi sa cellphone. Kung hindi bumukas, i-double-click muna ang “Buksan ang Studio” sa folder na studio-pc.</p>
            <a href={PC_STUDIO} target="_blank" rel="noreferrer" className="btn-gold">Buksan ang studio sa PC</a>
          </div>
        )}
      </div>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-gold">Mga reel</h1>
          <label className="chip"><input type="checkbox" className="sr-only" checked={hide} onChange={e => setHide(e.target.checked)} />Itago ang na-post na</label>
        </div>
        <div className="relative">
          <label htmlFor="reel-search" className="sr-only">Hanapin ang reel</label>
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-cream/50" />
          <input id="reel-search" type="search" value={text} onChange={e => setText(e.target.value)} autoComplete="off" placeholder="Hanapin ang reel…" className="field min-h-11 pl-11" />
        </div>
        <p role="status" className="text-sm text-cream/60">{shown.length ? `${shown.length} reel` : 'Walang reel na tugma.'}</p>
        <ul aria-label="Mga reel" className="grid grid-cols-2 gap-3">
          {shown.map(r => (
            <li key={r.id} className="card min-w-0 p-2.5 transition sm:p-3 hover:border-gold/60">
              <a href={`#${r.id}`} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- already small webp files */}
                {r.cover ? <img src={r.cover} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-md object-cover object-bottom sm:aspect-auto sm:h-28 sm:w-16 sm:shrink-0" />
                  : <div className="flex aspect-[4/5] w-full items-center justify-center rounded-md bg-night/80 sm:aspect-auto sm:h-28 sm:w-16 sm:shrink-0"><Moon aria-hidden="true" className="size-6 text-gold/60" /></div>}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug wrap-anywhere sm:line-clamp-3 sm:text-base">{r.title}</p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${isDone(r) ? 'bg-white/10 text-cream/70' : 'bg-emerald-400/15 text-emerald-300'}`}>{isDone(r) ? 'Na-post na' : 'Tapos na'}</span>
                  <p className="text-xs text-cream/55">{day.format(new Date(r.date))}</p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function OneReel({ reel, done }: { reel: OpenReel; done: boolean }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const parts = [['Caption', reel.caption], ['Mga pamagat', reel.titles], ['Unang comment', reel.comment]].filter(p => p[1]);
  return (
    <div className="space-y-6">
      <a href="#" className="inline-flex items-center gap-1.5 text-sm text-gold hover:underline touch:min-h-11"><ArrowLeft aria-hidden="true" className="icon" />Mga reel</a>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold wrap-anywhere">{reel.title}</h1>
        <p className="text-sm text-cream/55">{day.format(new Date(reel.date))}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-[14rem_1fr]">
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- already a small webp file */}
          {reel.cover && <img src={reel.cover} alt="Cover" className="mx-auto w-full max-w-60 rounded-xl" />}
          <button type="button" aria-pressed={done} onClick={() => posted.set(reel.id, !done)} className="btn-ghost w-full">
            {done && <Check aria-hidden="true" className="icon" />}{done ? 'Na-post na' : 'Markahan na na-post na'}
          </button>
        </div>
        <div className="min-w-0 space-y-4">
          {parts.map(([name, words]) => (
            <section key={name} className="card space-y-2">
              <div className="flex items-center justify-between gap-3"><h2 className="font-bold text-gold">{name}</h2><CopyButton text={words} label="Kopyahin" done="Nakopya" /></div>
              <p className="text-sm whitespace-pre-wrap text-cream/85 wrap-anywhere">{words}</p>
            </section>
          ))}
          <p className="text-sm text-cream/55">Nasa PC mo ang video, sa folder na Kwentong Bayan Videos.</p>
        </div>
      </div>
    </div>
  );
}
