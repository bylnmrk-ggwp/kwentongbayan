// The Code page: the owner tells Claude Code on the PC what to change in the studio, with files if they like (pictures,
// videos, a ZIP, documents), and watches it work. The PC makes the change in its own copy of the repo, runs the checks and pushes to main
// (worker/lib/code.mjs); Vercel then deploys the website. Each message is a run; a reply carries on the conversation.
// A conversation started as "Bagong web app" (kind 'app') asks for the code of a web app of the owner's own instead: the
// PC builds it in a folder of its own, outside the repo, pushes nothing, and zips it for the page's download button.
// Files go both ways: the phone puts the owner's straight in the bucket (code/<owner>/files/<uuid>/<name>, never through
// the website, so a video fits), and what Claude leaves in its message's outbox on the PC comes back the same way
// (code/<owner>/out/<message id>/<name>, worker/lib/code.mjs). The page shows both, each with its download.

export type CodeStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';
export type CodeKind = 'studio' | 'app';
export type CodeRun = {
  id: string; created_at: string; thread: string; kind: CodeKind; prompt: string; status: CodeStatus; app_zip: string | null;
  images: string[];           // screenshots sent before files could be (code/<owner>/<uuid>.jpg); new messages use files
  files: string[];            // what the owner attached
  reply_files: string[];      // what Claude sent back
  files_removed_at: string | null;   // when the PC took this message's files out of the cloud (it keeps them)
  activity: string | null; reply: string | null; commit_sha: string | null; error: string | null;
  stop_requested_at: string | null; started_at: string | null; finished_at: string | null; live_at: string | null;
};
export type CodeStepKind = 'text' | 'tool' | 'note' | 'error';
export type CodeStep = { id: number; run: string; kind: CodeStepKind; body: string };

export const RUN_FIELDS = 'id,created_at,thread,kind,prompt,images,files,reply_files,status,app_zip,activity,reply,commit_sha,error,stop_requested_at,started_at,finished_at,live_at,files_removed_at';
export const STEP_FIELDS = 'id,run,kind,body';

export const PROMPT_MAX = 20_000;              // the same as code_runs.prompt
export const MAX_FILES = 10;                   // the same as code_runs.files
export const FILE_MAX_BYTES = 52_428_800;      // the reels bucket's file_size_limit (50 MB, Supabase's free plan)
export const FILES_MAX_BYTES = 100_000_000;    // all of a message's files: the free plan's cloud is 1 GB in all
export const FILES_KEEP_DAYS = 3;              // the PC takes a message's files out of the cloud this long after it ends

export const ACTIVE: CodeStatus[] = ['queued', 'running'];
export const isActive = (run: Pick<CodeRun, 'status'>) => ACTIVE.includes(run.status);

export const REPO = 'https://github.com/bylnmrk-ggwp/kwentongbayan';
export const commitUrl = (sha: string) => `${REPO}/commit/${sha}`;

// What a new conversation is, as the form sends it: anything but 'app' is a change to the studio.
export const parseKind = (value: unknown): CodeKind => value === 'app' ? 'app' : 'studio';

// The owner's words, or why they can't be sent.
export function parsePrompt(text: string): { prompt: string } | { error: string } {
  const prompt = text.trim();
  if (!prompt) return { error: 'Isulat muna ang gusto mong baguhin.' };
  if (prompt.length > PROMPT_MAX) return { error: `Masyadong mahaba ang mensahe (lampas ${PROMPT_MAX.toLocaleString('en')} na titik).` };
  return { prompt };
}

// Why a message's files can't be sent, by their sizes; null: they can.
export function filesProblem(sizes: number[]): string | null {
  if (sizes.length > MAX_FILES) return `Hanggang ${MAX_FILES} file lang sa isang mensahe.`;
  if (sizes.some(s => !(s > 0))) return 'Walang laman ang isang file.';
  if (sizes.some(s => s > FILE_MAX_BYTES)) return 'Masyadong malaki ang isang file (lampas 50 MB). Hatiin o paliitin muna.';
  if (sizes.reduce((a, b) => a + b, 0) > FILES_MAX_BYTES) return 'Masyadong malaki ang mga file kung pagsasamahin (lampas 100 MB). Magpadala ng mas kaunti.';
  return null;
}

// A file's name as the bucket takes it (plain letters, digits, . _ -), its extension kept: "Ñoño report (1).pdf" is
// Nono-report-1.pdf. The same as worker/lib/code.mjs safeName.
const NAME_MAX = 100;
export function safeName(name: string): string {
  const plain = String(name).split(/[\\/]/).pop()!.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-*\.-*/g, '.').replace(/-{2,}/g, '-').replace(/^[-._]+|[-.]+$/g, '');
  // A name Windows keeps for a device (con, nul, com1.txt) can't be a file on the PC.
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(plain)) return safeName(`file-${plain}`);
  if (plain.length <= NAME_MAX) return plain || 'file';
  const dot = plain.lastIndexOf('.');
  const ext = dot > 0 && plain.length - dot <= 12 ? plain.slice(dot) : '';
  return plain.slice(0, NAME_MAX - ext.length).replace(/[-._]+$/, '') + ext;
}

const UUID_PART = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const NAME_PART = `[A-Za-z0-9][A-Za-z0-9._-]{0,${NAME_MAX - 1}}`;
const OWN_FILE = new RegExp(`^code/(${UUID_PART})/files/${UUID_PART}/${NAME_PART}$`);
const CODE_FILE = new RegExp(`^code/${UUID_PART}/(?:${UUID_PART}\\.(?:jpg|png|webp)|(?:files|out)/${UUID_PART}/${NAME_PART})$`);
// A file the owner attached, in their own folder, as the phone put it there.
export const isOwnFile = (owner: string, path: string) => OWN_FILE.exec(String(path))?.[1] === owner;
// Any of the Code page's files: one the owner attached, one Claude sent, or a screenshot from before. Row-level
// security keeps each to its owner.
export const isCodeFile = (path: string) => CODE_FILE.test(String(path));

export const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

// The types the page can show or play itself, by a file's extension; anything else (an SVG, a web page, a ZIP) goes up
// and down as plain bytes, a download, so nothing the owner or Claude sends ever runs as a page.
const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav',
  m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac', pdf: 'application/pdf', zip: 'application/zip',
  txt: 'text/plain', md: 'text/plain', csv: 'text/csv', json: 'application/json',
};
const ext = (name: string) => name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
export const typeOf = (name: string) => TYPES[ext(name)] ?? 'application/octet-stream';
// What the page shows a file as: a picture, a video or a sound it can play, or a file to download.
export function fileKind(name: string): 'image' | 'video' | 'audio' | 'file' {
  const type = typeOf(name);
  return type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : type.startsWith('audio/') ? 'audio' : 'file';
}
// The page's own link to a file (app/(studio)/code/file): it never runs out, as a signed link to the bucket would.
export const fileUrl = (path: string, download = false) => `/code/file/${path.replace(/^code\//, '')}${download ? '?dl=1' : ''}`;

export const STATUS_LABEL: Record<CodeStatus, string> = {
  queued: 'Naghihintay sa PC',
  running: 'Ginagawa',
  done: 'Tapos na',
  failed: 'Hindi natapos',
  stopped: 'Inihinto',
};

// What the end of a finished message says about where its change is: on main (and so on the website, a minute or two
// after), then in the PC's own folder too, which the skills and the worker run from. A web app's is in its ZIP.
export function doneText(run: Pick<CodeRun, 'status' | 'commit_sha' | 'live_at' | 'kind' | 'app_zip'>): string | null {
  if (run.status !== 'done') return null;
  if (run.kind === 'app') return run.app_zip ? 'Handa na ang code ng app.' : 'Walang file na ginawa.';
  if (!run.commit_sha) return 'Walang binago sa code.';
  return run.live_at ? 'Na-push sa main, at nasa PC na rin.' : 'Na-push sa main. Ilalapat sa PC kapag wala itong ginagawang reel.';
}

// How long it has been working, as the terminal shows it: 45s, 2m 13s, 1h 02m.
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
}

export type Thread = { thread: string; title: string; kind: CodeKind; status: CodeStatus; at: string; messages: number };

// The conversations, newest first: each named by its first message, with its newest message's status and time.
export function threadsOf(runs: (Pick<CodeRun, 'id' | 'thread' | 'prompt' | 'status' | 'created_at'> & { kind?: CodeKind })[]): Thread[] {
  const by = new Map<string, typeof runs>();
  for (const r of runs) by.set(r.thread, [...(by.get(r.thread) ?? []), r]);
  const out: Thread[] = [];
  for (const [thread, list] of by) {
    const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const first = sorted[0], last = sorted.at(-1)!;
    out.push({ thread, title: first.prompt.replace(/\s+/g, ' ').trim(), kind: first.kind ?? 'studio', status: last.status, at: last.created_at, messages: sorted.length });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

// New steps after the ones the page has, in order, without one twice.
export function mergeSteps(have: CodeStep[], more: CodeStep[]): CodeStep[] {
  const seen = new Set(have.map(s => s.id));
  return [...have, ...more.filter(s => !seen.has(s.id))].sort((a, b) => a.id - b.id);
}

// The download's file name: the conversation's first words, in plain letters (todo-list-na-may-dark-mode.zip).
export function zipName(title: string): string {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  return `${slug || 'web-app'}.zip`;
}

export type Block = { kind: 'text'; text: string } | { kind: 'code'; lang: string; text: string };

// Claude's answer cut into its words and its ``` code blocks, so each block can be shown as code with a Copy button.
// A block still open at the end runs to the end.
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let at = 0;
  for (const m of text.matchAll(/^[ \t]*```[ \t]*([\w+#.-]*)[^\n]*\n([\s\S]*?)(?:^[ \t]*```[ \t]*$|(?![\s\S]))/gm)) {
    const before = text.slice(at, m.index);
    if (before.trim()) out.push({ kind: 'text', text: before.replace(/^\n+|\s+$/g, '') });
    out.push({ kind: 'code', lang: m[1], text: m[2].replace(/\n$/, '') });
    at = m.index + m[0].length;
  }
  const rest = text.slice(at);
  if (rest.trim()) out.push({ kind: 'text', text: rest.replace(/^\n+|\s+$/g, '') });
  return out;
}

export type Mark = { kind: 'text' | 'bold' | 'code'; text: string };

// Claude writes **bold**, `code` and # headings, which Claude Code's terminal shows as such; the page does the same,
// as plain React text (never as HTML), and leaves the rest of its words as they are.
export function marks(text: string): Mark[] {
  const out: Mark[] = [];
  let at = 0;
  for (const m of text.matchAll(/`([^`\n]+)`|\*\*([^*\n]+)\*\*|^#{1,6} +([^\n]+)$/gm)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    out.push(m[1] !== undefined ? { kind: 'code', text: m[1] } : { kind: 'bold', text: m[2] ?? m[3] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}
