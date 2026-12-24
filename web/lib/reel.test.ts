// node --test lib/reel.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvedLength, brief, splitLine, STATUS_LABEL, minutesLength, lengthMinutes, makingMinutes, WORKING, estimateSeconds, estimateSlowSeconds, wordCount, newReel, retryStatus, canDelete, cleanScript, pcState, LANGUAGES, parseLanguage, STEPS, renderProgress, ENGINES, headline, parseStyle, LENGTHS, parseLength, lengthOf, KINDS, parseKind, canContinue, folderName, currentFolder, folderPath, folderOptions, FOLDER_NAME_MAX, WORDS_PER_SECOND, PAUSE_SECONDS, readSeconds, scriptLength, queuedReel, URI, parseUri, statusLabel, isVoice, VOICES, durationText, pipeline, failedStep, LENGTH_CHIPS, lengthChip, RATIOS, parseRatio, frameClass, type Step } from './reel.ts';
import { parseOwnScript } from './script.ts';

test('estimateSeconds reads at 2.75 words a second in English and 2.35 in Tagalog (the worker tables), 2.3 at the slowest', () => {
  assert.equal(estimateSeconds(['one two three', 'four five'], 'english'), 2);
  assert.equal(estimateSeconds(Array(11).fill('one two three four five six seven eight nine ten'), 'english'), 40);
  assert.equal(estimateSeconds([], 'english'), 0);
  const w = (n: number) => [Array.from({ length: n }, (_, i) => `w${i}`).join(' ')];
  assert.equal(estimateSeconds(w(235), 'tagalog'), 100);
  assert.equal(estimateSeconds(w(220), 'tagalog'), 94, 'the top of a 90s Tagalog script is inside 80 to 100 s');
  assert.equal(estimateSeconds(w(200), 'tagalog'), 85);
  assert.equal(estimateSlowSeconds(w(200), 'tagalog'), 87, 'a scary 90s script is not short either');
  assert.equal(estimateSlowSeconds(w(275), 'english'), 100);
  assert.equal(estimateSeconds(['[lola] Sino ’yan?'], 'tagalog'), 1, 'a voice tag is not a word');
  assert.equal(wordCount(['[lola|scared, trembling, whispering] Sino ’yan?']), 2, 'nor is how the line is acted');
});

test('a Tagalog Drama is read slower, with longer rests: the form, the approval screen and the length all say so', () => {
  // a take shaped like the 2026-12-21 one: 14 lines of 9 words and 16 of 8 (254 words, 30 lines) ran 126.7 s
  const take = Array.from({ length: 30 }, (_, i) => Array.from({ length: i < 14 ? 9 : 8 }, (_, j) => `w${i}${j}`).join(' '));
  assert.equal(wordCount(take), 254);
  assert.equal(readSeconds(take, 'tagalog', 'drama'), 127);
  assert.equal(estimateSeconds(take, 'tagalog', 'drama'), 127);
  assert.equal(estimateSlowSeconds(take, 'tagalog', 'drama'), 127);
  assert.equal(readSeconds(take, 'tagalog', 'araw-araw'), readSeconds(take, 'tagalog'), 'any other Uri as before');
  assert.equal(estimateSeconds(take, 'english', 'drama'), estimateSeconds(take, 'english'), 'English keeps its own pace');
  assert.equal(scriptLength(take, 'tagalog'), '120s', '254 words: 98 s of words and 10.5 s of rests');
  assert.equal(scriptLength(take, 'tagalog', 'drama'), '150s');
  const long = Array.from({ length: 40 }, (_, i) => Array.from({ length: 10 }, (_, j) => `w${i}${j}`).join(' '));
  assert.equal(scriptLength(long, 'tagalog'), '180s');
  assert.equal(scriptLength(long, 'tagalog', 'drama'), '210s', '400 words: 157 s of words and 37 s of rests, 194 s');
  // a short Drama draft (the worker asks for 60 to 75 words in at most 17 sentences) is not marked too short or too
  // long for 30 to 45 s
  for (const [n, each] of [[15, 5], [17, 4], [6, 10]]) {
    const short = Array.from({ length: n }, (_, i) => Array.from({ length: each }, (_, j) => `w${i}${j}`).join(' '));
    assert.ok(estimateSlowSeconds(short, 'tagalog', 'drama') >= 28 && estimateSeconds(short, 'tagalog', 'drama') <= 45, `${n} lines of ${each}`);
  }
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
  assert.throws(() => cleanScript(['a', 'b', 'c']), { message: 'A script needs at least 6 lines; this one has 3.' });
  assert.equal(cleanScript(Array(2000).fill('x')).length, 2000, 'as many lines as the owner writes');
  const long = 'salita '.repeat(300).trim();
  assert.equal(cleanScript(['a', 'b', 'c', 'd', 'e', long]).slice(5).join(' '), long, 'a long line is split, never refused or cut');
});

test('splitLine: every word stays, in order, with the voice tag on each part', () => {
  const words = Array.from({ length: 900 }, (_, i) => `salita${i}${i % 40 === 39 ? ',' : ''}`).join(' ');
  for (const tag of ['', '[lola] ', `[lola|${'takot '.repeat(100).trim()}] `]) {
    const parts = splitLine(tag + words);
    assert.ok(parts.length > 5 && parts.every(p => p.startsWith(tag) && p.length - tag.length <= 500));
    assert.equal(parts.map(p => p.slice(tag.length)).join(' '), words);
    assert.deepEqual(parts.flatMap(splitLine), parts, 'split once is enough');
  }
  assert.equal(splitLine('🔥'.repeat(600)).join(''), '🔥'.repeat(600), 'a letter is never cut in half');
});

test('approvedLength: a script grown well past its length gets the length its words need', () => {
  const reel = { length: 'short', language: 'tagalog', uri: null } as const;
  assert.equal(approvedLength(reel, Array(10).fill('isa dalawa tatlo apat lima anim pito walo')), 'short');
  assert.equal(approvedLength(reel, Array(100).fill('isa dalawa tatlo apat lima anim pito walo')), '360s');
  assert.equal(scriptLength(Array(3_000_000).fill('a'), 'tagalog'), '999990s', 'never more than the database holds');
});

test('brief: the start of a long text on one line; a short one as it is', () => {
  assert.equal(brief('Alamat ng\nPinya'), 'Alamat ng Pinya');
  const b = brief('salita '.repeat(100_000));
  assert.ok(Array.from(b).length <= 160 && b.endsWith('…'));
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

const T = Date.parse('2026-12-10T07:30:00Z'), m = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

test('STEPS are the five video steps with their typical minutes, 20 in all', () => {
  assert.deepEqual(STEPS.map(s => s.value), ['voice', 'animation', 'frames', 'post', 'upload']);
  assert.equal(STEPS.reduce((n, s) => n + s.minutes, 0), 20);
});

test('renderProgress: a reel from a worker without steps shows the first step, 0%, no times', () => {
  const p = renderProgress(null, null, T);
  assert.equal(p.percent, 0);
  assert.equal(p.minutesLeft, 20);
  assert.deepEqual(p.steps[0], { label: 'Recording the voice', state: 'now', took: null, ago: null });
  assert.deepEqual(p.steps.slice(1).map(s => s.state), ['next', 'next', 'next', 'next']);
});

test('renderProgress: done steps show how long they took, the current one how long ago it started', () => {
  const p = renderProgress('animation', { voice: iso(T), animation: iso(T + 3 * m) }, T + 9 * m);
  assert.equal(p.percent, 45);
  assert.equal(p.minutesLeft, 11);
  assert.deepEqual(p.steps[0], { label: 'Voice recorded', state: 'done', took: 3, ago: null });
  assert.equal(p.steps[1].label, 'Animating the scenes');
  assert.equal(p.steps[1].state, 'now');
  assert.equal(p.steps[1].ago, 6);
});

test('renderProgress: a step that runs long counts at most 90% of its time', () => {
  const p = renderProgress('voice', { voice: iso(T) }, T + 10 * m);
  assert.equal(p.percent, 14);
  assert.equal(p.minutesLeft, 17);
});

test('renderProgress: never 100% before the reel is done, and at least a minute left', () => {
  const p = renderProgress('upload', { upload: iso(T) }, T + 5 * m);
  assert.equal(p.percent, 99);
  assert.equal(p.minutesLeft, 1);
});

test('renderProgress: a step the folder never showed is done with no time', () => {
  const p = renderProgress('post', { voice: iso(T), animation: iso(T + 3 * m), post: iso(T + 16 * m) }, T + 16 * m);
  assert.equal(p.steps[1].took, null);
  assert.deepEqual([p.steps[2].state, p.steps[2].took], ['done', null]);
});

test('a new reel is left to Claude unless the owner picks a style', () => {
  assert.equal(ENGINES[0].value, 'auto');
  assert.match(ENGINES[0].label, /Ikaw na ang bahala/);
  assert.deepEqual(ENGINES.slice(1).map(e => e.value), ['stick-figure', 'zach-d-films', 'bayan', 'pinta']);
});

test('headline shows the story Claude chose with the prompt under it, else the topic alone', () => {
  assert.deepEqual(headline({ topic: 'gumawa ka ng reel na pang-1M views', title: 'Ang Nuno sa Punso' }),
    { title: 'Ang Nuno sa Punso', prompt: 'gumawa ka ng reel na pang-1M views' });
  assert.deepEqual(headline({ topic: 'Alamat ng Pinya', title: null }), { title: 'Alamat ng Pinya', prompt: null });
});

test('headline leaves the prompt out when it only repeats the story', () => {
  assert.deepEqual(headline({ topic: 'Alamat ng Pinya', title: 'Alamat ng Pinya' }), { title: 'Alamat ng Pinya', prompt: null });
  assert.deepEqual(headline({ topic: '  alamat ng pinya! ', title: 'Alamat ng Pinya' }), { title: 'Alamat ng Pinya', prompt: null });
});

test('a style to make the video in is one of the real styles, never "Ikaw na ang bahala"', () => {
  assert.equal(parseStyle('zach-d-films'), 'zach-d-films');
  assert.equal(parseStyle('stick-figure'), 'stick-figure');
  assert.equal(parseStyle('bayan'), 'bayan');
  assert.equal(parseStyle('pinta'), 'pinta');
  assert.equal(parseStyle('auto'), null);
  assert.equal(parseStyle('3d'), null);
});

test('LENGTHS offer the short reel first (the default, as before) and three longer ones, each with more lines', () => {
  assert.deepEqual(LENGTHS.map(l => l.value), ['short', '60s', '90s', 'long']);
  assert.deepEqual(LENGTHS.map(l => l.seconds), [[30, 45], [50, 70], [80, 100], [120, 180]]);
  for (let i = 1; i < LENGTHS.length; i++) assert.ok(LENGTHS[i].lines[1] > LENGTHS[i - 1].lines[1] && LENGTHS[i].scale > LENGTHS[i - 1].scale);
  assert.equal(parseLength('90s'), '90s');
  assert.equal(parseLength('3m'), null);
  assert.equal(lengthOf(undefined).value, 'short', 'a reel from before the choice is short');
});

test('KINDS are one story (the default) or episodes, and parseKind accepts only those', () => {
  assert.deepEqual(KINDS.map(k => k.value), ['single', 'series']);
  assert.equal(parseKind('series'), 'series');
  assert.equal(parseKind('season'), null);
});

test('cleanScript checks the line count for the reel length', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `Linya ${i + 1}.`);
  assert.equal(cleanScript(lines(25)).length, 25);
  assert.equal(cleanScript(lines(25), '60s').length, 25);
  assert.throws(() => cleanScript(lines(10), 'long'), /A script needs at least 16 lines; this one has 10/);
});

test('renderProgress: a longer reel takes longer at every step, so the bar moves slower and more time is left', () => {
  const now = Date.parse('2026-12-11T10:00:00Z');
  const times = { voice: '2026-12-11T09:58:00Z' };
  const short = renderProgress('voice', times, now), long = renderProgress('voice', times, now, 'long');
  assert.equal(short.minutesLeft, 18);
  assert.equal(long.minutesLeft, 78);
  assert.ok(long.percent < short.percent);
});

test('the next episode can be made once this episode has an approved script, and only for a story in episodes', () => {
  const ep = { series: 's', episode: 1, script: ['Isa.'] };
  for (const status of ['approved', 'rendering', 'done'] as const) assert.ok(canContinue({ ...ep, status }), status);
  for (const status of ['queued', 'scripting', 'script_ready', 'revise', 'failed'] as const) assert.ok(!canContinue({ ...ep, status }), status);
  assert.ok(!canContinue({ series: null, episode: null, script: ['Isa.'], status: 'done' }), 'a single story has no next episode');
  assert.ok(!canContinue({ ...ep, script: null, status: 'done' }));
});

test('folderName tidies the spaces and keeps 1 to 60 characters', () => {
  assert.equal(folderName('  Mga   Aswang  '), 'Mga Aswang');
  assert.equal(folderName('Tikbalang\nseries'), 'Tikbalang series');
  assert.equal(folderName('x'.repeat(FOLDER_NAME_MAX)), 'x'.repeat(60));
  assert.equal(folderName('x'.repeat(FOLDER_NAME_MAX + 1)), null);
  assert.equal(folderName('   '), null);
  assert.equal(folderName(''), null);
});

const TREE = [
  { id: 'mito', name: 'Mito', parent: null },
  { id: 'aswang', name: 'Aswang', parent: 'mito' },
  { id: 'capiz', name: 'Capiz', parent: 'aswang' },
  { id: 'alamat', name: 'Alamat', parent: null },
];

test('currentFolder reads ?folder= as a folder that exists, else the top', () => {
  assert.equal(currentFolder(undefined, TREE), null);
  assert.equal(currentFolder('aswang', TREE), TREE[1]);
  assert.equal(currentFolder(['alamat', 'mito'], TREE), TREE[3]);
  assert.equal(currentFolder('deleted-folder', TREE), null);
});

test('folderPath runs from the top down to the folder', () => {
  assert.deepEqual(folderPath(TREE[2], TREE).map(f => f.name), ['Mito', 'Aswang', 'Capiz']);
  assert.deepEqual(folderPath(TREE[3], TREE).map(f => f.name), ['Alamat']);
  assert.deepEqual(folderPath(null, TREE), []);
  const loop = [{ id: 'a', name: 'A', parent: 'b' }, { id: 'b', name: 'B', parent: 'a' }];
  assert.deepEqual(folderPath(loop[0], loop).map(f => f.name), ['B', 'A'], 'stops instead of looping');
});

test('folderOptions labels every folder with its full path, in path order', () => {
  assert.deepEqual(folderOptions(TREE), [
    { id: 'alamat', label: 'Alamat' },
    { id: 'mito', label: 'Mito' },
    { id: 'aswang', label: 'Mito / Aswang' },
    { id: 'capiz', label: 'Mito / Aswang / Capiz' },
  ]);
});

test("a character's voice tag is not a spoken word", () => {
  assert.equal(wordCount(['[lola] Sino ’yan?', 'Walang tao.']), 4);
  assert.equal(wordCount(['Sabi niya [raw] totoo.']), 4, 'only a tag at the start of a line is a voice tag');
});

test('every new reel is made with no background music, a Drama too (the owner took out the music the PC made on 2026-12-21)', () => {
  assert.deepEqual(newReel({ topic: 'Alamat ng Pinya', length: 'short' }), { topic: 'Alamat ng Pinya', length: 'short', music: false });
  assert.equal(newReel({ topic: 'T', music: true }).music, false, 'even a copy of a reel that had music');
  for (const uri of ['araw-araw', 'misteryo', 'nakakatakot', 'paliwanag', null] as const) assert.equal(newReel({ topic: 'T', uri }).music, false, String(uri));
  assert.equal(newReel({ topic: 'T', uri: 'drama' }).music, false, 'a Drama with no song picked has no music either');
  assert.equal(newReel({ topic: 'T', uri: 'drama', kanta: null, music: true }).music, false);
  assert.equal(newReel({ topic: 'T', uri: 'drama', kanta: 'Ako Ang Bagyo — SHEAN' }).music, false, 'the picked song is added in the app, so no music under it');
  assert.equal(newReel({ topic: 'T', uri: 'misteryo', kanta: 'X — Y' }).music, false);
});

test('every insert into reels on the website goes through newReel, so no reel is made with music', () => {
  const actions = readFileSync(new URL('../app/actions.ts', import.meta.url), 'utf8');
  const inserts = actions.match(/from\('reels'\)\s*\.insert\(/g) ?? [];
  // queuedReel is newReel with the new reel's fields (its own tests below check the music).
  const wrapped = actions.match(/from\('reels'\)\s*\.insert\((newReel|queuedReel)\(/g) ?? [];
  assert.ok(inserts.length >= 2, 'createReel and the report suggestions (queueReel), and the next episode');
  assert.equal(wrapped.length, inserts.length);
  assert.doesNotMatch(actions, /music:\s*(true|reel\.music|parseMusic)/);
});

const NEW = { id: 'r1', topic: 'Alamat ng Pinya', engine: 'auto', language: 'tagalog', voice: '', notes: 'Para sa bata', kind: 'single' } as const;

test('a new reel without a script is queued as before: the Haba the owner picked, no script, no music', () => {
  assert.deepEqual(queuedReel({ ...NEW, length: '90s' }), { id: 'r1', topic: 'Alamat ng Pinya', engine: 'auto', language: 'tagalog',
    voice: '', notes: 'Para sa bata', length: '90s', status: 'queued', music: false });
  assert.deepEqual(queuedReel({ ...NEW, length: 'short', kind: 'series' }).series, 'r1', 'Episode 1 is named by its own id');
  assert.equal(queuedReel({ ...NEW, length: 'short', kind: 'series' }).episode, 1);
});

test("the owner's own script is queued with its lines, marked as theirs, its length from the words, and no music", () => {
  const script = parseOwnScript('[0:00–0:08 | HOOK]\nAlam mo ba?\n"Sino \'yan?"');
  const row = queuedReel({ ...NEW, length: 'long', script });
  assert.deepEqual(row, { id: 'r1', topic: 'Alamat ng Pinya', engine: 'auto', language: 'tagalog', voice: '', notes: 'Para sa bata',
    length: '30s', status: 'queued', script: ['Alam mo ba?', '"Sino \'yan?"'], own_script: true, music: false });
  assert.equal(queuedReel({ ...NEW, script }).length, '30s', 'with no Haba sent at all');
  assert.equal('own_script' in queuedReel({ ...NEW, length: 'short' }), false, "a reel Claude writes leaves it to the database's false");
});

test('the voices read about 2.6 words a second with a rest after each line (0.35 s Tagalog, 0.3 s English), voice tags not counted', () => {
  assert.deepEqual(WORDS_PER_SECOND, { tagalog: 2.6, english: 2.6 });
  assert.deepEqual(PAUSE_SECONDS, { tagalog: 0.35, english: 0.3 });
  const lines = Array(10).fill('isa dalawa tatlo apat lima anim pito walo siyam sampu');     // 100 words
  assert.equal(readSeconds(lines, 'tagalog'), 42, '38.5 s of words and 3.5 s of rests');
  assert.equal(readSeconds(lines, 'english'), 41);
  // the measured takes of 2026-12-21: 302 words in 30 lines ran 128.0 s; 123 words in 17 lines ran 52.3 s
  const take = (n: number, total: number) => Array.from({ length: n }, (_, i) =>
    Array.from({ length: Math.floor(total / n) + (i < total % n ? 1 : 0) }, (_, j) => `w${i}${j}`).join(' '));
  assert.equal(wordCount(take(30, 302)), 302);
  assert.equal(readSeconds(take(30, 302), 'tagalog'), 127);
  assert.equal(readSeconds(take(17, 123), 'tagalog'), 53);
  assert.equal(readSeconds(['[lola] Sino ’yan?'], 'tagalog'), 1);
  assert.equal(readSeconds([], 'tagalog'), 0);
});

test("an owner's script gets its length from its words plus a pause a line, rounded up to the half minute, at least 30 s", () => {
  // `lines` lines of `each` words
  const words = (each: number, lines = 1) => Array.from({ length: lines }, (_, i) =>
    Array.from({ length: each }, (_, j) => `w${i}${j}`).join(' '));
  assert.equal(scriptLength(words(10), 'tagalog'), '30s', 'never under 30 s');
  assert.equal(scriptLength(words(8, 8), 'tagalog'), '30s', '64 words: 24.6 s of words and 2.8 s of rests');
  assert.equal(scriptLength(words(9, 8), 'tagalog'), '60s', '72 words: 27.7 s of words and 2.8 s of rests is over 30');
  assert.equal(scriptLength(words(8, 8), 'english'), '30s', '64 words: 24.6 s of words and 2.4 s of rests');
  assert.equal(scriptLength(words(10, 40), 'tagalog'), '180s', '400 words: 154 s of words and 14 s of rests');
  assert.equal(scriptLength(words(10, 160), 'tagalog'), '690s', '1600 words: 615 s of words and 56 s of rests, in half minutes');
  assert.equal(scriptLength(['[lola] Sino ’yan?'], 'tagalog'), '30s');
  assert.equal(scriptLength(words(10, 40), 'tagalog', 'misteryo'), '180s', 'only a Drama is read slower');
  for (const len of ['30s', '60s', '120s', '180s', '690s']) assert.equal(parseLength(len), len, `${len} is a length the database takes`);
  assert.equal(lengthOf('210s').label, '~3.5 minuto');
});

test("an owner's script is never held to the line counts of a length, and a long line is split", () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `Linya ${i + 1}.`);
  assert.equal(cleanScript(lines(3), 'short', { own: true }).length, 3);
  assert.equal(cleanScript(lines(250), '60s', { own: true }).length, 250);
  assert.throws(() => cleanScript(lines(3), 'short'), /at least 6 lines/, "Claude's drafts still are");
  assert.throws(() => cleanScript(['', ' '], 'short', { own: true }), { message: 'The script has no lines.' });
  assert.deepEqual(cleanScript(['x'.repeat(501)], 'short', { own: true }), ['x'.repeat(500), 'x']);
});

test("an owner's script says on the website that the video is being made from it, not that a script is being written", () => {
  assert.equal(statusLabel({ status: 'approved', own_script: true }), 'Ginagawa na ang video mula sa script mo');
  assert.equal(statusLabel({ status: 'rendering', own_script: true }), 'Ginagawa na ang video mula sa script mo');
  assert.equal(statusLabel({ status: 'scripting', own_script: true }), 'Inihahanda ang script mo');
  assert.equal(statusLabel({ status: 'done', own_script: true }), 'Done');
  assert.equal(statusLabel({ status: 'scripting', own_script: false }), 'Writing the script');
  assert.equal(statusLabel({ status: 'approved' }), STATUS_LABEL.approved, 'a row from before the column');
});

test("a failed owner's script starts again from readying it, unless it was already readied for the video", () => {
  const own = { script: ['Alam mo ba?'], feedback: null, own_script: true };
  assert.equal(retryStatus({ ...own, hook_index: null }), 'queued', 'readying it failed: try that again');
  assert.equal(retryStatus({ ...own, hook_index: 0 }), 'approved', 'the video failed: make the video again');
  assert.equal(retryStatus({ ...own, hook_index: 0, feedback: 'Mas madilim' }), 'revise');
  assert.equal(retryStatus({ script: ['a'], feedback: null, own_script: false, hook_index: null }), 'approved');
});

test('the voice tags the PC has: six kinds of character, each with a second one', () => {
  assert.deepEqual([...VOICES], ['lolo', 'lola', 'batang-lalaki', 'batang-babae', 'babae', 'ginoo']);
  for (const v of ['lola', 'lola-2', 'batang-lalaki-2', 'ginoo']) assert.ok(isVoice(v), v);
  for (const v of ['Lola', 'lola-3', 'lalaki', 'narrator', '']) assert.ok(!isVoice(v), v);
});

test('durationText says minutes as the owner reads them', () => {
  assert.deepEqual([20, 60, 80, 160].map(durationText), ['20 minuto', '1 oras', '1 oras at 20 minuto', '2 oras at 40 minuto']);
});

test('the owner can type the minutes: 30 s or more in half minutes, with no longest, kept as seconds like 60s and 90s', () => {
  assert.equal(minutesLength(2.5), '150s');
  assert.equal(minutesLength(0.5), '30s');
  assert.equal(minutesLength(5), '300s');
  assert.equal(minutesLength(5.5), '330s', 'past the old 5-minute limit');
  assert.equal(minutesLength(60), '3600s');
  assert.equal(minutesLength(16666.5), '999990s', 'the most the database can hold, about 277 hours');
  assert.equal(minutesLength(1), '60s', 'one minute is the ~1 minuto choice');
  for (const bad of [0, 0.25, 2.4, 10.25, NaN, -1, Infinity, 16667, 1e21]) assert.equal(minutesLength(bad), null, String(bad));
  for (const ok of ['short', '60s', '90s', 'long', '30s', '150s', '300s', '330s', '1800s', '999990s']) assert.equal(parseLength(ok), ok);
  for (const bad of ['', '20s', '45s', '315s', '0s', '1000020s', '150', '2.5m', 'custom', '-60s', '1e3s']) assert.equal(parseLength(bad), null, bad);
  assert.equal(lengthMinutes('150s'), 2.5);
  assert.equal(lengthMinutes('600s'), 10);
  assert.equal(lengthMinutes('short'), null, 'a choice from the list is not typed minutes');
  assert.equal(lengthMinutes('60s'), null);
});

test('the Haba chips are 30–45 s (first, the default), 1, 1½, 2 and 3 minutes and Iba, each a length the PC takes', () => {
  assert.deepEqual(LENGTH_CHIPS.map(c => c.label), ['30–45 s', '1 min', '1½ min', '2 min', '3 min', 'Iba']);
  assert.deepEqual(LENGTH_CHIPS.map(c => c.value), ['short', '60s', '90s', '120s', '180s', 'iba']);
  for (const c of LENGTH_CHIPS.slice(0, -1)) assert.equal(parseLength(c.value), c.value, `${c.label} posts a length`);
  assert.equal(makingMinutes('120s') > makingMinutes('90s') && makingMinutes('180s') > makingMinutes('120s'), true);
});

test('lengthChip picks the chip a length was posted with, so a failed submit shows the same chip again', () => {
  for (const c of LENGTH_CHIPS.slice(0, -1)) assert.deepEqual(lengthChip(c.value), { chip: c.value, minutes: '' }, c.label);
  assert.deepEqual(lengthChip('150s'), { chip: 'iba', minutes: '2.5' }, 'typed minutes open Iba with them');
  assert.deepEqual(lengthChip('30s'), { chip: 'iba', minutes: '0.5' });
  assert.deepEqual(lengthChip('600s'), { chip: 'iba', minutes: '10' });
  assert.deepEqual(lengthChip('999990s'), { chip: 'iba', minutes: '16666.5' });
  // 2 typed in Iba posts 120s, which is the 2 min chip: the same length, shown as the chip.
  assert.deepEqual(lengthChip(minutesLength(2)!), { chip: '120s', minutes: '' });
  // Nothing posted (the chips step aside for an own script), a value no chip or typed minutes has, or the old 2-3
  // minutes no chip offers: the default.
  for (const other of [undefined, null, '', 'long', 'custom', '45s', 'iba']) assert.deepEqual(lengthChip(other), { chip: 'short', minutes: '' }, String(other));
});

test('typed minutes get their own seconds, lines and making time; the list keeps its own', () => {
  assert.deepEqual(lengthOf('150s'), { value: '150s', label: '~2.5 minuto', seconds: [135, 165], lines: [16, 66], scale: 4 });
  assert.deepEqual(lengthOf('30s'), { value: '30s', label: '~30 segundo', seconds: [27, 33], lines: [6, 14], scale: 1 });
  assert.deepEqual(lengthOf('300s'), { value: '300s', label: '~5 minuto', seconds: [270, 330], lines: [33, 132], scale: 8 });
  assert.equal(lengthOf('60s'), LENGTHS[1]);
  assert.equal(cleanScript(Array(100).fill('x'), '300s').length, 100);
  assert.equal(renderProgress(null, null, 0, '300s').minutesLeft, renderProgress(null, null, 0, 'short').minutesLeft * 8);
  assert.deepEqual(['short', 'long', '150s', '300s'].map(l => makingMinutes(l as never)), [20, 80, 80, 160]);
});

test('a reel longer than 5 minutes gets lines, time and making time in proportion, the same numbers as the worker', () => {
  assert.deepEqual(lengthOf('600s'), { value: '600s', label: '~10 minuto', seconds: [540, 660], lines: [67, 264], scale: 16 });
  assert.deepEqual(lengthOf('3600s'), { value: '3600s', label: '~60 minuto', seconds: [3240, 3960], lines: [405, 1584], scale: 96 });
  assert.equal(cleanScript(Array(250).fill('x'), '600s').length, 250);
  assert.equal(makingMinutes('600s'), 320);
  assert.equal(renderProgress(null, null, 0, '3600s').minutesLeft, 20 * 96);
});

// The pipeline on a reel's page: the reel's real steps, numbered, from the script to the upload.
type PipelineInput = Parameters<typeof pipeline>[0];
const at = (o: Partial<PipelineInput>): PipelineInput => ({ status: 'queued', step: null, step_times: null, length: 'short',
  script: null, feedback: null, error: null, own_script: false, hook_index: null, failed_step: null, ...o });
const LINES = ['Isang linya.', 'Isa pa.'];
const states = (p: ReturnType<typeof pipeline>) => p.rows.map(r => r.state);
// The times a render stamps: each step two minutes after the one before, up to and including `upto`.
const stamped = (upto: number) => Object.fromEntries(STEPS.slice(0, upto + 1).map((s, i) => [s.value, iso(T + 2 * i * m)]));

test('pipeline: seven numbered rows, the real steps in order, the approval the only one that is yours', () => {
  const p = pipeline(at({ status: 'scripting' }), T);
  assert.deepEqual(p.rows.map(r => r.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(p.rows.map(r => r.label),
    ['Script isinulat', 'Inaprubahan mo', 'Boses', 'Mga eksena', 'Video', 'Pamagat at caption', 'Na-upload']);
  assert.deepEqual(p.rows.map(r => r.badge), ['Auto', 'Ikaw', 'Auto', 'Auto', 'Auto', 'Auto', 'Auto']);
  assert.ok(p.rows.every(r => r.note.trim().length > 0), 'a one-line note on every row');
  assert.equal(p.total, 7);
});

test('pipeline: a reel writing its script has row 1 now, nothing done, no minutes left yet', () => {
  for (const status of ['queued', 'scripting', 'revise'] as const) {
    const p = pipeline(at({ status }), T);
    assert.deepEqual(states(p), ['now', 'next', 'next', 'next', 'next', 'next', 'next'], status);
    assert.deepEqual([p.done, p.percent, p.minutesLeft], [0, 0, null], status);
  }
  assert.equal(pipeline(at({ status: 'queued' }), T).status, 'Naghihintay sa PC');
  assert.match(pipeline(at({ status: 'queued' }), T).rows[0].note, /PC/, 'it waits for the PC to come on');
  assert.equal(pipeline(at({ status: 'scripting' }), T).status, 'Isinusulat ang script');
  assert.match(pipeline(at({ status: 'scripting' }), T).rows[0].note, /2–5 minuto/);
  // A rewrite with the owner's notes, waiting for the PC (revise) or being written (scripting with the feedback still on).
  for (const p of [pipeline(at({ status: 'revise', script: LINES, feedback: 'Mas nakakatawa' }), T),
    pipeline(at({ status: 'scripting', script: LINES, feedback: 'Mas nakakatawa' }), T)]) {
    assert.equal(p.status, 'Isinusulat ulit ang script');
    assert.match(p.rows[0].note, /ulit/);
  }
});

test("pipeline: a script waiting for approval has row 2 now, and it is the owner's (Ikaw)", () => {
  const p = pipeline(at({ status: 'script_ready', script: LINES, hook_index: 0 }), T);
  assert.deepEqual(states(p), ['done', 'now', 'next', 'next', 'next', 'next', 'next']);
  assert.equal(p.rows[1].badge, 'Ikaw');
  assert.match(p.rows[1].note, /sa itaas/, 'it points at the script above it: on this page the steps come after the script');
  assert.deepEqual([p.done, p.percent, p.minutesLeft, p.status], [1, 14, null, 'Hinihintay ka']);
});

test('pipeline: an approved script waits for the PC on the voice; a render with no step yet is on the voice too', () => {
  const waiting = pipeline(at({ status: 'approved', script: LINES, hook_index: 0 }), T);
  assert.deepEqual(states(waiting), ['done', 'done', 'now', 'next', 'next', 'next', 'next']);
  assert.match(waiting.rows[2].note, /PC/);
  assert.deepEqual([waiting.done, waiting.minutesLeft, waiting.status], [2, null, 'Naghihintay sa PC']);
  const started = pipeline(at({ status: 'rendering', script: LINES }), T);
  assert.deepEqual(states(started), ['done', 'done', 'now', 'next', 'next', 'next', 'next']);
  assert.deepEqual([started.rows[2].ago, started.minutesLeft, started.status], [null, 20, 'Ginagawa ang video']);
});

test('pipeline: recording the voice, rows 1–2 done and row 3 now, with the minutes left of renderProgress', () => {
  const times = { voice: iso(T) };
  const p = pipeline(at({ status: 'rendering', script: LINES, step: 'voice', step_times: times }), T + m);
  assert.deepEqual(states(p), ['done', 'done', 'now', 'next', 'next', 'next', 'next']);
  assert.deepEqual([p.rows[2].ago, p.rows[2].took], [1, null]);
  assert.equal(p.minutesLeft, renderProgress('voice', times, T + m).minutesLeft);
  assert.equal(p.done, 2);
});

test('pipeline: each later step is now in its turn, the ones before done with how long they took', () => {
  STEPS.forEach((s, i) => {
    for (const length of ['short', 'long', '150s'] as const) {
      const times = stamped(i), now = T + 2 * i * m + m;
      const p = pipeline(at({ status: 'rendering', script: LINES, step: s.value, step_times: times, length }), now);
      const want = p.rows.map((_, r) => (r < 2 + i ? 'done' : r === 2 + i ? 'now' : 'next'));
      assert.deepEqual(states(p), want, `${s.value} ${length}`);
      assert.deepEqual(p.rows.slice(2, 2 + i).map(r => r.took), Array(i).fill(2), `${s.value}: each step took 2 min`);
      assert.equal(p.rows[2 + i].ago, 1);
      assert.equal(p.minutesLeft, renderProgress(s.value, times, now, length).minutesLeft, `${s.value} ${length}`);
      assert.equal(p.done, 2 + i);
    }
  });
});

test('pipeline: the bar fills by rows, the step being made by its time up to 90%, and is never full before done', () => {
  const halfway = pipeline(at({ status: 'rendering', script: LINES, step: 'animation', step_times: stamped(1) }), T + 2 * m + 6 * m);
  assert.equal(halfway.percent, Math.round((100 * (3 + 0.5)) / 7));
  const late = pipeline(at({ status: 'rendering', script: LINES, step: 'upload', step_times: stamped(4) }), T + 8 * m + 60 * m);
  assert.equal(late.percent, 99);
  assert.equal(late.minutesLeft, 1);
});

test('pipeline: a done reel has every row done, 7 / 7 and a full bar', () => {
  const p = pipeline(at({ status: 'done', script: LINES, hook_index: 0 }), T);
  assert.deepEqual(states(p), Array(7).fill('done'));
  assert.deepEqual([p.done, p.total, p.percent, p.minutesLeft, p.status], [7, 7, 100, null, 'Tapos na']);
});

test('pipeline: a script that failed, or a rewrite that failed, is marked failed on row 1', () => {
  for (const r of [at({ status: 'failed', error: 'draft: need 3 hooks' }),
    at({ status: 'failed', script: LINES, feedback: 'Mas maikli', error: 'Claude exited with code 1' })]) {
    const p = pipeline(r, T);
    assert.deepEqual(states(p), ['failed', 'next', 'next', 'next', 'next', 'next', 'next']);
    assert.deepEqual([p.done, p.percent, p.status], [0, 0, 'Hindi natapos ang script']);
    assert.match(p.rows[0].note, /ibaba/, 'the reason is in the card under it');
  }
});

test("pipeline: a failed video is marked on the step the worker's message names, the steps before it done", () => {
  const failed = (error: string, step: Step | null = null) =>
    states(pipeline(at({ status: 'failed', script: LINES, hook_index: 0, error, step }), T));
  assert.deepEqual(failed('post: need 3 titles'), ['done', 'done', 'done', 'done', 'done', 'failed', 'next']);
  assert.deepEqual(failed('post: reels/alamat/post.json is missing or is not valid JSON'), ['done', 'done', 'done', 'done', 'done', 'failed', 'next']);
  assert.deepEqual(failed('render: no post kit at reels/alamat/post.md'), ['done', 'done', 'done', 'done', 'done', 'failed', 'next']);
  assert.deepEqual(failed('upload abc/reel.mp4: The object exceeded the maximum allowed size'), ['done', 'done', 'done', 'done', 'done', 'done', 'failed']);
  assert.deepEqual(failed('Command failed: ffmpeg -v error -y -i reels/alamat/alamat.mp4'), ['done', 'done', 'done', 'done', 'done', 'done', 'failed']);
  assert.deepEqual(failed('Claude exited with code 1', 'animation'), ['done', 'done', 'done', 'failed', 'next', 'next', 'next'],
    'a step the reel kept is used as it is');
  const p = pipeline(at({ status: 'failed', script: LINES, hook_index: 0, error: 'post: caption is empty' }), T);
  assert.deepEqual([p.done, p.percent, p.minutesLeft, p.status], [5, 71, null, 'Hindi natapos ang video']);
});

test('pipeline: a failed video whose message names no step marks no row, rather than a guess; the status says it was the video', () => {
  for (const error of ['Claude exited with code 124', 'Claude stopped: walang boses ang GPU', 'render: no video at reels/alamat/alamat.mp4']) {
    const p = pipeline(at({ status: 'failed', script: LINES, hook_index: 0, error }), T);
    assert.deepEqual(states(p), ['done', 'done', 'next', 'next', 'next', 'next', 'next']);
    assert.deepEqual([p.done, p.status], [2, 'Hindi natapos ang video']);
  }
});

test("pipeline: an owner's own script is theirs from the start (row 1, Ikaw), and the PC readies it in row 2", () => {
  const own = (o: Partial<PipelineInput>) => pipeline(at({ own_script: true, script: LINES, ...o }), T);
  const readying = own({ status: 'scripting' });
  assert.deepEqual(readying.rows.slice(0, 2).map(r => [r.label, r.badge]), [['Isinulat mo ang script', 'Ikaw'], ['Inihanda ng PC', 'Auto']]);
  assert.deepEqual(readying.rows.slice(2).map(r => r.label), ['Boses', 'Mga eksena', 'Video', 'Pamagat at caption', 'Na-upload']);
  assert.deepEqual(states(readying), ['done', 'now', 'next', 'next', 'next', 'next', 'next']);
  assert.equal(readying.status, 'Inihahanda ang script mo');
  assert.deepEqual(states(own({ status: 'queued' })), ['done', 'now', 'next', 'next', 'next', 'next', 'next']);
  assert.deepEqual(states(own({ status: 'approved', hook_index: 0 })), ['done', 'done', 'now', 'next', 'next', 'next', 'next']);
  assert.deepEqual(states(own({ status: 'rendering', hook_index: 0, step: 'frames', step_times: stamped(2) })),
    ['done', 'done', 'done', 'done', 'now', 'next', 'next']);
  assert.deepEqual(states(own({ status: 'done', hook_index: 0 })), Array(7).fill('done'));
  // Readying it failed (it never reached the video): row 2. The video failed after it was readied: the video's rows.
  assert.deepEqual(states(own({ status: 'failed', error: 'draft: "title" must be text' })), ['done', 'failed', 'next', 'next', 'next', 'next', 'next']);
  assert.equal(own({ status: 'failed', error: 'draft: "title" must be text' }).status, 'Hindi natapos ang script');
  assert.equal(own({ status: 'revise', hook_index: 0, feedback: 'Boses ni lola sa linya 2' }).status, 'Inihahanda ulit ang script mo');
  assert.deepEqual(states(own({ status: 'failed', hook_index: 0, error: 'post: caption is empty' })), ['done', 'done', 'done', 'done', 'done', 'failed', 'next']);
});

test('URI are the five kinds of story, and parseUri accepts only those', () => {
  assert.deepEqual(URI.map(u => u.value), ['araw-araw', 'drama', 'misteryo', 'nakakatakot', 'paliwanag']);
  assert.deepEqual(URI.map(u => u.label), ['Araw-araw', 'Drama', 'Misteryo', 'Nakakatakot', 'Paliwanag (totoo)']);
  const dramaHint = URI.find(u => u.value === 'drama')!.hint;
  assert.match(dramaHint, /liham/);
  assert.match(dramaHint, /Kanta sa ibaba/, 'the song is searched in the Kanta field, not typed in the notes');
  assert.match(dramaHint, /walang background music ang video/, 'the video has no music of its own');
  assert.doesNotMatch(dramaHint, /sariling background music/);
  assert.ok(URI.every(u => u.hint.length > 0));
  for (const u of URI) assert.equal(parseUri(u.value), u.value);
  for (const bad of ['', 'Misteryo', 'horror', 'araw araw']) assert.equal(parseUri(bad), null);
});

test('a queued reel carries its Uri, and one without a Uri has no uri field (as before)', () => {
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'misteryo' }).uri, 'misteryo');
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'misteryo' }).music, false);
  assert.deepEqual(queuedReel({ ...NEW, length: '90s', uri: 'drama' }), { id: 'r1', topic: 'Alamat ng Pinya', engine: 'auto', language: 'tagalog',
    voice: '', notes: 'Para sa bata', length: '90s', status: 'queued', uri: 'drama', music: false });
  assert.equal('uri' in queuedReel({ ...NEW, length: 'short', uri: null }), false);
  assert.equal('uri' in queuedReel({ ...NEW, length: 'short' }), false);
});

test('a queued Drama carries its song (kanta), with no music under it; no other kind, and no blank song, has the field', () => {
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'drama', kanta: 'X — Y' }).kanta, 'X — Y');
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'drama', kanta: 'X — Y' }).music, false);
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'drama', kanta: null }).music, false);
  assert.equal(queuedReel({ ...NEW, length: 'short', uri: 'araw-araw', kanta: 'X — Y' }).music, false);
  assert.equal('kanta' in queuedReel({ ...NEW, length: 'short', uri: 'araw-araw', kanta: 'X — Y' }), false);
  assert.equal('kanta' in queuedReel({ ...NEW, length: 'short', uri: 'drama', kanta: null }), false);
});

test('createReel reads the form field uri (empty is none) and passes it on', () => {
  const actions = readFileSync(new URL('../app/actions.ts', import.meta.url), 'utf8');
  assert.match(actions, /text\(form, 'uri'\)/);
  assert.match(actions, /parseUri\(uri\)/);
  assert.match(actions, /Pick the kind of story/);
});

test('the next episode keeps the story\'s Uri (selected and inserted)', () => {
  const actions = readFileSync(new URL('../app/actions.ts', import.meta.url), 'utf8');
  const next = actions.slice(actions.indexOf('export async function nextEpisode'), actions.indexOf('export async function approveReel'));
  assert.match(next, /select\('[^']*,uri'\)/);
  assert.match(next, /\.\.\.\(reel\.uri \? \{ uri: reel\.uri \} : \{\}\)/);
});

test('failedStep: the step the worker kept (failed_step) first, else the step the message names, else none', () => {
  const r = (o: Partial<PipelineInput>) => at({ status: 'failed', script: LINES, hook_index: 0, ...o });
  assert.equal(failedStep(r({ failed_step: 'animation', error: 'Claude exited with code 124' })), 'animation');
  assert.equal(failedStep(r({ failed_step: 'voice', error: 'post: caption is empty' })), 'voice', 'what the worker kept beats the message');
  // A reel that failed before the worker kept the step: its message, where it names one.
  assert.equal(failedStep(r({ error: 'post: caption is empty' })), 'post');
  assert.equal(failedStep(r({ error: 'render: no post kit at reels/alamat/post.md' })), 'post');
  assert.equal(failedStep(r({ error: 'upload abc/reel.mp4: fetch failed' })), 'upload');
  assert.equal(failedStep(r({ error: 'could not read the length of reels/alamat/alamat.mp4' })), 'upload');
  // No video could have stopped at the voice, the scenes or the frames: no guess.
  assert.equal(failedStep(r({ error: 'render: no video at reels/alamat/alamat.mp4' })), null);
  assert.equal(failedStep(r({ error: 'Claude stopped: walang boses ang GPU' })), null);
  assert.equal(failedStep(r({ error: null })), null);
  assert.equal(failedStep({ step: null, error: 'post: caption is empty' }), 'post', 'a row read before the column existed');
});

test('pipeline: a failed video is marked on the step the worker kept, whatever the message says', () => {
  for (const [step, row] of [['voice', 2], ['animation', 3], ['frames', 4], ['post', 5], ['upload', 6]] as const) {
    const p = pipeline(at({ status: 'failed', script: LINES, hook_index: 0, failed_step: step, error: 'Claude exited with code 124' }), T);
    assert.deepEqual(states(p), p.rows.map((_, i) => (i < row ? 'done' : i === row ? 'failed' : 'next')), step);
    assert.deepEqual([p.done, p.status], [row, 'Hindi natapos ang video'], step);
  }
});

test("pipeline: an owner's script with feedback whose video failed marks the video's row, not the readying", () => {
  const own = { status: 'failed' as const, own_script: true, script: LINES, hook_index: 0, feedback: 'Mas madilim ang bahay' };
  const video = pipeline(at({ ...own, failed_step: 'frames', error: 'Claude exited with code 1' }), T);
  assert.deepEqual(states(video), ['done', 'done', 'done', 'done', 'failed', 'next', 'next']);
  assert.equal(video.status, 'Hindi natapos ang video');
  // Readying it again with the feedback is what failed: no step kept, so row 2.
  const readying = pipeline(at({ ...own, error: 'draft: "title" must be text' }), T);
  assert.deepEqual(states(readying), ['done', 'failed', 'next', 'next', 'next', 'next', 'next']);
  assert.equal(readying.status, 'Hindi natapos ang script');
});

test('pipeline: a done row says what was done, not what to do', () => {
  const ready = pipeline(at({ status: 'script_ready', script: LINES, hook_index: 0 }), T);
  const approval = ready.rows[1].note;
  for (const status of ['approved', 'rendering', 'done'] as const) {
    const p = pipeline(at({ status, script: LINES, hook_index: 0, step: status === 'rendering' ? 'post' : null }), T);
    assert.equal(p.rows[1].state, 'done', status);
    assert.notEqual(p.rows[1].note, approval, `${status}: not "read it and approve it"`);
    assert.doesNotMatch(p.rows[1].note, /^Basahin|i-approve$/, status);
  }
  const done = pipeline(at({ status: 'done', script: LINES, hook_index: 0 }), T);
  const making = pipeline(at({ status: 'rendering', script: LINES, step: 'frames', step_times: stamped(2) }), T + 5 * m);
  assert.notEqual(done.rows[4].note, making.rows[4].note, 'the video row: drawn, once it is done');
  assert.equal(pipeline(at({ status: 'queued' }), T).rows[1].note, pipeline(at({ status: 'scripting' }), T).rows[1].note,
    'a step still to come says what it will be');
});

test('pipeline: writing a script still says a video link adds a minute or two; a rewrite and an own script do not', () => {
  assert.match(pipeline(at({ status: 'scripting' }), T).rows[0].note, /2–5 minuto.*isa o dalawa pa kung may link/);
  assert.doesNotMatch(pipeline(at({ status: 'scripting', script: LINES, feedback: 'Mas maikli' }), T).rows[0].note, /link/);
  assert.doesNotMatch(pipeline(at({ status: 'scripting', own_script: true, script: LINES }), T).rows[1].note, /link/);
});

test("the worker's error messages still start the way failedStep reads them", () => {
  const worker = ['stages.mjs', 'reel.mjs', 'media.mjs', 'store.mjs']
    .map(f => readFileSync(new URL(`../../worker/lib/${f}`, import.meta.url), 'utf8')).join('\n');
  // Each starts a string the worker makes its error from (upload's through store.mjs must(): "upload <path>: <reason>").
  for (const prefix of ['render: no video at ', 'render: no post kit at ', 'post: ', 'upload ', 'could not read the length ']) {
    assert.ok(worker.includes(`\`${prefix}`) || worker.includes(`'${prefix}`), `the worker still makes "${prefix}…"`);
  }
  assert.match(worker, /failed_step: /, 'and the worker keeps the step');
});

test('trying a failed reel again clears the step it stopped on', () => {
  const actions = readFileSync(new URL('../app/actions.ts', import.meta.url), 'utf8');
  const retry = actions.slice(actions.indexOf('export async function retryReel'), actions.indexOf('const BUSY'));
  assert.match(retry, /\.update\(\{ status: retryStatus\(reel\), error: null, failed_step: null \}\)/);
});

test('the frames a reel can be posted in: 9:16 first (the default), then YouTube 16:9 and the feed 4:5, as the database allows', () => {
  assert.deepEqual(RATIOS.map(r => r.value), ['9:16', '16:9', '4:5']);
  for (const r of RATIOS) assert.ok(r.label && r.where, r.value);
  assert.match(RATIOS[0].where, /TikTok/);
  assert.match(RATIOS[1].where, /YouTube/);
  assert.match(RATIOS[2].where, /Instagram/);
  assert.equal(parseRatio('16:9'), '16:9');
  assert.equal(parseRatio('4:5'), '4:5');
  for (const bad of ['', '1:1', '16/9', ' 9:16']) assert.equal(parseRatio(bad), null, bad);
  const sql = readFileSync(new URL('../../supabase/migrations/20261220020000_reel_ratio.sql', import.meta.url), 'utf8');
  assert.match(sql, new RegExp(`check \\(ratio in \\(${RATIOS.map(r => `'${r.value}'`).join(', ')}\\)\\)`), 'the same list as the database');
  assert.match(sql, /default '9:16'/);
});

test('a queued reel carries the frame picked; 9:16, or none sent, leaves it to the database (9:16)', () => {
  assert.equal(queuedReel({ ...NEW, length: 'short', ratio: '16:9' }).ratio, '16:9');
  assert.equal(queuedReel({ ...NEW, length: 'short', ratio: '4:5' }).ratio, '4:5');
  assert.equal('ratio' in queuedReel({ ...NEW, length: 'short', ratio: '9:16' }), false);
  assert.equal('ratio' in queuedReel({ ...NEW, length: 'short' }), false);
});

test('the frame is read from the form, and the next episode keeps the story\'s frame', () => {
  const actions = readFileSync(new URL('../app/actions.ts', import.meta.url), 'utf8');
  const create = actions.slice(actions.indexOf('export async function createReel'), actions.indexOf('async function queueReel'));
  assert.match(create, /text\(form, 'ratio'\)/);
  assert.match(create, /parseRatio\(ratio\)/);
  assert.match(create, /Pick the frame/);
  const next = actions.slice(actions.indexOf('export async function nextEpisode'), actions.indexOf('export async function approveReel'));
  assert.match(next, /select\('[^']*\bratio\b[^']*'\)/);
  assert.match(next, /\.\.\.\(reel\.ratio && reel\.ratio !== '9:16' \? \{ ratio: reel\.ratio \} : \{\}\)/);
});

test('frameClass: the player and the thumbnail take the reel\'s own frame; a reel from before is 9:16', () => {
  assert.equal(frameClass('16:9'), 'aspect-video');
  assert.equal(frameClass('4:5'), 'aspect-[4/5]');
  assert.equal(frameClass('9:16'), 'aspect-[9/16]');
  assert.equal(frameClass(null), 'aspect-[9/16]');
  assert.equal(frameClass(undefined), 'aspect-[9/16]');
});
