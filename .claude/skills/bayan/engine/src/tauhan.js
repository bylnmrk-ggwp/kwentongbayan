// 2D cartoon people for the 3D barangay. Each person is drawn with canvas 2D on a texture of their own and shown on a
// card that stands on their feet and turns to face the camera, like a paper standee in a model town.
//
//   const nena = tao({ balat: 'morena', buhok: 'curlers', damit: 'duster', kulay: '#d9577a', disenyo: 'bulaklak' });
//   scene.add(nena.root); nena.root.position.set(x, 0, z);
//   nena.set({ pose: 'baywang', mukha: { mata: 'duda', tingin: [1, 0], bibig: 'ngisi' } });   // in update(t)
//
// The drawing is in body units: 1 = the person's height, origin at the feet, y up is negative (as on a canvas).
import * as THREE from 'three';
import { OVERLAY } from './ink.js';

const INK = '#2a2130';
const TAU = Math.PI * 2;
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
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); }
function fs(c, fill, lw) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); } }
// a darker band on the shadow side of a shape already traced by path()
function shadow(c, path, x0, y0, w, h, k = .16) {
  c.save(); path(); c.clip();
  c.fillStyle = `rgba(40,20,50,${k})`;
  c.beginPath(); c.ellipse(x0 + w * 1.05, y0 + h * .5, w * .55, h * .9, 0, 0, TAU); c.fill();
  c.restore();
}
function limbPts(ox, oy, side, a1, a2, l1, l2) {
  const ex = ox + side * Math.sin(a1) * l1, ey = oy + Math.cos(a1) * l1;
  const b = a1 + a2; const hx = ex + side * Math.sin(b) * l2, hy = ey + Math.cos(b) * l2;
  return [[ox, oy], [ex, ey], [hx, hy], b];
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

// ---------- poses ----------
// arms/legs: { L: [a1, a2], R: [a1, a2] }: a1 from straight down at the shoulder or hip (front view: outward is
// positive; side view: forward is positive), a2 the bend at the elbow or knee. An arm may be { ik: [x, y] } instead,
// a point in body units for the hand. A pose may be a function of t.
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
  upo: { arms: { L: [.25, -.5], R: [.25, -.5] }, legs: { L: [1.45, -1.45], R: [1.45, -1.45] }, upo: true }, // sitting
  sakay: { arms: { L: [1.15, -.25], R: [1.15, -.25] }, legs: { L: [1.2, -1.1], R: [1.25, -1.15] }, upo: true }, // riding (side view)
  // the Ifugao flood reel
  iyak: { arms: { L: { ik: [-.15, -.76], bend: -1 }, R: { ik: [.15, -.76] } }, legs: { L: [.05, 0], R: [.05, 0] } },     // hands at the face, crying
  tanaw: { arms: { L: [.13, -.1], R: { ik: [.17, -.93] } }, legs: { L: [.08, 0], R: [.08, 0] } },                       // shading the eyes
  tiyan: { arms: { L: { ik: [-.04, -.43] }, R: { ik: [.05, -.46] } }, legs: { L: [.05, 0], R: [.05, 0] } },              // hands on the belly
  lamig: { arms: { L: { ik: [.1, -.56] }, R: { ik: [-.1, -.6] } }, legs: { L: [.03, 0], R: [.03, 0] } },                 // hugging himself, cold
  yakap: { arms: { L: [1.25, -.9], R: [1.35, -.75] }, legs: { L: [.1, 0], R: [-.05, 0] } },                              // hugging (side view)
  luhod: { arms: { L: [.3, -.4], R: [.3, -.4] }, legs: { L: [.9, -2.2], R: [.9, -2.2] }, bob: .17 },                    // kneeling (side view)
  // the Efren reel (ang-ganti-ng-batang): clapping
  palakpak: t => { const a = Math.abs(Math.sin(t * 9)); return { arms: { L: { ik: [.012 - .075 * a, -.6] }, R: { ik: [-.012 + .075 * a, -.6] } }, legs: { L: [.06, 0], R: [.06, 0] } }; },
  upoYakap: { arms: { L: { ik: [.08, -.42] }, R: { ik: [-.08, -.44] } }, legs: { L: [1.45, -1.45], R: [1.45, -1.45] }, upo: true }, // seated hugging the knees
};
// side view walk (gilid): p is the walk phase in radians (one stride per 2 PI), k 0..1 how hard
export function lakad(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.42 * s * k, -.85 * Math.max(0, c) * k];
  return {
    legs: { L: leg(s, c), R: leg(-s, -c) },
    arms: { L: [-.45 * s * k, .3], R: [.45 * s * k, .3] },
    bob: (1 - Math.cos(.42 * k * Math.max(Math.abs(s), 0))) * .33,
  };
}
export function takbo(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.72 * s * k, -1.5 * Math.max(0, c) * k - .2];
  return {
    legs: { L: leg(s, c), R: leg(-s, -c) },
    arms: { L: [-.85 * s * k, 1.3], R: [.85 * s * k, 1.3] },
    bob: (1 - Math.cos(.72 * k * Math.abs(s))) * .3 - .02 * Math.abs(c), lean: .12 * k,
  };
}

// ---------- looks ----------
// A few ready people. Spread one into tao() and override what differs: tao({ ...LOOKS.tindera, kulay: '#5a8fd6' }).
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
};

// ---------- the person ----------
export function tao(look = {}) {
  const L = { balat: 'kayumanggi', buhok: 'maikli', kulayBuhok: 'itim', damit: 'tshirt', kulay: '#5a8fd6', ibaba: 'shorts', kulayIbaba: '#3a4a6b', taas: 1.62, ...look };
  const skin = BALAT[L.balat] || L.balat, hairC = BUHOK[L.kulayBuhok] || L.kulayBuhok;
  if (L.damit === 'wala') L.kulay = skin;
  const kid = L.edad === 'bata', old = L.edad === 'matanda';
  const wide = L.katawan === 'mataba' ? 1.18 : L.katawan === 'payat' ? .88 : 1;
  // proportions: a big cartoon head, bigger still on a child
  const HR = kid ? .2 : .168, HY = -(1 - HR) - .004;
  const SY = kid ? -.6 : -.655, HIP = kid ? -.33 : -.355;
  const UA = kid ? .13 : .155, LA = kid ? .12 : .142, TH = kid ? .16 : .18, SH = kid ? .155 : .17;
  const ARMW = (kid ? .068 : .062) * Math.sqrt(wide), LEGW = (kid ? .08 : .074) * Math.sqrt(wide);
  const LW = .011;
  const PXH = look.res ?? 900;                   // canvas pixels per person height
  const CW = Math.round(PXH * .78), CH = Math.round(PXH * 1.16), FOOT = Math.round(PXH * 1.08);
  const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
  const c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;

  const ph = L.taas * CH / PXH, pw = ph * CW / CH;      // card size in metres
  const geo = new THREE.PlaneGeometry(pw, ph); geo.translate(0, ph / 2 - (CH - FOOT) / CH * ph, 0);
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xe8e8e8, emissiveIntensity: .36, color: 0xeeeeee, alphaTest: .5, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, mat); card.castShadow = false; card.userData.own = true;
  card.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  const blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), new THREE.MeshBasicMaterial({ color: 0x0a0812, transparent: true, opacity: .38, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .012; blob.scale.set(L.taas * .34 * wide, L.taas * .2, 1); blob.renderOrder = 1;
  const root = new THREE.Group(); root.add(card, blob);
  root.name = L.pangalan || 'tao';

  let state = { pose: 'tayo', mukha: {}, view: 'harap', flip: 1, t: 0 };
  const P = { root, card, canvas, look: L, taas: L.taas, maxTilt: .75 };

  // the card turns to the camera about the feet: around Y fully, and leans back toward a camera above, up to maxTilt
  root.userData.harap = camera => {
    const wp = root.getWorldPosition(new THREE.Vector3());
    const d = camera.position.clone().sub(wp);
    const yaw = Math.atan2(d.x, d.z), pitch = Math.atan2(d.y - L.taas * .5, Math.hypot(d.x, d.z));
    const parentQ = root.parent ? root.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(-clamp(pitch, 0, P.maxTilt), yaw, 0, 'YXZ'));
    card.quaternion.copy(parentQ.invert().multiply(want));
  };

  // ---- drawing ----
  function draw() {
    const s = state, t = s.t || 0;
    let pose = typeof s.pose === 'function' ? s.pose(t) : (typeof s.pose === 'string' ? POSES[s.pose] : s.pose) || POSES.tayo;
    if (typeof pose === 'function') pose = pose(t);
    const view = s.view;                         // 'harap' front, 'gilid' side (facing its right), 'likod' back
    const side = view === 'gilid';
    const turn = side ? 1 : clamp(s.mukha?.lingon ?? 0, -1, 1);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CW, CH);
    c.save();
    c.translate(CW / 2, FOOT); c.scale(PXH * (s.flip || 1), PXH);
    if (s.alpha != null) c.globalAlpha = s.alpha;
    const seat = pose.upo ? .2 : 0;                // a seated body drops by about a thigh
    c.translate(0, (pose.bob || 0) + (s.bob || 0) + seat);
    c.rotate((pose.lean || 0) + (s.lean || 0) + (old ? .05 : 0));
    const legs = pose.legs || POSES.tayo.legs, arms = pose.arms || POSES.tayo.arms;
    const tw = (side ? .2 : .27) * wide * (kid ? .95 : 1), hw = (side ? .18 : .235) * wide;
    const dress = L.damit === 'duster' || L.damit === 'bestida';
    const hem = pose.upo ? HIP + .1 : L.damit === 'bestida' ? -.08 : -.17;   // seated, a dress ends on the lap

    // long hair hangs behind everything
    if (!side && view !== 'likod' && (L.buhok === 'mahaba')) hairBack(true);
    // legs (far leg first in side view)
    const legOrder = side ? [['R', .6], ['L', 1]] : [['L', 1], ['R', 1]];
    const hipX = k => side ? 0 : (k === 'L' ? -1 : 1) * .065 * wide;
    for (const [k, dim] of legOrder) {
      const sd = side ? 1 : (k === 'L' ? -1 : 1);
      let [a1, a2] = legs[k];
      if (pose.upo && !side) { a1 = .12; a2 = 0; }        // seen from the front, the thighs come toward us: short
      const l1 = pose.upo && !side ? TH * .35 : TH;
      const p = limbPts(hipX(k), HIP, sd, a1, a2, l1, SH);
      drawLeg(p, sd, dim, k);
    }
    // torso
    const torso = () => {
      c.beginPath();
      if (dress) {
        const flare = pose.upo ? hw / 2 + .04 : L.damit === 'bestida' ? .29 : .3;
        c.moveTo(-tw / 2, SY + .02); c.quadraticCurveTo(-tw / 2, SY - .02, -tw / 2 + .05, SY - .02);
        c.lineTo(tw / 2 - .05, SY - .02); c.quadraticCurveTo(tw / 2, SY - .02, tw / 2, SY + .02);
        c.lineTo(flare * wide * (side ? .8 : 1), hem); c.quadraticCurveTo(0, hem + .025, -flare * wide * (side ? .8 : 1), hem);
        c.closePath();
      } else {
        c.moveTo(-tw / 2, SY + .03); c.quadraticCurveTo(-tw / 2, SY - .025, -tw / 2 + .06, SY - .025);
        c.lineTo(tw / 2 - .06, SY - .025); c.quadraticCurveTo(tw / 2, SY - .025, tw / 2, SY + .03);
        c.lineTo(hw / 2 + .01, HIP + .03); c.quadraticCurveTo(hw / 2, HIP + .06, hw / 2 - .04, HIP + .06);
        c.lineTo(-hw / 2 + .04, HIP + .06); c.quadraticCurveTo(-hw / 2, HIP + .06, -hw / 2 - .01, HIP + .03);
        c.closePath();
      }
    };
    const farArm = side ? ['L'] : [];
    for (const k of farArm) drawArm(k, arms, side, .62);
    if (!dress && L.ibaba !== 'palda' && L.ibaba !== 'tapis') hipsBand();
    if ((L.ibaba === 'palda' || L.ibaba === 'tapis') && !dress) skirt();
    torso(); fs(c, L.kulay); pattern(torso); shadow(c, torso, -tw / 2, SY - .03, tw, (dress ? hem : HIP) - SY, .14); torso(); fs(c, null, LW);
    if (L.ibaba === 'tapis' && !dress) skirt(true);
    if (L.ibaba === 'bahag') bahag();
    clothesDetail();
    if (L.apron) { const a = () => { c.beginPath(); c.roundRect(-tw * .36, SY + .1, tw * .72, (dress ? hem : HIP + .1) - SY - .1, .03); }; a(); fs(c, L.apron, LW); }
    if (L.tuwalya && view !== 'likod') { c.beginPath(); c.moveTo(-tw / 2 - .01, SY - .02); c.quadraticCurveTo(-tw / 2 + .06, SY - .05, -tw / 2 + .1, SY - .01); c.lineTo(-tw / 2 + .08, SY + .16); c.lineTo(-tw / 2 - .02, SY + .15); c.closePath(); fs(c, '#f7f4ee', LW); }
    // arms
    const nearArms = side ? ['R'] : ['L', 'R'];
    for (const k of nearArms) drawArm(k, arms, side, 1);
    // head
    drawHead(view, turn, t);
    c.restore();
    tex.needsUpdate = true;

    // ----- parts, using the closure's state -----
    function drawLeg(p, sd, dim, k) {
      const pants = L.ibaba === 'pantalon', shorts = L.ibaba === 'shorts';
      const legCol = pants ? L.kulayIbaba : skin;
      const tone = col => dim < 1 ? shade(col, -.22) : col;
      c.lineCap = 'round'; c.lineJoin = 'round';
      const path = () => { c.beginPath(); c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...p[2]); };
      path(); c.lineWidth = LEGW + LW * 2; c.strokeStyle = INK; c.stroke();
      path(); c.lineWidth = LEGW; c.strokeStyle = tone(legCol); c.stroke();
      if (shorts && !dress) {   // shorts down to just above the knee
        const kx = p[0][0] + (p[1][0] - p[0][0]) * .85, ky = p[0][1] + (p[1][1] - p[0][1]) * .85;
        c.beginPath(); c.moveTo(...p[0]); c.lineTo(kx, ky); c.lineWidth = LEGW * 1.32 + LW * 2; c.strokeStyle = INK; c.lineCap = 'butt'; c.stroke();
        c.lineWidth = LEGW * 1.32; c.strokeStyle = tone(L.kulayIbaba); c.stroke(); c.lineCap = 'round';
      }
      // foot: slipper or shoe
      const [fx, fy] = p[2]; const fwd = side ? 1 : sd * .35;
      const fl = side ? .075 : .05;
      if (L.sapatos) { ell(c, fx + fwd * .025, fy + .012, fl, .028); fs(c, tone('#3a3036'), LW); }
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
      const col = L.kulayIbaba, fx = side ? .03 : 0;
      const band = () => { c.beginPath(); c.roundRect(-hw / 2 - .012, HIP - .035, hw + .024, .07, .02); };
      band(); fs(c, col); stripes(band, col, HIP - .035, .07); band(); fs(c, null, LW);
      const flap = (x, w, l) => () => { c.beginPath(); c.moveTo(x - w / 2, HIP + .02); c.lineTo(x + w / 2, HIP + .02); c.lineTo(x + w / 2 * 1.05, HIP + l); c.lineTo(x - w / 2 * 1.05, HIP + l); c.closePath(); };
      if (side) { const b = flap(-.09, .07, .2); b(); fs(c, shade(col, -.15), LW); }
      const f = flap(fx + (side ? .05 : 0), side ? .07 : .1, .24); f(); fs(c, col); stripes(f, col, HIP + .02, .22, true); f(); fs(c, null, LW);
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
      if (L.ibaba !== 'pantalon' && L.ibaba !== 'shorts') return;
      const b = () => { c.beginPath(); c.roundRect(-hw / 2 - .012, HIP - .03, hw + .024, .1, .035); };
      b(); fs(c, L.kulayIbaba, LW);
    }
    function skirt(front) {
      if (L.ibaba === 'tapis') {
        // the tapis: a woven wrap from the waist to below the knee; drawn after the torso so it covers the blouse's hem
        if (!front) return;
        const len = pose.upo ? .16 : .3, fl = side ? .03 : .045;
        const sk = () => { c.beginPath(); c.moveTo(-hw / 2 - .01, HIP - .07); c.lineTo(hw / 2 + .01, HIP - .07); c.lineTo(hw / 2 + fl, HIP + len); c.quadraticCurveTo(0, HIP + len + .012, -hw / 2 - fl, HIP + len); c.closePath(); };
        sk(); fs(c, L.kulayIbaba);
        c.save(); sk(); c.clip();
        const W = '#f3ead8', K = '#1d1820', Y = '#ecbd52';
        for (const [y, h, col] of [[.0, .02, K], [.035, .008, W], [.11, .03, K], [.12, .01, Y], [.19, .006, W], [.205, .02, K], [.255, .01, W]]) { c.fillStyle = col; c.fillRect(-1, HIP - .05 + y * (len + .05) / .3, 2, h); }
        c.fillStyle = W; for (let x = -.2; x < .2; x += .04) { c.beginPath(); const y = HIP + .02; c.moveTo(x, y - .012); c.lineTo(x + .012, y); c.lineTo(x, y + .012); c.lineTo(x - .012, y); c.closePath(); c.fill(); }
        c.restore();
        shadow(c, sk, -hw / 2, HIP, hw, len, .12); sk(); fs(c, null, LW);
        return;
      }
      const sk = () => { c.beginPath(); c.moveTo(-hw / 2, HIP - .02); c.lineTo(hw / 2, HIP - .02); c.lineTo(hw / 2 + .07, HIP + .17); c.quadraticCurveTo(0, HIP + .19, -hw / 2 - .07, HIP + .17); c.closePath(); };
      sk(); fs(c, L.kulayIbaba); shadow(c, sk, -hw / 2, HIP, hw, .2, .12); sk(); fs(c, null, LW);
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
      } else if (d === 'tuldok') { c.fillStyle = shade(L.kulay, .5); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { ell(c, -.2 + i * .08 + (j % 2) * .04, SY + j * .05, .012, .012); c.fill(); } }
      else if (d === 'numero' && !side && view !== 'likod') {
        c.font = `900 ${.11}px Cap, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = shade(L.kulay, .7);
        c.save(); c.scale(1, 1); c.fillText(L.numero ?? '23', 0, SY + .14); c.restore();
      }
      c.restore();
    }
    function clothesDetail() {
      if (view === 'likod') return;
      c.lineWidth = LW * .8; c.strokeStyle = INK;
      if (L.damit === 'polo' || L.damit === 'barong') {        // collar and buttons
        const cx = side ? .04 : 0;
        c.beginPath(); c.moveTo(cx - .06, SY - .02); c.lineTo(cx, SY + .05); c.lineTo(cx + .06, SY - .02); c.stroke();
        for (let i = 0; i < 3; i++) { ell(c, cx, SY + .09 + i * .06, .007, .007); fs(c, INK); }
        if (L.damit === 'barong') { c.strokeStyle = shade(L.kulay, -.18); c.lineWidth = .006; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(cx + i * .025, SY + .05); c.lineTo(cx + i * .03, HIP - .02); c.stroke(); } }
      } else if (L.damit === 'blusa') { c.beginPath(); c.arc(side ? .03 : 0, SY - .02, .05, .3, Math.PI - .3); c.stroke(); }
      else if (L.damit === 'wala') { c.strokeStyle = 'rgba(60,30,20,.45)'; c.lineWidth = .005; c.beginPath(); c.moveTo(-.07, SY + .12); c.quadraticCurveTo(-.035, SY + .14, -.005, SY + .12); c.moveTo(.005, SY + .12); c.quadraticCurveTo(.035, SY + .14, .07, SY + .12); c.stroke(); ell(c, side ? .05 : 0, HIP - .07, .006, .008); c.fillStyle = 'rgba(60,30,20,.5)'; c.fill(); }
      else if (L.damit === 'jacket') { c.beginPath(); c.moveTo(side ? .05 : 0, SY); c.lineTo(side ? .05 : 0, HIP + .05); c.stroke(); }
      else if (L.damit === 'sando') { c.fillStyle = skin; c.beginPath(); c.moveTo(-tw / 2 + .02, SY - .025); c.quadraticCurveTo(-tw / 2 + .035, SY + .07, -tw / 2 - .002, SY + .1); c.lineTo(-tw / 2 - .002, SY - .025); c.fill(); c.beginPath(); c.moveTo(tw / 2 - .02, SY - .025); c.quadraticCurveTo(tw / 2 - .035, SY + .07, tw / 2 + .002, SY + .1); c.lineTo(tw / 2 + .002, SY - .025); c.fill(); c.beginPath(); c.arc(0, SY - .03, .06, .2, Math.PI - .2); c.fillStyle = skin; c.fill(); c.stroke(); }
      else { c.beginPath(); c.arc(side ? .03 : 0, SY - .03, .045, .25, Math.PI - .25); c.stroke(); }
    }
    function drawArm(k, arms, side, dim) {
      const sd = side ? 1 : (k === 'L' ? -1 : 1);
      const sx = side ? 0 : sd * (tw / 2 - .025), sy = SY + .03;
      const spec = arms[k] || [.13, -.1];
      const [a1, a2] = spec.ik ? ik(sd, sx, sy, spec.ik[0], spec.ik[1], UA, LA, spec.bend || 1) : spec;
      const p = limbPts(sx, sy, sd, a1, a2, UA, LA);
      const tone = col => dim < 1 ? shade(col, -.22) : col;
      const sleeve = { tshirt: .7, polo: .7, blusa: .55, jacket: 2, barong: 2, duster: .35, bestida: 2, sando: 0, wala: 0 }[L.damit] ?? .6;
      if (state.propBehind) state.propBehind(c, k, p[2], p[3], sd);
      const path = (a = p[0], b = p[1], e = p[2]) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); if (e) c.lineTo(...e); };
      c.lineCap = 'round'; c.lineJoin = 'round';
      path(); c.lineWidth = ARMW + LW * 2; c.strokeStyle = INK; c.stroke();
      path(); c.lineWidth = ARMW; c.strokeStyle = tone(skin); c.stroke();
      if (sleeve > 0) {
        c.lineCap = 'butt';
        const end = sleeve >= 1.9 ? null : [p[0][0] + (p[1][0] - p[0][0]) * sleeve, p[0][1] + (p[1][1] - p[0][1]) * sleeve];
        const w = ARMW * 1.3;
        if (end) { path(p[0], end); } else { path(); }
        c.lineWidth = w + LW * 2; c.strokeStyle = INK; c.stroke();
        c.lineWidth = w; c.strokeStyle = tone(L.kulay); c.stroke();
        c.lineCap = 'round';
        // the round shoulder under the sleeve
        ell(c, p[0][0], p[0][1], w / 2, w / 2); fs(c, tone(L.kulay));
      }
      if (state.hawak && k === 'R') hold(state.hawak, p[2], p[3], sd);
      ell(c, p[2][0], p[2][1], ARMW * .62, ARMW * .62); fs(c, tone(skin), LW);
    }
    function hold(kind, [x, y], ang, sd) {
      c.save(); c.translate(x, y);
      if (kind === 'telepono') { c.rotate(-sd * .3); c.beginPath(); c.roundRect(-.025, -.075, .05, .09, .01); fs(c, '#1f2430', LW); c.beginPath(); c.roundRect(-.018, -.067, .036, .07, .006); fs(c, '#7fd3ff'); }
      else if (kind === 'walis') { c.rotate(sd * .25); c.beginPath(); c.moveTo(0, -.25); c.lineTo(0, .1); c.lineWidth = .014; c.strokeStyle = '#c9a25a'; c.stroke(); for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(0, .08); c.lineTo(i * .012, .32); c.lineWidth = .004; c.strokeStyle = '#a7833d'; c.stroke(); } }
      else if (kind === 'plastik') { c.beginPath(); c.moveTo(-.05, .01); c.lineTo(.05, .01); c.lineTo(.06, .15); c.quadraticCurveTo(0, .17, -.06, .15); c.closePath(); fs(c, 'rgba(246,244,236,.95)', LW); c.beginPath(); c.arc(0, .01, .03, Math.PI, 0); c.lineWidth = .008; c.strokeStyle = INK; c.stroke(); }
      else if (kind === 'tasa') { c.beginPath(); c.roundRect(-.03, -.05, .06, .06, .01); fs(c, '#f4f1ea', LW); c.beginPath(); c.arc(.035, -.02, .018, -1.4, 1.4); c.lineWidth = .008; c.stroke(); }
      else if (kind === 'pera') { c.rotate(-.3); c.beginPath(); c.rect(-.045, -.03, .09, .05); fs(c, '#9fd18b', LW); }
      else if (kind === 'payong') { c.beginPath(); c.moveTo(0, .02); c.lineTo(0, -.42); c.lineWidth = .01; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.moveTo(-.25, -.4); c.quadraticCurveTo(0, -.62, .25, -.4); c.closePath(); fs(c, '#2c6fb3', LW); }
      else if (kind === 'tulos') { c.rotate(sd * (state.tulosAng ?? .5)); c.beginPath(); c.moveTo(0, -.35); c.lineTo(0, .55); c.lineWidth = .02; c.strokeStyle = INK; c.stroke(); c.lineWidth = .013; c.strokeStyle = '#9b7347'; c.stroke(); c.beginPath(); c.moveTo(-.012, .5); c.lineTo(0, .6); c.lineTo(.012, .5); c.closePath(); fs(c, '#6f5232', LW * .6); }
      else if (kind === 'sulo') { c.rotate(sd * .15); c.beginPath(); c.moveTo(0, .12); c.lineTo(0, -.22); c.lineWidth = .02; c.strokeStyle = '#6f5232'; c.stroke(); c.beginPath(); c.moveTo(0, -.42); c.quadraticCurveTo(.07, -.3, .035, -.23); c.quadraticCurveTo(0, -.2, -.035, -.23); c.quadraticCurveTo(-.07, -.3, 0, -.42); fs(c, '#ffb43a', LW * .6); c.beginPath(); c.moveTo(0, -.36); c.quadraticCurveTo(.035, -.28, 0, -.25); c.quadraticCurveTo(-.035, -.28, 0, -.36); fs(c, '#fff3c0'); }
      else if (kind === 'kawayan') { c.rotate(sd * 1.2); c.beginPath(); c.roundRect(-.03, -.14, .06, .28, .02); fs(c, '#8db04a', LW); c.strokeStyle = INK; c.lineWidth = .006; for (const y of [-.06, .06]) { c.beginPath(); c.moveTo(-.03, y); c.lineTo(.03, y); c.stroke(); } }
      else if (kind === 'prutas') { ell(c, 0, .01, .04, .038); fs(c, '#e2a02b', LW); c.beginPath(); c.moveTo(0, -.028); c.lineTo(.012, -.05); c.lineWidth = .006; c.strokeStyle = '#4a6b2a'; c.stroke(); }
      else if (kind === 'patpat') { c.rotate(sd * (state.tulosAng ?? 1.1)); c.beginPath(); c.moveTo(0, -.12); c.lineTo(0, .18); c.lineWidth = .016; c.strokeStyle = '#6f5232'; c.stroke(); }
      else if (typeof kind === 'function') kind(c, sd, ang);
      c.restore();
    }
    function hairBack(behindBody) {
      const hc = hairC;
      if (L.buhok === 'mahaba') { c.beginPath(); c.moveTo(-HR * 1.05, HY - .02); c.quadraticCurveTo(-HR * 1.25, HY + .25, -HR * .95, SY + .2); c.lineTo(HR * .95, SY + .2); c.quadraticCurveTo(HR * 1.25, HY + .25, HR * 1.05, HY - .02); c.closePath(); fs(c, hc, LW); }
    }
    function drawHead(view, turn, t) {
      const f = state.mukha || {};
      const hx = 0, hy = HY + (f.tango || 0) * .01;
      c.save(); c.translate(hx, hy); c.rotate(f.tilt || 0); c.translate(-hx, -hy);
      const hc = hairC;
      // behind the head: bun, pigtails, long hair in side or back view
      if (L.buhok === 'bun' || L.buhok === 'curlers') { ell(c, hx - (side ? HR * .75 : 0), hy - HR * (side ? .55 : .95), HR * .42, HR * .38); fs(c, hc, LW); }
      if (L.buhok === 'pigtails') for (const sdx of [-1, 1]) { ell(c, hx + sdx * HR * 1.12, hy + HR * .1, HR * .32, HR * .5, sdx * .4); fs(c, hc, LW); }
      if (L.buhok === 'mahaba' && (side || view === 'likod')) { c.beginPath(); c.moveTo(hx - HR, hy); c.quadraticCurveTo(hx - HR * 1.15, hy + HR * 1.6, hx - HR * .2, SY + .1); c.lineTo(hx + (side ? -HR * .1 : HR * .2), SY + .1); c.quadraticCurveTo(hx + HR * 1.15, hy + HR * 1.4, hx + HR, hy); c.closePath(); fs(c, hc, LW); }
      // ears
      const ears = side ? [-HR * .15] : view === 'likod' ? [-HR * .98, HR * .98] : [-HR * .98 + turn * HR * .25, HR * .98 + turn * HR * .25].filter((x, i) => !(turn > .6 && i === 1) && !(turn < -.6 && i === 0));
      for (const ex of ears) { ell(c, hx + ex, hy + HR * .08, HR * .2, HR * .25); fs(c, skin, LW); }
      // head
      const head = () => ell(c, hx, hy, HR, HR * 1.0);
      head(); fs(c, skin); shadow(c, head, hx - HR, hy - HR, HR * 2, HR * 2, .1);
      if (f.pula) { c.save(); head(); c.clip(); const g = c.createLinearGradient(0, hy + HR, 0, hy - HR); g.addColorStop(0, `rgba(220,40,40,${.5 * f.pula})`); g.addColorStop(clamp(f.pula), 'rgba(220,40,40,0)'); c.fillStyle = g; c.fillRect(hx - HR, hy - HR, HR * 2, HR * 2); c.restore(); }
      head(); fs(c, null, LW);
      if (view === 'likod') { hairFront(true, 0); hat(0); c.restore(); return; }
      const fx = hx + turn * HR * .42;
      face(f, fx, hy, turn, t);
      hairFront(false, turn);
      hat(turn);
      c.restore();
    }
    function hairFront(back, turn) {
      const hc = hairC, hx = 0, hy = HY;
      const st = L.buhok;
      if (st === 'kalbo') { for (const sx of side ? [-1] : [-1, 1]) { ell(c, hx + sx * HR * .9, hy - HR * .05, HR * .2, HR * .32, sx * .3); fs(c, hc, LW); } return; }
      if (back) { c.save(); ell(c, hx, hy, HR, HR); c.clip(); c.fillStyle = hc; c.fillRect(hx - HR, hy - HR * 1.1, HR * 2, HR * (st === 'maikli' || st === 'spiky' ? 1.55 : 2.2)); c.restore(); ell(c, hx, hy, HR, HR); fs(c, null, LW); return; }
      const cap = (fringe) => {
        c.beginPath();
        if (side) {           // side view: hair over the top and the back of the head
          c.arc(hx, hy, HR + .006, Math.PI * .62, -Math.PI * .12);
          c.quadraticCurveTo(hx + HR * .45, hy - HR * .5, hx + HR * .05, hy - HR * .42);
          c.quadraticCurveTo(hx - HR * .35, hy - HR * .2, hx - HR * .55, hy + HR * .45);
          c.closePath();
        } else {
          const tx = turn * HR * .3;
          c.arc(hx, hy, HR + .006, Math.PI * (1.02 - fringe * .02), -Math.PI * (.02 - fringe * .02));
          c.quadraticCurveTo(hx + HR * .8 + tx, hy - HR * .3, hx + HR * .35 + tx, hy - HR * .45);
          c.quadraticCurveTo(hx + tx, hy - HR * .2 * fringe - HR * .38, hx - HR * .45 + tx, hy - HR * .42);
          c.quadraticCurveTo(hx - HR * .85 + tx, hy - HR * .3, hx - HR * 1.0, hy + HR * .05);
          c.closePath();
        }
      };
      if (st === 'bao') {        // the Ifugao bowl cut: a cap of hair with a straight fringe across the forehead
        c.beginPath();
        if (side) { c.arc(hx, hy, HR + .008, Math.PI * .55, -Math.PI * .05); c.lineTo(hx + HR * .7, hy - HR * .3); c.lineTo(hx - HR * .5, hy - HR * .3); c.lineTo(hx - HR * .7, hy + HR * .35); c.closePath(); }
        else { c.arc(hx, hy, HR + .008, Math.PI * 1.0, 0); c.lineTo(hx + HR * 1.0, hy - HR * .05); c.lineTo(hx + HR * .82, hy - HR * .28); c.lineTo(hx - HR * .82, hy - HR * .28); c.lineTo(hx - HR * 1.0, hy - HR * .05); c.closePath(); }
        fs(c, hc, LW);
      } else if (st === 'maikli' || st === 'curlers' || st === 'bun' || st === 'mahaba' || st === 'pigtails' || st === 'bob') {
        cap(st === 'mahaba' || st === 'bob' ? 1 : .3); fs(c, hc, LW);
        if (st === 'bob' && !side) for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * HR * .98, hy - HR * .2); c.quadraticCurveTo(hx + sx * HR * 1.12, hy + HR * .5, hx + sx * HR * .85, hy + HR * .75); c.lineTo(hx + sx * HR * .7, hy + HR * .1); c.closePath(); fs(c, hc, LW); }
        if (st === 'mahaba' && !side) for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * HR * .98, hy - HR * .1); c.quadraticCurveTo(hx + sx * HR * 1.1, hy + HR * .9, hx + sx * HR * .9, hy + HR * 1.5); c.lineTo(hx + sx * HR * .72, hy + HR * .3); c.closePath(); fs(c, hc, LW); }
        if (st === 'curlers') {
          const cols = ['#f08bb3', '#7cc6f2', '#f6d35b', '#f08bb3', '#9ee08f'];
          for (let i = 0; i < 5; i++) {
            const a = Math.PI * (1.15 + i * .175), x = hx + Math.cos(a) * HR * .82, y = hy + Math.sin(a) * HR * .82;
            c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.beginPath(); c.roundRect(-HR * .2, -HR * .11, HR * .4, HR * .22, HR * .08); fs(c, cols[i], LW * .8);
            c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(k * HR * .1, -HR * .1); c.lineTo(k * HR * .1, HR * .1); } c.lineWidth = .004; c.strokeStyle = 'rgba(0,0,0,.25)'; c.stroke(); c.restore();
          }
        }
      } else if (st === 'spiky') {
        c.beginPath(); c.arc(hx, hy, HR + .006, Math.PI * 1.02, -Math.PI * .02);
        for (let i = 6; i >= 0; i--) { const a = Math.PI * (1.0 + i / 6); c.lineTo(hx + Math.cos(a) * HR * 1.25, hy + Math.sin(a) * HR * 1.25 - .01); c.lineTo(hx + Math.cos(a - .2) * HR * .7, hy + Math.sin(a - .2) * HR * .55); }
        c.closePath(); fs(c, hc, LW);
      } else if (st === 'kulot') {
        cap(.3); fs(c, hc);
        for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 + i / 8); ell(c, hx + Math.cos(a) * HR * .92, hy + Math.sin(a) * HR * .92, HR * .2, HR * .2); fs(c, hc, LW); }
      }
    }
    function hat(turn) {
      if (L.pudong) {          // a headband round the forehead, tied at the side
        const hx = 0, hy = HY;
        c.save(); ell(c, hx, hy, HR + .01, HR + .01); c.clip(); c.beginPath(); c.rect(hx - HR * 1.2, hy - HR * .5, HR * 2.4, HR * .2); fs(c, L.pudong, LW * .8); c.restore();
        const kx = side ? hx - HR * .9 : hx + HR * .95; c.beginPath(); c.moveTo(kx, hy - HR * .4); c.lineTo(kx + (side ? -1 : 1) * HR * .35, hy - HR * .1); c.lineTo(kx + (side ? -1 : 1) * HR * .2, hy - HR * .05); c.closePath(); fs(c, L.pudong, LW * .7);
      }
      const k = L.sombrero; if (!k) return;
      const hx = 0, hy = HY, col = L.kulaySombrero || '#c33b32';
      if (k === 'cap') {
        c.beginPath(); c.arc(hx, hy - HR * .05, HR * 1.02, Math.PI * 1.05, -Math.PI * .05); c.closePath(); fs(c, col, LW);
        const vx = side ? HR * .8 : turn * HR * .5;
        ell(c, hx + vx, hy - HR * .1, side ? HR * .55 : HR * .7, HR * .14); fs(c, shade(col, -.2), LW);
      } else if (k === 'helmet') {
        c.beginPath(); c.arc(hx, hy, HR * 1.12, Math.PI * .92, Math.PI * 2.08); c.closePath(); fs(c, col, LW);
        if (!side) { c.beginPath(); c.roundRect(hx - HR * .8, hy - HR * .45, HR * 1.6, HR * .5, HR * .2); fs(c, 'rgba(160,200,230,.55)', LW); }
        else { c.beginPath(); c.roundRect(hx + HR * .2, hy - HR * .45, HR * .95, HR * .5, HR * .2); fs(c, 'rgba(160,200,230,.55)', LW); }
        ell(c, hx - HR * .3, hy - HR * .8, HR * .3, HR * .1, -.3); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill();
      }
    }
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
        c.save(); c.translate(x, ey - HR * .38 - up * HR * .12); c.rotate(-sdx * ka);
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
      // a long beard (balbas: its colour), under the mouth
      if (L.balbas) { const bx = side ? fx + HR * .3 : fx; c.beginPath(); c.moveTo(bx - HR * .78, hy + HR * .2); c.quadraticCurveTo(bx - HR * .95, hy + HR * 1.4, bx - HR * .1, hy + HR * 2.6); c.quadraticCurveTo(bx, hy + HR * 2.75, bx + HR * .1, hy + HR * 2.6); c.quadraticCurveTo(bx + HR * .95, hy + HR * 1.4, bx + HR * .78, hy + HR * .2); c.quadraticCurveTo(bx, hy + HR * .75, bx - HR * .78, hy + HR * .2); fs(c, L.balbas, LW * .8); c.strokeStyle = 'rgba(120,110,100,.5)'; c.lineWidth = .004; for (const k of [-.4, 0, .4]) { c.beginPath(); c.moveTo(bx + k * HR, hy + HR * 1.0); c.quadraticCurveTo(bx + k * HR * 1.1, hy + HR * 1.8, bx + k * HR * .4, hy + HR * 2.3); c.stroke(); } }
      // mustache
      if (L.bigote) { c.beginPath(); const mx = side ? fx + HR * .45 : fx; c.moveTo(mx - HR * .3, hy + HR * .52); c.quadraticCurveTo(mx, hy + HR * .32, mx + HR * .3, hy + HR * .52); c.quadraticCurveTo(mx, hy + HR * .44, mx - HR * .3, hy + HR * .52); fs(c, L.balbas || (old ? '#bdb7b9' : hairC), LW * .7); }
      // mouth: ngiti smile, tuwa open grin, seryoso flat, simangot frown, o surprised, ngisi smirk, salita (talk with buka 0..1)
      const mx = side ? fx + HR * .38 : fx, my = hy + HR * .62;
      let m = f.bibig || 'ngiti'; const open = clamp(f.buka ?? 0);
      c.lineWidth = LW; c.strokeStyle = INK; c.lineCap = 'round';
      if (open > .05 && (m === 'salita' || m === 'ngiti' || m === 'seryoso' || m === 'simangot')) m = 'salita';
      if (m === 'ngiti') { c.beginPath(); c.arc(mx, my - HR * .25, HR * .28, .55, Math.PI - .55); c.stroke(); }
      else if (m === 'seryoso') { c.beginPath(); c.moveTo(mx - HR * .16, my); c.lineTo(mx + HR * .16, my); c.stroke(); }
      else if (m === 'simangot') { c.beginPath(); c.arc(mx, my + HR * .25, HR * .24, Math.PI + .7, -.7); c.stroke(); }
      else if (m === 'ngisi') { c.beginPath(); c.moveTo(mx - HR * .2, my + HR * .02); c.quadraticCurveTo(mx + HR * .05, my + HR * .1, mx + HR * .25, my - HR * .1); c.stroke(); }
      else if (m === 'o') { ell(c, mx, my + HR * .04, HR * .11, HR * .15); fs(c, '#6b2330', LW); }
      else if (m === 'tuwa' || m === 'salita' || m === 'sigaw') {
        const h = m === 'tuwa' ? HR * .3 : m === 'sigaw' ? HR * .42 : HR * (.06 + .26 * open), w = m === 'sigaw' ? HR * .26 : HR * .3;
        const mp = () => { c.beginPath(); c.moveTo(mx - w, my - HR * .04); c.quadraticCurveTo(mx, my, mx + w, my - HR * .04); c.quadraticCurveTo(mx + w * .8, my + h, mx, my + h * 1.05); c.quadraticCurveTo(mx - w * .8, my + h, mx - w, my - HR * .04); c.closePath(); };
        mp(); fs(c, '#6b2330'); c.save(); mp(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - w, my - HR * .08, w * 2, HR * .1); ell(c, mx, my + h, w * .55, h * .4); c.fillStyle = '#e46f7d'; c.fill(); c.restore(); mp(); fs(c, null, LW);
      }
      // extras: sweat drop, tears, anger mark
      if (f.pawis) { const sx = fx + HR * .85, sy = hy - HR * .35 + ((t * .8) % 1) * HR * .15; c.beginPath(); c.moveTo(sx, sy - HR * .2); c.quadraticCurveTo(sx + HR * .13, sy, sx, sy + HR * .1); c.quadraticCurveTo(sx - HR * .13, sy, sx, sy - HR * .2); fs(c, '#9fd6f5', LW * .7); }
      if (f.luha) for (const x of eyesAt) { const ty = ey + HR * .25 + ((t * 1.3 + x * 9) % 1) * HR * .5; ell(c, x + HR * .12, ty, HR * .06, HR * .09); fs(c, '#8fd0f7', LW * .6); }
      if (f.galit) { const ax = fx + HR * .62, ay = hy - HR * .62; c.save(); c.translate(ax, ay); c.rotate(.3); c.strokeStyle = '#e0392f'; c.lineWidth = LW * 1.4; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.moveTo(a * HR * .05, b * HR * .2); c.quadraticCurveTo(a * HR * .05, b * HR * .05, a * HR * .2, b * HR * .05); c.stroke(); } c.restore(); }
    }
  }

  // set: pose (a name in POSES, a pose object or a function of t), view ('harap' | 'gilid' | 'likod'), flip (1 faces
  // its right, -1 its left), mukha (face), hawak (a prop in the right hand), alpha, lean, bob, t (for blinks and waves)
  P.set = (o = {}) => { state = { ...state, ...o, mukha: o.mukha ?? state.mukha }; draw(); return P; };
  // where a point in body units lands in the card's local space (for props that follow a hand)
  P.punto = (x, y) => new THREE.Vector3(x * L.taas * (state.flip || 1), -y * L.taas, 0);
  // seated ('upo', 'sakay'), the hips are this many metres above root: root.y = seat height - upoTaas
  P.upoTaas = (Math.abs(HIP) - .2) * L.taas;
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
// marks: '!', '?', '...', 'puso' (heart), 'galit' (anger), 'zzz'
export function marka(kind, o = {}) {
  const tx = spriteTex(256, 256, g => {
    g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kind === 'puso') { g.beginPath(); g.moveTo(128, 210); g.bezierCurveTo(10, 130, 40, 30, 128, 80); g.bezierCurveTo(216, 30, 246, 130, 128, 210); g.fillStyle = '#e8435a'; g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); return; }
    if (kind === 'galit') { g.strokeStyle = '#e0392f'; g.lineWidth = 26; g.lineCap = 'round'; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.beginPath(); g.moveTo(128 + a * 20, 128 + b * 90); g.quadraticCurveTo(128 + a * 20, 128 + b * 20, 128 + a * 90, 128 + b * 20); g.stroke(); } return; }
    g.font = `900 ${kind === '...' ? 150 : 210}px Cap, sans-serif`;
    g.lineWidth = 26; g.strokeStyle = INK; g.strokeText(kind, 128, 140);
    g.fillStyle = o.kulay || (kind === '!' ? '#ffd23a' : '#ffffff'); g.fillText(kind, 128, 140);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); sp.layers.set(OVERLAY);
  const s = o.laki ?? .45; sp.scale.set(s, s, 1); sp.center.set(.5, 0); sp.renderOrder = 6;
  return sp;
}
