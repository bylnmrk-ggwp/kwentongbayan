// The search bar on the reel list (components/ReelSearch.tsx): what the owner types, kept in the address as ?q=, and
// the filter that finds their reels in the database by the words of the title, the topic or the post titles, in any
// folder and any status. Pure, so lib/search.test.ts can check it.

export const SEARCH_MAX = 80;      // characters kept from the search box or the address
export const SEARCH_LIMIT = 50;    // reels shown for one search, newest first
const MAX_WORDS = 5;
const WORD_MAX = 20;
const LETTERS_MAX = 40;            // letters in all the words together, so the filter's address stays a few kB

// The text of the search, from ?q= in the address: the first one if there are several, at most SEARCH_MAX characters,
// as typed (spaces and all), so the box shows exactly what the owner typed.
export function searchParam(param: string | string[] | undefined): string {
  const value = Array.isArray(param) ? param[0] : param;
  return String(value ?? '').slice(0, SEARCH_MAX);
}

// The value ?q= should carry for what is in the box: none for an empty box or only spaces.
export const searchValue = (typed: string) => (typed.trim() ? typed.slice(0, SEARCH_MAX) : '');

// The address of the reel list for a search, in the folder it was opened from, so clearing the search goes back
// there. No ?q= when the box is empty.
export function searchHref(typed: string, folder: string | null): string {
  const params = new URLSearchParams();
  if (folder) params.set('folder', folder);
  const q = searchValue(typed);
  if (q) params.set('q', q);
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

// Lower case with the accents taken off (Niño → nino, PÁLAD → palad).
const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

// The words of a search: letters and numbers only, so nothing the owner types can reach the filter's own syntax.
// Everything else (punctuation, %, _, *, quotes, brackets, backslashes, commas, dots) only separates words. At most
// MAX_WORDS different words of WORD_MAX characters each, LETTERS_MAX in all.
export function searchWords(q: string): string[] {
  const words = new Set(fold(String(q ?? '').slice(0, SEARCH_MAX)).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const out: string[] = [];
  let left = LETTERS_MAX;
  for (const word of words) {
    if (out.length === MAX_WORDS || left === 0) break;
    const kept = word.slice(0, Math.min(WORD_MAX, left));
    if (!out.includes(kept)) out.push(kept);
    left -= kept.length;
  }
  return out;
}

// The accented letters Filipino and Spanish words use (the marks of the dictionary, and ñ, ü), in both cases, so
// "nino" finds "Santo Niño" and "palad" finds "PÁLAD" whatever the database's locale does with case outside ASCII.
const ACCENTS: Record<string, string> = { a: 'áàâ', e: 'éèê', i: 'íìî', o: 'óòô', u: 'úùûü', n: 'ñ' };
const variants = (ch: string) => {
  const accents = ACCENTS[ch];
  return accents ? `[${[...new Set(ch + accents + accents.toUpperCase())].join('')}]` : ch;
};

// One word as a case-insensitive POSIX regular expression for PostgREST's imatch (Postgres ~*): each plain vowel and
// n matches its accented forms too. A word from searchWords has only letters and numbers, none of them special
// in a regular expression, so the pattern holds only those and the [ ] around the accented forms.
export const searchPattern = (word: string) => [...word].map(variants).join('');

// The columns a search looks in: the reel's title, the owner's topic, and the post kit's titles (the list shows the
// first one for a finished reel). post->>titles is that array as text.
export const SEARCH_COLUMNS = ['title', 'topic', 'post->>titles'] as const;

// The filter for supabase-js .or(): every word must be in at least one of the columns, in any order. null when the
// search has no letters or numbers. Row-level security keeps it to the owner's own reels.
export function searchFilter(q: string): string | null {
  const words = searchWords(q);
  if (!words.length) return null;
  const anyColumn = (word: string) => `or(${SEARCH_COLUMNS.map(c => `${c}.imatch.${searchPattern(word)}`).join(',')})`;
  return `and(${words.map(anyColumn).join(',')})`;
}
