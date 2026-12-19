# Kanta picker for Drama reels — design

Date: 2026-12-19. Size: a small change.

## Intent

A Drama reel has no song inside the video (copyright). The owner adds a real song in the Facebook or TikTok app when
posting, and the post kit names it ("## Kanta (idagdag sa app pagpo-post)", PR #37). Today the owner can only name the
song by writing it in the notes ("sa notes, isulat ang pamagat at mang-aawit, hindi link"), and the reel page never
shows it. The owner asked for a song search bar for Drama and episode stories; on 2026-12-19 they confirmed the
proposal: a song picker whose choice goes to the post kit and the reel page, never into the video.

## Goals

- On **Bagong reel**, when Uri is **Drama**, a **Kanta** field with a search bar: type a title or singer, pick a real
  song from the list, or keep what you typed.
- The pick is saved with the reel; the PC names exactly that song in post.md's Kanta section.
- The reel page shows the song with a Copy button, from the moment the reel is queued.
- **Susunod na episode** of a Drama shows the same field, filled with the last episode's song.

## Non-goals and anti-goals

- Never put a song, a clip of one, or a preview (iTunes previews included) into the video, the page's audio, or the
  repo. Only the name.
- No links: the field holds a title and singer, not a URL.
- No song for other kinds of story (the field shows only for Drama).
- No "trending songs" list made up by us.

## Approaches

1. **Search from the browser with Apple's public iTunes Search API** (chosen). `https://itunes.apple.com/search`
   answers with CORS `*`, needs no key, and with `country=PH` finds OPM (tested: "ako ang bagyo" → SHEAN first). No
   server code, no secret. Only the typed words go to Apple, from the owner's own browser.
2. A Next.js route that calls the same API on the server. Same results; more code and an auth path, nothing gained.
3. A plain text field, no search. Simplest, but it is not the search bar the owner asked for, and spelling the title
   and singer exactly is the point (the owner types it into the app's music search).

## Design

- `web/lib/kanta.ts` (pure, tested): `KANTA_MAX = 150`; `parseKanta(raw): { kanta: string | null } | { error }`
  (trim, collapse spaces, empty → null, longer than 150 → error, a URL → "Isulat ang pamagat at mang-aawit, hindi
  link."); `kantaSearchUrl(q)` (term encoded, `media=music&entity=song&country=PH&limit=12`); `kantaResults(json)` →
  up to 6 `{ title, artist, art }`, deduped by title + artist case-insensitively, skipping rows without both;
  `kantaLabel({ title, artist }) = "Title — Artist"`; `DEFAULT_KANTA = 'Ako Ang Bagyo — SHEAN'` (only shown as the
  placeholder and in the hint: an empty field still lets the PC use the notes or its default).
- `web/components/KantaField.tsx`: an accessible combobox (input `name="kanta"`, listbox of results with art, title,
  singer; arrow keys, Enter, Escape; 300 ms debounce from 2 characters; the previous request is aborted). If the search
  fails: "Hindi makapaghanap ngayon. I-type na lang ang pamagat at mang-aawit." Hint under it: no song goes in the
  video; it goes in the post kit; add it in the app; blank uses the default.
- `NewReelForm`: the field shows under **Gusto mo** only while Uri is Drama, keeps its value after a failed submit
  (`values.kanta`). The Drama hint and placeholder stop asking for the song in the notes.
- Database: `supabase/migrations/20261219010000_reel_kanta.sql` adds `reels.kanta text` (null, at most 150
  characters). Additive; applied with `supabase db push` before the code ships.
- `createReel` and `queuedReel`: `kanta` is parsed and saved only for a Drama; other kinds save none.
- `nextEpisode(id, notes, length, kanta)`: reads the last episode's `kanta`; `NextEpisode` shows the field for a
  Drama series, filled with it; the new episode saves what the field holds.
- Reel page: for a reel with `kanta`, a "Kanta (idagdag sa app pagpo-post)" line with a Copy button near the top.
- Worker `songLine`: with `reel.kanta`, post.md names exactly that song; without it, as today (the notes' song, else
  "Ako Ang Bagyo" ni SHEAN).
- README: the Drama line says the song is picked in the Kanta field.

## Left to the builder

Styling within the site's existing classes (`field`, `label`, `chip`, `card`, `btn-ghost`), the listbox's exact
markup, and test names.
