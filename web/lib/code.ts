// The Code page: the owner tells Claude Code on the PC what to change in the studio, with screenshots if they like,
// and watches it work. The PC makes the change in its own copy of the repo, runs the checks and pushes to main
// (worker/lib/code.mjs); Vercel then deploys the website. Each message is a run; a reply carries on the conversation.
// A conversation started as "Bagong web app" (kind 'app') asks for the code of a web app of the owner's own instead: the
// PC builds it in a folder of its own, outside the repo, pushes nothing, and zips it for the page's download button.

export type CodeStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';
export type CodeKind = 'studio' | 'app';
export type CodeRun = {
  id: string; created_at: string; thread: string; kind: CodeKind; prompt: string; images: string[]; status: CodeStatus; app_zip: string | null;
  activity: string | null; reply: string | null; commit_sha: string | null; error: string | null;
  stop_requested_at: string | null; started_at: string | null; finished_at: string | null; live_at: string | null;
};
export type CodeStepKind = 'text' | 'tool' | 'note' | 'error';
export type CodeStep = { id: number; run: string; kind: CodeStepKind; body: string };

export const RUN_FIELDS = 'id,created_at,thread,kind,prompt,images,status,app_zip,activity,reply,commit_sha,error,stop_requested_at,started_at,finished_at,live_at';
export const STEP_FIELDS = 'id,run,kind,body';

export const PROMPT_MAX = 20_000;              // the same as code_runs.prompt
export const MAX_IMAGES = 4;                   // the same as code_runs.images
export const IMAGE_MAX_BYTES = 1_500_000;      // one picture, after the phone shrinks it
export const IMAGES_MAX_BYTES = 3_500_000;     // all of a message's pictures (the server action takes 4 MB)
export const IMAGE_EDGE = 1600;                // the phone shrinks a picture to this many pixels on its long side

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

// A picture by its first bytes, whatever its name or the type the browser gave it says; null: not one the PC takes.
export function imageKind(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  const at = (i: number, ...b: number[]) => b.every((x, j) => bytes[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  return null;
}
export const IMAGE_TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

// Why a message's pictures can't be sent, by their sizes; null: they can.
export function imagesProblem(sizes: number[]): string | null {
  if (sizes.length > MAX_IMAGES) return `Hanggang ${MAX_IMAGES} larawan lang sa isang mensahe.`;
  if (sizes.some(s => s > IMAGE_MAX_BYTES)) return 'Masyadong malaki ang isang larawan (lampas 1.5 MB). Subukan ang screenshot o mas maliit na larawan.';
  if (sizes.reduce((a, b) => a + b, 0) > IMAGES_MAX_BYTES) return 'Masyadong malaki ang mga larawan kung pagsasamahin. Magpadala ng mas kaunti.';
  return null;
}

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
