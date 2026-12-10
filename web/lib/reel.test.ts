// node --test lib/reel.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_LABEL, WORKING, estimateSeconds, retryStatus, canDelete, cleanScript, pcState, LANGUAGES, parseLanguage } from './reel.ts';

test('estimateSeconds reads at 2.75 words a second', () => {
  assert.equal(estimateSeconds(['one two three', 'four five']), 2);
  assert.equal(estimateSeconds(Array(11).fill('one two three four five six seven eight nine ten')), 40);
  assert.equal(estimateSeconds([]), 0);
});

test('retryStatus restarts from the script when there is none, else from the video', () => {
  assert.equal(retryStatus({ script: null, feedback: null }), 'queued');
  assert.equal(retryStatus({ script: ['a'], feedback: null }), 'approved');
});

test('retryStatus retries a failed rewrite instead of rendering the script the owner sent back', () => {
  assert.equal(retryStatus({ script: ['the rejected script'], feedback: 'Mas nakakatakot' }), 'revise');
});

test('STATUS_LABEL names all 8 statuses', () => {
  assert.deepEqual(Object.keys(STATUS_LABEL).sort(),
    ['approved', 'done', 'failed', 'queued', 'rendering', 'revise', 'script_ready', 'scripting']);
  assert.ok(Object.values(STATUS_LABEL).every(l => l.length > 0));
});

test('a reel the PC is working on cannot be deleted', () => {
  for (const s of WORKING) assert.equal(canDelete(s), !['scripting', 'rendering'].includes(s), s);
  assert.equal(canDelete('done'), true);
  assert.equal(canDelete('failed'), true);
  assert.equal(canDelete('script_ready'), true);
});

test('cleanScript trims lines, drops empty ones and checks the length', () => {
  const lines = ['  Una.  ', '', 'Dalawa.', 'Tatlo.', ' ', 'Apat.', 'Lima.', 'Anim.'];
  assert.deepEqual(cleanScript(lines), ['Una.', 'Dalawa.', 'Tatlo.', 'Apat.', 'Lima.', 'Anim.']);
  assert.throws(() => cleanScript(['a', 'b', 'c']), { message: 'A script needs 6 to 20 lines; this one has 3.' });
  assert.throws(() => cleanScript(Array(21).fill('x')), { message: 'A script needs 6 to 20 lines; this one has 21.' });
  assert.throws(() => cleanScript(['a', 'b', 'c', 'd', 'e', 'x'.repeat(501)]), { message: 'Line 6 is too long (over 500 characters).' });
});

test('pcState: a recent heartbeat is online, even one a little ahead of this clock', () => {
  const now = Date.parse('2026-12-10T06:00:00Z');
  assert.deepEqual(pcState('2026-12-10T05:59:30Z', now), { online: true, ago: 30_000 });
  assert.deepEqual(pcState('2026-12-10T06:00:02Z', now), { online: true, ago: 0 });
  assert.deepEqual(pcState('2026-12-10T05:55:00Z', now), { online: false, ago: 300_000 });
  assert.deepEqual(pcState('1970-01-01T00:00:00Z', now), { online: false, ago: null });
  assert.deepEqual(pcState(undefined, now), { online: false, ago: null });
});

test('LANGUAGES offers pure Tagalog first (the default) and English, and parseLanguage accepts only those', () => {
  assert.deepEqual(LANGUAGES.map(l => l.value), ['tagalog', 'english']);
  assert.equal(parseLanguage('tagalog'), 'tagalog');
  assert.equal(parseLanguage('english'), 'english');
  assert.equal(parseLanguage('taglish'), null);
  assert.equal(parseLanguage(''), null);
});
