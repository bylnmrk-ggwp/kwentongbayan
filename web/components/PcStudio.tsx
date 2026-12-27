'use client';
import { Download, ImageDown, Laptop, ScanQrCode } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormState } from '@/app/actions';
import type { Reel } from '@/lib/reel';
import { readQr } from '@/lib/readQr';
import { findPc, keepForGood, keepLink, readLink, type PhoneLink } from '@/lib/phoneLink';

// The studio on the owner's PC (studio-pc/server.mjs), where /mga-reel makes its reels without the sign-in or the
// database. The browser itself talks to it: on that PC directly, on the owner's phone through the PC's tunnel with the
// key from its QR code (lib/phoneLink.ts). Anyone else's browser finds nothing.
const PC_STUDIO = 'http://127.0.0.1:47494';
export type PcReel = Reel & { pc_file?: string | null };
type Rows = Partial<PcReel> & Pick<PcReel, 'id' | 'topic' | 'status' | 'created_at'>;

const AWAY = 'Hindi maabot ang studio sa PC mo. Sa PC: i-double-click ang “Buksan ang Studio” sa folder na studio-pc, at pindutin ang Allow kung magtanong ang browser. Sa cellphone: ikonekta muna ang browser na ito gamit ang QR code.';
const PHONE_AWAY = 'Hindi maabot ang PC mo. Tiyaking bukas ito, may internet, at bukas ang studio.';
const KNOWN = 'pc-studio';       // this browser has reached the studio before, so it may connect without being asked
export const WORKING = ['queued', 'scripting', 'revise', 'approved', 'rendering'];

// Columns the PC's list leaves out until they are used.
const whole = (r: Rows): PcReel => ({ title: null, engine: 'auto', language: 'tagalog', voice: '', notes: '', hooks: null, hook_index: null, script: null,
  feedback: null, slug: null, post: null, duration: null, error: null, step: null, step_times: null, failed_step: null, length: 'short',
  series: null, episode: null, folder: null, music: false, own_script: false, uri: null, kanta: null, ratio: '9:16', ...r });

export function usePcStudio() {
  const [reels, setReels] = useState<PcReel[]>([]);
  const [state, setState] = useState<'idle' | 'on' | 'away'>('idle');
  const [away, setAway] = useState(AWAY);
  const [media, setMedia] = useState({ base: PC_STUDIO, ticket: '' });    // where the files are, and on a phone their ticket
  const busy = useRef(false);
  const link = useRef<PhoneLink | null>(null), base = useRef('');         // on a phone: its key, and the PC's address now

  const relayed = useRef(false);                                          // this device can't look the PC up: the site does
  const misses = useRef(0);

  // One call to the studio, by the road that works. On a phone: straight to the PC, or through this site when the phone's
  // network can't look the PC up (app/mga-reel/pc). Only the list is asked twice; an order goes once, by the road the
  // list has just taken, so it can never arrive double.
  const straight = useCallback(async (phone: PhoneLink, path: string, init: RequestInit, signal?: AbortSignal) => {
    if (!base.current) base.current = await findPc(phone, signal);
    return fetch(base.current + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${phone.key}` }, signal });
  }, []);
  const bySite = useCallback(async (phone: PhoneLink, path: string, init: RequestInit) => {
    const r = await fetch(`/mga-reel/pc${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${phone.key}`, 'X-Gist': phone.gist } });
    base.current = r.headers.get('X-Pc') ?? base.current;
    return r;
  }, []);
  const list = useCallback(async (): Promise<Response> => {
    const phone = link.current, init: RequestInit = { cache: 'no-store' };
    if (!phone) return fetch(PC_STUDIO + '/api', init);
    if (!relayed.current) {
      const r = await straight(phone, '/api', init, AbortSignal.timeout(6_000)).catch(() => null);
      if (r && r.status < 500) return r;                // Cloudflare itself answers 5xx for a tunnel that is gone
      base.current = '';
    }
    const r = await bySite(phone, '/api', init);
    relayed.current = r.status < 500;
    return r;
  }, [straight, bySite]);
  const give = useCallback(async (path: string, init: RequestInit): Promise<Response> => {
    const phone = link.current;
    if (!phone) return fetch(PC_STUDIO + path, init);
    const now = await list();
    if (!now.ok) return now;
    return relayed.current ? bySite(phone, path, init) : straight(phone, path, init);
  }, [list, straight, bySite]);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await list();
      const d = await r.json() as { reels: Rows[]; ticket?: string; error?: string };
      if (r.status === 401 && d.error) { setAway(d.error); setState('away'); return; }
      if (!r.ok) throw new Error(String(r.status));
      setReels(d.reels.map(whole));
      // The ticket changes with every answer: the first one stays while the address does, so a playing video isn't cut.
      const at = link.current ? base.current : PC_STUDIO;
      setMedia(m => (m.base === at && (!d.ticket || Number(m.ticket.split('.')[0]) > Date.now() + 3600e3) ? m : { base: at, ticket: d.ticket ?? '' }));
      misses.current = 0;
      setState('on');
      try { localStorage.setItem(KNOWN, '1'); } catch { /* private window: it asks again next time */ }
    } catch {
      // One missed answer from a phone is the network, not the PC: what was there stays until the second.
      const once = !!link.current && ++misses.current < 2;
      setAway(link.current ? PHONE_AWAY : AWAY);
      setState(s => (once && s === 'on' ? s : 'away'));
    } finally {
      busy.current = false;
    }
  }, [list]);

  // Only a browser that has connected before looks for the studio by itself: a visitor is never asked for permission.
  useEffect(() => {
    link.current = readLink();
    let known = !!link.current;
    try { known ||= localStorage.getItem(KNOWN) === '1'; } catch { /* no storage: wait for the button */ }
    if (!known) return;
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);
  // The link can also come to a page that is already open: only the part after # changes, and nothing loads again.
  useEffect(() => {
    const linked = () => {
      if (!location.hash.startsWith('#susi=')) return;
      link.current = readLink(); base.current = '';
      load();
    };
    window.addEventListener('hashchange', linked);
    return () => window.removeEventListener('hashchange', linked);
  }, [load]);
  // Asked on each visit once the phone has reached the PC: a browser that said no before may agree to a site it knows better.
  useEffect(() => { if (state === 'on' && link.current) void keepForGood(); }, [state]);
  const connect = async (scanned: string): Promise<boolean> => {
    const found = keepLink(scanned);
    if (!found) return false;
    link.current = found; base.current = '';
    await load();
    return true;
  };
  const every = reels.some(r => WORKING.includes(r.status)) ? 5_000 : 20_000;
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setInterval(() => { if (!document.hidden) load(); }, every);
    return () => clearInterval(timer);
  }, [state, every, load]);

  // One order to the PC. `opened` is the reel it made, for a new reel or episode.
  const send = async (name: string, body: object): Promise<{ error?: string; opened?: string }> => {
    try {
      const r = await give(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json() as { error?: string; reel?: { id?: string } };
      if (!r.ok) return { error: d.error ?? PHONE_AWAY };
      await load();
      return { opened: d.reel?.id };
    } catch {
      return { error: link.current ? PHONE_AWAY : AWAY };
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
    reels, state, load, away, connect,
    // A file on the PC, by its address on the studio (each part already encoded).
    url: (path: string, download = false) => {
      const q = [media.ticket && `t=${media.ticket}`, download && 'download'].filter(Boolean).join('&');
      return `${media.base}/${path}${q && `?${q}`}`;
    },
    make: async (_: FormState, form: FormData): Promise<FormState> => {
      const values = Object.fromEntries([...form].map(([k, v]) => [k, String(v)]));
      const r = await start('new', values);
      return r?.error ? { error: r.error, values } : null;
    },
    approve: (id: string, script: string[], hook: number, engine: string) => order('approve', { id, script, hook, engine }),
    change: (id: string, feedback: string) => order('changes', { id, feedback }),
    retry: (id: string, choices: Record<string, string>) => order('retry', { id, ...choices }),
    cancel: (id: string) => order('cancel', { id }),
    next: (id: string, notes: string, length: string, kanta = '') => start('next', { id, notes, length, kanta }),
    remove: (id: string) => start('remove', { id }),
  };
}
export type Pc = ReturnType<typeof usePcStudio>;

// On a phone that has not reached the PC: a photo of the QR code, taken from this very browser, so the key can't end up
// in another one (the camera app opens links in the phone's default browser).
export function ScanCode({ pc }: { pc: Pc }) {
  const [say, setSay] = useState('');
  if (pc.state === 'on') return null;
  const read = async (photo: File | undefined) => {
    if (!photo) return;
    setSay('Binabasa ang QR code…');
    const text = await readQr(photo).catch(() => null);
    setSay(!text ? 'Hindi nabasa ang QR code. Punuin ng QR ang larawan, hintaying luminaw bago kunan, at iwasan ang silaw ng screen. Puwede ring itapat dito ang mismong camera ng cellphone at pindutin ang link.'
      : await pc.connect(text) ? '' : 'Ibang QR code iyan. Gamitin ang nasa studio ng PC mo.');
  };
  return (
    <div className="card hidden space-y-3 touch:block">
      <h2 className="text-lg font-bold text-gold">Ikonekta ang cellphone</h2>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-cream/80">
        <li>Sa studio ng PC mo, pindutin ang “Ikonekta ang cellphone”.</li>
        <li>Pindutin ang button sa ibaba at kunan ng larawan ang QR code. Isang beses lang ito.</li>
      </ol>
      <label className="btn-gold w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white/60">
        <ScanQrCode aria-hidden="true" className="icon" />I-scan ang QR code
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {say && <p role="status" className="text-sm text-cream/80">{say}</p>}
    </div>
  );
}

// Saves a reel's video and its full-size thumbnail (`thumb`: its address on the studio) from the PC. Until this browser has reached the studio, the button reaches for it first.
export function PcFiles({ file, thumb, pc }: { file: string; thumb: string | null; pc: Pc }) {
  const [asking, setAsking] = useState(false);
  if (pc.state === 'on') {
    return (
      <div className="space-y-3">
        <a href={pc.url(encodeURIComponent(file), true)} className="btn-gold w-full"><Download aria-hidden="true" className="icon" />Download video</a>
        {thumb && <a href={pc.url(thumb, true)} className="btn-gold w-full"><ImageDown aria-hidden="true" className="icon" />Download thumbnail</a>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button type="button" disabled={asking} onClick={async () => { setAsking(true); await pc.load(); setAsking(false); }} className="btn-gold w-full">
        <Laptop aria-hidden="true" className="icon" />{asking ? 'Kinukuha…' : 'Kunin ang mga file sa PC'}
      </button>
      {pc.state === 'away' && !asking && <p role="alert" className="text-sm text-[#f0a49b]">{pc.away}</p>}
    </div>
  );
}
