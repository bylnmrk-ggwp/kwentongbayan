// The song a Drama's owner picks (the Kanta field). It is only a name: the post kit and the reel page tell the owner which
// song to add in the Facebook or TikTok app, and nothing of the song is ever put in the video (a Drama with a song has no
// music of its own under it; one without has the channel's own, lib/reel.ts newReel).

export const KANTA_MAX = 150;
export const DEFAULT_KANTA = 'Ako Ang Bagyo — SHEAN';
export const KANTA_LINK = 'Isulat ang pamagat at mang-aawit, hindi link.';

export type Song = { title: string; artist: string; art: string | null };

export const kantaLabel = (s: Pick<Song, 'title' | 'artist'>) => `${s.title} — ${s.artist}`;

// What the form sent, as the song to save: spaces tidied, blank is none. A link is refused because the PC would not use
// it, and a name is all the post kit needs.
export function parseKanta(raw: string | null | undefined): { kanta: string | null } | { error: string } {
  const kanta = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!kanta) return { kanta: null };
  if (/https?:\/\/|www\./i.test(kanta)) return { error: KANTA_LINK };
  if (kanta.length > KANTA_MAX) return { error: `Hanggang ${KANTA_MAX} letra lang ang kanta.` };
  return { kanta };
}

// iTunes' free search, for the Kanta field's suggestions (no key needed).
export const kantaSearchUrl = (q: string) =>
  `https://itunes.apple.com/search?${new URLSearchParams({ term: q, media: 'music', entity: 'song', country: 'PH', limit: '12' })}`;

// The first six different songs of an iTunes answer. Only the name and the small cover are kept: no preview audio.
export function kantaResults(json: unknown): Song[] {
  const rows = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>(), songs: Song[] = [];
  for (const row of rows) {
    const r = (row ?? {}) as Record<string, unknown>;
    const title = typeof r.trackName === 'string' ? r.trackName.trim() : '';
    const artist = typeof r.artistName === 'string' ? r.artistName.trim() : '';
    if (!title || !artist || kantaLabel({ title, artist }).length > KANTA_MAX) continue;
    const key = `${title}\u0000${artist}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const art = [r.artworkUrl100, r.artworkUrl60].find(a => typeof a === 'string');
    songs.push({ title, artist, art: typeof art === 'string' ? art : null });
    if (songs.length === 6) break;
  }
  return songs;
}

// A YouTube search for the picked song, to hear it before posting (opened in a new tab; nothing is downloaded).
export const youtubeUrl = (kanta: string) =>
  `https://www.youtube.com/results?${new URLSearchParams({ search_query: kanta.replace(/\s+—\s+/g, ' ').trim() })}`;

// How to add the picked song in the app when posting: the only way the real song is heard on the reel without copyright
// trouble (the app's music is licensed). Shown under the song on the reel page.
export const APP_STEPS = [
  { app: 'Facebook', steps: 'I-upload ang reel, i-tap ang Audio (♪), hanapin ang kanta at piliin ang chorus. Hinaan ang kanta sa 15–20% para malinaw ang boses.' },
  { app: 'TikTok', steps: 'I-upload ang reel, i-tap ang Add sound at hanapin ang kanta. Sa Volume: Original sound 100, ang kanta mga 20.' },
] as const;
