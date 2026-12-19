'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Music } from 'lucide-react';
import { DEFAULT_KANTA, KANTA_MAX, kantaLabel, kantaResults, kantaSearchUrl, type Song } from '@/lib/kanta';

const FAILED = 'Hindi makapaghanap ngayon. I-type na lang ang pamagat at mang-aawit.';

// The song of a Drama: a text box that suggests songs from iTunes' free search (straight from the browser, no key; only the
// name and the small cover are used, never the preview audio). The value is only a name, typed or picked; what is typed
// is sent as it is. The search starts 300 ms after the last keystroke, from 2 letters, and an older answer never replaces
// a newer one (the older request is aborted, and its answer ignored if it still arrives).
export function KantaField({ id, name, defaultValue = '', onChange }: {
  id: string; name?: string; defaultValue?: string; onChange?: (v: string) => void;
}) {
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  // What the search runs for: set by typing only, so picking a song (which fills the box) doesn't search again.
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'failed'>('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    abort.current?.abort();
    const q = query.trim();
    if (q.length < 2) return;
    const ctl = new AbortController();
    abort.current = ctl;
    const timer = setTimeout(async () => {
      setStatus('loading');
      try {
        const r = await fetch(kantaSearchUrl(q), { signal: ctl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const found = kantaResults(await r.json());
        if (ctl.signal.aborted) return;
        setSongs(found);
        setActive(-1);
        setStatus('done');
        setOpen(true);
      } catch {
        if (ctl.signal.aborted) return;
        setSongs([]);
        setStatus('failed');
        setOpen(false);
      }
    }, 300);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [query]);

  const change = (v: string) => {
    setValue(v);
    onChange?.(v);
    setQuery(v);
    setActive(-1);
    if (v.trim().length < 2) { setStatus('idle'); setSongs([]); setOpen(false); }
  };
  const pick = (s: Song) => {
    const label = kantaLabel(s);
    abort.current?.abort();
    setValue(label);
    onChange?.(label);
    setQuery('');
    setOpen(false);
    setStatus('idle');
    setActive(-1);
  };
  // The list stays up while the next search loads, so a tap meant for a row doesn't land on what is under it.
  const showList = open && songs.length > 0 && (status === 'done' || status === 'loading');
  useEffect(() => { if (showList) listRef.current?.scrollIntoView({ block: 'nearest' }); }, [showList]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && songs.length) {
      e.preventDefault();
      setOpen(true);
      setActive(a => (a + 1) % songs.length);
    } else if (e.key === 'ArrowUp' && songs.length) {
      e.preventDefault();
      setOpen(true);
      setActive(a => (a <= 0 ? songs.length - 1 : a - 1));
    } else if (e.key === 'Enter') {
      // Never sends the form from this field (a phone's Search/Go key too): picks the highlighted row, else closes the list.
      e.preventDefault();
      if (showList && active >= 0) pick(songs[active]);
      else { setOpen(false); setActive(-1); }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="label">Kanta <span className="font-normal text-cream/60">(idadagdag mo sa app pagpo-post)</span></label>
      <input id={id} name={name} type="search" role="combobox" enterKeyHint="done" autoCorrect="off" autoCapitalize="none" spellCheck={false} value={value} maxLength={KANTA_MAX} autoComplete="off" className="field"
        placeholder={`Hanapin: pamagat o mang-aawit (hal. ${DEFAULT_KANTA})`}
        aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        onChange={e => change(e.target.value)} onKeyDown={onKeyDown} onBlur={() => { setOpen(false); setActive(-1); }} />
      <ul ref={listRef} id={listId} role="listbox" aria-label="Mga kanta" hidden={!showList} tabIndex={-1}
        onMouseDown={e => e.preventDefault()}
        className="absolute inset-x-0 z-10 mt-1 max-h-72 overflow-auto rounded-xl border border-white/10 bg-dusk shadow-lg">
        {showList && songs.map((s, i) => (
          <li key={`${s.title}-${s.artist}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
            // mousedown, so the pick happens before the box loses focus
            onMouseDown={e => { e.preventDefault(); pick(s); }} onMouseEnter={() => setActive(i)}
            className={`flex cursor-pointer items-center gap-3 px-3 py-2 touch:min-h-11 ${i === active ? 'bg-white/10' : ''}`}>
            {s.art
              // eslint-disable-next-line @next/next/no-img-element -- a 60 px cover from iTunes, not worth optimizing
              ? <img src={s.art} alt="" width={40} height={40} loading="lazy" className="size-10 shrink-0 rounded-md object-cover" />
              : <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white/5"><Music aria-hidden="true" className="size-5 text-cream/60" /></span>}
            <span className="min-w-0">
              <span className="block truncate text-sm">{s.title}</span>
              <span className="block truncate text-xs text-cream/60">{s.artist}</span>
            </span>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {status === 'failed' && <p className="mt-1.5 text-xs text-cream/60">{FAILED}</p>}
        {status === 'done' && songs.length === 0 && <p className="mt-1.5 text-xs text-cream/60">Walang nahanap. Puwede mo ring i-type na lang.</p>}
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-cream/60">
        Walang kanta sa loob ng video (para hindi ma-copyright). Nasa post kit at sa page ng reel ito; idagdag mo sa Facebook o TikTok. Kung blangko: {DEFAULT_KANTA}.
      </p>
    </div>
  );
}
