// The mouth follows the voice. A person who says a script line moves their lips with its words, one opening per
// syllable shaped by its vowel (a wide, e and i flat, o and u round), the lips shut on m, b and p and in the voice's
// pauses: the way the talking cartoon shorts move a mouth, from what tl_timing.py writes in src/words.js.
//
//   update(t, T) { p.set({ t, mukha: { mata: 'normal', ...bibig(T, 3) } }); }   // T: the reel's time (main.js's 2nd argument)
//   bibig(T, [2, 3])                    // the lines this person says (a number, a list; none: any line of the voice)
//   bibig(T, 5, { sigla: -1 })          // sad: the corners stay down and it shuts to a frown (0 a flat line, 1 a smile)
//   bibig(T, 5, { sara: 'o' })          // the shut mouth to keep between the words
//
// Returns mukha fields: { bibig: 'salita', buka, patinig, sigla } while a word of the line is said, else the shut mouth
// { bibig, buka: 0 }. Spread it last into mukha. Every look draws it; patinig and sigla shape it in kinang and bilog.
import * as VO from './words.js';          // WORDS, and LAKAS (a words.js from before 2026-12-18 has none)

export const HOP = .01;                 // LAKAS: the voice's loudness every 10 ms, a digit 0-9 (tl_timing.py)
const QUIET = .12;                      // under this the take is silent: the mouth shuts
const VOWEL = { a: 'a', e: 'e', i: 'e', o: 'o', u: 'o' };

const shut = (o, sigla) => ({ bibig: o.sara ?? (sigla > 0 ? 'ngiti' : sigla < 0 ? 'simangot' : 'seryoso'), buka: 0 });
const wanted = (linya, line) => linya == null || (Array.isArray(linya) ? linya.includes(line) : linya === line);

// a word's syllables as [vowel, lips shut at its start]; Tagalog has one syllable per vowel ("maaga": ma-a-ga)
function pantig(word) {
  const s = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const out = []; let onset = '';
  for (const ch of s) {
    if (VOWEL[ch]) { out.push([VOWEL[ch], /[mbp]/.test(onset)]); onset = ''; } else onset += ch;
  }
  return out.length ? out : [['a', false]];          // ng, mga's ng: said on a
}

// the take's loudness at T, 0..1 (1 with no loudness track: an older words.js)
function lakas(track, T) {
  if (!track) return 1;
  const i = Math.floor(T / HOP); let sum = 0;
  for (let k = i - 2; k <= i + 2; k++) { const d = track.charCodeAt(k) - 48; sum += d >= 0 && d <= 9 ? d : 0; }
  return sum / 45;
}

export function bibigSa(words, track, T, linya, o = {}) {
  const sigla = o.sigla ?? 1;
  if (!words.length) {                    // no voice yet: flap by itself, so the shot still talks
    const buka = Math.abs(Math.sin(T * 13) * Math.sin(T * 5.3));
    return { bibig: 'salita', buka, patinig: 'aeo'[Math.floor(T * 6) % 3], sigla };
  }
  const w = words.find(x => T >= x.s && T < x.e && wanted(linya, x.line));
  if (!w) return shut(o, sigla);
  const loud = lakas(track, T);
  if (loud < QUIET) return shut(o, sigla);
  const syl = pantig(w.w), k = Math.min(syl.length - 1, Math.floor((T - w.s) / (w.e - w.s) * syl.length));
  const u = (T - w.s) / (w.e - w.s) * syl.length - k, [patinig, lips] = syl[k];
  const open = lips ? (u < .25 ? 0 : .25 + .75 * Math.sin(Math.PI * (u - .25) / .75)) : .25 + .75 * Math.sin(Math.PI * u);
  const buka = open * Math.min(1, .25 + .85 * loud);
  return { bibig: 'salita', buka, patinig, sigla };
}

export const bibig = (T, linya, o) => bibigSa(VO.WORDS, VO.LAKAS ?? '', T, linya, o);
