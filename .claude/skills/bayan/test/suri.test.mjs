// The check before the render (engine/src/suri.js, render.mjs suri): run with  node --test .claude/skills/bayan/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagsamahin, buod } from '../engine/src/suri.js';

const STEP = .25;
// samples as window.suri(t) gives them, one every STEP from `from`, each with the findings `f(t)` returns
const run = (from, n, f, shot = 2) => Array.from({ length: n }, (_, i) => {
  const t = from + i * STEP;
  return { t, shot, findings: [].concat(f(t) ?? []) };
});
const cap = (who = 'nanay', y = 912, mali = true) => ({ check: 'captions', who, value: y, mali });

test('back-to-back samples of the same check and person merge into one range', () => {
  const r = pagsamahin(run(3.25, 5, () => cap()), STEP);         // 3.25, 3.50 … 4.25: five samples, 1.25 s
  assert.equal(r.length, 1);
  assert.deepEqual({ ...r[0], text: undefined }, { check: 'captions', who: 'nanay', shot: 2, from: 3.25, to: 4.5, level: 'MALI', value: 912, text: undefined });
  assert.equal(r[0].text, 'the face is under the captions (y 912)');
});

test('a gap of one step splits a range; other people and checks keep their own ranges', () => {
  const s = run(1, 9, t => t === 2 ? [] : [cap(), { check: 'floating', who: 'tatay', value: .11, mali: true }]);
  const r = pagsamahin(s, STEP);
  const caps = r.filter(x => x.check === 'captions');
  assert.deepEqual(caps.map(x => [x.from, x.to]), [[1, 2], [2.25, 3.25]]);
  assert.equal(r.filter(x => x.who === 'tatay').length, 2);
});

test('the same person in the next shot is a new range', () => {
  const s = [...run(1, 3, () => cap(), 1), ...run(1.75, 3, () => cap(), 2)];
  assert.deepEqual(pagsamahin(s, STEP).map(x => [x.shot, x.from, x.level]), [[1, 1, 'BABALA'], [2, 1.75, 'BABALA']]);
});

test('a face under the captions: 0.75 s is BABALA, 1.0 s is MALI, and a small face never MALI', () => {
  assert.equal(pagsamahin(run(5, 3, () => cap()), STEP)[0].level, 'BABALA');
  assert.equal(pagsamahin(run(5, 4, () => cap()), STEP)[0].level, 'MALI');
  assert.equal(pagsamahin(run(5, 8, () => cap('nanay', 912, false)), STEP)[0].level, 'BABALA', 'head under 30 px');
  // MALI needs the long run of big-face samples itself, not just a long range
  const mixed = run(5, 6, t => cap('nanay', 912, t !== 5.75));
  assert.equal(pagsamahin(mixed, STEP)[0].level, 'BABALA');
});

test('the range keeps the worst value it saw', () => {
  const ys = [880, 930, 905, 890];
  const r = pagsamahin(run(0, 4, t => cap('nanay', ys[t / STEP])), STEP);
  assert.equal(r[0].value, 930);
  assert.match(r[0].text, /y 930/);
  const g = [.09, .21, .12];
  assert.equal(pagsamahin(run(0, 3, t => ({ check: 'floating', who: 'a', value: g[t / STEP], mali: true })), STEP)[0].value, .21);
});

test('floating: 0.5 s is MALI, one sample BABALA; nothing at all below is only BABALA', () => {
  const fl = (n, v = .11, mali = true) => pagsamahin(run(9, n, () => ({ check: 'floating', who: 'tatay', value: v, mali })), STEP)[0];
  assert.equal(fl(1).level, 'BABALA');
  assert.equal(fl(1).text, 'floating 0.11 m');
  assert.equal(fl(2).level, 'MALI');
  assert.equal(fl(20, null, false).level, 'BABALA');
  assert.match(fl(20, null, false).text, /^nothing under the feet/);
});

test('a face cut at the side is never MALI, and BABALA only from 1.0 s', () => {
  const side = n => pagsamahin(run(0, n, () => ({ check: 'side', who: 'lola', value: 12, mali: false })), STEP);
  assert.deepEqual(side(3), []);
  assert.equal(side(4)[0].level, 'BABALA');
  assert.equal(side(40)[0].level, 'BABALA');
});

test('sinking is never MALI, BABALA from 0.5 s', () => {
  const sk = n => pagsamahin(run(0, n, () => ({ check: 'sinking', who: 'lola', value: .07, mali: false })), STEP);
  assert.deepEqual(sk(1), []);
  assert.equal(sk(2)[0].level, 'BABALA');
  assert.equal(sk(2)[0].text, 'sinking 0.07 m');
});

test('two people inside each other: MALI from 0.5 s', () => {
  const ov = n => pagsamahin(run(0, n, () => ({ check: 'overlap', who: 'lola + nanay', value: .12, mali: true })), STEP)[0];
  assert.equal(ov(1).level, 'BABALA');
  assert.equal(ov(2).level, 'MALI');
});

test('a page error, broken numbers and the camera through a card are MALI at once; each error message is its own range', () => {
  const s = run(4, 1, () => [
    { check: 'error', who: 'page', value: 'Cannot read properties of undefined', mali: true },
    { check: 'error', who: 'page', value: 'texture 404', mali: true },
    { check: 'nan', who: 'camera', value: 'position', mali: true },
    { check: 'camera', who: 'rosa', value: .08, mali: true },
  ]);
  const r = pagsamahin(s, STEP);
  assert.equal(r.length, 4);
  assert.ok(r.every(x => x.level === 'MALI'));
  assert.ok(r.some(x => x.text === 'texture 404'));
});

test('samples may come in any order', () => {
  const s = run(0, 4, () => cap()).reverse();
  const r = pagsamahin(s, STEP);
  assert.equal(r.length, 1);
  assert.equal(r[0].from, 0);
});

test('buod lists MALI first (then by time) and ends with the count line', () => {
  const ranges = [
    { check: 'floating', who: 'tatay', shot: 4, from: 9, to: 9.25, level: 'BABALA', text: 'floating 0.11 m' },
    { check: 'captions', who: 'nanay', shot: 2, from: 3.25, to: 4.5, level: 'MALI', text: 'the face is under the captions (y 912)' },
  ];
  assert.equal(buod(ranges), [
    'MALI   t 3.25-4.50  shot 2  nanay: the face is under the captions (y 912)',
    'BABALA t 9.00-9.25  shot 4  tatay: floating 0.11 m',
    'suri: 1 MALI, 1 BABALA (suri.json)',
  ].join('\n'));
  assert.equal(buod([]), 'suri: 0 MALI, 0 BABALA (suri.json)');
});

test('the full path: samples to the printed report', () => {
  const s = [...run(3.25, 5, () => cap()), ...run(9, 1, () => ({ check: 'floating', who: 'tatay', value: .11, mali: true }), 4)];
  assert.match(buod(pagsamahin(s, STEP)), /^MALI {3}t 3\.25-4\.50 {2}shot 2 {2}nanay: .*\nBABALA t 9\.00-9\.25 {2}shot 4 {2}tatay: floating 0\.11 m\nsuri: 1 MALI, 1 BABALA/);
});
