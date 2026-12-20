import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_MAX_BYTES, MAX_IMAGES, blocks, doneText, elapsed, imageKind, imagesProblem, marks, mergeSteps, parseKind, parsePrompt, threadsOf, zipName } from './code.ts';

test('a message needs words, and not too many', () => {
  assert.deepEqual(parsePrompt('  Gawing asul ang button  '), { prompt: 'Gawing asul ang button' });
  assert.ok('error' in parsePrompt('   '));
  assert.ok('error' in parsePrompt('x'.repeat(20_001)));
});

test('a picture is known by its first bytes, not its name', () => {
  assert.equal(imageKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0])), 'jpg');
  assert.equal(imageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), 'png');
  assert.equal(imageKind(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), 'webp');
  assert.equal(imageKind(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(imageKind(new Uint8Array([])), null);
});

test('pictures: at most four, each and all under the limits', () => {
  assert.equal(imagesProblem([]), null);
  assert.equal(imagesProblem([500_000, 500_000, 500_000]), null);
  assert.match(imagesProblem(Array(MAX_IMAGES + 1).fill(1))!, /Hanggang 4/);
  assert.match(imagesProblem([IMAGE_MAX_BYTES + 1])!, /malaki/);
  assert.match(imagesProblem([1_400_000, 1_400_000, 1_400_000])!, /pagsasamahin/);
});

test('the end of a finished message says where its change is', () => {
  const studio = { kind: 'studio' as const, app_zip: null };
  assert.equal(doneText({ ...studio, status: 'running', commit_sha: null, live_at: null }), null);
  assert.equal(doneText({ ...studio, status: 'done', commit_sha: null, live_at: null }), 'Walang binago sa code.');
  assert.match(doneText({ ...studio, status: 'done', commit_sha: 'abc', live_at: null })!, /Ilalapat sa PC/);
  assert.match(doneText({ ...studio, status: 'done', commit_sha: 'abc', live_at: '2026-12-17T00:00:00Z' })!, /nasa PC na rin/);
  assert.match(doneText({ kind: 'app', app_zip: 'code/x/apps/y.zip', status: 'done', commit_sha: null, live_at: null })!, /code ng app/);
  assert.match(doneText({ kind: 'app', app_zip: null, status: 'done', commit_sha: null, live_at: null })!, /Walang file/);
});

test('only "app" makes a web app conversation; anything else is a change to the studio', () => {
  assert.equal(parseKind('app'), 'app');
  for (const v of ['studio', '', null, 'APP', 'admin']) assert.equal(parseKind(v), 'studio');
});

test('Claude\'s code blocks come apart from its words, each to copy on its own', () => {
  assert.deepEqual(blocks('Narito:\n\n```html\n<h1>Hi</h1>\n<p>x</p>\n```\n\nI-save bilang index.html.'), [
    { kind: 'text', text: 'Narito:' }, { kind: 'code', lang: 'html', text: '<h1>Hi</h1>\n<p>x</p>' },
    { kind: 'text', text: 'I-save bilang index.html.' },
  ]);
  assert.deepEqual(blocks('Walang block, `x` lang.'), [{ kind: 'text', text: 'Walang block, `x` lang.' }]);
  assert.deepEqual(blocks('Simula:\n```js\nconsole.log(1)\n'), [{ kind: 'text', text: 'Simula:' }, { kind: 'code', lang: 'js', text: 'console.log(1)' }],
    'a block left open runs to the end');
  assert.deepEqual(blocks('```\na\n```\n```css\nb {}\n```').map(b => b.kind === 'code' && b.lang), ['', 'css']);
  assert.deepEqual(blocks(''), []);
});

test('the download is named by the conversation\'s first words, in plain letters', () => {
  assert.equal(zipName('Gumawa ng To-Do list na may dark mode'), 'gumawa-ng-to-do-list-na-may-dark-mode.zip');
  assert.equal(zipName('Ñoño app'), 'nono-app.zip');
  assert.equal(zipName('!!!'), 'web-app.zip');
  assert.ok(zipName('x'.repeat(200)).length <= 52);
});

test('the time it has been working reads like the terminal', () => {
  assert.equal(elapsed(-5), '0s');
  assert.equal(elapsed(45_900), '45s');
  assert.equal(elapsed(133_000), '2m 13s');
  assert.equal(elapsed(3_720_000), '1h 02m');
});

test('conversations are named by their first message and sorted by their newest', () => {
  const runs = [
    { id: 'a', thread: 'a', prompt: 'Una\n  na usapan', status: 'done' as const, created_at: '2026-12-17T01:00:00Z' },
    { id: 'b', thread: 'b', prompt: 'Pangalawa', status: 'done' as const, created_at: '2026-12-17T02:00:00Z' },
    { id: 'c', thread: 'a', prompt: 'ituloy', status: 'running' as const, created_at: '2026-12-17T03:00:00Z' },
  ];
  assert.deepEqual(threadsOf([...runs, { id: 'd', thread: 'd', kind: 'app', prompt: 'Calculator', status: 'queued', created_at: '2026-12-17T04:00:00Z' }]), [
    { thread: 'd', title: 'Calculator', kind: 'app', status: 'queued', at: '2026-12-17T04:00:00Z', messages: 1 },
    { thread: 'a', title: 'Una na usapan', kind: 'studio', status: 'running', at: '2026-12-17T03:00:00Z', messages: 2 },
    { thread: 'b', title: 'Pangalawa', kind: 'studio', status: 'done', at: '2026-12-17T02:00:00Z', messages: 1 },
  ]);
});

test('new steps join the page in order, each once', () => {
  const s = (id: number) => ({ id, run: 'r', kind: 'tool' as const, body: `#${id}` });
  assert.deepEqual(mergeSteps([s(1), s(2)], [s(2), s(4), s(3)]).map(x => x.id), [1, 2, 3, 4]);
});

test('bold, code and headings in Claude\'s words show as such, the rest as it is', () => {
  assert.deepEqual(marks('Ang **NAV** sa `web/lib/nav.ts`:\n## Tapos\n2 * 3'), [
    { kind: 'text', text: 'Ang ' }, { kind: 'bold', text: 'NAV' }, { kind: 'text', text: ' sa ' },
    { kind: 'code', text: 'web/lib/nav.ts' }, { kind: 'text', text: ':\n' }, { kind: 'bold', text: 'Tapos' }, { kind: 'text', text: '\n2 * 3' },
  ]);
  assert.deepEqual(marks('<b>hi</b>'), [{ kind: 'text', text: '<b>hi</b>' }]);
  assert.deepEqual(marks(''), []);
});
