import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KEY, checkKey, runEleven } from '../lib/eleven.mjs';

const GOOD = `sk_${'a'.repeat(48)}`, OTHER = `sk_${'b'.repeat(48)}`;
const NOW = Date.parse('2026-12-21T08:00:00Z');
const at = ms => new Date(ms).toISOString();
const answer = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });

test('checking a key: the plan and the characters used; a wrong key is refused; no internet is not a refusal', async () => {
  const seen = [];
  const get = async (url, init) => {
    seen.push([url, init.headers['xi-api-key']]);
    return { ok: true, status: 200, json: async () => ({ tier: 'starter', character_count: 1200, character_limit: 30000 }) };
  };
  assert.deepEqual(await checkKey(GOOD, { get, base: 'https://x' }), { ok: true, tier: 'starter', used: 1200, limit: 30000 });
  assert.deepEqual(seen, [['https://x/v1/user/subscription', GOOD]]);
  const wrong = await checkKey(GOOD, { get: answer(401, { detail: { status: 'invalid_api_key', message: 'Invalid API key' } }) });
  assert.equal(wrong.ok, false);
  assert.match(wrong.error, /Hindi tinanggap/);
  assert.deepEqual(await checkKey(GOOD, { get: answer(401, { detail: { status: 'missing_permissions', message: 'needs user_read' } }) }),
    { ok: true, tier: null, used: null, limit: null }, 'a key limited to text to speech still reads lines');
  assert.match((await checkKey(GOOD, { get: answer(500, {}) })).error, /HTTP 500/);
  assert.deepEqual(await checkKey(GOOD, { get: async () => { throw new TypeError('fetch failed'); } }), { offline: true });
});

function fakeStore(inbox = []) {
  const s = {
    inbox, published: [], cleared: [],
    async elevenlabsInbox() { return s.inbox.map(r => ({ ...r })); },
    async clearElevenlabsInbox(ids) { s.cleared.push(...ids); s.inbox = s.inbox.filter(r => !ids.includes(r.id)); },
    async publishElevenlabs(status) { s.published.push(status); },
  };
  return s;
}

function setup(inbox, { envText = 'SUPABASE_URL=https://db\nOWNER_ID=me\n', env = {}, check } = {}) {
  const envFile = join(mkdtempSync(join(tmpdir(), 'kb-eleven-')), '.env');
  writeFileSync(envFile, envText);
  const lines = [], checked = [];
  const deps = {
    store: fakeStore(inbox), envFile, env, log: l => lines.push(l),
    checkKey: async key => { checked.push(key); return check ? check(key) : { ok: true, tier: 'free', used: 10, limit: 10000 }; },
  };
  return { deps, envFile, lines, checked };
}

test('a key from the Settings page goes into worker/.env and the environment, checked, and leaves the database', async () => {
  const { deps, envFile, lines } = setup([{ id: 'a', api_key: OTHER }, { id: 'b', api_key: GOOD }]);
  await runEleven(deps, NOW);
  assert.equal(readFileSync(envFile, 'utf8'), `SUPABASE_URL=https://db\nOWNER_ID=me\n${KEY}=${GOOD}\n`, 'the newest key; the other lines kept');
  assert.equal(deps.env[KEY], GOOD, 'every render after this has it');
  assert.deepEqual(deps.store.cleared, ['a', 'b'], 'no key is left in the database');
  assert.deepEqual(deps.store.published, [{ on: true, tier: 'free', used: 10, limit: 10000, error: null, checked_at: at(NOW) }]);
  assert.ok(!lines.join('\n').includes(GOOD) && !lines.join('\n').includes(OTHER), 'a key is never logged');
});

test('a refused key is not saved and the card says why; a key in use before it stays in use', async () => {
  const refuse = () => ({ ok: false, error: 'Hindi tinanggap ng ElevenLabs ang key.' });
  const first = setup([{ id: 'a', api_key: OTHER }], { check: refuse });
  await runEleven(first.deps, NOW);
  assert.ok(!readFileSync(first.envFile, 'utf8').includes(KEY));
  assert.equal(first.deps.env[KEY], undefined);
  assert.deepEqual(first.deps.store.cleared, ['a']);
  assert.deepEqual(first.deps.store.published, [{ on: false, tier: null, used: null, limit: null, error: 'Hindi tinanggap ng ElevenLabs ang key.', checked_at: at(NOW) }]);

  const kept = setup([{ id: 'b', api_key: OTHER }], { envText: `${KEY}=${GOOD}\n`, env: { [KEY]: GOOD }, check: refuse });
  await runEleven(kept.deps, NOW);
  assert.equal(readFileSync(kept.envFile, 'utf8'), `${KEY}=${GOOD}\n`);
  assert.equal(kept.deps.env[KEY], GOOD);
  assert.equal(kept.deps.store.published[0].on, true);
  assert.match(kept.deps.store.published[0].error, /Ginagamit pa rin ang dating key/);
});

test('no internet: the key waits in the database and is checked on a later pass', async () => {
  let online = false;
  const { deps, envFile } = setup([{ id: 'a', api_key: GOOD }],
    { check: () => (online ? { ok: true, tier: 'free', used: 0, limit: 10000 } : { offline: true }) });
  await runEleven(deps, NOW);
  assert.deepEqual(deps.store.cleared, []);
  assert.deepEqual(deps.store.published, []);
  assert.ok(!readFileSync(envFile, 'utf8').includes(KEY));
  online = true;
  await runEleven(deps, NOW + 20_000);
  assert.equal(deps.env[KEY], GOOD);
  assert.deepEqual(deps.store.cleared, ['a']);
});

test('"Alisin": the key leaves worker/.env and the environment, and the characters go back to the PC\'s voices', async () => {
  const { deps, envFile, checked } = setup([{ id: 'a', api_key: '' }], { envText: `OWNER_ID=me\n${KEY}=${GOOD}\n`, env: { [KEY]: GOOD } });
  await runEleven(deps, NOW);
  assert.equal(readFileSync(envFile, 'utf8'), `OWNER_ID=me\n${KEY}=\n`);
  assert.equal(deps.env[KEY], undefined);
  assert.deepEqual(checked, [], 'nothing to ask ElevenLabs');
  assert.deepEqual(deps.store.published, [{ on: false, tier: null, used: null, limit: null, error: null, checked_at: at(NOW) }]);
});

test('something that is not a key (a space, a new line) is refused and never written to .env', async () => {
  const { deps, envFile, checked } = setup([{ id: 'a', api_key: `${GOOD}\nOWNER_ID=someone` }]);
  await runEleven(deps, NOW);
  assert.ok(!readFileSync(envFile, 'utf8').includes(KEY));
  assert.deepEqual(checked, []);
  assert.deepEqual(deps.store.cleared, ['a']);
  assert.match(deps.store.published[0].error, /Hindi mukhang API key/);
});

test('the plan\'s numbers are checked again every hour; with no key the card says off', async () => {
  const on = setup([], { env: { [KEY]: GOOD } });
  await runEleven(on.deps, NOW);
  await runEleven(on.deps, NOW + 20_000);
  assert.deepEqual(on.checked, [GOOD], 'once, then not before the hour');
  await runEleven(on.deps, NOW + 3_600_000);
  assert.deepEqual(on.checked, [GOOD, GOOD]);
  assert.equal(on.deps.store.published.length, 2);

  const off = setup([]);
  await runEleven(off.deps, NOW);
  assert.deepEqual(off.checked, []);
  assert.deepEqual(off.deps.store.published, [{ on: false, tier: null, used: null, limit: null, error: null, checked_at: at(NOW) }]);
});

test('a key written into worker/.env by hand is used without a restart, and one taken out there stops', async () => {
  const { deps, checked } = setup([], { envText: `OWNER_ID=me\n${KEY}=${GOOD}\n` });
  await runEleven(deps, NOW);
  assert.equal(deps.env[KEY], GOOD, 'the running worker has it, so the next render does');
  assert.deepEqual(checked, [GOOD], 'checked at once, not an hour later');
  assert.equal(deps.store.published.at(-1).on, true);

  writeFileSync(deps.envFile, `OWNER_ID=me\n${KEY}=\n`);
  await runEleven(deps, NOW + 20_000);
  assert.equal(deps.env[KEY], undefined);
  assert.equal(deps.store.published.at(-1).on, false);

  writeFileSync(deps.envFile, `OWNER_ID=me\n${KEY}=not a key\n`);
  await runEleven(deps, NOW + 40_000);
  assert.equal(deps.env[KEY], undefined, 'a line that is not a key is left alone');
});
