// supabaseStore against the real project (service role).  node --env-file=.env --test test/store.integration.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';
import { CODE_ATTEMPTS, supabaseStore } from '../lib/store.mjs';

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

test('a byte range uploads only those bytes; files lists a reel folder and remove empties it', { skip }, async () => {
  const r = await insert('rendering');
  const f = join(mkdtempSync(join(tmpdir(), 'kb-up-')), 'upload.mp4');
  writeFileSync(f, '0123456789');
  await store.upload(`${r.id}/reel.mp4.000`, f, 'application/octet-stream', { start: 0, end: 6 });
  await store.upload(`${r.id}/reel.mp4.001`, f, 'application/octet-stream', { start: 6, end: 10 });
  assert.deepEqual((await store.files(r.id)).sort(), ['reel.mp4.000', 'reel.mp4.001']);
  const got = async n => (await (await admin.storage.from('reels').download(`${r.id}/${n}`)).data.text());
  assert.equal(`${await got('reel.mp4.000')}${await got('reel.mp4.001')}`, '0123456789');
  await store.remove([`${r.id}/reel.mp4.000`, `${r.id}/reel.mp4.001`]);
  assert.deepEqual(await store.files(r.id), []);
});

test('the database stamps when each step starts, keeps earlier steps, and clears them with the step', { skip }, async () => {
  const r = await insert('rendering');
  const row = async () => (await admin.from('reels').select('step,step_times').eq('id', r.id).single()).data;
  await store.update(r.id, { step: 'voice', step_times: { voice: '2000-01-01T00:00:00Z' } });   // a PC can't set the times
  const a = await row();
  assert.equal(a.step, 'voice');
  assert.ok(Math.abs(Date.parse(a.step_times.voice) - Date.now()) < 120_000, 'the database clock, not the one sent');
  await store.update(r.id, { step: 'animation' });
  const b = await row();
  assert.deepEqual(Object.keys(b.step_times).sort(), ['animation', 'voice']);
  assert.equal(b.step_times.voice, a.step_times.voice);
  await store.update(r.id, { status: 'done' });            // other updates leave the times alone
  assert.deepEqual((await row()).step_times, b.step_times);
  await store.update(r.id, { step: null });
  assert.deepEqual(await row(), { step: null, step_times: null });
});

test('an unknown step is refused', { skip }, async () => {
  const r = await insert('rendering');
  await assert.rejects(store.update(r.id, { step: 'dancing' }), { message: /violates check constraint/ });
});

test('recover clears the step of a reel it puts back', { skip }, async () => {
  const r = await insert('rendering');
  await store.update(r.id, { step: 'frames' });
  await store.recover();
  assert.deepEqual((await admin.from('reels').select('status,step,step_times').eq('id', r.id).single()).data,
    { status: 'approved', step: null, step_times: null });
});

test('a failed video keeps the step it stopped on, until the reel is taken again or put back in line', { skip }, async () => {
  const row = async id => (await admin.from('reels').select('status,step,failed_step').eq('id', id).single()).data;
  const r = await insert('rendering');
  await store.update(r.id, { step: 'frames' });
  await store.update(r.id, { status: 'failed', step: null, failed_step: 'frames' });
  assert.deepEqual(await row(r.id), { status: 'failed', step: null, failed_step: 'frames' });
  await admin.from('reels').update({ status: 'approved' }).eq('id', r.id);
  // Older approved reels of this test user (put back by the recover tests) are taken first.
  for (let i = 0; i < 20 && (await store.claim(['approved'], 'rendering'))?.id !== r.id; i++);
  assert.equal((await row(r.id)).failed_step, null, 'claim clears it');
  await store.update(r.id, { failed_step: 'upload' });
  await store.recover();
  assert.deepEqual(await row(r.id), { status: 'approved', step: null, failed_step: null });
  await assert.rejects(store.update(r.id, { failed_step: 'dancing' }), { message: /violates check constraint/ });
});

test("pastStories lists the owner's other reels, newest first, by the story Claude chose or the topic, without failed ones", { skip }, async () => {
  const add = async (o, owner = user.id) => (await admin.from('reels').insert({ owner, ...o }).select().single()).data;
  const a = await add({ topic: 'Alamat ng Pinya', status: 'done', created_at: '2026-12-01T00:00:00Z' });
  await add({ topic: 'gumawa ka ng reel', title: 'Ang Nuno sa Punso', engine: 'stick-figure', status: 'script_ready', created_at: '2026-12-02T00:00:00Z' });
  await add({ topic: 'Hindi natapos', status: 'failed', created_at: '2026-12-03T00:00:00Z' });
  await add({ topic: 'Sa ibang account', status: 'done' }, stranger.id);
  const now = await add({ topic: 'bahala ka na', engine: 'auto', status: 'scripting', created_at: '2026-12-04T00:00:00Z' });
  const past = await store.pastStories(now.id);
  // earlier tests in this file leave reels of their own, so look only at this test's
  assert.deepEqual(past.filter(s => ['Ang Nuno sa Punso', 'Alamat ng Pinya'].includes(s)), ['Ang Nuno sa Punso', 'Alamat ng Pinya']);
  assert.ok(!past.includes('bahala ka na') && !past.includes('Hindi natapos') && !past.includes('Sa ibang account'));
  assert.ok(a);
});

test('a reel stays "auto" only until its script is written, and a chosen title is short', { skip }, async () => {
  const r = (await admin.from('reels').insert({ owner: user.id, topic: 'bahala ka na', engine: 'auto' }).select().single()).data;
  assert.equal(r.engine, 'auto');
  await assert.rejects(store.update(r.id, { status: 'script_ready' }), { message: /violates check constraint/ });
  await assert.rejects(store.update(r.id, { status: 'script_ready', engine: 'stick-figure', title: 'x'.repeat(121) }), { message: /violates check constraint/ });
  await store.update(r.id, { status: 'script_ready', engine: 'stick-figure', title: 'Ang Nuno sa Punso' });
  const after = (await admin.from('reels').select('engine,title,status').eq('id', r.id).single()).data;
  assert.deepEqual(after, { engine: 'stick-figure', title: 'Ang Nuno sa Punso', status: 'script_ready' });
});

test("saveStats keeps one snapshot per call, latestStatsAt finds the newest, and old rows drop their reels", { skip }, async () => {
  assert.equal(await store.latestStatsAt(), null);
  const old = new Date(Date.now() - 3 * 86_400_000).toISOString();
  await admin.from('page_stats').insert({ owner: user.id, taken_at: old, followers: 20, plays: 100, reels: [{ id: 'x' }] });
  await admin.from('page_stats').insert({ owner: stranger.id, taken_at: old, followers: 1, plays: 1, reels: [{ id: 'y' }] });
  await store.saveStats({ followers: 24, plays: 20400, reels: [{ id: '1', plays: 10348 }] });
  const mine = (await admin.from('page_stats').select('taken_at,followers,plays,reels').eq('owner', user.id).order('taken_at')).data;
  assert.equal(mine.length, 2);
  assert.deepEqual([mine[0].followers, mine[0].plays, mine[0].reels], [20, 100, null], 'the old row keeps its totals only');
  assert.deepEqual([mine[1].followers, mine[1].plays, mine[1].reels], [24, 20400, [{ id: '1', plays: 10348 }]]);
  assert.equal(await store.latestStatsAt(), mine[1].taken_at);
  const theirs = (await admin.from('page_stats').select('reels').eq('owner', stranger.id).single()).data;
  assert.deepEqual(theirs.reels, [{ id: 'y' }], "another account's rows are left alone");
});

// --- The Code page (lib/code.mjs) ---

const codeRun = async (owner, fields = {}) => {
  const id = (await import('node:crypto')).randomUUID();
  const { data, error } = await admin.from('code_runs').insert({ id, owner, thread: fields.thread ?? id, prompt: 'p', ...fields }).select().single();
  assert.ifError(error);
  return data;
};

test('the Code page: messages are claimed once, oldest first, and only the owner\'s', { skip }, async () => {
  await codeRun(stranger.id);
  const first = await codeRun(user.id);
  const second = await codeRun(user.id);
  const got = await store.claimCode();
  assert.equal(got.id, first.id);
  assert.equal(got.status, 'running');
  assert.equal(got.attempts, 1, 'each take counts');
  assert.ok(got.started_at);
  assert.equal((await store.claimCode()).id, second.id);
  assert.equal(await store.claimCode(), null, 'the stranger\'s message is never taken');
});

test('the Code page: steps, a stop, the session a reply carries on, and what a restart leaves', { skip }, async () => {
  const a = await codeRun(user.id, { status: 'done', session_id: 's-a' });
  const b = await codeRun(user.id, { thread: a.thread, status: 'running' });
  assert.equal(await store.codeSession(b), 's-a');
  assert.equal(await store.codeSession(a), null, 'nothing before the first message');
  await store.addCodeSteps(b.id, [{ kind: 'tool', body: 'Read(x)' }, { kind: 'text', body: 'ok' }]);
  assert.deepEqual((await admin.from('code_events').select('kind,body').eq('run', b.id).order('id')).data.map(s => s.body), ['Read(x)', 'ok']);
  assert.equal(await store.codeStopAsked(b.id), false);
  await admin.from('code_runs').update({ stop_requested_at: new Date().toISOString() }).eq('id', b.id);
  assert.equal(await store.codeStopAsked(b.id), true);
  const theirs = await codeRun(stranger.id, { status: 'running' });
  // What a restart does with each message the PC was on: back in line, or ended as it stands.
  const cut = await codeRun(user.id, { status: 'running', attempts: 1, session_id: 's-cut' });
  const pushed = await codeRun(user.id, { status: 'running', attempts: 1, commit_sha: 'abc1234', live_at: new Date().toISOString() });
  const worn = await codeRun(user.id, { status: 'running', attempts: CODE_ATTEMPTS });
  assert.ok(await store.recoverCode() >= 1);
  const statusOf = async run => (await admin.from('code_runs').select('status, error, session_id').eq('id', run.id).single()).data;
  assert.equal((await statusOf(b)).status, 'stopped', 'Ihinto was pressed');
  assert.deepEqual(await statusOf(cut), { status: 'queued', error: null, session_id: 's-cut' }, 'back in line, its session kept');
  assert.equal((await statusOf(pushed)).status, 'done', 'already on main');
  assert.equal((await statusOf(worn)).status, 'failed');
  assert.match((await statusOf(worn)).error, /3 beses/);
  assert.equal((await statusOf(theirs)).status, 'running', "another account's message is left alone");
  let again;
  while ((again = await store.claimCode()) && again.id !== cut.id);
  assert.equal(again?.attempts, 2, 'taken again, and counted');
});

test('the Code page: a push waits for the PC\'s folder until it is marked live', { skip }, async () => {
  assert.equal(await store.codeNotLive(), false);
  const pushed = await codeRun(user.id, { status: 'done', commit_sha: 'abc1234' });
  await codeRun(stranger.id, { status: 'done', commit_sha: 'def5678' });
  assert.equal(await store.codeNotLive(), true);
  await store.markCodeLive(new Date().toISOString());
  assert.equal(await store.codeNotLive(), false);
  assert.ok((await admin.from('code_runs').select('live_at').eq('id', pushed.id).single()).data.live_at);
});

test('the Code page: a picture comes down as bytes', { skip }, async () => {
  const path = `code/${user.id}/${(await import('node:crypto')).randomUUID()}.jpg`;
  assert.ifError((await admin.storage.from('reels').upload(path, Buffer.from([0xff, 0xd8, 0xff]), { contentType: 'image/jpeg' })).error);
  try {
    assert.deepEqual([...await store.download(path)], [0xff, 0xd8, 0xff]);
  } finally { await admin.storage.from('reels').remove([path]); }
});
