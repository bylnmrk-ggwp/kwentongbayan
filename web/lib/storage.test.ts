// node --test lib/storage.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEEP_DAYS, KEEP_CHOICES, KEEP_MAX_DAYS, LOW_DISK, STORAGE_LIMIT, cloudNote, fetchNote, folderLabel, formatBytes, keepDays,
  keepNote, keepValue, onPcText, parseKeep, pcFileText, pcLine, removalDate, storageMeter, willRemove } from './storage.ts';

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
  assert.equal(formatBytes(6_648_603_433), '6.6 GB');
  assert.equal(formatBytes(501_947_187_200), '502 GB');
  assert.equal(formatBytes(-5), '0 KB');
});

test('the cloud meter says the cloud is temporary: "Pansamantala sa cloud: 90 MB sa 1 GB", no warning under 80%', () => {
  assert.equal(STORAGE_LIMIT, 1e9);
  assert.deepEqual(storageMeter(90_000_000), { text: 'Pansamantala sa cloud: 90 MB sa 1 GB', percent: 9, level: 'ok', hint: null });
  assert.equal(storageMeter(799_999_999)!.level, 'ok');
  assert.equal(storageMeter(0)!.percent, 0);
  assert.equal(storageMeter(null), null, 'the database did not say');
  assert.equal(storageMeter(undefined), null);
  assert.equal(storageMeter(NaN), null);
});

test('the cloud meter warns from 80%: the PC takes the oldest out while it is on, and every video is still on the PC', () => {
  const warn = storageMeter(840_000_000, 700e6)!;
  assert.equal(warn.level, 'warn');
  assert.equal(warn.percent, 84);
  assert.match(warn.hint!, /^Malapit nang mapuno ang cloud \(84%\)\. /);
  assert.match(warn.hint!, /kapag lampas na sa 700 MB ang mga video/);
  assert.match(warn.hint!, /buksan ang PC/);
  assert.match(warn.hint!, /Nasa PC mo pa rin ang lahat ng video/);
  assert.doesNotMatch(warn.hint!, /7 araw|Huwag burahin/);
  assert.match(storageMeter(800_000_000)!.hint!, /kapag marami na ang mga video/, 'the budget not known yet');
  const full = storageMeter(1_050_000_000)!;
  assert.equal(full.level, 'full');
  assert.equal(full.percent, 100);
  assert.equal(full.text, 'Pansamantala sa cloud: 1.1 GB sa 1 GB');
  assert.match(full.hint!, /^Puno na ang cloud: hindi muna mailalagay roon ng PC ang mga bagong video \(nasa PC mo pa rin ang mga ito\)\./);
});

test('what the cloud is for, with the budget the PC keeps', () => {
  assert.equal(cloudNote(700e6), 'Pansamantala lang ang mga video sa cloud, para mapanood, ma-download o ma-share mo sa phone. '
    + 'Hanggang 700 MB lang ng video ang itinatabi rito: kapag lumampas, inaalis ng PC ang pinakaluma. Nasa PC mo ang lahat.');
  assert.match(cloudNote(null), /Kusang inaalis ng PC ang mga lumang video rito\./);
});

test('the PC line: "Sa PC: 47 video · 6.6 GB · 502 GB pa ang bakante", and a warning under 10 GB free', () => {
  const pc = { pc_folder: 'C:\\Users\\user1\\Desktop\\Kwentong Bayan Videos', pc_videos: 47, pc_bytes: 6_648_603_433, pc_free: 501_947_187_200, cloud_budget: 700e6 };
  assert.deepEqual(pcLine(pc), { text: 'Sa PC: 47 video · 6.6 GB · 502 GB pa ang bakante', folder: 'Desktop\\Kwentong Bayan Videos', low: false, hint: null });
  assert.equal(LOW_DISK, 10e9);
  const low = pcLine({ ...pc, pc_free: 8_200_000_000 })!;
  assert.equal(low.low, true);
  assert.equal(low.text, 'Sa PC: 47 video · 6.6 GB · 8.2 GB pa ang bakante');
  assert.match(low.hint!, /^Paubos na ang espasyo sa PC: 8.2 GB na lang ang bakante\./);
  assert.equal(pcLine({ ...pc, pc_free: 10e9 })!.low, false);
  assert.equal(pcLine({ ...pc, pc_free: null })!.text, 'Sa PC: 47 video · 6.6 GB', 'free space unknown: left out');
  assert.equal(pcLine({ ...pc, pc_videos: null }), null, 'the PC has not counted yet');
  assert.equal(pcLine(null), null);
  assert.equal(pcLine({ ...pc, pc_videos: 0, pc_bytes: 0 })!.text, 'Sa PC: 0 video · 0 KB · 502 GB pa ang bakante');
});

test('the folder as the owner finds it, and where a reel\'s copy is', () => {
  assert.equal(folderLabel('C:\\Users\\user1\\Desktop\\Kwentong Bayan Videos'), 'Desktop\\Kwentong Bayan Videos');
  assert.equal(folderLabel('D:/Mga Video/KB/'), 'Mga Video\\KB');
  assert.equal(folderLabel(null), null);
  assert.equal(pcFileText('2026-12-10 Ang Kapre.mp4', 'C:\\Users\\user1\\Desktop\\Kwentong Bayan Videos'),
    'Desktop\\Kwentong Bayan Videos\\2026-12-10 Ang Kapre.mp4');
  assert.equal(pcFileText('a.mp4', null), 'Kwentong Bayan Videos\\a.mp4');
  assert.equal(pcFileText(null, 'x'), null, 'not copied yet: nothing to say');
});

test("the owner's choice of days: 1, 3 or 7; 1 until they pick; no more \"Huwag burahin\"", () => {
  assert.equal(DEFAULT_KEEP_DAYS, 1);
  assert.equal(KEEP_MAX_DAYS, 7);
  assert.deepEqual(KEEP_CHOICES.map(c => c.value), ['1', '3', '7']);
  assert.match(KEEP_CHOICES[0].label, /inirerekomenda/);
  assert.equal(parseKeep('1'), 1);
  assert.equal(parseKeep('7'), 7);
  for (const bad of ['', 'never', '0', '5', '14', '30', 'abc', '1.5']) assert.equal(parseKeep(bad), undefined, bad);
  assert.equal(keepValue(undefined), '1');
  assert.equal(keepValue(3), '3');
  assert.equal(keepValue(5), '1', 'a number not in the list shows as the default');
  assert.equal(keepDays(null), 1, 'no settings row yet');
  assert.equal(keepDays({ keep_video_days: null }), 7, 'the "Huwag burahin" of before is the longest choice');
  assert.equal(keepDays({ keep_video_days: 30 }), 7);
  assert.equal(keepDays({ keep_video_days: 3 }), 3);
});

// The same cases as worker/test/cleanup.test.mjs "which videos go".
test('the days rule: a video goes N days after its last download, never before, never undownloaded, never twice', () => {
  const r = (o: object) => ({ status: 'done', downloaded_at: null, video_removed_at: null, restore_requested_at: null, restore_error: null, ...o });
  assert.equal(willRemove(r({ downloaded_at: daysAgo(1.1) }), 1, NOW), true);
  assert.equal(willRemove(r({ downloaded_at: daysAgo(1) }), 1, NOW), true, 'exactly a day');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(0.9) }), 1, NOW), false);
  assert.equal(willRemove(r({}), 1, NOW), false, 'never downloaded or shared: only the budget may take it');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), video_removed_at: daysAgo(33) }), 1, NOW), false, 'already removed');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), restore_requested_at: daysAgo(0) }), 1, NOW), false, 'being put back');
  assert.equal(willRemove(r({ downloaded_at: daysAgo(40), status: 'failed' }), 1, NOW), false);
  assert.equal(willRemove(r({ downloaded_at: daysAgo(4) }), 3, NOW), true);
  assert.equal(willRemove(r({ downloaded_at: daysAgo(4) }), 7, NOW), false);
  assert.equal(removalDate(daysAgo(0.25), 1)!.toISOString(), new Date(NOW + 0.75 * DAY).toISOString());
  assert.equal(removalDate(null, 1), null);
  assert.equal(removalDate('not a date', 1), null);
});

test('a reel whose video is only on the PC never says it was downloaded unless it was', () => {
  assert.equal(onPcText(null), 'Wala ito ngayon sa cloud, para may lugar ang mga bagong video.');
  assert.doesNotMatch(onPcText(null), /download/i);
  assert.equal(onPcText('2026-12-09T07:15:00Z'),
    'Wala ito ngayon sa cloud, para may lugar ang mga bagong video. Na-download o na-share mo ito noong Dec 9, 2026, 3:15 PM.');
  assert.match(fetchNote(1), /^Ipapadala ito ulit ng PC sa cloud sa loob ng ilang minuto, pero habang naka-on lang ang PC\./);
  assert.match(fetchNote(1), /aalisin ito ng PC isang araw matapos mong i-download o i-share, o mas maaga kapag kailangan ng lugar\.$/);
  assert.match(fetchNote(3), /3 araw matapos/);
});

test('the note under a video in the cloud: before a download, that it is there for a while; after, when it goes', () => {
  assert.equal(keepNote(null, 1), 'Pansamantala lang ang video sa cloud: aalisin ito ng PC isang araw matapos mong i-download o '
    + 'i-share, o mas maaga kapag kailangan ng lugar ng mga bagong video. Nasa PC mo pa rin ito.');
  assert.doesNotMatch(keepNote(null, 1), /Na-download/);
  assert.equal(keepNote('2026-12-09T07:15:00Z', 1), 'Na-download o na-share mo ito noong Dec 9, 2026, 3:15 PM. Aalisin ng PC '
    + 'ang video sa cloud bandang Dec 10, 2026, 3:15 PM, o mas maaga kapag kailangan ng lugar; nasa PC mo pa rin ito.');
  assert.match(keepNote('2026-12-09T07:15:00Z', 7), /bandang Dec 16, 2026, 3:15 PM/);
  for (const text of [keepNote(null, 1), keepNote(daysAgo(1), 7), onPcText(null), fetchNote(1), cloudNote(700e6)]) {
    assert.doesNotMatch(text, /7 araw pagkatapos|Huwag burahin|Ibalik ang video/);
  }
});
