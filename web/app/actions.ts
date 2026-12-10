'use server';
// Everything the website changes. Each call runs as the signed-in owner, so row-level security limits it to their reels.
import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { ENGINES, canDelete, cleanScript, parseLanguage, parseStyle, retryStatus, type Status } from '@/lib/reel';

// `values` hands a rejected form's fields back, because React clears a form after its action runs.
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | null;

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const tooLong = (label: string, max: number) => `${label} is too long (over ${max} characters).`;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const email = text(form, 'email');
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get('password') ?? '') });
  if (error) return { error: error.status === 429 ? 'Too many tries. Wait a minute, then try again.' : 'Wrong email or password.', values: { email } };
  redirect('/');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const current = String(form.get('current') ?? ''), next = String(form.get('password') ?? '');
  if (next.length < 12) return { error: 'The new password needs at least 12 characters.' };
  if (next !== form.get('confirm')) return { error: 'The two new passwords are different.' };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;
  if (!email) redirect('/login');
  // Someone who finds the studio open on your phone still can't lock you out without the current password.
  if ((await supabase.auth.signInWithPassword({ email, password: current })).error) return { error: 'The current password is wrong.' };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: error.message };
  return { ok: 'Password changed.' };
}

export async function createReel(_: FormState, form: FormData): Promise<FormState> {
  const topic = text(form, 'topic'), engine = text(form, 'engine'), language = text(form, 'language'), voice = text(form, 'voice'),
    notes = text(form, 'notes');
  const problem = !topic ? 'Write a topic first.'
    : topic.length > 300 ? tooLong('The topic', 300)
    : !ENGINES.some(e => e.value === engine) ? 'Pick a style.'
    : !parseLanguage(language) ? 'Pick the voiceover language.'
    : voice.length > 100 ? tooLong('The voice name', 100)
    : notes.length > 1000 ? tooLong('The notes', 1000)
    : null;
  const values = { topic, engine, language, voice, notes };
  if (problem) return { error: problem, values };
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels').insert(values).select('id').single();
  if (error) return { error: error.message, values };
  redirect(`/reels/${data.id}`);
}

// Only a script that is still waiting for approval can be approved, so a double tap starts one video, not two.
// The owner may change the style Claude picked (or their own) here, before the video is made.
export async function approveReel(id: string, script: string[], hookIndex: number, style: string): Promise<FormState> {
  let lines: string[];
  try {
    lines = cleanScript(Array.isArray(script) ? script.map(String) : []);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const engine = parseStyle(String(style));
  if (!engine) return { error: 'Pick a style.' };
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels')
    .update({ status: 'approved', script: lines, hook_index: Number.isInteger(hookIndex) ? hookIndex : 0, engine, error: null })
    .eq('id', id).eq('status', 'script_ready').select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This script was already sent. Reload the page.' };
  refresh();
  return null;
}

export async function requestChanges(id: string, feedback: string): Promise<FormState> {
  const note = String(feedback ?? '').trim();
  if (!note) return { error: 'Say what to change first.' };
  if (note.length > 2000) return { error: tooLong('The feedback', 2000) };
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels').update({ status: 'revise', feedback: note, error: null })
    .eq('id', id).eq('status', 'script_ready').select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This script was already sent. Reload the page.' };
  refresh();
  return null;
}

export async function retryReel(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: reel } = await supabase.from('reels').select('script,feedback').eq('id', id).maybeSingle();
  if (!reel) return { error: 'This reel no longer exists.' };
  const { data, error } = await supabase.from('reels').update({ status: retryStatus(reel), error: null })
    .eq('id', id).eq('status', 'failed').select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This reel is not failed any more. Reload the page.' };
  refresh();
  return null;
}

const BUSY: Status[] = ['scripting', 'rendering'];

// The files go first: once the row is gone, storage no longer lets the owner delete them.
export async function deleteReel(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: reel } = await supabase.from('reels').select('status').eq('id', id).maybeSingle();
  if (!reel) redirect('/');
  if (!canDelete(reel.status)) return { error: 'Your PC is working on this reel. Delete it when it is done or failed.' };
  const { error: filesError } = await supabase.storage.from('reels').remove([`${id}/reel.mp4`, `${id}/thumbnail.jpg`, `${id}/post.md`]);
  if (filesError) return { error: `Could not delete the files: ${filesError.message}` };
  const { error } = await supabase.from('reels').delete().eq('id', id).not('status', 'in', `(${BUSY.join(',')})`);
  if (error) return { error: error.message };
  redirect('/');
}
