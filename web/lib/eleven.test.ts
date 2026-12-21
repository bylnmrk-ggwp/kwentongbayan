import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elevenLine, elevenStatus, parseElevenKey } from './eleven.ts';

const KEY = `sk_${'0123456789abcdef'.repeat(3)}`;

test('an ElevenLabs key is kept as it is, without the spaces a copy brings; anything else is refused', () => {
  assert.equal(parseElevenKey(`  ${KEY}\n`), KEY);
  assert.equal(parseElevenKey('a'.repeat(32)), 'a'.repeat(32), 'an older key, 32 letters');
  for (const bad of ['', 'sk_short', `${KEY} ${KEY}`, `${KEY}\nOWNER_ID=x`, 'x'.repeat(201), 'sk_é'.padEnd(40, 'a')]) {
    assert.equal(parseElevenKey(bad), null, JSON.stringify(bad));
  }
});

test('the PC\'s word on ElevenLabs is read safely, whatever the database holds', () => {
  assert.equal(elevenStatus(null), null);
  assert.equal(elevenStatus('on'), null);
  assert.deepEqual(elevenStatus({ on: true, tier: 'starter', used: 1200, limit: 30000, error: null, checked_at: '2026-12-21T08:00:00Z' }),
    { on: true, tier: 'starter', used: 1200, limit: 30000, error: null, checkedAt: '2026-12-21T08:00:00Z' });
  assert.deepEqual(elevenStatus({ on: 'yes', used: -1, limit: 'x', tier: '' }),
    { on: false, tier: null, used: null, limit: null, error: null, checkedAt: null });
});

test('the card says whether the reels use ElevenLabs, and how much of the month is used', () => {
  assert.match(elevenLine(null), /Hindi pa/);
  assert.match(elevenLine(elevenStatus({ on: false })), /Naka-off/);
  const on = elevenLine(elevenStatus({ on: true, tier: 'starter', used: 1200, limit: 30000 }));
  assert.match(on, /Naka-on/);
  assert.match(on, /\[lolo\], \[ginoo\]/, 'the characters ElevenLabs reads');
  assert.match(on, /\[lola\], \[babae\], \[lolo\]/, 'lola and babae with ElevenLabs since 2026-12-22');
  assert.match(on, /ang kuwentista at ang mga bata ay boses ng PC/, 'and the ones the PC reads');
  assert.match(on, /starter/);
  assert.match(on, /1,200 sa 30,000/);
  assert.doesNotMatch(elevenLine(elevenStatus({ on: true })), /titik/, 'a key that can\'t read its plan shows no numbers');
});
