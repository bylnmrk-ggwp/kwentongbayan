// 2D cartoon people for the 3D barangay. Each person is drawn with canvas 2D on a texture of their own and shown on a
// card that stands on their feet and turns to face the camera, like a paper standee in a model town.
//
//   const nena = tao({ balat: 'morena', buhok: 'curlers', damit: 'duster', kulay: '#d9577a', disenyo: 'bulaklak' });
//   scene.add(nena.root); nena.root.position.set(x, 0, z);
//   nena.set({ pose: 'baywang', mukha: { mata: 'duda', tingin: [1, 0], bibig: 'ngisi' } });   // in update(t)
//
// Three looks (estilo): 'kinang' (the default since 2026-12-18: bilog's body and hair with a bigger head, a face in the
// skin colour, small ears, big glossy brown eyes with two catchlights and a heavy upper lash line, thin arched brows,
// a mouth that shapes each vowel, round hands in the skin colour), 'bilog' (2026-12-16: a big round warm-white face
// with ring eyes and pink blush, no ears or nose, an ink outline heavier at the bottom, thin stick limbs in the skin
// colour, round white hands, glossy hair) and 'dati' (the first look: a skin-coloured face with ears and a nose, thick
// limbs). Options of kinang and bilog: hugis 'butil' (a bean body), mataHugis 'tuldok' (dot eyes with heavy brows),
// kamay 'tuldok' (ink-dot hands).
//
// The drawing is in body units: 1 = the person's height, origin at the feet, y up is negative (as on a canvas).
import * as THREE from 'three';
import { OVERLAY } from './ink.js';
import { limbPts, walkLimb, PSI, ISTILO, piliView, WALK_KALIM, upoHarap, higaAnyo, higaTanaw, higaBinti, HIGA_TAAS, paaHarap, upoTayo,
  HIGA_LALIM, HIGA_IKLI, kamaHalo, kamaAnino, harapPaaLalim, ULO_HR, upoSahig, SAHIG_UPO } from './lakad.js';

const INK = '#2a2130';
const FACE = '#f8f5ef';            // the 'bilog' face and hands, whatever the skin
const IRIS = ['#4a230f', '#a5602a'];   // the 'kinang' eyes: brown, darker at the top
const TAU = Math.PI * 2;
const WALK_SWAY = .012;            // a walk's sideways sway at mid-stance, front and back views (body units)
const WALK_HAWAK = .4;             // a hand holding a prop swings this much of the walk's arm swing
// the three-quarter views (pahilis, pahilisLikod): the front or back drawing, turned
const DIAG_LAPAD = .5;             // how far the torso and hips narrow from their front widths toward their side widths
const DIAG_LINGON = .55;           // pahilis: the face turns this far toward the heading unless mukha.lingon says
const DIAG_KATA = .01;             // a diagonal walk: the shoulder line shifts against the stance leg (body units)
const DIAG_PISIL = .55;            // pahilis: the far half of the chest (toward the heading) squeezes to this, as it turns away
const DIAG_SILIP = .28;            // pahilisLikod: the cheek's sliver, its widest (head radii)
const HIGA_UNAN = .12;             // lying flat: a pillow's height (m) the head is raised over, unless set({ unan })
const HIGA_AGWAT = .01;            // lying flat: the card this far over the surface, clear of it (m)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// Blinks as measured on viral cartoon shorts: every 0.5 to 2.3 s, 4 frames (half, shut, shut, half), each person on a
// rhythm of their own (seed). Depends only on t, so a render can start mid-shot. Returns 0 open, .5 half, 1 shut.
const hash = x => { const s = Math.sin(x) * 43758.5453; return s - Math.floor(s); };
function blinkAt(t, seed) {
  if (!Number.isFinite(t)) return 0;
  const slot = 1.4, k = Math.floor(t / slot);
  let b = 0;
  for (const j of [k - 1, k]) {
    const f = (t - (j * slot + hash(j * 12.9898 + seed * 78.233) * .9)) * 30;
    if (f >= 0 && f < 4) b = Math.max(b, f < 1 || f >= 3 ? .5 : 1);
  }
  return b;
}

export const BALAT = { maputi: '#efc9a4', kayumanggi: '#d49a6a', morena: '#bf8257', moreno: '#a96b43', maitim: '#7d4b2e' };
export const BUHOK = { itim: '#221a1f', kape: '#4a2e22', abo: '#a9a4a8', puti: '#e9e6e2', blonde: '#c9973f', pula: '#7a2a22' };

// ---------- small canvas helpers ----------
function shade(hex, k) {          // k < 0 darker, > 0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = k < 0 ? 0 : 255, a = Math.abs(k);
  r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
const lum = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) / 255; };
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); }
function fs(c, fill, lw) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); } }
// a darker band on the shadow side of a shape already traced by path() (h may come out below 0: a long skirt lying flat,
// its legs drawn short, ends above its top; the ellipse's radii are its size, so that throws no error)
function shadow(c, path, x0, y0, w, h, k = .16) {
  c.save(); path(); c.clip();
  c.fillStyle = `rgba(40,20,50,${k})`;
  c.beginPath(); c.ellipse(x0 + w * 1.05, y0 + h * .5, Math.abs(w * .55), Math.abs(h * .9), 0, 0, TAU); c.fill();
  c.restore();
}
// two-bone IK in limb space: the angles that put the end of a limb from (sx, sy) at (tx, ty)
export function ik(side, sx, sy, tx, ty, l1, l2, bend = 1) {
  const dx = (tx - sx) * side, dy = ty - sy;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-4);
  const base = Math.atan2(dx, dy);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const B = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  return [base + bend * A, -bend * (Math.PI - B)];
}
// a four-point sparkle star
function bituin(c, x, y, r, fill) {
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * .32 : r; i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); fs(c, fill, r * .16);
}

// ---------- poses ----------
// arms/legs: { L: [a1, a2], R: [a1, a2] }: a1 from straight down at the shoulder or hip (front view: outward is
// positive; side view: forward is positive), a2 the bend at the elbow or knee. An arm may be { ik: [x, y] } instead,
// a point in body units for the hand (ikGilid: another point for the side view). A pose may be a function of t.
// Marks only the check before the render reads (main.js window.suri): sakay (riding), higa (lying), lipad (flying) skip
// its floating and sinking checks; yakap (hugging) its two-people-inside-each-other check. Add them to a pose of your own.
// views: the views a pose draws well in, when not all five (a scene picks among these); the diagonals draw a standing
// pose with its front angles and ik points on the narrower body
export const POSES = {
  tayo: { arms: { L: [.13, -.1], R: [.13, -.1] }, legs: { L: [.05, 0], R: [.05, 0] } },
  baywang: { arms: { L: [.95, -2.15], R: [.95, -2.15] }, legs: { L: [.09, 0], R: [.09, 0] } },        // hands on hips
  turo: { arms: { L: [.13, -.1], R: [1.55, .05] }, legs: { L: [.06, 0], R: [.08, 0] } },               // points to its right
  turoTaas: { arms: { L: [.13, -.1], R: [2.3, .1] }, legs: { L: [.06, 0], R: [.08, 0] } },
  gulat: { arms: { L: [2.5, .35], R: [2.5, .35] }, legs: { L: [.16, 0], R: [.16, 0] } },               // hands up, shocked
  takipBibig: { arms: { L: [.13, -.1], R: { ik: [.01, -.74] } }, legs: { L: [.05, 0], R: [.05, 0] } }, // hand over mouth
  bulong: { arms: { L: [.13, -.1], R: { ik: [.13, -.76] } }, legs: { L: [.05, 0], R: [.05, 0] } },     // hand beside mouth
  isip: { arms: { L: { ik: [.06, -.5], bend: -1 }, R: { ik: [.03, -.7] } }, legs: { L: [.05, 0], R: [.05, 0] } }, // hand on chin
  krus: { arms: { L: { ik: [.09, -.5] }, R: { ik: [-.09, -.52] } }, legs: { L: [.07, 0], R: [.07, 0] } },       // arms crossed
  dasal: { arms: { L: { ik: [.012, -.58] }, R: { ik: [-.012, -.58] } }, legs: { L: [.05, 0], R: [.05, 0] } },  // hands together
  hawakUlo: { arms: { L: { ik: [-.17, -.9] }, R: { ik: [.17, -.9] } }, legs: { L: [.1, 0], R: [.1, 0] } },      // hands on head
  kaway: t => ({ arms: { L: [.13, -.1], R: [2.55, .25 + Math.sin(t * 11) * .35] }, legs: { L: [.06, 0], R: [.06, 0] } }),
  upo: { arms: { L: [.25, -.5], R: [.25, -.5] }, legs: { L: [1.45, -1.45], R: [1.45, -1.45] }, upo: true, views: ['harap', 'gilid', 'likod'] }, // sitting
  sakay: { arms: { L: [1.15, -.25], R: [1.15, -.25] }, legs: { L: [1.2, -1.1], R: [1.25, -1.15] }, upo: true, sakay: true, views: ['gilid'] }, // riding (side view)
  // the Ifugao flood reel
  iyak: { arms: { L: { ik: [-.15, -.76], bend: -1 }, R: { ik: [.15, -.76] } }, legs: { L: [.05, 0], R: [.05, 0] } },     // hands at the face, crying
  tanaw: { arms: { L: [.13, -.1], R: { ik: [.17, -.93] } }, legs: { L: [.08, 0], R: [.08, 0] } },                       // shading the eyes
  tiyan: { arms: { L: { ik: [-.04, -.43] }, R: { ik: [.05, -.46] } }, legs: { L: [.05, 0], R: [.05, 0] } },              // hands on the belly
  lamig: { arms: { L: { ik: [.1, -.56] }, R: { ik: [-.1, -.6] } }, legs: { L: [.03, 0], R: [.03, 0] } },                 // hugging himself, cold
  yakap: { arms: { L: [1.25, -.9], R: [1.35, -.75] }, legs: { L: [.1, 0], R: [-.05, 0] }, yakap: true, views: ['gilid'] }, // hugging (side view)
  luhod: { arms: { L: [.3, -.4], R: [.3, -.4] }, legs: { L: [.9, -2.2], R: [.9, -2.2] }, bob: .17, views: ['gilid'] },  // kneeling (side view)
  // the Efren reel (ang-ganti-ng-batang): clapping
  palakpak: t => { const a = Math.abs(Math.sin(t * 9)); return { arms: { L: { ik: [.012 - .075 * a, -.6] }, R: { ik: [-.012 + .075 * a, -.6] } }, legs: { L: [.06, 0], R: [.06, 0] } }; },
  upoYakap: { arms: { L: { ik: [.08, -.42] }, R: { ik: [-.08, -.44] } }, legs: { L: [1.45, -1.45], R: [1.45, -1.45] }, upo: true, views: ['harap', 'gilid', 'likod'] }, // seated hugging the knees
  // 2026-12-16: cradling a baby (hawak 'sanggol'), and a mob's shout with both arms up (torches: hawak + hawakKaliwa 'sulo')
  karga: { arms: { L: { ik: [.11, -.44], ikGilid: [.17, -.45] }, R: { ik: [-.07, -.53], ikGilid: [.13, -.54] } }, legs: { L: [.06, 0], R: [.06, 0] } },
  sigaw: t => { const a = Math.sin(t * 7.5); return { arms: { L: [2.62 + .1 * a, .22], R: [2.62 - .1 * a, .22] }, legs: { L: [.17, 0], R: [.17, 0] } }; },
};
export { lakad, takbo } from './lakad.js';

// ---------- looks ----------
// A few ready people. Spread one into tao() and override what differs: tao({ ...LOOKS.tindera, kulay: '#5a8fd6' }).
// A look may also carry defaults for set(): hawak, pose, mukha, anino, matangAnino, kulayMata, kulayAnino.
export const LOOKS = {
  tindera: { balat: 'morena', buhok: 'curlers', kulayBuhok: 'itim', damit: 'duster', kulay: '#d9577a', disenyo: 'bulaklak', taas: 1.55, katawan: 'mataba' },
  tambay: { balat: 'moreno', buhok: 'maikli', damit: 'sando', kulay: '#e9e4d8', ibaba: 'shorts', kulayIbaba: '#3f5f8f', tuwalya: true, taas: 1.68 },
  lola: { balat: 'kayumanggi', buhok: 'bun', kulayBuhok: 'abo', damit: 'blusa', kulay: '#7b5ea7', ibaba: 'palda', kulayIbaba: '#3e3550', salamin: true, edad: 'matanda', taas: 1.48 },
  lolo: { balat: 'moreno', buhok: 'kalbo', kulayBuhok: 'abo', damit: 'polo', kulay: '#d8c9a3', ibaba: 'pantalon', kulayIbaba: '#5b4e44', bigote: true, edad: 'matanda', taas: 1.6 },
  bata: { balat: 'kayumanggi', buhok: 'maikli', damit: 'tshirt', kulay: '#f0b429', disenyo: 'numero', ibaba: 'shorts', kulayIbaba: '#d24b3e', edad: 'bata', taas: 1.12 },
  batang_babae: { balat: 'morena', buhok: 'pigtails', damit: 'tshirt', kulay: '#7fc8a9', ibaba: 'palda', kulayIbaba: '#f28ab2', edad: 'bata', taas: 1.1 },
  dalaga: { balat: 'maputi', buhok: 'mahaba', damit: 'blusa', kulay: '#f3f0ea', ibaba: 'pantalon', kulayIbaba: '#4b6fae', taas: 1.58 },
  binata: { balat: 'kayumanggi', buhok: 'spiky', damit: 'tshirt', kulay: '#2f3a4f', disenyo: 'guhit', ibaba: 'pantalon', kulayIbaba: '#33415e', taas: 1.7 },
  nanay: { balat: 'kayumanggi', buhok: 'bun', damit: 'tshirt', kulay: '#e07b4f', disenyo: 'guhit', ibaba: 'palda', kulayIbaba: '#47596e', taas: 1.55 },
  tatay: { balat: 'moreno', buhok: 'maikli', damit: 'polo', kulay: '#3d7d6a', ibaba: 'pantalon', kulayIbaba: '#2f3340', bigote: true, taas: 1.7 },
  rider: { balat: 'moreno', buhok: 'maikli', damit: 'jacket', kulay: '#c33b32', ibaba: 'pantalon', kulayIbaba: '#2d3142', sombrero: 'helmet', kulaySombrero: '#1d2230', taas: 1.7, sapatos: true },
  kapitan: { balat: 'moreno', buhok: 'maikli', kulayBuhok: 'abo', damit: 'barong', kulay: '#f1ead7', ibaba: 'pantalon', kulayIbaba: '#2b2b33', salamin: true, katawan: 'mataba', taas: 1.68, sapatos: true },
  misteryosa: { balat: 'maputi', buhok: 'mahaba', kulayBuhok: 'itim', damit: 'bestida', kulay: '#2d2a3a', taas: 1.6, sapatos: true },
  // Ifugao of long ago: men in the bahag (loincloth), women in the tapis (wrap skirt) and a woven top, barefoot
  ifugaoLalaki: { balat: 'moreno', buhok: 'bao', damit: 'wala', ibaba: 'bahag', kulayIbaba: '#1f2a5a', yapak: true, taas: 1.66 },
  ifugaoBabae: { balat: 'kayumanggi', buhok: 'mahaba', damit: 'blusa', kulay: '#2a2440', disenyo: 'habi', ibaba: 'tapis', kulayIbaba: '#a8322c', yapak: true, taas: 1.55 },
  ifugaoMatanda: { balat: 'moreno', buhok: 'bao', kulayBuhok: 'abo', damit: 'wala', ibaba: 'bahag', kulayIbaba: '#2a1f3a', yapak: true, edad: 'matanda', katawan: 'payat', taas: 1.58, pudong: '#a8322c' },
  wigan: { balat: 'moreno', buhok: 'bao', damit: 'wala', ibaba: 'bahag', kulayIbaba: '#a8322c', yapak: true, taas: 1.68, pudong: '#ecbd52' },
  bugan: { balat: 'kayumanggi', buhok: 'mahaba', damit: 'blusa', kulay: '#1d2244', disenyo: 'habi', ibaba: 'tapis', kulayIbaba: '#93302a', yapak: true, taas: 1.56, pisngi: true },
  maknongan: { balat: 'kayumanggi', buhok: 'mahaba', kulayBuhok: 'puti', damit: 'bestida', kulay: '#f1ead7', disenyo: 'habiPuti', yapak: true, edad: 'matanda', taas: 1.62, balbas: '#f4f1ea', bigote: true },
  // 2026-12-16: the farm, the sea, the church, the clinic, the school, the road, the market, the night
  magsasaka: { balat: 'moreno', buhok: 'maikli', damit: 'sando', kulay: '#4f7fb8', disenyo: 'guhit', ibaba: 'rolyo', kulayIbaba: '#5b5348', sombrero: 'buntal', kulaySombrero: '#3a2c2a', bigote: true, yapak: true, taas: 1.66 },
  magsasakaSalakot: { balat: 'moreno', buhok: 'maikli', damit: 'kamisa', kulay: '#e6dcc4', ibaba: 'rolyo', kulayIbaba: '#4a5568', sombrero: 'salakot', tuwalya: true, yapak: true, taas: 1.64 },
  mangingisda: { balat: 'maitim', buhok: 'maikli', damit: 'tshirt', kulay: '#d0603f', ibaba: 'shorts', kulayIbaba: '#2f4f6f', sombrero: 'putong', kulaySombrero: '#ece6d6', yapak: true, taas: 1.66 },
  dalagangBukid: { balat: 'morena', buhok: 'mahaba', damit: 'baro', kulay: '#f6efe0', ibaba: 'saya', kulayIbaba: '#b8323a', disenyoIbaba: 'patadyong', sombrero: 'panyo', kulaySombrero: '#c8322c', tuldok: true, taas: 1.55 },
  binatangBukid: { balat: 'kayumanggi', buhok: 'maikli', damit: 'kamisa', kulay: '#efe6d2', ibaba: 'rolyo', kulayIbaba: '#3f4a5c', panyoLeeg: '#c8322c', sombrero: 'salakot', yapak: true, taas: 1.68 },
  lolaDuster: { balat: 'kayumanggi', buhok: 'bun', kulayBuhok: 'abo', damit: 'duster', kulay: '#6a9fd0', disenyo: 'bulaklak', edad: 'matanda', tsinelas: '#c8473d', taas: 1.5 },
  lolongTungkod: { balat: 'moreno', buhok: 'maikli', kulayBuhok: 'abo', damit: 'kamisa', kulay: '#efe8d8', tsaleko: '#5e4a3a', ibaba: 'pantalon', kulayIbaba: '#4a4038', sombrero: 'buntal', kulaySombrero: '#3a2c2a', bigote: true, edad: 'matanda', katawan: 'payat', sapatos: true, taas: 1.58, hawak: 'tungkod' },
  pari: { balat: 'kayumanggi', buhok: 'maikli', damit: 'sotana', kulay: '#1f1c24', salamin: true, sapatos: true, taas: 1.68 },
  madre: { balat: 'maputi', buhok: 'wala', damit: 'sotana', kulay: '#2b2a33', sombrero: 'belo', kulaySombrero: '#24222b', sapatos: true, taas: 1.56 },
  albularyo: { balat: 'moreno', buhok: 'maikli', kulayBuhok: 'abo', damit: 'kamisa', kulay: '#d9c9a8', ibaba: 'rolyo', kulayIbaba: '#4a3f36', sombrero: 'putong', kulaySombrero: '#a8322c', kwintas: '#7a3b2a', edad: 'matanda', katawan: 'payat', yapak: true, taas: 1.58 },
  pulis: { balat: 'moreno', buhok: 'maikli', damit: 'uniporme', kulay: '#2f4a7a', tsapa: true, ibaba: 'pantalon', kulayIbaba: '#1f2a44', sombrero: 'pulis', kulaySombrero: '#1d2742', sapatos: true, taas: 1.72 },
  doktor: { balat: 'maputi', buhok: 'maikli', damit: 'coat', kulay: '#8fb8de', kurbata: '#2f4a7a', istetoskopyo: true, ibaba: 'pantalon', kulayIbaba: '#3a3f4a', salamin: true, sapatos: true, taas: 1.7 },
  nars: { balat: 'morena', buhok: 'bun', damit: 'uniporme', kulay: '#f2f2ee', ibaba: 'palda', kulayIbaba: '#f2f2ee', sombrero: 'nars', sapatos: true, kulaySapatos: '#e8e6e0', taas: 1.56 },
  guro: { balat: 'kayumanggi', buhok: 'bun', damit: 'uniporme', kulay: '#c94f6d', ibaba: 'palda', kulayIbaba: '#2f3340', salamin: true, sapatos: true, taas: 1.56 },
  estudyanteLalaki: { balat: 'kayumanggi', buhok: 'maikli', damit: 'uniporme', kulay: '#f4f4f0', ibaba: 'pantalon', kulayIbaba: '#2a3550', sapatos: true, bag: '#2f6db3', taas: 1.52 },
  estudyanteBabae: { balat: 'morena', buhok: 'nakapusod', tali: '#2a3f7a', damit: 'uniporme', kulay: '#f4f4f0', laso: '#2a3f7a', ibaba: 'palda', kulayIbaba: '#2a3f7a', disenyoIbaba: 'patadyong', sapatos: true, bag: '#d9577a', taas: 1.48 },
  tsuper: { balat: 'moreno', buhok: 'maikli', damit: 'tshirt', kulay: '#e0b13a', ibaba: 'pantalon', kulayIbaba: '#33415e', tuwalya: true, sombrero: 'cap', kulaySombrero: '#2f6db3', bigote: true, katawan: 'mataba', taas: 1.68 },
  tinderaPalengke: { balat: 'morena', buhok: 'nakapusod', tali: '#e0475b', damit: 'tshirt', kulay: '#7fbf8f', ibaba: 'pantalon', kulayIbaba: '#3e3550', apron: '#4a7fc1', katawan: 'mataba', taas: 1.54 },
  kargador: { balat: 'maitim', buhok: 'maikli', damit: 'sando', kulay: '#e9e4d8', ibaba: 'rolyo', kulayIbaba: '#5a5048', tuwalya: true, sombrero: 'putong', kulaySombrero: '#e9e4d8', taas: 1.66 },
  engkanto: { balat: '#ece6ef', buhok: 'gusot', kulayBuhok: 'itim', damit: 'bestida', habaDamit: 'paa', kulay: '#f3f1ee', punit: true, yapak: true, pisngi: false, taas: 1.62 },
  nilalang: { balat: '#2a2430', buhok: 'gusot', kulayBuhok: 'itim', damit: 'bestida', habaDamit: 'paa', kulay: '#2b2633', punit: true, yapak: true, pisngi: false, katawan: 'payat', taas: 1.95, anino: 1, kulayAnino: '#0c0a14', matangAnino: 1, kulayMata: '#ff3b30' },
  ikakasal: { balat: 'morena', buhok: 'bun', damit: 'terno', kulay: '#fbf8f2', sombrero: 'belo', kulaySombrero: '#fbfaf6', sapatos: true, kulaySapatos: '#ece8e0', taas: 1.56, hawak: 'bulaklak' },
  nobyo: { balat: 'kayumanggi', buhok: 'maikli', damit: 'barong', kulay: '#f1ead7', ibaba: 'pantalon', kulayIbaba: '#1f1d24', sapatos: true, taas: 1.7 },
  inaKarga: { balat: 'kayumanggi', buhok: 'nakapusod', tali: '#e0475b', damit: 'tshirt', kulay: '#e58aa8', ibaba: 'palda', kulayIbaba: '#47596e', taas: 1.55, hawak: 'sanggol', pose: 'karga' },
  sundalo: { balat: 'moreno', buhok: 'maikli', damit: 'uniporme', pin: false, kulay: '#5f6b3a', disenyo: 'camo', ibaba: 'pantalon', kulayIbaba: '#4c5530', sombrero: 'cap', kulaySombrero: '#4c5530', sapatos: true, taas: 1.72 },
  tanod: { balat: 'moreno', buhok: 'maikli', damit: 'tshirt', kulay: '#f2f0ea', tsaleko: '#2f4a7a', sulat: 'TANOD', ibaba: 'pantalon', kulayIbaba: '#2f3340', sombrero: 'cap', kulaySombrero: '#2f4a7a', sapatos: true, taas: 1.68 },
  pulubi: { balat: 'maitim', buhok: 'kulot', kulayBuhok: 'kape', damit: 'tshirt', kulay: '#8a7f6a', punit: true, ibaba: 'shorts', kulayIbaba: '#5a5048', yapak: true, katawan: 'payat', taas: 1.6 },
  donya: { balat: 'maputi', buhok: 'bun', damit: 'blusa', kulay: '#7a2a5a', disenyo: 'bulaklak', ibaba: 'saya', kulayIbaba: '#3a1f33', kwintas: '#f4efe2', salamin: true, sapatos: true, katawan: 'mataba', edad: 'matanda', taas: 1.55 },
  // a bean body, dot eyes, heavy brows and ink-dot hands (the 'stick animation' look of the new style)
  bidaButil: { balat: 'kayumanggi', hugis: 'butil', mataHugis: 'tuldok', kamay: 'tuldok', buhok: 'hawi', kulayBuhok: 'kape', damit: 'tshirt', kulay: '#f08a24', tsapa: { text: 'K', kulay: '#fff8ec' }, ibaba: 'pantalon', kulayIbaba: '#33415e', sapatos: true, pisngi: false, taas: 1.66 },
  nanayButil: { balat: 'kayumanggi', hugis: 'butil', mataHugis: 'tuldok', kamay: 'tuldok', buhok: 'bun', damit: 'bestida', kulay: '#7a2333', pisngi: false, taas: 1.56 },
  tatayButil: { balat: 'moreno', hugis: 'butil', mataHugis: 'tuldok', kamay: 'tuldok', buhok: 'maikli', damit: 'tshirt', kulay: '#8a5a3a', ibaba: 'pantalon', kulayIbaba: '#2f3340', bigote: true, pisngi: false, sapatos: true, taas: 1.7, mukha: { mata: 'duda', bibig: 'ngisi', kilay: -.15, kislap: true } },
  // 2026-12-18: the house help and the security guard (a light-blue shirt, dark cap and trousers: not the police navy)
  yaya: { balat: 'morena', buhok: 'nakapusod', tali: '#e0475b', damit: 'duster', kulay: '#f6efe6', disenyo: 'bulaklak', apron: '#8fc7d9', tsinelas: '#d9577a', taas: 1.54 },
  gwardya: { balat: 'moreno', buhok: 'maikli', damit: 'uniporme', kulay: '#9cc3e6', tsapa: true, ibaba: 'pantalon', kulayIbaba: '#3a3f4a', sombrero: 'cap', kulaySombrero: '#2e3646', sapatos: true, katawan: 'mataba', taas: 1.7 },
  trabahador: { balat: 'moreno', hugis: 'butil', mataHugis: 'tuldok', kamay: 'tuldok', buhok: 'maikli', damit: 'tshirt', kulay: '#f07a1f', disenyo: 'banda', ibaba: 'pantalon', kulayIbaba: '#3a4a6b', sombrero: 'hardhat', sapatos: true, pisngi: false, taas: 1.7 },
};

// ---------- the person ----------
export function tao(look = {}) {
  const L = { balat: 'kayumanggi', buhok: 'maikli', kulayBuhok: 'itim', damit: 'tshirt', kulay: '#5a8fd6', ibaba: 'shorts', kulayIbaba: '#3a4a6b', taas: 1.62, estilo: 'kinang', ...look };
  const BIL = L.estilo !== 'dati';               // the round-faced looks: bilog, and kinang built on it
  const KIN = L.estilo === 'kinang';             // the default: skin-coloured face, ears, glossy brown eyes, a bigger head
  const BUT = BIL && L.hugis === 'butil';        // a bean body
  const DOT = BIL && L.mataHugis === 'tuldok';   // dot eyes and heavy brows
  const skin = KIN ? shade(BALAT[L.balat] || L.balat, .18) : BALAT[L.balat] || L.balat;   // kinang: a lighter cartoon skin
  const hairC = BUHOK[L.kulayBuhok] || L.kulayBuhok;
  const FACEC = KIN ? skin : FACE;               // the face and the round hands
  if (L.damit === 'wala') L.kulay = skin;
  const kid = L.edad === 'bata', old = L.edad === 'matanda';
  const wide = L.katawan === 'mataba' ? 1.18 : L.katawan === 'payat' ? .88 : 1;
  // kinang: lashes at the eyes' outer corners for a woman or a girl (pilikmata: true or false to choose)
  const FEM = L.pilikmata ?? (['blusa', 'bestida', 'duster', 'terno'].includes(L.damit) || ['palda', 'saya'].includes(L.ibaba) ||
    ['mahaba', 'bob', 'pigtails', 'curlers', 'nakapusod', 'tirintas'].includes(L.buhok));
  // proportions: a big cartoon head, bigger still on a child (bilog: about 2.8 heads tall, a child 2.4; kinang: about
  // 2.5, a child 2.2, the shoulders lower so the head sits on them)
  const HR = ULO_HR[KIN ? 'kinang' : BIL ? 'bilog' : 'dati'][kid ? 1 : 0], HY = -(1 - HR) - .004;
  const SY = KIN ? (kid ? -.555 : -.615) : kid ? -.6 : -.655, HIP = kid ? -.33 : -.355;
  const UA = kid ? .13 : .155, LA = kid ? .12 : .142, TH = kid ? .16 : .18, SH = kid ? .155 : .17;
  const ARMW = (BIL ? (kid ? .034 : .03) : (kid ? .068 : .062)) * Math.sqrt(wide), LEGW = (BIL ? (kid ? .04 : .036) : (kid ? .08 : .074)) * Math.sqrt(wide);
  const LW = .011, LLW = BIL ? .0085 : LW;       // outline; the limbs' outline
  const RH = BIL ? HR * 1.035 : HR + .006;       // hair over the head
  const MS = KIN ? .7 : BIL ? .78 : 1;           // the bilog mouth is smaller, the kinang one smaller still
  const COAT = L.kulay2 || '#f5f5f1';
  const LONG = L.damit === 'sotana' || L.damit === 'terno' || ((L.damit === 'bestida' || L.damit === 'duster') && L.habaDamit === 'paa');
  const TOP = Math.max(0, L.lugarTaas ?? 0);     // room above the head, in body units (raised torches, long props)
  const PXH = look.res ?? 900;                   // canvas pixels per person height
  const CW = Math.round(PXH * .78), CH = Math.round(PXH * (1.16 + TOP)), FOOT = Math.round(PXH * (1.08 + TOP));
  const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
  const c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;

  const ph = L.taas * CH / PXH, pw = ph * CW / CH;      // card size in metres
  const geo = new THREE.PlaneGeometry(pw, ph); geo.translate(0, ph / 2 - (CH - FOOT) / CH * ph, 0);
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xe8e8e8, emissiveIntensity: .36, color: 0xeeeeee, alphaTest: .5, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, mat); card.castShadow = false; card.userData.own = true;
  card.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  // polygonOffset: on a banig (its top .012 over the floor, gamit.js) the shadow lies in the mat's own plane, and would
  // flicker in and out of it (z-fighting); pulled a depth step toward the camera it stays on top. It writes no depth,
  // so nothing else changes
  const blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), new THREE.MeshBasicMaterial({ color: 0x0a0812, transparent: true, opacity: .38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .012; blob.scale.set(L.taas * .34 * wide, L.taas * .2, 1); blob.renderOrder = 1;
  const root = new THREE.Group(); root.add(card, blob);
  root.name = L.pangalan || 'tao';

  let state = { pose: L.pose || 'tayo', mukha: L.mukha || {}, view: 'harap', flip: 1, t: 0, hawak: L.hawak, anino: L.anino, matangAnino: L.matangAnino, kulayAnino: L.kulayAnino, kulayMata: L.kulayMata };
  const P = { root, card, canvas, look: L, taas: L.taas, maxTilt: .75, kamay: { L: new THREE.Vector3(), R: new THREE.Vector3() }, ilawPunto: null };
  // the check before the render (main.js window.suri) finds people by this mark; not enumerable, so a clone's
  // JSON copy of userData skips it (P holds root: a circle)
  Object.defineProperty(root.userData, 'tao', { value: P, enumerable: false, configurable: true });
  // a point drawn on the canvas (in the current transform) as a point in the card's local space
  const toCard = (x, y) => { const m = c.getTransform(); const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f; return new THREE.Vector3((px - CW / 2) * L.taas / PXH, -(py - FOOT) * L.taas / PXH, 0); };

  // the pose of a state: a name in POSES, a pose object or a function of t
  const poseOf = s => {
    const t = s.t || 0;
    let pose = typeof s.pose === 'function' ? s.pose(t) : (typeof s.pose === 'string' ? POSES[s.pose] : s.pose) || POSES.tayo;
    if (typeof pose === 'function') pose = pose(t);
    return pose;
  };
  // on a bed (hihiga, as kilos.js sets it from halfway through the turn onto one to the end of lying), the seated
  // thighs rest on the surface: the hips angat over it (body units), not on it as on a chair's edge. HITA is the legs'
  // half thickness under the hip joint as drawLeg strokes them (HITA_W over the thigh: the leg, shorts or rolled
  // trousers; KUPI_W on the shin: the leg or a rolled cuff; a bean's legs start lower, in its bottom). Seated, angat
  // comes as the shins rise from half way up to straight along the thighs (the hips stay on the surface while the legs
  // hang); lying it goes as the body's rest takes over (profile: higaLapad's, until it is the higher; flat: by higa) and
  // draw() lays the legs on the surface. The card and the surface line move up together (harap(), higaHarap, draw()'s
  // klip); 0 without hihiga, seated in a pose whose shins hang, and lying flat out
  const [HITA_W, KUPI_W] = (() => {
    const damit = L.damit === 'duster' || L.damit === 'bestida' || LONG;
    const tela = LONG ? L.kulay : L.ibaba === 'saya' && !damit ? L.kulayIbaba : null;
    const w = BIL && (L.ibaba === 'pantalon' || tela) ? LEGW * 1.4 : LEGW, rolyo = L.ibaba === 'rolyo' && !damit;
    const hita = L.ibaba === 'shorts' && !damit ? LEGW * (BIL ? 1.8 : 1.32) : rolyo ? LEGW * (BIL ? 1.5 : 1.25) : w;
    return [hita, rolyo ? hita * 1.25 : w];
  })();
  const HITA = (BUT ? .03 : 0) + Math.max(HITA_W, KUPI_W) / 2 + LLW;
  const angatNg = (s, pose, h, anyo, view) => {
    if (!s.hihiga) return 0;
    if (h > 0) return anyo === 'flat' ? HITA * (1 - h) : Math.max(0, HITA - higaLapad(view) * Math.sin(h * Math.PI / 2));
    if (!((pose.upo === true ? 1 : +pose.upo || 0) > 0)) return 0;
    const shin = (pose.legs || POSES.tayo.legs).L[1], w = clamp(2 * (1 + shin / -POSES.upo.legs.L[1]) - 1);   // seated -1.45: 0
    return HITA * w * w * (3 - 2 * w);
  };
  // the automatic view, on while state.papunta (the heading in the root's parent space) is set: the view and flip
  // picked for the last camera. draw() uses it in place of state.view / state.flip, which keep what the caller gave
  let pinili = null;
  // lying (set({ higa })): the pick harap(camera) made for the last camera (higaPili: the form and what the view and flip
  // come from), the drawn hips in the card's space (balakang, from draw()), and whether the card was moved off the root
  // or its contact shadow hidden (so a person who never lies or sits on a bed keeps both exactly as they were)
  let higaPili = null, balakang = new THREE.Vector3(), balakang0 = new THREE.Vector3(), inilipat = false, itinago = false, aninoDati = true, opasidadDati = 1;
  // the contact shadow on the floor, whatever height the root is at: set({ sahig }) is the floor in the root's parent's
  // space (kilos.js sets it every frame), so seated on a bed's edge the root, 27-39 cm up, does not lift it onto the
  // bed's side panel. Without sahig (a person placed by hand) it stays .012 over the root
  const aninoSahig = () => { blob.position.y = state.sahig != null ? state.sahig - root.position.y + .012 : .012; };
  // the shadow's share of the reel's own opacity (1 as the reel has it, 0 gone): fades the opacity and hides it at 0,
  // and gives the reel's own visible and opacity back at 1. A shadow the reel hid stays hidden through it. What it gives
  // back is what the reel had as the fade began: a reel's own opacity or visible change made DURING a fade (a sub-second
  // window) is overwritten. The fades are kilos.js's (a bed's .25 s, lakad.js kamaAnino; a banig's as the legs go out):
  // the tests' 120 fps step limit on them holds at bilis 1, a faster one fades faster
  const aninoHalo = f => {
    if (f < 1) {
      if (!itinago) { aninoDati = blob.visible; opasidadDati = blob.material.opacity; itinago = true; }
      blob.material.opacity = f > 0 ? opasidadDati * f : opasidadDati;
      blob.visible = f > 0 && aninoDati;
    } else if (itinago) { blob.visible = aninoDati; blob.material.opacity = opasidadDati; itinago = false; }
  };

  // the card turns to the camera about the feet: around Y fully, and leans back toward a camera above, up to maxTilt
  root.userData.harap = camera => {
    const wp = root.getWorldPosition(new THREE.Vector3());
    const d = camera.position.clone().sub(wp);
    const yaw = Math.atan2(d.x, d.z), pitch = Math.atan2(d.y - L.taas * .5, Math.hypot(d.x, d.z));
    const parentQ = root.parent ? root.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    if (higaNg(state) > 0) { higaHarap(camera, wp, parentQ, yaw, pitch); return; }
    // seated on a bed: up on the thighs (the card leaning back toward a camera above shortens them by cos p0), and
    // that lean (about the card's feet, under the bed) takes the hips no lower (as angat comes). Sitting down on the
    // floor (sahig: lakad.js upoSahig) the root goes under it (as far as the floor is over it, lalim), and the lean
    // would take what touches the floor (the feet, the knees, then the hips) under it by lalim (1 - cos p0): it does not
    const pose = poseOf(state), angat = angatNg(state, pose, 0), u0 = pose.upo === true ? 1 : +pose.upo || 0;
    const lalim = pose.sahig && state.sahig != null ? Math.max(0, state.sahig - root.position.y) : 0;
    if (angat || lalim) {
      const hipH = -(HIP + (pose.bob || 0) + (state.bob || 0) + .2 * u0) * L.taas;
      const c0 = Math.cos(clamp(pitch, 0, P.maxTilt));
      card.position.set(0, angat * L.taas * c0 + Math.max(angat / HITA * hipH, lalim) * (1 - c0), 0); inilipat = true;
    } else if (inilipat) { card.position.set(0, 0, 0); inilipat = false; }  // up again: back on the root
    // the contact shadow lies on the floor (aninoSahig); seated on a bed with the legs up it (hihiga, as the klip has it)
    // it would be under the bed, so it fades out as the legs come up (kamaAnino: 1 at mid-turn, 0 along the bed) and is hidden
    // as lying is; seated on its edge with the legs hanging (before hihiga) the feet are near the floor and it stays.
    // Sitting down on the floor (sahig: lakad.js upoSahig) it fades as the legs go out, linearly in k (kilos.js: in time)
    aninoSahig();
    const anino = pose.sahig ? clamp((1 - u0) / (1 - SAHIG_UPO)) : kamaAnino((pose.legs || POSES.tayo.legs).L);
    aninoHalo(state.hihiga && u0 > 0 ? anino : 1);
    // the automatic view (papunta set; a given view turns it off): about to lie (hihiga) the lying pick's start view
    if (state.papunta != null) {
      if (state.hihiga) piliHihiga(camera, parentQ.clone(), yaw, pitch);   // a copy: parentQ.invert() below changes it
      else piliAnyo(camera, wp, parentQ.clone());
    }
    const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(-clamp(pitch, 0, P.maxTilt), yaw, 0, 'YXZ'));
    card.quaternion.copy(parentQ.invert().multiply(want));
  };
  // the camera's ground vector and its look, turned into the parent's space (minus the parent's world yaw), against
  // the heading pick the view among the pose's views (lakad.js piliView); harap and likod keep the caller's flip.
  // Only a pick that differs from the last drawing redraws, so two cameras in one frame each get their own drawing
  function piliAnyo(camera, wp, parentQ) {
    const yaw = new THREE.Euler().setFromQuaternion(parentQ, 'YXZ').y, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const saParent = v => [v.x * cy - v.z * sy, v.x * sy + v.z * cy];
    const saKamera = saParent(camera.getWorldPosition(new THREE.Vector3()).sub(wp));
    const tingin = saParent(camera.getWorldDirection(new THREE.Vector3()));
    const pose = poseOf(state);
    // a sit move (upo a number: lakad.js upoTayo, kilos.js): seen from where it stood (the feet stay put while the root
    // goes back onto the seat), so a camera near the edge of two views does not flip the drawing as it sits, and the
    // move starts in the view the person stood in. The sit move's own feet, whatever the legs do (kilos.js swings them
    // up onto a bed seated); a floor sit's (sahig: lakad.js upoSahig) its own
    if (typeof pose.upo === 'number') {
      const sit = pose.sahig ? upoSahig : upoTayo, d = paaHarap(sit(pose.upo), 'L', P.binti) - paaHarap(sit(0), 'L', P.binti);
      saKamera[0] -= Math.sin(state.papunta) * d; saKamera[1] -= Math.cos(state.papunta) * d;
    }
    pinili = piliView(state.papunta, saKamera, { views: pose.views, flip: state.flip || 1, tingin, pahilis: pose.pahilis, dulo: pose.pahilisDulo });
    if (pinili.view !== P.anyo.view || pinili.flip !== P.anyo.flip) draw();
  }

  // ---- lying down ----
  // set({ higa: 0..1, panig: 'tihaya' | 'tagilid', ulo, unan }): higa 0 stands or sits as the pose says, 1 lies flat. ulo is
  // the head's heading on the ground in the root's parent space (as papunta; by default the way opposite papunta, or -Z,
  // where the engine's beds have their pillows). The root goes where a seated person's would (root.y = the surface -
  // P.upoTaas, for the pose 'upo'): the drawn hips stay over it while the body lies back about them
  const higaNg = s => clamp(+s.higa || 0, 0, 1);
  // flat, the card's incline over a pillow (unan, m): the chin raised over it
  const higaAlpha = s => Math.asin(clamp((s.unan ?? HIGA_UNAN) / ((1 - 2 * HR + .004) * L.taas), 0, .5));
  const uloNg = s => {
    const u = s.ulo ?? (s.papunta != null ? s.papunta + Math.PI : Math.PI);
    if (!Number.isFinite(u)) throw new Error(`higa: ulo is the head's heading, a number (radians), not ${s.ulo}`);
    return u;
  };
  const ikot = a => Math.atan2(Math.sin(a), Math.cos(a));
  // the drawing for a pick: lakad.js higaTanaw's view; the flip in profile the side view's (the head toward ulo's side of
  // the screen), in flat the caller's for the front and back views (turned over when the camera sees the card's back),
  // and for the side and three-quarter views the side the camera is on
  const higaGuhit = (h, s, k) => {
    const view = higaTanaw(h, s.panig || 'tihaya', k.anyo, k.anyo === 'profile' || k.harapNgTao);
    const flip = k.anyo === 'profile' ? k.f : view === 'harap' || view === 'likod' ? (k.salamin ? -1 : 1) * (s.flip || 1) : k.gilidFlip;
    return { view, flip };
  };
  // a lying body's resting side, from its middle line (body units): the back in the side view, a shoulder in the front,
  // between them in a diagonal (the torso's and the hips' half widths as draw() draws them, and the ink line)
  const higaLapad = view => {
    const sd = view === 'gilid', dg = view === 'pahilis' || view === 'pahilisLikod';
    const tw = (sd ? .2 : dg ? .27 - .07 * DIAG_LAPAD : .27) * wide * (kid ? .95 : 1), hw = (sd ? .18 : dg ? .235 - .055 * DIAG_LAPAD : .235) * wide;
    return (BUT ? tw * .57 : Math.max(tw / 2, hw / 2 + .01)) + LW / 2;
  };
  // the card for a lying person: the form from the camera (lakad.js higaAnyo), then the card turned about the drawn hips.
  // Both forms start from the standing card (its yaw to the camera and its lean back toward a camera above) and blend by
  // higa to the body's own: in profile the card stands on the body's axis, its face to the camera's side, and the
  // drawing rolls back higa x 90 deg in it (the head toward ulo), raised so the back rests on the surface; in flat the
  // card turns to face the foot end and lies back face up (a low camera at the head end: faces it and tips forward),
  // the head toward ulo, its feet on the surface and the chin raised over a pillow (unan, m; 0 lies flat as banyo.js's
  // higa()). In both forms the contact shadow is hidden
  function higaHarap(camera, wp, parentQ, yaw, pitch) {
    const s = state, h = higaNg(s);
    const { k, anyo, X, Y, roll, alpha, pq, p0, hipH } = higaKuha(camera, parentQ, yaw, pitch, h);
    higaPili = k;
    const hv = higaGuhit(h, s, k);
    if (hv.view !== P.anyo.view || hv.flip !== P.anyo.flip || P.anyo.higa !== anyo) draw();
    const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(X, Y, 0, 'YXZ'));
    if (roll) want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    card.quaternion.copy(pq).multiply(want);
    // the hips: from where the card sitting up has them (h 0: balakang0, not the hips drawn now, which rise as the seat
    // drop goes) to over the root, plus the rise that rests the body on the surface (profile: its back side; flat: the
    // card over the surface, its feet on it under a raised head)
    const std = balakang0.clone().applyQuaternion(pq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-p0, yaw, 0, 'YXZ'))));
    const taas = (anyo === 'profile' ? higaLapad(hv.view) * L.taas * Math.sin(h * Math.PI / 2) * Math.cos(p0)
      : h * (HIGA_AGWAT + balakang.y * Math.sin(alpha))) + angatNg(s, poseOf(s), h, anyo, hv.view) * L.taas * Math.cos(p0)
      + (s.hihiga ? hipH * (1 - Math.cos(p0)) * (1 - h) : 0);   // on a bed the lean back does not take the hips down
    card.position.copy(std.lerp(new THREE.Vector3(0, hipH, 0), h)).add(new THREE.Vector3(0, taas, 0)).sub(balakang.clone().applyQuaternion(card.quaternion));
    inilipat = true;
    // the contact shadow would be under the bed (and seen under an open papag): hidden in both forms while lying
    // (harap() puts it back once off the bed: at higa 0 without hihiga)
    aninoSahig(); aninoHalo(0);
  }
  // the lying pick at higa h for a camera: the form, what the drawing's view and flip come from (k, for higaGuhit), and
  // the card's turn (X, Y, roll; alpha the pillow's incline). At h 0 it is the start view of lying down (set({ hihiga }))
  function higaKuha(camera, parentQ, yaw, pitch, h, ugat = null) {
    const s = state, pose = poseOf(s), ulo = uloNg(s), p0 = clamp(pitch, 0, P.maxTilt);
    const pq = parentQ.clone().invert(), pYaw = new THREE.Euler().setFromQuaternion(parentQ, 'YXZ').y, uloW = ulo + pYaw;
    const cy = Math.cos(pYaw), sy = Math.sin(pYaw), saParent = v => [v.x * cy - v.z * sy, v.x * sy + v.z * cy];
    // the root's hips: where the pose's own drawing has them (seated: P.upoTaas over the root)
    const u0 = pose.upo === true ? 1 : +pose.upo || 0, hipH = -(HIP + (pose.bob || 0) + (s.bob || 0) + .2 * u0) * L.taas;
    // (ugat: the root's world point to read from instead of where it is, set({ hihiga: [x, z] }))
    const hipW = root.localToWorld(new THREE.Vector3(0, hipH, 0));
    if (ugat) hipW.sub(root.getWorldPosition(new THREE.Vector3())).add(ugat);
    const dW = camera.getWorldPosition(new THREE.Vector3()).sub(hipW);
    const saKamera = saParent(dW), anyo = higaAnyo(ulo, saKamera, dW.y);
    let Y, X = -p0, roll = 0, k, alpha = 0;
    if (anyo === 'profile') {
      const f = piliView(ulo + Math.PI, saKamera, { views: ['gilid'] }).flip;
      const Yb = [uloW + Math.PI / 2, uloW - Math.PI / 2].reduce((a, b) => Math.abs(ikot(b - yaw)) < Math.abs(ikot(a - yaw)) ? b : a);
      Y = yaw + ikot(Yb - yaw) * h; roll = f * h * Math.PI / 2;
      k = { anyo, f };
    } else {
      // the card turns to face the foot end and lies back, the chin over the pillow: a card lying back keeps facing up,
      // so a camera above never sees it edge-on. A low camera at the head end (flat there because it is along the body)
      // sees the body lie back toward it instead: the card faces it, its back drawing, and tips forward (seen from
      // behind once it is down, drawn mirrored), not a half turn about the hips
      alpha = higaAlpha(s);
      const ulunan = Math.atan2(dW.y, Math.hypot(...saKamera)) <= HIGA_TAAS && Math.abs(ikot(Math.atan2(...saKamera) - ulo)) < Math.PI / 2;
      Y = yaw + ikot((ulunan ? uloW : uloW + Math.PI) - yaw) * h;
      X = -p0 + ((ulunan ? 1 : -1) * (Math.PI / 2 - alpha) + p0) * h;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(X, Y, 0, 'YXZ')), n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      // the camera sees the card's front or its back; the card's front shows the body's front or its back (the chest
      // faces the foot end sitting up, the sky lying)
      const dibdib = new THREE.Vector3(-Math.sin(uloW) * Math.cos(h * Math.PI / 2), Math.sin(h * Math.PI / 2), -Math.cos(uloW) * Math.cos(h * Math.PI / 2));
      const harapKard = n.dot(dW) >= 0, xW = new THREE.Vector3(1, 0, 0).applyQuaternion(q), g = xW.x * dW.x + xW.z * dW.z;
      k = { anyo, harapNgTao: harapKard === n.dot(dibdib) >= 0, salamin: !harapKard, gilidFlip: Math.abs(g) > 1e-6 ? Math.sign(g) : s.flip || 1 };
    }
    return { k, anyo, X, Y, roll, alpha, pq, p0, hipH };
  }
  // seated before lying down (or just up from it), set({ hihiga: true }): the view and flip are the lying pick's at higa
  // 0+ (lakad.js higaTanaw: the side view in profile, the front or the back in flat), so lying back never snaps the view.
  // Read just past 0: a camera square to the body's side is a tie at 0 itself, which the card's first turn settles.
  // hihiga [x, z] (the root's point in its parent's space where it will lie): read from there, so the pick does not
  // change while the person moves there (kilos.js: the hips moving in from a bed's edge)
  function piliHihiga(camera, parentQ, yaw, pitch) {
    let ugat = null;
    if (Array.isArray(state.hihiga)) {
      const [x, z] = state.hihiga;
      if (!Number.isFinite(x) || !Number.isFinite(z)) throw new Error(`hihiga: true or [x, z] (where the root will lie), not ${state.hihiga}`);
      ugat = new THREE.Vector3(x, root.position.y, z);
      if (root.parent) root.parent.localToWorld(ugat);
      const d = camera.position.clone().sub(ugat);
      yaw = Math.atan2(d.x, d.z); pitch = Math.atan2(d.y - L.taas * .5, Math.hypot(d.x, d.z));
    }
    pinili = higaGuhit(1e-6, state, higaKuha(camera, parentQ, yaw, pitch, 1e-6, ugat).k);
    if (pinili.view !== P.anyo.view || pinili.flip !== P.anyo.flip) draw();
  }

  // ---- drawing ----
  function draw() {
    const s = state, t = s.t || 0;
    const pose = poseOf(s);
    // 'harap' front, 'pahilis' three-quarter front, 'gilid' side (facing its right), 'pahilisLikod' three-quarter back,
    // 'likod' back. The two diagonals take the front or the back drawing, narrowed and turned toward the card's right.
    // With papunta set, the automatic pick's view and flip (once harap(camera) has picked). Lying (higa h > 0), the
    // lying pick's (harap(camera); before any camera, the profile form)
    const auto = s.papunta != null && pinili;
    const h = higaNg(s), higa = h > 0 ? higaPili || { anyo: 'profile', f: s.flip || 1 } : null, hv = higa && higaGuhit(h, s, higa);
    const view = hv ? hv.view : auto ? pinili.view : s.view, flip = hv ? hv.flip : auto ? pinili.flip : s.flip;
    P.anyo = hv ? { view, flip: flip || 1, higa: higa.anyo } : { view, flip: flip || 1 };
    // for the check (window.suri): what is drawn (with papunta, the picked view); alpha < .5 is unseen; likod: a back
    // view (also a three-quarter back, 'pahilisLikod'), whose face checks are skipped
    P.pose = pose; P.view = view; P.alpha = s.alpha ?? 1; P.likod = view === 'likod' || view === 'pahilisLikod';
    const side = view === 'gilid', diag = view === 'pahilis' || view === 'pahilisLikod', back = view === 'likod' || view === 'pahilisLikod';
    const psi = PSI[view] ?? 0;                    // the view's angle from the walk: 0 harap, PI/2 gilid, PI likod
    const cosP = Math.abs(Math.cos(psi));          // how much of the body's width the view sees: 1 front and back
    // a walk (lakad, takbo) seen from any view but the side: its limb angles are front-to-back swings, projected by
    // psi (walkLimb), and its forward lean shows only as much as the view is side-on. gilid keeps limbPts as it was.
    const walk = !higa && !!pose.lakad && !side;
    const turn = side ? 1 : clamp(s.mukha?.lingon ?? (view === 'pahilis' ? DIAG_LINGON : 0), -1, 1);
    P.ilawPunto = null;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CW, CH);
    c.save();
    c.translate(CW / 2, FOOT); c.scale(PXH * (flip || 1), PXH);
    if (s.alpha != null) c.globalAlpha = s.alpha;
    // upo: how seated, 0 standing to 1 (true) seated; a fraction is part way down or up (lakad.js upoTayo). Lying, the
    // seat drop and the seated hem go as the body lies back (the hips stay put: harap(camera) turns the card about them)
    const u0 = pose.upo === true ? 1 : +pose.upo || 0, u = higa ? u0 * (1 - h) : u0;
    // the check reads a lying person's pose as drawn, marked higa (its floating and sinking checks skip it), and the
    // camera (kamera.js face) which way the head lies
    if (higa) P.pose = { ...pose, upo: u, higa: h, ulo: uloNg(s) };
    // a sit move (upoTayo: a walk-marked pose with a number for upo). Seen from the front, back or a diagonal its legs
    // are the front drawing's at u (upoHarap), not projected swings, and its arms swing from the front drawing's own;
    // its lean bends the body at the hips and leaves the legs as they are
    const kilos = !higa && !!pose.lakad && typeof pose.upo === 'number';
    const seat = .2 * u;                           // a seated body drops by about a thigh
    const bob = pose.bobSa?.[view] ?? (pose.bob || 0);   // a lakadSa walk caps its bob per view (lakad.js bobSagad)
    const T0 = higa && c.getTransform();
    c.translate(0, bob + (s.bob || 0) + seat);
    const poseLean = walk ? (pose.lean || 0) * Math.sin(psi) : (pose.lean || 0);
    const hilig = (kilos ? 0 : poseLean) + (s.lean || 0) + (old ? .05 : 0);
    c.rotate(higa ? hilig * (1 - h) : hilig);      // lying, the body straightens
    const hipLean = kilos ? poseLean : 0, LT = hipLean ? c.getTransform() : null;   // LT: the legs' transform
    if (hipLean) { c.translate(0, HIP); c.rotate(hipLean); c.translate(0, -HIP); }
    const BT = c.getTransform();                   // the body's transform, for the shadow's eyes below
    if (higa) {
      balakang = toCard(0, HIP);                   // the hips the card lies back about
      // and where the card sitting up (higa 0) has them, with its whole seat drop and lean: harap(camera) moves the
      // hips from there, so they stay on the seat as the drop goes
      c.save(); c.setTransform(T0); c.translate(0, bob + (s.bob || 0) + .2 * u0); c.rotate(hilig); balakang0 = toCard(0, HIP); c.restore();
    }
    // lying in profile, the big head lies on its back too: moved toward the face (up), as far as it reaches past the back
    const uloDx = higa?.anyo === 'profile' ? Math.max(0, RH + LW / 2 - higaLapad(view)) * Math.sin(h * Math.PI / 2) : 0;
    const saUlo = fn => { if (!uloDx) { fn(); return; } c.translate(uloDx, 0); fn(); c.translate(-uloDx, 0); };
    // lying, and seated about to lie (hihiga: kilos.js, from halfway through the turn onto a bed), nothing but the legs
    // goes under the surface: the card turns about the hips, so a dress, a skirt, a coat's tails, a bean's bottom or a
    // cane hanging below them would go through the bed. klip() clips the canvas to the side of the surface line above it
    // (the legs are drawn outside it: they lie along the bed by their own rule). Seated, the line is level under the
    // drawn hips as far as the thighs raise them (angat: on the thighs once the legs are along the bed); in profile it
    // turns with the card's roll (higa x 90 deg: the body's front goes up) and lies as far under the hips as higaHarap
    // raises them (the resting side, higaLapad, and what is left of angat); flat it is level, as far under the hips as
    // the surface is with the card lying back (as paaAbot works it out). LW/4 lower still, so the resting back and head
    // keep their whole ink line, its soft edge too. The camera's lean back is left out (cos p0 = 1): the drawing does not
    // depend on the camera
    const angat = angatNg(s, pose, h, higa?.anyo, view);
    const klip = higa || (s.hihiga && u0 > 0) ? (() => {
      const m = c.getTransform(), bx = m.c * HIP + m.e, by = m.d * HIP + m.f;   // the drawn hips, canvas pixels
      let nx = 0, ny = -1, d;                                                  // up on the canvas; d the line's depth
      if (higa?.anyo === 'flat') {
        const a = higaAlpha(s), c0 = Math.cos((Math.PI / 2 - a) * h);
        if (c0 <= 1e-6) return null;
        d = (h * (HIGA_AGWAT + balakang.y * Math.sin(a)) / L.taas + angat) / c0;
      } else {
        const th = h * Math.PI / 2;
        nx = (flip || 1) * Math.sin(th); ny = -Math.cos(th); d = higaLapad(view) * Math.sin(th) + angat;
      }
      d = (d + LW / 4) * PXH;
      const ox = bx - nx * d, oy = by - ny * d, tx = -ny, ty = nx, B = 4 * (CW + CH);
      return () => {
        const T = c.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0);
        c.beginPath(); c.moveTo(ox - tx * B, oy - ty * B); c.lineTo(ox + tx * B, oy + ty * B);
        c.lineTo(ox + (tx + nx) * B, oy + (ty + ny) * B); c.lineTo(ox + (nx - tx) * B, oy + (ny - ty) * B); c.closePath();
        c.clip(); c.setTransform(T);
      };
    })() : null;
    // a dress or a skirt goes from its standing hem a to its seated one b about u .5 (over .3 to .7), so a sit move
    // does not snap; standing it is a, seated b
    const hemV = clamp((u - .3) / .4, 0, 1), hemU = hemV * hemV * (3 - 2 * hemV);
    const upoHem = (a, b) => hemU >= 1 ? b : hemU <= 0 ? a : a + (b - a) * hemU;
    // a sit move bends at the hips: a dress's or a skirt's hem hangs level under them, in the legs' frame (fn adds its
    // points to the path there; the path keeps them as drawn)
    const saPaa = fn => { if (!LT) { fn(); return; } const T = c.getTransform(); c.setTransform(LT); fn(); c.setTransform(T); };
    const legs = pose.legs || POSES.tayo.legs, arms = pose.arms || POSES.tayo.arms;
    // in a projected walk the hips and shoulders sway over the stance foot (R while its knee is the straighter one),
    // most at mid-stance and none with both feet down; the head stays put and the feet stay where they stand. A diagonal
    // sees the sway by cosP, and its shoulder line also turns against the hips, away from the stance leg (kata)
    const tindig = walk ? clamp((legs.R[1] - legs.L[1]) / (ISTILO[pose.istilo] || ISTILO.karaniwan).tuhod, -1, 1) : 0;
    const sway = walk ? tindig * WALK_SWAY * cosP : 0, kata = walk && diag ? -tindig * DIAG_KATA : 0;
    const twH = .27 * wide * (kid ? .95 : 1);      // the front width: the diagonals narrow from it
    const tw = (side ? .2 : diag ? .27 - .07 * DIAG_LAPAD : .27) * wide * (kid ? .95 : 1), hw = (side ? .18 : diag ? .235 - .055 * DIAG_LAPAD : .235) * wide;
    // gitna: the clothes' middle line. A diagonal moves it by the narrowing: the front's details (buttons, pins, text)
    // toward the heading in pahilis, the back's away from it in pahilisLikod
    const gitna = view === 'pahilis' ? twH - tw : view === 'pahilisLikod' ? tw - twH : 0;
    // a point u across the front of the clothes (front-view x) as pahilis sees it: off the middle line, and squeezed on
    // the far half, which turns away (so a pin or a pocket there stays clear of the near arm); any other view: u
    const saHarap = u => view === 'pahilis' ? gitna + u * (u > 0 ? DIAG_PISIL : 1) : u;
    // draws fn squeezed sideways about x when x lies on pahilis's far half; anywhere else just draws it
    const pisil = (x, fn) => { if (view !== 'pahilis' || x <= gitna) { fn(); return; } c.save(); c.translate(x, 0); c.scale(DIAG_PISIL, 1); c.translate(-x, 0); fn(); c.restore(); };
    const dress = L.damit === 'duster' || L.damit === 'bestida' || LONG;
    // the legs as points first: a long skirt ends just above the feet. The diagonals draw the far leg first, dimmed, as
    // the side view does: R in pahilis (the near side is L, -x), L in pahilisLikod (the near side is R, +x)
    const legOrder = view === 'pahilisLikod' ? [['L', .6], ['R', 1]] : side || diag ? [['R', .6], ['L', 1]] : [['L', 1], ['R', 1]];
    const hipX = k => side ? 0 : (k === 'L' ? -1 : 1) * (BUT ? .05 : .065) * wide;
    // flat, the legs come toward the camera as the card lies back about the hips (higaHarap: by (PI/2 - alpha) h, raised
    // h (HIGA_AGWAT + the hips' height sin alpha), and angat on a bed): drawn down the card they would reach below the
    // surface, and from a papag's foot end the feet showed under it. So they are drawn no longer than reaches HIGA_LALIM
    // under the surface
    // (the bed hides that much): short while the card is upright (the legs point at the camera), full once it is down
    const paaAbot = higa?.anyo === 'flat' ? (() => {
      const a = higaAlpha(s), haba = (TH - (BUT ? .03 : 0) + SH) * L.taas, c0 = Math.cos((Math.PI / 2 - a) * h);
      return c0 > 1e-6 ? (h * (HIGA_AGWAT + balakang.y * Math.sin(a)) + angat * L.taas + HIGA_LALIM) / (haba * c0) : Infinity;
    })() : Infinity;
    // on a bed, the body's lean (an old person's, a given one) leaves the legs level along it in the side view: their
    // frame leans with the body, so the thigh turns back by as much (seated: as angat comes; lying: as the lean goes)
    const kamaHilig = !s.hihiga || !side ? 0 : higa ? hilig * (1 - h) : hilig * angat / HITA;
    // lying: a leg as it lies on the bed at higa h (lakad.js higaBinti: straight, the knees bent on the side), seen in the
    // view, in the form anyo. In profile the legs swing forward against the body's roll (the side view: a1 = (1 - higa)
    // x 90 deg) and stay along the bed; in flat they come toward the camera as the card lies back, drawn kk of their
    // length down the card (at higa 0 straight down it)
    const higaPaa = (k, sd, h, anyo, kk) => {
      const [a1, a2] = higaBinti(h, s.panig), hy = HIP + (BUT ? .03 : 0), th = TH - (BUT ? .03 : 0);
      if (anyo === 'profile' && side) return limbPts(0, hy, 1, a1 + kamaHilig, a2, th, SH);
      const ik = (1 - h) * Math.PI / 2, base = [a1 - ik, a2];
      // on the side (tagilid) the legs close as the body goes down: the hips' spread goes to a leg's width and the
      // splay to none, so in the front and three-quarter drawings, rolled, the top leg rests on the lower one
      const tg = s.panig === 'tagilid' ? h : 0, hx = hipX(k) + ((k === 'L' ? -1 : 1) * LEGW / 2 - hipX(k)) * tg, buka = .05 * (1 - tg);
      const p = side ? limbPts(0, hy, 1, ...base, th, SH) : palabas(walkLimb(hx, hy, ...base, th, SH, psi), sd, buka, buka, 1);
      const [ox, oy] = p[0], cs = Math.cos(ik), sn = Math.sin(ik);
      const T = anyo === 'profile' ? ([x, y]) => [ox + (x - ox) * cs + (y - oy) * sn, oy - (x - ox) * sn + (y - oy) * cs] : ([x, y]) => [x, oy + (y - oy) * kk];
      return [p[0], T(p[1]), T(p[2]), p[3] + (anyo === 'profile' ? ik : 0)];
    };
    // seated on a bed (hihiga) and seen from the front or the back, the seated drawing's shins hang whatever the legs do:
    // while kilos.js swung them up along the bed and slid the hips in they went 33-40 cm into it, and lying back snapped
    // them short. From half way up (lakad.js kamaHalo, 0 until hihiga turns on) each leg goes over to lying's at higa 0
    // (higaPaa: straight down the card), its foot at lakad.js harapPaaLalim (lying's: as short as reaches HIGA_LALIM
    // under the surface), the knee scaled with it, so lying back starts from them. kamaPaa(k, sd, p): the seated leg p,
    // blended (kamaW 0: p as it is)
    const kamaW = !higa && s.hihiga && u > 0 && !side ? kamaHalo(legs.L) : 0;
    const kamaLalim = kamaW > 0 ? harapPaaLalim(legs, u, { hita: P.hita, binti: P.binti, angat: angat * L.taas, hihiga: s.hihiga, sahig: pose.sahig }) / L.taas : 0;
    const kamaPaa = (k, sd, p) => {
      if (!(kamaW > 0)) return p;
      const q = higaPaa(k, sd, 0, 'flat', 1), m = [0, 1, 2, 3].map(i => i < 3 ? [0, 1].map(j => p[i][j] + (q[i][j] - p[i][j]) * kamaW) : p[3] + (q[3] - p[3]) * kamaW);
      const oy = m[0][1], kk = kamaLalim / (m[2][1] - oy);
      return [m[0], [m[1][0], oy + (m[1][1] - oy) * kk], [m[2][0], oy + (m[2][1] - oy) * kk], m[3]];
    };
    const legPts = legOrder.map(([k, dim]) => {
      const sd = side ? 1 : (k === 'L' ? -1 : 1);
      if (higa) return [higaPaa(k, sd, h, higa.anyo, Math.min(HIGA_IKLI + (1 - HIGA_IKLI) * Math.sin(h * Math.PI / 2), paaAbot)), sd, dim, k];
      let [a1, a2] = legs[k];
      a1 += kamaHilig;
      const th = TH - (BUT ? .03 : 0);                     // a bean's legs start a little lower, inside its round bottom
      let l1 = th;
      // a floor sit (sahig: lakad.js upoSahig) seen from the front, the back or a diagonal: its own legs projected as a
      // walk's are (walkLimb), splayed as tayo stands, so the knees come up and the feet stay on the floor (never lower
      // than harapPaaLalim's sahig depth, which kilos.js's height keeps over it); on the mat (hihiga) on to lying's
      if (pose.sahig && !side) {
        const [o1, o2] = POSES.tayo.legs[k];
        return [kamaPaa(k, sd, palabas(walkLimb(hipX(k), HIP + (BUT ? .03 : 0), a1, a2, th, SH, psi), sd, o1, o1 + o2)), sd, dim, k];
      }
      // seen from the front, the thighs come toward us: short, the knees apart (a sit move: also at u 0, tayo's legs)
      if ((u > 0 || kilos) && !side) { const [buka, hita] = upoHarap(u); a1 = buka; a2 = 0; l1 = th * hita; }
      if (walk && !kilos) {                                // splayed as tayo stands; the hip swayed, the foot not
        // the road hides anything drawn below the card's ground line (a forward foot pushed down vanishes into it), so
        // in the legs the depth cue only ever lifts a point: the far foot rises, the near one keeps to the ground
        const hy = HIP + (BUT ? .03 : 0), flat = walkLimb(hipX(k), hy, a1, a2, l1, SH, psi);
        const cue = walkLimb(hipX(k), hy, a1, a2, l1, SH, psi, WALK_KALIM), [o1, o2] = POSES.tayo.legs[k];
        const [h, n, f, b] = palabas([0, 1, 2].map(i => [flat[i][0], Math.min(flat[i][1], cue[i][1])]).concat(flat[3]), sd, o1, o1 + o2);
        return [[[h[0] + sway, h[1]], [n[0] + sway * SH / (l1 + SH), n[1]], f, b], sd, dim, k];
      }
      // a diagonal sees the hips closer together (by cosP, as a walk's projection does), the leg angles as in front; on a
      // bed the front drawing's legs come up along it
      return [kamaPaa(k, sd, limbPts(diag ? hipX(k) * cosP : hipX(k), HIP + (BUT ? .03 : 0), sd, a1, a2, l1, SH)), sd, dim, k];
    });
    // lying in profile, the legs lie on the bed: moved toward the resting side (as the card rises to rest it on the
    // surface) until the lower leg's edge is on it. On a bed (hihiga) exactly: straight up or down (n, up in the world
    // as klip has it) until the lowest leg's underside (its stroke's edge, the thigh's the wider) is on the surface line,
    // higaLapad sin(roll) + angat under the drawn hips, so the legs neither sink nor float as the body lies back
    if (higa?.anyo === 'profile' && s.hihiga) {
      const m = c.getTransform(), th = h * Math.PI / 2, nx = (flip || 1) * Math.sin(th), ny = -Math.cos(th);
      const lalim = ([x, y]) => -((m.a * x + m.c * (y - HIP)) * nx + (m.b * x + m.d * (y - HIP)) * ny) / PXH;   // under the hips
      const r = [HITA_W / 2 + LLW, Math.max(HITA_W, KUPI_W) / 2 + LLW, KUPI_W / 2 + LLW];
      const ilalim = higaLapad(view) * Math.sin(th) + angat - Math.max(...legPts.flatMap(([p]) => [0, 1, 2].map(i => lalim(p[i]) + r[i])));
      const vx = -nx * ilalim * PXH, vy = -ny * ilalim * PXH, det = m.a * m.d - m.b * m.c;
      const dx = (m.d * vx - m.c * vy) / det, dy = (m.a * vy - m.b * vx) / det;
      for (const [p] of legPts) for (let i = 0; i < 3; i++) p[i] = [p[i][0] + dx, p[i][1] + dy];
    } else if (higa?.anyo === 'profile') {
      const dx = -Math.max(0, higaLapad(view) + Math.min(...legPts.flatMap(([p]) => p.slice(0, 3).map(q => q[0]))) - LEGW / 2 - LLW) * Math.sin(h * Math.PI / 2);
      if (dx) for (const [p] of legPts) for (let i = 0; i < 3; i++) p[i] = [p[i][0] + dx, p[i][1]];
    }
    const footY = Math.max(...legPts.map(([p]) => p[2][1]));
    const hem = LONG ? (side ? upoHem(footY - .035, HIP + .1) : footY - upoHem(.035, .03)) : upoHem(L.damit === 'bestida' ? -.08 : -.17, HIP + .1);   // seated, a dress ends on the lap
    const jag = (x0, x1, y) => {               // a torn hem from (x0, y) to (x1, y), drawn as part of the current path
      const n = 11;
      for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, d = i % 2 ? .016 + hash(i * 3.17 + 1) * .045 : -.004 + hash(i * 7.31 + 2) * .012; c.lineTo(x + (x1 - x0) / n * .25 * (hash(i * 1.7) - .5), y + d); }
    };
    const hemLine = (x0, x1, y) => { if (L.punit) jag(x0, x1, y); else c.quadraticCurveTo(0, y + .025, x1, y); };

    // behind everything: long hair, a ghost's hair, a veil, a backpack seen from the side
    if (klip) { c.save(); klip(); }
    if (!side && !back && (L.buhok === 'mahaba')) saUlo(() => hairBack(true));
    if (!back) behind();
    if (klip) c.restore();
    const T = LT && c.getTransform(); if (LT) c.setTransform(LT);   // a sit move's legs do not lean with the body
    for (const [p, sd, dim, k] of legPts) drawLeg(p, sd, dim, k);
    if (LT) c.setTransform(T);
    if (klip) { c.save(); klip(); }                // the rest above the surface (restored after the head)
    if (sway) c.translate(sway, 0);                // the body sways from here to the head
    // a diagonal walk's shoulder turn: a shear about the hip line, kata at the shoulders and none at the hips
    const kh = kata / (SY - HIP);
    if (kata) c.transform(1, 0, kh, 1, -kh * HIP, 0);
    // torso
    const torso = () => {
      c.beginPath();
      if (BUT) { bean(); return; }
      if (dress) {
        const flare = upoHem(L.damit === 'sotana' ? hw / 2 + .05 : L.damit === 'terno' ? .27 : L.damit === 'bestida' ? (BIL ? .25 : .29) : (BIL ? .25 : .3), hw / 2 + (LONG ? .08 : .04));
        const fx = flare * wide * (side ? .8 : diag ? .9 : 1);
        c.moveTo(-tw / 2, SY + .02); c.quadraticCurveTo(-tw / 2, SY - .02, -tw / 2 + .05, SY - .02);
        c.lineTo(tw / 2 - .05, SY - .02); c.quadraticCurveTo(tw / 2, SY - .02, tw / 2, SY + .02);
        saPaa(() => { c.lineTo(fx, hem); hemLine(fx, -fx, hem); });
        c.closePath();
      } else {
        c.moveTo(-tw / 2, SY + .03); c.quadraticCurveTo(-tw / 2, SY - .025, -tw / 2 + .06, SY - .025);
        c.lineTo(tw / 2 - .06, SY - .025); c.quadraticCurveTo(tw / 2, SY - .025, tw / 2, SY + .03);
        c.lineTo(hw / 2 + .01, HIP + .03); c.quadraticCurveTo(hw / 2, HIP + .06, hw / 2 - .04, HIP + .06);
        if (L.punit) jag(hw / 2 - .04, -hw / 2 + .04, HIP + .06); else c.lineTo(-hw / 2 + .04, HIP + .06);
        c.quadraticCurveTo(-hw / 2, HIP + .06, -hw / 2 - .01, HIP + .03);
        c.closePath();
      }
    };
    // the bean body (hugis 'butil'): one rounded oval from the shoulders to the hips, widest low; a dress makes it longer
    function bean() {
      const y0 = SY - .05, y1 = dress ? hem : HIP + .075, h = y1 - y0;
      const wt = tw * .3, wm = tw * .57;
      c.moveTo(0, y0);
      if (!dress) {
        c.bezierCurveTo(wt * 1.3, y0, wm * .93, y0 + h * .2, wm, y0 + h * .6);
        c.bezierCurveTo(wm * 1.03, y0 + h * .93, wm * .66, y1, 0, y1);
        c.bezierCurveTo(-wm * .66, y1, -wm * 1.03, y0 + h * .93, -wm, y0 + h * .6);
        c.bezierCurveTo(-wm * .93, y0 + h * .2, -wt * 1.3, y0, 0, y0);
      } else {
        const wb = upoHem(L.damit === 'sotana' ? hw / 2 + .06 : L.damit === 'terno' ? .25 : .21, hw / 2 + .07) * wide * (side ? .8 : diag ? .9 : 1);
        c.bezierCurveTo(wt * 1.25, y0, wm, y0 + h * .16, (wm + wb) / 2, y0 + h * .5);
        c.bezierCurveTo(wb, y0 + h * .82, wb, y1 - .03, wb * .86, y1);
        hemLine(wb * .86, -wb * .86, y1);
        c.bezierCurveTo(-wb, y1 - .03, -wb, y0 + h * .82, -(wm + wb) / 2, y0 + h * .5);
        c.bezierCurveTo(-wm, y0 + h * .16, -wt * 1.25, y0, 0, y0);
      }
      c.closePath();
    }
    // the far arm goes behind the torso, dimmed: L in gilid and pahilisLikod, R in pahilis (its face turns toward +x,
    // so -x is its near side). pahilis keeps R in front when it holds a prop (at full strength, so the prop shows), and
    // in front but dimmed when its hand is placed on the body (an IK arm: arms crossed, praying, a hand on the belly)
    const pahilis = view === 'pahilis', farHawak = pahilis && !!state.hawak, farSaHarap = pahilis && !farHawak && !!arms.R?.ik;
    const farArm = side || view === 'pahilisLikod' ? ['L'] : pahilis && !farHawak && !farSaHarap ? ['R'] : [];
    for (const k of farArm) drawArm(k, arms, side, .62);
    const skirted = L.ibaba === 'palda' || L.ibaba === 'tapis' || L.ibaba === 'saya';
    if (!dress && !skirted && !BUT) hipsBand();
    if (skirted && !dress) skirt();
    torso(); fs(c, L.kulay); pattern(torso); if (BUT && !dress) beanBottom(); shadow(c, torso, -tw / 2, SY - .03, tw, (dress ? hem : HIP) - SY, .14); torso(); fs(c, null, LW);
    if (L.ibaba === 'tapis' && !dress) skirt(true);
    if (L.ibaba === 'bahag') bahag();
    clothesDetail();
    over();
    if (L.apron && BIL && back) { for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * tw * .45, HIP - .06); c.lineTo(gitna, HIP - .055); c.lineWidth = .009; c.strokeStyle = shade(L.apron, -.15); c.stroke(); } for (const [a, l] of [[.5, .05], [2.6, .05], [1.3, .07], [1.8, .07]]) { c.beginPath(); c.moveTo(gitna, HIP - .055); c.lineTo(gitna + Math.cos(a) * l * .5, HIP - .055 + Math.sin(a) * l); c.lineWidth = .008; c.stroke(); } }
    else if (L.apron) { const a = () => { c.beginPath(); c.roundRect(gitna - tw * .36, SY + .1, tw * .72, (dress ? hem : HIP + .1) - SY - .1, .03); }; a(); fs(c, L.apron, LW); }
    if (L.tuwalya && !back) { const x0 = BUT ? -tw * .42 : -tw / 2; c.beginPath(); c.moveTo(x0 - .01, SY - .02); c.quadraticCurveTo(x0 + .06, SY - .05, x0 + .1, SY - .01); c.lineTo(x0 + .08, SY + .16); c.lineTo(x0 - .02, SY + .15); c.closePath(); fs(c, '#f7f4ee', LW); }
    if (!back && (s.hawak === 'sanggol' || s.hawakKaliwa === 'sanggol')) sanggol();
    // arms
    if (farSaHarap) drawArm('R', arms, side, .62);
    const nearArms = side || view === 'pahilisLikod' ? ['R'] : pahilis ? (farHawak ? ['R', 'L'] : ['L']) : ['L', 'R'];
    for (const k of nearArms) drawArm(k, arms, side, 1);
    afterArms();
    if (kata) c.transform(1, 0, -kh, 1, kh * HIP, 0);
    if (sway) c.translate(-sway, 0);               // the head does not sway
    // head
    P.gitnaUlo = toCard(uloDx, HY);              // the head's centre as drawn, in the card's local space
    saUlo(() => drawHead(view, turn, t));
    if (klip) c.restore();
    c.restore();
    // a shadow (anino 0..1): the whole card darkens toward kulayAnino, keeping its outline; at 1 a flat silhouette.
    // matangAnino (0..1): two pale eyes open in the dark head (a shadow that is alive)
    if (s.anino > 0) {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = Math.min(1, s.anino);
      c.fillStyle = s.kulayAnino || '#0c0a14'; c.fillRect(0, 0, CW, CH); c.restore();
    }
    if (s.matangAnino > 0 && !(BIL && back)) {
      c.save(); if (klip) klip(); c.setTransform(BT); if (uloDx) c.translate(uloDx, 0);
      const f = s.mukha || {}, hy = HY + (f.tango || 0) * .01, ey = hy + HR * (BIL ? .02 : .05), gap = HR * (BIL ? .32 : .4) * (1 - Math.abs(turn) * .35);
      const fx = turn * HR * .42, xs = side ? [fx + HR * .22] : [fx - gap, fx + gap];
      c.translate(0, hy); c.rotate(f.tilt || 0); c.translate(0, -hy);
      const open = Math.min(1, s.matangAnino), core = BIL && s.kulayMata ? shade(s.kulayMata, .55) : '#f4f8ff';
      for (const x of xs) {
        c.globalAlpha = open * .55; ell(c, x, ey, HR * .3, HR * .3 * open); c.fillStyle = s.kulayMata || '#cfe3ff'; c.fill();
        c.globalAlpha = open; ell(c, x, ey, HR * .16, HR * .19 * open); c.fillStyle = core; c.fill();
      }
      c.restore();
    }
    tex.needsUpdate = true;

    // ----- parts, using the closure's state -----
    function drawLeg(p, sd, dim, k) {
      const pants = L.ibaba === 'pantalon', shorts = L.ibaba === 'shorts', rolyo = L.ibaba === 'rolyo';
      const cloth = LONG ? L.kulay : L.ibaba === 'saya' && !dress ? L.kulayIbaba : null;   // under a long skirt the legs are cloth
      const legCol = pants ? L.kulayIbaba : cloth || skin;
      const tone = col => dim < 1 ? shade(col, -.22) : col;
      const lw = BIL && (pants || cloth) ? LEGW * 1.4 : LEGW;
      c.lineCap = 'round'; c.lineJoin = 'round';
      const path = () => { c.beginPath(); c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...p[2]); };
      path(); c.lineWidth = lw + LLW * 2; c.strokeStyle = INK; c.stroke();
      path(); c.lineWidth = lw; c.strokeStyle = tone(legCol); c.stroke();
      if (shorts && !dress) {   // shorts down to just above the knee
        const kx = p[0][0] + (p[1][0] - p[0][0]) * .85, ky = p[0][1] + (p[1][1] - p[0][1]) * .85;
        const w = LEGW * (BIL ? 1.8 : 1.32);
        c.beginPath(); c.moveTo(...p[0]); c.lineTo(kx, ky); c.lineWidth = w + LLW * 2; c.strokeStyle = INK; c.lineCap = 'butt'; c.stroke();
        c.lineWidth = w; c.strokeStyle = tone(L.kulayIbaba); c.stroke(); c.lineCap = 'round';
      }
      if (rolyo && !dress) {    // trousers rolled to mid-shin, a lighter cuff
        const m = [p[1][0] + (p[2][0] - p[1][0]) * .52, p[1][1] + (p[2][1] - p[1][1]) * .52];
        const w = LEGW * (BIL ? 1.5 : 1.25);
        c.beginPath(); c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...m); c.lineCap = 'butt'; c.lineJoin = 'round';
        c.lineWidth = w + LLW * 2; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = tone(L.kulayIbaba); c.stroke();
        const dx = p[2][0] - p[1][0], dy = p[2][1] - p[1][1], l = Math.hypot(dx, dy) || 1;
        c.beginPath(); c.moveTo(m[0] - dx / l * .028, m[1] - dy / l * .028); c.lineTo(...m);
        c.lineWidth = w * 1.25 + LLW * 2; c.strokeStyle = INK; c.stroke(); c.lineWidth = w * 1.25; c.strokeStyle = tone(shade(L.kulayIbaba, .22)); c.stroke();
        c.lineCap = 'round';
      }
      // foot: slipper or shoe
      const [fx, fy] = p[2]; const fwd = side ? 1 : diag ? .7 + sd * .1 : sd * .35;
      if (BIL) {                // small, dark and rounded
        const fl = side ? .05 : diag ? .043 : .035, fw = .02;
        if (L.sapatos) { ell(c, fx + fwd * .02, fy + .008, fl, fw); fs(c, tone(L.kulaySapatos || '#2e2933'), LLW); ell(c, fx + fwd * .028, fy + .001, fl * .35, fw * .3); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill(); }
        else if (L.yapak) { ell(c, fx + fwd * .018, fy + .007, fl * .9, fw * .85); fs(c, tone(skin), LLW); }
        else {
          ell(c, fx + fwd * .02, fy + .014, fl * 1.08, fw * .55); fs(c, tone(L.tsinelas || '#3b3846'), LLW);   // sole
          ell(c, fx + fwd * .016, fy + .004, fl * .8, fw * .72); fs(c, tone(skin), LLW);                        // foot
          c.beginPath(); c.moveTo(fx + fwd * .03 - .011, fy - .002); c.lineTo(fx + fwd * .018, fy + .01); c.lineTo(fx + fwd * .03 + .011, fy - .002);
          c.lineWidth = .008; c.strokeStyle = tone(L.tsinelas || '#3b3846'); c.stroke();
        }
        return;
      }
      const fl = side ? .075 : diag ? .063 : .05;
      if (L.sapatos) { ell(c, fx + fwd * .025, fy + .012, fl, .028); fs(c, tone(L.kulaySapatos || '#3a3036'), LW); }
      else if (L.yapak) { ell(c, fx + fwd * .022, fy + .01, fl * .95, .02); fs(c, tone(skin), LW); }
      else {
        ell(c, fx + fwd * .025, fy + .02, fl * 1.08, .016); fs(c, tone(L.tsinelas || '#3d8fd1'), LW);       // sole
        ell(c, fx + fwd * .02, fy + .006, fl * .9, .02); fs(c, tone(skin), LW);                              // foot
        c.beginPath(); c.moveTo(fx + fwd * .045 - .015, fy - .002); c.lineTo(fx + fwd * .02, fy + .014); c.lineTo(fx + fwd * .045 + .015, fy - .002);
        c.lineWidth = .009; c.strokeStyle = tone(L.tsinelas || '#3d8fd1'); c.stroke();
      }
    }
    function bahag() {
      // the loincloth: a woven band round the hips and a flap hanging in front (and one behind in side view)
      const col = L.kulayIbaba, fx = side ? .03 : gitna;
      const band = () => { c.beginPath(); c.roundRect(-hw / 2 - .012, HIP - .035, hw + .024, .07, .02); };
      band(); fs(c, col); stripes(band, col, HIP - .035, .07); band(); fs(c, null, LW);
      const flap = (x, w, l) => () => { c.beginPath(); c.moveTo(x - w / 2, HIP + .02); c.lineTo(x + w / 2, HIP + .02); c.lineTo(x + w / 2 * 1.05, HIP + l); c.lineTo(x - w / 2 * 1.05, HIP + l); c.closePath(); };
      if (side) { const b = flap(BIL ? -.05 : -.09, BIL ? .06 : .07, .2); b(); fs(c, shade(col, -.15), LW); }
      const f = flap(BIL && side ? .045 : fx + (side ? .05 : 0), side ? (BIL ? .06 : .07) : .1, .24); f(); fs(c, col); stripes(f, col, HIP + .02, .22, true); f(); fs(c, null, LW);
    }
    // woven Ifugao bands: red, black and white stripes
    function stripes(path, col, y0, h, vertical) {
      c.save(); path(); c.clip();
      const W = '#f3ead8', R = '#b23a2e';
      if (vertical) { c.fillStyle = W; c.fillRect(-.02, y0, .006, h); c.fillRect(.014, y0, .006, h); c.fillStyle = R; c.fillRect(-.006, y0, .012, h); }
      else { c.fillStyle = W; c.fillRect(-1, y0 + h * .25, 2, h * .12); c.fillStyle = R; c.fillRect(-1, y0 + h * .55, 2, h * .2); }
      c.restore();
    }
    function hipsBand() {
      if (L.ibaba !== 'pantalon' && L.ibaba !== 'shorts' && L.ibaba !== 'rolyo') return;
      const b = () => { c.beginPath(); c.roundRect(-hw / 2 - .012, HIP - .03, hw + .024, .1, .035); };
      b(); fs(c, L.kulayIbaba, LW);
    }
    // the bean's lower part in the trousers' colour, with a waist line
    function beanBottom() {
      if (L.ibaba !== 'pantalon' && L.ibaba !== 'shorts' && L.ibaba !== 'rolyo') return;
      c.save(); torso(); c.clip(); c.fillStyle = L.kulayIbaba; c.fillRect(-1, HIP - .005, 2, .3);
      c.beginPath(); c.moveTo(-1, HIP - .005); c.lineTo(1, HIP - .005); c.lineWidth = LW * .8; c.strokeStyle = INK; c.stroke(); c.restore();
    }
    function skirt(front) {
      if (L.ibaba === 'tapis') {
        // the tapis: a woven wrap from the waist to below the knee; drawn after the torso so it covers the blouse's hem
        if (!front) return;
        const len = upoHem(.3, .16), fl = side ? .03 : .045;
        const sk = () => { c.beginPath(); c.moveTo(-hw / 2 - .01, HIP - .07); c.lineTo(hw / 2 + .01, HIP - .07); saPaa(() => { c.lineTo(hw / 2 + fl, HIP + len); c.quadraticCurveTo(0, HIP + len + .012, -hw / 2 - fl, HIP + len); }); c.closePath(); };
        sk(); fs(c, L.kulayIbaba);
        c.save(); sk(); c.clip();
        const W = '#f3ead8', K = '#1d1820', Y = '#ecbd52';
        for (const [y, h, col] of [[.0, .02, K], [.035, .008, W], [.11, .03, K], [.12, .01, Y], [.19, .006, W], [.205, .02, K], [.255, .01, W]]) { c.fillStyle = col; c.fillRect(-1, HIP - .05 + y * (len + .05) / .3, 2, h); }
        c.fillStyle = W; for (let x = -.2; x < .2; x += .04) { c.beginPath(); const y = HIP + .02; c.moveTo(x, y - .012); c.lineTo(x + .012, y); c.lineTo(x, y + .012); c.lineTo(x - .012, y); c.closePath(); c.fill(); }
        c.restore();
        shadow(c, sk, -hw / 2, HIP, hw, len, .12); sk(); fs(c, null, LW);
        return;
      }
      if (L.ibaba === 'saya') {     // a long skirt to the ankles (disenyoIbaba 'patadyong': a checked patadyong)
        const bot = side ? upoHem(footY - .03, HIP + .12) : footY - .03, fl = side ? .06 : .085, sp = side ? 1 : upoHem(1, 1.15);
        const sk = () => { c.beginPath(); c.moveTo(-hw / 2 - .006, HIP - .05); c.lineTo(hw / 2 + .006, HIP - .05); saPaa(() => { c.lineTo((hw / 2 + fl) * sp, bot); hemLine((hw / 2 + fl) * sp, -(hw / 2 + fl) * sp, bot); }); c.closePath(); };
        sk(); fs(c, L.kulayIbaba); skirtPattern(sk, HIP - .05, bot); shadow(c, sk, -hw / 2, HIP, hw, bot - HIP, .12); sk(); fs(c, null, LW);
        return;
      }
      // seated, the plain skirt's hem comes up to the lap and hangs level under the hips, like the dress's and the saya's
      const bot = upoHem(HIP + .17, HIP + .1), fl = upoHem(.07, .04);
      const sk = () => { c.beginPath(); c.moveTo(-hw / 2, HIP - .02); c.lineTo(hw / 2, HIP - .02); saPaa(() => { c.lineTo(hw / 2 + fl, bot); if (L.punit) jag(hw / 2 + fl, -hw / 2 - fl, bot); else c.quadraticCurveTo(0, bot + .02, -hw / 2 - fl, bot); }); c.closePath(); };
      sk(); fs(c, L.kulayIbaba); skirtPattern(sk, HIP - .02, bot + .02); shadow(c, sk, -hw / 2, HIP, hw, bot - HIP + .03, .12); sk(); fs(c, null, LW);
    }
    // a skirt's own pattern (disenyoIbaba): guhit stripes, patadyong (a woven check), bulaklak, tuldok
    function skirtPattern(path, y0, y1) {
      const d = L.disenyoIbaba; if (!d) return;
      const col = L.kulayIbaba;
      c.save(); path(); c.clip();
      if (d === 'guhit') { c.fillStyle = shade(col, .32); for (let y = y0 + .03; y < y1; y += .06) c.fillRect(-1, y, 2, .022); }
      else if (d === 'patadyong') {
        c.fillStyle = shade(col, -.28); c.globalAlpha = .55;
        for (let y = y0 + .02; y < y1; y += .075) c.fillRect(-1, y, 2, .03);
        for (let x = -.3; x < .3; x += .075) c.fillRect(x, y0, .03, y1 - y0 + .1);
        c.globalAlpha = .8; c.fillStyle = shade(col, .45);
        for (let y = y0 + .06; y < y1; y += .075) c.fillRect(-1, y, 2, .007);
        for (let x = -.26; x < .3; x += .075) c.fillRect(x, y0, .007, y1 - y0 + .1);
        c.globalAlpha = 1;
      } else if (d === 'bulaklak') {
        for (let i = 0; i < 22; i++) { const x = (hash(i * 1.3 + 4) - .5) * .5, y = y0 + hash(i * 2.1 + 9) * (y1 - y0); c.fillStyle = i % 2 ? shade(col, .55) : '#f6d65a'; for (let a = 0; a < 5; a++) { ell(c, x + Math.cos(a * TAU / 5) * .012, y + Math.sin(a * TAU / 5) * .012, .01, .01); c.fill(); } }
      } else if (d === 'tuldok') { c.fillStyle = shade(col, .55); for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) { ell(c, -.3 + i * .075 + (j % 2) * .037, y0 + .02 + j * .05, .011, .011); c.fill(); } }
      c.restore();
    }
    function pattern(path) {
      const d = L.disenyo; if (!d) return;
      c.save(); path(); c.clip();
      if (d === 'guhit') { c.fillStyle = shade(L.kulay, .35); for (let y = SY; y < hem + .1; y += .06) c.fillRect(-.4, y, .8, .025); }
      else if (d === 'bulaklak') {
        const hsh = k => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
        for (let i = 0; i < 26; i++) {
          const x = (hsh(i) - .5) * .44, y = SY + hsh(i + 50) * ((dress ? hem : HIP) - SY + .05);
          c.fillStyle = i % 2 ? shade(L.kulay, .55) : '#f6d65a';
          for (let a = 0; a < 5; a++) { ell(c, x + Math.cos(a * TAU / 5) * .013, y + Math.sin(a * TAU / 5) * .013, .011, .011); c.fill(); }
          ell(c, x, y, .007, .007); c.fillStyle = '#fff6d6'; c.fill();
        }
      } else if (d === 'habi' || d === 'habiPuti') {
        const top = SY - .03, bot = dress ? hem : HIP + .06, W = '#f3ead8', R = '#b23a2e', Y = '#ecbd52';
        const bands = d === 'habi' ? [[.08, .02, R], [.105, .006, W], [.16, .014, Y], [.2, .02, R], [.225, .006, W]] : [[.5, .03, '#8a5a3a'], [.54, .01, R], [.58, .03, '#8a5a3a']];
        for (const [y, h, col] of bands) { c.fillStyle = col; c.fillRect(-1, top + y * (bot - top) / .3, 2, h); }
      } else if (d === 'camo') {          // a soldier's camouflage: blobs in three greens and a brown over the base colour
        const hsh = k => { const v = Math.sin(k * 91.7 + 17.3) * 43758.5453; return v - Math.floor(v); };
        const cols = [shade(L.kulay, -.32), shade(L.kulay, .22), '#5a4a32', shade(L.kulay, -.15)];
        for (let i = 0; i < 34; i++) {
          const x = (hsh(i) - .5) * .5, y = SY - .03 + hsh(i + 40) * ((dress ? hem : HIP + .06) - SY + .05);
          ell(c, x, y, .03 + hsh(i + 80) * .035, .016 + hsh(i + 120) * .018, hsh(i + 160) * 3); c.fillStyle = cols[i % 4]; c.fill();
        }
      } else if (d === 'tsaleko') {       // a site engineer's safety vest over the shirt: orange panels, silver reflective bands
        const bot = dress ? hem : HIP + .06, open = side ? 0 : .045;
        if (gitna && !back) c.translate(gitna, 0);       // (the clip is already set; restored below)
        c.fillStyle = '#f07a1f';
        if (side) c.fillRect(-.4, SY - .04, .8, bot - SY + .05);
        else { c.fillRect(-.4, SY - .04, .4 - open, bot - SY + .05); c.fillRect(open, SY - .04, .4 - open, bot - SY + .05); }
        c.fillStyle = '#e8eef2';
        for (const y of [SY + .17, SY + .25]) { if (side) c.fillRect(-.4, y, .8, .028); else { c.fillRect(-.4, y, .4 - open, .028); c.fillRect(open, y, .4 - open, .028); } }
        if (!side) { c.fillRect(-.09, SY - .04, .028, .2); c.fillRect(.062, SY - .04, .028, .2); }
      } else if (d === 'banda') {         // reflective bands across a work shirt: silver with a thin dark edge
        for (const y of [SY + .15, SY + .23]) { c.fillStyle = '#5d5a62'; c.fillRect(-.4, y - .004, .8, .034); c.fillStyle = '#e8eef2'; c.fillRect(-.4, y, .8, .026); }
      } else if (d === 'tuldok') { c.fillStyle = shade(L.kulay, .5); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { ell(c, -.2 + i * .08 + (j % 2) * .04, SY + j * .05, .012, .012); c.fill(); } }
      else if (d === 'numero' && !side && !back) {
        c.font = `900 ${.11}px Cap, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = shade(L.kulay, .7);
        const txt = L.numero ?? '23';
        c.save(); c.scale(1, 1);
        if (view === 'pahilis') {      // the far half turns away: the number narrows toward it, its near edge kept (as saHarap)
          const m = c.measureText(txt).width / 2, k = (1 + DIAG_PISIL) / 2;
          c.translate(gitna - m * (1 - k), 0); c.scale(k, 1); sulatTuwid(txt, 0, SY + .14);
        } else sulatTuwid(txt, gitna, SY + .14);
        c.restore();
      }
      c.restore();
    }
    function clothesDetail() {
      if (back) return;
      c.lineWidth = LW * .8; c.strokeStyle = INK;
      if (L.damit === 'polo' || L.damit === 'barong' || L.damit === 'uniporme') {        // collar and buttons
        const cx = side ? .04 : gitna, X = u => side ? cx + u : saHarap(u);
        c.beginPath(); c.moveTo(X(-.06), SY - .02); c.lineTo(cx, SY + .05); c.lineTo(X(.06), SY - .02); c.stroke();
        for (let i = 0; i < 3; i++) { ell(c, cx, SY + .09 + i * .06, .007, .007); fs(c, INK); }
        if (L.damit === 'barong') { c.strokeStyle = shade(L.kulay, -.18); c.lineWidth = .006; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(X(i * .025), SY + .05); c.lineTo(X(i * .03), HIP - .02); c.stroke(); } }
        if (L.damit === 'uniporme' && !BUT) { c.strokeStyle = shade(L.kulay, -.25); c.lineWidth = .005; c.beginPath(); c.moveTo(X(-.045), SY + .05); c.lineTo(X(-.045), HIP + .04); c.moveTo(X(.045), SY + .05); c.lineTo(X(.045), HIP + .04); c.stroke(); }   // pressed creases
      } else if (L.damit === 'blusa') { c.beginPath(); c.arc(side ? .03 : gitna, SY - .02, .05, .3, Math.PI - .3); c.stroke(); }
      else if (L.damit === 'wala') { const X = saHarap; c.strokeStyle = 'rgba(60,30,20,.45)'; c.lineWidth = .005; c.beginPath(); c.moveTo(X(-.07), SY + .12); c.quadraticCurveTo(X(-.035), SY + .14, X(-.005), SY + .12); c.moveTo(X(.005), SY + .12); c.quadraticCurveTo(X(.035), SY + .14, X(.07), SY + .12); c.stroke(); ell(c, side ? .05 : gitna, HIP - .07, .006, .008); c.fillStyle = 'rgba(60,30,20,.5)'; c.fill(); }
      else if (L.damit === 'jacket') { c.beginPath(); c.moveTo(side ? .05 : gitna, SY); c.lineTo(side ? .05 : gitna, HIP + .05); c.stroke(); }
      else if (L.damit === 'sando') {
        if (!BUT) { c.fillStyle = skin; c.beginPath(); c.moveTo(-tw / 2 + .02, SY - .025); c.quadraticCurveTo(-tw / 2 + .035, SY + .07, -tw / 2 - .002, SY + .1); c.lineTo(-tw / 2 - .002, SY - .025); c.fill(); c.beginPath(); c.moveTo(tw / 2 - .02, SY - .025); c.quadraticCurveTo(tw / 2 - .035, SY + .07, tw / 2 + .002, SY + .1); c.lineTo(tw / 2 + .002, SY - .025); c.fill(); }
        c.beginPath(); c.arc(gitna, SY - .03, .06, .2, Math.PI - .2); c.fillStyle = skin; c.fill(); c.stroke();
      }
      else if (L.damit === 'kamisa') {     // camisa de chino: a band collar, a button placket down the front
        const cx = side ? .05 : gitna;
        c.beginPath(); c.arc(cx, SY - .035, .05, .3, Math.PI - .3); c.stroke();
        c.beginPath(); c.roundRect(cx - .013, SY + .01, .026, (dress ? .2 : HIP + .05 - SY - .01), .006); fs(c, shade(L.kulay, .25), LW * .55);
        for (let i = 0; i < 4; i++) { ell(c, cx, SY + .045 + i * .065, .0065, .0065); fs(c, shade(L.kulay, -.45)); }
      } else if (L.damit === 'baro') {     // the old-time blouse: a wide round neck with small embroidered flowers
        const cx = side ? .04 : gitna;
        c.beginPath(); c.arc(cx, SY - .04, .075, .25, Math.PI - .25); c.stroke();
        for (let i = 0; i < 7; i++) { const a = .35 + i * (Math.PI - .7) / 6; ell(c, cx + Math.cos(a) * .088, SY - .04 + Math.sin(a) * .088, .008, .008); c.fillStyle = i % 2 ? '#d9577a' : '#7fb06a'; c.fill(); }
      } else if (L.damit === 'sotana') {   // the cassock: a column of buttons; a priest's white collar tab, a nun's white collar
        const cx = side ? .05 : gitna;
        for (let y = SY + .04; y < Math.min(hem - .06, HIP + .25); y += .04) { ell(c, cx, y, .006, .006); c.fillStyle = shade(L.kulay, .3); c.fill(); }
        if (L.sombrero === 'belo') { c.beginPath(); c.moveTo(cx - .085, SY - .025); c.quadraticCurveTo(cx, SY + .09, cx + .085, SY - .025); c.closePath(); fs(c, '#f6f4ee', LW * .6); }
        else { c.beginPath(); c.roundRect(cx - .014, SY - .005, .028, .03, .005); fs(c, '#f6f4ee', LW * .5); }
      } else if (L.damit === 'terno') {    // the gown: a sash of the same cloth, a brooch
        c.beginPath(); c.arc(side ? .03 : gitna, SY - .035, .06, .3, Math.PI - .3); c.stroke();
        ell(c, side ? .05 : gitna, HIP - .02, .016, .012); fs(c, '#ecbd52', LW * .5);
      } else if (L.damit === 'coat') { /* the coat goes on in over() */ }
      else { c.beginPath(); c.arc(side ? .03 : gitna, SY - .03, .045, .25, Math.PI - .25); c.stroke(); }
    }
    // over the clothes: a coat, a vest, beads, a stethoscope, a tie or a bow, a name pin, a badge, printed letters,
    // a neckerchief, a backpack's straps
    function over() {
      if (L.damit === 'coat') coat();
      if (L.tsaleko) vest();
      if (L.kwintas && !back) beads();
      if (L.istetoskopyo && !back) steth();
      if (L.kurbata && !back) tie();
      if (L.laso && !back) bow();
      if (!back && L.damit === 'uniporme' && L.pin !== false) namePin();
      if (L.tsapa && !back) badge();
      if (L.sulat) printed();
      if (L.panyoLeeg && !back) neckerchief();
      if (L.bag) bagFront();
      if (L.santa) santaTrim();
    }
    // 2026-12-17: Santa's suit: a black belt with a gold buckle, white fur down the front and round the hem
    function santaTrim() {
      const fur = '#f7f4ee';
      c.save(); torso(); c.clip();
      c.fillStyle = fur; c.fillRect(-1, HIP + .02, 2, .06);
      if (!back) { if (side) c.fillRect(.045, SY - .04, .035, HIP - SY + .12); else c.fillRect(gitna - .02, SY - .04, .04, HIP - SY + .12); }
      c.fillStyle = '#1d1a20'; c.fillRect(-1, HIP - .055, 2, .055);
      c.restore(); torso(); fs(c, null, LW);
      if (!back) { const bx = side ? .06 : gitna; c.beginPath(); c.roundRect(bx - .032, HIP - .062, .064, .07, .01); c.lineWidth = .011; c.strokeStyle = '#ecbd52'; c.stroke(); }
    }
    function coat() {
      const h = upoHem(HIP + .16, HIP + .08);
      const shape = () => { c.beginPath(); c.moveTo(-tw / 2 - .006, SY + .03); c.quadraticCurveTo(-tw / 2 - .006, SY - .027, -tw / 2 + .06, SY - .027); c.lineTo(tw / 2 - .06, SY - .027); c.quadraticCurveTo(tw / 2 + .006, SY - .027, tw / 2 + .006, SY + .03); c.lineTo(hw / 2 + .04, h); c.lineTo(-hw / 2 - .04, h); c.closePath(); };
      if (BUT) { c.save(); torso(); c.clip(); c.fillStyle = COAT; c.fillRect(-1, -2, 2, 3); c.restore(); torso(); fs(c, null, LW); }
      else { shape(); fs(c, COAT); shadow(c, shape, -tw / 2, SY, tw, h - SY, .12); shape(); fs(c, null, LW); }
      c.lineWidth = LW * .6; c.strokeStyle = INK;
      if (back) { c.beginPath(); c.moveTo(gitna, SY + .05); c.lineTo(gitna, h); c.stroke(); return; }
      const cx = side ? .05 : gitna;
      if (!side) {
        const v = () => { c.beginPath(); c.moveTo(cx - .06, SY - .028); c.lineTo(cx + .06, SY - .028); c.lineTo(cx + .008, SY + .17); c.lineTo(cx - .008, SY + .17); c.closePath(); };
        v(); fs(c, L.kulay); v(); fs(c, null, LW * .6);
        c.beginPath(); c.moveTo(cx - .06, SY - .02); c.lineTo(cx - .03, SY + .06); c.lineTo(cx - .008, SY + .17); c.moveTo(cx + .06, SY - .02); c.lineTo(cx + .03, SY + .06); c.lineTo(cx + .008, SY + .17); c.stroke();
        c.beginPath(); c.moveTo(cx, SY + .17); c.lineTo(cx, BUT ? HIP + .06 : h); c.stroke();
        for (let i = 0; i < 2; i++) { ell(c, cx + .012, SY + .21 + i * .06, .006, .006); fs(c, '#c9c9c4', LW * .4); }
        const px = saHarap(-tw * .27), py = SY + .1; c.beginPath(); c.rect(px - .028, py, .056, .045); c.stroke();      // a breast pocket with a pen
        c.beginPath(); c.roundRect(px + .008, py - .022, .009, .04, .003); fs(c, '#2f6db3', LW * .4);
        if (!BUT) for (const sx of [-1, 1]) { const x = saHarap(sx * tw * .28); pisil(x, () => { c.beginPath(); c.rect(x - .03, HIP + .02, .06, .05); c.stroke(); }); }
      } else { c.beginPath(); c.moveTo(cx + .02, SY); c.lineTo(cx + .03, SY + .08); c.lineTo(cx + .035, h); c.stroke(); }
    }
    function vest() {
      const col = L.tsaleko, o = .042;
      c.save(); torso(); c.clip(); c.fillStyle = col;
      if (back) c.fillRect(-1, SY - .1, 2, 1);
      else if (side) c.fillRect(-1, SY - .1, 1.065, 1);
      else for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(saHarap(sx * 1), SY - .1); c.lineTo(saHarap(sx * (o + .03)), SY - .1); c.lineTo(saHarap(sx * o), SY + .1); c.lineTo(saHarap(sx * o), 1); c.lineTo(saHarap(sx * 1), 1); c.closePath(); c.fill(); }
      c.restore();
      shadow(c, torso, -tw / 2, SY - .03, tw, (dress ? hem : HIP) - SY, .1);
      c.lineWidth = LW * .7; c.strokeStyle = INK;
      if (!back && !side) { const X = saHarap; c.beginPath(); c.moveTo(X(-o - .03), SY - .03); c.lineTo(X(-o), SY + .1); c.lineTo(X(-o), HIP + .06); c.moveTo(X(o + .03), SY - .03); c.lineTo(X(o), SY + .1); c.lineTo(X(o), HIP + .06); c.stroke(); for (let i = 0; i < 3; i++) { ell(c, X(-o - .014), SY + .14 + i * .055, .006, .006); fs(c, shade(col, .35)); } }
      if (side) { c.beginPath(); c.moveTo(.065, SY - .02); c.lineTo(.065, HIP + .06); c.stroke(); }
      torso(); fs(c, null, LW);
    }
    function beads() {
      const col = L.kwintas, n = 15, cx = side ? .04 : gitna, w = side ? .05 : tw * .3;
      for (let i = 0; i < n; i++) { const a = Math.PI * (.1 + .8 * i / (n - 1)); ell(c, side ? cx - Math.cos(a) * w : saHarap(-Math.cos(a) * w), SY + .005 + Math.sin(a) * .085, .0095, .0095); fs(c, i % 3 === 1 ? shade(col, .45) : col, LW * .4); }
      if (lum(col) < .6) { c.beginPath(); c.moveTo(cx - .012, SY + .1); c.lineTo(cx + .012, SY + .1); c.lineTo(cx, SY + .14); c.closePath(); fs(c, '#efe4c6', LW * .5); }   // an amulet
    }
    function steth() {
      const tube = (a, b, e) => { c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...b, ...e); c.lineCap = 'round'; c.lineWidth = .009 + LW * 1.1; c.strokeStyle = INK; c.stroke(); c.lineWidth = .009; c.strokeStyle = '#4a5060'; c.stroke(); };
      if (side) { tube([.0, SY - .02], [.07, SY + .1], [.06, SY + .2]); ell(c, .06, SY + .215, .018, .018); fs(c, '#cfd5dc', LW * .7); return; }
      const X = saHarap;
      tube([X(-.07), SY - .02], [X(-.085), SY + .12], [X(-.032), SY + .19]); tube([X(.07), SY - .02], [X(.085), SY + .1], [X(.055), SY + .15]);
      ell(c, X(-.032), SY + .205, .02, .02); fs(c, '#cfd5dc', LW * .7);
    }
    function tie() {
      const cx = side ? .055 : gitna, col = L.kurbata;
      c.beginPath(); c.moveTo(cx - .02, SY - .005); c.lineTo(cx + .02, SY - .005); c.lineTo(cx + .013, SY + .025); c.lineTo(cx - .013, SY + .025); c.closePath(); fs(c, shade(col, -.15), LW * .6);
      c.beginPath(); c.moveTo(cx - .011, SY + .025); c.lineTo(cx + .011, SY + .025); c.lineTo(cx + .024, SY + .18); c.lineTo(cx, SY + .205); c.lineTo(cx - .024, SY + .18); c.closePath(); fs(c, col, LW * .6);
    }
    function bow() {
      const cx = side ? .05 : gitna, y = SY + .03, col = L.laso;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(cx, y); c.lineTo(cx + sx * .045, y - .022); c.lineTo(cx + sx * .045, y + .022); c.closePath(); fs(c, col, LW * .55); }
      ell(c, cx, y, .011, .011); fs(c, shade(col, -.15), LW * .5);
    }
    function namePin() {
      const x = side ? .06 : saHarap(tw * .22), y = SY + .11;
      pisil(x, () => { c.beginPath(); c.roundRect(x - .03, y - .011, .06, .022, .004); fs(c, '#f7f5ec', LW * .45);
        c.fillStyle = '#2f4a7a'; c.fillRect(x - .02, y - .003, .04, .006); });
    }
    function badge() {
      const b = L.tsapa;
      if (typeof b === 'object') {        // a round badge with a letter
        const x = side ? .055 : saHarap(BUT ? 0 : -tw * .2), y = SY + (BUT ? .15 : .11), r = BUT ? .048 : .034;
        ell(c, x, y, r, r); fs(c, b.kulay || '#ffffff', LW * .7);
        c.font = `900 ${r * 1.4}px Cap, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = b.tinta || shade(L.kulay, -.12);
        sulatTuwid(b.text ?? 'K', x, y + r * .07);
        return;
      }
      const x = side ? .06 : saHarap(-tw * .2), y = SY + .1;      // a police badge: a small gold shield
      c.beginPath(); c.moveTo(x - .022, y - .02); c.lineTo(x + .022, y - .02); c.lineTo(x + .022, y + .006); c.quadraticCurveTo(x + .02, y + .024, x, y + .032); c.quadraticCurveTo(x - .02, y + .024, x - .022, y + .006); c.closePath(); fs(c, '#e2b84a', LW * .5);
      ell(c, x, y + .002, .008, .008); c.fillStyle = '#a8822a'; c.fill();
    }
    function printed() {
      const txt = L.sulat, col = L.kulaySulat || '#f6efd8';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.strokeStyle = INK;
      if (back) { let sz = Math.min(.075, (tw * .85) / (txt.length * .62)); c.font = `900 ${sz}px Cap, sans-serif`; if (BIL) { const w = c.measureText(txt).width; if (w > tw * .6) { sz *= tw * .6 / w; c.font = `900 ${sz}px Cap, sans-serif`; } } c.lineWidth = sz * .18; sulatTuwid(txt, gitna, SY + .13, true); }
      else if (!side) { const sz = .026, x = saHarap(tw * .23); c.font = `900 ${sz}px Cap, sans-serif`; pisil(x, () => sulatTuwid(txt, x, SY + .1)); }
    }
    // text that reads the right way round in a mirrored diagonal (flip -1); in every other view drawn as it always was
    function sulatTuwid(txt, x, y, stroke) {
      if (diag && (flip || 1) < 0) { c.save(); c.translate(x, y); c.scale(-1, 1); if (stroke) c.strokeText(txt, 0, 0); c.fillText(txt, 0, 0); c.restore(); return; }
      if (stroke) c.strokeText(txt, x, y);
      c.fillText(txt, x, y);
    }
    function neckerchief() {
      const col = L.panyoLeeg, cx = side ? .06 : gitna, y = SY + .02;
      if (side) { c.beginPath(); c.moveTo(cx - .05, y - .03); c.lineTo(cx + .045, y - .02); c.lineTo(cx + .025, y + .07); c.closePath(); fs(c, col, LW * .8); return; }
      c.beginPath(); c.moveTo(cx - .08, y - .035); c.quadraticCurveTo(cx, y - .01, cx + .08, y - .035); c.lineTo(cx, y + .085); c.closePath(); fs(c, col, LW * .8);
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(cx + sx * .006, y + .012); c.lineTo(cx + sx * .042, y + .065); c.lineTo(cx + sx * .02, y + .072); c.closePath(); fs(c, shade(col, -.1), LW * .6); }
      ell(c, cx, y + .012, .019, .015); fs(c, shade(col, -.15), LW * .7);
    }
    function pack() {                     // the backpack behind, seen from the side (pahilis: peeking out behind)
      const col = L.bag, o = diag ? .065 : 0;
      c.beginPath(); c.roundRect(-tw / 2 - .12 + o, SY + .01, .15, HIP - SY + .02, .045); fs(c, col, LW);
      c.beginPath(); c.roundRect(-tw / 2 - .135 + o, SY + .14, .07, .12, .025); fs(c, shade(col, -.12), LW * .8);
    }
    function bagFront() {
      const col = L.bag;
      if (back) {
        const bk = () => { c.beginPath(); c.roundRect(gitna - tw * .36, SY + .02, tw * .72, (HIP - SY) * .86, .045); };
        bk(); fs(c, col); shadow(c, bk, gitna - tw * .36, SY, tw * .72, HIP - SY, .12); bk(); fs(c, null, LW);
        c.beginPath(); c.roundRect(gitna - tw * .26, SY + .15, tw * .52, (HIP - SY) * .4, .03); fs(c, shade(col, -.1), LW * .8);
        c.beginPath(); c.arc(gitna, SY + .02, .035, Math.PI, 0); c.lineWidth = .012; c.strokeStyle = INK; c.stroke();
        return;
      }
      if (side) { c.beginPath(); c.moveTo(-.015, SY - .015); c.quadraticCurveTo(.035, SY + .13, -.07, HIP - .03); c.lineCap = 'round'; c.lineWidth = .024 + LW * 1.2; c.strokeStyle = INK; c.stroke(); c.lineWidth = .024; c.strokeStyle = shade(col, -.1); c.stroke(); return; }
      for (const sx of [-1, 1]) { const x = saHarap(sx * tw * .3); pisil(x, () => { c.beginPath(); c.roundRect(x - .013, SY - .02, .026, .25, .01); fs(c, shade(col, -.1), LW * .6); c.beginPath(); c.rect(x - .016, SY + .15, .032, .018); fs(c, '#c9c9c4', LW * .4); }); }
    }
    // behind the body: a ghost's hair, a veil, a backpack (side view)
    function behind() {
      if (L.buhok === 'gusot') saUlo(() => gusotMass(side ? -HR * .4 : 0, side ? .8 : 1));
      if (L.sombrero === 'belo') saUlo(veilBack);
      if ((side || diag) && L.bag) pack();
    }
    // the terno's butterfly sleeves stand up over the shoulders
    function afterArms() {
      if (L.damit !== 'terno') return;
      for (const sd of side ? [0] : [-1, 1]) {
        const x = side ? 0 : sd * (tw / 2 - .02), s2 = side ? 1 : sd;
        const pf = () => { c.beginPath(); c.moveTo(x - s2 * .055, SY + .005); c.quadraticCurveTo(x - s2 * .03, SY - .1, x + s2 * .045, SY - .07); c.quadraticCurveTo(x + s2 * .085, SY + .02, x + s2 * .035, SY + .07); c.quadraticCurveTo(x, SY + .03, x - s2 * .055, SY + .005); c.closePath(); };
        pf(); fs(c, L.kulay); c.save(); pf(); c.clip(); c.strokeStyle = shade(L.kulay, -.12); c.lineWidth = .004; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x - s2 * .04 + s2 * k * .02, SY - .02); c.quadraticCurveTo(x + s2 * k * .02, SY - .06, x + s2 * (.02 + k * .015), SY + .04); c.stroke(); } c.restore(); pf(); fs(c, null, LW * .8);
      }
    }
    // a baby wrapped in cloth, held across the chest (hawak 'sanggol' with the 'karga' pose)
    function sanggol() {
      const cx = side ? .11 : .015 + gitna, cy = SY + .2, rx = side ? .085 : .125, ry = .062, rot = side ? -.55 : -.18;
      const cloth = L.kulaySanggol || '#bfe0f2';
      ell(c, cx, cy, rx, ry, rot); fs(c, cloth, LW);
      c.save(); ell(c, cx, cy, rx, ry, rot); c.clip(); c.strokeStyle = shade(cloth, -.18); c.lineWidth = .005;
      for (const k of [-.4, .1]) { c.beginPath(); c.moveTo(cx + k * rx - .02, cy - ry); c.quadraticCurveTo(cx + k * rx + .03, cy, cx + k * rx - .01, cy + ry); c.stroke(); }
      c.restore();
      const hx = cx + Math.cos(rot) * rx * .7, hy = cy + Math.sin(rot) * rx * .7 - .005, r = .043;
      ell(c, hx, hy, r * 1.25, r * 1.2); fs(c, shade(cloth, .2), LW * .8);          // the hood
      ell(c, hx, hy + .004, r, r * .95); fs(c, BIL ? FACEC : skin, LW * .7);
      c.lineWidth = .005; c.strokeStyle = INK; c.lineCap = 'round';
      for (const sx of side ? [1] : [-1, 1]) { const ex = hx + (side ? .014 : sx * .015); c.beginPath(); c.arc(ex, hy - .002, .009, .2, Math.PI - .2); c.stroke(); }
      if (BIL) for (const sx of side ? [1] : [-1, 1]) { ell(c, hx + (side ? .018 : sx * .022), hy + .016, .009, .005); c.fillStyle = 'rgba(236,110,130,.4)'; c.fill(); }
      c.beginPath(); c.arc(hx + (side ? .016 : 0), hy + .018, .005, 0, Math.PI); c.stroke();
    }
    // a projected walk's arm swing (a1): a cane (tungkod) in the slow walk swings with the L leg, in phase, so it lands
    // when the L foot does; any other hand holding a prop swings less, so the prop stays in the hand
    function walkSwing(k, a1) {
      if (!kilos && k === 'R' && state.hawak === 'tungkod' && pose.istilo === 'mabagal') return legs.L[0];
      return (k === 'R' ? state.hawak : state.hawakKaliwa) ? a1 * WALK_HAWAK : a1;
    }
    // a projected limb [root, joint, end, b] turned out from the body about the forward axis, the upper part by o1 and
    // the lower by o2 (from straight down, outward on side sd): each part's vertical run leans out, by |cos psi| as the
    // view sees sideways (lapad: 1 for all of it, as the diagonals draw a standing pose's front angles). With tayo's
    // angles a walking limb hangs where tayo's does, so a walk stops into tayo cleanly
    function palabas([r, j, e, b], sd, o1, o2, lapad = Math.abs(Math.cos(psi))) {
      const ux = sd * lapad;
      const j2 = [j[0] + ux * Math.sin(o1) * (j[1] - r[1]), r[1] + Math.cos(o1) * (j[1] - r[1])];
      const e2 = [j2[0] + e[0] - j[0] + ux * Math.sin(o2) * (e[1] - j[1]), j2[1] + Math.cos(o2) * (e[1] - j[1])];
      return [r, j2, e2, b];
    }
    // a projected walk's arm: swung front to back (walkLimb, with the depth cue) and hanging out as tayo's arms do
    // (upper arm .13 rad, forearm .03), so in the front and back the arm clears the torso. The shoulder is already
    // where the view sees it (sx, on the narrowed torso in a diagonal), so walkLimb's sideways projection is undone.
    // A sit move hangs out as the front drawing does at u (tayo's arms to upo's, in a diagonal too) and swings by its
    // arms past those, so at u 0 and 1 it draws tayo's and upo's arms as they are
    function walkArm(k, sd, sx, sy, a1, a2) {
      if (kilos) {
        const [o1, o2] = POSES.tayo.arms[k].map((v, i) => v * (1 - u) + POSES.upo.arms[k][i] * u);
        return palabas(walkLimb(sx / cosP, sy, walkSwing(k, a1 - o1), a2 - o2, UA, LA, psi, WALK_KALIM), sd, o1, o1 + o2, 1);
      }
      const [o1, o2] = POSES.tayo.arms[k];
      return palabas(walkLimb(sx / cosP, sy, walkSwing(k, a1), a2, UA, LA, psi, WALK_KALIM), sd, o1, o1 + o2);
    }
    function drawArm(k, arms, side, dim) {
      const sd = side ? 1 : (k === 'L' ? -1 : 1);
      const sx = side ? 0 : BUT ? sd * tw * .4 : sd * (tw / 2 - .025), sy = SY + (BUT ? .065 : .03);
      const spec = arms[k] || [.13, -.1];
      const tgt = spec.ik ? (side && spec.ikGilid ? spec.ikGilid : spec.ik) : null;
      const [a1, a2] = tgt ? ik(sd, sx, sy, tgt[0], tgt[1], UA, LA, spec.bend || 1) : spec;
      // a projected walk swings its arms front to back; an IK hand (pasan) is a point on the screen, so it keeps limbPts
      const p = walk && !tgt ? walkArm(k, sd, sx, sy, a1, a2) : limbPts(sx, sy, sd, a1, a2, UA, LA);
      const tone = col => dim < 1 ? shade(col, -.22) : col;
      const sleeve = { tshirt: .7, polo: .7, blusa: .55, jacket: 2, barong: 2, duster: .35, bestida: 2, sando: 0, wala: 0, kamisa: 1.62, baro: 0, sotana: 2, coat: 2, uniporme: .72, terno: .45 }[L.damit] ?? .6;
      const sleeveCol = L.damit === 'coat' ? COAT : L.kulay;
      const sleeveOn = BUT ? sleeve >= 1.9 : sleeve > 0;
      if (state.propBehind) state.propBehind(c, k, p[2], p[3], sd);
      const path = (a = p[0], b = p[1], e = p[2]) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); if (e) c.lineTo(...e); };
      c.lineCap = 'round'; c.lineJoin = 'round';
      path(); c.lineWidth = ARMW + LLW * 2; c.strokeStyle = INK; c.stroke();
      path(); c.lineWidth = ARMW; c.strokeStyle = tone(skin); c.stroke();
      if (sleeveOn) {
        c.lineCap = 'butt';
        const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        let end = null, mid = null;
        if (sleeve < 1.9) { if (sleeve <= 1) end = lerp2(p[0], p[1], sleeve); else { mid = p[1]; end = lerp2(p[1], p[2], sleeve - 1); } }
        const w = BIL ? ARMW * (sleeve > 1 ? 1.8 : 2.2) : ARMW * 1.3;
        if (!end) path(); else if (mid) path(p[0], mid, end); else path(p[0], end);
        c.lineWidth = w + LW * 2; c.strokeStyle = INK; c.stroke();
        c.lineWidth = w; c.strokeStyle = tone(sleeveCol); c.stroke();
        if (L.damit === 'kamisa' && end) {      // a rolled cuff
          const a = mid || p[0], dx = end[0] - a[0], dy = end[1] - a[1], l = Math.hypot(dx, dy) || 1;
          c.beginPath(); c.moveTo(end[0] - dx / l * .025, end[1] - dy / l * .025); c.lineTo(...end);
          c.lineWidth = w * 1.18 + LW * 2; c.strokeStyle = INK; c.stroke(); c.lineWidth = w * 1.18; c.strokeStyle = tone(shade(sleeveCol, -.08)); c.stroke();
        }
        c.lineCap = 'round';
        // the round shoulder under the sleeve
        ell(c, p[0][0], p[0][1], w / 2, w / 2); fs(c, tone(sleeveCol));
      }
      if (L.damit === 'baro') sheer(p);
      if (state.hawak && k === 'R') hold(state.hawak, p[2], p[3], sd);
      if (state.hawakKaliwa && k === 'L') hold(state.hawakKaliwa, p[2], p[3], sd);
      c.save(); c.translate(...p[2]); P.kamay[k] = toCard(0, 0); c.restore();
      if (BIL && L.kamay === 'tuldok') { ell(c, p[2][0], p[2][1], ARMW * .95, ARMW * .95); c.fillStyle = INK; c.fill(); }
      else if (BIL) { ell(c, p[2][0], p[2][1], kid ? .03 : .027, kid ? .03 : .027); fs(c, tone(FACEC), LW * .85); }
      else { ell(c, p[2][0], p[2][1], ARMW * .62, ARMW * .62); fs(c, tone(skin), LW); }
    }
    // the baro's wide sheer sleeve, from the shoulder to below the elbow: the arm shows through
    function sheer(p) {
      const [a, b] = p, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
      const e = [b[0] + ux * .035, b[1] + uy * .035], w0 = ARMW * .8 + .014, w1 = .075;
      const shp = () => { c.beginPath(); c.moveTo(a[0] + nx * w0, a[1] + ny * w0); c.lineTo(e[0] + nx * w1, e[1] + ny * w1); c.quadraticCurveTo(e[0] + ux * .03, e[1] + uy * .03, e[0] - nx * w1, e[1] - ny * w1); c.lineTo(a[0] - nx * w0, a[1] - ny * w0); c.closePath(); };
      c.save(); c.globalAlpha *= .64; shp(); c.fillStyle = L.kulay2 || '#fbf7ee'; c.fill(); c.restore();
      c.save(); shp(); c.clip(); c.strokeStyle = 'rgba(190,175,150,.55)'; c.lineWidth = .003;
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(a[0] + nx * k * w0 / 3.5, a[1] + ny * k * w0 / 3.5); c.lineTo(e[0] + nx * k * w1 / 3.5, e[1] + ny * k * w1 / 3.5); c.stroke(); }
      c.restore();
      shp(); c.lineWidth = LW * .6; c.strokeStyle = INK; c.stroke();
    }
    function hold(kind, [x, y], ang, sd) {
      c.save(); c.translate(x, y);
      const ha = state.hawakAng;
      if (kind === 'telepono') { c.rotate(-sd * .3); c.beginPath(); c.roundRect(-.025, -.075, .05, .09, .01); fs(c, '#1f2430', LW); c.beginPath(); c.roundRect(-.018, -.067, .036, .07, .006); fs(c, '#7fd3ff'); }
      else if (kind === 'walis') { c.rotate(sd * .25); c.beginPath(); c.moveTo(0, -.25); c.lineTo(0, .1); c.lineWidth = .014; c.strokeStyle = '#c9a25a'; c.stroke(); for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(0, .08); c.lineTo(i * .012, .32); c.lineWidth = .004; c.strokeStyle = '#a7833d'; c.stroke(); } }
      else if (kind === 'plastik') { c.beginPath(); c.moveTo(-.05, .01); c.lineTo(.05, .01); c.lineTo(.06, .15); c.quadraticCurveTo(0, .17, -.06, .15); c.closePath(); fs(c, 'rgba(246,244,236,.95)', LW); c.beginPath(); c.arc(0, .01, .03, Math.PI, 0); c.lineWidth = .008; c.strokeStyle = INK; c.stroke(); }
      else if (kind === 'tasa') { c.beginPath(); c.roundRect(-.03, -.05, .06, .06, .01); fs(c, '#f4f1ea', LW); c.beginPath(); c.arc(.035, -.02, .018, -1.4, 1.4); c.lineWidth = .008; c.stroke(); }
      else if (kind === 'pera') { c.rotate(-.3); c.beginPath(); c.rect(-.045, -.03, .09, .05); fs(c, '#9fd18b', LW); }
      else if (kind === 'payong') { c.beginPath(); c.moveTo(0, .02); c.lineTo(0, -.42); c.lineWidth = .01; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.moveTo(-.25, -.4); c.quadraticCurveTo(0, -.62, .25, -.4); c.closePath(); fs(c, '#2c6fb3', LW); }
      else if (kind === 'tulos') { c.rotate(sd * (state.tulosAng ?? .5)); c.beginPath(); c.moveTo(0, -.35); c.lineTo(0, .55); c.lineWidth = .02; c.strokeStyle = INK; c.stroke(); c.lineWidth = .013; c.strokeStyle = '#9b7347'; c.stroke(); c.beginPath(); c.moveTo(-.012, .5); c.lineTo(0, .6); c.lineTo(.012, .5); c.closePath(); fs(c, '#6f5232', LW * .6); }
      else if (kind === 'sulo') { c.rotate(sd * .15); c.beginPath(); c.moveTo(0, .12); c.lineTo(0, -.22); c.lineWidth = .02; c.strokeStyle = '#6f5232'; c.stroke(); c.beginPath(); c.moveTo(0, -.42); c.quadraticCurveTo(.07, -.3, .035, -.23); c.quadraticCurveTo(0, -.2, -.035, -.23); c.quadraticCurveTo(-.07, -.3, 0, -.42); fs(c, '#ffb43a', LW * .6); c.beginPath(); c.moveTo(0, -.36); c.quadraticCurveTo(.035, -.28, 0, -.25); c.quadraticCurveTo(-.035, -.28, 0, -.36); fs(c, '#fff3c0'); P.ilawPunto = toCard(0, -.3); }
      else if (kind === 'kawayan') { c.rotate(sd * 1.2); c.beginPath(); c.roundRect(-.03, -.14, .06, .28, .02); fs(c, '#8db04a', LW); c.strokeStyle = INK; c.lineWidth = .006; for (const y of [-.06, .06]) { c.beginPath(); c.moveTo(-.03, y); c.lineTo(.03, y); c.stroke(); } }
      else if (kind === 'prutas') { ell(c, 0, .01, .04, .038); fs(c, '#e2a02b', LW); c.beginPath(); c.moveTo(0, -.028); c.lineTo(.012, -.05); c.lineWidth = .006; c.strokeStyle = '#4a6b2a'; c.stroke(); }
      else if (kind === 'patpat') { c.rotate(sd * (state.tulosAng ?? 1.1)); c.beginPath(); c.moveTo(0, -.12); c.lineTo(0, .18); c.lineWidth = .016; c.strokeStyle = '#6f5232'; c.stroke(); }
      // 2026-12-16
      else if (kind === 'maso') {         // a sledgehammer hanging from the hand, its head near the ground
        c.rotate(sd * (ha ?? .1)); rodP(0, -.06, 0, .25, .017, '#a7804f');
        c.beginPath(); c.roundRect(-.072, .235, .144, .07, .014); fs(c, '#5d6470', LW); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-.06, .245, .12, .012);
      } else if (kind === 'pala') {       // a shovel: handle with a D grip, the blade down
        c.rotate(sd * (ha ?? .08)); rodP(0, -.15, 0, .23, .015, '#b08a52');
        c.beginPath(); c.moveTo(-.022, -.15); c.lineTo(.022, -.15); c.lineTo(.022, -.19); c.lineTo(-.022, -.19); c.closePath(); c.lineWidth = .009; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.moveTo(-.05, .215); c.lineTo(.05, .215); c.lineTo(.046, .29); c.quadraticCurveTo(0, .345, -.046, .29); c.closePath(); fs(c, '#8f969f', LW); c.beginPath(); c.moveTo(0, .22); c.lineTo(0, .3); c.lineWidth = .004; c.strokeStyle = 'rgba(40,30,40,.4)'; c.stroke();
      } else if (kind === 'itak') {       // a bolo: a wooden grip, a long blade curving out at the tip
        c.rotate(sd * (ha ?? .45)); c.beginPath(); c.roundRect(-.014, -.06, .028, .085, .01); fs(c, '#5a3a24', LW * .8);
        c.beginPath(); c.roundRect(-.02, .02, .04, .012, .004); fs(c, '#8f969f', LW * .5);
        c.beginPath(); c.moveTo(-.013, .032); c.lineTo(.015, .032); c.quadraticCurveTo(.055, .17, .03, .27); c.quadraticCurveTo(.005, .25, -.013, .16); c.closePath(); fs(c, '#cdd2da', LW * .8);
        c.beginPath(); c.moveTo(-.008, .04); c.quadraticCurveTo(-.01, .12, .0, .2); c.lineWidth = .004; c.strokeStyle = 'rgba(60,60,70,.45)'; c.stroke();
      } else if (kind === 'lambat') {     // a round scoop net on a pole, held up
        c.rotate(sd * (ha ?? .4)); rodP(0, .14, 0, -.5, .013, '#b08a52');
        const bag = () => { c.beginPath(); c.moveTo(-.1, -.56); c.quadraticCurveTo(-.09, -.42, -.01, -.4); c.quadraticCurveTo(.08, -.41, .1, -.56); c.closePath(); };
        bag(); c.save(); c.globalAlpha *= .7; c.fillStyle = '#efe9da'; c.fill(); c.restore();
        c.save(); bag(); c.clip(); c.strokeStyle = 'rgba(70,60,50,.7)'; c.lineWidth = .003; for (let k = -12; k <= 12; k++) { c.beginPath(); c.moveTo(k * .018 - .1, -.6); c.lineTo(k * .018 + .1, -.38); c.moveTo(k * .018 + .1, -.6); c.lineTo(k * .018 - .1, -.38); c.stroke(); } c.restore();
        bag(); c.lineWidth = LW * .6; c.strokeStyle = INK; c.stroke();
        ell(c, 0, -.56, .1, .03); c.lineWidth = .012 + LW; c.strokeStyle = INK; c.stroke(); c.lineWidth = .012; c.strokeStyle = '#8a6a3c'; c.stroke();
      } else if (kind === 'tungkod') {    // a cane from the hand to the ground, a crook over the hand
        const len = Math.max(.05, -y - bob - (state.bob || 0) - seat);
        c.rotate(sd * (ha ?? 0)); c.beginPath(); c.moveTo(0, len); c.lineTo(0, -.02); c.arc(sd * .025, -.02, .025, Math.PI, Math.PI * 2, sd < 0); c.lineTo(sd * .05, .0);
        c.lineCap = 'round'; c.lineWidth = .016 + LW * 1.2; c.strokeStyle = INK; c.stroke(); c.lineWidth = .016; c.strokeStyle = '#7a5434'; c.stroke();
      } else if (kind === 'kandila') {    // a lit candle held upright
        c.rotate(sd * .04); c.beginPath(); c.roundRect(-.014, -.105, .028, .12, .005); fs(c, '#f6f1e4', LW * .7);
        c.beginPath(); c.moveTo(.006, -.105); c.quadraticCurveTo(.012, -.08, .009, -.07); c.lineWidth = .006; c.strokeStyle = '#e9e1cc'; c.stroke();
        c.beginPath(); c.moveTo(0, -.105); c.lineTo(0, -.118); c.lineWidth = .003; c.strokeStyle = INK; c.stroke();
        flame(0, -.118, .032);
      } else if (kind === 'flashlight') { // a flashlight: side view a short beam ahead, front view the lens toward us
        if (side) {
          c.rotate(-(ha ?? .12)); c.beginPath(); c.roundRect(-.03, -.018, .1, .036, .008); fs(c, '#2b2f3a', LW * .8);
          c.beginPath(); c.roundRect(.065, -.027, .035, .054, .008); fs(c, '#3d4352', LW * .8);
          const bm = () => { c.beginPath(); c.moveTo(.1, -.022); c.lineTo(.3, -.085); c.quadraticCurveTo(.33, 0, .3, .085); c.lineTo(.1, .022); c.closePath(); };
          const g = c.createLinearGradient(.1, 0, .31, 0); g.addColorStop(0, 'rgba(255,248,205,.95)'); g.addColorStop(1, 'rgba(255,248,205,.56)');
          bm(); c.fillStyle = g; c.fill();
          ell(c, .101, 0, .007, .024); c.fillStyle = '#fffbe6'; c.fill(); P.ilawPunto = toCard(.1, 0);
        } else {
          c.rotate(sd * .2); c.beginPath(); c.roundRect(-.018, -.02, .036, .07, .008); fs(c, '#2b2f3a', LW * .8);
          ell(c, 0, -.035, .034, .034); fs(c, '#3d4352', LW * .8); ell(c, 0, -.035, .025, .025); c.fillStyle = '#fffbe6'; c.fill();
          c.strokeStyle = 'rgba(255,246,200,.9)'; c.lineWidth = .006; c.lineCap = 'round';
          for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2, r1 = .04, r2 = i % 2 ? .065 : .085; c.beginPath(); c.moveTo(Math.cos(a) * r1, -.035 + Math.sin(a) * r1); c.lineTo(Math.cos(a) * r2, -.035 + Math.sin(a) * r2); c.stroke(); }
          P.ilawPunto = toCard(0, -.035);
        }
      } else if (kind === 'bayong') {     // a woven buri bag hanging from the hand
        c.rotate(sd * .05);
        c.beginPath(); c.moveTo(-.045, .065); c.quadraticCurveTo(-.03, -.015, 0, -.005); c.quadraticCurveTo(.03, -.015, .045, .065); c.lineWidth = .009 + LW; c.strokeStyle = INK; c.stroke(); c.lineWidth = .009; c.strokeStyle = '#a87a3a'; c.stroke();
        const bg = () => { c.beginPath(); c.moveTo(-.078, .06); c.lineTo(.078, .06); c.lineTo(.066, .21); c.quadraticCurveTo(0, .222, -.066, .21); c.closePath(); };
        bg(); fs(c, '#cfa25e'); c.save(); bg(); c.clip(); c.strokeStyle = 'rgba(130,90,40,.55)'; c.lineWidth = .004;
        for (let k = -10; k <= 10; k++) { c.beginPath(); c.moveTo(k * .016, .05); c.lineTo(k * .016 + .06, .23); c.moveTo(k * .016, .05); c.lineTo(k * .016 - .06, .23); c.stroke(); }
        c.fillStyle = '#b8323a'; c.fillRect(-.1, .09, .2, .016); c.fillStyle = '#3d7d6a'; c.fillRect(-.1, .108, .2, .008); c.restore(); bg(); fs(c, null, LW);
      } else if (kind === 'rosaryo') {    // a rosary hanging from the fingers
        c.rotate(sd * .08);
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU - Math.PI / 2; ell(c, Math.cos(a) * .034, .055 + Math.sin(a) * .052, .0068, .0068); fs(c, '#5a3a2a', .003); }
        c.beginPath(); c.moveTo(0, .107); c.lineTo(0, .132); c.lineWidth = .004; c.strokeStyle = '#5a3a2a'; c.stroke();
        c.beginPath(); c.rect(-.004, .13, .008, .045); c.rect(-.016, .142, .032, .008); fs(c, '#d9b45a', .003);
      } else if (kind === 'bulaklak') {   // a bouquet in paper, held up
        c.rotate(-sd * .12);
        c.beginPath(); c.moveTo(-.018, .045); c.lineTo(.018, .045); c.lineTo(.075, -.1); c.lineTo(-.075, -.1); c.closePath(); fs(c, L.damit === 'terno' ? '#f4efe6' : '#f6c6d6', LW * .8);
        for (const [lx, ly, a] of [[-.07, -.12, -.6], [.07, -.115, .6], [0, -.17, 0]]) { ell(c, lx, ly, .028, .012, a); fs(c, '#5f9a4a', LW * .5); }
        const cols = L.damit === 'terno' ? ['#ffffff', '#fbf3f6', '#ffffff', '#f7e7ee', '#ffffff', '#fdf6e8', '#ffffff'] : ['#e8435a', '#f6d65a', '#ffffff', '#f08bb3', '#e8435a', '#f7a04b', '#ffffff'];
        const at = [[-.045, -.125], [.045, -.125], [0, -.115], [-.022, -.158], [.024, -.158], [-.06, -.15], [.062, -.148]];
        at.forEach(([fx, fy], i) => { for (let a = 0; a < 5; a++) { ell(c, fx + Math.cos(a * TAU / 5) * .014, fy + Math.sin(a * TAU / 5) * .014, .012, .012); fs(c, cols[i], .003); } ell(c, fx, fy, .007, .007); c.fillStyle = '#f2c230'; c.fill(); });
      } else if (kind === 'gasera') {     // an oil lamp hanging from the hand by its wire, a flame in the glass
        c.rotate(sd * .04);
        c.beginPath(); c.moveTo(-.032, .05); c.quadraticCurveTo(0, -.03, .032, .05); c.lineWidth = .005; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.roundRect(-.034, .045, .068, .018, .005); fs(c, '#3a6f5a', LW * .6);
        ell(c, 0, .1, .036, .042); fs(c, '#ffe7a6', LW * .6); flame(0, .118, .03);
        c.beginPath(); c.roundRect(-.04, .138, .08, .036, .008); fs(c, '#3a6f5a', LW * .7);
        P.ilawPunto = toCard(0, .1);
      } else if (kind === 'timba') {      // a plastic pail hanging by its handle
        c.rotate(sd * .03);
        c.beginPath(); c.moveTo(-.062, .075); c.quadraticCurveTo(0, -.04, .062, .075); c.lineWidth = .006; c.strokeStyle = '#4a4f5a'; c.stroke();
        const bk = () => { c.beginPath(); c.moveTo(-.066, .07); c.lineTo(.066, .07); c.lineTo(.053, .2); c.quadraticCurveTo(0, .21, -.053, .2); c.closePath(); };
        bk(); fs(c, '#3d86cf'); shadow(c, bk, -.066, .07, .132, .14, .14); bk(); fs(c, null, LW);
        ell(c, 0, .07, .066, .012); fs(c, shade('#3d86cf', .25), LW * .7);
      } else if (kind === 'salakotHawak') {   // a salakot held by its rim, at the side
        c.rotate(sd * (ha ?? 1.35)); salakot(sd * -.02, -.14, .2, .045, .11, '#c9a25a');
      }
      else if (typeof kind === 'function') kind(c, sd, ang);
      c.restore();
    }
    function rodP(x0, y0, x1, y1, w, col) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineCap = 'round'; c.lineWidth = w + LW * 1.1; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    function flame(x, y, h) {             // a small flame standing on (x, y)
      c.beginPath(); c.moveTo(x, y - h); c.quadraticCurveTo(x + h * .5, y - h * .35, x + h * .25, y - h * .05); c.quadraticCurveTo(x, y + h * .08, x - h * .25, y - h * .05); c.quadraticCurveTo(x - h * .5, y - h * .35, x, y - h); fs(c, '#ffb43a', LW * .5);
      c.beginPath(); c.moveTo(x, y - h * .7); c.quadraticCurveTo(x + h * .22, y - h * .25, x, y - h * .1); c.quadraticCurveTo(x - h * .22, y - h * .25, x, y - h * .7); c.fillStyle = '#fff3c0'; c.fill();
      if (!P.ilawPunto) P.ilawPunto = toCard(x, y - h * .45);
    }
    // a salakot: a wide shallow woven cone with radial ridges; (cx, rimY) the rim's middle, half its half-width
    function salakot(cx, rimY, half, rimH, height, col) {
      const ax = cx, ay = rimY - height;
      ell(c, cx, rimY, half, rimH); fs(c, shade(col, -.32), LW);                     // the underside
      const cone = () => { c.beginPath(); c.moveTo(ax, ay); c.lineTo(cx + half, rimY); c.ellipse(cx, rimY, half, rimH, 0, 0, Math.PI); c.lineTo(ax, ay); c.closePath(); };
      cone(); fs(c, col); shadow(c, cone, cx - half, ay, half * 2, height + rimH, .13);
      c.save(); cone(); c.clip(); c.lineWidth = .004; c.strokeStyle = shade(col, -.3);
      for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; c.beginPath(); c.moveTo(ax, ay); c.lineTo(cx + Math.cos(a) * half, rimY + Math.sin(a) * rimH); c.stroke(); }
      c.strokeStyle = shade(col, .25); for (const k of [.38, .7]) { c.beginPath(); c.ellipse(ax + (cx - ax) * k, ay + (rimY - ay) * k, half * k, rimH * k, 0, .05, Math.PI - .05); c.stroke(); }
      c.restore();
      cone(); fs(c, null, LW);
      c.beginPath(); c.ellipse(cx, rimY, half, rimH, 0, 0, Math.PI); c.lineWidth = .009; c.strokeStyle = shade(col, -.38); c.stroke();
      ell(c, ax, ay + .004, half * .09, half * .07); fs(c, '#7a5a2a', LW * .6);         // the tip
    }
    function hairBack(behindBody) {
      const hc = hairC;
      if (L.buhok === 'mahaba') { c.beginPath(); c.moveTo(-HR * 1.05, HY - .02); c.quadraticCurveTo(-HR * 1.25, HY + .25, -HR * .95, SY + .2); c.lineTo(HR * .95, SY + .2); c.quadraticCurveTo(HR * 1.25, HY + .25, HR * 1.05, HY - .02); c.closePath(); fs(c, hc, LW); }
    }
    // a ghost's hair (buhok 'gusot'): a long uneven mass to the hips with ragged ends; dx shifts it (back in side view)
    function gusotMass(dx, k) {
      const hy = HY, top = hy - HR * .3, bot = HIP - .01, w0 = RH * 1.02 * k, w1 = RH * 1.32 * k, n = 13;
      c.beginPath(); c.moveTo(dx - w0, top); c.bezierCurveTo(dx - w0 * 1.2, hy + HR * .9, dx - w1 * 1.05, SY + .05, dx - w1, bot - .03);
      for (let i = 1; i < n; i++) { const x = dx - w1 + 2 * w1 * i / n; c.lineTo(x, bot + (i % 2 ? .015 + hash(i * 4.1 + 3) * .06 : -.03 + hash(i * 2.3) * .03)); }
      c.lineTo(dx + w1, bot - .03); c.bezierCurveTo(dx + w1 * 1.05, SY + .05, dx + w0 * 1.2, hy + HR * .9, dx + w0, top); c.closePath(); fs(c, hairC, LW);
      c.strokeStyle = shade(hairC, .2); c.lineWidth = .004;
      for (let i = 0; i < 9; i++) { const x = dx - w1 * .85 + w1 * 1.7 * i / 8; c.beginPath(); c.moveTo(x * .9, hy + HR * .5); c.quadraticCurveTo(x + (hash(i + 1) - .5) * .06, SY + .1, x * 1.02, bot - .02 - hash(i + 5) * .05); c.stroke(); }
    }
    function veilBack() {
      const col = L.kulaySombrero || '#fbfaf6', dx = side ? -HR * .45 : view === 'pahilis' ? -HR * .22 : 0, w0 = RH * 1.08, w1 = RH * (side ? 1.05 : 1.45), bot = HIP + .03;
      const vb = () => { c.beginPath(); c.moveTo(dx - w0, HY); c.quadraticCurveTo(dx - w1, SY, dx - w1, bot); c.quadraticCurveTo(dx, bot + .04, dx + w1, bot); c.quadraticCurveTo(dx + w1, SY, dx + w0, HY); c.arc(dx, HY, w0, 0, Math.PI, true); c.closePath(); };
      c.save(); if (lum(col) > .6) c.globalAlpha *= .8; vb(); c.fillStyle = col; c.fill(); c.restore(); vb(); fs(c, null, LW * .8);
    }
    function drawHead(view, turn, t) {
      const f = state.mukha || {};
      const hx = 0, hy = HY + (f.tango || 0) * .01;
      c.save(); c.translate(hx, hy); c.rotate(f.tilt || 0); c.translate(-hx, -hy);
      const hc = hairC;
      // behind the head: bun, pigtails, long hair in side or back view, a ponytail, a braid, a scarf's knot. A diagonal's
      // bun sits toward the back of the head (pahilis: well back, pahilisLikod: a little)
      if (L.buhok === 'bun' || L.buhok === 'curlers') { const bx = hx - (side ? HR * .75 : view === 'pahilis' ? HR * .5 : view === 'pahilisLikod' ? HR * .2 : 0), by = hy - HR * (side ? .55 : view === 'pahilis' ? .78 : .95); ell(c, bx, by, HR * .42, HR * .38); fs(c, hc, LW); gloss(() => ell(c, bx, by, HR * .42, HR * .38), bx, by, HR * .3); }
      if (L.buhok === 'pigtails') for (const sdx of [-1, 1]) { ell(c, hx + sdx * HR * 1.12, hy + HR * .1, HR * .32, HR * .5, sdx * .4); fs(c, hc, LW); }
      if (L.buhok === 'mahaba' && (side || back)) { c.beginPath(); c.moveTo(hx - HR, hy); c.quadraticCurveTo(hx - HR * 1.15, hy + HR * 1.6, hx - HR * .2, SY + .1); c.lineTo(hx + (side ? -HR * .1 : HR * .2), SY + .1); c.quadraticCurveTo(hx + HR * 1.15, hy + HR * 1.4, hx + HR, hy); c.closePath(); fs(c, hc, LW); }
      if (!back) behindHead(hx, hy);
      // ears (the old look; kinang's are smaller and tucked under the head's ink line)
      if (!BIL) {
        // pahilis hides the far ear (toward the heading); pahilisLikod shows only the near one, by the cheek
        const ears = side ? [-HR * .15] : view === 'pahilisLikod' ? [HR * .9] : back ? [-HR * .98, HR * .98] : [-HR * .98 + turn * HR * .25, HR * .98 + turn * HR * .25].filter((x, i) => !((turn > .6 || view === 'pahilis' && turn > .3) && i === 1) && !(turn < -.6 && i === 0));
        for (const ex of ears) { ell(c, hx + ex, hy + HR * .08, HR * .2, HR * .25); fs(c, skin, LW); }
      } else if (KIN && !['mahaba', 'gusot', 'bob'].includes(L.buhok) && !['belo', 'talukbong', 'sarado', 'helmet'].includes(L.sombrero)) {   // long hair and hoods cover them
        // the diagonals as the old look: pahilis hides the far ear, pahilisLikod shows only the near one, by the cheek
        const ears = side ? [-HR * .12] : view === 'pahilisLikod' ? [HR * .96] : view === 'likod' ? [-HR * 1.0, HR * 1.0] : [-HR * 1.0 + turn * HR * .22, HR * 1.0 + turn * HR * .22].filter((x, i) => !((turn > .6 || view === 'pahilis' && turn > .3) && i === 1) && !(turn < -.6 && i === 0));
        for (const ex of ears) { ell(c, hx + ex, hy + HR * .14, HR * .15, HR * .19); fs(c, skin, LW * .9); }
      }
      // head: bilog is a warm-white round face inside a plum ink line that is heavier at the bottom (kinang: the skin)
      const head = BIL ? () => headPath(hx, hy, back ? 0 : turn, 0) : () => ell(c, hx, hy, HR, HR * 1.0);
      if (BIL) { headPath(hx, hy, back ? 0 : turn, 1); c.fillStyle = INK; c.fill(); }
      head(); fs(c, BIL ? FACEC : skin); shadow(c, head, hx - HR, hy - HR, HR * 2, HR * 2, BIL ? .07 : .1);
      // harina (0..1): flour on the face: patches on the brow, cheeks, nose and chin; past .4 it covers the whole face
      if (f.harina) {
        const k = clamp(f.harina); c.save(); head(); c.clip(); c.fillStyle = BIL ? '#ffffff' : '#f8f5ef';
        const all = clamp((k - .4) / .6); if (all > 0) { c.globalAlpha = .88 * all; ell(c, hx + turn * HR * .3, hy + HR * .1, HR * .98, HR * 1.0); c.fill(); }
        c.globalAlpha = clamp(k * 1.6) * .92;
        for (const [x, y, rx, ry, a] of [[-.35, -.45, .42, .2, -.2], [.4, -.4, .3, .16, .3], [-.55, .3, .3, .24, .4], [.55, .25, .28, .26, -.3], [.05, .1, .14, .3, 0], [-.1, .8, .32, .16, .1], [.25, -.75, .2, .1, .5]]) { ell(c, hx + (x + turn * .3) * HR, hy + y * HR, rx * HR, ry * HR, a); c.fill(); if (BIL) { c.lineWidth = .004; c.strokeStyle = 'rgba(150,140,130,.45)'; c.stroke(); } }
        c.globalAlpha = 1; c.restore();
      }
      if (f.pula) { c.save(); head(); c.clip(); const g = c.createLinearGradient(0, hy + HR, 0, hy - HR); g.addColorStop(0, `rgba(220,40,40,${.5 * f.pula})`); g.addColorStop(clamp(f.pula), 'rgba(220,40,40,0)'); c.fillStyle = g; c.fillRect(hx - HR * 1.1, hy - HR * 1.1, HR * 2.2, HR * 2.2); c.restore(); }
      if (!BIL) { head(); fs(c, null, LW); }
      if (back) { hairFront(true, 0); backHair(hx, hy); hat(0); c.restore(); return; }
      const fx = hx + turn * HR * .42;
      const brows = BIL ? faceB(f, fx, hy, turn, t) : face(f, fx, hy, turn, t);
      hairFront(false, turn);
      if (brows) brows();
      hat(turn);
      if (BIL) emote(f, fx, hy, t);
      c.restore();
    }
    // the bilog head's outline: k 0 the face, k 1 the ink around it (thin at the top left, thick at the bottom right);
    // a slightly pointed crown, a fuller jaw, a bulge on the side the face turns to
    function headPath(hx, hy, turn, k) {
      c.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = i / 72 * TAU, cs = Math.cos(a), sn = Math.sin(a), n = sn < 0 ? 1.9 : 2.18;
        let X = Math.sign(cs) * Math.abs(cs) ** (2 / n); const Y = Math.sign(sn) * Math.abs(sn) ** (2 / n);
        X *= (1 - .045 * Y) * (1 + .05 * turn * X);
        const w = .0075 + .0165 * (.5 + .5 * Math.cos(a - 1.1)), r = k ? w * .55 : -w * .45;
        const x = hx + X * HR * 1.02 + cs * r, y = hy + Y * HR + sn * r;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.closePath();
    }
    // a soft lighter arc on top of the hair (bilog): glossy cartoon hair
    function gloss(path, cx = 0, cy = HY, r = HR * .78) {
      if (!BIL) return;
      c.save(); path(); c.clip(); c.beginPath(); c.arc(cx - r * .08, cy + r * .12, r, Math.PI * 1.14, Math.PI * 1.44);
      c.lineWidth = r * .13; c.lineCap = 'round'; c.strokeStyle = shade(hairC, lum(hairC) > .55 ? .55 : .3); c.globalAlpha *= .75; c.stroke(); c.restore();
    }
    // behind the head in front and side views: a ponytail, a braid, a scarf's knot, a ghost's strands at the back
    // (pahilis: what peeks out on one side in front peeks out behind, away from the heading: ux -1)
    function behindHead(hx, hy) {
      const st = L.buhok, hc = hairC, ux = view === 'pahilis' ? -1 : 1;
      if (st === 'nakapusod') {
        const tail = side
          ? () => { c.beginPath(); c.moveTo(hx - RH * .86, hy - HR * .38); c.quadraticCurveTo(hx - RH * 1.55, hy - HR * .2, hx - RH * 1.28, hy + HR * 1.05); c.quadraticCurveTo(hx - RH * 1.1, hy + HR * .4, hx - RH * .8, hy - HR * .1); c.closePath(); }
          : () => { c.beginPath(); c.moveTo(hx + ux * RH * .55, hy - HR * .75); c.quadraticCurveTo(hx + ux * RH * 1.45, hy - HR * .45, hx + ux * RH * 1.12, hy + HR * 1.0); c.quadraticCurveTo(hx + ux * RH * 1.05, hy + HR * .3, hx + ux * RH * .7, hy - HR * .2); c.closePath(); };
        tail(); fs(c, hc, LW); gloss(tail, hx + (side ? -RH * 1.2 : ux * RH * 1.1), hy, HR * .6);
        if (side) { c.beginPath(); c.roundRect(hx - RH * .98, hy - HR * .5, HR * .2, HR * .26, HR * .06); fs(c, L.tali || '#e0475b', LW * .7); }
      }
      if (st === 'tirintas') {
        if (side) braid(hx - RH * .72, hy + HR * .35, hx - RH * .95, SY + .22);
        else braid(hx + ux * RH * .78, hy + HR * .5, hx + ux * RH * .92, SY + .21);
      }
      if (L.sombrero === 'panyo' && !side) for (const sx of [ux]) { const kx = hx + sx * RH * .78, ky = hy + HR * .42; for (const [a, l] of [[.5, .2], [1.1, .17]]) { c.beginPath(); c.moveTo(kx, ky); c.lineTo(kx + sx * Math.cos(a) * HR * (l + .3), ky + Math.sin(a) * HR * (l + .32)); c.lineTo(kx + sx * Math.cos(a + .5) * HR * (l + .2), ky + Math.sin(a + .5) * HR * (l + .22)); c.closePath(); fs(c, L.kulaySombrero || '#c8322c', LW * .7); } }
    }
    function braid(x0, y0, x1, y1) {
      const n = 6, segH = (y1 - y0) / n;
      for (let i = 0; i < n; i++) { const k = (i + .5) / n, x = x0 + (x1 - x0) * k + (i % 2 ? .005 : -.005), y = y0 + (y1 - y0) * k; ell(c, x, y, HR * .16 * (1 - k * .25), segH * .72, i % 2 ? .4 : -.4); fs(c, hairC, LW * .75); }
      c.beginPath(); c.roundRect(x1 - HR * .11, y1 - HR * .02, HR * .22, HR * .1, HR * .04); fs(c, L.tali || '#e0475b', LW * .6);
      c.beginPath(); c.moveTo(x1 - HR * .08, y1 + HR * .08); c.lineTo(x1 + HR * .08, y1 + HR * .08); c.lineTo(x1 + HR * .03, y1 + HR * .3); c.lineTo(x1 - HR * .04, y1 + HR * .3); c.closePath(); fs(c, hairC, LW * .6);
    }
    // the back view: the braid, ponytail or ghost's hair over the back, a veil, a scarf's knot
    function backHair(hx, hy) {
      const st = L.buhok;
      if (st === 'gusot') gusotMass(0, 1.02);         // the ghost's mass hangs over the whole head, turned or not
      if (view === 'pahilisLikod') hx -= HR * .22;   // the back of the head turns a little away from the heading
      if (st === 'tirintas') braid(hx, hy + HR * .55, hx, SY + .24);
      if (st === 'nakapusod') { const tl = () => { c.beginPath(); c.moveTo(hx - HR * .14, hy - HR * .2); c.quadraticCurveTo(hx - HR * .3, hy + HR * .7, hx, hy + HR * 1.3); c.quadraticCurveTo(hx + HR * .3, hy + HR * .7, hx + HR * .14, hy - HR * .2); c.closePath(); }; tl(); fs(c, hairC, LW); c.beginPath(); c.roundRect(hx - HR * .15, hy - HR * .3, HR * .3, HR * .16, HR * .05); fs(c, L.tali || '#e0475b', LW * .7); }
      if (L.sombrero === 'belo') veilBack();
      if (L.sombrero === 'panyo') for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx, hy + HR * .35); c.lineTo(hx + sx * HR * .32, hy + HR * .85); c.lineTo(hx + sx * HR * .08, hy + HR * .8); c.closePath(); fs(c, L.kulaySombrero || '#c8322c', LW * .7); }
    }
    function hairFront(back, turn) {
      const hc = hairC, hx = 0, hy = BIL ? HY + (state.mukha?.tango || 0) * .01 : HY;
      const st = L.buhok;
      if (st === 'wala') return;
      // kalbo: a tuft over each ear; the side view and the diagonals keep the one by the ear they show
      if (st === 'kalbo') { for (const sx of side || view === 'pahilis' ? [-1] : view === 'pahilisLikod' ? [1] : [-1, 1]) { ell(c, hx + sx * HR * .9, hy - HR * .05, HR * .2, HR * .32, sx * .3); fs(c, hc, LW); } return; }
      if (back) {
        const clip = BIL ? () => headPath(hx, hy, 0, 0) : () => ell(c, hx, hy, HR, HR);
        c.save(); clip(); c.clip(); c.fillStyle = hc;
        if (BIL) { const yb = hy + HR * (st === 'maikli' || st === 'spiky' || st === 'hawi' ? .4 : 1.1); c.beginPath(); c.moveTo(hx - HR * 1.2, hy - HR * 1.2); c.lineTo(hx + HR * 1.2, hy - HR * 1.2); c.lineTo(hx + HR * 1.2, yb - HR * .14); c.quadraticCurveTo(hx, yb + HR * .3, hx - HR * 1.2, yb - HR * .14); c.closePath(); c.fill(); }
        else c.fillRect(hx - HR * 1.1, hy - HR * 1.15, HR * 2.2, HR * (st === 'maikli' || st === 'spiky' || st === 'hawi' ? 1.6 : 2.25));
        // pahilisLikod: a sliver of cheek shows at the edge toward the heading, from the temple to the jaw
        // (in the head's clip: the hair's edge curves from the temple to the jaw, everything beyond it is cheek)
        if (view === 'pahilisLikod' && st !== 'gusot') { const w = DIAG_SILIP; c.beginPath(); c.moveTo(hx + HR * .86, hy - HR * .52); c.quadraticCurveTo(hx + HR * (1.02 - w * 1.6), hy + HR * .2, hx + HR * .56, hy + HR * .86); c.lineTo(hx + HR * 2, hy + HR * 2); c.lineTo(hx + HR * 2, hy - HR * .52); c.closePath(); c.fillStyle = BIL ? FACEC : skin; c.fill(); }
        c.restore();
        gloss(clip);
        if (!BIL) { ell(c, hx, hy, HR, HR); fs(c, null, LW); }
        return;
      }
      const cap = (fringe) => {
        c.beginPath();
        if (side) {           // side view: hair over the top and the back of the head
          c.arc(hx, hy, RH, Math.PI * .62, -Math.PI * .12);
          c.quadraticCurveTo(hx + HR * .45, hy - HR * .5, hx + HR * .05, hy - HR * .42);
          c.quadraticCurveTo(hx - HR * .35, hy - HR * .2, hx - HR * .55, hy + HR * .45);
          c.closePath();
        } else {
          const tx = turn * HR * .3;
          c.arc(hx, hy, RH, Math.PI * (1.02 - fringe * .02), -Math.PI * (.02 - fringe * .02));
          c.quadraticCurveTo(hx + HR * .8 + tx, hy - HR * .3, hx + HR * .35 + tx, hy - HR * .45);
          c.quadraticCurveTo(hx + tx, hy - HR * .2 * fringe - HR * .38, hx - HR * .45 + tx, hy - HR * .42);
          c.quadraticCurveTo(hx - HR * .85 + tx, hy - HR * .3, hx - HR * 1.0, hy + HR * .05);
          c.closePath();
        }
      };
      if (st === 'bao') {        // the Ifugao bowl cut: a cap of hair with a straight fringe across the forehead
        const bao = () => {
          c.beginPath();
          if (side) { c.arc(hx, hy, HR + .008, Math.PI * .55, -Math.PI * .05); c.lineTo(hx + HR * .7, hy - HR * .3); c.lineTo(hx - HR * .5, hy - HR * .3); c.lineTo(hx - HR * .7, hy + HR * .35); c.closePath(); }
          else { c.arc(hx, hy, HR + .008, Math.PI * 1.0, 0); c.lineTo(hx + HR * 1.0, hy - HR * .05); c.lineTo(hx + HR * .82, hy - HR * .28); c.lineTo(hx - HR * .82, hy - HR * .28); c.lineTo(hx - HR * 1.0, hy - HR * .05); c.closePath(); }
        };
        bao(); fs(c, hc, LW); gloss(bao);
      } else if (st === 'maikli' || st === 'curlers' || st === 'bun' || st === 'mahaba' || st === 'pigtails' || st === 'bob' || st === 'nakapusod' || st === 'tirintas') {
        const fr = st === 'mahaba' || st === 'bob' ? 1 : st === 'tirintas' ? .6 : .3;
        cap(fr); fs(c, hc, LW); gloss(() => cap(fr));
        if (st === 'bob' && !side) for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * HR * .98, hy - HR * .2); c.quadraticCurveTo(hx + sx * HR * 1.12, hy + HR * .5, hx + sx * HR * .85, hy + HR * .75); c.lineTo(hx + sx * HR * .7, hy + HR * .1); c.closePath(); fs(c, hc, LW); }
        if (st === 'mahaba' && !side) for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * HR * .98, hy - HR * .1); c.quadraticCurveTo(hx + sx * HR * 1.1, hy + HR * .9, hx + sx * HR * .9, hy + HR * 1.5); c.lineTo(hx + sx * HR * .72, hy + HR * .3); c.closePath(); fs(c, hc, LW); }
        if (st === 'nakapusod' && !side) { c.beginPath(); c.roundRect(hx + (view === 'pahilis' ? -RH * .55 - HR * .2 : RH * .55), hy - HR * .86, HR * .2, HR * .2, HR * .05); fs(c, L.tali || '#e0475b', LW * .6); }
        if (st === 'curlers') {
          const cols = ['#f08bb3', '#7cc6f2', '#f6d35b', '#f08bb3', '#9ee08f'];
          for (let i = 0; i < 5; i++) {
            const a = Math.PI * (1.15 + i * .175), x = hx + Math.cos(a) * HR * .82, y = hy + Math.sin(a) * HR * .82;
            c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.beginPath(); c.roundRect(-HR * .2, -HR * .11, HR * .4, HR * .22, HR * .08); fs(c, cols[i], LW * .8);
            c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(k * HR * .1, -HR * .1); c.lineTo(k * HR * .1, HR * .1); } c.lineWidth = .004; c.strokeStyle = 'rgba(0,0,0,.25)'; c.stroke(); c.restore();
          }
        }
      } else if (st === 'hawi') {    // swept to one side: a big swoop across the forehead flicking out over one brow
        const hw2 = () => {
          c.beginPath();
          if (side) {
            c.arc(hx, hy, RH, Math.PI * .62, -Math.PI * .1);
            c.quadraticCurveTo(hx + HR * 1.25, hy - HR * .55, hx + HR * 1.12, hy - HR * .3);
            c.quadraticCurveTo(hx + HR * .7, hy - HR * .45, hx + HR * .1, hy - HR * .38);
            c.quadraticCurveTo(hx - HR * .35, hy - HR * .2, hx - HR * .55, hy + HR * .45); c.closePath();
          } else {
            const tx = turn * HR * .3;
            c.arc(hx, hy, RH, Math.PI * 1.02, -Math.PI * .02);
            c.quadraticCurveTo(hx + HR * .95 + tx, hy - HR * .3, hx + HR * .6 + tx, hy - HR * .46);
            c.quadraticCurveTo(hx + HR * .05 + tx, hy - HR * .5, hx - HR * .55 + tx, hy - HR * .44);
            c.quadraticCurveTo(hx - HR * .95 + tx, hy - HR * .4, hx - HR * 1.2 + tx, hy - HR * .62);
            c.quadraticCurveTo(hx - HR * 1.08, hy - HR * .2, hx - HR * 1.0, hy + HR * .05);
            c.closePath();
          }
        };
        hw2(); fs(c, hc, LW); gloss(hw2);
        c.save(); hw2(); c.clip(); c.strokeStyle = shade(hc, -.25); c.lineWidth = .005;
        for (const k of [-.1, .25]) { c.beginPath(); c.moveTo(hx + HR * (.7 + k * .3), hy - HR * .95); c.quadraticCurveTo(hx + HR * (k - .1), hy - HR * .7, hx - HR * (.75 - k * .2), hy - HR * .5); c.stroke(); }
        c.restore();
      } else if (st === 'gusot') {   // the ghost's: a parted cap and long tangled strands over the face edges
        cap(1); fs(c, hc, LW);
        c.beginPath(); c.moveTo(hx + turn * HR * .2, hy - RH); c.quadraticCurveTo(hx + turn * HR * .25, hy - HR * .7, hx + turn * HR * .15, hy - HR * .45); c.lineWidth = .005; c.strokeStyle = shade(hc, .25); c.stroke();
        if (!side) for (const sx of [-1, 1]) {
          c.beginPath(); c.moveTo(hx + sx * RH * 1.02, hy - HR * .3);
          c.quadraticCurveTo(hx + sx * RH * 1.12, hy + HR * .9, hx + sx * RH * 1.05, SY + .12);
          const n = 5; for (let i = 1; i <= n; i++) { const x = hx + sx * (RH * 1.05 - (RH * .45) * i / n); c.lineTo(x, SY + .12 + (i % 2 ? -.06 - hash(i * 3 + sx) * .05 : .02 + hash(i * 5 + sx) * .04)); }
          c.quadraticCurveTo(hx + sx * HR * .62, hy + HR * .3, hx + sx * HR * .5 + turn * HR * .2, hy - HR * .42);
          c.closePath(); fs(c, hc, LW * .9);
        }
      } else if (st === 'spiky') {
        const sp = () => { c.beginPath(); c.arc(hx, hy, RH, Math.PI * 1.02, -Math.PI * .02); for (let i = 6; i >= 0; i--) { const a = Math.PI * (1.0 + i / 6); c.lineTo(hx + Math.cos(a) * HR * 1.25, hy + Math.sin(a) * HR * 1.25 - .01); c.lineTo(hx + Math.cos(a - .2) * HR * .7, hy + Math.sin(a - .2) * HR * .55); } c.closePath(); };
        sp(); fs(c, hc, LW); gloss(sp);
      } else if (st === 'kulot') {
        cap(.3); fs(c, hc);
        for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 + i / 8); ell(c, hx + Math.cos(a) * HR * .92, hy + Math.sin(a) * HR * .92, HR * .2, HR * .2); fs(c, hc, LW); }
        gloss(() => cap(.3));
      }
    }
    function hat(turn) {
      if (L.pudong) {          // a headband round the forehead, tied at the side
        const hx = 0, hy = HY;
        c.save(); ell(c, hx, hy, HR + .01, HR + .01); c.clip(); c.beginPath(); c.rect(hx - HR * 1.2, hy - HR * .5, HR * 2.4, HR * .2); fs(c, L.pudong, LW * .8); c.restore();
        const pl = side || view === 'pahilis', kx = pl ? hx - HR * .9 : hx + HR * .95; c.beginPath(); c.moveTo(kx, hy - HR * .4); c.lineTo(kx + (pl ? -1 : 1) * HR * .35, hy - HR * .1); c.lineTo(kx + (pl ? -1 : 1) * HR * .2, hy - HR * .05); c.closePath(); fs(c, L.pudong, LW * .7);
      }
      const k = L.sombrero; if (!k) return;
      const hx = 0, hy = HY, col = L.kulaySombrero || '#c33b32';
      // 2026-12-17 (the first Santa Claus reel): a cloak's hood, a bishop's mitre, a Santa hat
      if (k === 'talukbong') {           // a hood: the face shows in its opening (back: the whole head covered)
        const hc = L.kulaySombrero || '#4a3b52', R = HR * 1.24, cy = hy - HR * .02, fx = side ? HR * .34 : turn * HR * .2;
        const ox = hx + fx, oy = hy + HR * .14, orx = HR * (side ? .62 : .8), ory = HR * .86;
        const outer = () => {
          c.moveTo(hx - R * 1.02, SY + .035);
          c.quadraticCurveTo(hx - R * 1.16, cy - R * .25, hx - R * .66 - (side ? R * .25 : 0), cy - R * .82);
          c.quadraticCurveTo(hx - (side ? R * .35 : 0), cy - R * 1.12, hx + R * .62, cy - R * .86);
          c.quadraticCurveTo(hx + R * 1.14, cy - R * .25, hx + R * 1.0, SY + .035);
          c.closePath();
        };
        c.save(); c.beginPath(); outer(); if (!back) { c.moveTo(ox + orx, oy); c.ellipse(ox, oy, orx, ory, 0, 0, TAU); }
        c.fillStyle = hc; c.fill('evenodd');
        c.beginPath(); outer(); if (!back) { c.moveTo(ox + orx, oy); c.ellipse(ox, oy, orx, ory, 0, 0, TAU); } c.clip('evenodd'); c.fillStyle = shade(hc, -.2); ell(c, hx + R * .55, cy + R * .2, R * .5, R * 1.1, .2); c.fill();   // the cloth's shade, not over the face
        c.restore();
        c.beginPath(); outer(); if (!back) { c.moveTo(ox + orx, oy); c.ellipse(ox, oy, orx, ory, 0, 0, TAU); } c.lineWidth = LW; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
        if (!back) {                     // the shadow the hood throws on the brow, and a fold at the rim
          c.save(); ell(c, ox, oy, orx, ory); c.clip(); const g = c.createLinearGradient(0, oy - ory, 0, oy - ory * .1);
          g.addColorStop(0, 'rgba(25,12,35,.62)'); g.addColorStop(1, 'rgba(25,12,35,0)'); c.fillStyle = g; c.fillRect(ox - orx, oy - ory, orx * 2, ory); c.restore();
          c.beginPath(); c.ellipse(ox, oy, orx * 1.1, ory * 1.08, 0, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = LW * .6; c.strokeStyle = shade(hc, -.35); c.stroke();
        }
        return;
      }
      if (k === 'mitra') {               // a bishop's mitre: a tall pointed hat, a gold band round the base, a gold cross
        const mc = L.kulaySombrero || '#f3ead2', gold = '#e6b84a', bx = side ? HR * .05 : turn * HR * .12, by = hy - HR * .45;
        const w = HR * (side ? .74 : .9), h = HR * 1.72;
        const sh = () => { c.beginPath(); c.moveTo(hx + bx - w, by); c.quadraticCurveTo(hx + bx - w * 1.08, by - h * .55, hx + bx, by - h); c.quadraticCurveTo(hx + bx + w * 1.08, by - h * .55, hx + bx + w, by); c.closePath(); };
        sh(); fs(c, mc, LW);
        c.save(); sh(); c.clip(); c.fillStyle = shade(mc, -.14); ell(c, hx + bx + w * .7, by - h * .35, w * .4, h * .6); c.fill();
        c.fillStyle = gold; c.fillRect(hx + bx - w * 1.2, by - HR * .3, w * 2.4, HR * .3); c.fillRect(hx + bx - HR * .07, by - h, HR * .14, h);
        c.restore(); sh(); fs(c, null, LW);
        if (!back) { const cx = hx + bx, cy2 = by - h * .52; c.fillStyle = gold; c.strokeStyle = INK; c.lineWidth = LW * .5;
          c.beginPath(); c.rect(cx - HR * .08, cy2 - HR * .3, HR * .16, HR * .6); c.rect(cx - HR * .24, cy2 - HR * .14, HR * .48, HR * .15); c.fill(); }
        return;
      }
      if (k === 'santa') {               // a Santa hat: a red cone flopping to one side, a white fur band, a pompom
        const red = L.kulaySombrero || '#c8202c', bx = side ? HR * .05 : turn * HR * .12, by = hy - HR * .55;
        c.save(); c.translate(hx + bx, by); if (side || diag) c.scale(-1, 1);   // the tip flops back, away from the heading
        const cone = () => { c.beginPath(); c.moveTo(-HR * 1.0, 0); c.bezierCurveTo(-HR * .95, -HR * 1.05, HR * .1, -HR * 1.5, HR * .72, -HR * 1.22);
          c.quadraticCurveTo(HR * 1.12, -HR * .98, HR * 1.28, -HR * .42); c.quadraticCurveTo(HR * .98, -HR * .72, HR * .72, -HR * .74); c.quadraticCurveTo(HR * .96, -HR * .38, HR * 1.0, 0); c.closePath(); };
        cone(); fs(c, red, LW);
        c.save(); cone(); c.clip(); c.fillStyle = shade(red, -.22); ell(c, HR * .75, -HR * .55, HR * .42, HR * .7, .4); c.fill();
        c.fillStyle = 'rgba(255,255,255,.18)'; ell(c, -HR * .35, -HR * .75, HR * .18, HR * .38, -.5); c.fill(); c.restore(); cone(); fs(c, null, LW);
        c.beginPath(); c.roundRect(-HR * 1.12, -HR * .22, HR * 2.24, HR * .44, HR * .21); fs(c, '#f7f4ee', LW);
        ell(c, HR * 1.28, -HR * .38, HR * .24, HR * .24); fs(c, '#f7f4ee', LW);
        c.restore();
        return;
      }
      if (k === 'cap') {
        c.beginPath(); c.arc(hx, hy - HR * (BIL ? .2 : .05), HR * 1.02, Math.PI * 1.05, -Math.PI * .05); c.closePath(); fs(c, col, LW);
        const vx = side ? HR * .8 : turn * HR * .5;
        ell(c, hx + vx, hy - HR * (BIL ? .3 : .1), side ? HR * .55 : HR * .7, HR * (BIL ? .12 : .14)); fs(c, shade(col, -.2), LW);
      } else if (k === 'helmet') {
        c.beginPath(); c.arc(hx, hy, HR * 1.12, Math.PI * .92, Math.PI * 2.08); c.closePath(); fs(c, col, LW);
        if (view === 'pahilisLikod') { c.beginPath(); c.roundRect(hx + HR * .6, hy - HR * .45, HR * .5, HR * .5, HR * .2); fs(c, 'rgba(160,200,230,.55)', LW); }   // the visor's edge, round the turned-away side
        else if (!side) { const vx = view === 'pahilis' ? turn * HR * .25 : 0; c.beginPath(); c.roundRect(hx + vx - HR * .8, hy - HR * .45, HR * 1.6, HR * .5, HR * .2); fs(c, 'rgba(160,200,230,.55)', LW); }
        else { c.beginPath(); c.roundRect(hx + HR * .2, hy - HR * .45, HR * .95, HR * .5, HR * .2); fs(c, 'rgba(160,200,230,.55)', LW); }
        ell(c, hx - HR * .3, hy - HR * .8, HR * .3, HR * .1, -.3); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill();
      } else if (k === 'hardhat') {       // a construction hard hat: a dome with a centre ridge and a brim all round
        const cc = L.kulaySombrero || '#f2c230';
        c.beginPath(); c.arc(hx, hy - HR * .18, HR * 1.0, Math.PI * 1.02, -Math.PI * .02); c.closePath(); fs(c, cc, LW);
        c.beginPath(); c.roundRect(hx - HR * .12 + (side ? HR * .1 : turn * HR * .2), hy - HR * 1.2, HR * .24, HR * 1.0, HR * .1); fs(c, shade(cc, -.12), LW * .7);
        const bx = side ? HR * .25 : turn * HR * .2;
        ell(c, hx + bx, hy - HR * .2, HR * (side ? 1.3 : 1.22), HR * .13); fs(c, shade(cc, -.08), LW);
        ell(c, hx - HR * .4, hy - HR * .75, HR * .22, HR * .09, -.4); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
      } else if (k === 'sarado') {       // a closed full-face helmet: the shell over the whole head, a dark visor hiding the face
        const vx = side ? HR * .35 : turn * HR * .3;
        ell(c, hx, hy + HR * .04, HR * 1.2, HR * 1.18); fs(c, col, LW);
        if (view === 'pahilisLikod') {   // the visor's edge, round the turned-away side, inside the shell
          c.save(); ell(c, hx, hy + HR * .04, HR * 1.2, HR * 1.18); c.clip(); c.beginPath(); c.roundRect(hx + HR * .62, hy - HR * .5, HR * .9, HR * .78, HR * .3); fs(c, '#141826', LW); c.restore();
          ell(c, hx, hy + HR * .04, HR * 1.2, HR * 1.18); fs(c, null, LW);
          ell(c, hx - HR * .35, hy - HR * .78, HR * .32, HR * .11, -.3); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
          return;
        }
        c.beginPath(); c.roundRect(hx + vx - HR * (side ? .55 : .8), hy - HR * .5, HR * (side ? 1.3 : 1.6), HR * .78, HR * .3); fs(c, '#141826', LW);
        c.save(); c.clip(); c.globalAlpha = .35; c.fillStyle = '#9fb4d8'; c.beginPath(); c.moveTo(hx + vx - HR * .6, hy - HR * .5); c.lineTo(hx + vx - HR * .3, hy - HR * .5); c.lineTo(hx + vx - HR * .75, hy + HR * .3); c.lineTo(hx + vx - HR * 1.0, hy + HR * .3); c.closePath(); c.fill(); c.restore();
        ell(c, hx - HR * .35, hy - HR * .78, HR * .32, HR * .11, -.3); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
      } else if (k === 'toga') {          // a graduation cap: the skull cap, the flat square board seen from a little above, a gold tassel
        const cc = L.kulaySombrero || '#1d1a24', sk = side ? HR * .1 : turn * HR * .25;
        c.beginPath(); c.arc(hx, hy - HR * .12, HR * 1.02, Math.PI * 1.06, -Math.PI * .06); c.closePath(); fs(c, cc, LW);
        const by = hy - HR * .95, bw = HR * 1.6, bh = HR * .34;
        c.beginPath(); c.moveTo(hx - bw + sk, by); c.lineTo(hx + sk * .5, by - bh); c.lineTo(hx + bw + sk, by); c.lineTo(hx + sk * 1.5, by + bh); c.closePath(); fs(c, shade(cc, .14), LW);
        ell(c, hx + sk, by, HR * .09, HR * .05); fs(c, '#ecbd52');
        const tx = hx + sk + bw * .72;
        c.beginPath(); c.moveTo(hx + sk, by); c.lineTo(tx, by + bh * .15); c.lineTo(tx, by + HR * .85); c.lineWidth = .009; c.strokeStyle = '#ecbd52'; c.stroke();
        c.beginPath(); c.moveTo(tx - .011, by + HR * .72); c.lineTo(tx + .011, by + HR * .72); c.lineTo(tx + .017, by + HR * 1.08); c.lineTo(tx - .017, by + HR * 1.08); c.closePath(); fs(c, '#ecbd52', LW * .6);
      }
      // 2026-12-16
      else if (k === 'salakot') {         // a wide woven cone hat sitting low on the head
        const sc = L.kulaySombrero || '#c9a25a', sx = side ? HR * .12 : turn * HR * .12, half = Math.min(HR * 1.78, .37);
        c.save(); (BIL ? () => headPath(hx, hy, turn, 0) : () => ell(c, hx, hy, HR, HR))(); c.clip(); ell(c, hx + sx, hy - HR * .34, half * .9, HR * .2); c.fillStyle = 'rgba(40,20,30,.2)'; c.fill(); c.restore();
        salakot(hx + sx, hy - HR * .55, half, HR * .13, HR * .95, sc);
      } else if (k === 'buntal') {        // a round straw hat with a coloured band
        const straw = '#e3cb8c', band = L.kulaySombrero || '#b23a2e', bx = side ? HR * .1 : turn * HR * .15, by = hy - HR * .6;
        c.save(); (BIL ? () => headPath(hx, hy, turn, 0) : () => ell(c, hx, hy, HR, HR))(); c.clip(); ell(c, hx + bx, by + HR * .25, HR * 1.1, HR * .18); c.fillStyle = 'rgba(40,20,30,.2)'; c.fill(); c.restore();
        ell(c, hx + bx, by, HR * 1.42, HR * .2); fs(c, straw, LW);
        const cr = () => { c.beginPath(); c.moveTo(hx + bx - HR * .78, by); c.bezierCurveTo(hx + bx - HR * .82, by - HR * .6, hx + bx - HR * .62, by - HR * .88, hx + bx - HR * .3, by - HR * .86); c.quadraticCurveTo(hx + bx, by - HR * .74, hx + bx + HR * .3, by - HR * .86); c.bezierCurveTo(hx + bx + HR * .62, by - HR * .88, hx + bx + HR * .82, by - HR * .6, hx + bx + HR * .78, by); c.quadraticCurveTo(hx + bx, by + HR * .1, hx + bx - HR * .78, by); c.closePath(); };
        cr(); fs(c, straw); c.save(); cr(); c.clip(); c.fillStyle = band; c.fillRect(hx - HR * 1.2, by - HR * .26, HR * 2.4, HR * .22);
        c.strokeStyle = 'rgba(150,110,50,.35)'; c.lineWidth = .003; for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(hx + bx + i * HR * .14, by - HR); c.lineTo(hx + bx + i * HR * .14 + HR * .2, by); c.stroke(); }
        c.restore(); shadow(c, cr, hx + bx - HR * .8, by - HR * .9, HR * 1.6, HR * .9, .1); cr(); fs(c, null, LW);
        c.beginPath(); c.ellipse(hx + bx, by, HR * 1.42, HR * .2, 0, .15, Math.PI - .15); c.lineWidth = .004; c.strokeStyle = 'rgba(150,110,50,.6)'; c.stroke();
      } else if (k === 'panyo') {         // a head scarf tied at the back of the neck (tuldok: true for white polka dots)
        const sc = L.kulaySombrero || '#c8322c';
        const sf = () => {
          c.beginPath();
          if (back) { c.arc(hx, hy, RH * 1.03, Math.PI * .95, Math.PI * .05, false); c.quadraticCurveTo(hx, hy + HR * .55, hx - RH * 1.0, hy + HR * .2); c.closePath(); }
          else if (side) { c.arc(hx, hy, RH * 1.03, Math.PI * .58, -Math.PI * .1); c.lineTo(hx + HR * .6, hy - HR * .5); c.quadraticCurveTo(hx - HR * .1, hy - HR * .3, hx - HR * .55, hy + HR * .58); c.closePath(); }
          else { c.arc(hx, hy, RH * 1.03, Math.PI * 1.02, -Math.PI * .02); c.quadraticCurveTo(hx + HR * .9, hy - HR * .38, hx + HR * .5, hy - HR * .52); c.quadraticCurveTo(hx + turn * HR * .2, hy - HR * .62, hx - HR * .5, hy - HR * .52); c.quadraticCurveTo(hx - HR * .9, hy - HR * .38, hx - HR * 1.04, hy - HR * .02); c.closePath(); }
        };
        sf(); fs(c, sc);
        if (L.tuldok) { c.save(); sf(); c.clip(); c.fillStyle = '#ffffff'; for (let i = -5; i <= 5; i++) for (let j = 0; j < 6; j++) { ell(c, hx + i * HR * .3 + (j % 2) * HR * .15, hy - HR * 1.05 + j * HR * .28, HR * .06, HR * .06); c.fill(); } c.restore(); }
        shadow(c, sf, hx - HR, hy - HR, HR * 2, HR * 1.2, .1); sf(); fs(c, null, LW);
        if (side) { const kx = hx - RH * .95, ky = hy + HR * .2; for (const [a, l] of [[1.9, .42], [2.4, .36]]) { c.beginPath(); c.moveTo(kx, ky); c.lineTo(kx + Math.cos(a) * HR * l, ky + Math.sin(a) * HR * l); c.lineTo(kx + Math.cos(a + .45) * HR * l * .8, ky + Math.sin(a + .45) * HR * l * .8); c.closePath(); fs(c, sc, LW * .7); } ell(c, kx, ky, HR * .1, HR * .09); fs(c, shade(sc, -.1), LW * .7); }
      } else if (k === 'pulis') {         // a police cap: a band, a wide flat crown, a black visor, a gold badge
        const cc = L.kulaySombrero || '#1d2742', vx = side ? HR * .55 : turn * HR * .3;
        c.beginPath(); c.roundRect(hx - HR * .98, hy - HR * .86, HR * 1.96, HR * .4, HR * .08); fs(c, cc, LW);
        c.fillStyle = '#111018'; c.fillRect(hx - HR * .97, hy - HR * .58, HR * 1.94, HR * .07);
        ell(c, hx + (side ? HR * .05 : turn * HR * .1), hy - HR * .9, HR * (side ? 1.05 : 1.16), HR * .27); fs(c, shade(cc, .1), LW);
        if (!back) {
          if (side) { c.beginPath(); c.moveTo(hx + HR * .7, hy - HR * .5); c.quadraticCurveTo(hx + HR * 1.35, hy - HR * .5, hx + HR * 1.3, hy - HR * .36); c.lineTo(hx + HR * .7, hy - HR * .4); c.closePath(); fs(c, '#141218', LW * .8); }
          else { c.beginPath(); c.ellipse(hx + vx, hy - HR * .5, HR * .78, HR * .18, 0, 0, Math.PI); c.closePath(); fs(c, '#141218', LW * .8); }
          const bx = hx + (side ? HR * .55 : vx * .7), by = hy - HR * .72;
          c.beginPath(); c.moveTo(bx, by - HR * .2); c.lineTo(bx + HR * .13, by - HR * .06); c.lineTo(bx + HR * .08, by + HR * .14); c.lineTo(bx - HR * .08, by + HR * .14); c.lineTo(bx - HR * .13, by - HR * .06); c.closePath(); fs(c, '#e2b84a', LW * .5);
        }
      } else if (k === 'nars') {          // a nurse's cap: a small white folded cap with a stripe
        const cc = L.kulaySombrero || '#fbfbf8', st = '#2f4a7a', sx = side ? -HR * .15 : turn * HR * .2, w0 = side ? .45 : .62, w1 = side ? .55 : .76;
        const cp = () => { c.beginPath(); c.moveTo(hx + sx - HR * w0, hy - HR * .74); c.lineTo(hx + sx + HR * w0, hy - HR * .74); c.lineTo(hx + sx + HR * w1, hy - HR * 1.16); c.quadraticCurveTo(hx + sx, hy - HR * 1.08, hx + sx - HR * w1, hy - HR * 1.16); c.closePath(); };
        cp(); fs(c, cc); c.save(); cp(); c.clip(); c.fillStyle = st; c.fillRect(hx - HR * 1.2, hy - HR * 1.02, HR * 2.4, HR * .06); c.restore(); cp(); fs(c, null, LW * .8);
        if (!back && !side) { c.fillStyle = '#d23b3b'; c.fillRect(hx + sx - HR * .03, hy - HR * .95, HR * .06, HR * .16); c.fillRect(hx + sx - HR * .08, hy - HR * .9, HR * .16, HR * .06); }
      } else if (k === 'belo') {          // a veil: over the head and down the back (a dark one gets a nun's white band)
        if (back) return;
        const vc = L.kulaySombrero || '#fbfaf6', dark = lum(vc) < .45, w = RH * 1.1;
        const vf = () => {
          c.beginPath();
          if (side) { c.arc(hx, hy, w, Math.PI * .55, -Math.PI * .1); c.quadraticCurveTo(hx + HR * .7, hy - HR * .5, hx + HR * .45, hy - HR * .55); c.quadraticCurveTo(hx - HR * .2, hy - HR * .4, hx - HR * .55, hy + HR * 1.1); c.closePath(); return; }
          c.moveTo(hx - w, hy + HR * 1.15); c.lineTo(hx - w, hy); c.arc(hx, hy, w, Math.PI, 0); c.lineTo(hx + w, hy + HR * 1.15);
          c.lineTo(hx + HR * .84, hy + HR * 1.05); c.quadraticCurveTo(hx + HR * .9, hy - HR * .1, hx + HR * .6, hy - HR * .5); c.quadraticCurveTo(hx, hy - HR * .78, hx - HR * .6, hy - HR * .5); c.quadraticCurveTo(hx - HR * .9, hy - HR * .1, hx - HR * .84, hy + HR * 1.05); c.closePath();
        };
        c.save(); if (!dark) c.globalAlpha *= .86; vf(); c.fillStyle = vc; c.fill(); c.restore(); vf(); fs(c, null, LW * .8);
        if (!side) {
          c.beginPath(); c.moveTo(hx + HR * .84, hy + HR * 1.0); c.quadraticCurveTo(hx + HR * .9, hy - HR * .1, hx + HR * .6, hy - HR * .5); c.quadraticCurveTo(hx, hy - HR * .78, hx - HR * .6, hy - HR * .5); c.quadraticCurveTo(hx - HR * .9, hy - HR * .1, hx - HR * .84, hy + HR * 1.0);
          if (dark) { c.lineWidth = HR * .13; c.strokeStyle = '#f6f4ee'; c.stroke(); }
          else { c.lineWidth = HR * .05; c.strokeStyle = 'rgba(230,220,205,.9)'; c.setLineDash([HR * .05, HR * .05]); c.stroke(); c.setLineDash([]); }
        }
      } else if (k === 'putong') {        // a wrapped head cloth with folds and a tucked end
        const cc = L.kulaySombrero || '#a8322c', sx = side ? -HR * .05 : turn * HR * .1;
        const pt = () => { c.beginPath(); c.moveTo(hx - RH * 1.06, hy - HR * .3); c.bezierCurveTo(hx - RH * 1.15, hy - HR * 1.15, hx - HR * .4, hy - HR * 1.3, hx + sx, hy - HR * 1.22); c.bezierCurveTo(hx + HR * .4, hy - HR * 1.3, hx + RH * 1.15, hy - HR * 1.15, hx + RH * 1.06, hy - HR * .3); c.quadraticCurveTo(hx, hy - HR * .5, hx - RH * 1.06, hy - HR * .3); c.closePath(); };
        pt(); fs(c, cc); c.save(); pt(); c.clip(); c.strokeStyle = shade(cc, -.22); c.lineWidth = .006;
        for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(hx - RH * 1.1, hy - HR * (.45 + i * .2)); c.quadraticCurveTo(hx, hy - HR * (.75 + i * .2), hx + RH * 1.1, hy - HR * (.55 + i * .22)); c.stroke(); }
        c.restore(); shadow(c, pt, hx - HR, hy - HR * 1.3, HR * 2, HR, .1); pt(); fs(c, null, LW);
        const pl = side || view === 'pahilis', kx = side ? hx - RH * .95 : pl ? hx - RH * .82 : hx + RH * .82; c.beginPath(); c.moveTo(kx, hy - HR * .5); c.quadraticCurveTo(kx + (pl ? -1 : 1) * HR * .3, hy - HR * .3, kx + (pl ? -1 : 1) * HR * .15, hy + HR * .05); c.lineTo(kx - (pl ? -1 : 1) * HR * .05, hy - HR * .3); c.closePath(); fs(c, shade(cc, -.08), LW * .7);
      }
    }
    // the old look's face
    function face(f, fx, hy, turn, t) {
      const ey = hy + HR * .05, gap = HR * .4 * (1 - Math.abs(turn) * .35);
      const look = f.tingin || [0, 0];
      const blink = f.kurap ?? blinkAt(t, L.taas * 13);
      const kind = f.mata || 'normal';
      const eyesAt = side ? [fx + HR * .22] : [fx - gap, fx + gap].filter((x, i) => !(turn > .8 && i === 0) && !(turn < -.8 && i === 1));
      for (const [i, x] of eyesAt.entries()) {
        const far = !side && ((turn > .3 && i === 0) || (turn < -.3 && i === 1));
        const rx = HR * .21 * (far ? .8 : 1) * (side ? .8 : 1), ry = HR * .26;
        c.lineCap = 'round';
        if (kind === 'masaya') { c.beginPath(); c.arc(x, ey + ry * .3, rx * .8, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = LW * 1.1; c.strokeStyle = INK; c.stroke(); continue; }
        if (kind === 'pikit' || blink >= 1) { c.beginPath(); c.moveTo(x - rx * .8, ey); c.quadraticCurveTo(x, ey + ry * .35, x + rx * .8, ey); c.lineWidth = LW; c.strokeStyle = INK; c.stroke(); continue; }
        if (kind === 'itim') { ell(c, x, ey, rx * 1.08, ry * 1.12); fs(c, '#050308', LW * .9); ell(c, x - rx * .3, ey - ry * .4, rx * .16, rx * .16); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); continue; }   // all black, no white: not human
        if (kind === 'x') { c.beginPath(); c.moveTo(x - rx * .7, ey - rx * .7); c.lineTo(x + rx * .7, ey + rx * .7); c.moveTo(x + rx * .7, ey - rx * .7); c.lineTo(x - rx * .7, ey + rx * .7); c.lineWidth = LW * 1.2; c.strokeStyle = INK; c.stroke(); continue; }
        const big = kind === 'gulat' ? 1.25 : 1;
        ell(c, x, ey, rx * big, ry * big); fs(c, '#ffffff', LW * .9);
        c.save(); ell(c, x, ey, rx * big, ry * big); c.clip();
        const pr = kind === 'gulat' ? rx * .38 : rx * .62;
        const px = x + (side ? .35 : look[0]) * rx * .55, py = ey + look[1] * ry * .45 + ry * .08;
        ell(c, px, py, pr, pr * 1.1); c.fillStyle = INK; c.fill();
        ell(c, px - pr * .35, py - pr * .4, pr * .32, pr * .32); c.fillStyle = '#fff'; c.fill();
        // lids: duda (narrowed, suspicious), antok (sleepy), galit (angry)
        const lid = Math.max(kind === 'duda' ? .55 : kind === 'antok' ? .5 : kind === 'galit' ? .4 : 0, blink > 0 ? .6 : 0);   // a half blink
        if (lid) { c.fillStyle = skin; c.fillRect(x - rx * 1.3, ey - ry * 1.3, rx * 2.6, ry * 2 * lid + ry * .3); c.beginPath(); c.moveTo(x - rx * 1.2, ey - ry + ry * 2 * lid); c.lineTo(x + rx * 1.2, ey - ry + ry * 2 * lid + (kind === 'galit' ? (i ? -1 : 1) * ry * .3 : 0)); c.lineWidth = LW; c.strokeStyle = INK; c.stroke(); }
        c.restore();
      }
      // brows: kilay > 0 raises the inner ends (sad, worried), < 0 lowers them (angry)
      const ka = f.kilay ?? (kind === 'galit' ? -.45 : kind === 'gulat' ? .15 : 0), up = (f.taasKilay || 0) + (kind === 'gulat' ? .5 : 0);
      for (const [i, x] of eyesAt.entries()) {
        const sdx = side ? 1 : (i === 0 && eyesAt.length === 2 ? -1 : (eyesAt.length === 2 ? 1 : (turn > 0 ? 1 : -1)));
        c.save(); c.translate(x, ey - HR * .38 - up * HR * .12); c.rotate(sdx * ka);   // canvas y points down: +ka on the left brow (sdx -1) turns it up toward the middle
        c.beginPath(); c.moveTo(-HR * .17, HR * .02); c.quadraticCurveTo(0, -HR * .05, HR * .17, HR * .02);
        c.lineWidth = LW * 1.15; c.strokeStyle = old ? '#8f8a8e' : INK; c.lineCap = 'round'; c.stroke(); c.restore();
      }
      if (L.salamin) for (const x of eyesAt) { ell(c, x, ey, HR * .3, HR * .3); c.lineWidth = LW * .8; c.strokeStyle = '#3b3340'; c.stroke(); }
      if (L.salamin && eyesAt.length === 2) { c.beginPath(); c.moveTo(eyesAt[0] + HR * .3, ey); c.lineTo(eyesAt[1] - HR * .3, ey); c.stroke(); }
      // nose
      const nx = side ? fx + HR * .62 : fx, ny = hy + HR * .3;
      c.beginPath(); if (side) { c.moveTo(nx - HR * .05, ny - HR * .12); c.quadraticCurveTo(nx + HR * .16, ny, nx - HR * .02, ny + HR * .06); } else { c.arc(nx, ny, HR * .07, .3, Math.PI - .3); }
      c.lineWidth = LW * .9; c.strokeStyle = INK; c.stroke();
      if (f.pisngi || L.pisngi) for (const x of eyesAt) { ell(c, x + (side ? .01 : 0), ey + HR * .42, HR * .16, HR * .08); c.fillStyle = 'rgba(232,96,96,.35)'; c.fill(); }
      if (old) { c.beginPath(); for (const x of eyesAt) { c.moveTo(x + HR * .25, ey + HR * .05); c.lineTo(x + HR * .34, ey + HR * .1); } c.lineWidth = .004; c.strokeStyle = 'rgba(60,30,30,.5)'; c.stroke(); }
      beardAndMouth(f, fx, hy, turn, t, eyesAt, hy + HR * .62, side ? fx + HR * .38 : fx);
      // extras: sweat drop, tears, anger mark
      if (f.pawis) { const sx = fx + HR * .85, sy = hy - HR * .35 + ((t * .8) % 1) * HR * .15; c.beginPath(); c.moveTo(sx, sy - HR * .2); c.quadraticCurveTo(sx + HR * .13, sy, sx, sy + HR * .1); c.quadraticCurveTo(sx - HR * .13, sy, sx, sy - HR * .2); fs(c, '#9fd6f5', LW * .7); }
      if (f.luha) for (const x of eyesAt) { const ty = ey + HR * .25 + ((t * 1.3 + x * 9) % 1) * HR * .5; ell(c, x + HR * .12, ty, HR * .06, HR * .09); fs(c, '#8fd0f7', LW * .6); }
      if (f.galit) { const ax = fx + HR * .62, ay = hy - HR * .62; c.save(); c.translate(ax, ay); c.rotate(.3); c.strokeStyle = '#e0392f'; c.lineWidth = LW * 1.4; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.moveTo(a * HR * .05, b * HR * .2); c.quadraticCurveTo(a * HR * .05, b * HR * .05, a * HR * .2, b * HR * .05); c.stroke(); } c.restore(); }
    }
    // a long beard, the mustache, the mouth, the toothbrush (both looks; bilog's mouth is smaller: MS)
    function beardAndMouth(f, fx, hy, turn, t, eyesAt, my, mx) {
      // a long beard (balbas: its colour), under the mouth
      if (L.balbas) { const bx = side ? fx + HR * .3 : fx; c.beginPath(); c.moveTo(bx - HR * .78, hy + HR * .2); c.quadraticCurveTo(bx - HR * .95, hy + HR * 1.4, bx - HR * .1, hy + HR * 2.6); c.quadraticCurveTo(bx, hy + HR * 2.75, bx + HR * .1, hy + HR * 2.6); c.quadraticCurveTo(bx + HR * .95, hy + HR * 1.4, bx + HR * .78, hy + HR * .2); c.quadraticCurveTo(bx, hy + HR * .75, bx - HR * .78, hy + HR * .2); fs(c, L.balbas, LW * .8); c.strokeStyle = 'rgba(120,110,100,.5)'; c.lineWidth = .004; for (const k of [-.4, 0, .4]) { c.beginPath(); c.moveTo(bx + k * HR, hy + HR * 1.0); c.quadraticCurveTo(bx + k * HR * 1.1, hy + HR * 1.8, bx + k * HR * .4, hy + HR * 2.3); c.stroke(); } }
      // mustache
      if (L.bigote) { c.beginPath(); const bx = side ? fx + HR * (BIL ? .3 : .45) : fx, by = my - HR * (BIL ? .17 : .1), w = HR * .3 * (BIL ? .8 : 1); c.moveTo(bx - w, by); c.quadraticCurveTo(bx, by - HR * .2, bx + w, by); c.quadraticCurveTo(bx, by - HR * .08, bx - w, by); fs(c, L.balbas || (old ? '#bdb7b9' : hairC), LW * .7); }
      // mouth: ngiti smile, tuwa open grin, seryoso flat, simangot frown, o surprised, ngisi smirk, kulot a nervous wavy
      // line, salita (talk with buka 0..1; bibig.js adds patinig 'a' | 'e' | 'o' for the vowel's shape and sigla < 0 for
      // sad talk with the corners down)
      let m = f.bibig || 'ngiti'; const open = clamp(f.buka ?? 0);
      c.lineWidth = LW; c.strokeStyle = INK; c.lineCap = 'round';
      if (open > .05 && (m === 'salita' || m === 'ngiti' || m === 'seryoso' || m === 'simangot')) m = 'salita';
      else if (m === 'salita' && f.patinig) m = f.sigla < 0 ? 'simangot' : 'seryoso';    // bibig.js: the lips shut on m, b, p
      const R = HR * MS;
      if (m === 'ngiti') { c.beginPath(); c.arc(mx, my - R * .25, R * .28, .55, Math.PI - .55); c.stroke(); }
      else if (m === 'seryoso') { c.beginPath(); c.moveTo(mx - R * .16, my); c.lineTo(mx + R * .16, my); c.stroke(); }
      else if (m === 'simangot') { c.beginPath(); c.arc(mx, my + R * .25, R * .24, Math.PI + .7, -.7); c.stroke(); }
      else if (m === 'ngisi') { c.beginPath(); c.moveTo(mx - R * .2, my + R * .02); c.quadraticCurveTo(mx + R * .05, my + R * .1, mx + R * .25, my - R * .1); c.stroke(); }
      else if (m === 'ngisiLaki') {     // a wide closed grin, teeth showing, the corners pulled high: wrong
        const w = R * .58, mp = () => { c.beginPath(); c.moveTo(mx - w, my - R * .2); c.quadraticCurveTo(mx, my + R * .42, mx + w, my - R * .2); c.quadraticCurveTo(mx, my + R * .16, mx - w, my - R * .2); c.closePath(); };
        mp(); fs(c, '#f4f0e6'); c.save(); mp(); c.clip(); c.strokeStyle = 'rgba(40,30,40,.75)'; c.lineWidth = LW * .55;
        for (let k = -4; k <= 4; k++) { const x = mx + k * w / 5; c.beginPath(); c.moveTo(x, my - R * .3); c.lineTo(x, my + R * .4); c.stroke(); }
        c.beginPath(); c.moveTo(mx - w, my - R * .02); c.quadraticCurveTo(mx, my + R * .28, mx + w, my - R * .02); c.stroke(); c.restore(); mp(); fs(c, null, LW);
      }
      else if (m === 'kulot') { c.beginPath(); c.moveTo(mx - R * .2, my + R * .02); for (let k = 1; k <= 4; k++) c.quadraticCurveTo(mx - R * .2 + (k - .5) * R * .1, my + (k % 2 ? -R * .07 : R * .09), mx - R * .2 + k * R * .1, my + R * .02); c.stroke(); }
      else if (m === 'o' || (m === 'salita' && f.patinig === 'o')) {      // o: round; talking on o or u: rounder as it opens
        const O = m === 'o', rx = R * (O ? .11 : .07 + .05 * open), ry = R * (O ? .15 : .06 + .14 * open), oy = my + R * .04;
        const [ty, trx, tr] = O ? [my + R * .17, R * .09, R * .06] : [oy + ry * .87, rx * .82, ry * .4];    // the tongue
        ell(c, mx, oy, rx, ry); fs(c, '#6b2330', LW); if (BIL) { c.save(); ell(c, mx, oy, rx, ry); c.clip(); ell(c, mx, ty, trx, tr); c.fillStyle = '#e46f7d'; c.fill(); c.restore(); ell(c, mx, oy, rx, ry); fs(c, null, LW); }
      }
      else if (m === 'tuwa' || m === 'salita' || m === 'sigaw') {
        const e = m === 'salita' && f.patinig === 'e';                   // e and i: wider and flatter, the teeth showing
        const h = m === 'tuwa' ? R * .3 : m === 'sigaw' ? R * .42 : R * (.06 + .26 * open) * (e ? .6 : 1), w = m === 'sigaw' ? R * .26 : R * .3 * (e ? 1.18 : 1);
        const cy = m === 'salita' && f.sigla < 0 ? R * .05 : -R * .04, top = m === 'salita' && f.sigla < 0 ? my - R * .03 : my;   // sad: the corners down
        const mp = () => { c.beginPath(); c.moveTo(mx - w, my + cy); c.quadraticCurveTo(mx, top, mx + w, my + cy); c.quadraticCurveTo(mx + w * .8, my + h, mx, my + h * 1.05); c.quadraticCurveTo(mx - w * .8, my + h, mx - w, my + cy); c.closePath(); };
        mp(); fs(c, '#6b2330'); c.save(); mp(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - w, my - R * .08, w * 2, R * .1); ell(c, mx, my + h, w * .55, h * .4); c.fillStyle = '#e46f7d'; c.fill(); c.restore(); mp(); fs(c, null, LW);
      }
      // brushing: a toothbrush handle out of the mouth's corner (sipilyo: its colour) and foam (bulaBibig 0..1)
      if (f.sipilyo) { const sx = side ? mx + HR * .05 : mx + HR * .12, a = side ? .25 : -.35; c.save(); c.translate(sx, my + HR * .04); c.rotate(a + Math.sin(t * 26) * .05); c.beginPath(); c.roundRect(0, -HR * .045, HR * 1.05, HR * .09, HR * .04); fs(c, f.sipilyo, LW * .7); c.restore(); }
      if (f.bulaBibig) { c.fillStyle = '#ffffff'; c.strokeStyle = 'rgba(160,190,210,.9)'; c.lineWidth = LW * .45; for (const [dx, dy, r] of [[-.2, .06, .09], [.02, .12, .1], [.22, .05, .08], [-.08, -.04, .07], [.14, -.05, .06]]) { if (r * 10 > f.bulaBibig * 10 + .6) continue; ell(c, mx + dx * HR * (side ? .6 : 1), my + dy * HR, r * HR, r * HR * .85); c.fill(); c.stroke(); } }
    }
    // the new look's face: ring eyes (or dot eyes), short thick brows, blush, a small mouth, no nose
    function faceB(f, fx, hy, turn, t) {
      const GE = KIN && !DOT;                     // kinang's glossy eyes, set a little lower and closer
      const ey = hy + HR * (GE ? .08 : .02), gap = HR * (DOT ? .3 : GE ? .3 : .32) * (1 - Math.abs(turn) * .3);
      const kind = f.mata || 'normal';
      const look = f.tingin || (kind === 'duda' ? [.6, 0] : kind === 'antok' ? [0, .45] : [0, 0]);   // duda: a side-eye; antok: heavy, looking down
      const blink = f.kurap ?? blinkAt(t, L.taas * 13);
      const eyesAt = side ? [fx + HR * .2] : [fx - gap, fx + gap].filter((x, i) => !(turn > .8 && i === 0) && !(turn < -.8 && i === 1));
      const mx = side ? fx + HR * .34 : fx, my = hy + HR * (GE ? .52 : .47);
      // blush first, under the eyes (pisngi: false turns it off)
      if ((f.pisngi ?? L.pisngi ?? true) && !DOT || (DOT && (f.pisngi || L.pisngi))) for (const [i, x] of eyesAt.entries()) { const o = side ? HR * .05 : (eyesAt.length === 2 ? (i ? 1 : -1) : 0) * HR * (GE ? .13 : .07); ell(c, x + o, ey + HR * (GE ? .31 : .37), HR * (GE ? .15 : .17), HR * (GE ? .085 : .095)); c.fillStyle = GE ? 'rgba(240,104,130,.45)' : 'rgba(240,112,138,.35)'; c.fill(); }
      if (old) {            // wrinkles: bags under the eyes, lines down the cheeks
        c.lineWidth = .0045; c.strokeStyle = 'rgba(90,60,70,.5)'; c.lineCap = 'round';
        for (const x of eyesAt) { c.beginPath(); c.arc(x, ey + HR * .1, HR * .2, .5, Math.PI - .5); c.stroke(); }
        for (const sx of side ? [-1] : [-1, 1]) { const bx = mx + sx * HR * .3; c.beginPath(); c.moveTo(bx - sx * HR * .02, hy + HR * .22); c.quadraticCurveTo(bx + sx * HR * .07, hy + HR * .4, bx + sx * HR * .01, hy + HR * .56); c.stroke(); }
        if (!side) for (const sx of [-1, 1]) { const x = fx + sx * (gap + HR * .3); c.beginPath(); c.moveTo(x, ey - HR * .06); c.lineTo(x + sx * HR * .09, ey - HR * .1); c.moveTo(x, ey + HR * .01); c.lineTo(x + sx * HR * .1, ey + HR * .02); c.stroke(); }
      }
      for (const [i, x] of eyesAt.entries()) {
        const far = !side && ((turn > .3 && i === 0) || (turn < -.3 && i === 1));
        const re = HR * .24 * (far ? .85 : 1) * (side ? .9 : 1);
        c.lineCap = 'round';
        if (kind === 'masaya') { c.beginPath(); c.arc(x, ey + re * .5, re * (DOT ? .6 : .8), Math.PI * 1.12, Math.PI * 1.88); c.lineWidth = LW * 1.25; c.strokeStyle = INK; c.stroke(); continue; }
        if (kind === 'pikit' || blink >= 1) { c.beginPath(); c.moveTo(x - re * (DOT ? .55 : .8), ey); c.quadraticCurveTo(x, ey + re * .4, x + re * (DOT ? .55 : .8), ey); c.lineWidth = LW * 1.15; c.strokeStyle = INK; c.stroke(); continue; }
        if (kind === 'itim') { ell(c, x, ey, re * 1.05, re * 1.12); fs(c, '#050308', LW * .9); ell(c, x - re * .3, ey - re * .4, re * .15, re * .15); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); continue; }   // all black, no white: not human
        if (kind === 'x') { c.beginPath(); c.moveTo(x - re * .65, ey - re * .65); c.lineTo(x + re * .65, ey + re * .65); c.moveTo(x + re * .65, ey - re * .65); c.lineTo(x - re * .65, ey + re * .65); c.lineWidth = LW * 1.25; c.strokeStyle = INK; c.stroke(); continue; }
        const lid = Math.max(kind === 'duda' ? .5 : kind === 'antok' ? .62 : kind === 'galit' ? .4 : 0, blink > 0 ? .6 : 0);   // a half blink
        // the lid: face colour down to a line (galit: slanted down to the nose, mirrored on the two eyes)
        const lidLine = (cx, cy, rx, ry) => {
          const sl = kind === 'galit' && !side ? (eyesAt.length === 2 ? (i ? -1 : 1) : (turn > 0 ? 1 : -1)) * ry * .5 : kind === 'galit' ? ry * .45 : 0, y0 = cy - ry + ry * 2 * lid;
          const yl = y0 - sl / 2, yr = y0 + sl / 2;
          c.beginPath(); c.moveTo(cx - rx * 1.4, cy - ry * 1.5); c.lineTo(cx + rx * 1.4, cy - ry * 1.5); c.lineTo(cx + rx * 1.4, yr + sl * .15); c.lineTo(cx - rx * 1.4, yl - sl * .15); c.closePath(); c.fillStyle = FACEC; c.fill();
          c.beginPath(); c.moveTo(cx - rx * 1.25, yl - sl * .125); c.lineTo(cx + rx * 1.25, yr + sl * .125); c.lineWidth = LW * 1.1; c.strokeStyle = INK; c.stroke();
        };
        if (DOT) {          // dot eyes: small solid ink dots; gulat: the dot shrinks and a white ring opens round it
          const dx = (side ? .3 : look[0]) * re * .45, dy = look[1] * re * .4;
          if (kind === 'gulat') { ell(c, x, ey, re * .82, re * .86); fs(c, '#ffffff', LW * .95); ell(c, x + dx * .6, ey + dy * .6, re * .2, re * .22); c.fillStyle = INK; c.fill(); continue; }
          const rx = re * .36, ry = re * .46, px = x + dx, py = ey + dy;
          if (!lid) { ell(c, px, py, rx, ry); c.fillStyle = INK; c.fill(); continue; }
          // a half-closed dot: only the part under the lid line shows (no face-coloured patch over the shading)
          const y0 = py - ry + ry * 2.3 * lid - ry * .1, sl = kind === 'galit' ? (eyesAt.length === 2 ? (i ? -1 : 1) : 1) * ry * .4 : 0, k = sl / (re * 1.24), yAt = X => y0 + (X - (x - re * .62)) * k;
          c.save(); c.beginPath(); c.moveTo(x - re * 1.5, yAt(x - re * 1.5)); c.lineTo(x + re * 1.5, yAt(x + re * 1.5)); c.lineTo(x + re * 1.5, ey + re * 2); c.lineTo(x - re * 1.5, ey + re * 2); c.closePath(); c.clip();
          ell(c, px, py, rx, ry); c.fillStyle = INK; c.fill(); c.restore();
          c.beginPath(); c.moveTo(x - re * .62, y0); c.lineTo(x + re * .62, y0 + sl); c.lineWidth = LW * 1.25; c.strokeStyle = INK; c.lineCap = 'round'; c.stroke();
          continue;
        }
        if (GE) {           // kinang: a white eye, a brown iris filling most of it, a dark pupil, two catchlights, a heavy lash line
          const big = kind === 'gulat' ? 1.12 : 1, rx = re * .92 * big, ry = re * big;
          ell(c, x, ey, rx, ry); fs(c, '#ffffff');
          c.save(); ell(c, x, ey, rx, ry); c.clip();
          const ir = rx * (kind === 'gulat' ? .58 : .86), ix = x + (side ? .3 : look[0]) * rx * .3, iy = ey + look[1] * ry * .3 + ry * .06;
          const g = c.createLinearGradient(0, iy - ir, 0, iy + ir); g.addColorStop(0, IRIS[0]); g.addColorStop(1, IRIS[1]);
          ell(c, ix, iy, ir, ir * 1.04); c.fillStyle = g; c.fill();
          ell(c, ix, iy + ir * .04, ir * .48, ir * .5); c.fillStyle = '#1b0e08'; c.fill();
          c.fillStyle = '#ffffff'; ell(c, ix - ir * .34, iy - ir * .36, ir * .3, ir * .3); c.fill(); ell(c, ix + ir * .36, iy + ir * .34, ir * .13, ir * .13); c.fill();
          if (lid) lidLine(x, ey, rx, ry);
          c.restore();
          ell(c, x, ey, rx, ry); fs(c, null, LW * .85);
          if (!lid) {
            c.beginPath(); c.ellipse(x, ey, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = LW * 2; c.strokeStyle = INK; c.lineCap = 'round'; c.stroke();
            if (FEM) {        // two lashes at the outer corner
              const o = side ? -1 : eyesAt.length === 2 ? (i ? 1 : -1) : (turn > 0 ? -1 : 1);
              c.beginPath(); c.moveTo(x + o * rx * .8, ey - ry * .58); c.lineTo(x + o * rx * 1.22, ey - ry * .92); c.moveTo(x + o * rx * .95, ey - ry * .28); c.lineTo(x + o * rx * 1.38, ey - ry * .46);
              c.lineWidth = LW * 1.2; c.stroke();
            }
          }
          continue;
        }
        // ring eyes: a white circle, a black ring, a solid black pupil (no catchlight)
        const big = kind === 'gulat' ? 1.2 : 1;
        ell(c, x, ey, re * big, re * big); fs(c, '#ffffff', LW * 1.05);
        c.save(); ell(c, x, ey, re * big, re * big); c.clip();
        const pr = kind === 'gulat' ? re * .3 : re * .5;
        const px = x + (side ? .3 : look[0]) * re * .42, py = ey + look[1] * re * .42;
        ell(c, px, py, pr, pr); c.fillStyle = INK; c.fill();
        if (lid) lidLine(x, ey, re * big, re * big);
        c.restore();
        ell(c, x, ey, re * big, re * big); fs(c, null, LW * 1.05);
      }
      // brows: short, thick and rounded (dot eyes: longer, heavier and more mobile). kilay > 0 worried or sad, < 0 angry.
      // Drawn after the hair (drawHead calls them), so a fringe never hides them; under a ghost's tangled hair, before it
      const brows = () => {
      const ka = (f.kilay ?? (kind === 'galit' ? -.45 : kind === 'gulat' ? .15 : 0)) * (DOT ? 1.35 : 1), up = (f.taasKilay || 0) + (kind === 'gulat' ? .5 : 0);
      for (const [i, x] of eyesAt.entries()) {
        const sdx = side ? 1 : (i === 0 && eyesAt.length === 2 ? -1 : (eyesAt.length === 2 ? 1 : (turn > 0 ? 1 : -1)));
        const bl = HR * (DOT ? .2 : GE ? .17 : .15), by = ey - HR * (DOT ? .3 : GE ? .41 : .39) - up * HR * (DOT ? .17 : .12);
        c.save(); c.translate(x, by); c.rotate(sdx * ka);
        c.beginPath(); c.moveTo(-bl, HR * .025); c.quadraticCurveTo(0, -HR * (GE ? .07 : .05), bl, HR * .025);   // kinang: thin and arched
        c.lineWidth = HR * (DOT ? .115 : GE ? .042 : .085); c.strokeStyle = old ? '#9a959b' : INK; c.lineCap = 'round'; c.stroke(); c.restore();
      }
      };
      if (L.salamin) { const r = HR * (DOT ? .25 : .32); for (const x of eyesAt) { ell(c, x, ey, r, r * .94); c.lineWidth = LW * .85; c.strokeStyle = '#3b3340'; c.stroke(); } if (eyesAt.length === 2) { c.beginPath(); c.moveTo(eyesAt[0] + r, ey); c.quadraticCurveTo(fx, ey - HR * .06, eyesAt[1] - r, ey); c.stroke(); } }
      beardAndMouth(f, fx, hy, turn, t, eyesAt, my, mx);
      // extras: sweat drop, tears, anger mark
      if (f.pawis) { const sx = fx + HR * .85, sy = hy - HR * .35 + ((t * .8) % 1) * HR * .15; c.beginPath(); c.moveTo(sx, sy - HR * .2); c.quadraticCurveTo(sx + HR * .13, sy, sx, sy + HR * .1); c.quadraticCurveTo(sx - HR * .13, sy, sx, sy - HR * .2); fs(c, '#9fd6f5', LW * .7); }
      if (f.luha) for (const x of eyesAt) { const ty = ey + HR * .22 + ((t * 1.3 + x * 9) % 1) * HR * .5; ell(c, x + HR * .1, ty, HR * .06, HR * .09); fs(c, '#8fd0f7', LW * .6); }
      if (f.galit) { const ax = fx + HR * .62, ay = hy - HR * .62; c.save(); c.translate(ax, ay); c.rotate(.3); c.strokeStyle = '#e0392f'; c.lineWidth = LW * 1.4; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.moveTo(a * HR * .05, b * HR * .2); c.quadraticCurveTo(a * HR * .05, b * HR * .05, a * HR * .2, b * HR * .05); c.stroke(); } c.restore(); }
      if (L.buhok === 'gusot') { brows(); return null; }
      return brows;
    }
    // emote marks drawn on the card by the head (bilog): kislap (sparkles, proud or smug), ugat (a bold red anger vein in
    // the hair's corner), tanong (a question mark at the head's top corner)
    function emote(f, fx, hy, t) {
      if (f.kislap) {
        const tw2 = k => .85 + .25 * Math.sin(t * 6 + k * 2.1);
        for (const [k, x, y, r] of [[0, HR * 1.32, hy - HR * .62, HR * .2], [1, HR * 1.5, hy - HR * .08, HR * .13], [2, -HR * 1.34, hy - HR * .74, HR * .15]]) bituin(c, x, y, r * tw2(k), '#ffd23a');
      }
      if (f.ugat) {
        const ax = fx + HR * .58 * (side ? .6 : 1), ay = hy - HR * .68, s2 = HR * (f.ugat > 1 ? f.ugat : 1);
        c.save(); c.translate(ax, ay); c.rotate(.25); c.lineCap = 'round';
        for (const [col, w] of [[INK, LW * 3.1], ['#e8262a', LW * 1.9]]) { c.strokeStyle = col; c.lineWidth = w; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.moveTo(a * s2 * .07, b * s2 * .26); c.quadraticCurveTo(a * s2 * .07, b * s2 * .07, a * s2 * .26, b * s2 * .07); c.stroke(); } }
        c.restore();
      }
      if (f.tanong) {
        const x = HR * 1.22, y = hy - HR * 1.08;
        c.font = `900 ${HR * .75}px Cap, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.lineWidth = HR * .14; c.strokeStyle = INK; c.strokeText('?', x, y); c.fillStyle = '#ffffff'; c.fillText('?', x, y);
      }
    }
  }

  // set: pose (a name in POSES, a pose object or a function of t), view ('harap' | 'pahilis' | 'gilid' | 'pahilisLikod'
  // | 'likod'; a pose's views, when it has them, lists the ones it draws well in), flip (1 faces its right, -1 its left),
  // mukha (face), hawak (a prop in the right hand), hawakKaliwa (the left), hawakAng (turns the new long props), alpha,
  // lean, bob, t (for blinks and waves), papunta (the heading in the root's parent space, 0 = +Z, PI/2 = +X: turns on
  // the automatic view, which harap(camera) picks from the heading and the camera among the pose's views; a view in the
  // same call wins, and a view alone or papunta: null turns it off; lying (higa > 0) ignores view and flip, so pass ulo).
  // P.anyo is the { view, flip } of the last drawing.
  // With papunta, a set() draws with the last camera's pick: place the camera, then call root.userData.harap(camera)
  // before reading ilawPunto / kamay / punto / anyo in update (docs/tauhan.md). higa (0 upright to 1 flat), panig
  // ('tihaya' on the back, 'tagilid' on the side), ulo (the head's heading, as papunta) and unan (the pillow's height,
  // m, for the flat form; .12) lie the person down about the hips: harap(camera) picks the profile or the flat form
  // (lakad.js higaAnyo) and turns the card. Seated on the bed first (root.y = surface - upoTaas), the hips stay there;
  // P.anyo.higa is the form drawn, P.gitnaUlo the head's drawn centre in the card's local space. hihiga (true, or [x, z]
  // where the root will lie, in its parent's space): seated just before lying (or just after sitting up), the automatic
  // view (papunta) is the one lying would start with there, so nothing snaps (kilos.js humiga, bumangon); a given view
  // still wins until it lies (lying ignores view and flip). Seated with hihiga, the card rises onto the thighs (they
  // rest on the mat, not in it) once the legs are along the bed. Lying, and seated with hihiga, everything but the legs
  // is drawn above the surface (no dress, skirt or cane through the bed) and the contact shadow (on the floor: set({ sahig }),
  // which kilos.js sets; without it .012 over the root) fades out as the legs come up and is hidden while lying; it comes
  // back as it was once off the bed. A pose's pahilis (0..1) narrows its diagonals in the
  // automatic view (lakad.js piliView), as a turn into a seat does, on the side of the seated heading pahilisDulo when it
  // has one. A person driven by kilos.js (umupo, tumayo, humiga, bumangon) has all of these and sahig set for it each
  // frame, and they stay after it: a shot that takes the person over with its own set() passes higa: 0, hihiga: false
  // and sahig: null (or the new floor) when it moves the root off that floor; lakad.js lakadSa passes sahig: null itself
  P.set = (o = {}) => {
    state = { ...state, ...o, mukha: o.mukha ?? state.mukha };
    if (o.view !== undefined) state.papunta = null;
    draw(); return P;
  };
  // where a point in body units lands in the card's local space (for props that follow a hand), in the drawn flip
  P.punto = (x, y) => new THREE.Vector3(x * L.taas * P.anyo.flip, -y * L.taas, 0);
  // seated ('upo', 'sakay'), the hips are this many metres above root: root.y = seat height - upoTaas (part way down,
  // upoTayo's k: root.y = lakad.js upoY(P.binti, k, floor, seat, P.upoTaas, P))
  P.upoTaas = (Math.abs(HIP) - .2) * L.taas;
  // the leg's length in metres, hip to foot (lakadSa fits the stride to it)
  P.binti = (TH - (BUT ? .03 : 0) + SH) * L.taas;
  // for lakadSa's cap on a walk's bob: the thigh in metres, and the body's own lean in radians (an old person stoops .05
  // in every pose)
  P.hita = (TH - (BUT ? .03 : 0)) * L.taas;
  P.hilig = old ? .05 : 0;
  // the head's centre as a fraction of the card's height from its top (siwang.js ulo(): pass cy: P.uloCy)
  P.uloCy = (FOOT + HY * PXH) / CH;
  // lying (kilos.js humiga: the head on the pillow, its top clear of the bed's head rail): the head's centre from the
  // hips along the body and its radius with the hair, in metres
  P.uloLayo = (HIP - HY) * L.taas;
  P.uloTaas = -HY * L.taas;   // standing: the head's centre's height (lakad.js uloNg)
  P.uloR = RH * L.taas;
  P.set({});
  return P;
}

// ---------- signs above heads: speech bubbles, marks ----------
function spriteTex(w, h, drawFn) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  drawFn(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a speech or thought bubble that always faces the camera; size in metres (height of the bubble)
export function bula(text, o = {}) {
  const lines = String(text).split('\n');
  const w = 1024, h = 160 + lines.length * 150;
  const tx = spriteTex(w, h + 120, (g) => {
    const H = h;
    g.fillStyle = o.kulay || '#ffffff'; g.strokeStyle = INK; g.lineWidth = 14; g.lineJoin = 'round';
    g.beginPath(); g.roundRect(20, 20, w - 40, H - 40, 70);
    if (o.isip) { g.fill(); g.stroke(); for (const [x, y, r] of [[w * .3, H + 10, 34], [w * .22, H + 70, 22]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke(); } }
    else { g.fill(); g.stroke(); g.beginPath(); g.moveTo(w * .28, H - 26); g.lineTo(w * .22, H + 100); g.lineTo(w * .42, H - 26); g.closePath(); g.fill(); g.stroke(); g.fillRect(w * .28 + 8, H - 48, w * .14 - 16, 34); }
    g.fillStyle = o.tinta || INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = Math.min(130, (w - 120) / Math.max(...lines.map(l => l.length)) * 1.9);
    g.font = `900 ${size}px Cap, sans-serif`;
    const mw = Math.max(...lines.map(l => g.measureText(l).width));     // the guess above overflows on wide capitals
    if (mw > w - 110) { size *= (w - 110) / mw; g.font = `900 ${size}px Cap, sans-serif`; }
    lines.forEach((l, i) => g.fillText(l, w / 2, 20 + (H - 40) / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); sp.layers.set(OVERLAY);
  const size = o.laki ?? .7;
  sp.scale.set(size * w / (h + 120) * ((h + 120) / h), size * (h + 120) / h, 1);
  sp.center.set(.24, 0); sp.renderOrder = 5;
  return sp;
}
// marks: '!', '?', '...', 'puso' (heart), 'galit' (anger), 'zzz', and since 2026-12-16 'kislap' (sparkles), 'ugat' (a
// bold anger vein)
export function marka(kind, o = {}) {
  const tx = spriteTex(256, 256, g => {
    g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kind === 'puso') { g.beginPath(); g.moveTo(128, 210); g.bezierCurveTo(10, 130, 40, 30, 128, 80); g.bezierCurveTo(216, 30, 246, 130, 128, 210); g.fillStyle = '#e8435a'; g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); return; }
    if (kind === 'galit') { g.strokeStyle = '#e0392f'; g.lineWidth = 26; g.lineCap = 'round'; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.beginPath(); g.moveTo(128 + a * 20, 128 + b * 90); g.quadraticCurveTo(128 + a * 20, 128 + b * 20, 128 + a * 90, 128 + b * 20); g.stroke(); } return; }
    if (kind === 'ugat') { g.lineCap = 'round'; for (const [col, w] of [[INK, 40], ['#e8262a', 24]]) { g.strokeStyle = col; g.lineWidth = w; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.beginPath(); g.moveTo(128 + a * 18, 128 + b * 92); g.quadraticCurveTo(128 + a * 18, 128 + b * 18, 128 + a * 92, 128 + b * 18); g.stroke(); } } return; }
    if (kind === 'kislap') { g.scale(256, 256); for (const [x, y, r] of [[.38, .42, .3], [.76, .3, .17], [.72, .76, .2]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * .32 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fillStyle = '#ffd23a'; g.fill(); g.lineWidth = .035; g.strokeStyle = INK; g.stroke(); } return; }
    g.font = `900 ${kind === '...' ? 150 : 210}px Cap, sans-serif`;
    g.lineWidth = 26; g.strokeStyle = INK; g.strokeText(kind, 128, 140);
    g.fillStyle = o.kulay || (kind === '!' ? '#ffd23a' : '#ffffff'); g.fillText(kind, 128, 140);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); sp.layers.set(OVERLAY);
  const s = o.laki ?? .45; sp.scale.set(s, s, 1); sp.center.set(.5, 0); sp.renderOrder = 6;
  return sp;
}
