// node --test lib/storage.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEEP_DAYS, KEEP_CHOICES, STORAGE_LIMIT, formatBytes, keepDays, keepNote, keepValue, parseKeep, removalDate, removedText,
  storageMeter, willRemove } from './storage.ts';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-16T04:00:00Z');                 // 12:00 noon in Manila
const daysAgo = (d: number) => new Date(NOW - d * DAY).toISOString();

test('bytes as the owner reads them', () => {
  assert.equal(formatBytes(0), '0 KB');
  assert.equal(formatBytes(300), '1 KB');
  assert.equal(formatBytes(850_000), '850 KB');
  assert.equal(formatBytes(420_000_000), '420 MB');
  assert.equal(formatBytes(999_499_999), '999 MB');
  assert.equal(formatBytes(1_000_000_000), '1 GB');
  assert.equal(formatBytes(1_230_000_000), '1.2 GB');
  assert.equal(formatBytes(-5), '0 KB');
});

test('the meter: "Nagamit: 420 MB sa 1 GB", with no warning under 80%', () => {
  assert.equal(STORAGE_LIMIT, 1e9);
  assert.deepEqual(storageMeter(420_000_000), { text: 'Nagamit: 420 MB sa 1 GB', percent: 42, level: 'ok', hint: null });
  assert.equal(storageMeter(799_999_999)!.level, 'ok');
  assert.equal(storageMeter(0)!.percent, 0);
  assert.equal(storageMeter(null), null, 'the database did not say');
  assert.equal(storageMeter(undefined), null);
  assert.equal(storageMeter(NaN), null);
});

test('the meter warns from 80%, with what to do', () => {
  const warn = storageMeter(840_000_000)!;
  assert.equal(warn.level, 'warn');
  assert.equal(warn.percent, 84);
  assert.match(warn.hint!, /^Malapit nang mapuno ang storage \(84%\)\. /);
  assert.match(warn.hint!, /I-download o i-share ang mga tapos nang video: buburahin ng PC sa cloud ang bawat isa 7 araw pagkatapos/);
  assert.match(warn.hint!, /burahin ang mga lumang reel/);
  assert.match(storageMeter(800_000_000, 14)!.hint!, /14 araw pagkatapos/);
  assert.match(storageMeter(800_000_000, null)!.hint!, /Huwag burahin/, 'with cleanup off, it says to turn it on');
});

test('the meter at or past the limit: the PC can no longer upload', () => {
  const full = storageMeter(1_050_000_000)!;
  assert.equal(full.level, 'full');
  assert.equal(full.percent, 100);
  assert.equal(full.text, 'Nagamit: 1.1 GB sa 1 GB');
  assert.match(full.hint!, /^Puno na ang storage: hindi na makakapag-upload ang PC ng bagong video\./);
});

test("the owner's choice of days: 3, 7, 14, 30 or never; 7 until they pick", () => {
  assert.equal(DEFAULT_KEEP_DAYS, 7);
  assert.deepEqual(KEEP_CHOICES.map(c => c.value), ['3', '7', '14', '30', 'never']);
  assert.equal(parseKeep('3'), 3);
  assert.equal(parseKeep('30'), 30);
  assert.equal(parseKeep('never'), null);
  for (const bad of ['', '5', '0', '-1', 'abc', '7.5']) assert.equal(parseKeep(bad), undefined, bad);
  assert.equal(keepValue(undefined), '7');
  assert.equal(keepValue(null), 'never');
  assert.equal(keepValue(14), '14');
  assert.equal(keepValue(5), '7', 'a number not in the list shows as the default');
  assert.equal(keepDays(null), 7, 'no settings row yet');
  assert.equal(keepDays({ keep_video_days: null }), null);
  assert.equal(keepDays({ keep_video_days: 3 }), 3);
});

// The same cases as worker/test/cleanup.test.mjs "which videos go".
test('cleanup selection: a video goes N days after its last download, never before, never undownloaded, never twice', () => {
  const r = (o: object) => ({ status: 'done', downloaded_at: null, video_removed_at: null, restore_requested_at: null, restore_error: null, ...o });
  assert.equal(willRemove(r({ downloaded_at: daysAgo(8) }), 7, NOW), true);
  assert.equal(willRemove(r({ downloaded_at: daysAgo(7) }), 7, NOW), true, 'exactly 7 days');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(6.9) }), 7, NOW), false);
  assert.equal(willRemove(r({}), 7, NOW), false, 'never downloaded or shared');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), video_removed_at: daysAgo(33) }), 7, NOW), false, 'already removed');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), restore_requested_at: daysAgo(0) }), 7, NOW), false, 'being put back');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), status: 'failed' }), 7, NOW), false);
  assert.equal(willRemove(r({ downloaded_at: daysAgo(400) }), null, NOW), false, '"Huwag burahin"');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(4) }), 3, NOW), true);
  assert.equal(removalDate(daysAgo(2), 7)!.toISOString(), new Date(NOW + 5 * DAY).toISOString());
  assert.equal(removalDate(null, 7), null);
  assert.equal(removalDate('not a date', 7), null);
});

test('what a removed reel says, and the note under a downloaded one', () => {
  assert.equal(removedText('2026-12-09T07:15:00Z'),
    'Inalis na sa cloud ang video para makatipid ng espasyo (na-download mo na noong Dec 9, 2026, 3:15 PM).');
  assert.equal(removedText(null), 'Inalis na sa cloud ang video para makatipid ng espasyo.');
  assert.equal(keepNote(null, 7), null, 'nothing before a download');
  assert.equal(keepNote('2026-12-09T07:15:00Z', 7),
    'Na-download mo na ito noong Dec 9, 2026, 3:15 PM. Aalisin ng PC ang video sa cloud sa Dec 16, 2026 para makatipid ng espasyo; may kopya pa rin sa PC mo.');
  assert.match(keepNote('2026-12-09T07:15:00Z', null)!, /Hindi ito buburahin sa cloud \(Huwag burahin\)\.$/);
});
