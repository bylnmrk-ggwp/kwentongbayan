# Kanta picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Drama reel's song is picked on the website with a search bar, saved with the reel, named exactly in the post kit, and shown on the reel page.

**Architecture:** Pure helpers in `web/lib/kanta.ts`; a new nullable `reels.kanta` column; the server actions save it only for a Drama; a client combobox searches Apple's public iTunes Search API from the browser; the worker's `songLine` names the saved song.

**Tech Stack:** Next.js 16 App Router (server actions, React 19 client components), TypeScript run by `node --test` (type stripping), Supabase Postgres, Node ESM worker.

**Spec:** `docs/superpowers/specs/2026-12-19-kanta-picker-design.md`

## Global Constraints

- Never put a song, a clip, or an iTunes preview (`previewUrl`) in the video, the page, or the repo: only the name.
- `KANTA_MAX = 150` characters, in the code and in the column's check.
- The field holds a title and singer, never a URL: a value containing `http://`, `https://` or `www.` is refused with exactly `Isulat ang pamagat at mang-aawit, hindi link.`
- Saved only when the reel's Uri is `drama`; any other kind saves no `kanta` key at all.
- Search URL: `https://itunes.apple.com/search?term=<encoded>&media=music&entity=song&country=PH&limit=12`; show at most 6 results.
- Search failure text, exactly: `Hindi makapaghanap ngayon. I-type na lang ang pamagat at mang-aawit.`
- `DEFAULT_KANTA = 'Ako Ang Bagyo — SHEAN'` (placeholder and hint only; never saved by itself).
- The website's copy is Tagalog, in the site's existing classes (`label`, `field`, `card`, `btn-ghost`, `text-cream/60`).
- No new npm dependency. Icons from `lucide-react` only.
- Web checks: `cd web && npm test && npx tsc --noEmit && npm run lint`; worker: `cd worker && npm test`.

## Review Focus

- A failed submit (e.g. no topic) must give the Kanta field back with what was typed, not empty.
- Switching Uri away from Drama hides the field and the reel is saved with no `kanta`, even if text was typed.
- Typing fast: an older search answering after a newer one must not replace the newer results (abort or ignore stale).
- The combobox must work by keyboard and screen reader: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; Escape closes; Enter on a highlighted row picks it without submitting the form.
- A next episode of a Drama series keeps the last episode's song unless the owner changes it; a non-Drama series shows no field.

---

### Task 1: Data, server actions and worker

**Files:**
- Create: `supabase/migrations/20261219010000_reel_kanta.sql`
- Create: `web/lib/kanta.ts`, `web/lib/kanta.test.ts`
- Modify: `web/package.json` (add `lib/kanta.test.ts` to the `test` script)
- Modify: `web/lib/reel.ts` (`Reel.kanta`, `QueueReel.kanta`, `QueuedRow`, `queuedReel`; the Drama `hint` in `URI`)
- Modify: `web/lib/reel.test.ts`
- Modify: `web/app/actions.ts` (`createReel`, `nextEpisode`)
- Modify: `worker/lib/reel.mjs` (`songLine`), `worker/test/reel.test.mjs`
- Modify: `README.md` (the Drama sentence in step 1)

**Interfaces:**
- Produces (`web/lib/kanta.ts`):
  - `export const KANTA_MAX = 150;`
  - `export const DEFAULT_KANTA = 'Ako Ang Bagyo — SHEAN';`
  - `export const KANTA_LINK = 'Isulat ang pamagat at mang-aawit, hindi link.';`
  - `export type Song = { title: string; artist: string; art: string | null };`
  - `export function parseKanta(raw: string | null | undefined): { kanta: string | null } | { error: string }`
  - `export function kantaSearchUrl(q: string): string`
  - `export function kantaResults(json: unknown): Song[]`
  - `export const kantaLabel = (s: Pick<Song, 'title' | 'artist'>) => \`${s.title} — ${s.artist}\``
- Produces (`web/lib/reel.ts`): `Reel.kanta: string | null`; `QueueReel.kanta?: string | null`; `QueuedRow` gains `kanta?: string`; `queuedReel` adds `kanta` only when `r.uri === 'drama' && r.kanta`.
- Produces (`web/app/actions.ts`): `nextEpisode(id: string, notes: string, length: string, kanta?: string): Promise<FormState>`; `createReel`'s `values` gain `kanta`.

- [ ] **Step 1: Migration.** `alter table public.reels add column if not exists kanta text check (kanta is null or char_length(kanta) <= 150);` with a two-line comment in the style of the other migrations (why: the Drama song the owner picks, named in the post kit, never in the video; additive, no row changes).

- [ ] **Step 2: Write the failing tests in `web/lib/kanta.test.ts`** (import from `./kanta.ts`, `node:test`, `node:assert/strict`):
  - `parseKanta` — `'  Ako   ang bagyo — SHEAN '` → `{ kanta: 'Ako ang bagyo — SHEAN' }`; `''`, `'   '`, `null`, `undefined` → `{ kanta: null }`; 151 × `'a'` → `{ error }` whose text mentions `150`; 150 × `'a'` → ok; `'https://youtu.be/x'`, `'ito www.spotify.com'`, `'HTTP://x'` → `{ error: KANTA_LINK }`.
  - `kantaSearchUrl('ako ang bagyo & x')` → starts with `https://itunes.apple.com/search?`, `new URL(...).searchParams` has `term` = `'ako ang bagyo & x'`, `media=music`, `entity=song`, `country=PH`, `limit=12`.
  - `kantaResults` — from `{ results: [...] }` with rows `{ trackName, artistName, artworkUrl60 }`: maps to `{ title, artist, art }`; two rows that differ only in letter case of title and artist → one; a row missing `trackName` or `artistName` → skipped; 9 distinct rows → 6; `null`, `{}`, `{ results: 'x' }` → `[]`; a row with no `artworkUrl60` → `art: null`; the output objects have no `previewUrl` key even when the row has one.
  - `kantaLabel({ title: 'Ako ang bagyo', artist: 'SHEAN' })` → `'Ako ang bagyo — SHEAN'`.

- [ ] **Step 3: Run** `cd web && node --test lib/kanta.test.ts` — expect FAIL (module not found).

- [ ] **Step 4: Implement `web/lib/kanta.ts`** with the signatures above. Whitespace collapse: `/\s+/g` → `' '`. Link test: `/https?:\/\/|www\./i`. Length error text: `Hanggang ${KANTA_MAX} letra lang ang kanta.` Dedupe key: `` `${title}\u0000${artist}`.toLowerCase() ``. Trim title and artist.

- [ ] **Step 5: Run** `node --test lib/kanta.test.ts` — expect PASS. Add `lib/kanta.test.ts` to `web/package.json`'s test script.

- [ ] **Step 6: `web/lib/reel.ts` and its tests.** Add the fields above. In `URI`, the Drama hint becomes exactly: `Malungkot na kwento ng “ako”, parang liham na binabasa; mabagal ang basa. Ikaw ang maglalagay ng kanta sa app pagpo-post; piliin ito sa Kanta sa ibaba.` (the existing test's `/kanta sa app/` still matches). Tests in `web/lib/reel.test.ts`: `queuedReel({ ...drama, kanta: 'X — Y' }).kanta === 'X — Y'`; `queuedReel({ ...araw, uri: 'araw-araw', kanta: 'X — Y' })` has no `kanta` key (`'kanta' in row === false`); `queuedReel({ ...drama, kanta: null })` has no `kanta` key.

- [ ] **Step 7: `web/app/actions.ts`.**
  - `createReel`: read `kanta = text(form, 'kanta')`, put it in `values`; when `story === 'drama'`, `parseKanta(kanta)`; an `{ error }` is returned like the other problems (after them in the chain, with `values`); pass `kanta` to `queueReel` only for a Drama.
  - `nextEpisode(id, notes, length, kanta = '')`: add `kanta` to the `.select(...)` list; when `reel.uri === 'drama'`, parse the passed `kanta` (error → `{ error }`), and insert `kanta` when it is not null; other kinds insert none. Update the comment above it in one line.

- [ ] **Step 8: Worker `songLine`.** With `reel.kanta?.trim()`, the sentence "naming the song named in the owner's notes (… ) if they name one, else "Ako Ang Bagyo" ni SHEAN" becomes `naming exactly the song the owner picked on the website: "${kanta}" (write the title and singer as given)`; without it the text stays as it is. Test in `worker/test/reel.test.mjs`, next to the Drama test: with `kanta: 'Ako ang bagyo — SHEAN'` the prompt matches `/the song the owner picked on the website: "Ako ang bagyo — SHEAN"/` and does not match `/the song named in the owner's notes/`; `kanta: '  '` keeps the notes text; `uri: 'misteryo', kanta: 'X'` still has no `## Kanta`.

- [ ] **Step 9: README** step 1's Drama sentence: say the song is picked in the **Kanta** field (a search bar; it goes in the post kit and on the reel page, never in the video).

- [ ] **Step 10: Run all checks** — `cd web && npm test && npx tsc --noEmit && npm run lint` and `cd worker && npm test`: all pass.

- [ ] **Step 11: Commit** `feat(web): save a Drama's song (kanta) and name it in the post kit`.

### Task 2: The Kanta field, the next episode and the reel page

**Files:**
- Create: `web/components/KantaField.tsx`
- Modify: `web/components/NewReelForm.tsx`, `web/components/NextEpisode.tsx`, `web/app/(studio)/reels/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 1's `kantaSearchUrl`, `kantaResults`, `kantaLabel`, `DEFAULT_KANTA`, `KANTA_MAX`, `Song`; `nextEpisode(id, notes, length, kanta)`; `Reel.kanta`.
- Produces: `export function KantaField({ id, name, defaultValue, onChange }: { id: string; name?: string; defaultValue?: string; onChange?: (v: string) => void })`.

- [ ] **Step 1: `KantaField`** (`'use client'`). A labelled input (`<label htmlFor={id} className="label">Kanta <span className="font-normal text-cream/60">(idadagdag mo sa app pagpo-post)</span></label>`), `type="search"`, `maxLength={KANTA_MAX}`, `placeholder={`Hanapin: pamagat o mang-aawit (hal. ${DEFAULT_KANTA})`}`, `autoComplete="off"`, the combobox ARIA attributes from Review Focus. From 2 trimmed characters, 300 ms after the last keystroke, fetch `kantaSearchUrl(q)` with an `AbortController` (abort the one before; ignore an aborted or stale answer) and show `kantaResults(await r.json())` in a `role="listbox"` under the input: each `role="option"` row shows the art (`<img src={art} alt="" width={40} height={40} loading="lazy">`, or a `Music` icon when null), the title, and the singer under it. Picking (click, or Enter on the highlighted row: `preventDefault` so the form isn't sent) sets the value to `kantaLabel(song)`, calls `onChange`, and closes the list. ArrowDown/ArrowUp move the highlight; Escape closes. A failed fetch shows the Global Constraints failure text in `text-xs text-cream/60`. No results: `Walang nahanap. Puwede mo ring i-type na lang.` Hint under it (`text-xs text-cream/60`): `Walang kanta sa loob ng video (para hindi ma-copyright). Nasa post kit at sa page ng reel ito; idagdag mo sa Facebook o TikTok. Kung blangko: ${DEFAULT_KANTA}.`
- [ ] **Step 2: `NewReelForm`.** Render `<KantaField id="kanta" name="kanta" defaultValue={v?.kanta} />` right after the "Gusto mo" block, only while `story === 'drama'` (key it on `sent.count` so a failed submit refills it). Drop `; kanta: pamagat at mang-aawit, hindi link` from the Drama notes placeholder.
- [ ] **Step 3: `NextEpisode`** gains props `uri: Uri | null` and `kanta: string | null`; for `uri === 'drama'` it renders `KantaField id="next-kanta"` with `defaultValue={kanta ?? ''}` and `onChange` into state, and passes it as the 4th argument of `nextEpisode`. The page passes `uri={reel.uri} kanta={reel.kanta}`.
- [ ] **Step 4: Reel page.** In the header, after the prompt line, when `reel.kanta`: `<p className="flex flex-wrap items-center gap-2 text-sm text-cream/70"><Music aria-hidden="true" className="icon" /><span>Kanta (idagdag sa app pagpo-post): <span className="text-cream">{reel.kanta}</span></span><CopyButton text={reel.kanta} /></p>`.
- [ ] **Step 5: Run** `cd web && npm test && npx tsc --noEmit && npm run lint && npm run build`: all pass.
- [ ] **Step 6: See it work.** `npm run dev` in `web` (port 3000), sign-in is the owner's, so check the pieces that need no sign-in: none of these pages are public, so instead render-check with the build and verify the search by calling `kantaSearchUrl('ako ang bagyo')` with `fetch` in node and passing the JSON to `kantaResults` (expect a first result with artist `SHEAN`). Report what was and wasn't seen in a browser.
- [ ] **Step 7: Commit** `feat(web): Kanta search field for a Drama, its next episode and the reel page`.
