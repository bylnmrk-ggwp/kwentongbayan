'use server';
// The Code page's side of the website (lib/code.ts): send a message (with files), stop one, and read what the PC has
// done since the page last asked. Each call runs as the signed-in owner, so row-level security keeps it to their
// own messages; the PC takes only the owner's (worker/lib/code.mjs).
import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { MAX_FILES, RUN_FIELDS, STEP_FIELDS, filesProblem, isOwnFile, parseKind, parsePrompt, safeName, typeOf, type CodeRun, type CodeStep } from '@/lib/code';
import type { FormState } from '@/app/actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type UploadSlot = { path: string; url: string; type: string };

// Where the phone puts the files of a message it is about to send: a signed upload link for each (good for 2 hours), in
// the owner's own code folder (code/<owner>/files/<uuid>/<name>), which only they can make (row-level security). The
// phone then uploads straight to the bucket, as the type lib/code.ts typeOf gives the name, so a video never goes
// through the website (Vercel takes 4.5 MB a request).
export async function codeUploads(files: { name: string; size: number }[]): Promise<{ slots: UploadSlot[] } | { error: string }> {
  const list = Array.isArray(files) ? files.slice(0, MAX_FILES + 1) : [];
  const tooBig = filesProblem(list.map(f => Number(f?.size)));
  if (tooBig) return { error: tooBig };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const owner = claims?.claims.sub;
  if (!owner) redirect('/login');
  const slots: UploadSlot[] = [];
  for (const f of list) {
    const name = safeName(String(f.name));
    const path = `code/${owner}/files/${crypto.randomUUID()}/${name}`;
    const { data, error } = await supabase.storage.from('reels').createSignedUploadUrl(path);
    if (error || !data) return { error: 'Hindi maihanda ang pag-upload. Subukan ulit.' };
    slots.push({ path, url: data.signedUrl, type: typeOf(name) });
  }
  return { slots };
}

// A new conversation (`kind`: a change to the studio, or "Bagong web app"), or with `thread` a reply in one, which is of
// its conversation's kind. Its files are already in the bucket (codeUploads); each must be the owner's own and really
// there. A message refused keeps them, so sending it again doesn't upload a video twice; one gone (`reupload`) is
// uploaded anew. Files no message ever names leave the bucket a day later (worker/lib/code.mjs removeOldFiles).
export async function sendCode(_: FormState, form: FormData): Promise<FormState & { reupload?: boolean }> {
  const text = String(form.get('prompt') ?? '');
  const values = { prompt: text };
  const thread = String(form.get('thread') ?? '');
  let kind = parseKind(form.get('kind'));
  const files = [...new Set(form.getAll('files').map(String))];
  const parsed = parsePrompt(text);
  if ('error' in parsed) return { error: parsed.error, values };
  if (thread && !UUID.test(thread)) return { error: 'Hindi makita ang usapang ito.', values };
  if (files.length > MAX_FILES) return { error: `Hanggang ${MAX_FILES} file lang sa isang mensahe.`, values };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const owner = claims?.claims.sub;
  if (!owner) redirect('/login');
  const sizes: number[] = [];
  for (const path of files) {
    const { data } = isOwnFile(owner, path) ? await supabase.storage.from('reels').info(path) : { data: null };
    if (!data) return { error: 'Wala na sa cloud ang isang file. Ipadala ulit: ia-upload itong muli.', values, reupload: true };
    sizes.push(Number(data.size) || 1);
  }
  const tooBig = filesProblem(sizes);
  if (tooBig) return { error: tooBig, values };
  if (thread) {
    const { data } = await supabase.from('code_runs').select('kind').eq('thread', thread).order('created_at').limit(1);
    if (!data?.length) return { error: 'Hindi makita ang usapang ito.', values };
    kind = parseKind(data[0].kind);
  }

  const id = crypto.randomUUID();
  const { error } = await supabase.from('code_runs').insert({ id, thread: thread || id, kind, prompt: parsed.prompt, files });
  if (error) return { error: 'Hindi naipadala. Subukan ulit.', values };
  if (!thread) redirect(`/code/${id}`);
  refresh();
  return { ok: 'Naipadala.' };
}

// "Ihinto": the PC stops Claude within a few seconds, or never starts a message still waiting. Nothing is pushed.
export async function stopCode(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('code_runs').update({ stop_requested_at: new Date().toISOString() })
    .eq('id', String(id ?? '')).in('status', ['queued', 'running']).select('id');
  if (error) return { error: 'Hindi naihinto. Subukan ulit.' };
  if (!data.length) return { error: 'Tapos na ito.' };
  return null;
}

// The conversation's messages as they are now, and the steps after `after` (the newest step the page has): the page
// asks every second or two while the PC works on one.
export async function codeUpdates(thread: string, after: number): Promise<{ runs: CodeRun[]; steps: CodeStep[] }> {
  if (!UUID.test(String(thread))) return { runs: [], steps: [] };
  const supabase = await createClient();
  const { data: runs } = await supabase.from('code_runs').select(RUN_FIELDS).eq('thread', thread).order('created_at');
  const list = (runs ?? []) as CodeRun[];
  if (!list.length) return { runs: [], steps: [] };
  const { data: steps } = await supabase.from('code_events').select(STEP_FIELDS).in('run', list.map(r => r.id))
    .gt('id', Number(after) || 0).order('id').limit(1000);
  return { runs: list, steps: (steps ?? []) as CodeStep[] };
}
