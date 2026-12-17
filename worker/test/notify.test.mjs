import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { generateVAPIDKeys } from 'web-push';
import { PUSHED, TEST_MESSAGE, codeNotifier, codePushMessage, deliver, notifier, pushMessage, pushSetup, reelName, sendTests, vapidPair, withNotify } from '../lib/notify.mjs';
import { runRenderStage, runScriptStage } from '../lib/stages.mjs';
import { fakeClaude, fakeMedia } from './fakes.mjs';
import { cloudStore, fakeSender, phone } from './fakes-cloud.mjs';

const ID = 'abcdef12-3456-7890-abcd-ef1234567890';
const LINES = Array.from({ length: 8 }, (_, i) => `Pangungusap ${i + 1}.`);
const reelRow = o => ({ id: ID, created_at: '2026-12-10T00:00:00Z', topic: 'Alamat ng Pinya', title: null, engine: 'stick-figure',
  voice: 'Me', notes: '', status: 'scripting', slug: null, script: null, ...o });
let root;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'kb-notify-')); });
const logs = () => { const l = (...p) => l.lines.push(p.join(' ')); l.lines = []; return l; };

test('the three notifications, in Tagalog, each opening its reel', () => {
  const reel = { id: ID, title: 'Ang Aswang sa Ilalim ng Bahay', topic: 'gumawa ka ng nakakatakot' };
  assert.deepEqual(pushMessage('script_ready', reel), { title: 'Kwentong Bayan',
    body: 'Handa na ang script: Ang Aswang sa Ilalim ng Bahay — i-approve mo na', url: `/reels/${ID}`, tag: `reel-${ID}` });
  assert.equal(pushMessage('done', reel).body, 'Tapos na ang video: Ang Aswang sa Ilalim ng Bahay');
  assert.equal(pushMessage('failed', reel).body, 'May problema sa reel: Ang Aswang sa Ilalim ng Bahay');
  assert.deepEqual(PUSHED, ['script_ready', 'done', 'failed']);
  for (const quiet of ['queued', 'scripting', 'revise', 'approved', 'rendering', undefined]) assert.equal(pushMessage(quiet, reel), null, quiet);
});

test('a finished message on the Code page opens its conversation; a stop sends nothing', async () => {
  const run = { id: 'r2', thread: 't1', prompt: '  Gawing   asul ang button\nsa Settings' };
  assert.deepEqual(codePushMessage('done', run), { title: 'Kwentong Bayan', body: 'Tapos na ang code: Gawing asul ang button sa Settings',
    url: '/code/t1', tag: 'code-t1' });
  assert.equal(codePushMessage('failed', run).body, 'Hindi natapos ang code: Gawing asul ang button sa Settings');
  for (const quiet of ['stopped', 'running', 'queued']) assert.equal(codePushMessage(quiet, run), null, quiet);
  const send = fakeSender();
  const notifyCode = codeNotifier({ store: cloudStore([], { subs: [phone('a')] }), send });
  assert.equal(await notifyCode(run, 'done'), 1);
  assert.equal(send.sent[0].message.url, '/code/t1');
  assert.equal(await notifyCode(run, 'stopped'), 0);
});

test("a reel is named by Claude's story, else the owner's topic, with its episode, and a long name is cut", () => {
  assert.equal(reelName({ title: null, topic: '  Alamat   ng Pinya ' }), 'Alamat ng Pinya');
  assert.equal(reelName({ title: 'Ibong Adarna', topic: 'x', episode: 2 }), 'Episode 2: Ibong Adarna');
  const long = reelName({ topic: 'a'.repeat(200) });
  assert.equal(long.length, 80);
  assert.ok(long.endsWith('…'));
  assert.equal(reelName(null), 'ang reel mo');
});

test('a push goes to every phone that turned notifications on', async () => {
  const store = cloudStore([reelRow({ title: 'Alamat ng Pinya' })], { subs: [phone(1), phone(2)] });
  const send = fakeSender();
  const took = await notifier({ store, send })(ID, 'done');
  assert.equal(took, 2);
  assert.deepEqual(send.sent.map(s => s.endpoint), [phone(1).endpoint, phone(2).endpoint]);
  assert.deepEqual(send.sent[0].keys, ['key1', 'auth1']);
  assert.equal(send.sent[0].message.body, 'Tapos na ang video: Alamat ng Pinya');
  assert.equal(send.sent[0].message.url, `/reels/${ID}`);
});

test('a phone that turned notifications off (404 or 410) is dropped; one the service failed for is kept', async () => {
  const store = cloudStore([reelRow()], { subs: [phone(1), phone(2), phone(3), phone(4)] });
  const send = fakeSender({ dead: { [phone(1).endpoint]: 410, [phone(3).endpoint]: 404 }, down: [phone(4).endpoint] });
  const log = logs();
  const took = await notifier({ store, send, log })(ID, 'failed');
  assert.equal(took, 1, 'phone 2 still got it');
  assert.deepEqual(store.dropped, [phone(1).endpoint, phone(3).endpoint]);
  assert.deepEqual(store.subs.map(s => s.endpoint), [phone(2).endpoint, phone(4).endpoint]);
  assert.ok(log.lines.some(l => /HTTP 500/.test(l)), log.lines.join('\n'));
});

test('no phones: nothing is sent; a status that sends none sends none', async () => {
  const send = fakeSender();
  assert.equal(await notifier({ store: cloudStore([reelRow()]), send })(ID, 'done'), 0);
  assert.equal(await notifier({ store: cloudStore([reelRow()], { subs: [phone(1)] }), send })(ID, 'rendering'), 0);
  assert.equal(send.sent.length, 0);
});

test('a push that cannot be sent never throws: the reel goes on', async () => {
  const store = cloudStore([reelRow()]);
  store.pushSubscriptions = async () => { throw new Error('database down'); };
  const log = logs();
  assert.equal(await notifier({ store, send: fakeSender(), log })(ID, 'done'), 0);
  assert.match(log.lines.join('\n'), /push: database down/);
  // A phone that can't be removed is only logged too.
  const s2 = cloudStore([reelRow()], { subs: [phone(1)] });
  s2.dropPushSubscription = async () => { throw new Error('nope'); };
  assert.equal(await deliver({ store: s2, send: fakeSender({ dead: { [phone(1).endpoint]: 410 } }), log }, s2.subs, TEST_MESSAGE), 0);
});

// The real stages, saving through the store that pushes (as index.mjs wires it).
const writeDraft = () => {
  mkdirSync(join(root, 'reels', '_drafts'), { recursive: true });
  writeFileSync(join(root, 'reels', '_drafts', 'alamat-ng-pinya-abcdef.json'),
    JSON.stringify({ hooks: ['h1', 'h2', 'h3'], script: LINES, title: 'Ang Pinya na Maraming Mata' }));
};
const writeRender = () => {
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'alamat-ng-pinya-abcdef.mp4'), 'mp4');
  writeFileSync(join(dir, 'post.md'), '# post');
  writeFileSync(join(dir, 'post.json'), JSON.stringify({ titles: ['a', 'b', 'c'], caption: 'c', hashtags: ['#a', '#b', '#c'],
    cover_time: 1, thumbnail_text: 't' }));
};
const pushing = (rows, subs = [phone(1)]) => {
  const cloud = cloudStore(rows, { subs });
  const send = fakeSender();
  return { cloud, send, store: withNotify(cloud, notifier({ store: cloud, send })) };
};

test('push on each status: a script ready to approve', async () => {
  const { cloud, send, store } = pushing([reelRow()]);
  await runScriptStage(cloud.rows[0], { store, claude: fakeClaude(writeDraft), root, retryMs: [0] });
  assert.equal(cloud.rows[0].status, 'script_ready');
  assert.deepEqual(send.sent.map(s => s.message.body), ['Handa na ang script: Ang Pinya na Maraming Mata — i-approve mo na']);
});

test('push on each status: a video done, and none for the progress steps on the way', async () => {
  const { cloud, send, store } = pushing([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, title: 'Alamat ng Pinya' })]);
  await runRenderStage(cloud.rows[0], { store, claude: fakeClaude(writeRender), media: fakeMedia(), root, retryMs: [0] });
  assert.equal(cloud.rows[0].status, 'done', cloud.rows[0].error);
  assert.deepEqual(send.sent.map(s => s.message.body), ['Tapos na ang video: Alamat ng Pinya']);
});

test('push on each status: a reel that failed, at the script or at the video', async () => {
  const a = pushing([reelRow()]);
  await runScriptStage(a.cloud.rows[0], { store: a.store, claude: fakeClaude(() => {}, { code: 1 }), root, retryMs: [0] });
  assert.equal(a.cloud.rows[0].status, 'failed');
  assert.deepEqual(a.send.sent.map(s => s.message.body), ['May problema sa reel: Alamat ng Pinya']);
  const b = pushing([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(b.cloud.rows[0], { store: b.store, claude: fakeClaude(() => {}), media: fakeMedia(), root, retryMs: [0] });
  assert.equal(b.cloud.rows[0].status, 'failed');
  assert.deepEqual(b.send.sent.map(s => s.message.body), ['May problema sa reel: Alamat ng Pinya']);
});

test('a push goes only once the save has worked, and the rest of the store is the same store', async () => {
  const cloud = cloudStore([reelRow()], { subs: [phone(1)] });
  const send = fakeSender();
  const store = withNotify(cloud, notifier({ store: cloud, send }));
  const update = cloud.update;
  cloud.update = async () => { throw new Error('network down'); };
  await assert.rejects(store.update(ID, { status: 'done' }), /network down/);
  assert.equal(send.sent.length, 0);
  cloud.update = update;
  await store.update(ID, { step: 'voice' });
  await store.update(ID, { status: 'rendering' });
  assert.equal(send.sent.length, 0);
  await store.heartbeat();
  assert.equal(cloud.beats, 1, 'the other methods are the store\'s own');
});

test('no VAPID keys: the worker runs, sends nothing, and says so in one line', async () => {
  for (const env of [{}, { VAPID_PUBLIC_KEY: 'x' }, { VAPID_PRIVATE_KEY: 'y' }]) {
    const push = await pushSetup(env, { store: cloudStore() });
    assert.equal(push.publicKey, null);
    assert.match(push.note, /no VAPID_PUBLIC_KEY \/ VAPID_PRIVATE_KEY in worker\/\.env: no phone notifications/);
    assert.equal(await push.notify(ID, 'done'), 0);
    assert.equal(await push.sendTests(), 0);
  }
});

test('keys that are not a pair are refused before anything is sent', async () => {
  const a = generateVAPIDKeys(), b = generateVAPIDKeys();
  assert.equal(vapidPair(a.publicKey, a.privateKey), true);
  assert.equal(vapidPair(a.publicKey, b.privateKey), false);
  assert.equal(vapidPair('not base64!', a.privateKey), false);
  const push = await pushSetup({ VAPID_PUBLIC_KEY: a.publicKey, VAPID_PRIVATE_KEY: b.privateKey }, { store: cloudStore() });
  assert.equal(push.publicKey, null);
  assert.match(push.note, /not a pair/);
  const bad = await pushSetup({ VAPID_PUBLIC_KEY: a.publicKey, VAPID_PRIVATE_KEY: a.privateKey, VAPID_SUBJECT: 'me@example.com' }, { store: cloudStore() });
  assert.match(bad.note, /VAPID_SUBJECT/);
});

test('with a key pair, pushes are signed with it and sent with web-push', async () => {
  const keys = generateVAPIDKeys();
  const calls = [];
  const webpush = { sendNotification: async (...args) => { calls.push(args); } };
  const store = cloudStore([reelRow({ title: 'Alamat ng Pinya' })], { subs: [phone(1)] });
  const push = await pushSetup({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey }, { store, webpush });
  assert.equal(push.publicKey, keys.publicKey);
  assert.equal(push.note, null);
  assert.equal(await push.notify(ID, 'script_ready'), 1);
  const [sub, payload, options] = calls[0];
  assert.deepEqual(sub, { endpoint: phone(1).endpoint, keys: { p256dh: 'key1', auth: 'auth1' } });
  assert.match(JSON.parse(payload).body, /^Handa na ang script: Alamat ng Pinya/);
  assert.deepEqual(options.vapidDetails, { subject: 'https://kwentongbayan.vercel.app', publicKey: keys.publicKey, privateKey: keys.privateKey });
  assert.ok(options.TTL > 0 && options.timeout > 0);
});

test('"Subukan ang abiso": the test goes to the phone that asked, once; an old request is only cleared', async () => {
  const now = Date.parse('2026-12-16T10:00:00Z');
  const store = cloudStore([], { subs: [
    phone(1, { test_requested_at: '2026-12-16T09:59:40Z' }),
    phone(2),
    phone(3, { test_requested_at: '2026-12-16T08:00:00Z' }),          // asked while the PC was off, 2 hours ago
  ] });
  const send = fakeSender();
  assert.equal(await sendTests({ store, send }, now), 1);
  assert.deepEqual(send.sent.map(s => s.endpoint), [phone(1).endpoint]);
  assert.deepEqual(send.sent[0].message, TEST_MESSAGE);
  assert.deepEqual(store.cleared.sort(), [phone(1).endpoint, phone(3).endpoint].sort());
  assert.equal(await sendTests({ store, send }, now + 20_000), 0, 'not twice');
});

test('scripts/vapid.mjs prints a new key pair as the two lines for worker/.env', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/vapid.mjs', import.meta.url))], { encoding: 'utf8' });
  const m = /^VAPID_PUBLIC_KEY=([A-Za-z0-9_-]+)\r?\nVAPID_PRIVATE_KEY=([A-Za-z0-9_-]+)\r?\n$/.exec(out);
  assert.ok(m, out);
  assert.equal(vapidPair(m[1], m[2]), true);
});
