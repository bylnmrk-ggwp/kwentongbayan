// The Kwentong Bayan worker: takes reels queued on the website and makes them on this PC.
//   node --env-file=.env index.mjs            keep working (start.cmd and the logon task run this)
//   node --env-file=.env index.mjs --once     do one job, or nothing, and exit
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { supabaseStore } from './lib/store.mjs';
import { tick } from './lib/stages.mjs';
import { runClaude } from './lib/claude.mjs';
import * as media from './lib/media.mjs';
import { singleInstance } from './lib/lock.mjs';
import { listen } from './lib/listen.mjs';
import { readPage } from './lib/facebook.mjs';
import { pushSetup, withNotify } from './lib/notify.mjs';
import { runChores } from './lib/cleanup.mjs';

const { SUPABASE_URL, SUPABASE_SECRET_KEY, OWNER_ID, FB_PAGE_ID, FB_PAGE_TOKEN } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !OWNER_ID) {
  console.error('worker/.env needs SUPABASE_URL, SUPABASE_SECRET_KEY and OWNER_ID (the owner account\'s user id)');
  process.exit(1);
}
const root = process.env.PROJECT_ROOT || fileURLToPath(new URL('..', import.meta.url));
const LOG = fileURLToPath(new URL('worker.log', import.meta.url));
const log = (...parts) => {
  const line = `${new Date().toISOString()} ${parts.join(' ')}\n`;
  process.stdout.write(line);
  appendFileSync(LOG, line);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const cloud = supabaseStore(createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } }), { owner: OWNER_ID });
// Phone notifications (lib/notify.mjs): the VAPID keys in .env, or none and no pushes. Every save that moves a reel to
// script_ready, done or failed then tells the owner's phones.
const push = await pushSetup(process.env, { store: cloud, log });
const store = withNotify(cloud, push.notify);
const claude = async (prompt, { stage, timeoutMs }) => {
  log(`claude: ${stage} started`);
  const res = await runClaude(prompt, { cwd: root, stage, timeoutMs });
  log(`claude: exited with code ${res.code}`);
  return res;
};
// The nightly page report runs only once the owner has connected the page (docs/facebook-page-token.md).
const page = FB_PAGE_ID && FB_PAGE_TOKEN ? () => readPage({ pageId: FB_PAGE_ID, token: FB_PAGE_TOKEN }) : null;
const deps = { store, claude, media, root, log, listen: url => listen(url, { root }), readPage: page };

try {
  await singleInstance();
} catch (e) {
  log(`not started: ${e.message}`);
  process.exit(1);    // the logon task retries every minute, so it takes over once the other worker stops
}
log(`worker started in ${root}${page ? '' : ' (no Facebook page connected: no nightly report)'}`);
if (push.note) log(push.note);
const recovered = await store.recover();
if (recovered) log(`put ${recovered} interrupted reel(s) back in line`);
// The website subscribes phones with this key (null: none set, so it offers no notifications).
await store.publishPushKey(push.publicKey).catch(e => log('push key not published:', e.message));

if (process.argv.includes('--once')) {
  log(`once: ${await tick(deps)}`);
  process.exit(0);
}

// The website shows "PC online" while this beats; a render can take most of an hour, so it runs on its own timer.
setInterval(() => store.heartbeat().catch(e => log('heartbeat failed:', e.message)), 30_000);

// Small jobs that must not wait for a render, on their own timer too (lib/cleanup.mjs runChores): a test notification
// asked for on the website, a video the owner asked to have back, and the hourly cleanup of downloaded videos.
const choreDeps = { store, media, root, log, push };
let choring = false;
setInterval(async () => {
  if (choring) return;
  choring = true;
  try {
    await runChores(choreDeps);
  } finally {
    choring = false;
  }
}, 20_000);

for (;;) {
  try {
    const did = await tick(deps);
    if (did === 'idle') await sleep(15_000);
    else log(`${did} job finished`);
  } catch (e) {
    log('error:', e.message);
    await sleep(15_000);
  }
}
