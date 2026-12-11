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

// Folders (supabase/migrations/20261211030000_reel_folders.sql).
test("folders are the owner's own: another user can't see, rename, delete or fill one", { skip }, async () => {
  const made = await A.client.from('folders').insert({ name: 'Mga Aswang' }).select().single();
  assert.ifError(made.error);
  const folder = made.data;
  assert.equal(folder.owner, A.id);

  const read = await B.client.from('folders').select('*').eq('id', folder.id);
  assert.ifError(read.error);
  assert.equal(read.data.length, 0);
  const rename = await B.client.from('folders').update({ name: 'hacked' }).eq('id', folder.id).select();
  assert.ifError(rename.error);
  assert.equal(rename.data.length, 0);
  const del = await B.client.from('folders').delete().eq('id', folder.id).select();
  assert.ifError(del.error);
  assert.equal(del.data.length, 0);

  // B knows the folder's id but still can't put B's own reel in it.
  const bReel = await B.client.from('reels').insert({ topic: 'b', engine: 'stick-figure', voice: 'v' }).select('id').single();
  assert.ifError(bReel.error);
  const sneak = await B.client.from('reels').update({ folder: folder.id }).eq('id', bReel.data.id);
  assert.equal(sneak.error?.code, '23503');   // foreign_key_violation

  // The owner can't hand the folder to someone else: only its name changes.
  const steal = await A.client.from('folders').update({ owner: B.id }).eq('id', folder.id);
  assert.ok(steal.error, 'changing the owner must be refused');

  const still = await admin.from('folders').select('name,owner').eq('id', folder.id).single();
  assert.deepEqual(still.data, { name: 'Mga Aswang', owner: A.id });
});

test('a second folder with the same name, in any case, is refused', { skip }, async () => {
  const first = await A.client.from('folders').insert({ name: 'Alamat' });
  assert.ifError(first.error);
  const again = await A.client.from('folders').insert({ name: ' alamat ' });
  assert.equal(again.error?.code, '23505');   // unique_violation
  const blank = await A.client.from('folders').insert({ name: '   ' });
  assert.equal(blank.error?.code, '23514');   // check_violation
});

test('deleting a folder keeps its reels, now in no folder', { skip }, async () => {
  const folder = await A.client.from('folders').insert({ name: 'Buburahin' }).select('id').single();
  assert.ifError(folder.error);
  const move = await A.client.from('reels').update({ folder: folder.data.id }).eq('id', reel.id).select('folder').single();
  assert.ifError(move.error);
  assert.equal(move.data.folder, folder.data.id);

  const del = await A.client.from('folders').delete().eq('id', folder.data.id).select();
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
  const after = await admin.from('reels').select('id,owner,folder').eq('id', reel.id).single();
  assert.deepEqual(after.data, { id: reel.id, owner: A.id, folder: null });
});

test("an owner reads only their own page stats and can't write any", { skip }, async () => {
  assert.ifError((await admin.from('page_stats').insert({ owner: A.id, followers: 24, plays: 1 })).error);
  assert.equal((await A.client.from('page_stats').select('followers')).data.length, 1);
  assert.equal((await B.client.from('page_stats').select('followers')).data.length, 0);
  assert.ok((await A.client.from('page_stats').insert({ followers: 999 })).error, 'the website may not add numbers');
  await A.client.from('page_stats').update({ followers: 999 }).eq('owner', A.id);
  await A.client.from('page_stats').delete().eq('owner', A.id);
  assert.deepEqual((await admin.from('page_stats').select('followers').eq('owner', A.id)).data, [{ followers: 24 }], 'nor change or delete them');
});

// Folders inside folders (supabase/migrations/20261211040000_nested_folders.sql).
test('a folder can go inside one of your folders, not inside someone else\'s', { skip }, async () => {
  const mito = await A.client.from('folders').insert({ name: 'Mito' }).select('id').single();
  assert.ifError(mito.error);
  const aswang = await A.client.from('folders').insert({ name: 'Aswang', parent: mito.data.id }).select('parent').single();
  assert.ifError(aswang.error);
  assert.equal(aswang.data.parent, mito.data.id);
  const sneak = await B.client.from('folders').insert({ name: 'sneak', parent: mito.data.id });
  assert.equal(sneak.error?.code, '23503');   // foreign_key_violation
  // A folder's place is set when it is made: the website can't move it afterwards.
  const move = await A.client.from('folders').update({ parent: null }).eq('id', mito.data.id);
  assert.ok(move.error, 'changing the parent must be refused');
});

test('names are unique per place: the same name is fine in another folder, not twice in one', { skip }, async () => {
  const a = await A.client.from('folders').insert({ name: 'Lugar A' }).select('id').single();
  const b = await A.client.from('folders').insert({ name: 'Lugar B' }).select('id').single();
  assert.ifError(a.error); assert.ifError(b.error);
  assert.ifError((await A.client.from('folders').insert({ name: 'Episode 1', parent: a.data.id })).error);
  assert.ifError((await A.client.from('folders').insert({ name: 'Episode 1', parent: b.data.id })).error);
  const again = await A.client.from('folders').insert({ name: 'episode 1', parent: a.data.id });
  assert.equal(again.error?.code, '23505');
});

test('delete_folder moves the reels and folders inside up a level, and only for the owner', { skip }, async () => {
  const top = await A.client.from('folders').insert({ name: 'Taas' }).select('id').single();
  const mid = await A.client.from('folders').insert({ name: 'Gitna', parent: top.data.id }).select('id').single();
  const low = await A.client.from('folders').insert({ name: 'Baba', parent: mid.data.id }).select('id').single();
  assert.ifError(low.error);
  assert.ifError((await A.client.from('reels').update({ folder: mid.data.id }).eq('id', reel.id)).error);

  // B can't delete it: nothing happens.
  assert.ifError((await B.client.rpc('delete_folder', { target: mid.data.id })).error);
  assert.equal((await admin.from('folders').select('id').eq('id', mid.data.id)).data.length, 1);

  assert.ifError((await A.client.rpc('delete_folder', { target: mid.data.id })).error);
  assert.equal((await admin.from('folders').select('id').eq('id', mid.data.id)).data.length, 0);
  assert.equal((await admin.from('reels').select('folder').eq('id', reel.id).single()).data.folder, top.data.id, 'the reel moved up');
  assert.equal((await admin.from('folders').select('parent').eq('id', low.data.id).single()).data.parent, top.data.id, 'the folder moved up');

  // The anonymous role can't call it at all.
  const anon = await createClient(URL, publishable, opts).rpc('delete_folder', { target: top.data.id });
  assert.ok(anon.error, 'anon must not run delete_folder');
});
