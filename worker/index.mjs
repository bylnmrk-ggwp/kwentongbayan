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
import { videoFolder } from './lib/pcfolder.mjs';
import { budgetBytes, cloudGuard, formatBytes } from './lib/room.mjs';
import { codeHome, goLive, isOffline, runCode, sh } from './lib/code.mjs';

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
// The PC is where the videos live (lib/pcfolder.mjs): every finished reel is copied to this folder, VIDEO_FOLDER or
// "Kwentong Bayan Videos" in the project folder. The cloud keeps at most CLOUD_VIDEO_BUDGET_MB of video (lib/room.mjs).
// The render and the chores share one guard, so only one of them changes the bucket at a time.
const videoDir = videoFolder(process.env, root);
const budget = budgetBytes(process.env.CLOUD_VIDEO_BUDGET_MB);
const guard = cloudGuard();
const deps = { store, claude, media, root, log, listen: url => listen(url, { root }), readPage: page, videoDir, budget, guard };

try {
  await singleInstance();
} catch (e) {
  log(`not started: ${e.message}`);
  process.exit(1);    // the logon task retries every minute, so it takes over once the other worker stops
}
log(`worker started in ${root}${page ? '' : ' (no Facebook page connected: no nightly report)'}`);
log(`videos are copied to ${videoDir}; the cloud keeps at most ${formatBytes(budget)} of video`);
if (push.note) log(push.note);
const recovered = await store.recover();
if (recovered) log(`put ${recovered} interrupted reel(s) back in line`);
const stranded = await store.recoverCode();
if (stranded) log(`code: put ${stranded} interrupted message(s) back in line`);
// The website subscribes phones with this key (null: none set, so it offers no notifications).
await store.publishPushKey(push.publicKey).catch(e => log('push key not published:', e.message));

if (process.argv.includes('--once')) {
  log(`once: ${await tick(deps)}`);
  process.exit(0);
}

// The website shows "PC online" while this beats; a render can take most of an hour, so it runs on its own timer.
setInterval(() => store.heartbeat().catch(e => log('heartbeat failed:', e.message)), 30_000);

// Small jobs that must not wait for a render, on their own timer too (lib/cleanup.mjs runChores): a test notification
// asked for on the website, a video the owner asked to have back ("Kunin mula sa PC"), copying finished reels into the
// PC's video folder (on the first pass, every one not there yet), the hourly cleanup of the cloud (the Code page's
// files too, 3 days after their message), and the folder's numbers for the website.
// An ElevenLabs key saved on the Settings page goes into this worker's .env and environment (lib/eleven.mjs).
const envFile = fileURLToPath(new URL('.env', import.meta.url));
const choreDeps = { store, media, root, log, push, videoDir, budget, guard, owner: OWNER_ID, envFile, env: process.env };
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

// The Code page (lib/code.mjs): the owner's changes to the repo, one message at a time, in their own copy of the repo,
// beside the reels. Once one is pushed, the PC's own folder takes it between reels (below).
const codeDeps = {
  store, sh, root, log, owner: OWNER_ID, home: codeHome(), notifyCode: push.notifyCode,
  claude: (prompt, opts) => runClaude(prompt, { ...opts, stage: 'code' }),
};
// A push the PC's folder had not taken before the worker stopped (a restart, a power cut) is taken now.
codeDeps.pendingLive = await store.codeNotLive().catch(() => false);
let coding = false, codeOffline = false;
setInterval(async () => {
  if (coding) return;
  coding = true;
  try {
    await runCode(codeDeps);
    codeOffline = false;
  } catch (e) {
    // No internet: said once, not every 10 seconds; the next message is taken once it is back.
    if (!codeOffline) log('code:', e.message);
    codeOffline = isOffline(e.message);
  } finally {
    coding = false;
  }
}, 10_000);

// The PC's own folder takes what the Code page pushed while no reel is being made; new worker code needs a fresh
// worker, so this one stops once nothing else runs, and the logon task's watchdog starts the new one within 5 minutes.
let restartDue = false;
async function takePushedCode() {
  if (codeDeps.pendingLive && !coding) {
    coding = true;    // no message starts while the folder moves: both would run git in it
    try {
      restartDue = (await goLive(codeDeps)).restart || restartDue;
    } finally {
      coding = false;
    }
  }
  if (restartDue && !coding && !choring) {
    log('the worker\'s code changed: stopping so the logon task starts the new one');
    process.exit(3);
  }
}

for (;;) {
  try {
    const did = await tick(deps);
    if (did === 'idle') {
      await takePushedCode();
      await sleep(15_000);
    } else log(`${did} job finished`);
  } catch (e) {
    log('error:', e.message);
    await sleep(15_000);
  }
}
