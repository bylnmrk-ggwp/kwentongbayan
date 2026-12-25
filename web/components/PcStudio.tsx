'use client';
import { Download, ImageDown, Laptop } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormState } from '@/app/actions';
import type { Reel } from '@/lib/reel';

// The studio on the owner's PC (studio-pc/server.mjs), where /mga-reel makes its reels without the sign-in or the
// database. The browser itself talks to it, so it works only in a browser on that PC: anyone else's finds nothing there.
export const PC_STUDIO = 'http://127.0.0.1:47494';
export const videoUrl = (file: string) => `${PC_STUDIO}/${encodeURIComponent(file)}`;
export type PcReel = Reel & { pc_file?: string | null };
type Rows = Partial<PcReel> & Pick<PcReel, 'id' | 'topic' | 'status' | 'created_at'>;

export const AWAY = 'Hindi maabot ang studio sa PC mo. Buksan ang page na ito sa PC mismo, i-double-click ang “Buksan ang Studio” sa folder na studio-pc, at pindutin ang Allow kung magtanong ang browser.';
const KNOWN = 'pc-studio';       // this browser has reached the studio before, so it may connect without being asked
const WORKING = ['queued', 'scripting', 'revise', 'approved', 'rendering'];

// Columns the PC's list leaves out until they are used.
const whole = (r: Rows): PcReel => ({ title: null, engine: 'auto', language: 'tagalog', voice: '', notes: '', hooks: null, hook_index: null, script: null,
  feedback: null, slug: null, post: null, duration: null, error: null, step: null, step_times: null, failed_step: null, length: 'short',
  series: null, episode: null, folder: null, music: false, own_script: false, uri: null, kanta: null, ratio: '9:16', ...r });

export function usePcStudio() {
  const [reels, setReels] = useState<PcReel[]>([]);
  const [state, setState] = useState<'idle' | 'on' | 'away'>('idle');
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetch(`${PC_STUDIO}/api`, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      setReels(((await r.json()) as { reels: Rows[] }).reels.map(whole));
      setState('on');
      try { localStorage.setItem(KNOWN, '1'); } catch { /* private window: it asks again next time */ }
    } catch {
      setState('away');
    } finally {
      busy.current = false;
    }
  }, []);

  // Only a browser that has connected before looks for the studio by itself: a visitor is never asked for permission.
  useEffect(() => {
    let known = false;
    try { known = localStorage.getItem(KNOWN) === '1'; } catch { /* no storage: wait for the button */ }
    if (!known) return;
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);
  const every = reels.some(r => WORKING.includes(r.status)) ? 5_000 : 20_000;
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setInterval(() => { if (!document.hidden) load(); }, every);
    return () => clearInterval(timer);
  }, [state, every, load]);

  // One order to the PC. `opened` is the reel it made, for a new reel or episode.
  const send = async (name: string, body: object): Promise<{ error?: string; opened?: string }> => {
    try {
      const r = await fetch(`${PC_STUDIO}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json() as { error?: string; reel?: { id?: string } };
      if (!r.ok) return { error: d.error ?? AWAY };
      await load();
      return { opened: d.reel?.id };
    } catch {
      return { error: AWAY };
    }
  };
  const order = async (name: string, body: object): Promise<FormState> => {
    const { error } = await send(name, body);
    return error ? { error } : null;
  };
  const start = async (name: string, body: object): Promise<FormState> => {
    const { error, opened } = await send(name, body);
    if (error) return { error };
    location.hash = opened ?? '';
    return null;
  };

  // The same calls as the website's own (app/actions.ts), for the same forms.
  return {
    reels, state, load,
    make: async (_: FormState, form: FormData): Promise<FormState> => {
      const values = Object.fromEntries([...form].map(([k, v]) => [k, String(v)]));
      const r = await start('new', values);
      return r?.error ? { error: r.error, values } : null;
    },
    approve: (id: string, script: string[], hook: number, engine: string) => order('approve', { id, script, hook, engine }),
    change: (id: string, feedback: string) => order('changes', { id, feedback }),
    retry: (id: string) => order('retry', { id }),
    next: (id: string, notes: string, length: string, kanta = '') => start('next', { id, notes, length, kanta }),
    remove: (id: string) => start('remove', { id }),
  };
}
export type Pc = ReturnType<typeof usePcStudio>;

// Saves a reel's video and its full-size thumbnail (`thumb`: its address on the studio) from the PC. Until this browser has reached the studio, the button reaches for it first.
export function PcFiles({ file, thumb, pc }: { file: string; thumb: string | null; pc: Pc }) {
  const [asking, setAsking] = useState(false);
  if (pc.state === 'on') {
    return (
      <div className="space-y-3">
        <a href={`${videoUrl(file)}?download`} className="btn-gold w-full"><Download aria-hidden="true" className="icon" />Download video</a>
        {thumb && <a href={`${PC_STUDIO}/${thumb}?download`} className="btn-gold w-full"><ImageDown aria-hidden="true" className="icon" />Download thumbnail</a>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button type="button" disabled={asking} onClick={async () => { setAsking(true); await pc.load(); setAsking(false); }} className="btn-gold w-full">
        <Laptop aria-hidden="true" className="icon" />{asking ? 'Kinukuha…' : 'Kunin ang mga file sa PC'}
      </button>
      {pc.state === 'away' && !asking && <p role="alert" className="text-sm text-[#f0a49b]">{AWAY}</p>}
    </div>
  );
}
