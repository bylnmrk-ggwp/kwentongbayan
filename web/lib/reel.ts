// What the website knows about a reel. The columns match supabase/migrations/20261210000000_reels.sql.

export type Status = 'queued' | 'scripting' | 'script_ready' | 'revise' | 'approved' | 'rendering' | 'done' | 'failed';
export type Engine = 'auto' | 'stick-figure' | 'zach-d-films';
export type Language = 'tagalog' | 'english';
export type Step = 'voice' | 'animation' | 'frames' | 'post' | 'upload';

export type Post = { titles: string[]; caption: string; hashtags: string[]; thumbnail_text: string };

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
};

// 'auto' ("Ikaw na ang bahala") is the default: type only a prompt, and Claude picks the story and the style, which you
// see with the script before you approve it.
export const ENGINES: { value: Engine; label: string }[] = [
  { value: 'auto', label: 'Ikaw na ang bahala (pipili si Claude)' },
  { value: 'stick-figure', label: 'Stick figure (2D cartoon)' },
  { value: 'zach-d-films', label: '3D cartoon' },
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
export const parseStyle = (value: string): Exclude<Engine, 'auto'> | null =>
  value === 'stick-figure' || value === 'zach-d-films' ? value : null;

export const parseLanguage = (value: string): Language | null => LANGUAGES.find(l => l.value === value)?.value ?? null;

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

// The PC still has something to do, so the page keeps refreshing.
export const WORKING: Status[] = ['queued', 'scripting', 'revise', 'approved', 'rendering'];

// While the PC is writing or rendering a reel it may still upload files for it, so it stays until that ends.
export const canDelete = (s: Status) => s !== 'scripting' && s !== 'rendering';

const words = (lines: string[]) => lines.join(' ').split(/\s+/).filter(Boolean).length;
export const estimateSeconds = (lines: string[]) => Math.round(words(lines) / 2.75);
export const wordCount = words;

// Where a failed reel starts again. Feedback is cleared when a rewrite succeeds, so feedback on a failed reel means
// the rewrite is what failed: retry that, never render the script the owner sent back.
export const retryStatus = (r: Pick<Reel, 'script' | 'feedback'>): 'queued' | 'revise' | 'approved' =>
  r.feedback ? 'revise' : r.script ? 'approved' : 'queued';

// Whether the PC that makes the reels is on. The database stamps the worker's heartbeat every 30 s; a stamp a moment
// ahead of this server's clock is still fresh. `ago` is null when the worker has never run.
export function pcState(seenAt: string | null | undefined, now: number): { online: boolean; ago: number | null } {
  const seen = seenAt ? Date.parse(seenAt) : 0;
  if (!(seen > 0)) return { online: false, ago: null };
  const ago = Math.max(0, now - seen);
  return { online: ago < 60_000, ago };
}

// The same limits the worker puts on Claude's drafts (worker/lib/reel.mjs validateDraft).
export function cleanScript(lines: string[]): string[] {
  const out = lines.map(l => l.trim()).filter(Boolean);
  if (out.length < 6 || out.length > 20) throw new Error(`A script needs 6 to 20 lines; this one has ${out.length}.`);
  const long = out.findIndex(l => l.length > 500);
  if (long >= 0) throw new Error(`Line ${long + 1} is too long (over 500 characters).`);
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

export type Progress = {
  percent: number;
  minutesLeft: number;
  steps: { label: string; state: 'done' | 'now' | 'next'; took: number | null; ago: number | null }[];
};

// The progress bar for a video being made. The current step counts toward the percent up to 90% of its usual length,
// so the bar never claims a step is done early and stays under 100% until the reel is done. With no step yet (a
// worker from before steps existed), it shows the first step with no times.
export function renderProgress(step: Step | null, times: Reel['step_times'], now: number): Progress {
  const at = Math.max(0, STEPS.findIndex(s => s.value === step));
  const start = (i: number) => (times?.[STEPS[i]?.value] ? Date.parse(times[STEPS[i].value]!) : null);
  const minutes = (ms: number) => Math.round(ms / 60_000);
  const begun = start(at);
  const elapsed = begun === null ? 0 : Math.max(0, now - begun) / 60_000;
  const before = STEPS.slice(0, at).reduce((n, s) => n + s.minutes, 0);
  const after = STEPS.slice(at + 1).reduce((n, s) => n + s.minutes, 0);
  const current = STEPS[at].minutes;
  return {
    percent: Math.min(99, Math.round((100 * (before + Math.min(elapsed, 0.9 * current))) / TOTAL)),
    minutesLeft: Math.max(1, Math.ceil(Math.max(0, current - elapsed) + after)),
    steps: STEPS.map((s, i) => {
      const from = start(i), to = start(i + 1);
      return i < at
        ? { label: s.done, state: 'done', took: from !== null && to !== null ? minutes(to - from) : null, ago: null }
        : { label: s.doing, state: i === at ? 'now' : 'next', took: null, ago: i === at && begun !== null ? minutes(now - begun) : null };
    }),
  };
}
