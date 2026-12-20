// node --test lib/thumbnail.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_LOOK, THUMB_FONT, THUMB_KULAY, THUMB_PUWESTO, parseThumbLook, thumbLook } from './thumbnail.ts';

const html = readFileSync(new URL('../../brand/thumbnail.html', import.meta.url), 'utf8');

test('the default is the look every thumbnail had: the logo on, gold Lora at the bottom', () => {
  assert.deepEqual(DEFAULT_LOOK, { logo: true, kulay: 'ginto', font: 'klasiko', puwesto: 'ibaba' });
  assert.deepEqual(thumbLook(null), DEFAULT_LOOK, 'no settings row yet');
  assert.deepEqual(thumbLook(undefined), DEFAULT_LOOK);
  assert.deepEqual(thumbLook({ thumb_logo: null, thumb_kulay: null, thumb_font: null, thumb_puwesto: null }), DEFAULT_LOOK);
  assert.deepEqual(thumbLook({}), DEFAULT_LOOK, 'a row from before the columns');
});

test('only a saved false turns the logo off', () => {
  assert.equal(thumbLook({ thumb_logo: false }).logo, false);
  assert.equal(thumbLook({ thumb_logo: true }).logo, true);
  assert.equal(thumbLook({ thumb_logo: null }).logo, true);
});

test('a saved choice is used; one no longer listed draws as the default', () => {
  assert.deepEqual(thumbLook({ thumb_logo: false, thumb_kulay: 'puti', thumb_font: 'makapal', thumb_puwesto: 'gitna' }),
    { logo: false, kulay: 'puti', font: 'makapal', puwesto: 'gitna' });
  assert.equal(thumbLook({ thumb_kulay: 'lila' }).kulay, 'ginto');
  assert.equal(thumbLook({ thumb_font: 'comic' }).font, 'klasiko');
  assert.equal(thumbLook({ thumb_puwesto: 'itaas' }).puwesto, 'ibaba');
});

test('parseThumbLook: the defaults are saved as null, the switch on only when it sends "on"', () => {
  assert.deepEqual(parseThumbLook({ logo: 'on', kulay: 'ginto', font: 'klasiko', puwesto: 'ibaba' }),
    { thumb_logo: true, thumb_kulay: null, thumb_font: null, thumb_puwesto: null });
  assert.deepEqual(parseThumbLook({ kulay: 'pula', font: 'makapal', puwesto: 'gitna' }),
    { thumb_logo: false, thumb_kulay: 'pula', thumb_font: 'makapal', thumb_puwesto: 'gitna' });
});

test('parseThumbLook refuses a choice that is not on its list', () => {
  const ok = { logo: 'on', kulay: 'ginto', font: 'klasiko', puwesto: 'ibaba' };
  assert.equal(parseThumbLook({ ...ok, kulay: 'lila' }), undefined);
  assert.equal(parseThumbLook({ ...ok, font: '' }), undefined);
  assert.equal(parseThumbLook({ ...ok, puwesto: 'ibaba; drop table' }), undefined);
  assert.equal(parseThumbLook({}), undefined);
});

test('every key is a short plain word, as the database check allows (^[a-z]{1,20}$), and none repeats', () => {
  for (const list of [THUMB_KULAY, THUMB_FONT, THUMB_PUWESTO]) {
    const keys = list.map(x => x.key);
    for (const k of keys) assert.match(k, /^[a-z]{1,20}$/);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test('brand/thumbnail.html draws every choice the website offers, the website default first, in the same colours', () => {
  for (const [name, list] of [['kulay', THUMB_KULAY], ['font', THUMB_FONT], ['puwesto', THUMB_PUWESTO]] as const) {
    const m = html.match(new RegExp(`pick\\('${name}', \\[([^\\]]*)\\]\\)`));
    assert.ok(m, `thumbnail.html picks ${name}`);
    assert.deepEqual(m[1].split(',').map(s => s.trim().replace(/'/g, '')), list.map(x => x.key), name);
  }
  for (const { key, fill } of THUMB_KULAY) assert.ok(html.includes(`body[data-kulay=${key}]`) && html.includes(`--fill: ${fill};`), key);
  assert.match(html, /body\[data-logo="0"\] #logo \{ display: none; \}/);
});
