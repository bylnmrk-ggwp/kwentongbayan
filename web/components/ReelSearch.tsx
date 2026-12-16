'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SEARCH_MAX, searchHref, searchValue } from '@/lib/search';

const WAIT = 400;    // ms after the last key before the list is searched

// The search bar over the reel list. The results come from the server (app/(studio)/page.tsx), from ?q= in the
// address, so back, forward and reload show the same search. Typing searches by itself a moment after the last key;
// the first search of a visit adds a step to the history and the rest replace it, so back leaves the search in one
// step. Without JavaScript it is a plain form that loads /?q=.
export function ReelSearch({ q, folder }: { q: string; folder: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [text, setText] = useState(q);
  const [sent, setSent] = useState(q);      // the ?q= this box last asked for
  const [seen, setSeen] = useState(q);      // the ?q= the page last showed
  const [pending, start] = useTransition();

  // The address changed without this box (back, forward, a link): show its search.
  if (q !== seen) {
    setSeen(q);
    if (q !== sent) {
      setText(q);
      setSent(q);
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (typed: string) => {
    clearTimeout(timer.current);
    const value = searchValue(typed);
    if (value === sent) return;
    const href = searchHref(typed, folder);
    const replace = sent !== '';
    setSent(value);
    start(() => (replace ? router.replace(href, { scroll: false }) : router.push(href, { scroll: false })));
  };

  return (
    <form role="search" action="/" className="relative"
      onSubmit={e => { e.preventDefault(); search(text); input.current?.blur(); }}>
      {folder && <input type="hidden" name="folder" value={folder} />}
      <label htmlFor="reel-search" className="sr-only">Hanapin ang reel</label>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 grid w-11 place-items-center text-cream/50">
        {pending
          ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-gold border-t-transparent" />
          : <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4.5 4.5" strokeLinecap="round" /></svg>}
      </span>
      <input ref={input} id="reel-search" name="q" type="search" value={text} maxLength={SEARCH_MAX}
        enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder="Hanapin ang reel…"
        onChange={e => {
          const typed = e.target.value;
          setText(typed);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => search(typed), WAIT);
        }}
        className="field min-h-11 pr-11 pl-11 [&::-webkit-search-cancel-button]:appearance-none" />
      {text && (
        <button type="button" aria-label="Burahin ang hinahanap"
          onClick={() => { setText(''); search(''); input.current?.focus(); }}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-lg text-cream/60 hover:text-gold">
          ✕
        </button>
      )}
    </form>
  );
}
