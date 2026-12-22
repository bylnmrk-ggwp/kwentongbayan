// The check of a planned reel before it renders (node render.mjs suri): the pure part, no three.js. main.js's
// window.suri(t) poses the shot at t and returns what it found in that one moment, { t, shot, findings: [{ check, who,
// value, mali }] } (mali: this moment counts toward MALI, e.g. the face is big enough to matter). pagsamahin joins the
// same check of the same person in back-to-back moments of one shot into a range and gives it its level; buod prints them.

import { W } from './frame.js';

// per check: how long a range must last to be MALI (seconds of back-to-back `mali` moments; null: never MALI), how long
// to be shown at all as BABALA, how its value reads, and which of two values is worse (the range keeps the worst)
const max = (a, b) => b > a, min = (a, b) => b < a;
const cm = v => v == null ? '?' : v.toFixed(2);
export const TUNTUNIN = {
  captions: { mali: 1, babala: 0, worse: max, text: v => `the face is under the captions (y ${v})` },
  top: { mali: 1, babala: 0, worse: min, text: v => `the face is cut at the top (y ${v})` },
  side: { mali: null, babala: 1, worse: (a, b) => Math.abs(b - W / 2) > Math.abs(a - W / 2), text: v => `the face is cut at the side (x ${v})` },
  hidden: { mali: 1, babala: 0, worse: max, text: v => `the face is hidden behind something (${v} of 5 rays blocked)` },
  floating: { mali: .5, babala: 0, worse: (a, b) => a == null || (b != null && b > a), text: v => v == null ? 'nothing under the feet (or sunk 0.3 m or more)' : `floating ${cm(v)} m` },
  sinking: { mali: null, babala: .5, worse: max, text: v => `sinking ${cm(v)} m` },
  overlap: { mali: .5, babala: 0, worse: min, text: v => `two people inside each other (${cm(v)} m apart)` },
  camera: { mali: 0, babala: 0, worse: min, text: v => `the camera is inside the card (${cm(v)} m from it)` },
  nan: { mali: 0, babala: 0, worse: () => false, text: v => `broken numbers (NaN) in its ${v}` },
  error: { mali: 0, babala: 0, worse: () => false, text: v => String(v) },
  suri: { mali: null, babala: 0, worse: () => false, text: v => String(v) },          // the check itself failed on someone
};
const RULE0 = { mali: null, babala: 0, worse: () => false, text: v => `${v}` };   // a check this file does not know: BABALA
const EPS = 1e-6;

// samples: [{ t, shot, findings }] (any order), step: the time between samples (0.25).
// → [{ check, who, shot, from, to, level: 'MALI' | 'BABALA', text, value }] sorted by time; `to` is the last sample + step
// (a range of n samples lasts n x step). Ranges too short for a BABALA are left out.
export function pagsamahin(samples, step = .25) {
  const open = new Map(), done = [];
  for (const s of [...samples].sort((a, b) => a.t - b.t)) {
    for (const f of s.findings || []) {
      const rule = TUNTUNIN[f.check] || RULE0;
      const key = [f.check, f.who ?? '', s.shot, f.check === 'error' ? f.value : ''].join('\u0001');
      let r = open.get(key);
      if (r && Math.abs(s.t - r.last) < EPS) {                 // the same moment twice: one sample
        if (rule.worse(r.value, f.value)) r.value = f.value;
        if (f.mali && !r.maliNow) { r.maliNow = true; r.run = r.before + 1; r.best = Math.max(r.best, r.run); }
        continue;
      }
      if (r && Math.abs(s.t - (r.last + step)) > EPS) { done.push(r); r = null; }
      if (!r) { r = { check: f.check, who: f.who ?? null, shot: s.shot, from: s.t, last: s.t, n: 0, value: f.value, run: 0, before: 0, best: 0, maliNow: false }; open.set(key, r); }
      else if (rule.worse(r.value, f.value)) r.value = f.value;
      r.last = s.t; r.n++; r.before = r.run;                    // run: back-to-back `mali` samples ending at this one
      r.maliNow = !!f.mali; r.run = f.mali ? r.before + 1 : 0; r.best = Math.max(r.best, r.run);
    }
  }
  done.push(...open.values());
  const out = [];
  for (const r of done) {
    const rule = TUNTUNIN[r.check] || RULE0;
    const level = rule.mali != null && r.best > 0 && r.best * step >= rule.mali - EPS ? 'MALI'
      : r.n * step >= rule.babala - EPS ? 'BABALA' : null;
    if (!level) continue;
    out.push({ check: r.check, who: r.who, shot: r.shot, from: r.from, to: r.last + step, level, text: rule.text(r.value), value: r.value });
  }
  return out.sort((a, b) => a.from - b.from || a.shot - b.shot || String(a.who).localeCompare(String(b.who)) || a.check.localeCompare(b.check));
}

// the printed report: one line a range, MALI first, then the count
export function buod(ranges) {
  const L = { MALI: 0, BABALA: 1 };
  const lines = [...ranges].sort((a, b) => L[a.level] - L[b.level] || a.from - b.from || a.shot - b.shot)
    .map(r => `${r.level.padEnd(6)} t ${r.from.toFixed(2)}-${r.to.toFixed(2)}  shot ${r.shot}  ${r.who ?? 'page'}: ${r.text}`);
  const n = lv => ranges.filter(r => r.level === lv).length;
  return [...lines, `suri: ${n('MALI')} MALI, ${n('BABALA')} BABALA (suri.json)`].join('\n');
}
