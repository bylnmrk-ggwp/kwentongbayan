import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { FOLDER_NAME, TITLE_MAX, captionText, chooseBase, desktopFolder, desktopVideo, exportBase, exportNew, filesFor, madeOn,
  pcStats, runExports, safeName, takenBy, titleMax, videoFolder } from '../lib/pcfolder.mjs';
import { cloudStore } from './fakes-cloud.mjs';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-16T12:00:00Z');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mp4 = n => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(100 + n, n)]);   // each its own
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const POST = n => ({ titles: [`Pamagat ${n}`, 'Ikalawa'], caption: `Ang caption ${n}.`, hashtags: ['#kwentongbayan', '#alamat'],
  thumbnail_text: 'X', first_comment: 'Ano sa tingin mo?' });
const reel = (n, o = {}) => ({ id: id(n), created_at: new Date(NOW - (10 - n) * DAY).toISOString(), topic: `topic ${n}`, title: `Kwento ${n}`,
  status: 'done', slug: `reel-${n}`, episode: null, post: POST(n), pc_file: null, ...o });
let root, dir;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kb-pcfolder-'));
  dir = join(root, 'Desktop', FOLDER_NAME);
});
// What runRenderStage leaves in reels/<slug>/: the finished video, the upload, the thumbnail and the post kit.
function made(n, { finished = mp4(n), upload = mp4(50 + n), thumb = JPG } = {}) {
  const d = join(root, 'reels', `reel-${n}`);
  mkdirSync(d, { recursive: true });
  if (finished) writeFileSync(join(d, `reel-${n}.mp4`), finished);
  if (upload) writeFileSync(join(d, 'upload.mp4'), upload);
  if (thumb) writeFileSync(join(d, 'thumbnail.jpg'), thumb);
  writeFileSync(join(d, 'post.md'), `# Kwento ${n}\n`);
}
const ls = () => readdirSync(dir).sort();

test('a Windows-safe name: none of <>:"/\\|?*, no dot or space at the end, cut at a word', () => {
  assert.equal(safeName('Ibong Adarna: Ang Bunsong Pinagtaksilan'), 'Ibong Adarna - Ang Bunsong Pinagtaksilan');
  assert.equal(safeName('Bakit? <Sino> "ito" a/b\\c|d*e'), "Bakit Sino 'ito' a-b-c-de");
  assert.equal(safeName('Ang wakas...  '), 'Ang wakas');
  assert.equal(safeName('  .Tab\there\nnewline. '), 'Tab here newline');
  assert.equal(safeName('Señora ñ — “Siya” 🌙'), 'Señora ñ — “Siya” 🌙', 'letters, dashes, smart quotes and emoji are fine');
  const long = safeName('salita '.repeat(30));
  assert.ok(long.length <= TITLE_MAX && !long.endsWith(' ') && long.endsWith('salita'), long);
  assert.equal(safeName('x'.repeat(200)).length, TITLE_MAX, 'one long word is cut where it must be');
  let every = '';
  for (let c = 0; c < 128; c++) every += String.fromCharCode(c);
  assert.doesNotMatch(safeName(every, 200), /[<>:"/\\|?*\u0000-\u001f]/);
  assert.equal(safeName('???'), '', 'nothing left: the caller falls back');
});

test('the name: the day it was made in Manila, then the story, with the episode', () => {
  assert.equal(madeOn('2026-12-09T20:00:00Z'), '2026-12-10', '4 AM on the 10th in Manila');
  assert.equal(madeOn('2026-12-09T15:59:00Z'), '2026-12-09');
  assert.equal(exportBase(reel(1, { created_at: '2026-12-09T20:00:00Z', title: 'Ang manananggal ng Kabisayaan' })),
    '2026-12-10 Ang manananggal ng Kabisayaan');
  assert.equal(exportBase(reel(1, { created_at: '2026-12-12T01:00:00Z', episode: 3, title: 'Ibong Adarna: Ang Bunsong Pinagtaksilan' })),
    '2026-12-12 EP3 Ibong Adarna - Ang Bunsong Pinagtaksilan');
  assert.equal(exportBase(reel(1, { created_at: '2026-12-12T01:00:00Z', title: null, topic: 'Bakit maalat ang dagat?' })),
    '2026-12-12 Bakit maalat ang dagat');
  assert.equal(exportBase(reel(1, { created_at: '2026-12-12T01:00:00Z', title: '?', topic: '' })), '2026-12-12 reel-1');
  assert.ok(titleMax('C:\\Users\\user1\\Desktop\\Kwentong Bayan Videos') === TITLE_MAX);
  assert.ok(titleMax(`C:\\${'x'.repeat(200)}`) < TITLE_MAX, 'a deep folder gets shorter names');
});

test('unique names: the first free one of "x", "x (2)", "x (3)" …, any case, and never another reel\'s', () => {
  mkdirSync(dir, { recursive: true });
  const present = new Set(['2026-12-10 kwento.mp4', '2026-12-10 kwento (2).jpg'].map(s => s.toLowerCase()));
  writeFileSync(join(dir, '2026-12-10 kwento.mp4'), 'the owner\'s own file');
  assert.deepEqual(chooseBase(dir, '2026-12-10 Kwento', 120, new Set(), present), { base: '2026-12-10 Kwento (3)', adopted: false },
    '"Kwento.mp4" is taken in another case, and "(2)" has a thumbnail by that name');
  const recorded = new Set(takenBy('2026-12-10 Kwento (3).mp4'));
  assert.deepEqual(chooseBase(dir, '2026-12-10 Kwento', 120, recorded, present).base, '2026-12-10 Kwento (4)');
  assert.deepEqual(filesFor('a'), { video: 'a.mp4', thumb: 'a.jpg', caption: 'a - caption.txt' });
});

test('where the folder is: VIDEO_FOLDER, else on the Desktop, or on the OneDrive Desktop when that is the only one', () => {
  const home = 'C:\\Users\\someone';
  const only = (...dirs) => p => dirs.includes(p);
  assert.equal(videoFolder({}, { home, exists: only(join(home, 'Desktop')) }), join(home, 'Desktop', 'Kwentong Bayan Videos'));
  assert.equal(videoFolder({ VIDEO_FOLDER: 'D:\\Mga Video' }, { home }), 'D:\\Mga Video');
  assert.equal(videoFolder({ VIDEO_FOLDER: '  Videos\\KB ' }, { home }), join(home, 'Videos', 'KB'));
  assert.equal(desktopFolder({ OneDrive: 'C:\\Users\\someone\\OneDrive' }, { home, exists: only(join(home, 'OneDrive', 'Desktop')) }),
    join(home, 'OneDrive', 'Desktop'));
  assert.equal(desktopFolder({}, { home, exists: () => false }), join(home, 'Desktop'), 'neither: the plain one is made');
});

test('the caption file: caption and hashtags first, then the titles and the first comment; else the post kit', () => {
  assert.equal(captionText(reel(1), root),
    'Ang caption 1.\r\n\r\n#kwentongbayan #alamat\r\n\r\nMga pamagat:\r\n1. Pamagat 1\r\n2. Ikalawa\r\n\r\nUnang comment (i-pin):\r\nAno sa tingin mo?\r\n');
  made(2);
  assert.equal(captionText(reel(2, { post: null }), root), '# Kwento 2\n');
  assert.equal(captionText(reel(3, { post: null }), root), null);
});

test('the backfill: every finished reel goes in, full quality, with its thumbnail and caption; the row says which file', async () => {
  [1, 2, 3].forEach(n => made(n));
  const store = cloudStore([reel(1), reel(2), reel(3, { episode: 2 }), reel(4, { status: 'failed' })]);
  const lines = [];
  const deps = { store, root, videoDir: dir, log: l => lines.push(l) };
  assert.deepEqual(await runExports(deps), { copied: 3, more: false });
  const day = n => madeOn(reel(n).created_at);
  assert.deepEqual(ls(), [
    `${day(1)} Kwento 1 - caption.txt`, `${day(1)} Kwento 1.jpg`, `${day(1)} Kwento 1.mp4`,
    `${day(2)} Kwento 2 - caption.txt`, `${day(2)} Kwento 2.jpg`, `${day(2)} Kwento 2.mp4`,
    `${day(3)} EP2 Kwento 3 - caption.txt`, `${day(3)} EP2 Kwento 3.jpg`, `${day(3)} EP2 Kwento 3.mp4`,
  ].sort());
  assert.deepEqual(readFileSync(join(dir, `${day(1)} Kwento 1.mp4`)), mp4(1), 'the finished video, not the upload');
  assert.deepEqual(readFileSync(join(dir, `${day(1)} Kwento 1.jpg`)), JPG);
  assert.match(readFileSync(join(dir, `${day(2)} Kwento 2 - caption.txt`), 'utf8'), /^Ang caption 2\./);
  assert.deepEqual(store.rows.map(r => r.pc_file), [`${day(1)} Kwento 1.mp4`, `${day(2)} Kwento 2.mp4`, `${day(3)} EP2 Kwento 3.mp4`, null]);
  assert.equal(desktopVideo(dir, store.rows[0].pc_file), join(dir, store.rows[0].pc_file));
  assert.ok(existsSync(join(root, 'reels', 'reel-1', 'reel-1.mp4')) && existsSync(join(root, 'reels', 'reel-1', 'upload.mp4')),
    'reels/<slug>/ keeps its files');
  assert.equal(lines.length, 3);
});

test('the backfill runs once: a second pass copies nothing and writes nothing, even after the owner renames or deletes a file', async () => {
  [1, 2].forEach(n => made(n));
  const store = cloudStore([reel(1), reel(2)]);
  const deps = { store, root, videoDir: dir, log: () => {} };
  await runExports(deps);
  const before = ls();
  const updates = [];
  const update = store.update;
  store.update = async (...a) => { updates.push(a); return update(...a); };
  assert.deepEqual(await runExports(deps), { copied: 0, more: false });
  assert.deepEqual(await runExports(deps, { fresh: true }), { copied: 0, more: false });
  assert.deepEqual(ls(), before);
  assert.deepEqual(updates, []);
  const { rmSync, renameSync } = await import('node:fs');
  rmSync(join(dir, store.rows[0].pc_file));
  renameSync(join(dir, store.rows[1].pc_file), join(dir, 'pinalitan ko.mp4'));
  assert.deepEqual(await runExports(deps, { fresh: true }), { copied: 0, more: false }, 'the row, not the name, says it was copied');
});

test("never overwrites: an owner's file by the same name stays, and the reel's copy takes the next name", async () => {
  made(1);
  mkdirSync(dir, { recursive: true });
  const base = exportBase(reel(1));
  writeFileSync(join(dir, `${base}.mp4`), 'the owner\'s own video');
  writeFileSync(join(dir, `${base} (2) - caption.txt`), 'the owner\'s notes');
  const store = cloudStore([reel(1)]);
  await runExports({ store, root, videoDir: dir, log: () => {} });
  assert.equal(readFileSync(join(dir, `${base}.mp4`), 'utf8'), 'the owner\'s own video');
  assert.equal(readFileSync(join(dir, `${base} (2) - caption.txt`), 'utf8'), 'the owner\'s notes');
  assert.equal(store.rows[0].pc_file, `${base} (3).mp4`);
  assert.deepEqual(readFileSync(join(dir, `${base} (3).mp4`)), mp4(1));
});

test('two reels with the same day and title get their own names', async () => {
  made(1);
  made(2);
  const same = { created_at: '2026-12-10T02:00:00Z', title: 'Ang Kapre' };
  const store = cloudStore([reel(1, same), reel(2, same)]);
  await runExports({ store, root, videoDir: dir, log: () => {} });
  assert.deepEqual(store.rows.map(r => r.pc_file), ['2026-12-10 Ang Kapre.mp4', '2026-12-10 Ang Kapre (2).mp4']);
  assert.deepEqual(readFileSync(join(dir, '2026-12-10 Ang Kapre (2).mp4')), mp4(2));
});

test('files a power cut zeroed are never copied: the upload is copied when only the finished video is zeroed', async () => {
  made(1, { finished: Buffer.alloc(5000), upload: Buffer.alloc(5000) });     // nothing good: skipped, said once
  made(2, { finished: Buffer.alloc(5000) });                                  // the upload copy instead
  made(3, { thumb: Buffer.alloc(300) });                                      // the video, but no thumbnail
  const store = cloudStore([reel(1), reel(2), reel(3)]);
  const lines = [];
  const deps = { store, root, videoDir: dir, log: l => lines.push(l) };
  assert.equal((await runExports(deps)).copied, 2);
  assert.equal(store.rows[0].pc_file, null);
  assert.deepEqual(readFileSync(join(dir, store.rows[1].pc_file)), mp4(52));
  assert.ok(!ls().some(f => f.includes('Kwento 3') && f.endsWith('.jpg')), 'a zeroed thumbnail is left out');
  assert.ok(ls().some(f => f.includes('Kwento 3') && f.endsWith('caption.txt')));
  await runExports(deps, { fresh: true });
  await runExports(deps, { fresh: true });
  assert.equal(lines.filter(l => l.includes('reel-1')).length, 1, 'said once');
});

test('a copy made just before a power cut, before its row was written, is found again, not copied twice', async () => {
  made(1);
  const store = cloudStore([reel(1)]);
  const update = store.update;
  store.update = async () => { throw new Error('update: fetch failed'); };
  const deps = { store, root, videoDir: dir, log: () => {} };
  assert.equal((await runExports(deps)).copied, 0);
  assert.equal(ls().filter(f => f.endsWith('.mp4')).length, 1, 'the video went in, the row did not hear of it');
  writeFileSync(join(dir, `${exportBase(reel(1))}.mp4.partial`), 'half of an earlier try');
  store.update = update;
  assert.equal((await runExports(deps, { fresh: true })).copied, 1);
  assert.equal(store.rows[0].pc_file, `${exportBase(reel(1))}.mp4`);
  assert.equal(ls().filter(f => f.endsWith('.mp4')).length, 1, 'no "(2)"');
});

test('a big backfill goes 10 a pass, so the other chores never wait long', async () => {
  const rows = [];
  for (let n = 1; n <= 12; n++) { made(n); rows.push(reel(n, { title: `Kwento ${n}` })); }
  const store = cloudStore(rows);
  const deps = { store, root, videoDir: dir, log: () => {} };
  assert.deepEqual(await runExports(deps), { copied: 10, more: true });
  assert.deepEqual(await runExports(deps), { copied: 2, more: false });
});

test("a reel just made is copied by the render, and a copy that fails is logged, never thrown", async () => {
  made(1);
  const store = cloudStore([reel(1, { status: 'rendering' })]);
  const lines = [];
  const file = await exportNew({ store, root, videoDir: dir, log: l => lines.push(l) }, store.rows[0]);
  assert.equal(file, `${exportBase(reel(1))}.mp4`);
  assert.equal(await exportNew({ store, root, log: () => {} }, store.rows[0]), null, 'no folder set: nothing');
  writeFileSync(join(root, 'blocked'), 'a file where the folder should be');
  assert.equal(await exportNew({ store, root, videoDir: join(root, 'blocked', 'x'), log: l => lines.push(l) }, store.rows[0]), null);
  assert.match(lines.at(-1), /^pc folder: reel-1: /);
});

test("the folder's numbers: its videos, their bytes, and the drive's free space", async () => {
  assert.deepEqual({ ...pcStats(dir), pc_free: 0 }, { pc_folder: dir, pc_videos: 0, pc_bytes: 0, pc_free: 0 }, 'not made yet');
  assert.ok(pcStats(dir).pc_free > 0, 'the free space of the drive it will be on');
  [1, 2].forEach(n => made(n));
  await runExports({ store: cloudStore([reel(1), reel(2)]), root, videoDir: dir, log: () => {} });
  writeFileSync(join(dir, 'notes.txt'), 'not a video');
  const s = pcStats(dir);
  assert.equal(s.pc_videos, 2);
  assert.equal(s.pc_bytes, mp4(1).length + mp4(2).length);
  assert.ok(Number.isFinite(s.pc_free) && s.pc_free > 0);
});
