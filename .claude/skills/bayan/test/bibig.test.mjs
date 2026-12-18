// The mouth that follows the voice (engine/src/bibig.js): run with  node --test .claude/skills/bayan/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bibigSa, HOP } from '../engine/src/bibig.js';

// script line 0: "Bata ito" ; line 1: "Mama ng" ; words as tl_timing.py writes them
const W = [
  { w: 'Bata', s: 1.0, e: 1.4, line: 0 }, { w: 'ito.', s: 1.4, e: 1.8, line: 0 },
  { w: '"Mama', s: 3.0, e: 3.4, line: 1 }, { w: 'ng', s: 3.4, e: 3.6, line: 1 },
];
const LOUD = '9'.repeat(Math.round(5 / HOP));             // a loud voice all through 5 s

test('outside the line\'s words the mouth is shut: a small smile, or what sara asks', () => {
  assert.deepEqual(bibigSa(W, LOUD, .5, 0), { bibig: 'ngiti', buka: 0 });
  assert.deepEqual(bibigSa(W, LOUD, 2.5, 0), { bibig: 'ngiti', buka: 0 }, 'between the lines');
  assert.deepEqual(bibigSa(W, LOUD, .5, 0, { sara: 'o' }), { bibig: 'o', buka: 0 });
});

test('inside a word of the line the mouth talks, shaped by the vowel being said', () => {
  const m = bibigSa(W, LOUD, 1.1, 0);                     // "ba" of Bata, mid-syllable
  assert.equal(m.bibig, 'salita'); assert.equal(m.patinig, 'a'); assert.ok(m.buka > .7, `buka ${m.buka}`);
  assert.equal(bibigSa(W, LOUD, 1.5, 0).patinig, 'e', 'the i of ito');
  assert.equal(bibigSa(W, LOUD, 1.7, 0).patinig, 'o', 'the o of ito');
});

test('only the lines asked for move the mouth: a number, a list, or every line', () => {
  assert.equal(bibigSa(W, LOUD, 1.1, 1).buka, 0, 'line 0 is said, not line 1');
  assert.equal(bibigSa(W, LOUD, 1.1, [1, 0]).bibig, 'salita');
  assert.equal(bibigSa(W, LOUD, 3.5, undefined).bibig, 'salita', 'no line given: any speech');
});

test('m, b and p shut the lips at the start of their syllable', () => {
  assert.equal(bibigSa(W, LOUD, 3.01, 1).buka, 0, 'the m of Mama, a quote mark before it');
  assert.ok(bibigSa(W, LOUD, 1.01, 0).buka < .05, 'the b of Bata');
  assert.ok(bibigSa(W, LOUD, 1.41, 0).buka > .2, 'ito starts on a vowel: open from the start');
});

test('a word without a vowel (ng) is said as one syllable on a', () => {
  const m = bibigSa(W, LOUD, 3.5, 1);
  assert.equal(m.patinig, 'a'); assert.ok(m.buka > .5);
});

test('the voice\'s loudness opens the mouth: silent in the take, shut; quiet, less open', () => {
  const quiet = '9'.repeat(Math.round(1.05 / HOP)) + '0'.repeat(100);   // a pause in the take from 1.05 s
  assert.equal(bibigSa(W, quiet, 1.1, 0).buka, 0);
  const soft = '3'.repeat(500);
  assert.ok(bibigSa(W, soft, 1.1, 0).buka < bibigSa(W, LOUD, 1.1, 0).buka);
  assert.ok(bibigSa(W, '', 1.1, 0).buka > .7, 'no loudness track (an older words.js): the words alone');
});

test('sigla: sad talk keeps its corners down and shuts to a frown, happy talk to a smile', () => {
  assert.equal(bibigSa(W, LOUD, 1.1, 0, { sigla: -1 }).sigla, -1);
  assert.deepEqual(bibigSa(W, LOUD, .5, 0, { sigla: -1 }), { bibig: 'simangot', buka: 0 });
  assert.deepEqual(bibigSa(W, LOUD, .5, 0, { sigla: 0 }), { bibig: 'seryoso', buka: 0 });
});

test('with no words yet (before tl_timing.py) the mouth flaps by itself, so a shot still talks', () => {
  const seen = new Set(), open = [];
  for (let T = 0; T < 2; T += 1 / 30) { const m = bibigSa([], '', T, 3); seen.add(m.patinig); open.push(m.buka); }
  assert.ok(Math.max(...open) > .6 && Math.min(...open) < .2, 'it opens and shuts');
  assert.ok(seen.size >= 2, 'more than one vowel shape');
});

test('it depends only on T (a render can start mid-shot)', () => {
  assert.deepEqual(bibigSa(W, LOUD, 1.234, 0), bibigSa(W, LOUD, 1.234, 0));
});
