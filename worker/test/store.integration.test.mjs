// supabaseStore against the real project (service role).  node --env-file=.env --test test/store.integration.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';
import { supabaseStore } from '../lib/store.mjs';

const { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: SECRET } = process.env;
const skip = !URL || !SECRET ? 'SUPABASE_URL / SUPABASE_SECRET_KEY not set' : false;
let admin, store, user, stranger;

before(async () => {
  if (skip) return;
  admin = createClient(URL, SECRET, { auth: { persistSession: false } });
  const make = async () => {
    const { data, error } = await admin.auth.admin.createUser({ email: `store-${randomBytes(4).toString('hex')}@example.com`, email_confirm: true });
    assert.ifError(error);
    return data.user;
  };
  [user, stranger] = [await make(), await make()];
  // The store only ever touches its owner's reels, so the owner's real reels are safe while this runs.
  store = supabaseStore(admin, { owner: user.id });
});

after(async () => { for (const u of [user, stranger]) if (u) await admin.auth.admin.deleteUser(u.id); });

const insert = async (status, owner = user.id) => (await admin.from('reels').insert({ owner, topic: 't', status }).select().single()).data;

test('supabaseStore refuses to start without an owner', { skip }, () => {
  assert.throws(() => supabaseStore(admin, {}), { message: /owner/ });
});

test("claim never takes another account's reel", { skip }, async () => {
  const theirs = await insert('queued', stranger.id);
  assert.equal(await store.claim(['queued', 'revise'], 'scripting'), null);
  assert.equal((await admin.from('reels').select('status').eq('id', theirs.id).single()).data.status, 'queued');
});

test("recover leaves another account's reels alone", { skip }, async () => {
  const theirs = await insert('scripting', stranger.id);
  await store.recover();
  assert.equal((await admin.from('reels').select('status').eq('id', theirs.id).single()).data.status, 'scripting');
  await admin.from('reels').update({ status: 'failed' }).eq('id', theirs.id);
});

test('the database stamps the heartbeat with its own clock, whatever the PC clock says', { skip }, async () => {
  await admin.from('worker_status').update({ seen_at: '2030-01-01T00:00:00Z' }).eq('id', 1);
  const seen = Date.parse((await admin.from('worker_status').select('seen_at').single()).data.seen_at);
  assert.ok(Math.abs(seen - Date.now()) < 60_000, `seen_at ${new Date(seen).toISOString()} is not the database's now()`);
});

test('claim hands a job to exactly one taker', { skip }, async () => {
  const r = await insert('queued');
  const [a, b] = await Promise.all([store.claim(['queued', 'revise'], 'scripting'), store.claim(['queued', 'revise'], 'scripting')]);
  assert.equal([a, b].filter(Boolean).length, 1);
  assert.equal((a ?? b).id, r.id);
  assert.equal((a ?? b).status, 'scripting');
  assert.equal(await store.claim(['queued', 'revise'], 'scripting'), null);
});

test('recover puts interrupted jobs back in line', { skip }, async () => {
  const s = await insert('scripting'), r = await insert('rendering');
  assert.ok(await store.recover() >= 2);
  const rows = (await admin.from('reels').select('id,status').in('id', [s.id, r.id])).data;
  assert.equal(rows.find(x => x.id === s.id).status, 'queued');
  assert.equal(rows.find(x => x.id === r.id).status, 'approved');
});

test('update, heartbeat and upload reach Supabase', { skip }, async () => {
  const r = await insert('queued');
  await store.update(r.id, { status: 'failed', error: 'x' });
  assert.equal((await admin.from('reels').select('status').eq('id', r.id).single()).data.status, 'failed');

  const before = Date.now();
  await store.heartbeat();
  const seen = Date.parse((await admin.from('worker_status').select('seen_at').single()).data.seen_at);
  assert.ok(seen >= before - 5000, 'heartbeat is recent');

  const f = join(mkdtempSync(join(tmpdir(), 'kb-up-')), 'post.md');
  writeFileSync(f, '# post');
  await store.upload(`${r.id}/post.md`, f, 'text/markdown');
  await store.upload(`${r.id}/post.md`, f, 'text/markdown');   // re-upload on a retry overwrites
  const list = (await admin.storage.from('reels').list(r.id)).data;
  assert.deepEqual(list.map(o => o.name), ['post.md']);
  await admin.storage.from('reels').remove([`${r.id}/post.md`]);
});
