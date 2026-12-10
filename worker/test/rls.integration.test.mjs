// Row-level security and storage policies, against the real Supabase project.
//   node --env-file=.env --test test/rls.integration.test.mjs
// Creates two throwaway users (A owns a reel, B must not see it) and deletes them afterwards.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: SECRET } = process.env;
const skip = !URL || !SECRET ? 'SUPABASE_URL / SUPABASE_SECRET_KEY not set' : false;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let admin, publishable, A, B, reel;

async function makeUser(tag) {
  const email = `rls-${tag}-${randomBytes(4).toString('hex')}@example.com`;
  const password = randomBytes(18).toString('base64url');
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  const client = createClient(URL, publishable, opts);
  const signIn = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signIn.error);
  return { id: data.user.id, client };
}

before(async () => {
  if (skip) return;
  admin = createClient(URL, SECRET, opts);
  publishable = (await import('node:fs')).readFileSync(new globalThis.URL('../../web/.env.local', import.meta.url), 'utf8')
    .match(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)/)[1].trim();
  A = await makeUser('a');
  B = await makeUser('b');
});

after(async () => {
  if (skip) return;
  if (reel) await admin.storage.from('reels').remove([`${reel.id}/post.md`]);
  for (const u of [A, B]) if (u) await admin.auth.admin.deleteUser(u.id);   // cascades to their reels
});

test('a new reel belongs to its creator and starts queued', { skip }, async () => {
  const { data, error } = await A.client.from('reels').insert({ topic: 't', engine: 'stick-figure', voice: 'v' }).select().single();
  assert.ifError(error);
  reel = data;
  assert.equal(data.status, 'queued');
  assert.equal(data.owner, A.id);
});

test('another user can neither read nor change it', { skip }, async () => {
  const read = await B.client.from('reels').select('*').eq('id', reel.id);
  assert.ifError(read.error);
  assert.equal(read.data.length, 0);
  const write = await B.client.from('reels').update({ topic: 'hacked' }).eq('id', reel.id).select();
  assert.ifError(write.error);
  assert.equal(write.data.length, 0);
  const still = await admin.from('reels').select('topic').eq('id', reel.id).single();
  assert.equal(still.data.topic, 't');
});

test("only the owner can read and delete the reel's files", { skip }, async () => {
  const up = await admin.storage.from('reels').upload(`${reel.id}/post.md`, Buffer.from('# post'), { contentType: 'text/markdown' });
  assert.ifError(up.error);
  const b = await B.client.storage.from('reels').createSignedUrl(`${reel.id}/post.md`, 60);
  assert.ok(b.error, 'B must not get a signed URL');
  const a = await A.client.storage.from('reels').createSignedUrl(`${reel.id}/post.md`, 60);
  assert.ifError(a.error);
  const del = await A.client.storage.from('reels').remove([`${reel.id}/post.md`]);
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
});

test('an unknown engine is rejected', { skip }, async () => {
  const { error } = await A.client.from('reels').insert({ topic: 't', engine: 'other', voice: 'v' });
  assert.equal(error?.code, '23514');   // check_violation
});

test('nobody can sign up: the owner is the only account', { skip }, async () => {
  const { data, error } = await createClient(URL, publishable, opts).auth.signUp({
    email: `stranger-${randomBytes(4).toString('hex')}@example.com`, password: randomBytes(18).toString('base64url') });
  assert.ok(error, 'sign-up must be refused');
  assert.equal(data.user, null);
});

test('only signed-in users can see the PC heartbeat', { skip }, async () => {
  const anon = await createClient(URL, publishable, opts).from('worker_status').select('*');
  assert.equal((anon.data ?? []).length, 0);
  const a = await A.client.from('worker_status').select('*');
  assert.ifError(a.error);
  assert.equal(a.data.length, 1);
});
