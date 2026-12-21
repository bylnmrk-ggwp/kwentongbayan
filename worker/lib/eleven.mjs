// ElevenLabs for the reels' voices. The owner pastes their ElevenLabs API key on the website (Settings →
// ElevenLabs); it waits in elevenlabs_inbox, which the website can add to but never read back, and this chore (in the
// worker's chores, every 20 s) takes it: it asks ElevenLabs whether the key works, writes it into worker/.env as
// ELEVENLABS_API_KEY and into the worker's own environment (so every render after it has the key, without a restart),
// and takes it out of the database. "Alisin" sends an empty key, which takes it out of worker/.env. The plan and the
// characters used this month go to worker_status.elevenlabs for the Settings card, checked again every hour. A key
// written into worker/.env by hand (or taken out there) is used from the next pass too, without a restart.
// With the key set, voicebox_tts.py reads a Tagalog reel's grown-up characters ([lolo], [ginoo], …) with ElevenLabs'
// default voices (the narrator, [lola], [babae] and the children stay on the PC), and the whole reel with the PC's own
// voices whenever ElevenLabs can't.
// A key is never logged or shown again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { setEnv } from './env.mjs';

export const KEY = 'ELEVENLABS_API_KEY';
const API = 'https://api.elevenlabs.io';
const HOUR = 3_600_000;
// What an ElevenLabs key looks like (sk_ and 48 letters now, 32 before): letters, digits, _ and -, nothing that could
// break a line of .env. The same as web/lib/eleven.ts parseElevenKey.
const KEY_FORMAT = /^[A-Za-z0-9_-]{20,200}$/;
const num = v => (Number.isSafeInteger(v) && v >= 0 ? v : null);

// Whether ElevenLabs takes the key, and the plan's numbers: { ok, tier, used, limit }, { ok: false, error } when it
// refuses, or { offline: true } without the internet. A key limited to text to speech can't read the plan, but still
// reads lines: ok, without numbers.
export async function checkKey(key, { get = fetch, base = API } = {}) {
  let res;
  try {
    res = await get(`${base}/v1/user/subscription`, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20_000) });
  } catch {
    return { offline: true };
  }
  const body = await res.json().catch(() => ({}));
  if (res.ok) return { ok: true, tier: typeof body.tier === 'string' && body.tier ? body.tier : null, used: num(body.character_count), limit: num(body.character_limit) };
  const why = body?.detail?.status;
  if (why === 'missing_permissions') return { ok: true, tier: null, used: null, limit: null };
  if (res.status === 401 || why === 'invalid_api_key') return { ok: false, error: 'Hindi tinanggap ng ElevenLabs ang key. Kopyahin ulit ang buong key at i-save.' };
  return { ok: false, error: `Hindi masuri ng ElevenLabs ang key ngayon (HTTP ${res.status}). Subukan ulit mamaya.` };
}

const readEnv = file => (existsSync(file) ? readFileSync(file, 'utf8') : '');
// The key worker/.env holds now: a key, '' when its line is there but empty or not a key, undefined without a line.
const keyInFile = file => {
  const m = readEnv(file).match(new RegExp(`^${KEY}=(.*)$`, 'm'));
  if (!m) return undefined;
  const v = m[1].trim().replace(/^(['"])(.*)\1$/, '$2');
  return KEY_FORMAT.test(v) ? v : '';
};
const off = { on: false, tier: null, used: null, limit: null, error: null };

// One pass (cleanup.mjs runChores): a key from the website first, else the hourly check of the key in use.
export async function runEleven(deps, now = Date.now()) {
  const { store, envFile, env, log } = deps;
  const check = deps.checkKey ?? checkKey;
  const publish = status => store.publishElevenlabs({ ...off, ...status, checked_at: new Date(now).toISOString() });
  const inbox = await store.elevenlabsInbox();
  if (inbox.length) {
    const ids = inbox.map(r => r.id);
    const key = String(inbox.at(-1).api_key ?? '');
    const before = env[KEY];
    if (!key) {                                         // "Alisin"
      writeFileSync(envFile, setEnv(readEnv(envFile), { [KEY]: '' }));
      delete env[KEY];
      await store.clearElevenlabsInbox(ids);
      await publish(off);
      deps.elevenAt = now;
      log?.('elevenlabs: the key was taken out; the reels use the PC\'s voices again');
      return;
    }
    if (!KEY_FORMAT.test(key)) {
      await store.clearElevenlabsInbox(ids);
      await publish({ on: !!before, error: 'Hindi mukhang API key ng ElevenLabs ang na-save. Kopyahin ulit ang buong key.' });
      return;
    }
    const r = await check(key);
    if (r.offline) return;                              // waits in the database for the internet
    if (!r.ok) {
      await store.clearElevenlabsInbox(ids);
      await publish(before ? { on: true, error: `${r.error} Ginagamit pa rin ang dating key.` } : { error: r.error });
      log?.('elevenlabs: a new key was refused');
      return;
    }
    writeFileSync(envFile, setEnv(readEnv(envFile), { [KEY]: key }));     // saved on the PC before it leaves the database
    env[KEY] = key;
    await store.clearElevenlabsInbox(ids);
    await publish({ on: true, tier: r.tier, used: r.used, limit: r.limit });
    deps.elevenAt = now;
    log?.(`elevenlabs: a new key is in use${r.tier ? ` (plan ${r.tier})` : ''}; the reels read with ElevenLabs' default voices`);
    return;
  }
  // worker/.env changed by hand since the worker started: its key is used (or none) and checked at once.
  const inFile = keyInFile(envFile);
  if (inFile !== undefined && inFile !== (env[KEY] ?? '')) {
    if (inFile) env[KEY] = inFile;
    else delete env[KEY];
    deps.elevenAt = null;
    log?.(inFile ? 'elevenlabs: worker/.env has a new key; the reels read with ElevenLabs\' default voices' : 'elevenlabs: worker/.env has no key now');
  }
  if (deps.elevenAt != null && now - deps.elevenAt < HOUR) return;
  deps.elevenAt = now;
  const key = env[KEY];
  if (!key) return publish(off);
  const r = await check(key);
  if (r.offline) return;
  await publish(r.ok ? { on: true, tier: r.tier, used: r.used, limit: r.limit } : { on: true, error: r.error });
}
