// Row-level security for phone notifications, the storage cleanup and the thumbnail look, against the real Supabase
// project, once supabase/migrations/20261216100000_push_notifications.sql, 20261216110000_video_cleanup.sql and
// 20261220010000_thumbnail_look.sql are applied.
//   node --env-file=.env --test test/phone-rls.integration.test.mjs
// Creates two throwaway users (A and B) and deletes them afterwards.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: SECRET } = process.env;
const skip = !URL || !SECRET ? 'SUPABASE_URL / SUPABASE_SECRET_KEY not set' : false;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let admin, publishable, A, B;

async function makeUser(tag) {
  const email = `push-${tag}-${randomBytes(4).toString('hex')}@example.com`;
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
  for (const u of [A, B]) if (u) await admin.auth.admin.deleteUser(u.id);    // cascades to their rows
});

const sub = n => ({ endpoint: `https://fcm.googleapis.com/fcm/send/rls-${n}-${randomBytes(4).toString('hex')}`, p256dh: 'BKey', auth: 'auth' });

test("a phone's subscription is its owner's: another user can't read, delete or test it", { skip }, async () => {
  const mine = sub(1);
  const made = await A.client.from('push_subscriptions').insert(mine).select('owner,endpoint').single();
  assert.ifError(made.error);
  assert.equal(made.data.owner, A.id);
  assert.equal((await B.client.from('push_subscriptions').select('*').eq('endpoint', mine.endpoint)).data.length, 0);
  await B.client.from('push_subscriptions').delete().eq('endpoint', mine.endpoint);
  await B.client.from('push_subscriptions').update({ test_requested_at: new Date().toISOString() }).eq('endpoint', mine.endpoint);
  const still = await admin.from('push_subscriptions').select('test_requested_at').eq('endpoint', mine.endpoint).single();
  assert.equal(still.data.test_requested_at, null);
  // B can't put a subscription under A's name either.
  assert.ok((await B.client.from('push_subscriptions').insert({ ...sub(2), owner: A.id })).error);
});

test('the owner may ask for a test and delete a phone, but not change its address or keys', { skip }, async () => {
  const mine = sub(3);
  assert.ifError((await A.client.from('push_subscriptions').insert(mine)).error);
  assert.ifError((await A.client.from('push_subscriptions').update({ test_requested_at: new Date().toISOString() }).eq('endpoint', mine.endpoint)).error);
  assert.ok((await A.client.from('push_subscriptions').update({ endpoint: 'https://evil.example/x' }).eq('endpoint', mine.endpoint)).error);
  assert.ok((await A.client.from('push_subscriptions').insert({ ...sub(4), endpoint: 'http://not-https.example/' })).error);
  const del = await A.client.from('push_subscriptions').delete().eq('endpoint', mine.endpoint).select();
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
});

test('an ElevenLabs key (20261221000000) can be sent but never read back, and only the PC sees it', { skip }, async () => {
  const key = `sk_${randomBytes(24).toString('hex')}`;
  assert.ifError((await A.client.from('elevenlabs_inbox').insert({ api_key: key })).error);
  assert.ifError((await A.client.from('elevenlabs_inbox').insert({ api_key: '' })).error, 'an empty key is "Alisin"');
  assert.ok((await A.client.from('elevenlabs_inbox').select('api_key')).error, 'the owner can never read a key back');
  assert.ok((await B.client.from('elevenlabs_inbox').select('api_key')).error);
  assert.ok((await A.client.from('elevenlabs_inbox').insert({ api_key: `${key}\nOWNER_ID=x` })).error, 'nothing that could break worker/.env');
  assert.ok((await A.client.from('elevenlabs_inbox').insert({ api_key: key, owner: B.id })).error, 'not in someone else\'s name');
  const rows = (await admin.from('elevenlabs_inbox').select('id,owner,api_key').eq('owner', A.id)).data;
  assert.deepEqual(rows.map(r => r.api_key), [key, '']);
  await admin.from('elevenlabs_inbox').delete().eq('owner', A.id);
  assert.ok((await A.client.from('worker_status').select('elevenlabs').maybeSingle()).error === null, 'the card reads what the PC says');
});

test('the anonymous role sees no subscriptions or settings', { skip }, async () => {
  const anon = createClient(URL, publishable, opts);
  assert.equal(((await anon.from('push_subscriptions').select('*')).data ?? []).length, 0);
  assert.equal(((await anon.from('studio_settings').select('*')).data ?? []).length, 0);
});

test("settings are the owner's own: one row, upserted, 1 to 7 days; another user can't read or change it", { skip }, async () => {
  const set = await A.client.from('studio_settings').upsert({ keep_video_days: 3 }, { onConflict: 'owner' }).select().single();
  assert.ifError(set.error);
  assert.equal(set.data.owner, A.id);
  assert.equal(set.data.keep_video_days, 3);
  assert.equal((await B.client.from('studio_settings').select('*').eq('owner', A.id)).data.length, 0);
  await B.client.from('studio_settings').update({ keep_video_days: 1 }).eq('owner', A.id);
  assert.equal((await admin.from('studio_settings').select('keep_video_days').eq('owner', A.id).single()).data.keep_video_days, 3);
  for (const bad of [0, 8, 14]) {
    assert.equal((await A.client.from('studio_settings').upsert({ keep_video_days: bad }, { onConflict: 'owner' })).error?.code, '23514', String(bad));
  }
  // "Huwag burahin" is gone (migration 20261216120000): the PC is where the videos live.
  assert.equal((await A.client.from('studio_settings').upsert({ keep_video_days: null }, { onConflict: 'owner' })).error?.code, '23502');
});

test("the thumbnail look (20261220010000) is the owner's own: logo on by default, plain words only, and kept apart from the days", { skip }, async () => {
  const fresh = await B.client.from('studio_settings').upsert({ thumb_kulay: 'puti' }, { onConflict: 'owner' }).select().single();
  assert.ifError(fresh.error);
  assert.equal(fresh.data.thumb_logo, true, 'the logo is on until the owner turns it off');
  assert.equal(fresh.data.keep_video_days, 1, 'a look saved first leaves the days at their default');
  const look = { thumb_logo: false, thumb_kulay: 'pula', thumb_font: 'makapal', thumb_puwesto: 'gitna' };
  assert.ifError((await A.client.from('studio_settings').upsert({ keep_video_days: 3 }, { onConflict: 'owner' })).error);
  assert.ifError((await A.client.from('studio_settings').upsert(look, { onConflict: 'owner' })).error);
  const row = (await admin.from('studio_settings').select('*').eq('owner', A.id).single()).data;
  assert.deepEqual([row.thumb_logo, row.thumb_kulay, row.thumb_font, row.thumb_puwesto, row.keep_video_days], [false, 'pula', 'makapal', 'gitna', 3]);
  await B.client.from('studio_settings').update({ thumb_logo: true }).eq('owner', A.id);
  assert.equal((await admin.from('studio_settings').select('thumb_logo').eq('owner', A.id).single()).data.thumb_logo, false, "B can't change A's");
  for (const bad of [{ thumb_kulay: 'Pula' }, { thumb_font: 'a b' }, { thumb_puwesto: 'x'.repeat(21) }]) {
    assert.equal((await A.client.from('studio_settings').upsert(bad, { onConflict: 'owner' })).error?.code, '23514', JSON.stringify(bad));
  }
  assert.equal((await A.client.from('studio_settings').upsert({ thumb_logo: null }, { onConflict: 'owner' })).error?.code, '23502');
});

test('cloud_videos (the budget) is for the worker only; the meter can read the PC folder numbers', { skip }, async () => {
  const worker = await admin.rpc('cloud_videos');
  assert.ifError(worker.error);
  assert.ok(Array.isArray(worker.data));
  assert.ok((await A.client.rpc('cloud_videos')).error, 'a signed-in user must not call cloud_videos');
  assert.ok((await createClient(URL, publishable, opts).rpc('cloud_videos')).error, 'nor anon');
  const pc = await A.client.from('worker_status').select('pc_folder,pc_videos,pc_bytes,pc_free,cloud_budget').single();
  assert.ifError(pc.error);
});

test('storage_used counts the bucket for a signed-in user, and nothing for anyone else', { skip }, async () => {
  const used = await A.client.rpc('storage_used');
  assert.ifError(used.error);
  assert.ok(Number.isInteger(Number(used.data)) && Number(used.data) >= 0, String(used.data));
  const anon = await createClient(URL, publishable, opts).rpc('storage_used');
  assert.ok(anon.error, 'anon must not call storage_used');
});

test('the website may mark a reel downloaded and ask for its video back', { skip }, async () => {
  const reel = await A.client.from('reels').insert({ topic: 't', engine: 'stick-figure', voice: 'v' }).select('id').single();
  assert.ifError(reel.error);
  const now = new Date().toISOString();
  const upd = await A.client.from('reels').update({ downloaded_at: now, restore_requested_at: now }).eq('id', reel.data.id)
    .select('downloaded_at,restore_requested_at').single();
  assert.ifError(upd.error);
  assert.ok(upd.data.downloaded_at && upd.data.restore_requested_at);
  assert.equal((await B.client.from('reels').update({ downloaded_at: now }).eq('id', reel.data.id).select()).data.length, 0);
});
