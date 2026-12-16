// node --test lib/search.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEARCH_COLUMNS, SEARCH_MAX, searchFilter, searchHref, searchParam, searchPattern, searchValue, searchWords } from './search.ts';

// Whether a search finds a reel with these texts, read the way Postgres reads the filter: every word's pattern, case
// insensitive (~*), in at least one column. POSIX and JavaScript agree on patterns made of letters and [ ] classes.
const finds = (q: string, ...texts: string[]) =>
  searchWords(q).length > 0 && searchWords(q).every(w => texts.some(t => new RegExp(searchPattern(w), 'i').test(t)));

test('a search finds words in any case, with or without accents, in any order', () => {
  assert.equal(finds('aswang', 'Ang ASWANG sa Ilalim ng Bahay'), true);
  assert.equal(finds('ALAMAT pinya', 'Alamat ng Pinya'), true);
  assert.equal(finds('pinya alamat', 'Alamat ng Pinya'), true);
  assert.equal(finds('nino', 'Si Santo Niño at ang batang mangingisda'), true);
  assert.equal(finds('Niño', 'si santo nino'), true);
  assert.equal(finds('NIÑO', 'Santo Niño'), true);
  assert.equal(finds('dasmarinas', 'Ang tikbalang sa DASMARIÑAS'), true);
  assert.equal(finds('palad', 'Ang PÁLAD ng mangingisda'), true);
  assert.equal(finds('pàlad', 'ang palad'), true);
  assert.equal(finds('asw', 'Mga Aswang'), true, 'part of a word is enough');
});

test('every word must be somewhere, but each may be in a different column', () => {
  assert.equal(finds('aswang pinya', 'Alamat ng Pinya'), false);
  assert.equal(finds('aswang pinya', 'Alamat ng Pinya', 'Gumawa ka ng aswang'), true);
  assert.equal(finds('tikbalang', 'Alamat ng Pinya'), false);
});

test('searchWords keeps only letters and numbers: punctuation and filter syntax only split words', () => {
  assert.deepEqual(searchWords('  Alamat   ng Pinya '), ['alamat', 'ng', 'pinya']);
  assert.deepEqual(searchWords('mag-isa'), ['mag', 'isa']);
  assert.deepEqual(searchWords("'yan"), ['yan']);
  assert.deepEqual(searchWords('pang-1M views!'), ['pang', '1m', 'views']);
  assert.deepEqual(searchWords('100%_off*(a),b.c'), ['100', 'off', 'a', 'b', 'c']);
  assert.deepEqual(searchWords('d\\e"f\'g:h'), ['d', 'e', 'f', 'g', 'h']);
  assert.deepEqual(searchWords('aswang ASWANG Aswang'), ['aswang']);
  assert.deepEqual(searchWords(''), []);
  assert.deepEqual(searchWords('  %_*(),.\\"\'  '), []);
});

test('searchWords caps a long search: at most 5 words of 20 letters, 40 letters in all, from the first 80 characters', () => {
  assert.deepEqual(searchWords('a b c d e f g h'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(searchWords('x'.repeat(50)), ['x'.repeat(20)]);
  assert.deepEqual(searchWords(`${'p'.repeat(25)} ${'q'.repeat(25)} ${'r'.repeat(25)}`), ['p'.repeat(20), 'q'.repeat(20)]);
  assert.deepEqual(searchWords(`${'p'.repeat(15)} ${'q'.repeat(15)} ${'r'.repeat(15)}`), ['p'.repeat(15), 'q'.repeat(15), 'r'.repeat(10)]);
  assert.deepEqual(searchWords(`${'y'.repeat(SEARCH_MAX)} lampas`), ['y'.repeat(20)]);
});

test('searchPattern: letters and numbers, and [ ] around the accented forms of a vowel or n', () => {
  assert.equal(searchPattern('bh7'), 'bh7');
  assert.equal(searchPattern('n'), '[nñÑ]');
  assert.equal(searchPattern('nino'), '[nñÑ][iíìîÍÌÎ][nñÑ][oóòôÓÒÔ]');
  assert.equal(searchPattern('u'), '[uúùûüÚÙÛÜ]');
  for (const w of searchWords('Ang Aswang sa ilalim ng bahay ni Lolo Niño, 100% totoo!')) {
    assert.match(searchPattern(w), /^[\p{L}\p{N}[\]]+$/u, w);
  }
});

test('searchFilter: every word in title, topic or the post titles, as one PostgREST or() filter', () => {
  assert.deepEqual(SEARCH_COLUMNS, ['title', 'topic', 'post->>titles']);
  assert.equal(searchFilter('BH7'), 'and(or(title.imatch.bh7,topic.imatch.bh7,post->>titles.imatch.bh7))');
  assert.equal(searchFilter('bh 7'),
    'and(or(title.imatch.bh,topic.imatch.bh,post->>titles.imatch.bh),or(title.imatch.7,topic.imatch.7,post->>titles.imatch.7))');
  assert.equal(searchFilter(''), null);
  assert.equal(searchFilter('   '), null);
  assert.equal(searchFilter('%_*(),.\\"\''), null);
});

test('searchFilter: nothing typed can reach the filter syntax or widen the match', () => {
  const nasty = [
    'a,title.neq.x', 'x),or(id.not.is.null', 'a)', '(b', '%', '_', '*', '\\', '.', '"', "'", '`', ':', '{a}', '$1', '^a$',
    'a|b', 'a+', 'a?', '[abc]', '\u0000', 'é,é', 'a'.repeat(5000), 'and(or(title.imatch.x))', 'aeiou '.repeat(20),
    'áéíóú ÀÈÌÒÙ ñÑü '.repeat(10),
  ];
  for (const q of nasty) {
    const filter = searchFilter(q);
    if (filter === null) continue;
    const inner = /^and\((.*)\)$/.exec(filter)?.[1];
    assert.ok(inner, q);
    for (const group of inner.split('),or(')) {
      const leaves = group.replace(/^or\(/, '').replace(/\)$/, '').split(',');
      assert.equal(leaves.length, SEARCH_COLUMNS.length, q);
      leaves.forEach((leaf, i) => {
        const prefix = `${SEARCH_COLUMNS[i]}.imatch.`;
        assert.ok(leaf.startsWith(prefix), `${q}: ${leaf}`);
        assert.match(leaf.slice(prefix.length), /^[\p{L}\p{N}[\]]+$/u, q);
      });
    }
    assert.ok(new URLSearchParams({ or: `(${filter})` }).toString().length < 6000, `${q}: the filter's address stays short`);
  }
});

test('searchParam reads ?q= as typed: the first one, at most 80 characters', () => {
  assert.equal(searchParam(undefined), '');
  assert.equal(searchParam('aswang '), 'aswang ');
  assert.equal(searchParam(['pinya', 'aswang']), 'pinya');
  assert.equal(searchParam('z'.repeat(200)).length, SEARCH_MAX);
});

test('searchHref keeps the search and the folder in the address, and drops an empty search', () => {
  const folder = '0000000a-0000-4000-8000-000000000001';
  assert.equal(searchHref('', null), '/');
  assert.equal(searchHref('   ', null), '/');
  assert.equal(searchHref('', folder), `/?folder=${folder}`);
  assert.equal(searchHref('aswang', null), '/?q=aswang');
  assert.equal(searchHref('alamat ng pinya', folder), `/?folder=${folder}&q=alamat+ng+pinya`);
  assert.equal(searchHref('a&b=c#d?e', null), '/?q=a%26b%3Dc%23d%3Fe');
  assert.equal(new URL(searchHref('Niño ', null), 'http://x').searchParams.get('q'), 'Niño ');
  assert.equal(searchValue('  '), '');
  assert.equal(searchValue('z'.repeat(200)).length, SEARCH_MAX);
});
