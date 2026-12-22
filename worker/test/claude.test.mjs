import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claudeArgs, childEnv } from '../lib/claude.mjs';

const after = (args, flag) => args[args.indexOf(flag) + 1];

test('the script stage reads and searches the web, writes only drafts, and has no shell', () => {
  const a = claudeArgs('script');
  assert.ok(!a.includes('bypassPermissions'));
  assert.equal(after(a, '--permission-mode'), 'dontAsk');
  const tools = after(a, '--tools').split(',');
  assert.ok(!tools.includes('Bash') && !tools.includes('PowerShell'), tools.join());
  for (const t of ['Read', 'WebSearch', 'WebFetch', 'Write']) assert.ok(tools.includes(t), t);
  const allowed = after(a, '--allowedTools').split(',');
  assert.ok(allowed.includes('Edit(./reels/_drafts/**)'));
  assert.ok(!allowed.some(t => t === 'Edit' || t === 'Write'), 'file writes are limited to the drafts folder');
  const denied = after(a, '--disallowedTools').split(',');
  for (const d of ['Read(./**/.env)', 'Read(./**/.env.*)']) assert.ok(denied.includes(d), `the secret files are unreadable: ${d}`);
});

test('the render stage keeps full rights (it records, animates and renders)', () => {
  const a = claudeArgs('render');
  assert.equal(after(a, '--permission-mode'), 'bypassPermissions');
  assert.ok(!a.includes('--tools'));
});

test('Opus 5.6 writes the script and Fable makes the video; the other stages keep the default model', () => {
  assert.equal(after(claudeArgs('script'), '--model'), 'claude-opus-5-6');
  assert.equal(after(claudeArgs('render'), '--model'), 'claude-fable-5-2');
  for (const s of ['report', 'code']) assert.ok(!claudeArgs(s).includes('--model'), s);
});

test('both run headless with JSON output', () => {
  for (const s of ['script', 'render']) {
    const a = claudeArgs(s);
    assert.equal(a[0], '-p');
    assert.equal(after(a, '--output-format'), 'json');
  }
  assert.throws(() => claudeArgs('other'), /stage/);
});

test('childEnv passes the environment on without the Supabase keys', () => {
  process.env.SUPABASE_SECRET_KEY_TEST = 'x';
  try {
    const env = childEnv();
    assert.ok(!Object.keys(env).some(k => k.startsWith('SUPABASE_')));
    assert.equal(env.PATH ?? env.Path, process.env.PATH ?? process.env.Path);
  } finally { delete process.env.SUPABASE_SECRET_KEY_TEST; }
});

test('the report stage has no shell and no web, and writes only reports', () => {
  const args = claudeArgs('report');
  const after = flag => args[args.indexOf(flag) + 1];
  assert.equal(after('--permission-mode'), 'dontAsk');
  assert.deepEqual(after('--tools').split(','), ['Read', 'Glob', 'Grep', 'Write', 'Edit']);
  assert.ok(after('--allowedTools').split(',').includes('Edit(./reels/_reports/**)'));
  assert.ok(after('--disallowedTools').includes('Read(./**/.env)'));
});

test('childEnv keeps the Facebook page token from Claude too', () => {
  process.env.FB_PAGE_TOKEN = 'x';
  try {
    assert.ok(!('FB_PAGE_TOKEN' in childEnv()));
  } finally { delete process.env.FB_PAGE_TOKEN; }
});

test('the code stage streams each step, has full rights, and carries on a conversation\'s session', () => {
  const a = claudeArgs('code');
  assert.equal(a[0], '-p');
  assert.equal(after(a, '--output-format'), 'stream-json');
  assert.ok(a.includes('--verbose'), 'stream-json needs --verbose with -p');
  assert.equal(after(a, '--permission-mode'), 'bypassPermissions');
  assert.ok(!a.includes('--resume'));
  assert.equal(after(claudeArgs('code', { resume: 's1' }), '--resume'), 's1');
});
