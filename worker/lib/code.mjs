// The studio's Code page, on the PC. The owner types a change on the website (most likely on the phone), with
// screenshots if they like, and Claude Code makes it here and the PC pushes it to main:
//  1. The oldest message waiting (code_runs, status queued) is taken.
//  2. Claude works in its own copy of the repo: a git worktree in %LOCALAPPDATA%\KwentongBayan\code, detached at
//     origin/main, so a reel being made from the PC's own folder is never touched. A new conversation starts from a
//     clean copy of main; a reply in the same conversation keeps what the last message left there (a change whose
//     check failed, say) and carries on Claude's session.
//  3. Claude Code runs there with full rights (lib/claude.mjs, stage code). Each step it takes goes to the website as it
//     happens (code_events), and what it is doing now to the run's activity line: the page shows them live.
//  4. What Claude left uncommitted is committed, the copy is moved on top of the newest main, the checks for what
//     changed run (web: tests and build; worker: tests), a new migration is applied to the database, and the copy is
//     pushed to main; Vercel deploys the website from it. Nothing is pushed when Claude failed or was stopped from the
//     website, a check failed, or a migration would delete or rename something (that one is done at the PC).
//  5. When the PC is free (no reel being made, no code run), its own folder takes the change (git merge --ff-only), so
//     the skills and the worker run the new code; a change to the worker restarts it (index.mjs).
// A conversation started as "Bagong web app" (code_runs.kind 'app') is not a change to the studio: the owner asks for
// the code of a web app of their own. Claude builds it in the conversation's own folder (%LOCALAPPDATA%\KwentongBayan\
// apps\<thread>), outside the repo, and the PC zips that folder to the bucket for the page's download button (packApp,
// below). Nothing is committed or pushed; a reply carries on in the same folder and session.
// Files go both ways. The owner attaches any file to a message (a picture, a video, a ZIP, a document): the phone puts
// it in the bucket (code/<owner>/files/<uuid>/<name>) and the PC fetches it beside the copy for Claude (fetchFiles).
// Claude sends files back by leaving them in its message's outbox, which the PC uploads for the page's download buttons
// (sendOutbox, code/<owner>/out/<message id>/<name>). Three days after a message ends, its files leave the cloud (the
// free plan has 1 GB in all) and stay on the PC (removeOldFiles).
// The PC losing the internet fails nothing: each step that needs it waits and tries again (online, below). A PC that
// stops halfway (a power cut, a restart) puts the message back in line when the worker starts again (store.mjs
// recoverCode), and the message carries on in the same copy and Claude session.
import { exec, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { crc32, deflateRawSync } from 'node:zlib';
import { childEnv } from './claude.mjs';

export const CODE_TIMEOUT_MS = 2 * 3_600_000;   // a big change may take Claude a while
const CHECK_TIMEOUT_MS = 20 * 60_000;
const STEP_MAX = 4000;                           // code_events.body
const FLUSH_MS = 1500;                           // how often the steps go to the website
const SUPABASE_CLI = 'supabase@3.6.0';
const MAX_IMAGES = 4;                            // code_runs.images: screenshots, from before files
const MAX_FILES = 10;                            // code_runs.files: what the owner attached
export const OUT_MAX = 20;                       // code_runs.reply_files: what Claude sends back
export const ZIP_MAX_BYTES = 52_428_800;         // the reels bucket's file_size_limit
const OUT_MAX_BYTES = 100_000_000;               // all of a message's files back, as the owner's (web/lib/code.ts)
export const FILES_KEEP_MS = 3 * 86_400_000;     // a message's files leave the cloud this long after it ends
const STRAY_MS = 86_400_000;                     // a file the phone put up for a message never sent, after this
const LINKED = ['claude-animation-skills', join('voice', '.venv')];

// Where the PC keeps the copy of the repo and the screenshots: out of the repo, so neither is ever committed.
export const codeHome = (env = process.env) => join(env.LOCALAPPDATA || join(homedir(), '.local', 'share'), 'KwentongBayan');

// Runs a program (git) and never throws: { code, out }. npm and npx are .cmd files on Windows, which only a shell
// starts, so they run as a command line; their arguments are always this file's own constant words.
export function sh(cmd, args, { cwd, env = childEnv(), timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  return new Promise(resolve => {
    const done = (err, stdout, stderr) => resolve({
      code: err ? (Number.isInteger(err.code) ? err.code : 1) : 0,
      out: `${stdout ?? ''}${stderr ?? ''}`.trim(),
    });
    const opts = { cwd, env, windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs };
    if (cmd === 'npm' || cmd === 'npx') exec([cmd, ...args].join(' '), opts, done);
    else execFile(cmd, args, opts, done);
  });
}

const tail = (text, n) => String(text ?? '').trim().split(/\r?\n/).slice(-n).join('\n');
const short = (text, n) => {
  const one = String(text ?? '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};
const lines = out => String(out ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);

async function git(deps, cwd, args) {
  const r = await deps.sh('git', args, { cwd });
  if (r.code !== 0) throw new Error(`git ${args[0]}: ${tail(r.out, 4) || `exit ${r.code}`}`);
  return r.out;
}

// --- No internet ---

// GitHub, the npm registry, Supabase or Claude's servers out of reach, as git, npm, the Supabase CLI, supabase-js and
// Claude Code say it. Only that: a failed test, a refused push or a wrong password is a real failure.
const OFFLINE = new RegExp([
  'could not resolve (host|proxy)', "couldn'?t connect to server", 'could not connect to server', 'connection (was )?(reset|refused)',
  'connection timed out', 'operation timed out', 'network is unreachable', 'no route to host', 'temporary failure in name resolution',
  'no such host', 'hostname resolving error', 'i/o timeout', 'ssl_error_syscall', '(recv|send) failure', 'failed to receive handshake',
  'the remote end hung up unexpectedly', 'enotfound', 'eai_again', 'econnreset', 'econnrefused', 'etimedout', 'enetunreach',
  'ehostunreach', 'socket hang up', 'fetch failed', 'getaddrinfo', 'api error[^\\n]*(connection|timed out|timeout|overloaded|\\b5\\d\\d\\b)',
  'unable to connect to api',
].join('|'), 'i');
export const isOffline = text => OFFLINE.test(String(text ?? ''));
// Claude Code's own word that it could not reach Claude's servers. Its answer and the output of the tools it ran may
// name a connection that failed (a local server, a test), which is not the PC's internet.
const CLAUDE_OFFLINE = /api error[^\n]*(connection|timed out|timeout|overloaded|\b5\d\d\b)|unable to connect to api/i;
export const isClaudeOffline = text => CLAUDE_OFFLINE.test(String(text ?? ''));

// 15 s, 30 s, 1 and 2 minutes, then every 5 minutes, for as long as a day.
const OFFLINE_WAITS = [15_000, 30_000, 60_000, 120_000, 300_000];
const OFFLINE_MAX_MS = 24 * 3_600_000;
const inWords = ms => ms < 60_000 ? `${Math.round(ms / 1000)} segundo` : `${Math.round(ms / 60_000)} minuto`;

// Runs `step` (a command's { code, out }, or anything that throws) again while it fails for want of the internet,
// saying so on the page (`f`, when there is one), until the internet is back, the owner presses Ihinto (`signal`) or a
// day has gone by. Any other failure comes back at once, as it was. `offline` tells the one from the other.
async function online(deps, f, step, signal, offline = isOffline) {
  const waits = deps.offlineWaits ?? OFFLINE_WAITS;
  const since = Date.now();
  let was;      // what the page said the PC was doing, given back once the internet is
  for (let n = 0; ; n++) {
    let r, err;
    try {
      r = await step();
    } catch (e) {
      err = e;
    }
    const why = err ? err.message : r?.code ? r.out : null;
    const down = why != null && offline(why);
    if (!down || signal?.aborted || Date.now() - since >= OFFLINE_MAX_MS) {
      if (n && !down) {
        f?.note('Bumalik ang internet; itinutuloy.');
        if (was) f?.doing(was);
        deps.log?.('code: the internet is back');
      }
      if (err) throw err;
      return r;
    }
    if (!n) {
      was = f?.current;
      f?.note(`Walang internet ang PC: ${short(why, 200)}. Susubukan ulit nang kusa.`, 'error');
      deps.log?.(`code: no internet, waiting: ${short(why, 200)}`);
    }
    const ms = waits[Math.min(n, waits.length - 1)];
    f?.doing(`Walang internet; susubukan ulit sa ${inWords(ms)}`);
    await wait(ms, null, { signal }).catch(() => {});
    if (signal?.aborted) {
      if (err) throw err;
      return r;
    }
  }
}

// --- What Claude is doing, as the page shows it ---

// A path as the page shows it: inside the copy, from its top (web/app/page.tsx).
function rel(dir, p) {
  if (typeof p !== 'string' || !p) return '';
  if (!dir || !isAbsolute(p)) return p.replaceAll('\\', '/');
  const r = relative(dir, p);
  return (r && !r.startsWith('..') && !isAbsolute(r) ? r : p).replaceAll('\\', '/');
}

// One tool call the way Claude Code's own terminal shows it: Read(web/app/page.tsx), Bash(npm test).
export function toolLine(name, input, dir = '') {
  const i = input ?? {};
  switch (name) {
    case 'Read': return `Read(${rel(dir, i.file_path)})`;
    case 'Edit': case 'MultiEdit': return `Update(${rel(dir, i.file_path)})`;
    case 'Write': return `Write(${rel(dir, i.file_path)})`;
    case 'NotebookEdit': return `Update(${rel(dir, i.notebook_path)})`;
    case 'Bash': case 'PowerShell': return `${name}(${short(i.command, 120)})`;
    case 'Grep': return `Search(${short(i.pattern, 80)}${i.path ? ` in ${rel(dir, i.path)}` : ''})`;
    case 'Glob': return `Search(${short(i.pattern, 80)})`;
    case 'WebFetch': return `Fetch(${short(i.url, 120)})`;
    case 'WebSearch': return `Web Search(${short(i.query, 120)})`;
    case 'Task': case 'Agent': return `Task(${short(i.description ?? i.prompt, 80)})`;
    case 'Skill': return `Skill(${short(i.skill ?? i.command, 80)})`;
    default: return name;
  }
}

// A long text as steps the database takes (code_events.body holds at most STEP_MAX characters).
function steps(kind, text) {
  const out = [];
  for (let i = 0; i < text.length; i += STEP_MAX) out.push({ kind, body: text.slice(i, i + STEP_MAX) });
  return out;
}

const resultText = content => typeof content === 'string' ? content
  : Array.isArray(content) ? content.filter(c => c?.type === 'text').map(c => c.text).join('\n') : '';

// What one line of Claude's stream (stream-json) adds: the session it runs in, steps for the page, what it is doing
// now, and its answer at the end. Lines it can't read, and those the page has no use for (hooks, thinking, a tool's
// output that worked), add nothing. A tool that failed shows its first lines, as Claude Code shows "Error: …".
export function readLine(line, dir = '') {
  let e;
  try {
    e = JSON.parse(line);
  } catch {
    return {};
  }
  if (e?.type === 'system' && e.subtype === 'init') return { session: e.session_id };
  if (e?.type === 'assistant') {
    const out = [];
    let activity;
    for (const c of e.message?.content ?? []) {
      if (c?.type === 'text' && c.text?.trim()) out.push(...steps('text', c.text.trim()));
      if (c?.type === 'tool_use' && c.name !== 'ToolSearch') {
        activity = toolLine(c.name, c.input, dir);
        out.push({ kind: 'tool', body: activity });
      }
    }
    return { steps: out, activity };
  }
  if (e?.type === 'user') {
    const out = [];
    for (const c of e.message?.content ?? []) {
      if (c?.type === 'tool_result' && c.is_error) {
        const first = String(resultText(c.content)).trim().split(/\r?\n/).slice(0, 12).join('\n');
        if (first) out.push({ kind: 'error', body: first.slice(0, 1200) });
      }
    }
    return { steps: out };
  }
  if (e?.type === 'result') return { session: e.session_id, result: { text: String(e.result ?? ''), error: !!e.is_error } };
  return {};
}

// --- The checks, the migrations, the commit ---

// The checks a change needs before it goes to main, by the folders it touched: the website's tests and build (a build
// that fails would take the studio down), the worker's tests. Anything else (skills, docs) has none.
export function checksFor(files) {
  const out = [];
  if (files.some(f => f.startsWith('web/'))) out.push({ dir: 'web', cmds: [['test'], ['run', 'build']] });
  if (files.some(f => f.startsWith('worker/'))) out.push({ dir: 'worker', cmds: [['test']] });
  return out;
}

export const isMigration = file => /^supabase\/migrations\/[^/]+\.sql$/.test(file);

// A migration that could lose or rewrite data: the PC never applies one by itself. Any drop but of a policy, trigger,
// index, function, view or constraint (which only add back what a migration makes anew), any cascade, emptying or
// deleting rows, renaming, a column's type, and changing rows (update … set).
const RISKY_SQL = new RegExp([
  String.raw`\bdrop\s+(?!(policy|trigger|index|function|view|constraint)\b)`,
  String.raw`\bcascade\b`,
  String.raw`\btruncate\b`,
  String.raw`\bdelete\s+from\b`,
  String.raw`\brename\b`,
  String.raw`\balter\s+column\s+\S+\s+(set\s+data\s+)?type\b`,
  String.raw`\bupdate\s+\S+\s+set\b`,
].join('|'), 'i');
export const riskySql = sql => RISKY_SQL.test(String(sql).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' '));

// The commit for what Claude left uncommitted: the first line of the owner's message.
export function commitMessage(prompt) {
  const first = String(prompt ?? '').split(/\r?\n/).map(s => s.trim()).find(Boolean) ?? 'change';
  return `studio: ${short(first, 64)}`;
}

// The database password from the repo's .env.local (SUPABASE_DB_PASSWORD=…), for `supabase db push`; null if none.
export function dbPassword(root) {
  const file = join(root, '.env.local');
  if (!existsSync(file)) return null;
  const m = readFileSync(file, 'utf8').match(/^\s*SUPABASE_DB_PASSWORD\s*=\s*(.*?)\s*$/m);
  return m ? m[1].replace(/^(['"])(.*)\1$/, '$2') || null : null;
}

// --- The prompt ---

// What the owner attached, and where Claude puts files for them, as the prompt says it.
function filesText(files, outbox) {
  const got = files.length
    ? `\nThe owner attached ${files.length} file(s). Look at each before anything else (the Read tool for pictures and documents; a
ZIP, a video or anything else with the tools you have, ffmpeg for a video's frames and sound):\n${files.map(p => `- ${p}`).join('\n')}\n`
    : '';
  const send = outbox ? `\nTo send the owner a file (a picture, a video, a ZIP, a document), save it in ${outbox}. The page shows each one
with a download button, up to ${OUT_MAX} files of at most 50 MB each. Only what is there when you finish is sent.\n` : '';
  return got + send;
}

export function codePrompt({ text, files = [], outbox = '', resume = false, again = false, dir, root }) {
  const pictures = filesText(files, outbox);
  if (again) {
    // The same session, cut off while it worked on this message (the internet, a restart, a power cut).
    return `You were cut off while working on the owner's message below (the PC lost the internet, restarted or lost
power); now it is back:

<message>
${text}
</message>

Carry on where you left off. First see what is already done in this copy (${dir}): git status, and
git log origin/main..HEAD.${pictures ? `\n${pictures}` : ''} The same rules as before: work only in this copy, run the checks for what you change, commit,
never push. When you finish, answer in a few short lines for a phone, in the language of the message.`;
  }
  if (resume) {
    return `The owner replied on the studio's Code page:\n\n<message>\n${text}\n</message>\n${pictures}
The same rules as before: work only in this copy (${dir}), run the checks for what you change, commit, never push. When you
finish, answer in a few short lines for a phone, in the language of the message.`;
  }
  return `The owner of this repo (the Kwentong Bayan studio) sent this from the Code page of the studio website, most
likely from their phone:

<message>
${text}
</message>
${pictures}
How this works:
- You are in a separate copy of the repo (a git worktree, detached at origin/main): ${dir}. Make the change here
  only. The PC's own folder, ${root}, holds the reels, the running worker and the keys: leave it alone.
- Do what the message asks, the way this repo does things (CLAUDE.md, README.md, the code around the change, the
  memory you have). A question needs only an answer.
- Run the checks for what you change and fix what fails: in web/, npm test and npm run build; in worker/, npm test.
- Commit your work here with a clear message (git add, git commit). Never push: when you finish, the PC runs the
  checks again and pushes to main itself, and Vercel deploys the website from main.
- A database change goes in a new file in supabase/migrations; the PC applies it before it pushes. Only add (tables,
  columns, policies): never drop or rename a table or column, or delete rows. If the change needs that, say so and stop.
- Never print, copy or commit keys (.env files).
- When you finish, answer in a few short lines for a phone: what you changed and anything the owner has to do. Write
  in the language of the message (Tagalog or English). If you need the owner to decide something, ask and stop: their
  reply comes as the next message.`;
}

// "Bagong web app": the owner's own web app, in the conversation's own folder outside the repo, zipped for them at the
// end. Nothing of the studio's is touched and nothing is pushed.
export function appPrompt({ text, files = [], outbox = '', resume = false, again = false, dir, root }) {
  const pictures = filesText(files, outbox);
  const rules = `work only in this app's folder (${dir}), check that it works, never put keys in it. The PC zips the folder
for the owner's download when you finish. Answer in a few short lines for a phone, in the language of the message.`;
  if (again) {
    return `You were cut off while working on the owner's message below (the PC lost the internet, restarted or lost
power); now it is back:

<message>
${text}
</message>

Carry on where you left off: first see what is already in the app's folder (${dir}).${pictures ? `\n${pictures}` : ''} The same rules as before: ${rules}`;
  }
  if (resume) {
    return `The owner replied about their web app on the studio's Code page:\n\n<message>\n${text}\n</message>\n${pictures}
The same rules as before: ${rules}`;
  }
  return `The owner of the Kwentong Bayan studio sent this from the Code page of the studio website, most likely from
their phone. It is not a change to the studio: they are asking for the code of a web app of their own.

<message>
${text}
</message>
${pictures}
How this works:
- Build it in this folder, the conversation's own: ${dir}. It is outside the studio's repo: never touch the repo
  (${root}) or anything else on this PC outside this folder.
- Make the whole app, working. Unless the owner asks for something else, plain HTML, CSS and JavaScript that open on a
  phone and go on any free host; a framework (Next.js, React with Vite, …) only when they ask for one or the app truly
  needs a server. Add a short README.md in the language of the message: what the app is, how to open or run it, and how
  to put it online for free (Netlify Drop, Vercel or GitHub Pages).
- Check that it works before you finish (its build or tests, or run its logic with node) and fix what fails.
- Never put keys or passwords in it: leave a placeholder and say where the key goes (.env.example).
- When you finish, the PC zips this folder (without node_modules, .git, .next and .env files) and the page gives the
  owner a button to download it. A short piece of code (a snippet, one small file) can also go in your answer, in a
  \`\`\` block: the page shows it with a Copy button.
- Answer in a few short lines for a phone: what you made, its main files, and how to open or publish it. Write in the
  language of the message (Tagalog or English). If you need the owner to decide something, ask and stop: their reply
  comes as the next message.`;
}

// --- The app's ZIP ---

// What goes in the download: every file in the app's folder but installed packages, git's own files, build caches and
// .env files (keys; .env.example stays), and Claude Code's own settings. Links are never followed, so nothing outside
// the folder can come along.
const APP_SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.vercel', '.turbo', '.cache', '.claude']);
const isEnvFile = name => /^\.env(\..+)?$/.test(name) && name !== '.env.example';
export function appFiles(dir, sub = '') {
  const out = [];
  const entries = readdirSync(join(dir, sub), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    const name = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory() && !APP_SKIP_DIRS.has(e.name)) out.push(...appFiles(dir, name));
    else if (e.isFile() && !isEnvFile(e.name)) out.push(name);
  }
  return out;
}

// The date and time a ZIP keeps for a file (MS-DOS format, local time, 2-second steps, from 1980).
function dosTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

// A ZIP of `entries` ({ name, data, mtime }), each deflated unless that makes it bigger. Names are UTF-8 (flag bit
// 11), so a file named in Tagalog with ñ comes out as it is. Small archives only: no ZIP64 (under 4 GB, 65535 files).
export function zipFiles(entries) {
  const parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const packed = deflateRawSync(e.data);
    const stored = packed.length >= e.data.length;
    const body = stored ? e.data : packed;
    const { time, date } = dosTime(e.mtime ?? new Date());
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);                   // version needed: 2.0
    local.writeUInt16LE(0x0800, 6);               // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(0x0800, 8);
    head.writeUInt16LE(stored ? 0 : 8, 10);
    head.writeUInt16LE(time, 12);
    head.writeUInt16LE(date, 14);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(body.length, 20);
    head.writeUInt32LE(e.data.length, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    parts.push(local, name, body);
    central.push(head, name);
    offset += local.length + name.length + body.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

// The app's folder as a ZIP in the bucket, code/<owner>/apps/<message id>.zip: each message's own, so the page can give
// every version (the first, and the app after each reply). The newest is also kept beside the folder on the PC.
// Returns { path }, {} when the folder has no files, or { error }.
const APP_FILES_MAX = 65_535;
async function packApp(deps, dir, run, f, net) {
  const names = appFiles(dir);
  if (!names.length) {
    f.note('Walang file sa folder ng app, kaya walang ZIP.');
    return {};
  }
  const tooBig = `Masyadong malaki ang app para i-ZIP (lampas ${ZIP_MAX_BYTES / 1_048_576} MB o ${APP_FILES_MAX} file). Nasa PC pa rin ito: ${dir}`;
  if (names.length > APP_FILES_MAX) return { error: tooBig };
  let raw = 0;
  for (const name of names) raw += statSync(join(dir, name)).size;
  if (raw > 4 * ZIP_MAX_BYTES) return { error: tooBig };
  const zip = zipFiles(names.map(name => {
    const file = join(dir, name);
    return { name, data: readFileSync(file), mtime: statSync(file).mtime };
  }));
  if (zip.length > ZIP_MAX_BYTES) return { error: tooBig };
  const local = `${dir}.zip`;
  writeFileSync(local, zip);
  const path = `code/${deps.owner}/apps/${run.id}.zip`;
  await net(() => deps.store.upload(path, local, 'application/zip'));
  f.note(`Naka-ZIP na ang code: ${names.length} file, ${Math.max(1, Math.round(zip.length / 1024))} KB. I-download sa ibaba.`);
  return { path };
}

// --- The run ---

// Collects the steps as they come and saves them about every 1.5 s, with the activity line, so the website shows the
// work live without a database write for every line. Each save also asks whether the owner pressed Ihinto. What could
// not be saved (no internet) is kept for the next save, and the log says so once; the last save waits for the internet.
function feed(deps, run, onStop) {
  const { store, log } = deps;
  let pending = [], fields = {}, current, chain = Promise.resolve(), trouble = null;
  // Each part on its own, so one that fails never keeps the others (Ihinto above all) from happening.
  const save = async () => {
    let failed = null;
    const n = pending.length;
    if (n) {
      try {
        await store.addCodeSteps(run.id, pending.slice(0, n));
        pending = pending.slice(n);                  // steps that came while it saved stay for the next save
      } catch (e) {
        failed = e;
        // Steps the database refuses outright would hold back every later one: they are dropped. Without the
        // internet they wait.
        if (!isOffline(e.message)) pending = pending.slice(n);
      }
    }
    const out = fields;
    if (Object.keys(out).length) {
      fields = {};
      try {
        await store.updateCode(run.id, out);
      } catch (e) {
        failed ??= e;
        fields = { ...out, ...fields };              // what came while it saved is newer
      }
    }
    try {
      if (await store.codeStopAsked(run.id)) onStop();
    } catch (e) {
      failed ??= e;
    }
    if (failed && !trouble) log?.(`code: the page is not up to date yet: ${failed.message}`);
    trouble = failed;
  };
  const flush = () => (chain = chain.then(save));
  const timer = setInterval(flush, FLUSH_MS);
  return {
    add: list => { pending.push(...list); },
    note: (body, kind = 'note') => { pending.push(...steps(kind, String(body))); },
    doing: text => { fields.activity = current = text; },
    keep: more => { Object.assign(fields, more); },
    get current() { return current; },
    flush,
    close: async () => {
      clearInterval(timer);
      await online(deps, null, async () => {
        await flush();
        if (trouble) throw trouble;
      }).catch(() => {});
    },
  };
}

// The packages a folder of the copy needs (web/, worker/), installed again only when its package-lock.json changes.
async function ensureDeps(deps, path, f, net) {
  const lock = join(path, 'package-lock.json');
  if (!existsSync(lock)) return;
  const hash = createHash('sha1').update(readFileSync(lock)).digest('hex');
  const stamp = join(path, 'node_modules', '.kb-lock');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) return;
  f?.doing(`npm ci (${basename(path)}/)…`);
  const r = await net(() => deps.sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path }));
  if (r.code !== 0) throw new Error(`npm ci in ${basename(path)}/ failed:\n${tail(r.out, 8)}`);
  mkdirSync(dirname(stamp), { recursive: true });     // a package-lock with no packages makes no node_modules
  writeFileSync(stamp, hash);
}

// The copy at origin/main: made the first time, or put back on a clean main (`reset`) for a new conversation.
async function prepareCopy(deps, dir, { reset }, f, net) {
  const { root } = deps;
  await net(() => git(deps, root, ['fetch', '-q', 'origin', 'main']));
  if (!existsSync(join(dir, '.git'))) {
    await deps.sh('git', ['worktree', 'prune'], { cwd: root });
    rmSync(dir, { recursive: true, force: true });           // a broken copy of ours, not a git worktree any more
    mkdirSync(dirname(dir), { recursive: true });
    await git(deps, root, ['worktree', 'add', '-q', '--detach', dir, 'origin/main']);
  } else {
    await deps.sh('git', ['rebase', '--abort'], { cwd: dir });     // a rebase the PC stopping left half done, if any
    if (reset) {
      await git(deps, dir, ['checkout', '-q', '-f', '--detach', 'origin/main']);
      await git(deps, dir, ['clean', '-q', '-fd']);                // keeps node_modules and .env.local (ignored)
    }
  }
  // The website's build reads the Supabase URL and publishable key (public values) from web/.env.local.
  const envFile = join(root, 'web', '.env.local');
  if (existsSync(envFile) && existsSync(join(dir, 'web'))) cpSync(envFile, join(dir, 'web', '.env.local'));
  // Big tools setup.ps1 puts in the PC's folder, outside git, that the worker's tests use (the thumbnail needs the
  // animation engines' Playwright, the link listener the voice's Python): linked, not copied. Git ignores both.
  for (const sub of LINKED) {
    if (!existsSync(join(root, sub)) || existsSync(join(dir, sub))) continue;
    symlinkSync(join(root, sub), join(dir, sub), 'junction');
    // Never committed: a link git would see (not ignored as the folder it stands for) is taken away again.
    if ((await deps.sh('git', ['status', '--porcelain', '--', sub.replaceAll('\\', '/')], { cwd: dir })).out.trim()) {
      rmSync(join(dir, sub));
      f?.note(`Hindi nai-link ang ${sub}: makikita ito ng git.`, 'error');
    }
  }
  for (const sub of ['web', 'worker']) if (existsSync(join(dir, sub))) await ensureDeps(deps, join(dir, sub), f, net);
}

// A file's name as the bucket takes it (plain letters, digits, . _ -), its extension kept: "Ñoño report (1).pdf" is
// Nono-report-1.pdf. The same as web/lib/code.ts safeName.
const NAME_MAX = 100;
export function safeName(name) {
  const plain = String(name).split(/[\\/]/).pop().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-*\.-*/g, '.').replace(/-{2,}/g, '-').replace(/^[-._]+|[-.]+$/g, '');
  // A name Windows keeps for a device (con, nul, com1.txt) can't be a file on the PC.
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(plain)) return safeName(`file-${plain}`);
  if (plain.length <= NAME_MAX) return plain || 'file';
  const dot = plain.lastIndexOf('.');
  const ext = dot > 0 && plain.length - dot <= 12 ? plain.slice(dot) : '';
  return plain.slice(0, NAME_MAX - ext.length).replace(/[-._]+$/, '') + ext;
}

// `name`, or with a number in front when another file already has it (2-larawan.jpg), within the bucket's name length.
const unique = (name, taken) => {
  let out = name;
  for (let n = 2; taken.has(out.toLowerCase()); n++) out = safeName(`${n}-${name}`);
  taken.add(out.toLowerCase());
  return out;
};

// What the owner attached, from the bucket to a folder of the message's own outside the copy: the screenshots of
// before (code/<owner>/<uuid>.jpg) and any file (code/<owner>/files/<uuid>/<name>). Only paths in the owner's own code
// folder are taken; a file keeps the name the phone gave it, never a path. One already fetched (the PC stopped
// halfway) is not fetched again.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
async function fetchFiles(deps, run, net) {
  const image = new RegExp(`^code/${deps.owner}/${UUID}\\.(jpg|png|webp)$`);
  const file = new RegExp(`^code/${deps.owner}/files/${UUID}/[A-Za-z0-9][A-Za-z0-9._-]{0,${NAME_MAX - 1}}$`);
  const wanted = [...(run.images ?? []).filter(p => image.test(p)).slice(0, MAX_IMAGES),
    ...(run.files ?? []).filter(p => file.test(p)).slice(0, MAX_FILES)];
  if (!wanted.length) return [];
  const folder = join(deps.home, 'files', run.id);
  mkdirSync(folder, { recursive: true });
  const taken = new Set(), out = [];
  for (const [i, p] of wanted.entries()) {
    const local = join(folder, unique(image.test(p) ? `larawan-${i + 1}${extname(p)}` : basename(p), taken));
    if (!existsSync(local)) writeFileSync(local, await net(() => deps.store.download(p)));
    out.push(local);
  }
  return out;
}

// The type the bucket keeps a file Claude sends as, so the page can show a picture or play a video; anything else is
// a download (never a page that runs). The same as web/lib/code.ts typeOf.
const TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav',
  m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac', pdf: 'application/pdf', zip: 'application/zip',
  txt: 'text/plain', md: 'text/plain', csv: 'text/csv', json: 'application/json',
};
export const typeOf = name => TYPES[extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream';

// Every file in a folder and the folders in it (never a link, so nothing outside comes along), from its top.
function filesIn(dir, sub = '') {
  const out = [];
  for (const e of readdirSync(join(dir, sub), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const name = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...filesIn(dir, name));
    else if (e.isFile()) out.push(name);
  }
  return out;
}

// What Claude left in the message's outbox, up to the bucket for the page: code/<owner>/out/<message id>/<name>, at
// most OUT_MAX files of the bucket's 50 MB each and 100 MB in all. A file left out says so, and where it is on the PC.
// Returns the paths that went up.
async function sendOutbox(deps, run, outbox, f, net) {
  if (!existsSync(outbox)) return [];
  const taken = new Set(), out = [];
  let total = 0;
  for (const name of filesIn(outbox)) {
    const file = join(outbox, name);
    const size = statSync(file).size;
    if (out.length >= OUT_MAX) {
      f.note(`Lampas ${OUT_MAX} file ang ipapadala, kaya hindi na naipadala ang iba. Nasa PC ang lahat: ${outbox}`, 'error');
      break;
    }
    if (!size) continue;
    if (size > ZIP_MAX_BYTES || total + size > OUT_MAX_BYTES) {
      f.note(`Masyadong malaki ang ${name} para sa cloud (lampas ${size > ZIP_MAX_BYTES ? '50 MB' : '100 MB lahat'}). Nasa PC ito: ${file}`, 'error');
      continue;
    }
    const path = `code/${deps.owner}/out/${run.id}/${unique(safeName(name.replaceAll('/', '-')), taken)}`;
    await net(() => deps.store.upload(path, file, typeOf(name)));
    total += size;
    out.push(path);
  }
  if (out.length) f.note(`Naipadala ang ${out.length} file. Makikita at mada-download sa ibaba.`);
  return out;
}

// Three days after a message ends, its files leave the cloud (the free plan's 1 GB is mostly for the reels' videos):
// what the owner attached and what Claude sent. They stay on the PC, in %LOCALAPPDATA%\KwentongBayan\files and
// \outbox, and the page says so. A file the phone put up for a message that was never sent (the page closed halfway)
// goes a day after it went up. Runs with the chores (cleanup.mjs runChores), about once an hour; returns how many went.
export async function removeOldFiles(deps, now = Date.now()) {
  const { store, owner, log } = deps;
  deps.codeFilesAt = now;
  const mine = p => typeof p === 'string' && p.startsWith(`code/${owner}/`);
  const runs = await store.codeFilesDue(new Date(now - FILES_KEEP_MS).toISOString());
  const old = runs.flatMap(r => [...(r.images ?? []), ...(r.files ?? []), ...(r.reply_files ?? [])]).filter(mine);
  const named = new Set(await store.codeFilesNamed());
  const folders = new Set([...named].map(p => p.slice(0, p.lastIndexOf('/'))));
  const stray = (await store.codeUploads(folders)).filter(u => !named.has(u.path) && Date.parse(u.created_at) < now - STRAY_MS)
    .map(u => u.path).filter(mine);
  const paths = [...new Set([...old, ...stray])];
  for (let i = 0; i < paths.length; i += 1000) await store.remove(paths.slice(i, i + 1000));
  if (runs.length) await store.markCodeFilesRemoved(runs.map(r => r.id), new Date(now).toISOString());
  if (paths.length) log?.(`code: took ${paths.length} old file(s) out of the cloud (the PC keeps what it fetched and sent)`);
  return paths.length;
}

async function applyMigrations(deps, dir, files, f, net) {
  for (const file of files) {
    if (riskySql(readFileSync(join(dir, file), 'utf8'))) {
      return { error: `Ang ${file} ay nagbubura o nagpapalit ng pangalan sa database, kaya hindi ito inilalapat ng PC nang mag-isa. Hindi na-push: gawin ito sa PC.` };
    }
  }
  const password = dbPassword(deps.root);
  if (!password) return { error: 'Walang SUPABASE_DB_PASSWORD sa .env.local ng PC, kaya hindi mailapat ang bagong migration. Hindi na-push.' };
  const linked = join(deps.root, 'supabase', '.temp');
  if (existsSync(linked)) cpSync(linked, join(dir, 'supabase', '.temp'), { recursive: true });
  f.doing('Inilalapat ang migration sa database…');
  f.note(`▶ supabase db push (${files.map(x => basename(x)).join(', ')})`);
  const r = await net(() => deps.sh('npx', ['--yes', SUPABASE_CLI, 'db', 'push', '--remote', '--yes', '--agent', 'no', '--output-format', 'text'],
    { cwd: dir, env: { ...childEnv(), SUPABASE_DB_PASSWORD: password } }));
  if (r.code !== 0) {
    f.note(tail(r.out, 20), 'error');
    return { error: 'Hindi nailapat ang migration sa database, kaya hindi na-push. Mag-reply para ayusin ito ni Claude.' };
  }
  f.note('Nailapat ang migration.');
  return {};
}

// Commits what is left, moves the copy on top of the newest main, runs the checks and the migrations, and pushes.
// Returns { sha } once pushed, {} when nothing changed, { stopped } when the owner pressed Ihinto before the push, or
// { error } when nothing was pushed.
async function publish(deps, dir, run, f, signal, net) {
  const g = args => git(deps, dir, args);
  if ((await g(['status', '--porcelain'])).trim()) {
    await g(['add', '-A']);
    await g(['commit', '-q', '-m', commitMessage(run.prompt)]);
    f.note('Na-commit ang naiwang pagbabago.');
  }
  await net(() => g(['fetch', '-q', 'origin', 'main']));
  const ahead = Number((await g(['rev-list', '--count', 'origin/main..HEAD'])).trim()) || 0;
  if (!ahead) {
    f.note('Walang binago sa code, kaya walang ipu-push.');
    return {};
  }
  const rebase = await deps.sh('git', ['rebase', '-q', 'origin/main'], { cwd: dir });
  if (rebase.code !== 0) {
    await deps.sh('git', ['rebase', '--abort'], { cwd: dir });
    return { error: 'May bagong pagbabago sa main na sumasalungat dito, kaya hindi ito na-push. Mag-reply para ayusin ito ni Claude.' };
  }
  const files = lines(await g(['diff', '--name-only', 'origin/main', 'HEAD']));
  for (const check of checksFor(files)) {
    const path = join(dir, check.dir);
    await ensureDeps(deps, path, f, net);
    for (const args of check.cmds) {
      const what = `npm ${args.join(' ')}`;
      f.doing(`Sinusuri: ${what} (${check.dir}/)`);
      f.note(`▶ ${what} sa ${check.dir}/`);
      const r = await deps.sh('npm', args, { cwd: path });
      if (signal?.aborted) return { stopped: true };
      if (r.code !== 0) {
        f.note(tail(r.out, 30), 'error');
        return { error: `Hindi pumasa ang ${what} sa ${check.dir}/, kaya hindi ito na-push. Mag-reply para ayusin ito ni Claude.` };
      }
      f.note(`✓ ${what} sa ${check.dir}/`);
    }
  }
  if (signal?.aborted) return { stopped: true };
  const added = lines(await g(['diff', '--name-only', '--diff-filter=A', 'origin/main', 'HEAD'])).filter(isMigration);
  if (added.length) {
    const m = await applyMigrations(deps, dir, added, f, net);
    if (m.error) return m;
  }
  if (signal?.aborted) return { stopped: true };
  f.doing('Pinu-push sa main…');
  const push = await net(() => deps.sh('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: dir }));
  if (push.code !== 0) {
    f.note(tail(push.out, 6), 'error');
    return { error: 'Hindi na-push sa main (baka may bagong push habang ginagawa ito). Mag-reply para subukan ulit.' };
  }
  const sha = (await g(['rev-parse', 'HEAD'])).trim();
  f.note(`Na-push sa main: ${sha.slice(0, 7)} (${ahead} commit). Ide-deploy ng Vercel ang website sa loob ng 1 o 2 minuto.`);
  deps.pendingLive = true;
  deps.lastPushed = run.id;
  // Kept at once, once the internet lets it: a PC that stops before the end then knows this message is pushed
  // (store.mjs recoverCode).
  await net(() => deps.store.updateCode(run.id, { commit_sha: sha })).catch(() => {});
  return { sha };
}

// The newest message waiting, made from start to end. Returns its last status, or null when none is waiting.
export async function runCode(deps) {
  const run = await deps.store.claimCode();
  if (!run) return null;
  deps.log?.(`code: ${run.id} started`);
  const status = await codeJob(deps, run);
  deps.log?.(`code: ${run.id} ${status}`);
  return status;
}

// Which conversation the copy holds. Kept on disk too, so that after a restart a message carries on in the copy as it
// was; taken away while the copy is put back on main, so a copy the PC left half reset is never taken for one.
const THREAD_FILE = 'code-thread.txt';
function copyThread(deps) {
  if (deps.codeThread === undefined) {
    const file = join(deps.home, THREAD_FILE);
    deps.codeThread = existsSync(file) ? readFileSync(file, 'utf8').trim() || null : null;
  }
  return deps.codeThread;
}
function setCopyThread(deps, thread) {
  deps.codeThread = thread;
  const file = join(deps.home, THREAD_FILE);
  if (!thread) return rmSync(file, { force: true });
  mkdirSync(deps.home, { recursive: true });
  writeFileSync(file, thread);
}

// A web app's own folder: one for each conversation, kept for its replies.
export const appDir = (home, thread) => join(home, 'apps', thread);

async function codeJob(deps, run) {
  const { store } = deps;
  const app = run.kind === 'app';
  const dir = app ? appDir(deps.home, run.thread) : join(deps.home, 'code');
  const stop = new AbortController();
  const f = feed(deps, run, () => stop.abort());
  const net = (step, offline) => online(deps, f, step, stop.signal, offline);
  // This message's own Claude session, when the PC stopped while Claude was on it: carried on where it was cut off.
  let session = run.session_id ?? null, reply = null, sent = [];
  const STOPPED = app ? 'Inihinto mo ito. Nasa folder pa ng app ang nagawa, kaya puwede kang mag-reply para ituloy.'
    : 'Inihinto mo ito. Walang na-push; nasa kopya pa ang nagawa, kaya puwede kang mag-reply para ituloy.';
  // What became of the message; saved once, after everything, so a save that fails can never turn a push into a
  // failure (the save is tried again instead).
  const outcome = await (async () => {
    try {
      if (run.stop_requested_at) return ['stopped', { error: 'Inihinto mo ito bago pa nasimulan.' }];
      if (run.attempts > 1) f.note('Huminto ang PC habang ginagawa ito; itinutuloy kung saan naputol.');
      // A reply carries on the session of the conversation's last message, in the copy as that message left it, while
      // the copy still holds this conversation; another conversation in between puts the copy back on main first. A web
      // app's folder is its conversation's alone, and the repo's copy is left as it is.
      const holds = app ? existsSync(dir) : copyThread(deps) === run.thread && existsSync(join(dir, '.git'));
      // Its own session goes on only in the copy it worked in: in a copy put back on main (it no longer holds this
      // conversation), Claude would be told to carry on with changes that are gone, so the message starts over.
      if (session && !holds) session = null;
      let before = session ? null : await net(() => store.codeSession(run));
      const same = !!(session || before) && holds;
      f.doing(same ? 'Itinutuloy ang usapan…' : app ? 'Inihahanda ang folder ng app…' : 'Inihahanda ang kopya ng repo mula sa main…');
      await f.flush();
      if (app) mkdirSync(dir, { recursive: true });
      else {
        if (!same) setCopyThread(deps, null);
        await prepareCopy(deps, dir, { reset: !same }, f, net);
        setCopyThread(deps, run.thread);
      }
      const files = await fetchFiles(deps, run, net);
      const outbox = join(deps.home, 'outbox', run.id);
      mkdirSync(outbox, { recursive: true });
      f.doing('Nagsisimula si Claude…');

      let result = null, began = false;
      const ask = id => {
        result = null;
        began = false;
        const prompt = (app ? appPrompt : codePrompt)({ text: run.prompt, files, outbox, resume: !!id, again: !!id && id === session, dir, root: deps.root });
        return deps.claude(prompt, {
          cwd: dir, resume: id, timeoutMs: CODE_TIMEOUT_MS, signal: stop.signal,
          onLine: line => {
            const r = readLine(line, dir);
            if (r.session) began = true;
            if (r.session && r.session !== session) {
              session = r.session;
              f.keep({ session_id: session });
            }
            if (r.steps?.length) f.add(r.steps);
            if (r.activity) f.doing(r.activity);
            if (r.result) result = r.result;
          },
        });
      };
      // One go: the session cut off, the conversation's last (a reply), or a new one. A session that can't be carried
      // on at all (Claude Code no longer has it, so it never began, and not for want of the internet) starts anew with
      // the same message; one that began and then stopped (a timeout, a crash) is not started again. The internet
      // dropping (Claude's own tries ran out) is waited out by `net`, and the session carried on.
      const go = async () => {
        const id = session ?? before;
        let res = await ask(id);
        if (id && !began && !stop.signal.aborted && res.code !== 0 && !isClaudeOffline(res.output)) {
          f.note('Hindi maituloy ang dating session ni Claude; nagsisimula ng bago.');
          session = before = null;
          res = await ask(null);
        }
        const failed = res.code !== 0 || !result || result.error;
        return { exit: res.code, code: failed ? res.code || 1 : 0, out: failed ? result?.text || tail(res.output, 3) || `exit ${res.code}` : '' };
      };
      const claude = await net(go, isClaudeOffline);
      reply = result?.text?.trim() || null;
      if (stop.signal.aborted) return ['stopped', { error: STOPPED }];
      if (claude.code !== 0) {
        const why = claude.exit === 124 ? `inabot ng ${CODE_TIMEOUT_MS / 3_600_000} oras` : short(claude.out, 300);
        return ['failed', { error: `Hindi natapos ni Claude (${why}). ${app ? 'Mag-reply' : 'Walang na-push; mag-reply'} para ituloy.` }];
      }
      // Claude's files go to the page before the checks, so they come even when a check stops the push.
      sent = await sendOutbox(deps, run, outbox, f, net);
      if (sent.length) f.keep({ reply_files: sent });
      if (app) {
        f.doing('Ginagawang ZIP ang code…');
        const zip = await packApp(deps, dir, run, f, net);
        if (zip.error) return ['failed', { error: zip.error }];
        return ['done', { app_zip: zip.path ?? null }];
      }
      f.doing('Sine-save ang mga pagbabago…');
      const pushed = await publish(deps, dir, run, f, stop.signal, net);
      if (pushed.stopped) return ['stopped', { error: STOPPED }];
      if (pushed.error) return ['failed', { error: pushed.error }];
      return ['done', { commit_sha: pushed.sha ?? null }];
    } catch (e) {
      if (stop.signal.aborted) return ['stopped', { error: STOPPED }];       // pressed while it waited for the internet
      deps.log?.(`code: ${run.id}: ${e.message}`);
      f.note(e.message, 'error');
      return ['failed', { error: `May problema sa PC: ${short(e.message, 300)}` }];
    }
  })();
  const [status, fields] = outcome;
  await f.close();
  const final = { status, activity: null, finished_at: new Date().toISOString(), reply, ...(session && { session_id: session }),
    ...(sent.length && { reply_files: sent }), ...fields };
  for (let tries = 1; ; tries++) {
    try {
      await online(deps, null, () => store.updateCode(run.id, final));
      break;
    } catch (e) {
      if (tries >= 5) throw new Error(`could not save how ${run.id} ended (${status}): ${e.message}`);
      await new Promise(r => setTimeout(r, deps.retryMs ?? 5000));
    }
  }
  await deps.notifyCode?.(run, status);
  return status;
}

// Brings the PC's own folder up to the main just pushed, when nothing runs from it (index.mjs calls this between
// reels). Only fast-forwards: a folder that is not on main, or has its own changes in the way, is left as it is, the
// pushed conversation says so (once), and it is tried again 10 minutes later (a minute when only the internet is
// missing). Never throws. Returns { restart: true } when the worker's own code changed and its packages are in place.
const LIVE_RETRY_MS = 10 * 60_000;
const OFFLINE_LIVE_RETRY_MS = 60_000;
export async function goLive(deps, now = Date.now()) {
  const { root, store, log } = deps;
  if (now < (deps.liveRetryAt ?? 0)) return {};
  const later = async text => {
    deps.liveRetryAt = now + LIVE_RETRY_MS;
    log?.(`code: ${text}`);
    if (deps.lastPushed && deps.liveSaid !== text) {
      deps.liveSaid = text;
      await store.addCodeSteps(deps.lastPushed, [{ kind: 'error', body: text }]).catch(() => {});
    }
    return {};
  };
  try {
    const branch = (await deps.sh('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root })).out.trim();
    if (branch !== 'main') return await later(`Hindi pa na-update ang folder ng PC: nasa branch na ${branch || '?'} ito, hindi main. Nasa main na ang pagbabago.`);
    const before = (await deps.sh('git', ['rev-parse', 'HEAD'], { cwd: root })).out.trim();
    const fetched = await deps.sh('git', ['fetch', '-q', 'origin', 'main'], { cwd: root });
    if (fetched.code !== 0 && isOffline(fetched.out)) {
      deps.liveRetryAt = now + OFFLINE_LIVE_RETRY_MS;      // no internet: nothing to tell the owner, only to try again
      return {};
    }
    if (fetched.code !== 0) return await later(`Hindi pa na-update ang folder ng PC: ${tail(fetched.out, 2)}`);
    const merged = await deps.sh('git', ['merge', '--ff-only', '-q', 'origin/main'], { cwd: root });
    if (merged.code !== 0) return await later(`Hindi pa na-update ang folder ng PC: ${tail(merged.out, 3)}`);
    deps.pendingLive = false;
    deps.liveRetryAt = 0;
    deps.liveSaid = null;
    const files = lines((await deps.sh('git', ['diff', '--name-only', before, 'HEAD'], { cwd: root })).out);
    let restart = files.some(f => f.startsWith('worker/'));
    if (files.includes('worker/package-lock.json')) {
      const r = await deps.sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: join(root, 'worker') });
      if (r.code !== 0) {
        // A worker started on half-installed packages would not start at all: this one keeps running instead.
        restart = false;
        await later(`Hindi na-install ang mga package ng worker (npm ci): ${tail(r.out, 3)}. Tumatakbo pa ang dating worker; i-restart ito sa PC.`);
        deps.pendingLive = false;
      }
    }
    await store.markCodeLive(new Date(now).toISOString()).catch(e => log?.(`code: could not mark the push live: ${e.message}`));
    log?.(`code: the PC's folder is now at ${(await deps.sh('git', ['rev-parse', '--short', 'HEAD'], { cwd: root })).out.trim()}`);
    return { restart };
  } catch (e) {
    return await later(`Hindi pa na-update ang folder ng PC: ${e.message}`);
  }
}
