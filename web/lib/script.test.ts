// node --test lib/script.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOwnScript, scriptTopic } from './script.ts';

// A script like the one the owner pasted in a reel's notes on 2026-12-16: a first line that says "script", section
// markers with their times, quoted dialogue, and a marker glued to the end of a line.
const OWNER = `script
[0:00–0:08 | HOOK]
Alam mo ba kung bakit bawal magwalis sa gabi?
"Huwag kang magwawalis, anak," sabi ni Lola.

[0:08–0:25 | SETUP]
Noong bata pa ako, tuwing gabi ay may naririnig akong walis sa labas ng bahay.
[0:25–0:50 | CURIOSITY]
"Sino 'yan?" tanong ko.
“Ako ito, apo.”
Pero wala si Lola sa bahay noong gabing iyon.
Lumabas ako para subukan ito.[1:12–1:30 | PLOT TWIST]
Nakasandal lang ang walis sa pader, pero gumagalaw pa rin.
[1:30–1:45 | ENDING]
Kaya mula noon, hindi na ako nagwawalis sa gabi. Ikaw, naniniwala ka ba?`;

test("the owner's script: the section markers go, every dialogue line and word stays", () => {
  assert.deepEqual(parseOwnScript(OWNER), [
    'Alam mo ba kung bakit bawal magwalis sa gabi?',
    '"Huwag kang magwawalis, anak," sabi ni Lola.',
    'Noong bata pa ako, tuwing gabi ay may naririnig akong walis sa labas ng bahay.',
    `"Sino 'yan?" tanong ko.`,
    '“Ako ito, apo.”',
    'Pero wala si Lola sa bahay noong gabing iyon.',
    'Lumabas ako para subukan ito.',
    'Nakasandal lang ang walis sa pader, pero gumagalaw pa rin.',
    'Kaya mula noon, hindi na ako nagwawalis sa gabi. Ikaw, naniniwala ka ba?',
  ]);
  const said = parseOwnScript(OWNER).join(' ');
  for (const gone of ['HOOK', 'CURIOSITY', 'PLOT TWIST', 'SETUP', 'ENDING', '0:', '[', ']', 'script']) assert.ok(!said.includes(gone), gone);
});

test('a line that is only a section or time marker is dropped, in any of the usual shapes', () => {
  const markers = ['[0:00–0:08 | HOOK]', '[SIMULA]', '(0:25-0:50)', 'HOOK:', 'Scene 1', 'Eksena 2:', 'PART 3', '## INTRO',
    '**CTA**', '**[0:00–0:08 | HOOK]**', '0:00 - 0:08', '1:12', '(0-3s)', 'Hook', 'Plot Twist (1:12–1:30):', 'WAKAS', 'Simula:',
    '(HOOK)', '[Plot twist]', '(SFX: kulog)', '(pause)', '(music)', '[Visual: madilim na kwarto]', '---', '***', 'Narrator:', '|'];
  assert.deepEqual(parseOwnScript([...markers, 'Ito lang ang sinasabi.'].join('\n')), ['Ito lang ang sinasabi.']);
});

test('a marker glued to the start or the end of a line is taken off, and the words stay', () => {
  const cases: [string, string][] = [
    ['[0:00–0:08 | HOOK] Alam mo ba?', 'Alam mo ba?'],
    ['Lumabas ako para subukan ito.[1:12–1:30 | PLOT TWIST]', 'Lumabas ako para subukan ito.'],
    ['HOOK: Alam mo ba?', 'Alam mo ba?'],
    ['**PLOT TWIST (1:12):** Hindi pala siya tao.', 'Hindi pala siya tao.'],
    ['SIMULA — Noong unang panahon.', 'Noong unang panahon.'],
    ['Scene 2 | Sa may balete.', 'Sa may balete.'],
    ['0:00–0:08 | Bakit kaya?', 'Bakit kaya?'],
    ['0:00–0:08 Bakit kaya?', 'Bakit kaya?'],
    ['Tumakbo kami. (0:50–1:05)', 'Tumakbo kami.'],
    ['Tumakbo kami. 0:50–1:05', 'Tumakbo kami.'],
    ['Kumulog. (SFX)', 'Kumulog.'],
    ['(0:25) [CURIOSITY] Sino kaya?', 'Sino kaya?'],
    ['- Unang linya', 'Unang linya'],
    ['Lumapit siya. [kumulog] Tumakbo kami.', 'Lumapit siya. Tumakbo kami.'],
  ];
  for (const [line, said] of cases) assert.deepEqual(parseOwnScript(line), [said], line);
});

test('words that only look like markers are kept: everyday Tagalog, times in a sentence, asides in brackets', () => {
  const kept = ['Simula noon, hindi na ako lumabas.', 'Wakas.', 'Gitna ng gabi nang kumatok siya.', '5:30 na ng umaga.',
    '3 segundo lang ang lumipas.', 'Si Juan (ang bunso) ay umalis.', '(bulong) Nandito ako.', 'Hooked na ako sa kwentong ito.',
    'Parte ng bahay ang balete.', "Ayon kay Lola, 'di raw dapat lumabas.", 'Ang tanong: sino ang kumakatok?'];
  assert.deepEqual(parseOwnScript(kept.join('\n')), kept);
});

test("a character's voice tag stays at the start of its line, in lowercase, and is never mistaken for a marker", () => {
  assert.deepEqual(parseOwnScript([
    '[lola] Sino ’yan?', '[batang-babae] Ako po.', '[ginoo-2] Tahimik!', '[LOLA] Halika.', '[ Lolo ]Anong oras na?',
    '[lola]: Bilisan mo.', '[0:25–0:50 | CURIOSITY] [lolo] Ano iyon?', '[lola] [0:30] Ewan ko.',
  ].join('\n')), [
    '[lola] Sino ’yan?', '[batang-babae] Ako po.', '[ginoo-2] Tahimik!', '[lola] Halika.', '[lolo] Anong oras na?',
    '[lola] Bilisan mo.', '[lolo] Ano iyon?', '[lola] Ewan ko.',
  ]);
});

test('a voice tag alone on its line goes with the next line that is said; anything else in square brackets is not read', () => {
  assert.deepEqual(parseOwnScript('[lola]\n[0:30 | TWIST]\n"Sino ka?"\nTumahimik ang lahat.'), ['[lola] "Sino ka?"', 'Tumahimik ang lahat.']);
  assert.deepEqual(parseOwnScript('[lola|takot,  pabulong] "Sino ’yan?"\n[LOLO | galit (sobra)]: Buksan mo!\n[lolo|]\nTama na.\n[0:00 | HOOK] Kumatok.'),
    ['[lola|takot, pabulong] "Sino ’yan?"', '[lolo|galit sobra] Buksan mo!', '[lolo] Tama na.', 'Kumatok.'],
    'how a line is acted stays in its tag; a section marker with a bar is still a marker');
  assert.deepEqual(parseOwnScript('[bulong] Nandito ako.\n[lola-3] Ako rin.\n[narrator] Natapos ang gabi.'),
    ['Nandito ako.', 'Ako rin.', 'Natapos ang gabi.'], 'not a voice on the PC: the narrator reads the line');
});

test('quote marks stay, so the PC can tell which lines a character says (it takes them out before the voice)', () => {
  assert.deepEqual(parseOwnScript('"Sino \'yan?"\n“Ako ito, apo.”\n«Halika»'), ['"Sino \'yan?"', '“Ako ito, apo.”', '«Halika»']);
});

test('only a first line that says just "Script" is dropped', () => {
  for (const first of ['script', 'Script:', 'SCRIPT', '**Script:**', '# Script', '  script  ']) {
    assert.deepEqual(parseOwnScript(`\n${first}\nUnang linya.`), ['Unang linya.'], first);
  }
  assert.deepEqual(parseOwnScript('Script ng buhay ko ito.\nTapos.'), ['Script ng buhay ko ito.', 'Tapos.']);
});

test('spaces, line endings and invisible characters from a paste are tidied; words are not', () => {
  assert.deepEqual(parseOwnScript('Una   linya.\r\n\r\n\tIkalawang​ linya.  \rIkatlo.'), ['Una linya.', 'Ikalawang linya.', 'Ikatlo.']);
});

test('a line over 500 characters is split where its sentences end, keeping every word and its voice tag', () => {
  const sentence = (i: number) => `Pangungusap ${i} na ${'mahaba '.repeat(10).trim()}.`;
  const long = Array.from({ length: 12 }, (_, i) => sentence(i + 1)).join(' ');
  assert.ok(long.length > 500);
  const lines = parseOwnScript(long);
  assert.ok(lines.length >= 2 && lines.every(l => l.length <= 500), String(lines.map(l => l.length)));
  assert.equal(lines.join(' '), long, 'the same words in the same order');
  const tagged = parseOwnScript(`[lola] ${long}`);
  assert.ok(tagged.every(l => l.startsWith('[lola] ') && l.length <= 500));
  assert.equal(tagged.map(l => l.slice('[lola] '.length)).join(' '), long);
  const dialogue = Array.from({ length: 30 }, (_, i) => `Bakit ${i} kaya siya umalis? “Hindi ko alam!”`).join(' ');
  const questions = parseOwnScript(dialogue);
  assert.ok(questions.length >= 2 && questions.every(l => l.length <= 500), String(questions.map(l => l.length)));
  assert.ok(questions.every(l => !/^[”"]/.test(l)), 'a closing quote stays with its sentence');
  assert.equal(questions.join(' '), dialogue);
});

test('a sentence over 500 characters is split at a comma or between words, never refused', () => {
  const said = 'salita '.repeat(1000).trim();
  const lines = parseOwnScript(`Unang linya.\n\n${said}`);
  assert.equal(lines[0], 'Unang linya.');
  assert.ok(lines.every(l => l.length <= 500));
  assert.equal(lines.slice(1).join(' '), said);
});

test('a script of 4 million characters is taken whole, on one line or on many, and quickly', () => {
  const sentence = 'Naglakad si Lola sa gitna ng gabi, dala ang lumang walis. ';
  const text = sentence.repeat(Math.ceil(4_000_000 / sentence.length)).trim();
  const start = Date.now();
  assert.equal(parseOwnScript(text).join(' '), text);
  assert.equal(parseOwnScript(text.replaceAll('. ', '.\n')).join(' '), text);
  assert.ok(Date.now() - start < 20_000, `${Date.now() - start} ms`);
});

test('a long acting note is kept whole', () => {
  const note = 'takot na takot '.repeat(40).trim();
  assert.deepEqual(parseOwnScript(`[lola|${note}] Sino iyan?`), [`[lola|${note}] Sino iyan?`]);
});

test('a script with nothing to read aloud is refused in Tagalog', () => {
  for (const empty of ['', '   \n\n', 'script', 'Script:\n[0:00–0:08 | HOOK]\n(0:08-0:20)\nSCENE 1', '"…"\n---']) {
    assert.throws(() => parseOwnScript(empty), { message: /^Walang linyang mababasa sa script/ }, JSON.stringify(empty));
  }
});

test("a reel with no topic is named after the script's first line, without its tag or quote marks", () => {
  assert.equal(scriptTopic(['[lola] “Sino ’yan?” tanong ni Lola.', 'Iba pa.']), 'Sino ’yan? tanong ni Lola.');
  assert.equal(scriptTopic(['Alam mo ba?']), 'Alam mo ba?');
  assert.equal(scriptTopic([`${'Ñ'.repeat(450)} dulo`]), `${'Ñ'.repeat(450)} dulo`, 'the whole line');
});
