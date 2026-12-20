// Row-level security for the Code page, against the real Supabase project, once
// supabase/migrations/20261217000000_code_runs.sql is applied.
//   node --env-file=.env --test test/code-rls.integration.test.mjs
// Creates two throwaway users (A and B) and deletes them afterwards, with their pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: SECRET } = process.env;
const skip = !URL || !SECRET ? 'SUPABASE_URL / SUPABASE_SECRET_KEY not set' : false;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
let admin, publishable, A, B;
const uploaded = [];

async function makeUser(tag) {
  const email = `code-${tag}-${randomBytes(4).toString('hex')}@example.com`;
  const password = randomBytes(18).toString('base64url');
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  const client = createClient(URL, publishable, opts);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
  return { id: data.user.id, client };
}

before(async () => {
  if (skip) return;
  admin = createClient(URL, SECRET, opts);
  publishable = readFileSync(new globalThis.URL('../../web/.env.local', import.meta.url), 'utf8')
    .match(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)/)[1].trim();
  A = await makeUser('a');
  B = await makeUser('b');
});

after(async () => {
  if (skip) return;
  if (uploaded.length) await admin.storage.from('reels').remove(uploaded);
  for (const u of [A, B]) if (u) await admin.auth.admin.deleteUser(u.id);    // cascades to their messages and steps
});

const send = (user, fields = {}) => {
  const id = randomUUID();
  return user.client.from('code_runs').insert({ id, thread: id, prompt: 'Gawing asul ang button', ...fields }).select('*').single();
};

test('a message is its owner\'s: it waits for the PC, and another user can\'t see it or its steps', { skip }, async () => {
  const made = await send(A);
  assert.ifError(made.error);
  assert.equal(made.data.owner, A.id);
  assert.equal(made.data.status, 'queued');
  assert.ifError((await admin.from('code_events').insert({ run: made.data.id, kind: 'tool', body: 'Read(web/app/page.tsx)' })).error);
  assert.equal((await A.client.from('code_events').select('body').eq('run', made.data.id)).data.length, 1);
  assert.equal((await B.client.from('code_runs').select('id').eq('id', made.data.id)).data.length, 0);
  assert.equal((await B.client.from('code_events').select('id').eq('run', made.data.id)).data.length, 0);
  const anon = createClient(URL, publishable, opts);
  assert.equal((await anon.from('code_runs').select('id').eq('id', made.data.id)).data?.length ?? 0, 0);
});

test('the website may only send a message and ask to stop it: what the PC reports is the PC\'s alone', { skip }, async () => {
  assert.ok((await send(A, { status: 'done' })).error, 'a message can\'t be sent as done');
  assert.ok((await send(A, { owner: B.id })).error, 'nor under someone else\'s name');
  const made = await send(A);
  assert.ifError(made.error);
  const id = made.data.id;
  assert.ifError((await send(A, { kind: 'app' })).error, 'a web app conversation can be started');
  assert.ok((await send(A, { kind: 'other' })).error, 'only the two kinds');
  assert.ok((await send(A, { app_zip: `code/${A.id}/apps/${randomUUID()}.zip` })).error, 'the ZIP is the PC\'s to name');
  assert.ifError((await send(A, { files: [`code/${A.id}/files/${randomUUID()}/video.mp4`] })).error, 'a message names its files');
  assert.ok((await send(A, { reply_files: [`code/${A.id}/out/${randomUUID()}/x.zip`] })).error, "what Claude sends is the PC's to name");
  assert.ok((await send(A, { files_removed_at: new Date().toISOString() })).error, 'and so is the cleanup');
  assert.ok((await send(A, { files: Array.from({ length: 11 }, () => `code/${A.id}/files/${randomUUID()}/a.png`) })).error, 'at most ten files');
  for (const fields of [{ status: 'running' }, { commit_sha: 'abc' }, { reply: 'x' }, { prompt: 'iba' }, { live_at: new Date().toISOString() },
    { kind: 'app' }, { app_zip: `code/${A.id}/apps/${randomUUID()}.zip` }, { files: [] }, { reply_files: [] }]) {
    assert.ok((await A.client.from('code_runs').update(fields).eq('id', id)).error, JSON.stringify(fields));
  }
  assert.ifError((await A.client.from('code_runs').update({ stop_requested_at: new Date().toISOString() }).eq('id', id)).error);
  await B.client.from('code_runs').update({ stop_requested_at: null }).eq('id', id);
  assert.ok((await admin.from('code_runs').select('stop_requested_at').eq('id', id).single()).data.stop_requested_at,
    'another user can\'t undo the stop');
  assert.ok((await A.client.from('code_events').insert({ run: id, kind: 'note', body: 'fake' })).error, 'steps come only from the PC');
  await A.client.from('code_runs').delete().eq('id', id);
  assert.equal((await admin.from('code_runs').select('id').eq('id', id)).data.length, 1, 'a message stays');
});

test("a file goes up by a signed link only into the owner's own code folder", { skip }, async () => {
  const mine = `code/${A.id}/files/${randomUUID()}/video.mp4`;
  const link = await A.client.storage.from('reels').createSignedUploadUrl(mine);
  assert.ifError(link.error);
  const put = await fetch(link.data.signedUrl, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: JPG });
  assert.ok(put.ok, `the phone's upload: HTTP ${put.status}`);
  uploaded.push(mine);
  assert.equal((await A.client.storage.from('reels').info(mine)).data?.size, JPG.length);
  assert.ok((await B.client.storage.from('reels').info(mine)).error, "another user can't see it");
  assert.ok((await A.client.storage.from('reels').createSignedUploadUrl(`code/${B.id}/files/${randomUUID()}/x.mp4`)).error,
    "no link into someone else's folder");
});

test('pictures go only in the owner\'s own code folder, and only they can see them', { skip }, async () => {
  const mine = `code/${A.id}/${randomUUID()}.jpg`;
  assert.ifError((await A.client.storage.from('reels').upload(mine, JPG, { contentType: 'image/jpeg' })).error);
  uploaded.push(mine);
  const theirs = `code/${B.id}/${randomUUID()}.jpg`;
  assert.ok((await A.client.storage.from('reels').upload(theirs, JPG, { contentType: 'image/jpeg' })).error);
  uploaded.push(theirs);
  assert.ok((await A.client.storage.from('reels').upload(`${randomUUID()}/reel.mp4`, JPG, { contentType: 'video/mp4' })).error,
    'nothing outside the code folder');
  assert.ok(!(await A.client.storage.from('reels').download(mine)).error);
  assert.ok((await B.client.storage.from('reels').download(mine)).error);
  assert.ok(!(await admin.storage.from('reels').download(mine)).error, 'the worker reads it with the secret key');
  await B.client.storage.from('reels').remove([mine]);
  assert.ok(!(await A.client.storage.from('reels').download(mine)).error, 'another user can\'t delete it');
  assert.ifError((await A.client.storage.from('reels').remove([mine])).error);
  assert.ok((await admin.storage.from('reels').download(mine)).error, 'the owner can take it back out');
});
