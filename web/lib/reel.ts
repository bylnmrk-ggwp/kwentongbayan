// What the website knows about a reel. The columns match supabase/migrations/20261210000000_reels.sql.

export type Status = 'queued' | 'scripting' | 'script_ready' | 'revise' | 'approved' | 'rendering' | 'done' | 'failed';
export type Engine = 'auto' | 'stick-figure' | 'zach-d-films' | 'bayan' | 'pinta';
export type Language = 'tagalog' | 'english';
export type Step = 'voice' | 'animation' | 'frames' | 'post' | 'upload';
export type Uri = 'araw-araw' | 'drama' | 'misteryo' | 'nakakatakot' | 'paliwanag';
export type Length = 'short' | 'long' | `${number}s`;       // '60s' and '90s' from the list, or minutes the owner typed
export type Ratio = '9:16' | '16:9' | '4:5';

export type Post = { titles: string[]; caption: string; hashtags: string[]; thumbnail_text: string; first_comment?: string };

export type Reel = {
  id: string;
  created_at: string;
  topic: string;                                       // the owner's topic, or only a prompt ("Ikaw na ang bahala")
  title: string | null;                                // the story Claude chose when the prompt named none
  engine: Engine;                                      // 'auto' until Claude has picked the style with the script
  language: Language;
  voice: string;
  notes: string;
  status: Status;
  hooks: string[] | null;
  hook_index: number | null;
  script: string[] | null;
  feedback: string | null;
  slug: string | null;
  post: Post | null;
  duration: number | null;
  error: string | null;
  step: Step | null;                                   // how far the video has got, while it is being made
  step_times: Partial<Record<Step, string>> | null;    // when each step started, stamped by the database
  failed_step: Step | null;                            // the step a failed video stopped on; none on reels from before
  length: Length;                                      // how long the reel runs, picked on the website
  series: string | null;                               // a story told in episodes: the first episode's id
  episode: number | null;                              // this reel's episode number in that story
  folder: string | null;                               // the folder the owner put it in, or none
  music: boolean;                                      // background music under the voice: none since 2026-12-21 (newReel); older rows may say true
  own_script: boolean;                                 // the owner wrote the script (the form's Script box), not Claude
  uri: Uri | null;                                     // the story's kind picked on the form; reels from before have none
  kanta: string | null;                                // a Drama's song, picked on the form: named in the post kit, never in the video
  ratio: Ratio;                                        // the frame it is posted in, picked on the form; reels from before are 9:16
};

// 'auto' ("Ikaw na ang bahala") is the default: type only a prompt, and Claude picks the story and the style, which you
// see with the script before you approve it.
export const ENGINES: { value: Engine; label: string }[] = [
  { value: 'auto', label: 'Ikaw na ang bahala (pipili si Claude)' },
  { value: 'stick-figure', label: 'Stick figure (2D cartoon)' },
  { value: 'zach-d-films', label: '3D cartoon' },
  { value: 'bayan', label: '3D na barangay, 2D na tauhan' },
  { value: 'pinta', label: 'Pinta (gumagalaw na painting)' },
];

// The voiceover language, picked per reel. The worker writes the script, captions and post kit in it.
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'tagalog', label: 'Tagalog lang' },
  { value: 'english', label: 'English' },
];

// The reel's heading: the story the script tells, with the owner's prompt under it when that says something more,
// else the owner's topic alone.
const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export const headline = (r: Pick<Reel, 'topic' | 'title'>) =>
  r.title ? { title: r.title, prompt: bare(r.title) === bare(r.topic) ? null : r.topic } : { title: r.topic, prompt: null };

// A style the video can be made in: never 'auto', which only means Claude hasn't picked one yet.
export const parseStyle = (value: string): Exclude<Engine, 'auto'> | null => {
  const found = ENGINES.find(e => e.value === value && e.value !== 'auto')?.value;
  return found && found !== 'auto' ? found : null;
};

export const parseLanguage = (value: string): Language | null => LANGUAGES.find(l => l.value === value)?.value ?? null;

// The frame a reel is posted in, picked on the form ("Sukat"), the same list as the database
// (supabase/migrations/20261220020000_reel_ratio.sql). The animation itself is drawn 9:16 or 16:9
// (1920x1080, its camera, captions and logo laid out for it); a 4:5 one is drawn 9:16 and the PC keeps its middle, where
// the faces and the captions are (worker/lib/media.mjs reframe). 9:16 is the default.
export const RATIOS: { value: Ratio; label: string; where: string }[] = [
  { value: '9:16', label: '9:16', where: 'TikTok, Reels, Shorts' },
  { value: '16:9', label: '16:9', where: 'YouTube (pahiga)' },
  { value: '4:5', label: '4:5', where: 'Instagram / FB feed' },
];
export const parseRatio = (value: string): Ratio | null => RATIOS.find(r => r.value === value)?.value ?? null;
// The shape of the player and the thumbnail on the reel page: the reel's own frame.
export const frameClass = (ratio: Ratio | null | undefined) =>
  ratio === '16:9' ? 'aspect-video' : ratio === '4:5' ? 'aspect-[4/5]' : 'aspect-[9/16]';

// How long the reel runs (worker/lib/reel.mjs LENGTHS has the same values): the script's lines and the seconds it
// aims for, and how much longer than a short reel the video takes to make. Reels from before the choice are short.
type LengthSpec = { value: Length; label: string; seconds: [number, number]; lines: [number, number]; scale: number };
export const LENGTHS: LengthSpec[] = [
  { value: 'short', label: '30–45 segundo (inirerekomenda)', seconds: [30, 45], lines: [6, 20], scale: 1 },
  { value: '60s', label: '~1 minuto', seconds: [50, 70], lines: [8, 30], scale: 1.6 },
  { value: '90s', label: '~1.5 minuto', seconds: [80, 100], lines: [12, 45], scale: 2.4 },
  { value: 'long', label: '~2–3 minuto', seconds: [120, 180], lines: [16, 70], scale: 4 },
];

// Or the minutes the owner typed: 30 s or more in half minutes, kept in seconds like '60s' and '90s' (1 and 1.5
// minutes are those two). There is no longest: a video too big for one Supabase upload goes up in pieces that the reel
// page joins again (lib/pieces.ts). The seconds have at most 6 digits (about 277 hours) only so the database's check
// can never overflow its number (supabase/migrations/20261216000000_reel_any_length.sql). Typed minutes aim within
// 10% of the time, and take longer to make in proportion. The same rule as worker/lib/reel.mjs typedSeconds.
export const TYPED_MINUTES = { min: 0.5, step: 0.5 } as const;
const typedSeconds = (value: string): number | null => {
  const m = /^(\d{2,6})s$/.exec(value);
  const s = m ? Number(m[1]) : NaN;
  return s >= TYPED_MINUTES.min * 60 && s % (TYPED_MINUTES.step * 60) === 0 ? s : null;
};
// The same numbers as worker/lib/reel.mjs typedLength.
const typedLength = (s: number): LengthSpec => {
  const lo = Math.round((s * 9) / 10), hi = Math.round((s * 11) / 10);
  return { value: `${s}s`, label: s < 60 ? `~${s} segundo` : `~${s / 60} minuto`, seconds: [lo, hi],
    lines: [Math.max(6, Math.floor(lo / 8)), Math.ceil((hi * 2) / 5)], scale: Math.max(1, Math.round((s * 10) / 37.5) / 10) };
};
export const minutesLength = (minutes: number): Length | null => {
  const s = minutes * 60;
  return Number.isInteger(s) && typedSeconds(`${s}s`) !== null ? `${s}s` : null;
};
const preset = (value: string) => LENGTHS.find(l => l.value === value);
export const parseLength = (value: string): Length | null =>
  preset(value)?.value ?? (typedSeconds(value) !== null ? (value as Length) : null);
// The minutes in a typed length, or null for one of the list's choices.
export const lengthMinutes = (value: string): number | null => {
  const s = preset(value) ? null : typedSeconds(value);
  return s === null ? null : s / 60;
};
// The Haba chips on the form (components/LengthField.tsx), in order: 30–45 s first, the page's best length and the
// default, then 1, 1½, 2 and 3 minutes (2 and 3 are typed minutes, '120s' and '180s'), and Iba, which opens a box for
// any other half minute. The old '~2–3 minuto' choice ('long') has no chip; reels made with it keep it.
export const OTHER_LENGTH = 'iba';
export type LengthChip = Length | typeof OTHER_LENGTH;
export const LENGTH_CHIPS: { value: LengthChip; label: string }[] = [
  { value: 'short', label: '30–45 s' },
  { value: '60s', label: '1 min' },
  { value: '90s', label: '1½ min' },
  { value: '120s', label: '2 min' },
  { value: '180s', label: '3 min' },
  { value: OTHER_LENGTH, label: 'Iba' },
];
// The chip a posted length picks, and the minutes Iba holds: a chip's own value, or minutes typed in Iba (2.5 opens
// Iba with 2.5; 2 typed is '120s', the 2 min chip). Anything else, such as nothing posted because the chips stepped
// aside for an own script, picks the default.
export function lengthChip(value: string | null | undefined): { chip: LengthChip; minutes: string } {
  const chip = LENGTH_CHIPS.find(c => c.value === value && c.value !== OTHER_LENGTH);
  if (chip) return { chip: chip.value, minutes: '' };
  const minutes = value ? lengthMinutes(value) : null;
  return minutes === null ? { chip: 'short', minutes: '' } : { chip: OTHER_LENGTH, minutes: String(minutes) };
}
export const lengthOf = (value: Length | null | undefined): LengthSpec => {
  const s = value ? typedSeconds(value) : null;
  return (value && preset(value)) ?? (s !== null ? typedLength(s) : LENGTHS[0]);
};
// Minutes as the owner reads them: "45 minuto", "1 oras", "2 oras at 40 minuto".
export const durationText = (minutes: number) => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} oras${m ? ` at ${m} minuto` : ''}` : `${m} minuto`;
};

// Every new reel is made with no background music, only the voice and its sound effects: the owner chose that for all
// reels (2026-12-16), and on 2026-12-21 took out the music the PC still made for a Drama with no song picked. A Drama's
// song, picked in its Kanta search bar, can't go inside the video (copyright): the owner adds it in the Facebook or
// TikTok app, where it is licensed, and the post kit names it (worker songLine). Each insert into reels goes through
// here, so none can forget it; the column stays for the reels made before (the worker no longer reads it).
export const newReel = <T extends object>(fields: T): T & { music: boolean } => ({ ...fields, music: false });

// The story's kind (Uri), picked on the form and sent to the PC with the reel (worker/lib/reel.mjs writes the script and
// picks the narrator's pace from it). The hint is the helper line under "Gusto mo". A reel from before has none.
export const URI: { value: Uri; label: string; hint: string }[] = [
  { value: 'araw-araw', label: 'Araw-araw', hint: 'Kwentong madalas mangyari sa atin: tawa muna, tapos damdamin o isang twist.' },
  { value: 'drama', label: 'Drama', hint: 'Malungkot na kwento ng “ako”, parang liham na binabasa; mabagal ang basa. Hanapin sa Kanta sa ibaba ang kantang idadagdag mo sa app; walang background music ang video.' },
  { value: 'misteryo', label: 'Misteryo', hint: 'May tanong na hindi masasagot hanggang sa dulo.' },
  { value: 'nakakatakot', label: 'Nakakatakot', hint: 'Takot na paunti-unting lumalakas; mabagal ang basa.' },
  { value: 'paliwanag', label: 'Paliwanag (totoo)', hint: 'Totoong paliwanag kung bakit o paano: mga totoong datos lang, may pinagmulan.' },
];
export const parseUri = (value: string): Uri | null => URI.find(u => u.value === value)?.value ?? null;

// A single story, or a story told in episodes: Episode 1 stops at a real turn, and each next episode is made from the
// reel page and picks up where the last one stopped.
export const KINDS = [
  { value: 'single', label: 'Isang kwento' },
  { value: 'series', label: 'May episodes (Episode 1, may bitin sa dulo)' },
] as const;
export type Kind = (typeof KINDS)[number]['value'];
export const parseKind = (value: string): Kind | null => KINDS.find(k => k.value === value)?.value ?? null;

// The row a new reel is inserted as (app/actions.ts queueReel), checked before: in line for the PC, with no background
// music (newReel). Episode 1 of a story told in episodes is named by its own id. With the owner's
// own script (lib/script.ts parseOwnScript) its lines go in already, marked as the owner's, and its length comes from
// the script (scriptLength, at a Drama's slower pace for a Drama), not from the Haba picker: the PC makes the video
// from those lines without writing a new script.
export type QueueReel = {
  id: string; topic: string; engine: Engine; language: Language; voice: string; notes: string; kind: Kind;
  length?: Length;                                     // the Haba the owner picked; ignored with a script
  uri?: Uri | null;                                    // the story's kind, if the owner picked one
  kanta?: string | null;                               // a Drama's song, if the owner picked one
  script?: string[];                                   // the owner's own script, already parsed
  ratio?: Ratio;                                       // the frame picked; 9:16 when left out
};
export type QueuedRow = Pick<Reel, 'id' | 'topic' | 'engine' | 'language' | 'voice' | 'notes' | 'length'> & {
  status: 'queued'; music: boolean; series?: string; episode?: number; script?: string[]; own_script?: true; uri?: Uri; kanta?: string;
  ratio?: Exclude<Ratio, '9:16'>;
};
export function queuedReel(r: QueueReel): QueuedRow {
  const series: { series?: string; episode?: number } = r.kind === 'series' ? { series: r.id, episode: 1 } : {};
  const own: { script?: string[]; own_script?: true } = r.script ? { script: r.script, own_script: true } : {};
  const length = r.script ? scriptLength(r.script, r.language, r.uri) : r.length ?? 'short';
  const kind: { uri?: Uri } = r.uri ? { uri: r.uri } : {};
  const song: { kanta?: string } = r.uri === 'drama' && r.kanta ? { kanta: r.kanta } : {};
  // 9:16 is the database's default, so a 9:16 reel is inserted as every reel was before.
  const frame: { ratio?: Exclude<Ratio, '9:16'> } = r.ratio && r.ratio !== '9:16' ? { ratio: r.ratio } : {};
  return newReel({ id: r.id, topic: r.topic, engine: r.engine, language: r.language, voice: r.voice, notes: r.notes, length,
    status: 'queued' as const, ...series, ...own, ...kind, ...song, ...frame });
}

// The next episode can be started once this one's script is approved: the worker writes it from the scripts before it.
export const canContinue = (r: Pick<Reel, 'series' | 'episode' | 'script' | 'status'>) =>
  !!r.series && !!r.episode && !!r.script && (['approved', 'rendering', 'done'] as Status[]).includes(r.status);

// Folders the owner sorts reels into (supabase/migrations/20261211030000_reel_folders.sql and
// 20261211040000_nested_folders.sql). A reel is in one folder or none, and a folder can sit inside another. Its colour
// and icon are the owner's pick (lib/folderStyle.ts, 20261219020000_folder_kulay.sql); null is the gold folder.
export type Folder = { id: string; name: string; parent: string | null; kulay?: string | null; icon?: string | null };
export const FOLDER_NAME_MAX = 60;

// A folder name as it is saved: spaces tidied, 1 to 60 characters. null when it can't be one.
export function folderName(raw: string): string | null {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= FOLDER_NAME_MAX ? name : null;
}

// The folder the list is open at, from ?folder= in the address; null is the top (Lahat). A folder that no longer
// exists (deleted on another phone, an old link) opens the top.
export function currentFolder(param: string | string[] | undefined, folders: Folder[]): Folder | null {
  const value = Array.isArray(param) ? param[0] : param;
  return folders.find(f => f.id === value) ?? null;
}

// The folders from the top down to `folder`, for the path above the list (Lahat › Mito › Aswang).
export function folderPath(folder: Folder | null, folders: Folder[]): Folder[] {
  const byId = new Map(folders.map(f => [f.id, f]));
  const path: Folder[] = [];
  for (let f = folder; f && !path.includes(f); f = f.parent ? byId.get(f.parent) ?? null : null) path.unshift(f);
  return path;
}

// Every folder labelled with its full path ("Mito / Aswang"), in that order, for the Folder picker.
export function folderOptions(folders: Folder[]): { id: string; label: string }[] {
  return folders.map(f => ({ id: f.id, label: folderPath(f, folders).map(p => p.name).join(' / ') }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// The nightly report on the Facebook page (supabase/migrations/20261211010000_reports.sql), written by the worker.
export type Suggestion = { topic: string; why: string; length: Length; kind: Kind };
// The report's niche suggestion: what to keep making, what to try, what to leave for now, and how to win followers.
export type NichePick = { niche: string; why: string };
export type NichePlan = { keep: NichePick; try: NichePick; avoid: NichePick | null; followers: string };
export type Report = {
  id: string;
  created_at: string;
  for_date: string;
  followers: number | null;
  niche: string | null;
  plan: NichePlan | null;
  body: string | null;
  suggestions: Suggestion[] | null;
  error: string | null;
  seen_at: string | null;
};

export const STATUS_LABEL: Record<Status, string> = {
  queued: 'Waiting for your PC',
  scripting: 'Writing the script',
  script_ready: 'Script ready for you',
  revise: 'Rewriting the script',
  approved: 'Waiting for your PC to make the video',
  rendering: 'Making the video',
  done: 'Done',
  failed: 'Failed',
};

// The owner's own script is never written or approved on the website: the PC readies it (a title, and the style if it
// was left to Claude) and makes the video straight away, so those steps say so.
const OWN_STATUS_LABEL: Partial<Record<Status, string>> = {
  scripting: 'Inihahanda ang script mo',
  revise: 'Inihahanda ang script mo',
  approved: 'Ginagawa na ang video mula sa script mo',
  rendering: 'Ginagawa na ang video mula sa script mo',
};
export const statusLabel = (r: Pick<Reel, 'status'> & Partial<Pick<Reel, 'own_script'>>) =>
  (r.own_script && OWN_STATUS_LABEL[r.status]) || STATUS_LABEL[r.status];

// The PC still has something to do, so the page keeps refreshing.
export const WORKING: Status[] = ['queued', 'scripting', 'revise', 'approved', 'rendering'];

// While the PC is writing or rendering a reel it may still upload files for it, so it stays until that ends.
export const canDelete = (s: Status) => s !== 'scripting' && s !== 'rendering';

// A line a character says starts with their voice tag ("[lola] Sino 'yan?"), which may carry how the line is acted
// after a bar ("[lola|scared, whispering] Sino 'yan?"): the PC reads it in that voice, acted so, and never says the
// tag, so it isn't a word.
export const VOICE_TAG = /^\s*\[[A-Za-z0-9-]+(?:\s*\|[^[\]]*)?\]\s*/;
// The character voices a tag can name (voice/voices on the PC, and the viral-short skill), each with a -2 for a second
// character of the same kind ([lola-2]).
export const VOICES = ['lolo', 'lola', 'batang-lalaki', 'batang-babae', 'babae', 'ginoo'] as const;
const VOICE_NAMES = new Set<string>(VOICES.flatMap(v => [v, `${v}-2`]));
export const isVoice = (name: string) => VOICE_NAMES.has(name);
const words = (lines: string[]) => lines.map(l => l.replace(VOICE_TAG, '')).join(' ').split(/\s+/).filter(Boolean).length;
// About how many seconds a draft takes to read aloud, for the approval screen's "too long / too short" mark: since
// 2026-12-21 every Tagalog voice talks at one natural speed, and a take runs about 2.35 words a second with its rests
// (the same as the worker's word tables, worker/lib/reel.mjs READ_WPS: two real takes ran 2.35 and 2.36), a scary
// story at the slow pauses about 2.3; English about 2.75. A draft of the right size for either pace is never marked
// wrong. A Tagalog Drama has one pace of its own, slower than both (DRAMA_READ).
const ESTIMATE_WPS: Record<Language, { fast: number; slow: number }> = { tagalog: { fast: 2.35, slow: 2.3 }, english: { fast: 2.75, slow: 2.75 } };
export const estimateSeconds = (lines: string[], language: Language, uri?: Uri | null) =>
  isDramaRead(language, uri) ? dramaSeconds(lines) : Math.round(words(lines) / ESTIMATE_WPS[language].fast);
export const estimateSlowSeconds = (lines: string[], language: Language, uri?: Uri | null) =>
  isDramaRead(language, uri) ? dramaSeconds(lines) : Math.round(words(lines) / ESTIMATE_WPS[language].slow);
export const wordCount = words;

// How fast the channel's voices read an owner's script: words a second while speaking, and a rest after each line.
// Tagalog about 2.6 words a second and 0.35 s (voicebox_tts.py --hinto natural at speed 1, since 2026-12-21: a 302-word,
// 30-line take ran 128.0 s, a 123-word, 17-line one with two characters 52.3 s; these numbers say 126.7 and 53.3), the
// English voice about 2.6 and 0.3 s. Before, the Tagalog voice was counted at 3.3, from a 43-word test, while real
// takes ran slower, so a reel ran longer than planned and was squeezed to fit.
export const WORDS_PER_SECOND: Record<Language, number> = { tagalog: 2.6, english: 2.6 };
export const PAUSE_SECONDS: Record<Language, number> = { tagalog: 0.35, english: 0.3 };
// A Tagalog Drama (Uri) is read slower, with longer rests (voicebox_tts.py --hinto drama at speed 0.95): a 30-line,
// 254-word Drama read 2.56 words a second within its lines on 2026-12-21 and rested 0.94 s between sentences on
// average (about 1.3 s on a time jump), 126.7 s in all; these numbers say 127.2. An English Drama keeps the English
// voice's pace.
const DRAMA_READ = { wps: 2.55, pause: 0.95 };
const isDramaRead = (language: Language, uri?: Uri | null) => language === 'tagalog' && uri === 'drama';
const dramaSeconds = (lines: string[]) => Math.round(words(lines) / DRAMA_READ.wps + DRAMA_READ.pause * Math.max(0, lines.length - 1));
// Seconds the voice takes to read the lines, rests included.
const spokenSeconds = (lines: string[], language: Language, uri?: Uri | null) =>
  isDramaRead(language, uri) ? dramaSeconds(lines) : words(lines) / WORDS_PER_SECOND[language] + PAUSE_SECONDS[language] * lines.length;
// About how many seconds the lines take to read aloud: the form's "Mga N segundo".
export const readSeconds = (lines: string[], language: Language, uri?: Uri | null) => Math.round(spokenSeconds(lines, language, uri));
// The length an owner's script gets: its words read aloud plus a pause after each line, rounded up to the next half
// minute and never under 30 s, kept in seconds like typed minutes ('90s'). The script decides how long the video is;
// this is what the PC plans its time by (the timeouts and the progress bar).
export function scriptLength(lines: string[], language: Language, uri?: Uri | null): Length {
  const seconds = spokenSeconds(lines, language, uri);
  const step = TYPED_MINUTES.step * 60;
  return `${Math.min(LONGEST_SECONDS, Math.max(TYPED_MINUTES.min * 60, Math.ceil(seconds / step) * step))}s`;
}
const LONGEST_SECONDS = 999_990;             // the most the database's length holds (about 277 hours)

// The length a script Claude drafted is made at once the owner approves it. The owner may add as many words as they
// like, so one that now runs well past the length picked gets the length its words need: the PC plans its time by it.
export function approvedLength(reel: Pick<Reel, 'length' | 'language' | 'uri'>, lines: string[]): Length {
  const seconds = spokenSeconds(lines, reel.language, reel.uri);
  return seconds > lengthOf(reel.length).seconds[1] * 1.25 ? scriptLength(lines, reel.language, reel.uri) : reel.length;
}

// Where a failed reel starts again. Feedback is cleared when a rewrite succeeds, so feedback on a failed reel means
// the rewrite is what failed: retry that, never render the script the owner sent back. An owner's own script has its
// lines from the start, but goes to the video only once the PC has readied it (hook_index is set then); an owner's
// script with feedback is readied again with it.
export const retryStatus = (r: Pick<Reel, 'script' | 'feedback'> & Partial<Pick<Reel, 'own_script' | 'hook_index'>>):
  'queued' | 'revise' | 'approved' =>
  r.feedback ? 'revise' : r.script && (!r.own_script || r.hook_index != null) ? 'approved' : 'queued';

// Whether the PC that makes the reels is on. The database stamps the worker's heartbeat every 30 s; a stamp a moment
// ahead of this server's clock is still fresh. `ago` is null when the worker has never run.
export function pcState(seenAt: string | null | undefined, now: number): { online: boolean; ago: number | null } {
  const seen = seenAt ? Date.parse(seenAt) : 0;
  if (!(seen > 0)) return { online: false, ago: null };
  const ago = Math.max(0, now - seen);
  return { online: ago < 60_000, ago };
}

// The longest line the voice reads well in one go. A longer one is never refused or cut: splitLine makes it several.
export const LINE_MAX = 500;
// Where a long line may be split, best first: where a sentence ends, after a comma or a dash, between words.
const SPLITS = [/(?<=[.?!…]["”’»)]*)\s+/, /(?<=[,;:—–]["”’»)]*)\s+/, /\s+/];
function pack(text: string, room: number, [split, ...rest]: RegExp[]): string[] {
  if (text.length <= room) return [text];
  const out: string[] = [];
  if (!split) {                               // one enormous word: by its letters, never through the middle of one
    let part = '';
    for (const c of text) {
      if (part.length + c.length > room) { out.push(part); part = ''; }
      part += c;
    }
    return [...out, part];
  }
  let part = '';
  for (const piece of text.split(split)) {
    if (part && part.length + 1 + piece.length <= room) part += ` ${piece}`;
    else {
      if (part) out.push(part);
      part = '';
      if (piece.length <= room) part = piece;
      else out.push(...pack(piece, room, rest));
    }
  }
  if (part) out.push(part);
  return out;
}
// A line as lines of about 500 characters or fewer, each with the line's voice tag: the same words in the same order.
// (A tag with a very long acting note may make a line longer: the note is never read aloud.) The worker does the same
// to lines Claude changed (worker/lib/reel.mjs splitLine).
export function splitLine(line: string): string[] {
  const tag = VOICE_TAG.exec(line)?.[0] ?? '';
  return pack(line.slice(tag.length), Math.max(LINE_MAX - tag.length, LINE_MAX / 2), SPLITS).map(p => tag + p);
}

// The start of a long text on one line, for a heading or a card; the whole text stays in the database.
export function brief(text: string, max = 160): string {
  const start = text.slice(0, max * 4).replace(/\s+/g, ' ').trim();
  const letters = Array.from(start);
  return letters.length > max || text.length > max * 4 ? `${letters.slice(0, max - 1).join('').trimEnd()}…` : start;
}

// The script the owner approves. The least lines are the ones the worker asks of Claude's drafts
// (worker/lib/reel.mjs validateDraft); there is no most, since the owner may write as much as they like. The owner's own
// script (`own`) needs only one line.
export function cleanScript(lines: string[], length: Length = 'short', { own = false } = {}): string[] {
  const out = lines.map(l => l.trim()).filter(Boolean).flatMap(splitLine);
  const [min] = lengthOf(length).lines;
  if (own ? !out.length : out.length < min) {
    throw new Error(own ? 'The script has no lines.' : `A script needs at least ${min} lines; this one has ${out.length}.`);
  }
  return out;
}

// The steps of making a video, as the worker reports them (worker/lib/progress.mjs), with how long each usually takes
// on this PC (the Pinya and Bakunawa renders): about 20 minutes in all.
export const STEPS: { value: Step; doing: string; done: string; minutes: number }[] = [
  { value: 'voice', doing: 'Recording the voice', done: 'Voice recorded', minutes: 3 },
  { value: 'animation', doing: 'Animating the scenes', done: 'Scenes animated', minutes: 12 },
  { value: 'frames', doing: 'Drawing the video', done: 'Video drawn', minutes: 3 },
  { value: 'post', doing: 'Writing the titles and caption', done: 'Titles and caption written', minutes: 1 },
  { value: 'upload', doing: 'Adding the logo and uploading', done: 'Uploaded', minutes: 1 },
];
const TOTAL = STEPS.reduce((n, s) => n + s.minutes, 0);
// About how many minutes the PC takes to make a reel of this length, from the script's approval.
export const makingMinutes = (length: Length) => Math.round(TOTAL * lengthOf(length).scale);

export type Progress = {
  percent: number;
  minutesLeft: number;
  share: number;                   // how much of the current step is done, by its usual time, at most 0.9
  steps: { label: string; state: 'done' | 'now' | 'next'; took: number | null; ago: number | null }[];
};

// The progress bar for a video being made. The current step counts toward the percent up to 90% of its usual length,
// so the bar never claims a step is done early and stays under 100% until the reel is done. With no step yet (a
// worker from before steps existed), it shows the first step with no times. A longer reel takes longer at every step.
export function renderProgress(step: Step | null, times: Reel['step_times'], now: number, length: Length = 'short'): Progress {
  const { scale } = lengthOf(length);
  const plan = STEPS.map(s => ({ ...s, minutes: s.minutes * scale }));
  const total = TOTAL * scale;
  const at = Math.max(0, plan.findIndex(s => s.value === step));
  const start = (i: number) => (times?.[plan[i]?.value] ? Date.parse(times[plan[i].value]!) : null);
  const minutes = (ms: number) => Math.round(ms / 60_000);
  const begun = start(at);
  const elapsed = begun === null ? 0 : Math.max(0, now - begun) / 60_000;
  const before = plan.slice(0, at).reduce((n, s) => n + s.minutes, 0);
  const after = plan.slice(at + 1).reduce((n, s) => n + s.minutes, 0);
  const current = plan[at].minutes;
  return {
    percent: Math.min(99, Math.round((100 * (before + Math.min(elapsed, 0.9 * current))) / total)),
    minutesLeft: Math.max(1, Math.ceil(Math.max(0, current - elapsed) + after)),
    share: Math.min(elapsed, 0.9 * current) / current,
    steps: plan.map((s, i) => {
      const from = start(i), to = start(i + 1);
      return i < at
        ? { label: s.done, state: 'done', took: from !== null && to !== null ? minutes(to - from) : null, ago: null }
        : { label: s.doing, state: i === at ? 'now' : 'next', took: null, ago: i === at && begun !== null ? minutes(now - begun) : null };
    }),
  };
}

// The reel's page shows every step of making it as numbered rows, from the script to the upload: what each is, whose it
// is (the PC's, or the owner's: approving Claude's script, or writing their own), and where the reel is now. Only the
// video's steps have times (the worker's steps, renderProgress).
type Badge = 'Auto' | 'Ikaw';
export type PipelineRow = {
  n: number; label: string; note: string; badge: Badge; state: 'done' | 'now' | 'next' | 'failed';
  took: number | null; ago: number | null;
};
export type Pipeline = {
  done: number; total: number;
  percent: number;                 // the bar: a share for each row, the video step being made filled by its time
  minutesLeft: number | null;      // only while the video is being made
  status: string;
  rows: PipelineRow[];
};
// `done` is what a row says once it is done, where its note says what to do or what is going on.
type Row = { label: string; note: string; done?: string; badge: Badge };
const SCRIPT_ROWS: Record<'claude' | 'own', [Row, Row]> = {
  claude: [
    { label: 'Script isinulat', note: 'Ang kwento, tatlong hook at ang script', badge: 'Auto' },
    { label: 'Inaprubahan mo', note: 'Basahin, ayusin kung gusto mo, at i-approve', done: 'Pinili mo ang hook at ang script', badge: 'Ikaw' },
  ],
  own: [
    { label: 'Isinulat mo ang script', note: 'Gagamitin nang buo, walang babaguhin', badge: 'Ikaw' },
    { label: 'Inihanda ng PC', note: 'Pangalan at istilo; walang salitang binabago', badge: 'Auto' },
  ],
};
const VIDEO_ROWS: Record<Step, Row> = {
  voice: { label: 'Boses', note: 'Ang narrator at ang boses ng mga tauhan', badge: 'Auto' },
  animation: { label: 'Mga eksena', note: 'Gumagalaw ang mga tauhan at ang lugar', done: 'Pinagalaw ang mga tauhan at ang lugar', badge: 'Auto' },
  frames: { label: 'Video', note: 'Iginuguhit ang bawat frame', done: 'Iginuhit ang bawat frame', badge: 'Auto' },
  post: { label: 'Pamagat at caption', note: 'Mga pamagat, caption, hashtag at thumbnail', badge: 'Auto' },
  upload: { label: 'Na-upload', note: 'May logo na, handang i-download at i-share', badge: 'Auto' },
};
const PIPELINE_STATUS: Record<Exclude<Status, 'scripting' | 'revise' | 'failed'>, string> = {
  queued: 'Naghihintay sa PC',
  script_ready: 'Hinihintay ka',
  approved: 'Naghihintay sa PC',
  rendering: 'Ginagawa ang video',
  done: 'Tapos na',
};
const SCRIPT_TIME = ' · mga 2–5 minuto';
const LINK_TIME = ' (isa o dalawa pa kung may link)';     // the first time the PC listens to a video link
const FAILED_NOTE = 'Dito huminto; nasa ibaba kung bakit';

// The step a failed video stopped on. The worker clears step with the failure (and the database the step's times), so
// it keeps the step in failed_step (worker/lib/stages.mjs runRenderStage). A reel that failed before that has only its
// message: where the message names the step, the row is marked from it. "No video" doesn't (the video could have stopped
// at the voice, the scenes or the frames), nor does Claude stopping or running out of time, so those mark none rather
// than a guess. The worker's wording these read is checked in lib/reel.test.ts.
const FAILED_STEP: [RegExp, Step | null][] = [
  [/^render: no video at /, null],                                   // Claude ended without the video
  [/^(render: no post kit at |post: )/, 'post'],                     // or without a post kit the worker can use
  [/^(upload |could not read the length |Command failed: )/, 'upload'],   // the logo, cover and upload (lib/media.mjs, lib/store.mjs)
];
export const failedStep = (r: Pick<Reel, 'step' | 'error'> & Partial<Pick<Reel, 'failed_step'>>): Step | null =>
  r.failed_step ?? r.step ?? FAILED_STEP.find(([re]) => re.test(r.error ?? ''))?.[1] ?? null;

type PipelineReel = Pick<Reel, 'status' | 'step' | 'step_times' | 'length' | 'script' | 'feedback' | 'error'> &
  Partial<Pick<Reel, 'own_script' | 'hook_index' | 'failed_step'>>;

// Whether a failed reel stopped in the video rather than the script: the worker kept the step the video stopped on, or
// the retry goes to the video. An owner's script with feedback is readied again on a retry, but if its video is what
// failed, failed_step says so.
const videoFailed = (r: PipelineReel) => !!r.failed_step || retryStatus(r) === 'approved';

// The status pill: the script being written (a rewrite with the owner's notes, or their own script readied), and which
// part a failed reel stopped in.
function pipelineStatus(r: PipelineReel): string {
  switch (r.status) {
    case 'scripting': case 'revise': {
      const own = !!r.own_script, again = !!r.feedback?.trim();
      return `${own ? 'Inihahanda' : 'Isinusulat'}${again ? ' ulit' : ''} ang script${own ? ' mo' : ''}`;
    }
    case 'failed': return `Hindi natapos ang ${videoFailed(r) ? 'video' : 'script'}`;
    default: return PIPELINE_STATUS[r.status];
  }
}

export function pipeline(r: PipelineReel, now: number): Pipeline {
  const own = !!r.own_script;
  const defs = [...SCRIPT_ROWS[own ? 'own' : 'claude'], ...STEPS.map(s => VIDEO_ROWS[s.value])];
  const rows: PipelineRow[] = defs.map(({ label, note, badge }, i) => ({ n: i + 1, label, note, badge, state: 'next', took: null, ago: null }));
  const total = rows.length;
  const script = own ? 1 : 0;                    // the row where the PC writes, or readies, the script
  const again = !!r.feedback?.trim();              // a rewrite with the owner's notes
  // Every row before `upto` is done, saying so; `upto` itself is now or failed, with its note for that moment.
  const mark = (upto: number, state?: 'now' | 'failed', note?: string) => {
    rows.forEach((row, i) => { if (i < upto) Object.assign(row, { state: 'done', note: defs[i].done ?? defs[i].note }); });
    if (state) Object.assign(rows[upto], { state, ...(note && { note }) });
  };
  let share = 0, minutesLeft: number | null = null;

  if (r.status === 'queued') mark(script, 'now', 'Magsisimula pagbukas ng PC mo');
  else if (r.status === 'scripting' || r.status === 'revise') {
    mark(script, 'now', again
      ? `${own ? 'Inihahanda ulit ayon sa feedback mo' : 'Isinusulat ulit ayon sa notes mo'}${SCRIPT_TIME}`
      : `${rows[script].note}${SCRIPT_TIME}${own ? '' : LINK_TIME}`);
  } else if (r.status === 'script_ready') mark(1, 'now', 'Basahin ang script sa itaas at i-approve');
  else if (r.status === 'approved') mark(2, 'now', 'Magsisimula pag libre na ang PC mo');
  else if (r.status === 'rendering') {
    const video = renderProgress(r.step, r.step_times, now, r.length);
    mark(2 + video.steps.findIndex(s => s.state === 'now'), 'now');
    video.steps.forEach((s, i) => Object.assign(rows[2 + i], { took: s.took, ago: s.ago }));
    ({ share, minutesLeft } = video);
  } else if (r.status === 'done') mark(total);
  else if (!videoFailed(r)) mark(script, 'failed', FAILED_NOTE);
  else {
    const step = failedStep(r);
    if (step) mark(2 + STEPS.findIndex(s => s.value === step), 'failed', FAILED_NOTE);
    else mark(2);                                // somewhere in the video: the script's rows are done, none is marked
  }

  const done = rows.filter(row => row.state === 'done').length;
  return {
    done, total, minutesLeft, status: pipelineStatus(r), rows,
    percent: done === total ? 100 : Math.min(99, Math.round((100 * (done + share)) / total)),
  };
}
