// The owner's own script, pasted in the Bagong reel form's Script box (components/NewReelForm.tsx): the lines the voice
// reads aloud, one a line, with the owner's words exactly as they wrote them. Only what a script carries that is never
// said is taken out:
// - section and time markers: [0:00–0:08 | HOOK], [SIMULA], (0:25-0:50), HOOK:, Scene 1, alone on a line or glued to
//   the start or the end of one;
// - anything else in square brackets, except a character's voice tag at the start of a line ([lola] …), which stays:
//   it picks the voice and is never read aloud (a tag alone on a line goes with the next line), with how the line is
//   acted if the owner wrote it after a bar ([lola|takot, pabulong] …: the PC puts it in English and acts it so);
// - a first line that only says "Script", and markdown bold, headings and bullets.
// Quote marks stay, so the PC can see which lines a character says; it takes them out itself before the voice and the
// captions, where they would show as stray marks (worker/lib/reel.mjs validateOwnDraft). A line over 500 characters is
// split where its sentences end. The PC makes the video from these lines without changing a word.
import { LINE_MAX, VOICE_TAG, isVoice } from './reel.ts';

export const SCRIPT_MAX = 100_000;          // characters: hours of reading, and well inside what one form can send

// Words a script names its parts with, rather than words of the story.
const PARTS = ['hook', 're-hook', 'intro', 'introduction', 'opening', 'set-up', 'build-up', 'rising action', 'curiosity',
  'curiosity gap', 'tension', 'conflict', 'climax', 'plot twist', 'twist', 'reveal', 'pay-off', 'resolution', 'outro',
  'ending', 'conclusion', 'cta', 'call to action', 'cliffhanger', 'recap', 'narrator', 'narration', 'voice-over', 'vo', 'v.o.'];
// The Tagalog ones are everyday words too ("Simula noon…", "Wakas."), so bare on a line they are markers only in
// capitals or before a colon.
const TAGALOG_PARTS = ['simula', 'panimula', 'umpisa', 'gitna', 'wakas', 'katapusan', 'kasukdulan', 'rebelasyon', 'tensyon',
  'narrador', 'tagapagsalaysay'];
// Parts with a number: "Scene 1", "Eksena 2", "Part 3".
const NUMBERED = ['scene', 'eksena', 'part', 'bahagi', 'act', 'beat', 'segment', 'chapter', 'kabanata', 'section', 'yugto', 'tagpo'];
// What a direction in round brackets starts with: "(SFX: kulog)", "(Visual: madilim na kwarto)".
const CUES = ['visual', 'visuals', 'biswal', 'larawan', 'scene', 'eksena', 'shot', 'camera', 'kamera', 'b-roll', 'sfx', 'sound',
  'tunog', 'music', 'musika', 'bgm', 'text', 'teksto', 'on-screen', 'caption', 'note', 'tala', 'direction', 'direksyon',
  'action', 'aksyon', 'transition', 'cut', 'setting', 'lugar'];
// A pause in round brackets: the voice already rests between lines.
const PAUSES = ['pause', 'hinto', 'tigil', 'beat', 'silence', 'katahimikan'];

// The words as a regex alternation, longest first; a space or a hyphen inside one may be either, or none ("setup").
const alt = (list: string[]) => [...list].sort((a, b) => b.length - a.length)
  .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]/g, '[\\s-]?')).join('|');
const NUM = String.raw`(?:\s*#?\d+)`;
const LABEL = `(?:(?:${alt(PARTS)}|${alt(TAGALOG_PARTS)})${NUM}?|(?:${alt(NUMBERED)})${NUM})`;
const TAGALOG_LABEL = new RegExp(`^(?:${alt(TAGALOG_PARTS)})${NUM}?$`, 'i');
const UNIT = String.raw`(?:s|secs?|seconds?|segundo)\b`;
const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?`;
const DASH = String.raw`\s*[-–—]\s*`;
// A time or a stretch of time: 0:08, 0:00–0:08, 0-3s, 8 s.
const SPAN = `(?:${TIME}(?:${DASH}${TIME})?|\\d+(?:\\.\\d+)?(?:${DASH}\\d+(?:\\.\\d+)?)?\\s*${UNIT})`;
const RANGE = new RegExp(`^(?:${TIME}${DASH}${TIME}|\\d+(?:\\.\\d+)?${DASH}\\d+(?:\\.\\d+)?\\s*${UNIT})`, 'i');

const HAS_TIME = new RegExp(`${TIME}|\\d\\s*${UNIT}`, 'i');
const LABELS_ONLY = new RegExp(`^${LABEL}(?:\\s+${LABEL})*$`, 'i');
const CUE = new RegExp(`^(?:${alt(CUES)})${NUM}?\\s*:`, 'i');
const CUE_ALONE = new RegExp(`^(?:${alt([...CUES, ...PAUSES])})[.…]*$`, 'i');

// A part's name at the start of a line, with its time if it has one, and what comes after it: "HOOK: …",
// "Plot twist (1:12): …", "SIMULA — …", "Scene 1 | …", "Hook" alone.
const BARE_LABEL = new RegExp(`^(${LABEL})(?:\\s*(?:\\(${SPAN}\\)|\\[${SPAN}\\]|${SPAN}))*\\s*([:：|]|[-–—](?=\\s|$))?\\s*`, 'i');
// A time at the start of a line: "0:00–0:08 | …", "1:12 — …".
const BARE_TIME = new RegExp(`^${SPAN}\\s*([:：|]|[-–—](?=\\s|$))?\\s*`, 'i');
// A stretch of time at the end of a line: "… subukan ito. 1:12–1:30".
const END_TIME = new RegExp(`\\s*[|–—-]?\\s*\\(?${TIME}${DASH}${TIME}\\)?\\s*$`);
const LEAD_SEPARATOR = /^(?:[:：|]|[-–—](?=\s))\s*/;
const END_SEPARATOR = /\s*\|\s*$/;
const ROUND_START = /^\(([^()]*)\)\s*/;
const ROUND_END = /\s*\(([^()]*)\)$/;
const SQUARE_START = /^\[([^[\]]*)\]\s*/;
const SQUARE = /\[[^[\]]*\]/g;
const SCRIPT_LINE = /^script\s*[:：.\-–—]?$/i;
const SPOKEN = /[\p{L}\p{N}]/u;
// Quote marks around what a character says (straight, curly and angled); an apostrophe (’yan, 'di) is part of a word.
export const QUOTE_MARKS = /["“”„‟«»]/g;

// Whether the inside of round brackets is a part's name, a time, a direction or a pause rather than words to say.
function marks(inner: string) {
  const s = inner.trim();
  const plain = s.replace(/[|/:,;–—-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return !s || HAS_TIME.test(s) || LABELS_ONLY.test(plain) || CUE.test(s) || CUE_ALONE.test(s);
}

// Whether a part's name at the start of a line is a marker: English names always are, before a separator or alone on
// the line; Tagalog ones (everyday words too) only before a colon or a bar, or in capitals.
function isLabel(word: string, sep: string | undefined, rest: string) {
  const alone = !/[\p{L}\p{N}]/u.test(rest);
  const tagalog = TAGALOG_LABEL.test(word.trim());
  const caps = word === word.toUpperCase();
  if (sep === ':' || sep === '：' || sep === '|') return true;
  if (sep) return !tagalog || caps;
  return alone && (!tagalog || caps);
}

// One line as it is read: its voice tag (or ''), and its words without the markers around them.
function readLine(raw: string): { tag: string; text: string } {
  let s = raw.replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:#{1,6}\s+|[-*•–—>]\s+)+/, '');
  let tag = '';
  for (let m: RegExpExecArray | null; ;) {
    if ((m = SQUARE_START.exec(s))) {
      const [voice, ...acted] = m[1].split('|');
      const name = voice.trim().toLowerCase();
      const note = acted.join(' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).trim();
      if (!tag && isVoice(name)) tag = note ? `[${name}|${note}] ` : `[${name}] `;
      s = s.slice(m[0].length);
    } else if ((m = ROUND_START.exec(s)) && (marks(m[1]) || !s.slice(m[0].length))) {
      s = s.slice(m[0].length);
    } else if ((m = BARE_LABEL.exec(s)) && m[0] && isLabel(m[1], m[2], s.slice(m[0].length))) {
      s = s.slice(m[0].length);
    } else if ((m = BARE_TIME.exec(s)) && m[0] && (m[1] || RANGE.test(m[0]) || !s.slice(m[0].length))) {
      s = s.slice(m[0].length);
    } else if ((m = LEAD_SEPARATOR.exec(s))) {
      s = s.slice(m[0].length);              // what a removed marker left: "[lola]: …", "[0:00] | …"
    } else break;
  }
  s = s.replace(SQUARE, ' ').replace(/\s+/g, ' ').trim();
  for (let m: RegExpExecArray | null; ;) {
    if ((m = ROUND_END.exec(s)) && marks(m[1])) s = s.slice(0, m.index).trim();
    else if ((m = END_TIME.exec(s)) && m.index > 0) s = s.slice(0, m.index).trim();
    else if ((m = END_SEPARATOR.exec(s)) && m.index > 0) s = s.slice(0, m.index).trim();
    else break;
  }
  return { tag, text: SPOKEN.test(s) ? s : '' };
}

// A line over 500 characters, split where its sentences end into as few lines as it takes, each with the line's tag.
// The words and their order stay the same. `n` is the line's number in what the owner pasted.
function fit(tag: string, text: string, n: number): string[] {
  const room = LINE_MAX - tag.length;
  if (text.length <= room) return [tag + text];
  const out: string[] = [];
  let part = '';
  for (const sentence of text.split(/(?<=[.?!…]["”’»)]*)\s+/)) {
    if (sentence.length > room) {
      throw new Error(`Masyadong mahaba ang linya ${n} ng script (lampas ${LINE_MAX} titik) at walang tuldok, tandang pananong o `
        + 'padamdam kung saan ito mahahati. Hatiin mo ito sa mas maiikling pangungusap.');
    }
    if (part && part.length + 1 + sentence.length > room) {
      out.push(part);
      part = sentence;
    } else part = part ? `${part} ${sentence}` : sentence;
  }
  if (part) out.push(part);
  return out.map(p => tag + p);
}

// The lines of the owner's script as the voice reads them. Throws, in Tagalog for the owner, when nothing in it can be
// read aloud, or it can't be made into lines of 500 characters or fewer.
export function parseOwnScript(text: string): string[] {
  const raw = String(text ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '');
  if (raw.length > SCRIPT_MAX) {
    throw new Error(`Masyadong mahaba ang script (lampas ${SCRIPT_MAX.toLocaleString('en-US')} titik). Hatiin ito sa ilang reel.`);
  }
  const rows = raw.split(/\r\n|\r|\n/);
  const first = rows.findIndex(r => r.trim());
  if (first >= 0 && SCRIPT_LINE.test(rows[first].replace(/\*\*|__/g, '').replace(/^#{1,6}\s+/, '').trim())) rows[first] = '';
  const lines: string[] = [];
  let waiting = '';                         // a voice tag alone on its line, for the next line that is said
  rows.forEach((row, i) => {
    const { tag, text: said } = readLine(row);
    if (!said) {
      if (tag) waiting = tag;
      return;
    }
    lines.push(...fit(tag || waiting, said, i + 1));
    waiting = '';
  });
  if (!lines.length) {
    throw new Error('Walang linyang mababasa sa script: puro marka (gaya ng [0:00–0:08 | HOOK]) o walang laman. '
      + 'Isulat ang mga sasabihin, isang linya bawat isa.');
  }
  return lines;
}

// The topic of a reel whose owner left it blank: the script's first spoken line, without its voice tag or quote marks,
// cut to the 300 characters a topic holds.
export function scriptTopic(lines: string[]): string {
  const first = (lines[0] ?? '').replace(VOICE_TAG, '').replace(QUOTE_MARKS, '').replace(/\s+/g, ' ').trim();
  return Array.from(first).slice(0, 300).join('').trim();
}
