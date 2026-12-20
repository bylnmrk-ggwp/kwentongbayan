import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FILES_KEEP_MS, OUT_MAX, appDir, appFiles, appPrompt, checksFor, codePrompt, commitMessage, dbPassword, goLive, isClaudeOffline, isMigration, isOffline, readLine, removeOldFiles, riskySql, runCode, safeName, sh, toolLine, typeOf, zipFiles } from '../lib/code.mjs';

const OWNER = '11111111-2222-3333-4444-555555555555';

test('a tool call reads as Claude Code shows it, with paths from the top of the copy', () => {
  const dir = join(tmpdir(), 'copy');
  assert.equal(toolLine('Read', { file_path: join(dir, 'web', 'app', 'page.tsx') }, dir), 'Read(web/app/page.tsx)');
  assert.equal(toolLine('Edit', { file_path: join(dir, 'worker', 'index.mjs') }, dir), 'Update(worker/index.mjs)');
  assert.equal(toolLine('Bash', { command: 'cd web &&\n npm test' }, dir), 'Bash(cd web && npm test)');
  assert.equal(toolLine('Grep', { pattern: 'pcState', path: join(dir, 'web') }, dir), 'Search(pcState in web)');
  assert.equal(toolLine('WebSearch', { query: 'next 16 cache' }), 'Web Search(next 16 cache)');
  assert.equal(toolLine('Mystery', {}), 'Mystery');
  assert.ok(toolLine('Bash', { command: 'x'.repeat(500) }).length < 140, 'a long command is cut short');
});

test('the stream gives the session, the steps, what Claude is doing, and the answer', () => {
  const dir = join(tmpdir(), 'copy');
  assert.deepEqual(readLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: 's1' })), { session: 's1' });
  assert.deepEqual(readLine(JSON.stringify({ type: 'system', subtype: 'hook_started' })), {});
  assert.deepEqual(readLine('not json'), {});
  const a = readLine(JSON.stringify({ type: 'assistant', message: { content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text: 'Titingnan ko ang page.' },
    { type: 'tool_use', name: 'ToolSearch', input: { query: 'x' } },
    { type: 'tool_use', name: 'Read', input: { file_path: join(dir, 'web', 'lib', 'nav.ts') } },
  ] } }), dir);
  assert.deepEqual(a.steps, [{ kind: 'text', body: 'Titingnan ko ang page.' }, { kind: 'tool', body: 'Read(web/lib/nav.ts)' }]);
  assert.equal(a.activity, 'Read(web/lib/nav.ts)');
  const failed = readLine(JSON.stringify({ type: 'user', message: { content: [
    { type: 'tool_result', is_error: true, content: 'Error: 1 test failed\nexpected 2' },
    { type: 'tool_result', content: 'fine output' },
  ] } }));
  assert.deepEqual(failed.steps, [{ kind: 'error', body: 'Error: 1 test failed\nexpected 2' }]);
  assert.deepEqual(readLine(JSON.stringify({ type: 'result', session_id: 's1', result: 'Tapos na.', is_error: false })),
    { session: 's1', result: { text: 'Tapos na.', error: false } });
  const long = readLine(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'a'.repeat(9000) }] } }));
  assert.deepEqual(long.steps.map(s => s.body.length), [4000, 4000, 1000], 'a long answer is split to fit the table');
});

test('the checks follow the folders a change touched', () => {
  assert.deepEqual(checksFor(['docs/x.md', '.claude/skills/bayan/SKILL.md']), []);
  assert.deepEqual(checksFor(['web/app/page.tsx']), [{ dir: 'web', cmds: [['test'], ['run', 'build']] }]);
  assert.deepEqual(checksFor(['worker/lib/code.mjs', 'web/lib/x.ts']).map(c => c.dir), ['web', 'worker']);
});

test('only an adding migration is applied by the PC', () => {
  assert.ok(isMigration('supabase/migrations/20261217000000_x.sql'));
  assert.ok(!isMigration('supabase/config.jsonc') && !isMigration('supabase/migrations/old/x.sql'));
  assert.ok(!riskySql('create table public.x (id int);\nalter table public.reels add column y text;\ndrop policy "a" on public.x;'));
  assert.ok(!riskySql('-- never drop table reels here\n/* delete from x */ create index i on public.x (id);'), 'comments do not count');
  for (const sql of ['drop table public.reels;', 'alter table public.reels drop column topic;', 'truncate public.reels;',
    'delete from public.reels;', 'alter table public.reels rename to old;', 'alter table public.reels rename column a to b;',
    'alter table public.reels drop topic;', 'drop type public.kind;', 'drop function f() cascade;', 'update public.reels set topic = null;',
    'alter table public.reels alter column length type int;', 'drop schema x;']) {
    assert.ok(riskySql(sql), sql);
  }
  for (const sql of ['drop policy if exists "a" on public.x;', 'drop trigger t on public.x;', 'drop index if exists i;',
    'drop function if exists public.f();', 'alter table public.x drop constraint c;', 'alter table public.x alter column y set default 1;']) {
    assert.ok(!riskySql(sql), sql);
  }
});

test('the commit for leftovers is named by the message, and the password comes from .env.local', () => {
  assert.equal(commitMessage('\n  Ayusin ang Settings page\nmas mahabang paliwanag'), 'studio: Ayusin ang Settings page');
  assert.ok(commitMessage('x'.repeat(300)).length <= 72);
  const root = mkdtempSync(join(tmpdir(), 'kb-pw-'));
  try {
    assert.equal(dbPassword(root), null);
    writeFileSync(join(root, '.env.local'), 'OTHER=1\nSUPABASE_DB_PASSWORD="s3cret pass"\n');
    assert.equal(dbPassword(root), 's3cret pass');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the prompt names the copy, the owner\'s files, the outbox for files back, and that the PC pushes', () => {
  const p = codePrompt({ text: 'Gawing asul ang button', files: ['C:/files/r1/video.mp4'], outbox: 'C:/outbox/r1', dir: 'C:/copy', root: 'C:/live' });
  assert.match(p, /Gawing asul ang button/);
  assert.match(p, /1 file\(s\)/);
  assert.match(p, /C:\/files\/r1\/video\.mp4/);
  assert.match(p, /send the owner a file[^]*C:\/outbox\/r1/);
  assert.match(p, /C:\/copy/);
  assert.match(p, /Never push/);
  assert.match(codePrompt({ text: 'ituloy mo', resume: true, dir: 'C:/copy' }), /replied/);
  assert.doesNotMatch(codePrompt({ text: 'x', dir: 'C:/copy' }), /attached/, 'no files, no word of them');
  assert.match(codePrompt({ text: 'x', again: true, outbox: 'C:/outbox/r1', dir: 'C:/copy' }), /C:\/outbox\/r1/, 'a message cut off keeps its outbox');
});

test('a file Claude sends keeps a plain name, and a type the page only plays or downloads', () => {
  assert.equal(safeName('Ñoño report (1).pdf'), 'Nono-report-1.pdf', 'the same as the website\'s');
  assert.equal(safeName('nul'), 'file-nul');
  assert.equal(typeOf('clip.MP4'), 'video/mp4');
  assert.equal(typeOf('page.html'), 'application/octet-stream');
  assert.equal(typeOf('drawing.svg'), 'application/octet-stream');
});

// --- A whole run against real git: a bare "origin", the PC's own folder cloned from it, and Claude faked ---

const git = async (cwd, ...args) => {
  const r = await sh('git', args, { cwd, env: process.env });
  assert.equal(r.code, 0, `git ${args.join(' ')}: ${r.out}`);
  return r.out.trim();
};

async function setup() {
  const base = mkdtempSync(join(tmpdir(), 'kb-code-'));
  const origin = join(base, 'origin.git'), root = join(base, 'live'), home = join(base, 'home');
  await git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  await git(base, 'clone', '-q', origin, root);
  await git(root, 'config', 'user.email', 'test@example.com');
  await git(root, 'config', 'user.name', 'Test');
  await git(root, 'checkout', '-q', '-b', 'main');
  writeFileSync(join(root, 'README.md'), 'hello\n');
  await git(root, 'add', '-A');
  await git(root, 'commit', '-q', '-m', 'first');
  await git(root, 'push', '-q', 'origin', 'main');
  return { base, origin, root, home };
}

// The code_runs and code_events tables, in memory.
function codeStore(runs) {
  const s = {
    runs, steps: [], live: null, downloads: [],
    async claimCode() {
      const r = runs.find(x => x.status === 'queued');
      if (!r) return null;
      r.status = 'running';
      r.attempts = (r.attempts ?? 0) + 1;
      return { ...r };
    },
    async updateCode(id, fields) { Object.assign(runs.find(r => r.id === id), fields); },
    async addCodeSteps(run, list) { s.steps.push(...list.map(x => ({ run, ...x }))); },
    async codeStopAsked(id) { return !!runs.find(r => r.id === id).stop_requested_at; },
    async codeSession(run) {
      return runs.filter(r => r.thread === run.thread && r.id !== run.id && r.created_at < run.created_at && r.session_id)
        .at(-1)?.session_id ?? null;
    },
    async markCodeLive(at) { for (const r of runs) if (r.commit_sha && !r.live_at) r.live_at = at; },
    async download(path) { s.downloads.push(path); return Buffer.from('jpg'); },
    uploads: [],
    async upload(path, file, type) { s.uploads.push({ path, type, data: readFileSync(file) }); },
  };
  return s;
}

let n = 0;
const message = (prompt, fields = {}) => {
  const id = `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`;
  return { id, thread: id, prompt, images: [], status: 'queued', created_at: new Date(Date.now() + n).toISOString(), ...fields };
};

// Claude, faked: it says it starts a session, "writes" with `work` in its copy, and answers.
function fakeClaude(work, calls) {
  return async (prompt, { cwd, onLine, resume, signal }) => {
    calls.push({ prompt, cwd, resume });
    onLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: resume ?? `s-${calls.length}` }));
    onLine(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: join(cwd, 'notes.txt') } }] } }));
    const code = await work(cwd, signal);
    if (code) return { code, output: '' };
    onLine(JSON.stringify({ type: 'result', session_id: resume ?? `s-${calls.length}`, result: 'Tapos na.', is_error: false }));
    return { code: 0, output: '' };
  };
}

// The checks (npm) and migrations (npx) don't really run: `npm` answers as the test says.
const fakeSh = (npm = () => ({ code: 0, out: 'ok' }), ran = []) => (cmd, args, opts) => {
  if (cmd === 'npm' || cmd === 'npx') { ran.push([cmd, ...args].join(' ')); return Promise.resolve(npm(args, opts)); }
  return sh(cmd, args, opts);
};

test('a message is made in its own copy, pushed to main, and then taken by the PC\'s own folder', async () => {
  const t = await setup();
  try {
    const run = message('Magdagdag ng notes', { images: [`code/${OWNER}/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg`, 'code/someone-else/x.jpg', '../../etc/passwd'],
      files: [`code/${OWNER}/files/bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee/video.mp4`, `code/99999999-2222-3333-4444-555555555555/files/bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee/x.zip`,
        `code/${OWNER}/files/bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee/../../x.zip`] });
    const store = codeStore([run]);
    const calls = [];
    const deps = {
      store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(cwd => { writeFileSync(join(cwd, 'notes.txt'), 'bago\n'); return 0; }, calls),
      notifyCode: async (r, status) => { deps.notified = status; },
    };
    assert.equal(await runCode(deps), 'done');
    assert.equal(run.status, 'done');
    assert.equal(run.reply, 'Tapos na.');
    assert.equal(run.session_id, 's-1');
    assert.equal(deps.notified, 'done');
    const pushed = await git(t.root, 'ls-remote', 'origin', 'refs/heads/main');
    assert.equal(run.commit_sha, pushed.split(/\s/)[0], 'the commit on main is the one recorded');
    assert.equal(await git(t.root, 'log', '-1', '--format=%s', 'origin/main'), 'studio: Magdagdag ng notes');
    assert.notEqual(calls[0].cwd, t.root, 'Claude works in its own copy, not in the PC\'s folder');
    assert.ok(!existsSync(join(t.root, 'notes.txt')), 'the PC\'s folder is untouched until it goes live');
    assert.deepEqual(store.downloads, [`code/${OWNER}/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg`, `code/${OWNER}/files/bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee/video.mp4`],
      'only the owner\'s own files are fetched');
    assert.match(calls[0].prompt, /2 file\(s\)/);
    assert.ok(existsSync(join(t.home, 'files', run.id, 'video.mp4')), 'a file keeps its name, outside the copy');
    assert.ok(existsSync(join(t.home, 'files', run.id, 'larawan-1.jpg')));
    assert.deepEqual(run.reply_files, undefined, 'nothing in the outbox, nothing sent');
    const bodies = store.steps.map(s => s.body);
    assert.ok(bodies.includes('Write(notes.txt)'), bodies.join(' | '));
    assert.ok(bodies.some(b => b.startsWith('Na-push sa main')), bodies.join(' | '));
    assert.equal(deps.pendingLive, true);

    assert.deepEqual(await goLive(deps), { restart: false });
    assert.equal(readFileSync(join(t.root, 'notes.txt'), 'utf8').trim(), 'bago', 'the PC\'s folder now has the change');
    assert.ok(run.live_at);
    assert.equal(deps.pendingLive, false);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a change to the worker restarts it once the PC\'s folder has it', async () => {
  const t = await setup();
  try {
    const store = codeStore([message('Ayusin ang worker')]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(cwd => { mkdirSync(join(cwd, 'worker'), { recursive: true }); writeFileSync(join(cwd, 'worker', 'x.mjs'), '1\n'); return 0; }, []) };
    assert.equal(await runCode(deps), 'done');
    assert.deepEqual(await goLive(deps), { restart: true });
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a failed check pushes nothing, and a reply carries on in the same copy and session', async () => {
  const t = await setup();
  try {
    const first = message('Baguhin ang page');
    const store = codeStore([first]);
    const ran = [], calls = [];
    let tests = 1;     // npm test fails the first time
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(args => (args[0] === 'test' ? { code: tests, out: '1 failing' } : { code: 0, out: '' }), ran),
      claude: fakeClaude(cwd => {
        mkdirSync(join(cwd, 'web'), { recursive: true });
        writeFileSync(join(cwd, 'web', 'page.tsx'), `v${calls.length}\n`);
        return 0;
      }, calls) };
    const before = await git(t.root, 'ls-remote', 'origin', 'refs/heads/main');
    assert.equal(await runCode(deps), 'failed');
    assert.match(first.error, /npm test/);
    assert.equal(first.commit_sha, undefined);
    assert.equal(await git(t.root, 'ls-remote', 'origin', 'refs/heads/main'), before, 'nothing went to main');
    assert.ok(ran.includes('npm test'));
    assert.ok(store.steps.some(s => s.kind === 'error' && s.body.includes('1 failing')));

    const reply = message('ayusin mo', { thread: first.thread });
    store.runs.push(reply);
    tests = 0;
    assert.equal(await runCode(deps), 'done');
    assert.equal(calls[1].resume, 's-1', 'the reply carries on Claude\'s session');
    assert.equal(await git(t.root, 'rev-list', '--count', 'origin/main'), '3', 'both commits went to main: the copy was kept for the reply');
    assert.ok(ran.includes('npm run build'));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a new conversation starts from a clean main, and nothing changed means nothing pushed', async () => {
  const t = await setup();
  try {
    const first = message('Subukan');
    const store = codeStore([first]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(() => ({ code: 1, out: 'fail' })),
      claude: fakeClaude(cwd => { mkdirSync(join(cwd, 'web'), { recursive: true }); writeFileSync(join(cwd, 'web', 'a.ts'), 'x\n'); return 0; }, []) };
    assert.equal(await runCode(deps), 'failed');
    const second = message('Isang tanong lang');
    store.runs.push(second);
    deps.claude = fakeClaude(cwd => {
      assert.ok(!existsSync(join(cwd, 'web', 'a.ts')), 'the other conversation\'s unpushed change is gone');
      return 0;
    }, []);
    assert.equal(await runCode(deps), 'done');
    assert.equal(second.commit_sha, null);
    assert.ok(store.steps.some(s => s.run === second.id && s.body.startsWith('Walang binago')));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Ihinto on the page stops Claude, and nothing is pushed', async () => {
  const t = await setup();
  try {
    const run = message('Malaking pagbabago');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(async (cwd, signal) => {
        writeFileSync(join(cwd, 'notes.txt'), 'kalahati\n');
        run.stop_requested_at = new Date().toISOString();
        await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
        return 130;
      }, []) };
    const before = await git(t.root, 'ls-remote', 'origin', 'refs/heads/main');
    assert.equal(await runCode(deps), 'stopped');
    assert.equal(run.status, 'stopped');
    assert.equal(await git(t.root, 'ls-remote', 'origin', 'refs/heads/main'), before);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('the PC\'s folder is left alone when it is not on main, said once, and tried again 10 minutes later', async () => {
  const t = await setup();
  try {
    await git(t.root, 'checkout', '-q', '-b', 'feature');
    const run = message('x');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(), lastPushed: run.id, pendingLive: true };
    const now = Date.now();
    assert.deepEqual(await goLive(deps, now), {});
    assert.equal(deps.pendingLive, true, 'still waiting');
    assert.match(store.steps[0].body, /feature/);
    await goLive(deps, now + 60_000);
    await goLive(deps, now + 11 * 60_000);
    assert.equal(store.steps.length, 1, 'the conversation is told once');
    await git(t.root, 'checkout', '-q', 'main');
    assert.deepEqual(await goLive(deps, now + 22 * 60_000), { restart: false });
    assert.equal(deps.pendingLive, false);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('new worker packages that will not install keep the running worker', async () => {
  const t = await setup();
  try {
    const run = message('Bagong package');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(() => ({ code: 1, out: 'EPERM' })),
      claude: fakeClaude(cwd => {
        mkdirSync(join(cwd, 'worker'), { recursive: true });
        writeFileSync(join(cwd, 'worker', 'package-lock.json'), '{}\n');
        return 0;
      }, []) };
    // the copy's own npm ci and npm test answer as the fake says: let them pass for the push
    deps.sh = fakeSh(() => ({ code: 0, out: '' }));
    assert.equal(await runCode(deps), 'done');
    deps.sh = fakeSh(() => ({ code: 1, out: 'EPERM' }));
    assert.deepEqual(await goLive(deps), { restart: false });
    assert.ok(store.steps.some(s => s.kind === 'error' && /npm ci/.test(s.body)));
    assert.ok(run.live_at, 'the folder itself did move');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Ihinto while the checks run: nothing is pushed', async () => {
  const t = await setup();
  try {
    const run = message('Baguhin ang web');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER,
      sh: fakeSh(async args => {
        if (args[0] === 'test') {
          run.stop_requested_at = new Date().toISOString();
          await new Promise(r => setTimeout(r, 1800));      // the page's stop reaches the PC within a save (1.5 s)
        }
        return { code: 0, out: '' };
      }),
      claude: fakeClaude(cwd => { mkdirSync(join(cwd, 'web'), { recursive: true }); writeFileSync(join(cwd, 'web', 'a.ts'), '1\n'); return 0; }, []) };
    const before = await git(t.root, 'ls-remote', 'origin', 'refs/heads/main');
    assert.equal(await runCode(deps), 'stopped');
    assert.equal(await git(t.root, 'ls-remote', 'origin', 'refs/heads/main'), before);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a pushed message whose last save fails once is still saved as done, with its commit', async () => {
  const t = await setup();
  try {
    const run = message('Magdagdag');
    const store = codeStore([run]);
    const save = store.updateCode;
    let failOnce = true;
    store.updateCode = async (id, fields) => {
      if (fields.status && failOnce) { failOnce = false; throw new Error('network'); }
      return save(id, fields);
    };
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(), retryMs: 10,
      claude: fakeClaude(cwd => { writeFileSync(join(cwd, 'notes.txt'), '1\n'); return 0; }, []) };
    assert.equal(await runCode(deps), 'done');
    assert.equal(run.status, 'done');
    assert.match(run.commit_sha, /^[0-9a-f]{40}$/);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a reply whose session began and then ran out of time is not started again', async () => {
  const t = await setup();
  try {
    const first = message('Una', { status: 'done', session_id: 's-old' });
    const reply = message('ituloy', { thread: first.thread });
    const store = codeStore([first, reply]);
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: async (prompt, { resume, onLine }) => {
        calls.push(resume);
        onLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: resume }));
        return { code: 124, output: '[stopped after 120 minutes]' };
      } };
    assert.equal(await runCode(deps), 'failed');
    assert.deepEqual(calls, ['s-old'], 'one try only');
    assert.match(reply.error, /oras/);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a reply whose old session is gone starts a new one with the same message', async () => {
  const t = await setup();
  try {
    const first = message('Una', { status: 'done', session_id: 's-gone' });
    const reply = message('ituloy', { thread: first.thread });
    const store = codeStore([first, reply]);
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: async (prompt, opts) => {
        calls.push(opts.resume);
        if (opts.resume) return { code: 1, output: 'No conversation found with session ID: s-gone' };
        return fakeClaude(() => 0, [])(prompt, opts);
      } };
    assert.equal(await runCode(deps), 'done');
    assert.deepEqual(calls, ['s-gone', null]);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a message stopped before the PC took it never runs', async () => {
  const run = message('Huwag na', { stop_requested_at: new Date().toISOString() });
  let ran = false;
  const deps = { store: codeStore([run]), root: tmpdir(), home: tmpdir(), owner: OWNER, sh: fakeSh(), claude: async () => { ran = true; } };
  assert.equal(await runCode(deps), 'stopped');
  assert.ok(!ran);
  assert.match(run.error, /bago pa nasimulan/);
});

// --- No internet, and a PC that stops halfway ---

test('only the internet being out of reach counts as no internet', () => {
  for (const out of [
    "fatal: unable to access 'https://github.com/o/r.git/': Could not resolve host: github.com",
    "fatal: unable to access 'https://github.com/o/r.git/': Failed to connect to github.com port 443 after 21045 ms: Couldn't connect to server",
    "fatal: unable to access 'https://github.com/o/r.git/': Recv failure: Connection was reset",
    'npm error code ENOTFOUND\nnpm error network request to https://registry.npmjs.org/x failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org',
    'updateCode: TypeError: fetch failed',
    'failed to connect to postgres: hostname resolving error (lookup aws-0.pooler.supabase.com: no such host)',
    'API Error: Connection error.',
    'API Error: 529 {"type":"error","error":{"type":"overloaded_error"}}',
  ]) assert.ok(isOffline(out), out);
  for (const out of [
    '1 failing',
    ' ! [rejected]        HEAD -> main (fetch first)\nerror: failed to push some refs',
    "fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 403",
    'failed to connect to `host=db user=postgres`: failed SASL auth (FATAL: password authentication failed for user "postgres")',
    '[stopped after 120 minutes]',
    'Claude AI usage limit reached',
  ]) assert.ok(!isOffline(out), out);
  assert.ok(isClaudeOffline('API Error: Connection error.'));
  assert.ok(isClaudeOffline('API Error: Request timed out.'));
  assert.ok(!isClaudeOffline('The dev server failed: connect ECONNREFUSED 127.0.0.1:3000'), 'a tool\'s failed connection is not the PC\'s internet');
});

const NO_DNS = "fatal: unable to access 'https://github.com/o/r.git/': Could not resolve host: github.com";
// `git <verb>` fails for want of the internet the first `times` times (each time `then` is called, if given).
const offlineFor = (inner, verb, times, then) => (cmd, args, opts) => {
  if (cmd === 'git' && args[0] === verb && times > 0) {
    times--;
    then?.();
    return Promise.resolve({ code: 128, out: NO_DNS });
  }
  return inner(cmd, args, opts);
};

test('no internet for a while: the message waits, says so, and carries on by itself', async () => {
  const t = await setup();
  try {
    const run = message('Magdagdag');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, offlineWaits: [5],
      sh: offlineFor(offlineFor(fakeSh(), 'fetch', 2), 'push', 1),
      claude: fakeClaude(cwd => { writeFileSync(join(cwd, 'notes.txt'), '1\n'); return 0; }, []) };
    assert.equal(await runCode(deps), 'done');
    assert.equal(run.commit_sha, (await git(t.root, 'ls-remote', 'origin', 'refs/heads/main')).split(/\s/)[0]);
    const bodies = store.steps.map(s => s.body);
    assert.equal(bodies.filter(b => b.startsWith('Walang internet ang PC')).length, 2, 'once for getting main, once for the push');
    assert.equal(bodies.filter(b => b === 'Bumalik ang internet; itinutuloy.').length, 2, bodies.join(' | '));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Claude cut off by the internet carries on in its own session once it is back', async () => {
  const t = await setup();
  try {
    const run = message('Malaki');
    const store = codeStore([run]);
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, offlineWaits: [5], sh: fakeSh(),
      claude: async (prompt, opts) => {
        if (!calls.length) {
          calls.push({ prompt, resume: opts.resume });
          opts.onLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: 's-cut' }));
          writeFileSync(join(opts.cwd, 'notes.txt'), 'kalahati\n');
          opts.onLine(JSON.stringify({ type: 'result', session_id: 's-cut', result: 'API Error: Connection error.', is_error: true }));
          return { code: 1, output: '' };
        }
        return fakeClaude(cwd => { writeFileSync(join(cwd, 'notes.txt'), 'buo\n'); return 0; }, calls)(prompt, opts);
      } };
    assert.equal(await runCode(deps), 'done');
    assert.deepEqual(calls.map(c => c.resume), [null, 's-cut']);
    assert.match(calls[1].prompt, /cut off/);
    assert.equal(run.reply, 'Tapos na.');
    assert.equal(await git(t.root, 'show', 'origin/main:notes.txt'), 'buo');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Ihinto while the PC waits for the internet stops it', async () => {
  const t = await setup();
  try {
    const run = message('Huwag na');
    const store = codeStore([run]);
    let asked = false;
    const deps = { store, root: t.root, home: t.home, owner: OWNER, offlineWaits: [20],
      sh: offlineFor(fakeSh(), 'fetch', Infinity, () => { run.stop_requested_at ??= new Date().toISOString(); }),
      claude: async () => { asked = true; } };
    assert.equal(await runCode(deps), 'stopped');
    assert.equal(run.status, 'stopped');
    assert.ok(!asked, 'Claude never ran');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a message the PC was on when it stopped carries on in the same copy and session after the restart', async () => {
  const t = await setup();
  try {
    const first = message('Una');
    const store = codeStore([first]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(cwd => { writeFileSync(join(cwd, 'notes.txt'), '1\n'); return 0; }, []) };
    assert.equal(await runCode(deps), 'done');
    // The PC stops while Claude works on the reply: its half-done change is in the copy and its session saved, and the
    // worker that starts again has put the message back in line (store.mjs recoverCode).
    const cut = message('Pangalawa', { thread: first.thread, attempts: 1, session_id: 's-cut' });
    store.runs.push(cut);
    writeFileSync(join(t.home, 'code', 'half.txt'), 'kalahati\n');
    const calls = [];
    const restarted = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(cwd => { assert.ok(existsSync(join(cwd, 'half.txt')), 'the half-done change is still there'); return 0; }, calls) };
    assert.equal(await runCode(restarted), 'done');
    assert.equal(calls[0].resume, 's-cut', 'its own session, not the one before it');
    assert.match(calls[0].prompt, /cut off/);
    assert.ok(store.steps.some(s => s.run === cut.id && s.body.startsWith('Huminto ang PC')));
    assert.equal(await git(t.root, 'show', 'origin/main:half.txt'), 'kalahati');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('the PC\'s folder waits a minute for the internet, and tells the page nothing', async () => {
  const t = await setup();
  try {
    const run = message('x');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: offlineFor(fakeSh(), 'fetch', 1), lastPushed: run.id, pendingLive: true };
    const now = Date.now();
    assert.deepEqual(await goLive(deps, now), {});
    assert.equal(store.steps.length, 0);
    assert.deepEqual(await goLive(deps, now + 30_000), {}, 'not tried again yet');
    assert.deepEqual(await goLive(deps, now + 61_000), { restart: false });
    assert.equal(deps.pendingLive, false);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Ihinto still works when the database refuses every step', async () => {
  const t = await setup();
  try {
    const run = message('Malaki');
    const store = codeStore([run]);
    store.addCodeSteps = async () => { throw new Error('addCodeSteps: value too long for type character varying'); };
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(async (cwd, signal) => {
        run.stop_requested_at = new Date().toISOString();
        await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
        return 130;
      }, []) };
    assert.equal(await runCode(deps), 'stopped');
    assert.equal(run.session_id, 's-1', 'the session is still saved');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('Claude failing over a local connection fails at once: that is not the PC\'s internet', async () => {
  const t = await setup();
  try {
    const run = message('Subukan ang server');
    const store = codeStore([run]);
    let calls = 0;
    const deps = { store, root: t.root, home: t.home, owner: OWNER, offlineWaits: [5], sh: fakeSh(),
      claude: async (prompt, { onLine }) => {
        calls++;
        onLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: 's-1' }));
        onLine(JSON.stringify({ type: 'result', session_id: 's-1', result: 'connect ECONNREFUSED 127.0.0.1:3000', is_error: true }));
        return { code: 1, output: '' };
      } };
    assert.equal(await runCode(deps), 'failed');
    assert.equal(calls, 1);
    assert.match(run.error, /ECONNREFUSED/);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a message cut off in a copy that no longer holds its conversation starts over', async () => {
  const t = await setup();
  try {
    // The PC stopped while Claude was on it, and the copy no longer says it holds this conversation (a brownout
    // zeroed the file, say): the copy is put back on main, and Claude starts the message anew.
    const cut = message('Una', { attempts: 1, session_id: 's-cut' });
    const store = codeStore([cut]);
    mkdirSync(t.home, { recursive: true });
    writeFileSync(join(t.home, 'code-thread.txt'), '\0\0\0\0');
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(), claude: fakeClaude(() => 0, calls) };
    assert.equal(await runCode(deps), 'done');
    assert.equal(calls[0].resume, null, 'a new session');
    assert.doesNotMatch(calls[0].prompt, /cut off/);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

// --- "Bagong web app": the owner's own app, in its own folder, zipped for them; nothing pushed ---

// A ZIP read back the way an unzip tool would: by its central directory, each entry inflated and checked by its CRC.
async function unzip(buf) {
  const { crc32, inflateRawSync } = await import('node:zlib');
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(end >= 0, 'an end of central directory');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const flags = buf.readUInt16LE(at + 8), method = buf.readUInt16LE(at + 10), crc = buf.readUInt32LE(at + 16);
    const size = buf.readUInt32LE(at + 20), nameLen = buf.readUInt16LE(at + 28), local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    assert.ok(flags & 0x0800, 'UTF-8 names');
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    assert.equal(crc32(data) >>> 0, crc >>> 0, `${name}: its CRC`);
    out[name] = data.toString('utf8');
    at += 46 + nameLen;
  }
  return out;
}

test('a ZIP opens again to the very files, names with ñ included, and a file that will not shrink is stored', async () => {
  const random = (await import('node:crypto')).randomBytes(300);
  const zip = zipFiles([
    { name: 'index.html', data: Buffer.from('<h1>Kumusta</h1>'.repeat(50)) },
    { name: 'js/niño.js', data: Buffer.from('console.log("ñ")') },
    { name: 'blank.txt', data: Buffer.alloc(0) },
    { name: 'noise.bin', data: random },
  ]);
  const files = await unzip(zip);
  assert.deepEqual(Object.keys(files), ['index.html', 'js/niño.js', 'blank.txt', 'noise.bin']);
  assert.equal(files['index.html'], '<h1>Kumusta</h1>'.repeat(50));
  assert.equal(files['js/niño.js'], 'console.log("ñ")');
  assert.equal(files['blank.txt'], '');
  assert.ok(zip.length < 50 * 16, 'text is deflated');
});

test('the download leaves out packages, git, build caches and keys, but keeps .env.example', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-app-'));
  try {
    for (const [file, body] of [['index.html', 'x'], ['src/app.js', 'x'], ['.env', 'KEY=secret'], ['.env.local', 'KEY=secret'],
      ['.env.example', 'KEY='], ['node_modules/a/index.js', 'x'], ['src/node_modules/b.js', 'x'], ['.git/HEAD', 'x'],
      ['.next/cache', 'x'], ['.claude/settings.local.json', '{}']]) {
      mkdirSync(join(dir, file, '..'), { recursive: true });
      writeFileSync(join(dir, file), body);
    }
    assert.deepEqual(appFiles(dir), ['.env.example', 'index.html', 'src/app.js']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the web app prompt names its own folder, keeps Claude out of the repo, and pushes nothing', () => {
  const p = appPrompt({ text: 'Gumawa ng to-do list app', files: ['C:/files/r1/drawing.jpg'], outbox: 'C:/outbox/r1', dir: 'C:/apps/t1', root: 'C:/live' });
  assert.match(p, /Gumawa ng to-do list app/);
  assert.match(p, /C:\/apps\/t1/);
  assert.match(p, /C:\/files\/r1\/drawing\.jpg/);
  assert.match(p, /C:\/outbox\/r1/);
  assert.match(p, /never touch the repo/);
  assert.match(p, /zips this folder/);
  assert.doesNotMatch(p, /git commit|supabase\/migrations/);
  assert.match(appPrompt({ text: 'dagdagan ng dark mode', resume: true, dir: 'C:/apps/t1' }), /replied/);
});

test('a web app is made in its own folder, zipped to the bucket, and nothing goes to main', async () => {
  const t = await setup();
  try {
    const run = message('Gumawa ng calculator', { kind: 'app' });
    const store = codeStore([run]);
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(cwd => {
        writeFileSync(join(cwd, 'index.html'), '<h1>Calculator</h1>');
        writeFileSync(join(cwd, '.env'), 'KEY=secret');
        return 0;
      }, calls) };
    const before = await git(t.root, 'ls-remote', 'origin', 'refs/heads/main');
    assert.equal(await runCode(deps), 'done');
    assert.equal(calls[0].cwd, appDir(t.home, run.thread), 'Claude works in the app\'s own folder');
    assert.match(calls[0].prompt, /web app of their own/);
    assert.equal(run.app_zip, `code/${OWNER}/apps/${run.id}.zip`);
    assert.equal(run.commit_sha, undefined, 'nothing pushed');
    assert.equal(await git(t.root, 'ls-remote', 'origin', 'refs/heads/main'), before);
    assert.ok(!existsSync(join(t.home, 'code')), 'the repo\'s copy is never made for an app');
    assert.equal(store.uploads.length, 1);
    assert.equal(store.uploads[0].type, 'application/zip');
    assert.deepEqual(await unzip(store.uploads[0].data), { 'index.html': '<h1>Calculator</h1>' }, 'no .env in the download');
    assert.ok(existsSync(`${appDir(t.home, run.thread)}.zip`), 'a copy of the ZIP stays on the PC');

    // A reply carries on in the same folder and session, and has its own ZIP: the first stays for its download.
    const reply = message('lagyan ng kulay', { kind: 'app', thread: run.thread });
    store.runs.push(reply);
    deps.claude = fakeClaude(cwd => {
      assert.ok(existsSync(join(cwd, 'index.html')), 'the first message\'s files are still there');
      writeFileSync(join(cwd, 'style.css'), 'h1 { color: gold }');
      return 0;
    }, calls);
    assert.equal(await runCode(deps), 'done');
    assert.equal(calls[1].resume, 's-1');
    assert.equal(reply.app_zip, `code/${OWNER}/apps/${reply.id}.zip`);
    assert.deepEqual(Object.keys(await unzip(store.uploads[1].data)), ['index.html', 'style.css']);
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a web app conversation leaves the repo\'s copy as the studio conversation left it', async () => {
  const t = await setup();
  try {
    const studio = message('Baguhin ang page');
    const store = codeStore([studio]);
    const calls = [];
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(() => ({ code: 1, out: 'fail' })),
      claude: fakeClaude(cwd => { mkdirSync(join(cwd, 'web'), { recursive: true }); writeFileSync(join(cwd, 'web', 'a.ts'), 'x\n'); return 0; }, calls) };
    assert.equal(await runCode(deps), 'failed');
    store.runs.push(message('Gumawa ng app', { kind: 'app' }));
    deps.claude = fakeClaude(cwd => { writeFileSync(join(cwd, 'index.html'), 'x'); return 0; }, calls);
    assert.equal(await runCode(deps), 'done');
    const reply = message('ayusin mo', { thread: studio.thread });
    store.runs.push(reply);
    deps.sh = fakeSh();
    deps.claude = fakeClaude(cwd => {
      assert.ok(existsSync(join(cwd, 'web', 'a.ts')), 'the studio change waiting for its reply is still in the copy');
      return 0;
    }, calls);
    assert.equal(await runCode(deps), 'done');
    assert.equal(calls[2].resume, 's-1', 'the studio reply carries on its own session');
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('a web app with no files says so and makes no ZIP', async () => {
  const t = await setup();
  try {
    const run = message('Ano ang magandang framework?', { kind: 'app' });
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(), claude: fakeClaude(() => 0, []) };
    assert.equal(await runCode(deps), 'done');
    assert.equal(run.app_zip, null);
    assert.equal(store.uploads.length, 0);
    assert.ok(store.steps.some(s => s.body.startsWith('Walang file')));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

// --- Files back from Claude, and the cloud's old files ---

test('what Claude leaves in the outbox goes to the page, even when a check stops the push', async () => {
  const t = await setup();
  try {
    const run = message('Gawan mo ako ng logo at video');
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(() => ({ code: 1, out: 'test failed' })),
      claude: fakeClaude(cwd => {
        const outbox = join(t.home, 'outbox', run.id);
        writeFileSync(join(outbox, 'Logo ko (bago).png'), 'png');
        mkdirSync(join(outbox, 'mga clip'));
        writeFileSync(join(outbox, 'mga clip', 'una.mp4'), 'mp4');
        writeFileSync(join(outbox, 'walang-laman.txt'), '');
        mkdirSync(join(cwd, 'web'), { recursive: true });
        writeFileSync(join(cwd, 'web', 'a.ts'), 'x\n');
        return 0;
      }, []) };
    assert.equal(await runCode(deps), 'failed', 'the check failed');
    assert.deepEqual(run.reply_files, [`code/${OWNER}/out/${run.id}/Logo-ko-bago.png`, `code/${OWNER}/out/${run.id}/mga-clip-una.mp4`]);
    assert.deepEqual(store.uploads.map(u => u.type), ['image/png', 'video/mp4']);
    assert.ok(store.steps.some(s => s.body.startsWith('Naipadala ang 2 file')));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('the outbox sends at most twenty files, none over 50 MB, and says where the rest are on the PC', async () => {
  const t = await setup();
  try {
    const run = message('Gawan mo ako ng maraming larawan', { kind: 'app' });
    const store = codeStore([run]);
    const deps = { store, root: t.root, home: t.home, owner: OWNER, sh: fakeSh(),
      claude: fakeClaude(() => {
        const outbox = join(t.home, 'outbox', run.id);
        for (let i = 0; i < OUT_MAX + 2; i++) writeFileSync(join(outbox, `p${String(i).padStart(2, '0')}.png`), 'x');
        writeFileSync(join(outbox, 'big.mp4'), Buffer.alloc(52_428_801));
        return 0;
      }, []) };
    assert.equal(await runCode(deps), 'done');
    assert.equal(run.reply_files.length, OUT_MAX);
    assert.ok(!run.reply_files.some(p => p.endsWith('big.mp4')));
    const errors = store.steps.filter(s => s.kind === 'error').map(s => s.body);
    assert.ok(errors.some(b => /big\.mp4 para sa cloud[^]*Nasa PC ito/.test(b)), errors.join(' | '));
    assert.ok(errors.some(b => b.startsWith(`Lampas ${OUT_MAX} file`)), errors.join(' | '));
  } finally { rmSync(t.base, { recursive: true, force: true }); }
});

test('three days after a message ends its files leave the cloud; an upload no message names goes a day later', async () => {
  const NOW = Date.parse('2026-12-20T12:00:00Z');
  const ago = ms => new Date(NOW - ms).toISOString();
  const U = n => `${String(n).repeat(8)}-bbbb-cccc-dddd-eeeeeeeeeeee`;
  const old = { id: 'r1', images: [`code/${OWNER}/${U(1)}.jpg`], files: [`code/${OWNER}/files/${U(2)}/video.mp4`],
    reply_files: [`code/${OWNER}/out/r1/sagot.zip`], finished_at: ago(FILES_KEEP_MS + 1) };
  const fresh = { id: 'r2', images: [], files: [`code/${OWNER}/files/${U(3)}/doc.pdf`], reply_files: [], finished_at: ago(60_000) };
  const removed = [], marked = [];
  const store = {
    async codeFilesDue(before) { return [old, fresh].filter(r => r.finished_at < before && !r.files_removed_at); },
    async codeFilesNamed() { return [old, fresh].filter(r => !r.files_removed_at).flatMap(r => r.files); },
    async codeUploads(skip) {
      return [
        { path: `code/${OWNER}/files/${U(4)}/lost.mp4`, created_at: ago(2 * 86_400_000) },     // never sent, 2 days
        { path: `code/${OWNER}/files/${U(5)}/new.mp4`, created_at: ago(3_600_000) },           // still being sent
        ...[old, fresh].flatMap(r => r.files).filter(p => !skip.has(p.slice(0, p.lastIndexOf('/')))).map(path => ({ path, created_at: ago(0) })),
      ];
    },
    async remove(paths) { removed.push(...paths); },
    async markCodeFilesRemoved(ids, at) { marked.push(...ids); for (const r of [old, fresh]) if (ids.includes(r.id)) r.files_removed_at = at; },
  };
  const deps = { store, owner: OWNER, log: () => {} };
  assert.equal(await removeOldFiles(deps, NOW), 4);
  assert.deepEqual(removed.sort(), [old.images[0], old.files[0], old.reply_files[0], `code/${OWNER}/files/${U(4)}/lost.mp4`].sort());
  assert.deepEqual(marked, ['r1'], 'the fresh message keeps its files');
  assert.equal(deps.codeFilesAt, NOW);
  removed.length = 0;
  assert.equal(await removeOldFiles(deps, NOW + 60_000), 1, 'once out, a message is never looked at again');
  assert.deepEqual(removed, [`code/${OWNER}/files/${U(4)}/lost.mp4`]);
});
