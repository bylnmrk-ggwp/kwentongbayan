'use server';
// Everything the website changes. Each call runs as the signed-in owner, so row-level security limits it to their reels.
import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { LINK_EXPIRED, authErrorLine, cameFromEmailLink, passwordProblem } from '@/lib/auth';
import { ENGINES, FOLDER_NAME_MAX, canContinue, canDelete, cleanScript, folderName, newReel, parseKind, parseLanguage, parseLength, parseRatio, parseStyle, parseUri, queuedReel, retryStatus, type Engine, type QueueReel, type Status, type Suggestion } from '@/lib/reel';
import { SCRIPT_MAX, parseOwnScript, scriptTopic } from '@/lib/script';
import { parseKanta } from '@/lib/kanta';
import { parseIcon, parseKulay } from '@/lib/folderStyle';
import { parseThumbLook } from '@/lib/thumbnail';
import { reelFiles } from '@/lib/pieces';

// `values` hands a rejected form's fields back, because React clears a form after its action runs.
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | null;

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const tooLong = (label: string, max: number) => `${label} is too long (over ${max} characters).`;
const LENGTH_PROBLEM = 'Pick how long the reel is: one from the list, or 0.5 minutes or more in half minutes.';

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
  const problem = passwordProblem(next, String(form.get('confirm') ?? ''));
  if (problem) return { error: problem };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;
  if (!email) redirect('/login');
  // Someone who finds the studio open on your phone still can't lock you out without the current password.
  if ((await supabase.auth.signInWithPassword({ email, password: current })).error) return { error: 'The current password is wrong.' };
  // Sent too for Supabase's "Require current password when changing password" (README), which keeps an open session
  // from changing the password straight through the Supabase API. With that setting off, Supabase ignores it.
  const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
  if (error) {
    console.error(authErrorLine('changePassword', error));
    return { error: error.message };
  }
  return { ok: 'Password changed.' };
}

// "Nakalimutan ang password?": Supabase emails a link to /auth/confirm, which signs this browser in and opens
// /bagong-password. The link's address is taken from the request, never the form. Supabase's Redirect URLs list is the
// guard: for a forged Origin or Host it links to the Site URL instead, and a ?code link is useless anyway without the
// code verifier this browser keeps.
export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, 'email');
  if (!email) return { error: 'Ilagay ang email mo.' };
  const h = await headers();
  const origin = h.get('origin') ?? `https://${h.get('host')}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/confirm?next=/bagong-password` });
  if (error) console.error(authErrorLine('requestPasswordReset', error));
  // The same answer whatever happened, a refusal for asking too often included: Supabase limits how often one account
  // is sent a link, so a different answer would tell whether the email has an account.
  return { ok: 'Kung tama ang email, may darating na link sa inbox mo (tingnan din ang Spam). Buksan ito sa browser na ito. '
    + 'Kung walang dumating, maghintay ng ilang minuto bago humingi ulit.', values: { email } };
}

// The new password, from the email link only (lib/auth.ts cameFromEmailLink): like the current password in
// changePassword, this keeps someone who finds the studio open on your phone from setting one. The page checks too;
// this check is the one that counts.
export async function setNewPassword(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || !cameFromEmailLink(data.claims.amr, Date.now() / 1000)) return { error: LINK_EXPIRED };
  const next = String(form.get('password') ?? '');
  const problem = passwordProblem(next, String(form.get('confirm') ?? ''), 'tl');
  if (problem) return { error: problem };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    console.error(authErrorLine('setNewPassword', error));
    return { error: error.message };
  }
  // A fresh password session replaces the one from the link, so the link's session can't set another password later.
  // The password is changed either way: if signing in again fails, the owner signs in with it at /login.
  const email = data.claims.email;
  const out = (await supabase.auth.signOut({ scope: 'local' })).error;
  if (out) {
    // The link's session is still in this browser, so /login would only bounce back to the studio with it.
    console.error(authErrorLine('setNewPassword sign-out', out));
    return { ok: 'Napalitan na ang password. Mag-sign out at mag-sign in ulit gamit ang bago.' };
  }
  const again = email ? (await supabase.auth.signInWithPassword({ email, password: next })).error : null;
  if (!email || again) {
    if (again) console.error(authErrorLine('setNewPassword sign-in', again));
    redirect('/login');
  }
  redirect('/');
}

// "Mag-sign out" on /bagong-password when the session didn't come from the email link: /login/nakalimutan is for
// signed-out browsers (proxy.ts), so this browser signs out first.
export async function signOutForNewLink() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) console.error(authErrorLine('signOutForNewLink', error));
  redirect('/login/nakalimutan');
}

// A new reel. With the owner's own script (the Script box), the PC makes the video from those lines as they are instead
// of writing one: the topic may be left blank (the first line names it), and the script decides the length, so the
// Haba picker is not sent.
export async function createReel(_: FormState, form: FormData): Promise<FormState> {
  const topic = text(form, 'topic'), engine = text(form, 'engine'), language = text(form, 'language'), voice = text(form, 'voice'),
    notes = text(form, 'notes'), length = text(form, 'length'), kind = text(form, 'kind'), uri = text(form, 'uri'), script = String(form.get('script') ?? ''),
    kanta = text(form, 'kanta'), ratio = text(form, 'ratio') || '9:16';
  const values = { topic, engine, language, voice, notes, length, kind, uri, script, kanta, ratio };
  let lines: string[] | undefined;
  if (script.trim()) {
    try {
      lines = parseOwnScript(script);
    } catch (e) {
      return { error: (e as Error).message, values };
    }
  }
  const lang = parseLanguage(language), len = parseLength(length), how = parseKind(kind), story = uri ? parseUri(uri) : null,
    frame = parseRatio(ratio);
  const problem = !topic && !lines ? 'Write a topic first.'
    : topic.length > 300 ? tooLong('The topic', 300)
    : !ENGINES.some(e => e.value === engine) ? 'Pick a style.'
    : !lang ? 'Pick the voiceover language.'
    : !len && !lines ? LENGTH_PROBLEM
    : !how ? 'Pick one story or episodes.'
    : uri && !story ? 'Pick the kind of story from the list.'
    : !frame ? 'Pick the frame: 9:16, 16:9 or 4:5.'
    : voice.length > 100 ? tooLong('The voice name', 100)
    : null;
  if (problem) return { error: problem, values };
  const song = story === 'drama' ? parseKanta(kanta) : { kanta: null };
  if ('error' in song) return { error: song.error, values };
  const supabase = await createClient();
  const { id, error } = await queueReel(supabase, { topic: topic || scriptTopic(lines!), engine: engine as Engine, language: lang!,
    voice, notes, length: len ?? undefined, kind: how!, uri: story, script: lines, kanta: song.kanta, ratio: frame! });
  if (error) return { error, values };
  redirect(`/reels/${id}`);
}

// Puts a new reel in line for the PC (lib/reel.ts queuedReel: no background music, and an owner's
// script marked as theirs). Episode 1 of a story told in episodes is named by its own id, so that id is made here.
async function queueReel(supabase: Awaited<ReturnType<typeof createClient>>, r: Omit<QueueReel, 'id'>) {
  const id = crypto.randomUUID();
  const { error } = await supabase.from('reels').insert(queuedReel({ ...r, id }));
  return { id, error: error?.message ?? null };
}

// The owner closed tonight's report: it stops popping up (it stays on the reports page).
export async function closeReport(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from('reports').update({ seen_at: new Date().toISOString() }).eq('id', id).is('seen_at', null);
  if (error) return { error: error.message };
  refresh();
  return null;
}

// The newest report the owner hasn't closed yet, for the pop-up watcher on an open page.
export async function newestUnseenReport(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from('reports').select('id').is('seen_at', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data?.id ?? null;
}

// "Gawin ito": makes one of a report's suggested stories, left to Claude to style ("Ikaw na ang bahala") with the
// length and kind the report suggested. The suggestion is read from the report itself, not from the browser.
export async function makeSuggestion(reportId: string, index: number): Promise<FormState> {
  const supabase = await createClient();
  const { data: report } = await supabase.from('reports').select('for_date,suggestions').eq('id', reportId).maybeSingle();
  const s = (report?.suggestions as Suggestion[] | null)?.[index];
  const length = s && parseLength(s.length), kind = s && parseKind(s.kind);
  if (!s || !length || !kind) return { error: 'This suggestion is no longer there. Reload the page.' };
  const { id, error } = await queueReel(supabase, { topic: s.topic.slice(0, 300), engine: 'auto', language: 'tagalog',
    voice: process.env.NEXT_PUBLIC_DEFAULT_VOICE ?? '', notes: `Mula sa report ng ${report!.for_date}: ${s.why}`, length, kind });
  if (error) return { error };
  await supabase.from('reports').update({ seen_at: new Date().toISOString() }).eq('id', reportId).is('seen_at', null);
  redirect(`/reels/${id}`);
}

// The next episode of a story told in episodes, made with the same style, language, voice and frame, and like every new reel
// with no background music (newReel), whatever the episode before had. Its length is
// picked again (30-45 s unless the owner picks longer: on the page, minute-long episodes lost most viewers). The worker
// writes its script from the scripts the owner approved for the episodes before it. Each number exists once per story
// (a unique index), so a double tap makes one episode. A Drama's next episode gets the song picked for it (kanta), if any.
export async function nextEpisode(id: string, notes: string, length: string, kanta = ''): Promise<FormState> {
  const note = String(notes ?? '').trim();
  const len = parseLength(String(length ?? ''));
  if (!len) return { error: LENGTH_PROBLEM };
  const supabase = await createClient();
  const { data: reel, error: readError } = await supabase.from('reels')
    .select('topic,title,engine,language,voice,length,series,episode,script,status,folder,kanta,ratio,uri').eq('id', id).maybeSingle();
  if (readError) return { error: readError.message };
  if (!reel) return { error: 'This reel no longer exists.' };
  if (!canContinue(reel)) return { error: 'Approve this episode\'s script first.' };
  const song = reel.uri === 'drama' ? parseKanta(String(kanta ?? '')) : { kanta: null };
  if ('error' in song) return { error: song.error };
  const episode = reel.episode + 1;
  const { data, error } = await supabase.from('reels').insert(newReel({
    topic: String(reel.title ?? reel.topic).slice(0, 300), title: reel.title, engine: reel.engine, language: reel.language,
    voice: reel.voice, length: len, notes: note, series: reel.series, episode, folder: reel.folder,
    ...(reel.uri ? { uri: reel.uri } : {}),
    ...(song.kanta ? { kanta: song.kanta } : {}),
    ...(reel.ratio && reel.ratio !== '9:16' ? { ratio: reel.ratio } : {}),
  })).select('id').single();
  if (error) return { error: error.code === '23505' ? `Episode ${episode} is already made. Open it from the episode list.` : error.message };
  redirect(`/reels/${data.id}`);
}

// Only a script that is still waiting for approval can be approved, so a double tap starts one video, not two.
// The owner may change the style Claude picked (or their own) here, before the video is made. An owner's own script
// is as long as they wrote it, so the line counts of a length don't apply to it.
export async function approveReel(id: string, script: string[], hookIndex: number, style: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: reel } = await supabase.from('reels').select('length,own_script').eq('id', id).maybeSingle();
  if (!reel) return { error: 'This reel no longer exists.' };
  let lines: string[];
  try {
    lines = cleanScript(Array.isArray(script) ? script.map(String) : [], reel.length, { own: !!reel.own_script });
  } catch (e) {
    return { error: (e as Error).message };
  }
  const engine = parseStyle(String(style));
  if (!engine) return { error: 'Pick a style.' };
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
  // No word limit of its own (it was 2,000 characters until 2026-12-21; the owner asked for none): only the Script box's
  // bound, about 25 pages, so a request always fits what one form can send.
  if (note.length > SCRIPT_MAX) return { error: tooLong('The feedback', SCRIPT_MAX) };
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels').update({ status: 'revise', feedback: note, error: null })
    .eq('id', id).eq('status', 'script_ready').select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This script was already sent. Reload the page.' };
  refresh();
  return null;
}

// A reel tried again no longer shows where it stopped (failed_step): the PC starts it again from retryStatus.
export async function retryReel(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: reel } = await supabase.from('reels').select('script,feedback,own_script,hook_index').eq('id', id).maybeSingle();
  if (!reel) return { error: 'This reel no longer exists.' };
  const { data, error } = await supabase.from('reels').update({ status: retryStatus(reel), error: null, failed_step: null })
    .eq('id', id).eq('status', 'failed').select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This reel is not failed any more. Reload the page.' };
  refresh();
  return null;
}

const BUSY: Status[] = ['scripting', 'rendering'];

// The files go first: once the row is gone, storage no longer lets the owner delete them. Everything in the reel's
// folder goes, so a video uploaded in pieces leaves none of them behind. From the reel's own page it goes back to the
// list; with `stay` (the list's cards) it reloads the list where it is, in its folder or search.
export async function deleteReel(id: string, stay = false): Promise<FormState> {
  const leave = () => { if (!stay) redirect('/'); refresh(); return null; };
  const supabase = await createClient();
  const { data: reel } = await supabase.from('reels').select('status').eq('id', id).maybeSingle();
  if (!reel) return leave();
  if (!canDelete(reel.status)) return { error: 'Your PC is working on this reel. Delete it when it is done or failed.' };
  const bucket = supabase.storage.from('reels');
  const { data: listed, error: listError } = await bucket.list(id, { limit: 1000 });
  if (listError) return { error: `Could not delete the files: ${listError.message}` };
  const { error: filesError } = await bucket.remove(reelFiles(id, (listed ?? []).map(f => f.name)));
  if (filesError) return { error: `Could not delete the files: ${filesError.message}` };
  const { error } = await supabase.from('reels').delete().eq('id', id).not('status', 'in', `(${BUSY.join(',')})`);
  if (error) return { error: error.message };
  return leave();
}

// Folders. Row-level security keeps each owner to their own, and the database refuses two folders with the same name
// (any case) in the same place, and a reel or a folder in another owner's folder.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nameProblem = `Write the folder name (1 to ${FOLDER_NAME_MAX} characters).`;
const sameName = 'May folder na na ganyan ang pangalan dito.';

// A new folder inside `parent` (empty: at the top). The list stays where it is and shows the new folder.
export async function createFolder(_: FormState, form: FormData): Promise<FormState> {
  const name = folderName(text(form, 'name')), parent = text(form, 'parent') || null;
  if (!name) return { error: nameProblem, values: { name: text(form, 'name') } };
  if (parent !== null && !UUID.test(parent)) return { error: 'This folder no longer exists. Reload the page.' };
  const supabase = await createClient();
  const { error } = await supabase.from('folders').insert({ name, parent });
  if (error) {
    return { error: error.code === '23505' ? sameName : error.code === '23503' ? 'This folder no longer exists. Reload the page.' : error.message,
      values: { name } };
  }
  refresh();
  return { ok: 'Created.' };
}

export async function renameFolder(id: string, _: FormState, form: FormData): Promise<FormState> {
  const name = folderName(text(form, 'name'));
  if (!name) return { error: nameProblem, values: { name: text(form, 'name') } };
  const supabase = await createClient();
  const { data, error } = await supabase.from('folders').update({ name }).eq('id', id).select('id');
  if (error) return { error: error.code === '23505' ? sameName : error.message, values: { name } };
  if (!data.length) return { error: 'This folder no longer exists. Reload the page.' };
  refresh();
  return { ok: 'Renamed.' };
}

// The folder's colour and icon, from the lists in lib/folderStyle.ts ('' is the default for either).
export async function styleFolder(id: string, _: FormState, form: FormData): Promise<FormState> {
  if (!UUID.test(String(id))) return { error: 'This folder no longer exists. Reload the page.' };
  const kulay = parseKulay(text(form, 'kulay')), icon = parseIcon(text(form, 'icon'));
  if (kulay === undefined || icon === undefined) return { error: 'Pumili ng kulay at icon mula sa listahan.' };
  const supabase = await createClient();
  const { data, error } = await supabase.from('folders').update({ kulay, icon }).eq('id', id).select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'This folder no longer exists. Reload the page.' };
  refresh();
  return { ok: 'Saved.' };
}

// The thumbnail's look, from the lists in lib/thumbnail.ts: the PC draws every new reel's thumbnail with it.
export async function saveThumbLook(_: FormState, form: FormData): Promise<FormState> {
  const row = parseThumbLook({ logo: form.get('logo'), kulay: text(form, 'kulay'), font: text(form, 'font'), puwesto: text(form, 'puwesto') });
  if (!row) return { error: 'Pumili mula sa mga pagpipilian.' };
  const supabase = await createClient();
  const { error } = await supabase.from('studio_settings').upsert(row, { onConflict: 'owner' });
  if (error) return { error: 'Hindi na-save. Subukan ulit.' };
  refresh();
  return { ok: 'Na-save. Ganito na ang thumbnail ng mga susunod na video.' };
}

// What is inside moves up to the folder it was in (supabase/migrations/20261211040000_nested_folders.sql).
export async function deleteFolder(id: string): Promise<FormState> {
  if (!UUID.test(String(id))) return { error: 'This folder no longer exists. Reload the page.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('delete_folder', { target: id });
  if (error) return { error: error.message };
  refresh();
  return null;
}

// Puts a reel in a folder, or in none when `folder` is null.
export async function moveReel(id: string, folder: string | null): Promise<FormState> {
  if (folder !== null && !UUID.test(String(folder))) return { error: 'Pick a folder.' };
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels').update({ folder }).eq('id', id).select('id');
  if (error) return { error: error.code === '23503' ? 'That folder no longer exists. Reload the page.' : error.message };
  if (!data.length) return { error: 'This reel no longer exists. Reload the page.' };
  refresh();
  return null;
}
