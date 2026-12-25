'use client';
import { useDeferredValue, useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Check, ChevronRight, House, Moon, Search } from 'lucide-react';
import { CopyButton } from '@/components/CopyButton';
import { FolderGlyph } from '@/components/FolderGlyph';
import { NewReelForm } from '@/components/NewReelForm';
import { PcReelPage } from '@/components/PcReelPage';
import { PcFiles, ScanCode, usePcStudio, type Pc } from '@/components/PcStudio';
import { ThinProgress } from '@/components/RenderProgress';
import { useHash } from '@/lib/hash';
import { OPEN_HOME, OPEN_NAV } from '@/lib/nav';
import { statusLabel, type Folder } from '@/lib/reel';

// `file`: the video's name in the PC's folder, without .mp4; `thumb`: its cover's address on the PC's studio.
export type OpenReel = { id: string; file: string; thumb: string | null; folder: string | null; title: string; date: string; cover: string; caption: string; titles: string; comment: string };

const day = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

const folderHash = (id: string) => `folder-${id}`;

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
export function OpenReels({ reels, folders }: { reels: OpenReel[]; folders: Folder[] }) {
  const open = useHash();
  const done = new Set(useSyncExternalStore(posted.watch, posted.all, () => '').split(','));
  const [text, setText] = useState('');
  const [hide, setHide] = useState(false);
  const pc = usePcStudio();
  const q = useDeferredValue(text).trim().toLowerCase();
  const reel = reels.find(r => r.id === open);
  const isDone = (r: OpenReel) => done.has(posted.key(r.id));
  // Like the website's list: a folder shows its own reels, the top only those in none, and a search looks in all.
  const folder = folders.find(f => open === folderHash(f.id)) ?? null, here = folder?.id ?? null;
  const inside = q ? [] : folders.filter(f => f.parent === here);
  const shown = reels.filter(r => (q || r.folder === here) && (!hide || !isDone(r)) && `${r.title} ${r.caption}`.toLowerCase().includes(q));

  const making = pc.reels.find(r => r.id === open);
  // Reels made in the PC's studio, until the list itself has them.
  const listed = new Set(reels.map(r => r.file));
  const mine = here && !q ? [] : pc.reels.filter(r => !listed.has((r.pc_file ?? '').replace(/\.mp4$/, '')) && `${r.title ?? ''} ${r.topic}`.toLowerCase().includes(q));

  const page = open && OPEN_NAV.find(p => p.href === `${OPEN_HOME}#${open}`);
  if (page) {
    return (
      <div className="card space-y-2">
        <h1 className="text-xl font-bold text-gold">{page.label}</h1>
        <p>Sarado muna ito habang sarado ang Supabase: doon nakatago ang laman ng page na ito.</p>
        <p className="text-sm text-cream/60">Gumagana ang Mga reel at ang Bagong reel.</p>
      </div>
    );
  }
  if (reel) return <OneReel key={reel.id} reel={reel} done={isDone(reel)} pc={pc} folder={folders.find(f => f.id === reel.folder)} />;
  if (making) return <div className="space-y-6"><Back /><PcReelPage key={making.id} reel={making} pc={pc} /></div>;
  return (
    <div className="space-y-8">
      {pc.state !== 'idle' && (
        <p role="status" className={`flex items-center gap-2 text-sm ${pc.state === 'on' ? 'text-emerald-300' : 'text-[#f0a49b]'}`}>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${pc.state === 'on' ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-banig'}`} />
          {pc.state === 'on' ? 'PC online: reels will be made now' : pc.away}
        </p>
      )}
      <ScanCode pc={pc} />
      <NewReelForm defaultVoice="" make={pc.make} onOpen={pc.load} />
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-gold">Mga reel</h1>
          <label className="chip"><input type="checkbox" className="sr-only" checked={hide} onChange={e => setHide(e.target.checked)} />Itago ang na-post na</label>
        </div>
        {folder && !q && (
          <nav aria-label="Kinaroroonan" className="flex flex-wrap items-center gap-1 text-sm">
            <a href="#" className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-cream/70 hover:bg-white/10 hover:text-gold touch:min-h-11 touch:px-3"><House aria-hidden="true" className="icon" />Lahat</a>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-cream/40" />
            <span aria-current="page" className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-gold/15 px-2 py-1.5 font-semibold text-gold touch:px-3"><FolderGlyph folder={folder} />{folder.name}</span>
          </nav>
        )}
        <div className="relative">
          <label htmlFor="reel-search" className="sr-only">Hanapin ang reel</label>
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-cream/50" />
          <input id="reel-search" type="search" value={text} onChange={e => setText(e.target.value)} autoComplete="off" placeholder="Hanapin ang reel…" className="field min-h-11 pl-11" />
        </div>
        {inside.length > 0 && (
          <ul aria-label="Mga folder" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {inside.map(f => {
              const n = reels.filter(r => r.folder === f.id).length;
              return (
                <li key={f.id} className="min-w-0">
                  <a href={`#${folderHash(f.id)}`} className="card flex h-full flex-col gap-1 p-2.5 transition sm:flex-row sm:items-center sm:gap-3 sm:p-3 hover:border-gold/60">
                    <FolderGlyph folder={f} className="size-6 sm:size-8" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-semibold leading-tight wrap-anywhere sm:text-base sm:leading-snug">{f.name}</span>
                      <span className="block text-xs text-cream/50">{n ? `${n} reel` : 'Walang laman'}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        <p role="status" className="text-sm text-cream/60">{shown.length + mine.length ? `${shown.length + mine.length} reel` : q ? 'Walang reel na tugma.' : 'Walang laman.'}</p>
        <ul aria-label="Mga reel" className="grid grid-cols-2 gap-3">
          {mine.map(r => (
            <li key={r.id} className="card min-w-0 p-2.5 transition sm:p-3 hover:border-gold/60">
              <a href={`#${r.id}`} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                <div className="flex aspect-[4/5] w-full items-center justify-center rounded-md bg-night/80 sm:aspect-auto sm:h-28 sm:w-16 sm:shrink-0"><Moon aria-hidden="true" className="size-6 text-gold/60" /></div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug wrap-anywhere sm:line-clamp-3 sm:text-base">{r.episode && <span className="mr-1.5 text-gold">EP {r.episode}</span>}{r.title ?? r.topic}</p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${r.status === 'script_ready' ? 'bg-gold/20 text-gold' : r.status === 'failed' ? 'bg-banig/30 text-[#f0a49b]' : 'bg-white/10 text-cream/70'}`}>{statusLabel(r)}</span>
                  {r.status === 'rendering' && <ThinProgress step={r.step} times={r.step_times} length={r.length} />}
                  <p className="text-xs text-cream/55">{day.format(new Date(r.created_at))}</p>
                </div>
              </a>
            </li>
          ))}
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

const Back = ({ folder }: { folder?: Folder }) => (
  <a href={`#${folder ? folderHash(folder.id) : ''}`} className="inline-flex items-center gap-1.5 text-sm text-gold hover:underline touch:min-h-11"><ArrowLeft aria-hidden="true" className="icon" />{folder?.name ?? 'Mga reel'}</a>
);

// With the PC's studio reached (this browser is on that PC), the video itself plays and can be saved.
function OneReel({ reel, done, pc, folder }: { pc: Pc; folder?: Folder; reel: OpenReel; done: boolean }) {
  const video = pc.state === 'on';
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const parts = [['Caption', reel.caption], ['Mga pamagat', reel.titles], ['Unang comment', reel.comment]].filter(p => p[1]);
  return (
    <div className="space-y-6">
      <Back folder={folder} />
      <div className="space-y-1">
        <h1 className="text-2xl font-bold wrap-anywhere">{reel.title}</h1>
        <p className="text-sm text-cream/55">{day.format(new Date(reel.date))}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-[14rem_1fr]">
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- already a small webp file */}
          {!video && reel.cover && <img src={reel.cover} alt="Cover" className="mx-auto w-full max-w-60 rounded-xl" />}
          {video && <video controls playsInline preload="none" poster={reel.cover || undefined} src={pc.url(encodeURIComponent(`${reel.file}.mp4`))} className="mx-auto w-full max-w-60 rounded-xl bg-black" />}
          <PcFiles file={`${reel.file}.mp4`} thumb={reel.thumb} pc={pc} />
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
          {!video && <p className="text-sm text-cream/55">Nasa PC mo ang video, sa folder na Kwentong Bayan Videos.</p>}
        </div>
      </div>
    </div>
  );
}
