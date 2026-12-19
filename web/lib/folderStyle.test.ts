import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOLDER_ICONS, FOLDER_KULAY, folderLook, parseIcon, parseKulay } from './folderStyle.ts';

// Relative luminance and contrast (WCAG 2), to keep every colour visible on the near-black page.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('every folder colour and every icon tint shows on the page (at least 3:1 against #09090b)', () => {
  for (const { key, hex } of FOLDER_KULAY) assert.ok(contrast(hex, '#09090b') >= 3, `${key} ${hex}`);
  for (const { key, tint } of FOLDER_ICONS) assert.ok(contrast(tint, '#09090b') >= 3, `${key} ${tint}`);
});

test('the keys are short plain words, as the database check allows (^[a-z]{1,20}$), and none repeats', () => {
  for (const list of [FOLDER_KULAY, FOLDER_ICONS]) {
    const keys = list.map(x => x.key);
    for (const k of keys) assert.match(k, /^[a-z]{1,20}$/);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test('parseKulay: empty is the default (null), a listed colour its key, anything else undefined', () => {
  assert.equal(parseKulay(''), null);
  assert.equal(parseKulay('  '), null);
  assert.equal(parseKulay(null), null);
  assert.equal(parseKulay('asul'), 'asul');
  assert.equal(parseKulay(' pula '), 'pula');
  assert.equal(parseKulay('#ff0000'), undefined);
  assert.equal(parseKulay('Asul'), undefined);
  assert.equal(parseKulay('red; background:url(x)'), undefined);
});

test('parseIcon: empty or folder is the default (null), a listed logo its key, anything else undefined', () => {
  assert.equal(parseIcon(''), null);
  assert.equal(parseIcon('folder'), null);
  assert.equal(parseIcon('facebook'), 'facebook');
  assert.equal(parseIcon('tiktok'), 'tiktok');
  assert.equal(parseIcon('linkedin'), undefined);
  assert.equal(parseIcon('<svg>'), undefined);
});

test('folderLook: the default is the gold folder; a logo takes its own tint unless a colour is picked', () => {
  assert.deepEqual(folderLook(null), { icon: 'folder', color: '#ecbd52' });
  assert.deepEqual(folderLook({ kulay: null, icon: null }), { icon: 'folder', color: '#ecbd52' });
  assert.deepEqual(folderLook({ kulay: 'berde', icon: null }), { icon: 'folder', color: '#4ade80' });
  assert.deepEqual(folderLook({ kulay: null, icon: 'youtube' }), { icon: 'youtube', color: '#ff0000' });
  assert.deepEqual(folderLook({ kulay: null, icon: 'tiktok' }), { icon: 'tiktok', color: '#f4f4f6' });
  assert.deepEqual(folderLook({ kulay: 'rosas', icon: 'facebook' }), { icon: 'facebook', color: '#f472b6' });
});

test('folderLook: a colour or icon no longer on the list draws as the default, not as nothing', () => {
  assert.deepEqual(folderLook({ kulay: 'gone', icon: 'myspace' }), { icon: 'folder', color: '#ecbd52' });
  assert.deepEqual(folderLook({ kulay: 'gone', icon: 'facebook' }), { icon: 'facebook', color: '#0866ff' });
});
