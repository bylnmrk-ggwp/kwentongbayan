import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KANTA, KANTA_LINK, KANTA_MAX, kantaLabel, kantaResults, kantaSearchUrl, parseKanta, youtubeUrl, APP_STEPS } from './kanta.ts';

test('parseKanta trims and collapses spaces, and none is null', () => {
  assert.deepEqual(parseKanta('  Ako   ang bagyo — SHEAN '), { kanta: 'Ako ang bagyo — SHEAN' });
  for (const none of ['', '   ', null, undefined]) assert.deepEqual(parseKanta(none), { kanta: null });
});

test('parseKanta allows 150 letters, not 151', () => {
  const long = parseKanta('a'.repeat(KANTA_MAX + 1));
  assert.ok('error' in long && long.error.includes('150'));
  assert.deepEqual(parseKanta('a'.repeat(KANTA_MAX)), { kanta: 'a'.repeat(KANTA_MAX) });
});

test('parseKanta refuses a link', () => {
  for (const link of ['https://youtu.be/x', 'ito www.spotify.com', 'HTTP://x']) assert.deepEqual(parseKanta(link), { error: KANTA_LINK });
});

test('the default song and its label', () => {
  assert.equal(kantaLabel({ title: 'Ako ang bagyo', artist: 'SHEAN' }), 'Ako ang bagyo — SHEAN');
  assert.equal(DEFAULT_KANTA, 'Ako Ang Bagyo — SHEAN');
});

test('kantaSearchUrl asks iTunes for 12 Philippine songs, with the words escaped', () => {
  const url = kantaSearchUrl('ako ang bagyo & x');
  assert.ok(url.startsWith('https://itunes.apple.com/search?'));
  const p = new URL(url).searchParams;
  assert.equal(p.get('term'), 'ako ang bagyo & x');
  assert.equal(p.get('media'), 'music');
  assert.equal(p.get('entity'), 'song');
  assert.equal(p.get('country'), 'PH');
  assert.equal(p.get('limit'), '12');
});

test('kantaResults maps rows to songs, without duplicates, bad rows or previews', () => {
  const row = (trackName?: string, artistName?: string, extra: object = {}) => ({ trackName, artistName, artworkUrl60: 'a.jpg', ...extra });
  assert.deepEqual(kantaResults({ results: [row(' Ako ang bagyo ', 'SHEAN')] }), [{ title: 'Ako ang bagyo', artist: 'SHEAN', art: 'a.jpg' }]);
  assert.equal(kantaResults({ results: [row('Ako ang bagyo', 'SHEAN'), row('AKO ANG BAGYO', 'shean')] }).length, 1, 'same song, different case');
  assert.equal(kantaResults({ results: [row(undefined, 'SHEAN'), row('Awit', undefined)] }).length, 0);
  assert.equal(kantaResults({ results: Array.from({ length: 9 }, (_, i) => row(`Awit ${i}`, 'X')) }).length, 6);
  for (const none of [null, {}, { results: 'x' }]) assert.deepEqual(kantaResults(none), []);
  assert.equal(kantaResults({ results: [row('x'.repeat(KANTA_MAX), 'B'), row('Awit', 'B')] }).length, 1, 'a label past KANTA_MAX is skipped');
  assert.equal(kantaResults({ results: [{ trackName: 'A', artistName: 'B' }] })[0].art, null);
  assert.equal('previewUrl' in kantaResults({ results: [row('A', 'B', { previewUrl: 'p.m4a' })] })[0], false);
  assert.equal(kantaResults({ results: [row('A', 'B', { artworkUrl100: 'big.jpg' })] })[0].art, 'big.jpg', 'the bigger cover when there is one');
});

test('youtubeUrl opens a YouTube search for the song, to hear it (nothing is downloaded)', () => {
  const url = new URL(youtubeUrl('Ako Ang Bagyo — SHEAN'));
  assert.equal(url.origin + url.pathname, 'https://www.youtube.com/results');
  assert.equal(url.searchParams.get('search_query'), 'Ako Ang Bagyo SHEAN', 'the dash is left out');
  assert.equal(new URL(youtubeUrl('a & b?')).searchParams.get('search_query'), 'a & b?');
});

test('APP_STEPS tell how to add the real song in the Facebook and TikTok apps, under the voice', () => {
  assert.deepEqual(APP_STEPS.map(s => s.app), ['Facebook', 'TikTok']);
  const [fb, tt] = APP_STEPS.map(s => s.steps);
  assert.match(fb, /Audio/);
  assert.match(fb, /chorus/);
  assert.match(fb, /15–20%/);
  assert.match(tt, /Add sound/);
  assert.match(tt, /Volume/);
  assert.match(tt, /Original sound 100/);
});
