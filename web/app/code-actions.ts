'use server';
// The Code page's side of the website (lib/code.ts): send a message (with pictures), stop one, and read what the PC
// has done since the page last asked. Each call runs as the signed-in owner, so row-level security keeps it to their
// own messages; the PC takes only the owner's (worker/lib/code.mjs).
import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { IMAGE_TYPE, RUN_FIELDS, STEP_FIELDS, imageKind, imagesProblem, parseKind, parsePrompt, type CodeRun, type CodeStep } from '@/lib/code';
import type { FormState } from '@/app/actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A new conversation (`kind`: a change to the studio, or "Bagong web app"), or with `thread` a reply in one, which is of
// its conversation's kind. The pictures go to the bucket first (code/<owner>/…), then the message that names them; a
// message that can't be saved takes its pictures back out.
export async function sendCode(_: FormState, form: FormData): Promise<FormState> {
  const text = String(form.get('prompt') ?? '');
  const values = { prompt: text };
  const thread = String(form.get('thread') ?? '');
  let kind = parseKind(form.get('kind'));
  const files = form.getAll('images').filter((f): f is File => f instanceof File && f.size > 0);
  const parsed = parsePrompt(text);
  if ('error' in parsed) return { error: parsed.error, values };
  if (thread && !UUID.test(thread)) return { error: 'Hindi makita ang usapang ito.', values };
  const tooBig = imagesProblem(files.map(f => f.size));
  if (tooBig) return { error: tooBig, values };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const owner = claims?.claims.sub;
  if (!owner) redirect('/login');
  if (thread) {
    const { data } = await supabase.from('code_runs').select('kind').eq('thread', thread).order('created_at').limit(1);
    if (!data?.length) return { error: 'Hindi makita ang usapang ito.', values };
    kind = parseKind(data[0].kind);
  }

  const images: string[] = [];
  const takeBack = () => images.length ? supabase.storage.from('reels').remove(images) : null;
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = imageKind(bytes);
    if (!kind) {
      await takeBack();
      return { error: 'JPG, PNG o WebP na larawan lang ang maipapadala.', values };
    }
    const path = `code/${owner}/${crypto.randomUUID()}.${kind}`;
    const { error } = await supabase.storage.from('reels').upload(path, bytes, { contentType: IMAGE_TYPE[kind] });
    if (error) {
      await takeBack();
      return { error: 'Hindi na-upload ang larawan. Subukan ulit.', values };
    }
    images.push(path);
  }

  const id = crypto.randomUUID();
  const { error } = await supabase.from('code_runs').insert({ id, thread: thread || id, kind, prompt: parsed.prompt, images });
  if (error) {
    await takeBack();
    return { error: 'Hindi naipadala. Subukan ulit.', values };
  }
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
