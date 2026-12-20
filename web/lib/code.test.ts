import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FILE_MAX_BYTES, MAX_FILES, blocks, doneText, elapsed, fileKind, fileName, fileUrl, filesProblem, isCodeFile, isOwnFile, marks, mergeSteps, parseKind, parsePrompt, safeName, threadsOf, typeOf, zipName } from './code.ts';

test('a message needs words, and not too many', () => {
  assert.deepEqual(parsePrompt('  Gawing asul ang button  '), { prompt: 'Gawing asul ang button' });
  assert.ok('error' in parsePrompt('   '));
  assert.ok('error' in parsePrompt('x'.repeat(20_001)));
});

const ME = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const U = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

test('files: at most ten, none empty, each under the bucket\'s 50 MB and all under 100 MB', () => {
  assert.equal(filesProblem([]), null);
  assert.equal(filesProblem([FILE_MAX_BYTES, 40_000_000]), null, 'a 50 MB video fits');
  assert.match(filesProblem(Array(MAX_FILES + 1).fill(1))!, /Hanggang 10/);
  assert.match(filesProblem([0])!, /Walang laman/);
  assert.match(filesProblem([Number.NaN])!, /Walang laman/);
  assert.match(filesProblem([FILE_MAX_BYTES + 1])!, /lampas 50 MB/);
  assert.match(filesProblem([45_000_000, 45_000_000, 45_000_000])!, /pagsasamahin/);
});

test('a file keeps its name in plain letters, and its extension, whatever the phone called it', () => {
  assert.equal(safeName('Ñoño report (1).pdf'), 'Nono-report-1.pdf');
  assert.equal(safeName('C:\\Users\\x\\Larawan ko.JPG'), 'Larawan-ko.JPG');
  assert.equal(safeName('../../etc/passwd'), 'passwd');
  assert.equal(safeName('.env'), 'env');
  assert.equal(safeName('mga video - final .mp4'), 'mga-video-final.mp4');
  assert.equal(safeName('???'), 'file');
  assert.equal(safeName('con.txt'), 'file-con.txt', 'a Windows device name is not a file');
  const long = safeName(`${'a'.repeat(300)}.mp4`);
  assert.equal(long.length, 100);
  assert.ok(long.endsWith('.mp4'));
});

test('only the owner\'s own uploads count as theirs; the page serves only the Code page\'s files', () => {
  assert.ok(isOwnFile(ME, `code/${ME}/files/${U}/video.mp4`));
  assert.ok(!isOwnFile(ME, `code/${OTHER}/files/${U}/video.mp4`), 'not someone else\'s');
  assert.ok(!isOwnFile(ME, `code/${ME}/files/${U}/../../x.mp4`));
  assert.ok(!isOwnFile(ME, `code/${ME}/out/${U}/x.zip`), 'what Claude sent is not an upload');
  assert.ok(!isOwnFile(ME, `code/${ME}/files/${U}/.env`));
  assert.ok(isCodeFile(`code/${ME}/files/${U}/video.mp4`));
  assert.ok(isCodeFile(`code/${ME}/out/${U}/sagot.zip`));
  assert.ok(isCodeFile(`code/${ME}/${U}.jpg`), 'a screenshot of before');
  for (const p of [`${U}/reel.mp4`, `code/${ME}/apps/${U}.zip`, `code/${ME}/files/${U}/a/b.mp4`, `code/${ME}/out/${U}/..`, 'code/x/files/y/z.png']) {
    assert.ok(!isCodeFile(p), p);
  }
});

test('a file shows as a picture, a video or a sound by its extension, and anything else downloads', () => {
  assert.equal(fileKind('a.JPG'), 'image');
  assert.equal(fileKind('clip.mov'), 'video');
  assert.equal(fileKind('boses.mp3'), 'audio');
  assert.equal(fileKind('code.zip'), 'file');
  assert.equal(fileKind('drawing.svg'), 'file', 'an SVG can run script: a download, never shown');
  assert.equal(typeOf('page.html'), 'application/octet-stream', 'a web page never opens as one');
  assert.equal(typeOf('noext'), 'application/octet-stream');
  assert.equal(typeOf('x.pdf'), 'application/pdf');
  assert.equal(fileName(`code/${ME}/out/${U}/sagot.zip`), 'sagot.zip');
  assert.equal(fileUrl(`code/${ME}/out/${U}/sagot.zip`), `/code/file/${ME}/out/${U}/sagot.zip`);
  assert.equal(fileUrl(`code/${ME}/out/${U}/sagot.zip`, true), `/code/file/${ME}/out/${U}/sagot.zip?dl=1`);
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
