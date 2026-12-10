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
let admin, store, user;

before(async () => {
  if (skip) return;
  admin = createClient(URL, SECRET, { auth: { persistSession: false } });
  store = supabaseStore(admin);
  // claim and recover act on every reel, so never run this while real reels are waiting or being made
  const busy = (await admin.from('reels').select('id').in('status', ['queued', 'revise', 'scripting', 'approved', 'rendering'])).data;
  assert.equal(busy.length, 0, 'real reels are in progress: run this test when the studio is idle');
  const { data, error } = await admin.auth.admin.createUser({ email: `store-${randomBytes(4).toString('hex')}@example.com`, email_confirm: true });
  assert.ifError(error);
  user = data.user;
});

after(async () => { if (user) await admin.auth.admin.deleteUser(user.id); });

const insert = async status => (await admin.from('reels').insert({ owner: user.id, topic: 't', status }).select().single()).data;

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
