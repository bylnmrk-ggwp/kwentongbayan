// Animals for the 3D barangay, drawn like the people of src/tauhan.js: flat 2D cartoons on cards that stand on the
// ground and turn to face the camera, with a dark ink outline, big round ring eyes that blink and look, and mouths
// that open. Every animal has a side view ('gilid', the main one) and a front view ('harap'), flips, and moves as a
// function of t: walk and run cycles, an idle (breathing, tail, ears) and a few actions of its own.
//
//   const aso = hayop('aso', { kulay: 'kayumanggi' });
//   scene.add(aso.root); aso.root.position.set(x, 0, z);
//   aso.set({ t, gawa: 'lakad', view: 'gilid', flip: 1 });            // in update(t)
//
// Groups of many small ones are sprites instead: kawan() (birds or bats across the sky), paaralan() (a school of fish).
// The drawing is in metres, origin on the ground under the animal's middle, y up negative (as on a canvas), facing +x.
import * as THREE from 'three';

const INK = '#2a2130';
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const sm = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const fract = x => x - Math.floor(x);
const hash = x => fract(Math.sin(x) * 43758.5453);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// blinks like the people: every 0.5 to 2.3 s, 4 frames (half, shut, shut, half), each animal on its own rhythm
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
function shade(hex, k) {          // k < 0 darker, > 0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = k < 0 ? 0 : 255, a = Math.abs(k);
  r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
// a hop: the height at t of a jump that starts at t0, lasts dur and peaks h high (for root.position.y); 0 outside it
export function lukso(t, t0, dur, h) { const k = (t - t0) / dur; return k > 0 && k < 1 ? 4 * h * k * (1 - k) : 0; }

// ---------- canvas helpers ----------
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); }
// an egg: four quarter ellipses, front/back half lengths and top/bottom half heights
function egg(c, x, y, Lf, Lb, Ht, Hb) {
  c.beginPath();
  c.ellipse(x, y, Math.abs(Lf), Math.abs(Hb), 0, 0, PI / 2);
  c.ellipse(x, y, Math.abs(Lb), Math.abs(Hb), 0, PI / 2, PI);
  c.ellipse(x, y, Math.abs(Lb), Math.abs(Ht), 0, PI, PI * 1.5);
  c.ellipse(x, y, Math.abs(Lf), Math.abs(Ht), 0, PI * 1.5, TAU);
  c.closePath();
}
function fs(c, fill, lw) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); } }
function line(c, pts, w, col) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function limb(c, pts, w, col, lw) { line(c, pts, w + lw * 2, INK); line(c, pts, w, col); }
function rotP(p, o, a) { const s = Math.sin(a), co = Math.cos(a), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * co - y * s, o[1] + x * s + y * co]; }
function bez(p0, p1, p2, p3, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u; out.push([v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]]); }
  return out;
}
// the outline of a stroke along pts whose width goes from w0 to w1 (or wf(u)), with a round tip
function taper(c, pts, w0, w1, wf) {
  const n = pts.length, Lp = [], Rp = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const u = i / (n - 1), w = (wf ? wf(u) : lerp(w0, w1, u)) / 2;
    Lp.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); Rp.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  c.beginPath(); c.moveTo(Lp[0][0], Lp[0][1]);
  for (const p of Lp) c.lineTo(p[0], p[1]);
  const e = pts[n - 1], we = Math.hypot(Lp[n - 1][0] - e[0], Lp[n - 1][1] - e[1]);
  const ang = Math.atan2(Lp[n - 1][1] - e[1], Lp[n - 1][0] - e[0]);
  c.arc(e[0], e[1], Math.max(we, 1e-4), ang, ang + PI, true);
  for (let i = n - 1; i >= 0; i--) c.lineTo(Rp[i][0], Rp[i][1]);
  c.closePath();
}
// a leaf or ear shape from its root along -y (up), h long, w wide
function leaf(c, h, w, bend = 0) {
  c.beginPath(); c.moveTo(-w / 2, 0);
  c.bezierCurveTo(-w * .8, -h * .5, -w * .3 + bend, -h, bend, -h);
  c.bezierCurveTo(w * .3 + bend, -h, w * .8, -h * .5, w / 2, 0); c.closePath();
}
// two-bone IK: the knee that puts the end of a limb from s at e; bend +1 puts the knee toward +x, -1 toward -x
function ik2(s, e, l1, l2, bend) {
  let dx = e[0] - s[0], dy = e[1] - s[1]; let d = Math.hypot(dx, dy) || 1e-4;
  const dm = (l1 + l2) * .999; if (d > dm) { dx *= dm / d; dy *= dm / d; d = dm; }
  const a = Math.atan2(dy, dx), A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const k1 = [s[0] + l1 * Math.cos(a + A), s[1] + l1 * Math.sin(a + A)], k2 = [s[0] + l1 * Math.cos(a - A), s[1] + l1 * Math.sin(a - A)];
  return [s, (k1[0] - k2[0]) * bend >= 0 ? k1 : k2, [s[0] + dx, s[1] + dy]];
}
const earFlick = (t, seed) => { const u = fract(t * .23 + seed * .37); return u < .06 ? Math.sin(u / .06 * PI) : 0; };

// ---------- faces ----------
// a ring eye: a white circle, a black ring, a black pupil that follows mukha.tingin. o.fwd pushes the pupil forward
// (side view), o.lid is the colour of the lid for half blinks and sleepy looks.
function mata(c, x, y, R, A, o = {}) {
  const f = A.f, kind = o.uri ?? f.mata ?? 'normal', lw = A.lw, ring = Math.max(lw, R * .22);
  const blink = A.kurap;
  c.lineCap = 'round';
  if (kind === 'masaya') { c.beginPath(); c.arc(x, y + R * .5, R * .85, PI * 1.15, PI * 1.85); c.lineWidth = ring; c.strokeStyle = INK; c.stroke(); return; }
  if (kind === 'pikit' || blink >= 1) { c.beginPath(); c.moveTo(x - R * .85, y); c.quadraticCurveTo(x, y + R * .55, x + R * .85, y); c.lineWidth = ring; c.strokeStyle = INK; c.stroke(); return; }
  if (kind === 'x') { c.beginPath(); c.moveTo(x - R * .7, y - R * .7); c.lineTo(x + R * .7, y + R * .7); c.moveTo(x + R * .7, y - R * .7); c.lineTo(x - R * .7, y + R * .7); c.lineWidth = ring; c.strokeStyle = INK; c.stroke(); return; }
  const r = R * (kind === 'gulat' ? 1.15 : 1);
  ell(c, x, y, r, r); c.fillStyle = kind === 'pula' ? '#ff5a3c' : kind === 'dilaw' ? '#ffd23a' : o.puti ?? '#ffffff'; c.fill();
  c.save(); ell(c, x, y, r, r); c.clip();
  const look = f.tingin || [0, 0];
  const pr = r * (kind === 'gulat' ? .32 : kind === 'itim' ? 1.3 : (o.pupil ?? .52));
  const lx = clamp(look[0] + (o.fwd || 0), -1, 1), ly = clamp(look[1] + (o.down || 0), -1, 1);
  const px = x + lx * (r - pr) * .9, py = y + ly * (r - pr) * .9;
  ell(c, px, py, pr, pr); c.fillStyle = kind === 'pula' ? '#3a0808' : (o.iris ?? INK); c.fill();
  if (kind !== 'itim' && kind !== 'pula') { ell(c, px - pr * .38, py - pr * .4, pr * .34, pr * .34); c.fillStyle = 'rgba(255,255,255,.95)'; c.fill(); }
  const lid = Math.max(kind === 'duda' ? .5 : kind === 'antok' ? .55 : kind === 'galit' ? .4 : kind === 'lungkot' ? .3 : 0, blink > 0 ? .55 : 0);
  if (lid) {
    const ly2 = y - r + r * 2 * lid, tl = kind === 'galit' ? r * .45 : kind === 'lungkot' ? -r * .45 : 0;   // galit: lids slope down to the front; lungkot: up
    c.beginPath(); c.moveTo(x - r * 1.3, y - r * 1.3); c.lineTo(x + r * 1.3, y - r * 1.3); c.lineTo(x + r * 1.3, ly2 + tl); c.lineTo(x - r * 1.3, ly2 - tl); c.closePath();
    c.fillStyle = o.lid || '#888'; c.fill();
    c.beginPath(); c.moveTo(x - r * 1.3, ly2 - tl); c.lineTo(x + r * 1.3, ly2 + tl); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
  }
  c.restore();
  ell(c, x, y, r, r); c.lineWidth = ring; c.strokeStyle = INK; c.stroke();
}
// a short thick brow over an eye when mukha.kilay is set (> 0 worried or sad, < 0 angry); sd: -1 the left eye, 1 the right
function kilay(c, x, y, R, A, sd) {
  const f = A.f; let ka = f.kilay; if (ka == null) { if (f.mata === 'galit') ka = -.45; else return; }
  c.save(); c.translate(x, y - R * 1.45); c.rotate(sd * ka);
  c.beginPath(); c.moveTo(-R * .75, R * .08); c.quadraticCurveTo(0, -R * .2, R * .75, R * .08);
  c.lineWidth = Math.max(A.lw * 1.4, R * .3); c.strokeStyle = INK; c.lineCap = 'round'; c.stroke(); c.restore();
}
function pisngi(c, x, y, R) { ell(c, x, y, R * .75, R * .38); c.fillStyle = 'rgba(240,105,120,.42)'; c.fill(); }
// an open mouth seen from the front, w half wide; k 0..1 how open
function bibigBukas(c, x, y, w, k, lw, dila) {
  const h = w * (.45 + 1.1 * k);
  const mp = () => { c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - w * .12, x + w, y); c.quadraticCurveTo(x + w * .9, y + h, x, y + h); c.quadraticCurveTo(x - w * .9, y + h, x - w, y); c.closePath(); };
  mp(); fs(c, '#5a1f2a'); c.save(); mp(); c.clip(); ell(c, x, y + h * .95, w * .62, h * .45); c.fillStyle = '#e46f7d'; c.fill(); c.restore(); mp(); fs(c, null, lw);
  if (dila) { c.beginPath(); c.moveTo(x - w * .45, y + h * .6); c.lineTo(x - w * .45, y + h + w * .55); c.quadraticCurveTo(x, y + h + w * 1.15, x + w * .45, y + h + w * .55); c.lineTo(x + w * .45, y + h * .6); c.closePath(); fs(c, '#e8707e', lw * .8); }
}
// what a mukha.bibig asks for: how open the mouth is (0..1), the tongue out, a smile
function bibigOf(A, open0 = 0, dila0 = 0) {
  const b = A.f.bibig, t = A.t;
  let open = A.f.buka ?? open0, dila = dila0, ngiti = false;
  if (b === 'bukas' || b === 'o') open = A.f.buka ?? .6;
  else if (b === 'sigaw' || b === 'tahol') open = 1;
  else if (b === 'salita') open = A.f.buka ?? (.25 + .6 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)));
  else if (b === 'dila') { dila = 1; open = Math.max(open, .35); }
  else if (b === 'sara' || b === 'seryoso') { open = A.f.buka ?? 0; }
  if (b === 'ngiti' || b === 'dila') ngiti = true;
  return { open: clamp(open), dila, ngiti };
}

// ---------- the card ----------
let SEED = 3;
function buo(spec, o) {
  const laki = o.laki ?? 1;
  const [HW, TOP, BOT] = spec.box;            // half width, top (negative: above the origin), bottom (positive: below it)
  const res = o.res ?? spec.res ?? 760;
  const ppm = res / Math.max(2 * HW, BOT - TOP);
  const CW = Math.ceil(2 * HW * ppm), CH = Math.ceil((BOT - TOP) * ppm);
  const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
  const c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pw = 2 * HW * laki, ph = (BOT - TOP) * laki;
  const geo = new THREE.PlaneGeometry(pw, ph); geo.translate(0, ph / 2 - BOT * laki, 0);
  const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xe8e8e8, emissiveIntensity: .36, color: 0xeeeeee, alphaTest: .5, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, m); card.castShadow = false; card.userData.own = true;
  card.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  const [bl, bw, bo] = spec.blob || [.6, .3, .38];
  const blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 28), new THREE.MeshBasicMaterial({ color: 0x0a0812, transparent: true, opacity: bo ?? .38, depthWrite: false }));
  blob.userData.own = true; blob.rotation.x = -PI / 2; blob.scale.set(bl * laki, bw * laki, 1); blob.renderOrder = 1;
  const blobP = new THREE.Group(); blobP.add(blob); blobP.position.y = .012;
  if (spec.blob === false || o.anino === false) blobP.visible = false;
  const root = new THREE.Group(); root.add(card, blobP);
  return { c, canvas, tex, card, blob, blobP, root, CW, CH, ppm, TOP, laki };
}

// hayop(kind, o) → { root, card, canvas, kind, set, punto, upuan, isakay, hila, taas, hakbang, bilis, maxTilt, patag, lupa }
// o: kulay (a colour name of that animal, or '#hex'), laki (scale, 1 = real size), seed (blink rhythm), res (canvas
// pixels across the card's long side), anino: false (no shadow blob), patag: true (the card keeps the root's
// orientation instead of turning to the camera: on a wall or the floor), lupa (ground height for the blob, default 0),
// and options of each animal (see DEF below and README.md).
export function hayop(kind, o = {}) {
  const make = DEF[kind]; if (!make) throw new Error(`hayop: walang '${kind}' (${Object.keys(DEF).join(', ')})`);
  const spec = make(o);
  const B = buo(spec, o), { c, card, tex, root, blobP, blob, CW, CH, ppm, TOP, laki } = B;
  root.name = o.pangalan || kind;
  const seed = o.seed ?? (SEED = (SEED * 7.31 + 1.7) % 101);
  let state = { t: 0, gawa: spec.gawa0 ?? 'tayo', view: o.view ?? 'gilid', flip: o.flip ?? 1, mukha: {}, lakas: 1 };
  const P = { root, card, canvas: B.canvas, kind, laki, taas: spec.H * laki, maxTilt: spec.maxTilt ?? .75, patag: o.patag ?? spec.patag ?? false, lupa: o.lupa ?? 0, sakay: [], blob: blobP };
  const rate = spec.rate ?? 1, rateRun = spec.rateRun ?? rate * 1.6;
  P.hakbang = { lakad: (spec.hakbang?.lakad ?? 0) * laki, takbo: (spec.hakbang?.takbo ?? 0) * laki };   // metres a walk / run cycle covers
  P.bilis = { lakad: P.hakbang.lakad * rate, takbo: P.hakbang.takbo * rateRun };                       // metres a second at tulin 1
  let out = {};

  // the card turns to the camera about its origin (fully around Y, and back toward a camera above, up to maxTilt);
  // the shadow blob stays on the ground (y = lupa) and fades as the animal rises (a jump, a bird taking off)
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _wp = new THREE.Vector3();
  root.userData.harap = camera => {
    const wp = root.getWorldPosition(_wp);
    root.getWorldQuaternion(_q);
    const d = camera.position.clone().sub(wp);
    const yaw = Math.atan2(d.x, d.z);
    if (!P.patag) {
      const pitch = Math.atan2(d.y - P.taas * .5, Math.hypot(d.x, d.z));
      _q2.setFromEuler(new THREE.Euler(-clamp(pitch, 0, P.maxTilt), yaw, 0, 'YXZ'));
      card.quaternion.copy(_q.clone().invert().multiply(_q2));
    } else card.quaternion.identity();
    const h = wp.y - P.lupa;
    blobP.position.y = -h + .012;
    blobP.quaternion.copy(_q.clone().invert().multiply(_q2.setFromEuler(new THREE.Euler(0, P.patag ? 0 : yaw, 0))));
    const k = clamp(1 - h / 4); blob.material.opacity = ((spec.blob || [])[2] ?? .38) * k * (state.alpha ?? 1);
    blob.scale.set(((spec.blob || [])[0] ?? .6) * laki * (1 - .4 * (1 - k)), ((spec.blob || [])[1] ?? .3) * laki * (1 - .4 * (1 - k)), 1);
    if (state.view !== 'gilid') blob.scale.set(blob.scale.y * 1.25, blob.scale.x * .75, 1);   // front view: the long side runs away from the camera
  };

  function draw() {
    const s = state, t = s.t || 0, f = s.mukha || {};
    const view = s.view === 'harap' || s.view === 'likod' ? s.view : 'gilid';
    const run = s.gawa === 'takbo';
    const A = {
      t, f, view, side: view === 'gilid', back: view === 'likod', gawa: s.gawa || 'tayo', lakas: s.lakas ?? 1, seed, lw: spec.lw, flip: s.flip || 1,
      kurap: f.kurap ?? blinkAt(t, seed), ph: s.yugto ?? t * TAU * (run ? rateRun : rate) * (s.tulin ?? 1), o, s, out: {},
    };
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CW, CH);
    c.save(); c.translate(CW / 2, -TOP * ppm); c.scale(ppm * A.flip, ppm);
    if (s.alpha != null) c.globalAlpha = s.alpha;
    c.lineJoin = 'round'; c.lineCap = 'round';
    spec.draw(c, A);
    c.restore();
    if (s.anino > 0) {      // a dark shape that keeps its outline (a dog in the dark, a shadow)
      c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = Math.min(1, s.anino);
      c.fillStyle = s.kulayAnino || '#0c0a14'; c.fillRect(0, 0, CW, CH); c.restore();
    }
    tex.needsUpdate = true;
    out = A.out;
    for (const r of P.sakay) { const u = P.upuan(); r.p.root.position.set(u.x + (r.dx || 0) * (s.flip || 1), u.y - r.p.upoTaas, u.z); }
  }
  // set: t, gawa (action), view ('gilid' | 'harap' | 'likod'), flip (1 faces +x of the card, -1 the other way), yugto
  // (walk phase in radians: distance / hakbang * 2 PI), tulin (cycle speed, 1 = normal), lakas (0..1 how far into the
  // action), mukha { mata, tingin, kurap, bibig, buka, kilay, pisngi }, alpha, anino, kulayAnino, and options per animal
  P.set = (o2 = {}) => { state = { ...state, ...o2, mukha: o2.mukha ?? state.mukha }; draw(); return P; };
  // a point of the drawing (metres, y up negative) in the card's local space
  P.punto = (x, y) => V(x * (state.flip || 1) * laki, -y * laki, 0);
  // where a rider sits (card-local, a little in front of the card); null on animals nobody rides
  P.upuan = () => { const s = out.seat; return s ? V(s[0] * (state.flip || 1) * laki, -s[1] * laki, .05 * laki) : null; };
  // a person rides: their root goes onto the card at the seat and follows it (bob, flip); pose them 'sakay'
  P.isakay = (person, o2 = {}) => {
    card.add(person.root); if (person.root.children[1]) person.root.children[1].visible = false;   // no ground shadow up there
    P.sakay.push({ p: person, dx: o2.dx ?? 0 }); draw(); return person;
  };
  // where the shafts of a cart are tied (kabayo with harness, kalabaw): card-local
  P.hila = () => { const h = out.hila; return h ? V(h[0] * (state.flip || 1) * laki, -h[1] * laki, .02 * laki) : null; };
  P.set({});
  return P;
}

// ============================================================================================================
// FOUR-LEGGED ANIMALS: one rig for all (dogs, cats, carabao, cow, horse, pig, goat, rat, monkey on all fours)
// ============================================================================================================
const GAIT = {
  lakad: { off: { bF: 0, fF: .25, bN: .5, fN: .75 }, duty: .62 },
  trot: { off: { bF: 0, fN: 0, bN: .5, fF: .5 }, duty: .45 },
  gallop: { off: { bF: 0, bN: .1, fF: .42, fN: .52 }, duty: .36 },
};
function footAt(u, rest, S, lift, duty) {
  u = fract(u);
  if (u < duty) return [rest + S / 2 - S * (u / duty), 0];
  const v = (u - duty) / (1 - duty);
  return [rest - S / 2 + S * sm(v), -lift * Math.sin(PI * v)];
}
const TUNOG = new Set(['tunog', 'tahol', 'ngiyaw', 'unga', 'oink', 'mee', 'hiyaw', 'tili', 'putak', 'kwak', 'huni', 'sigaw', 'kokak', 'sitsit']);

function quadPose(A, Q) {
  const t = A.t, g = A.gawa, k = A.lakas, r = Q.ulo.r;
  const off = Q.off ?? (Q.fx - Q.bx) * .1;
  const P = {
    dx: 0, dy: 0, rot: 0, pivot: [0, -Q.y], off, feet: {}, hx: 0, hy: 0, hrot: Q.hrot0 ?? 0, open: 0, dila: 0, headAbs: null, headK: 0,
    tail: Q.wag ? Q.wag(t, A) : .1 * Math.sin(t * 2.1 + A.seed), ear: earFlick(t, A.seed), br: 1 + .03 * Math.sin(t * 2.4 + A.seed), sit: 0, lie: 0, mata: null, haunch: 0,
  };
  const rest = { fN: Q.fx, fF: Q.fx + off, bN: Q.bx, bF: Q.bx + off };
  for (const key in rest) P.feet[key] = [rest[key], 0];
  P.hrot += .05 * Math.sin(t * .8 + A.seed * 3);
  if (g === 'lakad' || g === 'takbo') {
    const run = g === 'takbo', G = GAIT[run ? (Q.gallop ? 'gallop' : 'trot') : 'lakad'];
    const u = A.ph / TAU, S = (run ? Q.S * 1.7 : Q.S) * k, lift = (run ? Q.lift * 1.5 : Q.lift) * k;
    for (const key in rest) P.feet[key] = footAt(u + G.off[key], rest[key] + (run ? Q.S * .1 : 0), S, lift, G.duty);
    const b = Q.bob ?? Q.y * .03;
    P.dy = run ? -b * 2.4 * Math.abs(Math.sin(TAU * u)) : -b * (.5 - .5 * Math.cos(2 * TAU * u));
    P.rot = run ? .06 * Math.sin(TAU * u) * k : .012 * Math.sin(TAU * u);
    P.hy = (run ? .9 : .6) * b * Math.sin(2 * TAU * u + 1);
    P.hrot = (Q.hrot0 ?? 0) + (run ? -.06 : .04 * Math.sin(2 * TAU * u));
    P.tail = (Q.wag ? Q.wag(t, A) * .5 : 0) + .15 * Math.sin(TAU * u) + (run ? (Q.runTail ?? -.25) : 0);
    if (run && Q.pant) { P.open = .4; P.dila = 1; }
  } else if (g === 'upo') {
    // the hips drop to the ground and the front rises until the front legs stand straight
    const hip = [Q.bx, -Q.y + Q.ay], hipTo = [Q.bx + (Q.fx - Q.bx) * .1, -(Q.sitH ?? Q.Hb * 1.1)];
    const D = Q.fx - Q.bx, want = (Q.l1 + Q.l2) * .97 + (Q.fh ?? 0), hs = -hipTo[1];
    const th = Math.asin(clamp((want - hs) / D, 0, .95));
    P.pivot = hip; P.rot = -th * k; P.dx = (hipTo[0] - hip[0]) * k; P.dy = (hipTo[1] - hip[1]) * k;
    const sx = hipTo[0] + D * Math.cos(th);
    P.feet.fN = [lerp(rest.fN, sx + .01, k), 0]; P.feet.fF = [lerp(rest.fF, sx + off * .7, k), 0];
    P.feet.bN = [lerp(rest.bN, hipTo[0] + D * .3, k), 0]; P.feet.bF = [lerp(rest.bF, hipTo[0] + D * .3 + off * .5, k), 0];
    P.hrot = (Q.hrot0 ?? 0) * .4 + th * .75 * k + .05 * Math.sin(t * .8 + A.seed * 3);
    P.sit = k; P.haunch = k; P.tail = (Q.sitTail ?? .9) * k + (1 - k) * P.tail + (Q.wag ? Q.wag(t, A) * .3 : 0);
  } else if (g === 'higa' || g === 'tulog') {
    const drop = Q.y - Q.Hb * 1.0;
    P.dy = drop * k;
    const reach = (Q.l1 + Q.l2) * .85;
    P.feet.fN = [lerp(rest.fN, Q.fx + reach * .75, k), 0]; P.feet.fF = [lerp(rest.fF, Q.fx + reach * .75 + off, k), 0];
    P.feet.bN = [lerp(rest.bN, Q.bx + (Q.fx - Q.bx) * .3, k), 0]; P.feet.bF = [lerp(rest.bF, Q.bx + (Q.fx - Q.bx) * .3 + off, k), 0];
    P.lie = k; P.haunch = k; P.tail = (Q.lieTail ?? 1.3) * k + (1 - k) * P.tail;
    if (g === 'tulog') {
      P.headAbs = [Q.fx + reach * .55 + r * .4, -r * 1.0 - (Q.lw2 ?? .05) * .6]; P.headK = k; P.hrot = (Q.hrot0 ?? 0) * .3 + .15;
      P.mata = 'pikit'; P.br = 1 + .06 * Math.sin(t * 1.6 + A.seed);
    } else P.hy = -drop * .25 * k;
  } else if (g === 'kain' || g === 'amoy') {
    const eat = g === 'kain';
    const tgt = [Q.head[0] + r * .2, -r * (eat ? 1.05 : 1.6) - (eat ? 0 : (-Q.head[1] - r) * .25)];
    P.headAbs = [tgt[0] + .012 * Math.sin(t * (eat ? 3 : 17)), tgt[1]]; P.headK = k;
    P.hrot = lerp(P.hrot, (eat ? 1.0 : .6) + (Q.hrot0 ?? 0) * .3, k);
    P.rot = .04 * k;
    if (eat) P.open = (.12 + .12 * Math.sin(t * 9)) * (fract(t * .4) < .6 ? 1 : 0);
  } else if (TUNOG.has(g)) {
    const rt = Q.tunogRate ?? 1.6, ph = fract(t * rt);
    P.open = (ph < .45 ? Math.sin(ph / .45 * PI) : 0) * k;
    P.hrot = (Q.hrot0 ?? 0) * .5 - .3 * k - P.open * .12; P.hy = -r * .2 * k;
    P.dy = -P.open * Q.y * .025;
  } else if (g === 'kawag' || g === 'saya') {     // happy: the tail wags hard, the rump wiggles, the tongue is out
    P.tail = (Q.wagUp ?? -.2) + .6 * Math.sin(t * 19); P.rot = .025 * Math.sin(t * 19); P.open = .45; P.dila = Q.pant ? 1 : 0;
    P.mata = 'masaya'; P.hrot = (Q.hrot0 ?? 0) - .12 + .05 * Math.sin(t * 9.5);
  } else if (g === 'talon') {      // legs reach out as in a leap (move root.position.y with lukso())
    P.feet.fN = [Q.fx + Q.S * 1.1, -Q.y * .55]; P.feet.fF = [Q.fx + Q.S * 1.2, -Q.y * .5];
    P.feet.bN = [Q.bx - Q.S * .9, -Q.y * .25]; P.feet.bF = [Q.bx - Q.S * .8, -Q.y * .2];
    P.rot = -.12; P.tail = -.5; P.hrot = (Q.hrot0 ?? 0) - .1;
  }
  Q.pose?.(g, P, A, rest);
  return P;
}

function legPts(Q, P, key, att) {
  const front = key[0] === 'f', l1 = front ? Q.l1 : (Q.bl1 ?? Q.l1), l2 = front ? Q.l2 : (Q.bl2 ?? Q.l2);
  const ft = P.feet[key];
  return ik2(att, [ft[0], ft[1] - (Q.fh ?? 0)], l1, l2, front ? (Q.kneeF ?? 1) : (Q.kneeB ?? -1));
}
function quadFoot(c, p, Q, col, lw, front) {
  const [x, y0] = p, y = y0 + (Q.fh ?? 0);
  if (Q.foot === 'kuko') {         // hoof
    const w = (Q.lw2 * .55), h = Q.fh ?? Q.lw2 * .5;
    if (front) { c.beginPath(); c.roundRect(x - w * 1.05, y - h, w * 2.1, h, w * .3); fs(c, Q.col.hoof ?? '#3a3036', lw * .8); return; }
    c.beginPath(); c.moveTo(x - w, y - h); c.lineTo(x + w * .9, y - h); c.lineTo(x + w * 1.3, y); c.lineTo(x - w * 1.05, y); c.closePath(); fs(c, Q.col.hoof ?? '#3a3036', lw * .8);
  } else {
    const s = Q.paw ?? Q.lw2 * .6;
    if (front) { ell(c, x, y - s * .55, s * 1.05, s * .62); fs(c, col, lw * .8); return; }
    ell(c, x + s * .45, y - s * .58, s * 1.3, s * .62); fs(c, col, lw * .8);
  }
}

function quadSide(c, A, Q, P) {
  const lw = A.lw, C = Q.col, base = C.base, far = C.far ?? shade(base, -.24);
  const T = p => { const q = rotP(p, P.pivot, P.rot); return [q[0] + P.dx, q[1] + P.dy]; };
  const by = -Q.y, ay = by + Q.ay, off = P.off;
  const att = { fN: T([Q.fx, ay]), fF: T([Q.fx + off, ay]), bN: T([Q.bx, ay]), bF: T([Q.bx + off, ay]) };
  const L = {}; for (const key of ['fN', 'fF', 'bN', 'bF']) L[key] = legPts(Q, P, key, att[key]);
  const legW = key => key[0] === 'f' ? [Q.lw1, Q.lw2] : [Q.blw1 ?? Q.lw1, Q.blw2 ?? Q.lw2];
  const legCol = (key, dim) => { const lc = key[0] === 'f' ? (C.legF ?? C.leg ?? base) : (C.legB ?? C.leg ?? base); return dim ? shade(lc, -.24) : lc; };
  const seg = (pts, w1, w2, col) => { line(c, [pts[0], pts[1]], w1, col); line(c, [pts[1], pts[2]], w2, col); };
  // the tail, behind everything
  const tb = T([Q.tail[0], by + Q.tail[1]]);
  c.save(); c.translate(tb[0], tb[1]); c.rotate(P.rot + P.tail); Q.drawTail(c, A, P); c.restore();
  // far legs, a shade darker
  for (const key of ['bF', 'fF']) {
    const [w1, w2] = legW(key), col = legCol(key, true);
    seg(L[key], w1 + lw * 2, w2 + lw * 2, INK); seg(L[key], w1, w2, col);
    Q.sock?.(c, A, L[key], key, true); quadFoot(c, L[key][2], Q, col, lw);
  }
  // near legs' ink and the neck's ink before the body, their colour after it: they join the body without a line
  for (const key of ['bN', 'fN']) { const [w1, w2] = legW(key); seg(L[key], w1 + lw * 2, w2 + lw * 2, INK); }
  const hRest = T(Q.head);
  let hc = [hRest[0] + P.hx, hRest[1] + P.hy];
  if (P.headAbs) hc = [lerp(hc[0], P.headAbs[0], P.headK), lerp(hc[1], P.headAbs[1], P.headK)];
  A.out.head = hc;
  const nb = T([Q.neck[0], by + Q.neck[1]]);
  const nk = [nb, [lerp(nb[0], hc[0], .5) + (Q.neckBow ?? 0), lerp(nb[1], hc[1], .5)], hc];
  line(c, nk, Q.nw + lw * 2, INK);
  // the body
  const bc = T([0, by]);
  c.save(); c.translate(bc[0], bc[1]); c.rotate(P.rot);
  const body = () => egg(c, 0, 0, Q.Lf, Q.Lb, Q.Ht * P.br, Q.Hb);
  body(); fs(c, base);
  c.save(); body(); c.clip();
  if (C.belly) { ell(c, (Q.Lf - Q.Lb) * .3, Q.Hb * 1.05, (Q.Lf + Q.Lb) * .42, Q.Hb * .55); c.fillStyle = C.belly; c.fill(); }
  Q.pattern?.(c, A, 'gilid');
  c.restore();
  body(); fs(c, null, lw);
  c.restore();
  // near legs' colour, then the neck's
  for (const key of ['bN', 'fN']) {
    const [w1, w2] = legW(key), col = legCol(key, false);
    seg(L[key], w1, w2, col); Q.sock?.(c, A, L[key], key, false); quadFoot(c, L[key][2], Q, col, lw);
  }
  line(c, nk, Q.nw, C.neck ?? base);
  if (C.neckPat) C.neckPat(c, nk, Q);
  Q.neckSide?.(c, A, nk, P);
  // the haunch: a thigh line on the body (a full thigh when sitting or lying)
  if (Q.haunch !== false) {
    const hp = att.bN, R = Q.haunchR ?? Q.Hb * 1.05;
    c.save(); c.translate(hp[0], hp[1]); c.rotate(P.rot);
    if (P.haunch > .3) { egg(c, R * .25, -R * .2, R * .9, R * .75, R * .8, R * .55); fs(c, base); c.save(); c.clip(); Q.pattern?.(c, A, 'hita'); c.restore(); egg(c, R * .25, -R * .2, R * .9, R * .75, R * .8, R * .55); fs(c, null, lw); }
    else { c.beginPath(); c.arc(R * .1, -R * .1, R * .95, -PI * .95, -PI * .3); c.lineWidth = lw * .9; c.strokeStyle = INK; c.stroke(); }
    c.restore();
  }
  Q.bodySide?.(c, A, T, P, bc);
  // the head
  c.save(); c.translate(hc[0], hc[1]); c.rotate(P.rot + P.hrot); uloSide(c, A, Q, P); c.restore();
  A.out.seat = Q.upuan ? T([Q.upuan[0], by + Q.upuan[1]]) : null;
  A.out.hila = Q.hila ? T([Q.hila[0], by + Q.hila[1]]) : null;
}

function quadFront(c, A, Q, P, back) {
  const lw = A.lw, C = Q.col, base = C.base, far = C.far ?? shade(base, -.24), g = A.gawa, r = Q.ulo.r;
  const W = Q.W * (Q.fW ?? 1.25);
  const u = A.ph / TAU, walk = g === 'lakad' || g === 'takbo';
  const lift = o => walk ? Math.max(0, Math.sin(TAU * (u + o))) * Q.lift * (g === 'takbo' ? 1.5 : 1.0) : 0;
  const sway = walk ? Math.sin(TAU * u) * W * .05 : 0;
  const sit = P.sit, lie = P.lie;
  const by = lie ? lerp(-Q.y + P.dy, -Q.Hb * 1.02, lie) : -Q.y + P.dy - sit * Q.Hb * .15;   // the body's middle
  const ht = Q.Ht * (1 + sit * .55) * P.br * (Q.fHt ?? 1.1), hb = Q.Hb * (lie ? .9 : 1.08);
  const fh = Q.fh ?? 0, lwF = Q.lw1 * 1.12, lwB = (Q.blw1 ?? Q.lw1) * .95;
  const legCol = near => near ? (C.legF ?? C.leg ?? base) : shade(C.legB ?? C.leg ?? base, -.24);
  const legF = (sd, near) => {      // a leg seen from the front: the front pair near, the hind pair behind
    const x0 = sd * W * (near ? .5 : .3) + sway, x1 = sd * W * (near ? .54 : .3);
    const ly = (near ? 0 : -Q.y * .05) - lift(near ? (sd > 0 ? .75 : .25) : (sd > 0 ? .5 : 0));
    const top = near ? by + hb * (sit ? -.2 : .5) - (sit ? ht * .3 : 0) : by + hb * .3;
    const w = near ? lwF : lwB, col = legCol(near), pts = [[x0, top], [lerp(x0, x1, .5), lerp(top, ly - fh, .5)], [x1, ly - fh]];
    line(c, pts, w + lw * 2, INK); line(c, pts, w, col);
    Q.sock?.(c, A, pts, near ? 'fN' : 'bN', !near);
    quadFoot(c, [x1, ly], Q, col, lw, true);
  };
  // where the head goes: in front of the chest, a little below where it is in side view
  const topY = by - ht;
  let hc = [sway * .6 + P.hx * .2, (Q.headF ?? lerp(Q.head[1], topY, .25)) + P.hy + P.dy * .5 - sit * Q.Hb * .1];
  if (lie) hc[1] = lerp(hc[1], g === 'tulog' ? -r * (Q.ulo.long ?? 1) * 1.02 : hc[1] + (Q.y - Q.Hb) * .75, lie);
  if (P.headAbs) hc = [lerp(hc[0], 0, P.headK), lerp(hc[1], -r * (Q.ulo.long ?? 1) * .98 * (Q.ulo.fs ?? 1.1), P.headK)];
  const fs1 = Q.ulo.fs ?? 1.1;
  const head = isBack => { c.save(); c.translate(hc[0], hc[1]); c.rotate(P.hrot * .2); c.scale(fs1, fs1); uloFront(c, A, Q, P, isBack); c.restore(); };
  const bodyP = () => egg(c, sway, by, W, W, ht, hb);
  if (back) {                   // from behind: the head behind the body, the hind legs in front, the tail over them
    head(true);
    for (const sd of [-1, 1]) legF(sd, false);
    bodyP(); fs(c, base, lw);
    for (const sd of [-1, 1]) { const x0 = sd * W * .45 + sway, top = by + hb * .2, ly = -lift(sd > 0 ? .5 : 0); const pts = [[x0, top], [sd * W * .5, ly - fh]]; line(c, pts, lwB * 1.1 + lw * 2, INK); line(c, pts, lwB * 1.1, legCol(true)); quadFoot(c, [sd * W * .5, ly], Q, legCol(true), lw, true); }
    for (const sd of [-1, 1]) { c.save(); c.translate(sway + sd * W * .35, by + hb * .05); c.rotate(sd * .3); egg(c, 0, 0, W * .5, W * .5, hb * .9, hb * .7); fs(c, base, lw); c.restore(); }
    c.save(); c.translate(sway, by - ht * .3); c.rotate(PI / 2 + P.tail * .5); Q.drawTail(c, A, P); c.restore();
    return;
  }
  if (!lie && !sit) for (const sd of [-1, 1]) legF(sd, false);
  if (sit) for (const sd of [-1, 1]) {    // haunches at the sides, the hind feet forward
    const pw = Q.paw ?? Q.lw2 * .6;
    egg(c, sd * W * .78 + sway, -Q.Hb * .6, W * .48, W * .48, Q.Hb * .65, Q.Hb * .55); fs(c, far, lw);
    ell(c, sd * W * .95, -pw * .6, pw * 1.2, pw * .72); fs(c, far, lw);
  }
  bodyP(); fs(c, base);
  c.save(); bodyP(); c.clip();
  ell(c, sway, by + hb * .25, W * .58, hb * .85); c.fillStyle = C.chest ?? C.belly ?? shade(base, .12); c.fill();
  Q.patternF?.(c, A);
  c.restore();
  bodyP(); fs(c, null, lw);
  if (lie) for (const sd of [-1, 1]) { const pw = Q.paw ?? Q.lw2 * .6; ell(c, sd * W * .42, -pw * .6, pw * 1.25, pw * .7); fs(c, legCol(true), lw); }
  else for (const sd of [-1, 1]) legF(sd, true);
  // a short neck from the chest up into the head
  const nBot = [sway, by - ht * .2];
  line(c, [nBot, hc], Q.nw * .85 + lw * 2, INK); line(c, [nBot, hc], Q.nw * .85, C.neck ?? base);
  Q.bodyFront?.(c, A, P, { by, ht, hb, sway, hc });
  head(false);
  A.out.seat = Q.upuan ? [0, by - ht * .95] : null;
  A.out.hila = Q.hila ? [W * .9, by] : null;
}

// ---- heads ----
// ear shapes: drawn from the root pointing up (-y), turned into place
function earShape(c, uri, r, s) {
  if (uri === 'tulis' || uri === 'tayo') { const h = r * .78 * s, w = r * .62 * s; c.beginPath(); c.moveTo(-w / 2, 0); c.quadraticCurveTo(-w * .5, -h * .55, -w * .05, -h); c.quadraticCurveTo(w * .1, -h * 1.02, w * .2, -h * .9); c.quadraticCurveTo(w * .55, -h * .45, w / 2, 0); c.closePath(); }
  else if (uri === 'kabayo') { const h = r * .75 * s, w = r * .4 * s; c.beginPath(); c.moveTo(-w / 2, 0); c.quadraticCurveTo(-w * .6, -h * .6, 0, -h); c.quadraticCurveTo(w * .6, -h * .6, w / 2, 0); c.closePath(); }
  else if (uri === 'daga' || uri === 'unggoy') { ell(c, 0, -r * .32 * s, r * .38 * s, r * .38 * s); }
  else if (uri === 'baboy') { const h = r * .75 * s, w = r * .6 * s; c.beginPath(); c.moveTo(-w / 2, 0); c.quadraticCurveTo(-w * .4, -h * .7, w * .1, -h); c.quadraticCurveTo(w * .4, -h * .5, w / 2, 0); c.closePath(); }
  else { const h = r * (uri === 'kambing' ? 1.05 : uri === 'baka' ? .8 : .95) * s, w = r * (uri === 'baka' ? .42 : .5) * s; leaf(c, h, w); }
}
const EAR_S = {      // side view: [near root x, y, angle, far root x, y, angle] in head radii (radians for angles)
  tulis: [.05, -.72, -.08, -.32, -.66, -.38], tayo: [-.08, -.74, -.22, -.36, -.62, -.5],
  luyloy: [-.12, -.7, PI + .28, -.38, -.62, PI + .55], baka: [-.42, -.42, -PI / 2 - .35, -.42, -.55, -PI / 2 - .7],
  kambing: [-.35, -.5, PI + .75, -.4, -.6, -PI / 2 - .6], kabayo: [-.2, -.82, -.25, -.42, -.74, -.45],
  baboy: [-.15, -.72, .55, -.4, -.66, .25], daga: [-.3, -.62, -.25, -.48, -.6, -.6], unggoy: [-.28, .05, -.4, -.1, -.1, 0],
};
const EAR_F = {      // front view: right ear root x, y, angle (the left mirrors), and whether it hangs in front of the head
  tulis: [.6, -.6, .38, 0], tayo: [.58, -.62, .42, 0], luyloy: [.86, -.5, PI - .62, 1], baka: [.88, -.32, PI / 2 + .22, 0],
  kambing: [.78, -.38, PI * .72, 1], kabayo: [.42, -.85, .22, 0], baboy: [.5, -.72, .62, 1], daga: [.7, -.62, .55, 0], unggoy: [.98, -.05, PI / 2, 0],
};
function earInner(c, uri, r, s) {
  c.save(); c.scale(.55, .62); c.translate(0, -r * .05); earShape(c, uri, r, s); c.restore();
}
function earS(c, A, Q, flick, isFar) {
  const H = Q.ulo, e = H.ear; if (!e) return;
  const base = Q.col.ear ?? Q.col.head ?? Q.col.base, col = isFar ? shade(base, -.24) : base, r = H.r, E = EAR_S[e.uri];
  const [x, y, a] = isFar ? E.slice(3) : E.slice(0, 3);
  c.save(); c.translate(x * r, y * r); c.rotate(a + (isFar ? 0 : flick * (e.uri === 'luyloy' ? -.35 : -.3)));
  earShape(c, e.uri, r, e.s ?? 1); fs(c, col, A.lw);
  if (!isFar && Q.col.earIn && e.uri !== 'luyloy') { earInner(c, e.uri, r, e.s ?? 1); c.fillStyle = Q.col.earIn; c.fill(); }
  c.restore();
}
function earF(c, A, Q, flick, front) {
  const H = Q.ulo, e = H.ear; if (!e) return;
  const E = EAR_F[e.uri]; if (!!E[3] !== front) return;
  const base = Q.col.ear ?? Q.col.head ?? Q.col.base, r = H.r;
  for (const sd of [-1, 1]) {
    c.save(); c.translate(sd * E[0] * r * (H.fw ?? 1), E[1] * r); c.rotate(sd * (E[2] + (sd > 0 ? flick * .3 : 0)));
    earShape(c, e.uri, r, e.s ?? 1); fs(c, base, A.lw);
    if (Q.col.earIn && !front) { earInner(c, e.uri, r, e.s ?? 1); c.fillStyle = Q.col.earIn; c.fill(); }
    c.restore();
  }
}
// horns: kalabaw (big crescents sweeping back), baka (short, up), kambing (curving back)
function hornPts(uri, r, sd, front) {
  if (front) {
    if (uri === 'kalabaw') return bez([sd * .4 * r, -.72 * r], [sd * 1.5 * r, -1.0 * r], [sd * 2.7 * r, -.55 * r], [sd * 2.75 * r, -1.75 * r], 18);
    if (uri === 'baka') return bez([sd * .5 * r, -.78 * r], [sd * .95 * r, -1.0 * r], [sd * 1.2 * r, -1.2 * r], [sd * 1.0 * r, -1.55 * r], 10);
    return bez([sd * .25 * r, -.85 * r], [sd * .38 * r, -1.5 * r], [sd * .95 * r, -1.65 * r], [sd * 1.08 * r, -1.15 * r], 12);
  }
  const o = sd < 0 ? .12 * r : 0;     // the far horn a little behind
  if (uri === 'kalabaw') return bez([-.05 * r - o, -.82 * r], [-.85 * r - o, -1.15 * r], [-2.0 * r - o, -.75 * r], [-2.25 * r - o, -1.6 * r], 18);
  if (uri === 'baka') return bez([.02 * r - o, -.85 * r], [.18 * r - o, -1.15 * r], [.08 * r - o, -1.4 * r], [.35 * r - o, -1.55 * r], 10);
  return bez([-.05 * r - o, -.85 * r], [-.15 * r - o, -1.45 * r], [-.75 * r - o, -1.6 * r], [-.98 * r - o, -1.15 * r], 12);
}
// 2026-12-17: a reindeer's antlers (horn uri 'usa'): a beam sweeping up and back, three tines off it
function antler(c, A, Q, front, sd) {
  const H = Q.ulo, r = H.r, col = H.horn.col ?? '#d9c39a', dim = !front && sd < 0;
  const o = sd < 0 ? .16 * r : 0;
  const beam = front ? bez([sd * .3 * r, -.8 * r], [sd * .95 * r, -1.5 * r], [sd * 1.5 * r, -2.0 * r], [sd * 1.25 * r, -2.75 * r], 14)
    : bez([-.05 * r - o, -.82 * r], [-.35 * r - o, -1.6 * r], [-1.25 * r - o, -1.95 * r], [-.95 * r - o, -2.75 * r], 14);
  const tines = front ? [[.3, [sd * 1.55 * r, -1.6 * r]], [.55, [sd * .6 * r, -2.3 * r]], [.78, [sd * 1.8 * r, -2.55 * r]]]
    : [[.28, [.35 * r - o, -1.7 * r]], [.52, [-.15 * r - o, -2.4 * r]], [.76, [-1.55 * r - o, -2.6 * r]]];
  const fill = dim ? shade(col, -.25) : col;
  for (const [k, tip] of tines) { const b = beam[Math.round(k * (beam.length - 1))]; const m = [(b[0] + tip[0]) / 2 + (tip[1] - b[1]) * .12, (b[1] + tip[1]) / 2]; taper(c, bez(b, m, m, tip, 8), r * .13, r * .04); fs(c, fill, A.lw * .8); }
  taper(c, beam, r * .2, r * .06); fs(c, fill, A.lw);
}
function horn(c, A, Q, front, sd) {
  if (Q.ulo.horn.uri === 'usa') return antler(c, A, Q, front, sd);
  const H = Q.ulo, h = H.horn, r = H.r, pts = hornPts(h.uri, r, sd, front);
  const w0 = r * (h.uri === 'kalabaw' ? .42 : h.uri === 'baka' ? .22 : .22), col = h.col ?? (h.uri === 'kalabaw' ? '#4c4752' : h.uri === 'baka' ? '#ece0c2' : '#9a8668');
  taper(c, pts, w0, r * .05); fs(c, !front && sd < 0 ? shade(col, -.25) : col, A.lw);
  if (h.uri === 'kalabaw') {      // ridges across the horn
    c.strokeStyle = 'rgba(30,25,35,.55)'; c.lineWidth = A.lw * .6;
    for (let i = 2; i < pts.length * .6; i += 2) { const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, w = lerp(w0, r * .05, i / pts.length) * .42; c.beginPath(); c.moveTo(p[0] - dy / d * w, p[1] + dx / d * w); c.lineTo(p[0] + dy / d * w, p[1] - dx / d * w); c.stroke(); }
  }
  if (h.uri === 'baka') { const p = pts[pts.length - 1]; ell(c, p[0], p[1], r * .05, r * .05); c.fillStyle = '#3a3036'; c.fill(); }
}

function uloSide(c, A, Q, P) {
  const H = Q.ulo, r = H.r, lw = A.lw, C = Q.col, base = C.head ?? C.base;
  const sL = H.snL, sH = H.snH, sY = H.snY ?? 0;
  const { open, dila, ngiti } = bibigOf(A, P.open, P.dila);
  const ex = A.f; const mataK = P.mata && !ex.mata ? P.mata : undefined;
  const hornS = sd => { c.save(); c.translate(0, -r * .82); c.rotate(-(H.hornRot ?? 0)); c.translate(0, r * .82); horn(c, A, Q, false, sd); c.restore(); };
  if (H.horn) hornS(-1);
  earS(c, A, Q, P.ear, true);
  H.behind?.(c, A, P);
  // the lower jaw opens about a hinge under the eye
  const hx = r * .25, hy = sY + sH * .5;
  if (open > .02) {
    const ang = open * (H.jaw ?? .5), jl = sL - hx;
    const tip = rotP([sL * .95, hy + sH * .25], [hx, hy], ang);
    c.beginPath(); c.moveTo(hx, hy - sH * .3); c.lineTo(sL * .96, sY + sH * .15); c.lineTo(tip[0], tip[1]); c.lineTo(hx, hy + sH * .3); c.closePath(); fs(c, '#5a1f2a', lw * .8);
    c.save(); c.translate(hx, hy); c.rotate(ang);
    egg(c, jl * .5, sH * .12, jl * .47, jl * .5, sH * .2, sH * .36); fs(c, C.muzzle ?? base, lw);
    ell(c, jl * .55, -sH * .04, jl * .35, sH * .14); c.fillStyle = '#e46f7d'; c.fill();
    c.restore();
  }
  // skull and snout under one outline
  const skull = () => ell(c, 0, 0, r * (H.sx ?? 1), r * (H.sy ?? 1));
  const snout = () => egg(c, r * .15, sY, sL - r * .15, r * .35, sH, sH * (H.chin ?? 1));
  c.lineWidth = lw * 2; c.strokeStyle = INK; skull(); c.stroke(); snout(); c.stroke();
  skull(); c.fillStyle = base; c.fill(); snout(); c.fill();
  c.save(); skull(); c.clip(); H.patS?.(c, A, P); c.restore();
  if (C.muzzle) { c.save(); snout(); c.clip(); ell(c, sL * .92, sY + sH * .15, (sL - r * .2) * .62, sH * 1.35); c.fillStyle = C.muzzle; c.fill(); c.restore(); }
  if (H.face) { c.save(); skull(); c.clip(); ell(c, r * .55, r * .1, r * .62, r * .78); c.fillStyle = H.face; c.fill(); c.restore(); c.save(); snout(); c.clip(); c.fillStyle = H.face; c.fillRect(0, -r, sL + r, 2 * r); c.restore(); }
  // nose
  const n = H.nose ?? 'aso', nr = H.nr ?? sH * .42;
  if (n === 'aso') { ell(c, sL - nr * .55, sY - sH * .42, nr, nr * .72); fs(c, C.nose ?? INK, lw * .6); ell(c, sL - nr * .8, sY - sH * .55, nr * .32, nr * .2); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); }
  else if (n === 'pusa') { c.beginPath(); c.moveTo(sL - nr * 1.2, sY - sH * .65); c.lineTo(sL + nr * .1, sY - sH * .55); c.lineTo(sL - nr * .35, sY - sH * .05); c.closePath(); fs(c, C.nose ?? '#e58a96', lw * .6); }
  else if (n === 'baboy') { ell(c, sL - sH * .05, sY, sH * .32, sH * .98); fs(c, C.nose ?? shade(base, -.12), lw); ell(c, sL - sH * .02, sY - sH * .25, sH * .1, sH * .2); c.fillStyle = 'rgba(60,20,30,.75)'; c.fill(); }
  else if (n === 'baka') { ell(c, sL - sH * .38, sY - sH * .12, sH * .2, sH * .12, -.5); c.fillStyle = INK; c.fill(); }
  else if (n === 'daga') { ell(c, sL - nr * .2, sY - sH * .2, nr, nr); fs(c, C.nose ?? '#e58a96', lw * .6); }
  else if (n === 'unggoy') { ell(c, sL - sH * .3, sY - sH * .25, sH * .12, sH * .08); c.fillStyle = INK; c.fill(); }
  // mouth line
  if (open <= .02) {
    const my = sY + sH * (H.mY ?? .5);
    c.beginPath(); c.moveTo(sL - sH * .3, my); c.quadraticCurveTo((sL + r * .35) / 2, my + sH * .22, r * .35, my - (ngiti ? sH * .35 : sH * .05));
    c.lineWidth = lw * .9; c.strokeStyle = INK; c.stroke();
  }
  if (dila) {        // the tongue hangs out of the side of the mouth
    const tx = sL * .55, ty = sY + sH * .55 + (open > .02 ? sH * .5 * open : 0);
    c.beginPath(); c.moveTo(tx - sH * .35, ty - sH * .1); c.quadraticCurveTo(tx - sH * .4, ty + sH * .9, tx, ty + sH * .95); c.quadraticCurveTo(tx + sH * .4, ty + sH * .9, tx + sH * .35, ty - sH * .1); c.closePath(); fs(c, '#e8707e', lw * .8);
    c.beginPath(); c.moveTo(tx, ty + sH * .1); c.lineTo(tx, ty + sH * .55); c.lineWidth = lw * .5; c.strokeStyle = 'rgba(90,20,40,.6)'; c.stroke();
  }
  H.sideFace?.(c, A, P);
  // eye
  mata(c, H.ex * r, H.ey * r, H.er * r, A, { fwd: .38, lid: base, uri: mataK });
  kilay(c, H.ex * r, H.ey * r, H.er * r, A, 1);
  if (A.f.pisngi ?? H.pisngi) pisngi(c, H.ex * r + r * .05, H.ey * r + H.er * r * 1.6, H.er * r);
  // near ear and horn over the head
  earS(c, A, Q, P.ear, false);
  if (H.horn) hornS(1);
  H.over?.(c, A, P);
}

function uloFront(c, A, Q, P, back) {
  const H = Q.ulo, r = H.r, lw = A.lw, C = Q.col, base = C.head ?? C.base;
  const { open, dila, ngiti } = bibigOf(A, P.open, P.dila);
  const mataK = P.mata && !A.f.mata ? P.mata : undefined;
  const fw = H.fw ?? 1, lg = H.long ?? 1;
  const skull = () => egg(c, 0, 0, r * fw, r * fw, r, r * lg);
  if (H.horn) for (const sd of [-1, 1]) horn(c, A, Q, true, sd);
  earF(c, A, Q, P.ear, false);
  H.behindF?.(c, A, P);
  skull(); fs(c, base);
  c.save(); skull(); c.clip(); H.patF?.(c, A, P);
  if (H.face && !back) { ell(c, 0, r * (.12 + (lg - 1) * .5), r * .78 * fw, r * (.78 + (lg - 1) * .6)); c.fillStyle = H.face; c.fill(); }
  c.restore();
  skull(); fs(c, null, lw);
  if (back) { earF(c, A, Q, P.ear, true); H.overF?.(c, A, P, true); return; }
  // muzzle, nose, mouth
  const mzY = (H.mzY ?? (.42 + (lg - 1) * .82)) * r, mzW = (H.mzW ?? .5) * r, mzH = (H.mzH ?? .36) * r;
  if (C.muzzle || H.mzLine) { ell(c, 0, mzY, mzW, mzH); fs(c, C.muzzle ?? base, lw * .8); }
  const n = H.nose ?? 'aso', nr = (H.nrF ?? .17) * r, ny = mzY - mzH * .42;
  const my = mzY + mzH * (n === 'baboy' ? .62 : .3);
  if (open > .02) bibigBukas(c, 0, my, mzW * .55, open, lw, dila);
  else {
    c.beginPath();
    if (n === 'aso' || n === 'pusa' || n === 'daga') { c.moveTo(0, ny + nr * .5); c.lineTo(0, my); c.moveTo(-mzW * .45, my - mzH * .12); c.quadraticCurveTo(-mzW * .22, my + mzH * .3, 0, my); c.quadraticCurveTo(mzW * .22, my + mzH * .3, mzW * .45, my - mzH * .12); }
    else { c.moveTo(-mzW * .5, my); c.quadraticCurveTo(0, my + mzH * (ngiti ? .4 : .12), mzW * .5, my); }
    c.lineWidth = lw * .9; c.strokeStyle = INK; c.stroke();
    if (dila) { c.beginPath(); c.moveTo(-mzW * .22, my); c.lineTo(-mzW * .22, my + mzH * .55); c.quadraticCurveTo(0, my + mzH * 1.0, mzW * .22, my + mzH * .55); c.lineTo(mzW * .22, my); c.closePath(); fs(c, '#e8707e', lw * .8); }
  }
  if (n === 'aso') { c.beginPath(); c.moveTo(-nr, ny - nr * .4); c.quadraticCurveTo(0, ny - nr * .75, nr, ny - nr * .4); c.quadraticCurveTo(nr * .9, ny + nr * .5, 0, ny + nr * .7); c.quadraticCurveTo(-nr * .9, ny + nr * .5, -nr, ny - nr * .4); fs(c, C.nose ?? INK, lw * .6); ell(c, -nr * .35, ny - nr * .2, nr * .25, nr * .15); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); }
  else if (n === 'pusa' || n === 'daga') { c.beginPath(); c.moveTo(-nr * .8, ny - nr * .3); c.lineTo(nr * .8, ny - nr * .3); c.lineTo(0, ny + nr * .55); c.closePath(); fs(c, C.nose ?? '#e58a96', lw * .6); }
  else if (n === 'baboy') { ell(c, 0, mzY - mzH * .05, mzW * .78, mzH * .62); fs(c, C.nose ?? shade(base, -.1), lw); for (const sd of [-1, 1]) { ell(c, sd * mzW * .3, mzY - mzH * .05, mzW * .12, mzH * .25); c.fillStyle = 'rgba(60,20,30,.75)'; c.fill(); } }
  else if (n === 'baka') { for (const sd of [-1, 1]) { ell(c, sd * mzW * .42, mzY - mzH * .15, mzW * .14, mzH * .22, sd * .4); c.fillStyle = INK; c.fill(); } }
  else if (n === 'unggoy') { for (const sd of [-1, 1]) { ell(c, sd * r * .07, ny + nr * .3, r * .04, r * .03); c.fillStyle = INK; c.fill(); } }
  H.frontFace?.(c, A, P, { mzY, mzW, mzH });
  // eyes
  const ex = (H.fex ?? .42) * r * fw, ey = (H.fey ?? -.12) * r, er = (H.fer ?? H.er * .95) * r;
  for (const sd of [-1, 1]) { mata(c, sd * ex, ey, er, A, { lid: base, uri: mataK }); kilay(c, sd * ex, ey, er, A, sd); }
  if (A.f.pisngi ?? H.pisngi) for (const sd of [-1, 1]) pisngi(c, sd * (ex + er * .35), ey + er * 1.65, er);
  earF(c, A, Q, P.ear, true);
  H.overF?.(c, A, P, false);
}

// ---- tails (drawn at the tail root, pointing back = -x; the rig turns them) ----
const TAIL = {
  kulot: (len, w, col) => (c, A) => { const p = bez([0, 0], [-len * .5, -len * .1], [-len * .75, -len * .8], [-len * .15, -len * .95], 14); taper(c, p, w, w * .4); fs(c, col(A), A.lw); },
  tuwid: (len, w, col) => (c, A) => { const p = bez([0, 0], [-len * .35, -len * .2], [-len * .7, -len * .5], [-len, -len * .55], 12); taper(c, p, w, w * .35); fs(c, col(A), A.lw); },
  pusa: (len, w, col, tip) => (c, A) => { const s = Math.sin(A.t * 1.3 + A.seed) * .18; const p = bez([0, 0], [-len * .35, -len * .05], [-len * (.45 + s), -len * .85], [-len * (.15 + s * 1.5), -len * 1.0], 16); taper(c, p, w, w * .85); fs(c, col(A), A.lw); if (tip) { c.save(); taper(c, p, w, w * .85); c.clip(); const q = p[p.length - 1]; ell(c, q[0], q[1], w * 1.6, len * .2); c.fillStyle = tip; c.fill(); c.restore(); taper(c, p, w, w * .85); fs(c, null, A.lw); } },
  lubid: (len, w, col, tuft) => (c, A) => { const s = Math.sin(A.t * 1.7 + A.seed) * .12; const p = bez([0, 0], [-len * .12, len * .25], [-len * (.15 + s), len * .65], [-len * (.08 + s * 1.4), len], 14); taper(c, p, w, w * .55); fs(c, col(A), A.lw); const q = p[p.length - 1]; c.save(); c.translate(q[0], q[1]); c.rotate(s * 1.2); leaf(c, -len * .26, w * 2.2); fs(c, tuft, A.lw); c.restore(); },
  buhok: (len, w, col) => (c, A) => { const s = Math.sin(A.t * 1.4 + A.seed) * .1, ru = A.gawa === 'takbo' ? -.55 : 0; const p = bez([0, 0], [-len * (.3 - ru * .5), len * (.08 + ru * .3)], [-len * (.32 + s - ru), len * (.6 + ru * .6)], [-len * (.22 + s * 1.5 - ru * 1.2), len * (1 + ru * .7)], 16); taper(c, p, 0, 0, u => w * (.55 + Math.sin(u * PI) * .9) * (1 - u * .5)); fs(c, col(A), A.lw); c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = A.lw * .6; for (const o of [-.2, .15]) { c.beginPath(); p.slice(3).forEach((q, i) => i ? c.lineTo(q[0] + o * w, q[1]) : c.moveTo(q[0] + o * w, q[1])); c.stroke(); } },
  baboy: (len, w, col) => (c, A) => { const s = Math.sin(A.t * 3 + A.seed) * .3; c.save(); c.rotate(s); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-len * .5, 0, -len * .8, -len * .6, -len * .4, -len * .7); c.bezierCurveTo(-len * .05, -len * .75, -len * .1, -len * .3, -len * .45, -len * .3); c.lineWidth = w + A.lw * 2; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = col(A); c.stroke(); c.restore(); },
  daga: (len, w, col) => (c, A) => { const s = Math.sin(A.t * 2.1 + A.seed); const p = bez([0, 0], [-len * .35, len * .1], [-len * .65, len * (.35 + s * .1)], [-len, len * (.25 - s * .15)], 18); taper(c, p, w, w * .3); fs(c, col(A), A.lw * .7); },
};

// ---------- the four-legged animals ----------
const PAL = {
  aso: { kayumanggi: ['#b87a42', '#e6c49a'], luya: ['#d9a35b', '#f1dcb6'], itim: ['#3b3438', '#6b6066'], puti: ['#f1ebe0', '#ffffff'], abo: ['#8f8a86', '#cfcac4'], batik: ['#f1ebe0', '#ffffff'] },
  pusa: { kahel: ['#e8974a', '#f8e2c4'], itim: ['#36303a', '#5a5060'], puti: ['#f4f1ea', '#ffffff'], abo: ['#9a96a0', '#dcd8de'], calico: ['#f4f1ea', '#ffffff'] },
  kalabaw: { abo: ['#6d6873', '#9a949c'], putik: ['#5e5248', '#8a7b6c'], albino: ['#e6b9a8', '#f2d4c6'] },
  baka: { kayumanggi: ['#b9783f', '#ecd9bf'], batik: ['#f4f1ea', '#ffffff'], puti: ['#ece6da', '#ffffff'], itim: ['#35303a', '#55505a'] },
  kabayo: { kayumanggi: ['#8c5530', '#2f2226'], kastanyas: ['#b5622c', '#e9c58a'], itim: ['#2f2a30', '#1b171c'], puti: ['#e9e6e0', '#cfcac2'], abo: ['#9d9a98', '#3f3a3e'] },
  baboy: { rosas: ['#f2aaa6', '#f7c6c2'], itim: ['#3a3338', '#5a5056'], batik: ['#f2c7bd', '#f7d8d0'] },
  kambing: { kayumanggi: ['#9a643a', '#e6d3b6'], puti: ['#f1ece2', '#ffffff'], itim: ['#3a3438', '#5d555b'], batik: ['#f1ece2', '#ffffff'] },
  daga: { abo: ['#8e8a94', '#c9c4cc'], kayumanggi: ['#7f6450', '#b9a08a'], puti: ['#f4f1ee', '#ffffff'] },
  unggoy: { kayumanggi: ['#8f7a62', '#b8a48a'], abo: ['#8a8580', '#b5b0aa'] },
};
const pal = (kind, o, def) => { const k = o.kulay ?? def; if (typeof k === 'string' && k[0] === '#') return [k, shade(k, .45)]; return PAL[kind][k] ?? PAL[kind][def]; };
// random patches inside a clip (spots on a dog, a cow, a calico cat)
function batik(c, seed, cols, x0, x1, y0, y1, n, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, hash(seed + i * 3.1)), y = lerp(y0, y1, hash(seed + i * 7.7)), rr = lerp(rmin, rmax, hash(seed + i * 1.3));
    c.beginPath();
    for (let j = 0; j <= 9; j++) { const a = j / 9 * TAU, q = rr * (.75 + .35 * hash(seed + i * 11 + j)); j ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .8) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .8); }
    c.closePath(); c.fillStyle = cols[i % cols.length]; c.fill();
  }
}
function quadDef(Q) {
  const gait = Q.gallop ? GAIT.gallop : GAIT.trot;
  // the legs just reach the ground from where they join the body, nearly straight when standing
  const reach = (Q.y - Q.ay - (Q.fh ?? 0)) * (Q.reachK ?? 1.04);
  const b1 = Q.bl1 ?? Q.l1, b2 = Q.bl2 ?? Q.l2, kf = reach / (Q.l1 + Q.l2), kb = reach / (b1 + b2);
  Q.l1 *= kf; Q.l2 *= kf; Q.bl1 = b1 * kb; Q.bl2 = b2 * kb;
  return {
    box: Q.box, blob: Q.blob, lw: Q.lw, H: Q.H, rate: Q.rate, rateRun: Q.rateRun ?? Q.rate * 1.55, gawa0: 'tayo',
    hakbang: { lakad: Q.S / GAIT.lakad.duty, takbo: Q.S * 1.7 / gait.duty },
    draw(c, A) { const P = quadPose(A, Q); if (A.side) quadSide(c, A, Q, P); else quadFront(c, A, Q, P, A.back); },
  };
}
const wagIdle = (amp, hz) => (t, A) => amp * Math.sin(t * hz + A.seed);

const DEF = {};
// --- aso: the askal, a brown mixed-breed street dog. kulay: kayumanggi | luya | itim | puti | abo | batik;
//     tainga: 'tayo' (up, default) | 'luyloy' (floppy); kwelyo: a collar colour
DEF.aso = (o, kid = false) => {
  const [base, belly] = pal('aso', o, kid ? 'luya' : 'kayumanggi'), s = kid ? .5 : 1;
  const spots = o.kulay === 'batik';
  const Q = kid ? {
    y: .185, Lf: .135, Lb: .125, Ht: .088, Hb: .088, W: .1, fx: .08, bx: -.075, ay: .03, l1: .085, l2: .09, lw1: .056, lw2: .05, paw: .03, fh: .022,
    S: .1, lift: .05, rate: 2.6, neck: [.08, -.05], head: [.165, -.33], nw: .09, tail: [-.12, -.03], H: .45,
    box: [.36, -.52, .04], blob: [.34, .16], lw: .009,
  } : {
    y: .36, Lf: .27, Lb: .25, Ht: .135, Hb: .14, W: .155, fx: .17, bx: -.16, ay: .05, l1: .17, l2: .18, lw1: .088, lw2: .068, paw: .042, fh: .03,
    S: .19, lift: .08, rate: 2.0, neck: [.17, -.07], head: [.32, -.57], nw: .15, tail: [-.24, -.06], H: .78,
    box: [.68, -.98, .04], blob: [.7, .3], lw: .014,
  };
  const r = kid ? .112 : .138;
  Object.assign(Q, {
    pant: true, wag: (t, A) => .15 * Math.sin(t * (kid ? 9 : 5) + A.seed), wagUp: -.1, sitTail: 1.1, lieTail: 1.4, runTail: -.2, tunogRate: 2.4, haunchR: Q.Hb * 1.1,
    col: { base, belly, muzzle: o.kulay === 'itim' ? '#5a4e54' : shade(base, .28), earIn: '#e9a0a6', nose: INK, legF: base, ear: o.kulay === 'batik' ? '#9a6234' : undefined },
    ulo: {
      r, sx: 1.02, snL: kid ? r * 1.12 : r * 1.42, snH: kid ? r * .4 : r * .46, snY: r * .3, nose: 'aso', nr: r * (kid ? .2 : .17),
      ear: { uri: o.tainga ?? (kid ? 'luyloy' : 'tayo'), s: kid ? 1.15 : 1 }, ex: .28, ey: -.18, er: kid ? .36 : .3, fex: .4, fey: -.14, fer: kid ? .34 : .28,
      mzW: .46, mzH: .36, mzY: .4, pisngi: kid,
      patS: spots ? (c2, A) => batik(c2, 3, ['#9a6234'], -r * .9, 0, -r, r * .2, 1, r * .55, r * .7) : null,
      patF: spots ? (c2, A) => batik(c2, 3, ['#9a6234'], -r * .9, -r * .5, -r, -r * .2, 1, r * .5, r * .6) : null,
    },
    drawTail: TAIL.kulot(kid ? .13 : .22, kid ? .036 : .055, () => base),
    pattern: spots ? (c2, A, w) => batik(c2, 11, ['#9a6234', '#3d3236'], -Q.Lb, Q.Lf, -Q.Ht, Q.Hb * .4, 4, Q.Ht * .5, Q.Ht * .95) : null,
  });
  if (o.kwelyo) Q.neckSide = (c2, A, nk) => { const [a, , b] = nk, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), p = [lerp(a[0], b[0], .55), lerp(a[1], b[1], .55)], nx = dy / d, ny = -dx / d, w = Q.nw * .58; line(c2, [[p[0] - nx * w, p[1] - ny * w], [p[0] + nx * w, p[1] + ny * w]], Q.nw * .22 + A.lw * 2, INK); line(c2, [[p[0] - nx * w, p[1] - ny * w], [p[0] + nx * w, p[1] + ny * w]], Q.nw * .22, o.kwelyo); ell(c2, p[0] + nx * w * .55, p[1] + ny * w * .55 + Q.nw * .15, Q.nw * .1, Q.nw * .1); fs(c2, '#f2c230', A.lw * .6); };
  return quadDef(Q);
};
DEF.tuta = o => DEF.aso(o, true);

// --- pusa: a cat. kulay: kahel (orange tabby, default) | itim | puti | abo | calico
DEF.pusa = (o, kid = false) => {
  const [base, belly] = pal('pusa', o, kid ? 'abo' : 'kahel'), k = o.kulay ?? (kid ? 'abo' : 'kahel');
  const tabby = k === 'kahel' || k === 'abo', calico = k === 'calico';
  const Q = kid ? {
    y: .1, Lf: .072, Lb: .075, Ht: .047, Hb: .049, W: .056, fx: .045, bx: -.05, ay: .013, l1: .048, l2: .05, lw1: .031, lw2: .028, paw: .017, fh: .012,
    S: .055, lift: .03, rate: 2.8, neck: [.05, -.03], head: [.1, -.19], nw: .05, tail: [-.07, -.02], H: .27, box: [.22, -.34, .03], blob: [.2, .09], lw: .006,
  } : {
    y: .2, Lf: .155, Lb: .165, Ht: .076, Hb: .08, W: .088, fx: .1, bx: -.115, ay: .022, l1: .1, l2: .1, lw1: .05, lw2: .043, paw: .025, fh: .018,
    S: .11, lift: .05, rate: 2.2, neck: [.1, -.05], head: [.2, -.34], nw: .08, tail: [-.15, -.04], H: .5, box: [.44, -.66, .03], blob: [.42, .17], lw: .01,
  };
  const r = kid ? .076 : .098;
  const stripe = shade(base, -.3);
  Object.assign(Q, {
    sitTail: 1.5, lieTail: 1.6, runTail: .1, tunogRate: 1.2, haunchR: Q.Hb * 1.15,
    col: { base, belly, muzzle: tabby || calico ? belly : undefined, earIn: '#eba3ab', nose: '#e58a96', legF: base },
    ulo: {
      r, sx: 1.08, sy: .95, snL: r * 1.12, snH: r * .36, snY: r * .32, nose: 'pusa', nr: r * .14, chin: .8,
      ear: { uri: 'tulis', s: kid ? 1.25 : 1.1 }, ex: .4, ey: -.14, er: kid ? .38 : .32, fex: .44, fey: -.1, fer: kid ? .36 : .3, fw: 1.12,
      mzW: .42, mzH: .3, mzY: .38, pisngi: kid,
      sideFace: (c2, A) => { c2.strokeStyle = INK; c2.lineWidth = A.lw * .5; for (const a of [-.15, .05, .25]) { c2.beginPath(); c2.moveTo(r * .85, r * .32); c2.lineTo(r * 1.35, r * (.32 + a)); c2.stroke(); } },
      frontFace: (c2, A, P, m) => { c2.strokeStyle = INK; c2.lineWidth = A.lw * .5; for (const sd of [-1, 1]) for (const a of [-.12, .04, .2]) { c2.beginPath(); c2.moveTo(sd * m.mzW * .75, m.mzY); c2.lineTo(sd * (m.mzW * .75 + r * .55), m.mzY + r * a); c2.stroke(); } },
      patS: tabby ? (c2) => { c2.fillStyle = stripe; for (let i = 0; i < 3; i++) { c2.beginPath(); c2.ellipse(-r * .1 + i * r * .22, -r * .95, r * .05, r * .35, .15, 0, TAU); c2.fill(); } } : calico ? (c2) => batik(c2, 5, ['#e8974a', '#36303a'], -r, r * .2, -r, 0, 2, r * .4, r * .55) : null,
      patF: tabby ? (c2) => { c2.fillStyle = stripe; for (let i = -1; i <= 1; i++) { c2.beginPath(); c2.ellipse(i * r * .22, -r * .85, r * .05, r * .3, i * .2, 0, TAU); c2.fill(); } } : calico ? (c2) => batik(c2, 5, ['#e8974a', '#36303a'], -r, r, -r, -r * .3, 2, r * .35, r * .45) : null,
    },
    drawTail: TAIL.pusa(kid ? .14 : .3, kid ? .022 : .036, () => base, tabby ? stripe : null),
    pattern: tabby ? (c2, A, w) => { c2.fillStyle = stripe; for (let i = 0; i < 6; i++) { const x = -Q.Lb * .8 + i * (Q.Lf + Q.Lb) * .15; c2.beginPath(); c2.ellipse(x, -Q.Ht * .6, Q.Lf * .06, Q.Ht * .75, .18, 0, TAU); c2.fill(); } }
      : calico ? (c2) => batik(c2, 21, ['#e8974a', '#36303a', '#e8974a'], -Q.Lb, Q.Lf, -Q.Ht, Q.Hb * .2, 4, Q.Ht * .5, Q.Ht * .9) : null,
    pose: (g, P, A, rest) => {
      if (g === 'arko') {          // scared: back arched high on straight legs, tail up and puffed
        P.dy = -Q.y * .18; P.rot = 0; P.feet.fN = [Q.fx - .01, 0]; P.feet.bN = [Q.bx + .01, 0]; P.feet.fF = [Q.fx + .01, 0]; P.feet.bF = [Q.bx + .03, 0];
        P.br = 1.55; P.tail = -.7 + .05 * Math.sin(A.t * 20); P.mata = 'gulat'; P.open = .55; P.ear = -1;
      } else if (g === 'unat') {   // the stretch: chest down, rump up
        P.pivot = [Q.bx, -Q.y + Q.ay]; P.rot = .32; P.feet.fN = [Q.fx + Q.S * .9, 0]; P.feet.fF = [Q.fx + Q.S * 1.0, 0]; P.hrot = -.45; P.tail = -.5; P.mata = 'pikit'; P.open = .7;
      }
    },
  });
  return quadDef(Q);
};
DEF.kuting = o => DEF.pusa(o, true);

// --- kalabaw: the carabao, slate grey with big crescent horns; a person can ride it (upuan). kulay: abo | putik (muddy) | albino
DEF.kalabaw = o => {
  const [base, belly] = pal('kalabaw', o, 'abo');
  const r = .27;
  const Q = {
    y: .9, Lf: .9, Lb: .84, Ht: .44, Hb: .46, W: .52, fx: .6, bx: -.58, ay: .2, l1: .41, l2: .4, lw1: .25, lw2: .18, foot: 'kuko', fh: .08,
    S: .4, lift: .13, rate: .85, neck: [.7, -.12], head: [1.22, -.94], nw: .5, tail: [-.86, -.25], H: 1.55, hrot0: .32, bob: .018,
    box: [2.0, -1.85, .05], blob: [2.3, .8], lw: .024, gallop: false, tunogRate: .5, sitH: .55, haunchR: .42, lieTail: .45, sitTail: 1.3,
    upuan: [-.1, -.42], hila: [.55, -.08],
    col: { base, belly, muzzle: shade(base, .2), hoof: '#2f2b33', nose: INK, far: shade(base, -.22) },
    ulo: {
      r, sx: 1.05, snL: r * 1.5, snH: r * .54, snY: r * .3, nose: 'baka', ear: { uri: 'baka', s: 1.1 }, horn: { uri: 'kalabaw' }, hornRot: .12, fs: 1.1,
      ex: .25, ey: -.2, er: .27, fex: .5, fey: -.2, fer: .26, long: 1.55, fw: .95, mzW: .62, mzH: .36, mzY: 1.12,
    },
    drawTail: TAIL.lubid(.68, .085, () => base, '#3a3540'),
    pattern: (c2) => { c2.strokeStyle = 'rgba(40,35,45,.18)'; c2.lineWidth = .018; for (let i = 0; i < 9; i++) { const x = -.7 + i * .17; c2.beginPath(); c2.moveTo(x, -.3); c2.quadraticCurveTo(x + .04, -.1, x - .02, .05); c2.stroke(); } },
    pose: (g, P, A) => { if (g === 'lublob') { P.dy = (Q.y - Q.Hb * .55); P.lie = 1; P.haunch = 1; for (const k of ['fN', 'fF', 'bN', 'bF']) P.feet[k] = [P.feet[k][0] + (k[0] === 'f' ? .2 : .2), .25]; P.hy = -.25; P.mata = 'antok'; } },
  };
  return quadDef(Q);
};

// --- baka: a cow. kulay: kayumanggi (native, default) | batik (black patches) | puti | itim
DEF.baka = o => {
  const [base, belly] = pal('baka', o, 'kayumanggi'), spots = o.kulay === 'batik';
  const r = .215;
  const Q = {
    y: .8, Lf: .74, Lb: .7, Ht: .34, Hb: .37, W: .43, fx: .5, bx: -.48, ay: .17, l1: .36, l2: .35, lw1: .2, lw2: .13, foot: 'kuko', fh: .07,
    S: .38, lift: .12, rate: .9, neck: [.62, -.12], head: [1.02, -1.02], nw: .4, tail: [-.72, -.22], H: 1.45, hrot0: .34, bob: .016,
    box: [1.6, -1.65, .05], blob: [1.9, .7], lw: .022, tunogRate: .45, sitH: .45, haunchR: .36, lieTail: .45,
    col: { base, belly, muzzle: '#e9b4a6', hoof: '#3a3036', nose: INK, far: shade(base, -.2), head: base },
    ulo: {
      r, sx: 1.0, snL: r * 1.5, snH: r * .56, snY: r * .32, nose: 'baka', ear: { uri: 'baka', s: 1.2 }, horn: { uri: 'baka' }, hornRot: .34, fs: 1.1,
      ex: .25, ey: -.18, er: .3, fex: .5, fey: -.18, fer: .28, long: 1.6, fw: .95, mzW: .66, mzH: .4, mzY: 1.15,
      patS: spots ? (c2) => batik(c2, 9, ['#2f2a30'], -r, 0, -r, r * .3, 1, r * .6, r * .7) : null,
      patF: spots ? (c2) => batik(c2, 9, ['#2f2a30'], -r * .8, -r * .3, -r * .8, -r * .1, 1, r * .45, r * .55) : null,
    },
    drawTail: TAIL.lubid(.58, .065, () => base, spots ? '#2f2a30' : shade(base, -.35)),
    pattern: spots ? (c2) => batik(c2, 31, ['#2f2a30'], -Q.Lb * .9, Q.Lf * .9, -Q.Ht, Q.Hb * .6, 5, .14, .24) : null,
  };
  return quadDef(Q);
};

// --- kabayo: a horse. kulay: kayumanggi (bay, default) | kastanyas | itim | puti | abo; kalesa: true puts on the
//     harness of a kalesa horse (collar, saddle pad, breast strap, blinkers, a red plume, reins); userData via P.hila()
DEF.kabayo = o => {
  const [base, mane] = pal('kabayo', o, 'kayumanggi');
  const r = .2, harness = !!o.kalesa;
  const LEATHER = '#4a2c22', BRASS = '#e2b34a', PLUME = o.palamuti ?? '#d8342c';
  const Q = {
    y: 1.0, Lf: .64, Lb: .62, Ht: .31, Hb: .31, W: .34, fx: .4, bx: -.42, ay: .12, l1: .47, l2: .48, lw1: .18, lw2: .095, foot: 'kuko', fh: .08,
    blw1: .21, S: .48, lift: .18, rate: 1.15, rateRun: 2.1, gallop: true, neck: [.44, -.14], head: [.95, -1.6], nw: .34, neckBow: -.05, tail: [-.6, -.16], H: 1.9, hrot0: .62,
    box: [1.4, -2.75, .05], blob: [1.6, .55], lw: .02, tunogRate: .7, sitH: .5, haunchR: .3, runTail: 0, lieTail: .5,
    upuan: [-.05, -.27], hila: [-.06, .02],
    col: { base, belly: undefined, muzzle: shade(base, -.1), hoof: '#2f2a30', nose: INK, far: shade(base, -.22), legF: base, legB: base },
    sock: o.medyas ? (c2, A, pts, key, dim) => { const p = pts[2], q = pts[1]; line(c2, [[lerp(q[0], p[0], .55), lerp(q[1], p[1], .55)], p], Q.lw2, dim ? '#cfcac2' : '#f2efe8'); } : null,
    ulo: {
      r, sx: 1.0, snL: r * 1.75, snH: r * .6, snY: r * .32, nose: 'baka', ear: { uri: 'kabayo', s: 1.1 }, jaw: .35, chin: 1.0, fs: 1.2,
      ex: .2, ey: -.2, er: .32, fex: .52, fey: -.2, fer: .3, long: 1.85, fw: .82, mzW: .6, mzH: .38, mzY: 1.45,
      over: (c2, A) => {      // forelock and (kalesa) blinkers, bridle, plume
        c2.beginPath(); c2.moveTo(-r * .45, -r * .85); c2.quadraticCurveTo(r * .05, -r * 1.12, r * .4, -r * .78); c2.quadraticCurveTo(r * .1, -r * .8, r * .05, -r * .66); c2.quadraticCurveTo(-r * .1, -r * .8, -r * .3, -r * .62); c2.closePath(); fs(c2, mane, A.lw);
        if (o.guhit) { c2.beginPath(); c2.moveTo(r * .2, -r * .5); c2.quadraticCurveTo(r * 1.2, -r * .3, r * 2.0, r * .05); c2.lineWidth = r * .16; c2.strokeStyle = '#f4f1ea'; c2.stroke(); }
        if (!harness) return;
        line(c2, [[-r * .45, -r * .55], [r * 1.85, r * .38]], A.lw * 2.4, LEATHER); line(c2, [[-r * .3, -r * .75], [-r * .25, r * .75]], A.lw * 2.4, LEATHER);
        c2.beginPath(); c2.roundRect(r * .02, -r * .55, r * .4, r * .42, r * .08); fs(c2, '#1f1a1e', A.lw);
        ell(c2, r * 1.6, r * .45, r * .09, r * .09); fs(c2, BRASS, A.lw * .6);
        for (let i = 0; i < 5; i++) { const a = -PI / 2 - .9 + i * .45; ell(c2, -r * .35 + Math.cos(a) * r * .32, -r * 1.12 + Math.sin(a) * r * .32, r * .16, r * .16); fs(c2, PLUME, A.lw * .6); }
      },
      overF: (c2, A, P, back) => {
        c2.beginPath(); c2.moveTo(-r * .42, -r * .9); c2.quadraticCurveTo(0, -r * 1.15, r * .42, -r * .9); c2.quadraticCurveTo(r * .2, -r * .55, 0, -r * .45); c2.quadraticCurveTo(-r * .2, -r * .55, -r * .42, -r * .9); fs(c2, mane, A.lw);
        if (o.guhit && !back) { c2.beginPath(); c2.moveTo(0, -r * .05); c2.lineTo(0, r * 2.0); c2.lineWidth = r * .18; c2.strokeStyle = '#f4f1ea'; c2.stroke(); }
        if (!harness) return;
        for (const sd of [-1, 1]) { c2.beginPath(); c2.roundRect(sd * r * .95 - r * .2, -r * .45, r * .4, r * .5, r * .08); fs(c2, '#1f1a1e', A.lw); }
        line(c2, [[-r * .82, -r * .55], [r * .82, -r * .55]], A.lw * 2.4, LEATHER);
        line(c2, [[-r * .7, r * 1.35], [r * .7, r * 1.35]], A.lw * 2.4, LEATHER);
        for (let i = 0; i < 5; i++) { const a = -PI / 2 - .9 + i * .45; ell(c2, Math.cos(a) * r * .32, -r * 1.15 + Math.sin(a) * r * .32, r * .17, r * .17); fs(c2, PLUME, A.lw * .6); }
      },
    },
    drawTail: TAIL.buhok(.85, .15, () => mane),
    neckSide: (c2, A, nk, P) => {    // the mane along the top of the neck
      const [a, m, b] = nk, pts = bez(a, m, m, b, 10), w = Q.nw / 2;
      const top = [], outer = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], p0 = pts[Math.max(0, i - 1)], dx = q[0] - p0[0], dy = q[1] - p0[1], d = Math.hypot(dx, dy) || 1, nx = dy / d, ny = -dx / d;
        top.push([p[0] + nx * w * .7, p[1] + ny * w * .7]);
        const jag = (i % 2 ? .55 : .9) * (A.gawa === 'takbo' ? 1.25 : 1) + .08 * Math.sin(A.t * 3 + i);
        outer.push([p[0] + nx * (w + .07 * jag) - dx / d * .03 * jag, p[1] + ny * (w + .07 * jag) - dy / d * .03 * jag]);
      }
      c2.beginPath(); top.forEach((p, i) => i ? c2.lineTo(p[0], p[1]) : c2.moveTo(p[0], p[1])); for (let i = outer.length - 1; i >= 0; i--) c2.lineTo(outer[i][0], outer[i][1]); c2.closePath(); fs(c2, mane, A.lw);
      if (harness) {                // the collar round the base of the neck
        const p = pts[2], q = pts[3], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy), nx = dy / d, ny = -dx / d, W2 = Q.nw * .62;
        const cl = [[p[0] + nx * W2, p[1] + ny * W2], [p[0] - nx * W2 * 1.05, p[1] - ny * W2 * 1.05]];
        line(c2, cl, .085 + A.lw * 2, INK); line(c2, cl, .085, '#5e3524'); line(c2, cl, .03, '#7a4a34');
        for (const k of [.95, .55]) ell(c2, p[0] + nx * W2 * k, p[1] + ny * W2 * k, .022, .022), fs(c2, BRASS, A.lw * .6);
      }
    },
    bodySide: harness ? (c2, A, T, P, bc) => {
      // the saddle pad and the girth round the belly, a breast strap to the collar, reins back from the bit
      c2.save(); c2.translate(bc[0], bc[1]); c2.rotate(P.rot);
      c2.save(); egg(c2, 0, 0, Q.Lf, Q.Lb, Q.Ht * P.br, Q.Hb); c2.clip();
      c2.fillStyle = LEATHER; c2.fillRect(.04, -Q.Ht - .1, .13, Q.Ht + Q.Hb + .2);
      c2.fillStyle = '#7a4a34'; c2.fillRect(.065, -Q.Ht - .1, .03, Q.Ht + Q.Hb + .2);
      c2.restore();
      c2.beginPath(); c2.roundRect(-.12, -Q.Ht - .06, .44, .14, .05); fs(c2, '#b8322c', A.lw);
      c2.beginPath(); c2.roundRect(-.06, -Q.Ht - .09, .32, .07, .03); fs(c2, LEATHER, A.lw);
      line(c2, [[.1, -.02], [Q.Lf * .98, -.06]], .028 + A.lw * 2, INK); line(c2, [[.1, -.02], [Q.Lf * .98, -.06]], .028, LEATHER);
      for (const x of [.25, .4]) { ell(c2, x, -.035, .014, .014); fs(c2, BRASS, A.lw * .5); }
      c2.restore();
      const hd = A.out.head;
      const bit = [hd[0] + r * 1.25, hd[1] + r * .95], back = T([-.2, -Q.y - Q.Ht - .05]);
      c2.beginPath(); c2.moveTo(bit[0], bit[1]); c2.quadraticCurveTo(lerp(bit[0], back[0], .5), Math.max(bit[1], back[1]) + .12, back[0] - .5, back[1] - .1); c2.lineWidth = .012; c2.strokeStyle = LEATHER; c2.stroke();
    } : null,
    bodyFront: harness ? (c2, A, P, b) => { const y = b.by - b.ht * .55; c2.beginPath(); c2.ellipse(b.sway, y, Q.W * .62, Q.nw * .5, 0, 0, TAU); c2.lineWidth = .085 + A.lw * 2; c2.strokeStyle = INK; c2.stroke(); c2.lineWidth = .085; c2.strokeStyle = '#5e3524'; c2.stroke(); line(c2, [[b.sway - Q.W * .9, b.by + .02], [b.sway + Q.W * .9, b.by + .02]], .03, LEATHER); } : null,
    pose: (g, P, A) => {
      if (g === 'tindig') {     // rearing on the hind legs, the front legs pawing the air
        const k = A.lakas, hip = [Q.bx, -Q.y + Q.ay];
        P.pivot = hip; P.rot = -.7 * k; P.dy = -.02;
        const tt = A.t * 5;
        P.feet.fN = [Q.fx * .2 + .25, -1.25 - .1 * Math.sin(tt)]; P.feet.fF = [Q.fx * .2 + .32, -1.2 - .1 * Math.sin(tt + 1.5)];
        P.feet.bN = [Q.bx + .12, 0]; P.feet.bF = [Q.bx + .22, 0];
        P.hrot = .1; P.open = .6; P.tail = .6; P.mata = 'gulat';
      }
    },
  };
  if (harness) Q.kneeF = 1;
  if (o.sungay) { Q.ulo.horn = { uri: 'usa', col: o.kulaySungay }; Q.box = [Q.box[0], Q.box[1] - .55, Q.box[2]]; }
  return quadDef(Q);
};
// 2026-12-17: usa: a reindeer (the horse's body, a pale ruff, antlers). kulay: kayumanggi (default) | abo
DEF.usa = o => DEF.kabayo({ kulay: 'kayumanggi', ...o, sungay: true });


// --- baboy: a pig. kulay: rosas (pink, default) | itim (the native black pig) | batik
DEF.baboy = (o, kid = false) => {
  const [base, belly] = pal('baboy', o, 'rosas'), spots = o.kulay === 'batik';
  const Q = kid ? {
    y: .16, Lf: .17, Lb: .16, Ht: .088, Hb: .09, W: .11, fx: .105, bx: -.105, ay: .05, l1: .058, l2: .058, lw1: .045, lw2: .035, foot: 'kuko', fh: .018,
    S: .08, lift: .04, rate: 2.8, neck: [.13, -.01], head: [.21, -.19], nw: .14, tail: [-.16, -.04], H: .32, box: [.4, -.38, .03], blob: [.42, .2], lw: .008,
  } : {
    y: .42, Lf: .44, Lb: .42, Ht: .21, Hb: .22, W: .27, fx: .28, bx: -.29, ay: .12, l1: .155, l2: .155, lw1: .1, lw2: .07, foot: 'kuko', fh: .035,
    S: .2, lift: .07, rate: 1.7, neck: [.34, -.02], head: [.52, -.48], nw: .3, tail: [-.42, -.08], H: .8, box: [.95, -.92, .04], blob: [1.05, .5], lw: .016,
  };
  const r = kid ? .095 : .165;
  Object.assign(Q, {
    haunch: true, haunchR: Q.Hb * 1.0, tunogRate: 2.2, sitH: Q.Hb * .9, hrot0: .08, lieTail: .4,
    col: { base, belly, nose: shade(base, -.1), hoof: o.kulay === 'itim' ? '#2a2428' : '#8a5a5a', earIn: o.kulay === 'itim' ? undefined : '#e98f8f' },
    ulo: {
      r, sx: 1.0, snL: r * 1.32, snH: r * .42, snY: r * .32, nose: 'baboy', ear: { uri: 'baboy', s: 1.1 }, jaw: .4,
      ex: .3, ey: -.2, er: kid ? .36 : .28, fex: .44, fey: -.2, fer: kid ? .34 : .27, fw: 1.08, mzW: .48, mzH: .32, mzY: .42, pisngi: kid || o.pisngi,
    },
    drawTail: TAIL.baboy(kid ? .07 : .12, kid ? .015 : .024, () => base),
    pattern: spots ? (c2) => batik(c2, 41, ['#3a3338'], -Q.Lb, Q.Lf, -Q.Ht, Q.Hb, 4, Q.Ht * .5, Q.Ht * .8) : null,
  });
  return quadDef(Q);
};
DEF.biik = o => DEF.baboy(o, true);

// --- kambing: a goat with a beard and short horns. kulay: kayumanggi (default) | puti | itim | batik
DEF.kambing = o => {
  const [base, belly] = pal('kambing', o, 'kayumanggi'), spots = o.kulay === 'batik';
  const r = .11;
  const Q = {
    y: .52, Lf: .34, Lb: .32, Ht: .19, Hb: .2, W: .2, fx: .22, bx: -.21, ay: .07, l1: .25, l2: .25, lw1: .085, lw2: .055, foot: 'kuko', fh: .04,
    S: .24, lift: .09, rate: 1.9, neck: [.24, -.08], head: [.42, -.88], nw: .1, tail: [-.29, -.08], H: 1.0, hrot0: .3,
    box: [.78, -1.1, .04], blob: [.85, .34], lw: .013, tunogRate: 1.3, sitH: .2, haunchR: .16,
    col: { base, belly: o.kulay === 'kayumanggi' || !o.kulay ? '#3a2c26' : belly, hoof: '#2f2a30', nose: INK, earIn: '#e9a0a6', far: shade(base, -.22) },
    ulo: {
      r, sx: 1.0, snL: r * 1.65, snH: r * .5, snY: r * .32, nose: 'baka', ear: { uri: 'kambing', s: 1.0 }, horn: { uri: 'kambing' }, hornRot: .3, chin: .85, fs: 1.1,
      ex: .25, ey: -.2, er: .34, fex: .5, fey: -.2, fer: .31, long: 1.6, fw: .9, mzW: .52, mzH: .34, mzY: 1.18,
      sideFace: (c2, A) => { c2.beginPath(); c2.moveTo(r * .9, r * .7); c2.quadraticCurveTo(r * .95, r * 1.25, r * .65, r * 1.55); c2.quadraticCurveTo(r * .55, r * 1.1, r * .45, r * .72); c2.closePath(); fs(c2, shade(base, -.35), A.lw * .8); },
      frontFace: (c2, A, P, m) => { c2.beginPath(); c2.moveTo(-r * .2, m.mzY + m.mzH * .8); c2.quadraticCurveTo(0, m.mzY + m.mzH * 2.4, r * .2, m.mzY + m.mzH * .8); c2.closePath(); fs(c2, shade(base, -.35), A.lw * .8); },
    },
    drawTail: (c2, A) => { const s = Math.sin(A.t * 6 + A.seed) * .25; c2.save(); c2.rotate(s - .9); c2.beginPath(); leaf(c2, .1, .05); fs(c2, base, A.lw); c2.restore(); },
    pattern: spots ? (c2) => batik(c2, 51, ['#3a3438', '#8a5a3a'], -Q.Lb, Q.Lf, -Q.Ht, Q.Hb, 4, Q.Ht * .5, Q.Ht * .9) : null,
    pose: (g, P, A) => { if (g === 'talon') { P.rot = -.25; } },
  };
  return quadDef(Q);
};

// --- daga: a rat. kulay: abo (default) | kayumanggi | puti. gawa 'tayo2': up on its hind legs, sniffing
DEF.daga = o => {
  const [base, belly] = pal('daga', o, 'abo');
  const r = .032;
  const Q = {
    y: .045, Lf: .055, Lb: .07, Ht: .035, Hb: .03, W: .035, fx: .035, bx: -.042, ay: .012, l1: .02, l2: .022, lw1: .013, lw2: .01, paw: .008, fh: .006,
    S: .04, lift: .015, rate: 4.5, neck: [.04, -.01], head: [.085, -.065], nw: .035, tail: [-.065, .0], H: .11, hrot0: .1,
    box: [.27, -.16, .02], blob: [.16, .06], lw: .0035, tunogRate: 3, sitH: .025, haunchR: .035,
    col: { base, belly, nose: '#e58a96', earIn: '#eba3ab', legF: '#e9b3b0', legB: '#e9b3b0', far: shade(base, -.2) },
    ulo: {
      r, sx: 1.05, snL: r * 1.55, snH: r * .4, snY: r * .3, nose: 'daga', nr: r * .16, ear: { uri: 'daga', s: 1.15 }, chin: .7,
      ex: .3, ey: -.15, er: .3, fex: .42, fey: -.12, fer: .28, fw: 1.0, mzW: .4, mzH: .3, mzY: .4,
      sideFace: (c2, A) => { c2.strokeStyle = INK; c2.lineWidth = A.lw * .45; for (const a of [-.2, 0, .2]) { c2.beginPath(); c2.moveTo(r * 1.2, r * .25); c2.lineTo(r * 1.9, r * (.25 + a)); c2.stroke(); } },
      frontFace: (c2, A, P, m) => { c2.strokeStyle = INK; c2.lineWidth = A.lw * .45; for (const sd of [-1, 1]) for (const a of [-.15, .05, .25]) { c2.beginPath(); c2.moveTo(sd * m.mzW * .7, m.mzY); c2.lineTo(sd * (m.mzW * .7 + r * .8), m.mzY + r * a); c2.stroke(); } },
    },
    drawTail: TAIL.daga(.15, .009, () => '#e7b0ad'),
    pose: (g, P, A) => {
      if (g === 'tayo2') {       // up on the hind legs, the front paws held up, the nose twitching
        P.pivot = [Q.bx, -Q.y + Q.ay]; P.rot = -1.05; P.dy = .005; P.feet.bN = [Q.bx + .02, 0]; P.feet.bF = [Q.bx + .03, 0];
        P.feet.fN = [Q.bx + .045, -.075]; P.feet.fF = [Q.bx + .05, -.07]; P.hrot = .75 + .04 * Math.sin(A.t * 18); P.tail = .4; P.haunch = 1;
      }
    },
  };
  return quadDef(Q);
};

// --- unggoy: a long-tailed macaque. Side view on all fours (lakad, takbo, upo); the front view sits up (upo is the
//     default there): gawa 'kamot' (scratching its head), 'kain' (eating a banana), 'kaway' (waving), 'tayo'
DEF.unggoy = o => {
  const [base, light] = pal('unggoy', o, 'kayumanggi');
  const r = .085, FACE = '#e2a68e';
  const Q = {
    y: .3, Lf: .17, Lb: .18, Ht: .1, Hb: .1, W: .1, fx: .13, bx: -.13, ay: .035, l1: .14, l2: .14, bl1: .12, bl2: .13, lw1: .042, lw2: .036, paw: .022, fh: .015,
    S: .16, lift: .06, rate: 1.9, neck: [.14, -.06], head: [.25, -.46], nw: .07, tail: [-.17, -.05], H: .58, kneeF: -1,
    box: [.55, -.72, .04], blob: [.5, .22], lw: .009, tunogRate: 2.5, sitH: .1, haunchR: .11, sitTail: 1.6, runTail: -.3,
    col: { base, belly: light, legF: base, far: shade(base, -.22), earIn: FACE },
    ulo: {
      r, sx: 1.0, snL: r * 1.0, snH: r * .42, snY: r * .35, nose: 'unggoy', ear: { uri: 'unggoy', s: .9 }, face: FACE, chin: .9,
      ex: .35, ey: -.12, er: .3, fex: .36, fey: -.08, fer: .28, fw: 1.0, mzW: .5, mzH: .32, mzY: .48,
      sideFace: (c2, A) => { c2.beginPath(); c2.moveTo(r * .05, -r * .45); c2.quadraticCurveTo(r * .5, -r * .62, r * .82, -r * .38); c2.lineWidth = A.lw * 1.4; c2.strokeStyle = shade(base, -.3); c2.stroke(); },
      patF: (c2) => { c2.fillStyle = shade(base, -.15); ell(c2, 0, -r * .9, r * .5, r * .25); c2.fill(); },
    },
    drawTail: (c2, A) => { const s = Math.sin(A.t * 1.1 + A.seed) * .12; const p = bez([0, 0], [-.12, -.2 + s * .3], [-.36, -.16], [-.42, .08 + s * .4], 16); taper(c2, p, .04, .02); fs(c2, base, A.lw); },
  };
  const quad = quadDef(Q);
  return {
    ...quad, box: [.55, -.72, .04],
    draw(c, A) {
      if (A.side) return quad.draw(c, A);
      unggoyFront(c, A, Q, base, light, FACE, r);
    },
  };
};
function unggoyFront(c, A, Q, base, light, FACE, r) {
  const lw = A.lw, t = A.t, g = A.gawa, far = shade(base, -.22);
  const by = -.2 + .004 * Math.sin(t * 2.4 + A.seed);      // sitting, the body's centre
  // the tail curls on the ground at the side
  { const p = bez([.08, -.04], [.3, -.02], [.36, .0], [.42, -.12], 14); taper(c, p, .038, .02); fs(c, base, lw); }
  // legs: knees up and out, feet on the ground
  for (const sd of [-1, 1]) {
    const hip = [sd * .06, -.11], knee = [sd * .15, -.2], ft = [sd * .11, -.012];
    limb(c, [hip, knee, ft], .055, far, lw); ell(c, ft[0] + sd * .012, ft[1] - .005, .03, .016); fs(c, FACE, lw * .8);
  }
  egg(c, 0, by, .1, .1, .14, .1); fs(c, base);
  c.save(); egg(c, 0, by, .1, .1, .14, .1); c.clip(); ell(c, 0, by + .04, .065, .09); c.fillStyle = light; c.fill(); c.restore();
  egg(c, 0, by, .1, .1, .14, .1); fs(c, null, lw);
  // arms
  const sh = [.075, by - .1];
  const hand = { L: [-.12, -.12], R: [.12, -.12] };
  let headTilt = .05 * Math.sin(t * .7 + A.seed), mouthOpen = 0;
  if (g === 'kamot') { hand.R = [.07 + .012 * Math.sin(t * 14), -.47]; headTilt = -.15; }
  else if (g === 'kain') { const k = fract(t * .5) < .55 ? 1 : 0; hand.R = k ? [.03, -.36] : [.1, -.2]; hand.L = [-.1, -.17]; mouthOpen = k ? .4 + .2 * Math.sin(t * 12) : 0; }
  else if (g === 'kaway') { hand.R = [.2 + .03 * Math.sin(t * 10), -.48]; }
  else if (g === 'tunog' || g === 'tili' || g === 'sigaw') { hand.L = [-.16, -.42]; hand.R = [.16, -.42]; mouthOpen = .5 + .5 * Math.abs(Math.sin(t * 6)); }
  const banana = (x, y) => { c.save(); c.translate(x, y); c.rotate(-.5); c.beginPath(); c.moveTo(-.05, -.02); c.quadraticCurveTo(0, .03, .06, -.03); c.quadraticCurveTo(0, .0, -.05, -.035); c.closePath(); fs(c, '#f3d14a', lw * .8); c.restore(); };
  for (const [k, sd] of [['L', -1], ['R', 1]]) {
    const s = [sd * sh[0], sh[1]], h = hand[k];
    const pts = ik2([s[0] * sd, s[1]], [h[0] * sd, h[1]], .13, .13, 1).map(p => [p[0] * sd, p[1]]);
    limb(c, pts, .042, base, lw);
    if (g === 'kain' && k === 'R') banana(h[0], h[1] - .02);
    ell(c, h[0], h[1], .024, .022); fs(c, FACE, lw * .8);
  }
  // head
  c.save(); c.translate(0, -.42); c.rotate(headTilt);
  const P = { open: mouthOpen, dila: 0, ear: earFlick(t, A.seed), mata: null, hrot: 0 };
  uloFront(c, A, Q, P, false);
  c.restore();
}

// ============================================================================================================
// BIRDS: one rig (manok, tandang, sisiw, pato, ibon, agila)
// ============================================================================================================
function birdPose(A, B) {
  const t = A.t, g = A.gawa, k = A.lakas, r = B.r;
  const P = { dx: 0, dy: 0, rot: 0, feet: { N: [B.leg.x, 0], F: [B.leg.x + B.leg.off, 0] }, hx: 0, hy: 0, hrot: 0, open: 0, wing: 0, flap: 0, tuck: 0, hideLegs: false,
    br: 1 + .03 * Math.sin(t * 3 + A.seed), tail: .06 * Math.sin(t * 1.7 + A.seed), headAbs: null, headK: 0, mata: null };
  // idle: the head jerks from look to look
  const j = Math.floor(t / 1.15 + A.seed);
  P.hrot = (hash(j * 3.1) - .5) * .3; P.hx = (hash(j * 7.7) - .5) * r * .25;
  if (g === 'lakad' || g === 'takbo') {
    const run = g === 'takbo', u = A.ph / TAU, S = B.S * (run ? 1.6 : 1) * k, lift = B.lift * (run ? 1.4 : 1) * k;
    P.feet.N = footAt(u, B.leg.x, S, lift, .55); P.feet.F = footAt(u + .5, B.leg.x + B.leg.off, S, lift, .55);
    const v = fract(u * 2);
    P.hx = B.headBob ? r * .45 * (v < .3 ? sm(v / .3) : 1 - sm((v - .3) / .7)) - r * .2 : 0;
    P.dy = -B.y * .03 * Math.abs(Math.sin(TAU * u)); P.hrot = 0;
    P.rot = run ? .18 : .02 * Math.sin(TAU * u);
    if (B.waddle) P.rot += .08 * Math.sin(TAU * u);
    if (run) { P.wing = .6; P.flap = .5 + .5 * Math.sin(t * 22); }
  } else if (g === 'tuka') {        // pecking the ground
    const v = fract(t / .85 + A.seed * .1), d = v < .22 ? sm(v / .22) : v < .38 ? 1 : 1 - sm((v - .38) / .3);
    P.rot = .45 * d * k; P.headAbs = [B.head[0] + r * 1.2, -r * .75]; P.headK = d * k; P.hrot = .9 * d; P.hx = 0;
  } else if (g === 'kahig') {       // scratching the ground with one foot
    const v = fract(t / .7);
    P.feet.N = [B.leg.x + B.S * (.4 - .9 * sm(v)), -B.lift * Math.sin(PI * v)]; P.rot = .25 * k; P.hrot = .4;
  } else if (g === 'pagaspas') {    // flapping on the ground
    P.wing = 1; P.flap = Math.sin(t * 16); P.rot = -.1; P.open = .3; P.hrot = -.2;
  } else if (g === 'tilaok') {      // the rooster's crow: chest out, head up and back, the beak wide open
    const v = (t % 3.2) / 3.2;
    const up = v < .15 ? sm(v / .15) : v < .62 ? 1 : 1 - sm((v - .62) / .2);
    P.rot = -.28 * up * k; P.hy = -r * 1.1 * up; P.hx = -r * .3 * up; P.hrot = -.75 * up;
    P.open = (v > .12 && v < .62 ? 1 : 0) * (.85 + .15 * Math.sin(t * 40)); P.wing = .25 * up; P.flap = .9; P.mata = up > .5 ? 'pikit' : null;
  } else if (g === 'upo') {
    P.dy = (B.y - B.Hb * .95) * k; P.hideLegs = k > .5; P.hrot = 0;
  } else if (g === 'lipad') {
    const v = t * (B.flapRate ?? 3) * TAU;
    P.wing = 1; P.flap = Math.sin(v); P.dy = -Math.cos(v) * B.y * .05 - (A.o.taasLipad ?? 0); P.rot = -B.tilt * .7 + .05 * Math.sin(v); P.tuck = 1; P.hideLegs = false; P.hrot = -.05; P.hx = 0;
  } else if (g === 'lutang') {      // gliding, wings held out
    P.wing = 1; P.flap = -.15 + .06 * Math.sin(t * 1.4); P.rot = -B.tilt * .75; P.tuck = 1; P.hrot = 0; P.hx = 0;
  } else if (g === 'langoy') {      // a duck on the water: the body sits low (the water hides the bottom)
    P.dy = (B.y - B.Hb * .35) * k + .004 * Math.sin(t * 2); P.hideLegs = true; P.tail = .15 * Math.sin(t * 3); P.rot = .03 * Math.sin(t * 1.3);
  } else if (TUNOG.has(g)) {
    const ph = fract(t * (B.tunogRate ?? 1.6)); P.open = ph < .5 ? Math.sin(ph / .5 * PI) : 0; P.hrot = -.25 * P.open - .1; P.hy = -r * .15;
  }
  B.pose?.(g, P, A);
  return P;
}
// a wing: folded on the side, or open (pointing up from the shoulder; side-on it swings in the picture plane)
function wingOpen(c, A, B, col, len) {
  const L = len ?? B.wing.span, n = B.wing.n ?? 5, w = L * (B.wing.wide ?? .38);
  c.beginPath(); c.moveTo(-w * .25, 0);
  c.quadraticCurveTo(w * .25, -L * .45, w * .2, -L);
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / n, x = lerp(w * .2, -w * .7, u), y = lerp(-L, -L * .25, u);
    if (B.wing.jari && i < 4) { c.lineTo(x + w * .18, y - L * .02); c.lineTo(x - w * .06, y + L * .06); }
    else c.quadraticCurveTo(x + w * .3, y + L * .02, x, y + L * .08);
  }
  c.quadraticCurveTo(-w * .7, -L * .1, -w * .25, 0); c.closePath();
  fs(c, col, A.lw);
  if (B.wing.tip) { c.save(); c.clip(); c.fillStyle = B.wing.tip; c.fillRect(-w * 2, -L * 1.2, w * 4, L * .45); c.restore(); }
  c.strokeStyle = 'rgba(40,25,40,.35)'; c.lineWidth = A.lw * .6;
  for (let i = 1; i < n; i++) { const u = i / n; c.beginPath(); c.moveTo(lerp(w * .2, -w * .7, u) + w * .1, lerp(-L, -L * .25, u) + L * .05); c.lineTo(lerp(0, -w * .2, u), -L * .2); c.stroke(); }
}
function wingFolded(c, A, B, col) {
  const { L, H } = B.wing;
  egg(c, 0, 0, L * .35, L * .65, H * .5, H * .5); fs(c, col, A.lw);
  c.save(); egg(c, 0, 0, L * .35, L * .65, H * .5, H * .5); c.clip();
  if (B.wing.tip) { c.fillStyle = B.wing.tip; c.fillRect(-L * .9, -H, L * .5, H * 2); }
  c.strokeStyle = 'rgba(40,25,40,.4)'; c.lineWidth = A.lw * .7;
  for (let i = 0; i < 3; i++) { const x = -L * (.15 + i * .17); c.beginPath(); c.arc(x, H * .5, H * .32, PI * 1.1, PI * 1.9); c.stroke(); }
  c.restore();
}
function birdLeg(c, A, B, at, ft, col, lw) {
  const pts = ik2(at, [ft[0], ft[1] - B.leg.w * .5], B.leg.l1, B.leg.l2, -1);
  limb(c, pts, B.leg.w, col, lw);
  const [x, y] = pts[2], tl = B.leg.toe ?? B.leg.l2 * .5;
  if (B.leg.web) { c.beginPath(); c.moveTo(x - tl * .2, y); c.lineTo(x + tl * 1.05, y + tl * .15); c.lineTo(x + tl * .85, y + tl * .4); c.lineTo(x - tl * .1, y + tl * .3); c.closePath(); fs(c, col, lw * .8); return; }
  for (const [dx, dy] of [[1, .25], [.75, .45], [-.45, .25]]) limb(c, [[x, y], [x + dx * tl, y + dy * tl * .5]], B.leg.w * .6, col, lw * .8);
  if (B.leg.kuko) for (const [dx, dy] of [[1, .25], [.75, .45]]) { ell(c, x + dx * tl * 1.05, y + dy * tl * .5 + tl * .05, tl * .14, tl * .1); c.fillStyle = INK; c.fill(); }
}
function beakSide(c, A, B, open) {
  const r = B.r, k = B.beak, col = k.col, lw = A.lw, L = k.L, bx = r * (k.x ?? .82), by = r * (k.y ?? .05), hh = k.H;
  const ang = open * (k.uri === 'pato' ? .45 : .6);
  // lower half, opened
  c.save(); c.translate(bx - hh * .3, by + hh * .1); c.rotate(ang);
  c.beginPath();
  if (k.uri === 'pato') { c.moveTo(0, 0); c.lineTo(L * .95, 0); c.quadraticCurveTo(L * 1.05, hh * .45, L * .8, hh * .45); c.lineTo(0, hh * .4); c.closePath(); }
  else { c.moveTo(0, -hh * .05); c.lineTo(L * .78, 0); c.lineTo(0, hh * .45); c.closePath(); }
  fs(c, shade(col, -.12), lw * .8); c.restore();
  if (open > .05) { c.beginPath(); c.moveTo(bx - hh * .3, by + hh * .1); c.lineTo(bx + L * .5, by + hh * .1); c.lineTo(...rotP([bx + L * .5, by + hh * .1], [bx - hh * .3, by + hh * .1], ang)); c.closePath(); c.fillStyle = '#7a2a35'; c.fill(); }
  // upper half
  c.beginPath();
  if (k.uri === 'pato') { c.moveTo(bx - hh * .3, by - hh * .55); c.quadraticCurveTo(bx + L * .5, by - hh * .75, bx + L, by - hh * .15); c.quadraticCurveTo(bx + L * 1.05, by + hh * .15, bx + L * .85, by + hh * .12); c.lineTo(bx - hh * .3, by + hh * .1); c.closePath(); }
  else if (k.uri === 'agila') { c.moveTo(bx - hh * .45, by - hh * .65); c.quadraticCurveTo(bx + L * .75, by - hh * .9, bx + L, by + hh * .15); c.quadraticCurveTo(bx + L * 1.02, by + hh * .55, bx + L * .82, by + hh * .62); c.quadraticCurveTo(bx + L * .8, by + hh * .2, bx + L * .55, by + hh * .1); c.lineTo(bx - hh * .45, by + hh * .1); c.closePath(); }
  else { c.moveTo(bx - hh * .3, by - hh * .5); c.quadraticCurveTo(bx + L * .5, by - hh * .45, bx + L, by + hh * .08); c.lineTo(bx - hh * .3, by + hh * .1); c.closePath(); }
  fs(c, col, lw * .8);
  if (k.uri === 'pato') { ell(c, bx + L * .25, by - hh * .3, hh * .08, hh * .05); c.fillStyle = INK; c.fill(); }
}
function beakFront(c, A, B, open) {
  const r = B.r, k = B.beak, col = k.col, lw = A.lw, hh = k.H, y = r * (k.fy ?? .22);
  if (k.uri === 'pato') {
    if (open > .05) { ell(c, 0, y + hh * .6, hh * .95, hh * .45 * (1 + open)); fs(c, '#7a2a35', lw * .8); }
    ell(c, 0, y, hh * 1.25, hh * .55); fs(c, col, lw * .8); for (const sd of [-1, 1]) { ell(c, sd * hh * .3, y - hh * .15, hh * .07, hh * .05); c.fillStyle = INK; c.fill(); }
    return;
  }
  const w = hh * (k.uri === 'agila' ? .7 : .55), L = k.L * (k.uri === 'agila' ? .75 : .55);
  if (open > .05) { c.beginPath(); c.moveTo(-w * .9, y); c.lineTo(w * .9, y); c.lineTo(0, y + L * (.6 + open * .6)); c.closePath(); fs(c, '#7a2a35', lw * .8); c.beginPath(); c.moveTo(-w * .6, y + L * .3 * open); c.lineTo(w * .6, y + L * .3 * open); c.lineTo(0, y + L * (.6 + open * .7)); c.closePath(); fs(c, shade(col, -.12), lw * .8); }
  c.beginPath(); c.moveTo(-w, y - hh * .2); c.quadraticCurveTo(0, y - hh * .45, w, y - hh * .2); c.lineTo(0, y + L); c.closePath(); fs(c, col, lw * .8);
}
function birdSide(c, A, B, P) {
  const lw = A.lw, C = B.col, base = C.base, r = B.r;
  const tilt = B.tilt + P.rot, bc = [P.dx, -B.y + P.dy];
  const T = p => { const q = rotP(p, [0, 0], tilt); return [bc[0] + q[0], bc[1] + q[1]]; };
  const hRel = rotP([B.head[0], B.head[1] + B.y], [0, 0], -B.tilt);
  let hc = T(hRel); hc = [hc[0] + P.hx, hc[1] + P.hy];
  if (P.headAbs) hc = [lerp(hc[0], P.headAbs[0], P.headK), lerp(hc[1], P.headAbs[1] + P.dy, P.headK)];
  const { open } = bibigOf(A, P.open, 0);
  const flapA = P.flap;      // -1 down .. 1 up
  // side view: the wing swings in the picture's plane, a cartoon flap (up and a little back .. down and back)
  const wingRot = lerp(-2.35, -.3, (flapA + 1) / 2), wingK = 1 - (1 - P.wing) * .7;
  const sh = T([B.wing.x + B.wing.L * .2, B.wing.y - B.wing.H * .2]);
  // the far wing behind (open only)
  if (P.wing > .05) { c.save(); c.translate(sh[0] - B.wing.L * .12, sh[1] - B.wing.H * .1); c.rotate(tilt * .5 + wingRot + .22); c.scale(1, .92 * wingK); wingOpen(c, A, B, shade(C.wing ?? base, -.22)); c.restore(); }
  // tail
  const tb = T(B.tailAt);
  c.save(); c.translate(tb[0], tb[1]); c.rotate(tilt + P.tail); B.drawTail(c, A, P); c.restore();
  // legs
  const att = [bc[0] + B.leg.x * .3, bc[1] + (B.leg.ay ?? B.Hb * .55)];
  if (!P.hideLegs) {
    const lc = B.leg.col;
    if (P.tuck) {     // flying: the legs held back under the tail
      for (const [dx, cc] of [[.0, shade(lc, -.2)], [.02, lc]]) limb(c, [[att[0] + dx * r, att[1]], [att[0] - B.leg.l2 * .8 + dx * r, att[1] + B.leg.l2 * .25], [att[0] - B.leg.l2 * 1.3 + dx * r, att[1] + B.leg.l2 * .2]], B.leg.w, cc, lw * .8);
    } else {
      birdLeg(c, A, B, [att[0] + B.leg.off, att[1]], P.feet.F, shade(lc, -.2), lw);
      birdLeg(c, A, B, att, P.feet.N, lc, lw);
    }
  }
  // neck ink, body, neck colour
  const nb = T(B.neck);
  if (B.nw) line(c, [nb, hc], B.nw + lw * 2, INK);
  c.save(); c.translate(bc[0], bc[1]); c.rotate(tilt);
  const body = () => egg(c, 0, 0, B.Lf, B.Lb, B.Ht * P.br, B.Hb);
  body(); fs(c, base);
  c.save(); body(); c.clip();
  if (C.belly) { ell(c, B.Lf * .25, B.Hb * .75, B.Lf * 1.0, B.Hb * .8); c.fillStyle = C.belly; c.fill(); }
  B.pattern?.(c, A, P);
  c.restore();
  body(); fs(c, null, lw);
  c.restore();
  if (B.nw) { line(c, [nb, hc], B.nw, C.neck ?? base); }
  B.neckSide?.(c, A, nb, hc, P);
  // near wing
  if (P.wing > .05) { c.save(); c.translate(sh[0], sh[1]); c.rotate(tilt * .5 + wingRot); c.scale(1, wingK); wingOpen(c, A, B, C.wing ?? base); c.restore(); }
  else { const wc = T([B.wing.x, B.wing.y]); c.save(); c.translate(wc[0], wc[1]); c.rotate(tilt + (B.wing.rot ?? .1)); wingFolded(c, A, B, C.wing ?? base); c.restore(); }
  // head
  c.save(); c.translate(hc[0], hc[1]); c.rotate(P.hrot + tilt * (B.headFollow ?? .3));
  B.behindHead?.(c, A, P);
  if (B.wattle) B.wattle(c, A, P, open);
  ell(c, 0, 0, r * (B.hsx ?? 1), r); fs(c, C.head ?? base, lw);
  B.headPat?.(c, A, P);
  beakSide(c, A, B, open);
  const mk = P.mata && !A.f.mata ? P.mata : undefined;
  mata(c, r * (B.ex ?? .3), r * (B.ey ?? -.15), r * B.er, A, { fwd: .35, lid: C.head ?? base, uri: mk, iris: B.iris, puti: B.puti });
  kilay(c, r * (B.ex ?? .3), r * (B.ey ?? -.15), r * B.er, A, 1);
  if (A.f.pisngi ?? B.pisngi) pisngi(c, r * .3, r * .45, r * B.er);
  B.comb?.(c, A, P, false);
  B.overHead?.(c, A, P);
  c.restore();
  A.out.head = hc;
}
function birdFront(c, A, B, P, back) {
  const lw = A.lw, C = B.col, base = C.base, r = B.r, W = B.W;
  const by = -B.y + P.dy, ht = B.Ht * (B.fH ?? 1.1), hb = B.Hb * (B.fHb ?? 1);
  const flying = P.tuck > 0;
  const sway = (A.gawa === 'lakad' || A.gawa === 'takbo') ? Math.sin(A.ph) * W * .12 : 0;
  // head position: above the body
  let hc = [sway + P.hx * .2, (B.headF ?? (-B.y - ht - r * .55)) + P.hy + P.dy];
  if (P.headAbs) hc = [hc[0], lerp(hc[1], P.headAbs[1] + P.dy, P.headK)];
  const { open } = bibigOf(A, P.open, 0);
  // tail behind
  B.tailF?.(c, A, P, [sway, by], back);
  // wings: open and spread, or folded at the sides
  const wy = by - ht * .35;
  if (P.wing > .05) for (const sd of [-1, 1]) {
    c.save(); c.translate(sd * W * .7 + sway, wy); c.rotate(sd * (PI / 2 - flapA(P) * .75)); c.scale(sd, 1); wingOpen(c, A, B, C.wing ?? base); c.restore();
  }
  // legs
  if (!P.hideLegs && !flying) for (const sd of [-1, 1]) {
    const f = sd > 0 ? P.feet.N : P.feet.F;
    const lift = Math.min(0, f[1]), x = sd * W * .38 + sway * .5, top = by + hb * .6, y = lift;
    limb(c, [[x, top], [x + sd * W * .05, lerp(top, y, .5)], [x, y - B.leg.w * .5]], B.leg.w, B.leg.col, lw);
    const tl = B.leg.toe ?? B.leg.l2 * .5;
    if (B.leg.web) { c.beginPath(); c.moveTo(x, y - tl * .2); c.lineTo(x - tl * .7, y + tl * .05); c.lineTo(x + tl * .7, y + tl * .05); c.closePath(); fs(c, B.leg.col, lw * .8); }
    else for (const a of [-.9, 0, .9]) limb(c, [[x, y - B.leg.w * .5], [x + Math.sin(a) * tl * .7, y + tl * .08]], B.leg.w * .6, B.leg.col, lw * .8);
  }
  // neck (behind the body)
  if (B.nw) { line(c, [[sway, by - ht * .3], hc], B.nw + lw * 2, INK); line(c, [[sway, by - ht * .3], hc], B.nw, C.neck ?? base); }
  // body
  const body = () => egg(c, sway, by, W, W, ht * P.br, hb);
  body(); fs(c, base);
  c.save(); body(); c.clip(); if (C.belly) { ell(c, sway, by + hb * .35, W * .62, (ht + hb) * .5); c.fillStyle = C.belly; c.fill(); } B.patternF?.(c, A, P, [sway, by]); c.restore();
  body(); fs(c, null, lw);
  if (P.wing <= .05) for (const sd of [-1, 1]) { c.save(); c.translate(sd * W * .82 + sway, by - ht * .05); c.rotate(sd * .25); egg(c, 0, 0, W * .3, W * .3, ht * .65, hb * .9); fs(c, C.wing ?? base, lw); c.restore(); }
  B.neckF?.(c, A, P, [sway, by - ht], hc);
  // head
  c.save(); c.translate(hc[0], hc[1]); c.rotate(P.hrot * .2);
  B.behindHeadF?.(c, A, P, back);
  if (!back && B.wattleF) B.wattleF(c, A, P);
  ell(c, 0, 0, r * (B.hfw ?? 1), r); fs(c, C.head ?? base, lw);
  B.headPatF?.(c, A, P, back);
  if (!back) {
    const mk = P.mata && !A.f.mata ? P.mata : undefined, ex = r * (B.fex ?? .45), ey = r * (B.fey ?? -.1), er = r * (B.fer ?? B.er * .92);
    for (const sd of [-1, 1]) { mata(c, sd * ex, ey, er, A, { lid: C.head ?? base, uri: mk, iris: B.iris, puti: B.puti }); kilay(c, sd * ex, ey, er, A, sd); }
    beakFront(c, A, B, open);
    if (A.f.pisngi ?? B.pisngi) for (const sd of [-1, 1]) pisngi(c, sd * (ex + er * .2), ey + er * 1.7, er);
  }
  B.comb?.(c, A, P, true);
  c.restore();
}
const flapA = P => P.flap;
function birdDef(B) {
  return {
    box: B.box, blob: B.blob, lw: B.lw, H: B.H, rate: B.rate, rateRun: B.rate * 1.7, gawa0: 'tayo',
    hakbang: { lakad: B.S / .55, takbo: B.S * 1.6 / .55 },
    draw(c, A) { const P = birdPose(A, B); if (A.side) birdSide(c, A, B, P); else birdFront(c, A, B, P, A.back); },
  };
}
// tails of birds, at the tail root pointing back (-x)
const BTAIL = {
  pamaypay: (len, cols) => (c, A) => { for (let i = 0; i < 3; i++) { c.save(); c.rotate(-.5 - i * .35 + .05 * Math.sin(A.t * 2 + i)); egg(c, -len * .5, 0, len * .5, len * .5, len * .17, len * .17); fs(c, cols[i % cols.length], A.lw); c.restore(); } },
  tandang: (len, dark, gold) => (c, A) => {
    const s = .04 * Math.sin(A.t * 1.6 + A.seed);
    for (const [a, l, w, col] of [[-.2, 1.0, .1, gold], [.3, .9, .09, dark], [-.05, 1.25, .1, dark], [-.55, 1.1, .1, dark], [-.9, .85, .09, '#2f5a55']]) {
      const p = bez([0, 0], [-len * .3 * l, -len * (.55 + a) * l], [-len * (.85 + a * .2) * l, -len * (.65 + a) * l + s], [-len * (1.05 + a * .3) * l, -len * (.05 + a * .5) * l + s * 2], 14);
      taper(c, p, len * w * 1.2, len * w * .4); fs(c, col, A.lw);
    }
  },
  tulis: (len, col) => (c, A) => { c.save(); c.rotate(-.35 + .1 * Math.sin(A.t * 3)); c.beginPath(); c.moveTo(.0, -len * .18); c.quadraticCurveTo(-len * .7, -len * .35, -len, -len * .1); c.quadraticCurveTo(-len * .6, len * .1, 0, len * .15); c.closePath(); fs(c, col, A.lw); c.restore(); },
  mahaba: (len, col, band) => (c, A) => { c.save(); c.rotate(.1 * Math.sin(A.t * 1.3)); c.beginPath(); c.moveTo(0, -len * .1); c.lineTo(-len, -len * .16); c.lineTo(-len * 1.05, len * .12); c.lineTo(0, len * .12); c.closePath(); fs(c, col, A.lw); if (band) { c.save(); c.clip(); c.fillStyle = band; for (const x of [-.35, -.65, -.92]) c.fillRect(-len * (-x) - len * .04, -len * .3, len * .08, len * .6); c.restore(); c.beginPath(); c.moveTo(0, -len * .1); c.lineTo(-len, -len * .16); c.lineTo(-len * 1.05, len * .12); c.lineTo(0, len * .12); c.closePath(); fs(c, null, A.lw); } c.restore(); },
};
const COMB = (big, red = '#e0362c') => (c, A, P, front) => {
  const r = A._r;
  c.beginPath();
  const n = big ? 5 : 3, w = r * (big ? 1.05 : .75), h = r * (big ? .75 : .42), y0 = -r * .78;
  const x0 = front ? -w * .38 : -w * .55;
  const ww = front ? w * .76 : w;
  c.moveTo(x0, y0 + r * .1);
  for (let i = 0; i < n; i++) { const xa = x0 + ww * (i + .5) / n, xb = x0 + ww * (i + 1) / n; c.quadraticCurveTo(xa - ww * .22 / n, y0 - h * (front ? .9 : 1) * (i === 0 || i === n - 1 ? .75 : 1), xa, y0 - h * (i === 0 || i === n - 1 ? .78 : 1)); c.quadraticCurveTo(xa + ww * .25 / n, y0 - h * .4, xb, y0 + (i === n - 1 ? r * .1 : -h * .2)); }
  c.closePath(); fs(c, red, A.lw);
};
function wattleS(big, red = '#e0362c') { return (c, A, P, open) => { const r = A._r; ell(c, r * .72, r * (big ? .7 : .55), r * (big ? .17 : .12), r * (big ? .3 : .2)); fs(c, red, A.lw); }; }
function wattleF(big, red = '#e0362c') { return (c, A) => { const r = A._r; for (const sd of [-1, 1]) { ell(c, sd * r * .13, r * (big ? .72 : .58), r * (big ? .14 : .1), r * (big ? .27 : .18)); fs(c, red, A.lw); } }; }
const withR = (B, def) => ({ ...def, draw(c, A) { A._r = B.r; def.draw(c, A); } });

// --- manok: a hen. kulay: kayumanggi (default) | puti | itim | batik
DEF.manok = o => {
  const cols = { kayumanggi: ['#b5652e', '#d98f4f', '#8a4a22'], puti: ['#f3efe6', '#ffffff', '#d9d2c4'], itim: ['#3a3236', '#4a4046', '#2a2428'], batik: ['#e9e2d4', '#ffffff', '#3a3236'] }[o.kulay ?? 'kayumanggi'] ?? [o.kulay, shade(o.kulay, .3), shade(o.kulay, -.25)];
  const [base, light, dark] = cols;
  const B = {
    y: .2, Lf: .11, Lb: .14, Ht: .1, Hb: .095, tilt: -.12, W: .1, head: [.12, -.335], r: .055, nw: .06, neck: [.07, -.06],
    beak: { uri: 'manok', L: .03, H: .022, col: '#efb233' }, ex: .28, ey: -.12, er: .36,
    leg: { x: .0, off: .025, l1: .07, l2: .07, w: .014, col: '#e8b13a', toe: .03 }, S: .1, lift: .04, rate: 2.2, headBob: true,
    wing: { L: .15, H: .085, x: -.02, y: -.01, span: .2, col: dark, tip: o.kulay === 'batik' ? '#3a3236' : null }, tailAt: [-.12, -.05],
    col: { base, belly: light, wing: shade(base, -.1), head: base }, H: .45,
    box: [.32, -.52, .03], blob: [.3, .14], lw: .0075, tunogRate: 2.4,
    drawTail: BTAIL.pamaypay(.12, [dark, base, dark]),
    pattern: o.kulay === 'batik' ? (c2) => { c2.fillStyle = '#3a3236'; for (let i = 0; i < 14; i++) { ell(c2, -.12 + hash(i) * .22, -.09 + hash(i + 9) * .16, .008, .006); c2.fill(); } } : null,
    comb: null, wattle: null,
  };
  B.comb = COMB(false); B.wattle = wattleS(false); B.wattleF = wattleF(false);
  B.tailF = (c2, A, P, [x, y]) => { for (const [a, col] of [[-.4, dark], [.4, dark], [0, base]]) { c2.save(); c2.translate(x, y - .05); c2.rotate(a); egg(c2, 0, -.06, .035, .035, .06, .03); fs(c2, col, A.lw); c2.restore(); } };
  return withR(B, birdDef(B));
};
// --- tandang: a rooster with a big comb, gold hackles and a dark sickle tail; gawa 'tilaok' (crowing)
DEF.tandang = o => {
  const base = o.kulay ?? '#a8402a', dark = '#24262e', gold = '#e8a33a';
  const B = {
    y: .25, Lf: .13, Lb: .14, Ht: .115, Hb: .1, tilt: -.25, W: .115, head: [.12, -.44], r: .062, nw: .07, neck: [.08, -.08],
    beak: { uri: 'manok', L: .036, H: .026, col: '#efb233' }, ex: .28, ey: -.12, er: .34,
    leg: { x: .0, off: .03, l1: .09, l2: .095, w: .017, col: '#e8b13a', toe: .036, kuko: true }, S: .12, lift: .05, rate: 1.9, headBob: true,
    wing: { L: .17, H: .09, x: -.02, y: -.01, span: .24, tip: '#2f5a55' }, tailAt: [-.12, -.06],
    col: { base, belly: dark, wing: shade(base, -.15), head: base, neck: gold }, H: .62,
    box: [.42, -.7, .03], blob: [.36, .16], lw: .009, tunogRate: 1.3,
    drawTail: BTAIL.tandang(.26, dark, gold),
    neckSide: (c2, A, nb, hc) => {      // gold hackle feathers down the neck onto the shoulders
      const dx = hc[0] - nb[0], dy = hc[1] - nb[1];
      c2.beginPath(); c2.moveTo(hc[0] - .045, hc[1] - .01); c2.quadraticCurveTo(nb[0] - .09, nb[1] - .02, nb[0] - .07, nb[1] + .07);
      for (let i = 0; i < 5; i++) { const u = i / 4; c2.lineTo(nb[0] - .05 + u * .1, nb[1] + .09 - u * .02); c2.lineTo(nb[0] - .03 + u * .1, nb[1] + .04 - u * .01); }
      c2.quadraticCurveTo(hc[0] + .05, nb[1], hc[0] + .03, hc[1] + .02); c2.closePath(); fs(c2, gold, A.lw);
      c2.strokeStyle = 'rgba(150,70,20,.45)'; c2.lineWidth = A.lw * .6; for (let i = 0; i < 4; i++) { c2.beginPath(); c2.moveTo(hc[0] - .03 + i * .015, hc[1] + .02); c2.lineTo(nb[0] - .04 + i * .03, nb[1] + .05); c2.stroke(); }
    },
    neckF: (c2, A, P, b, hc) => { c2.beginPath(); c2.moveTo(hc[0] - .06, hc[1]); c2.lineTo(hc[0] + .06, hc[1]); c2.lineTo(b[0] + .1, b[1] + .06); for (let i = 0; i < 6; i++) { const u = i / 5; c2.lineTo(b[0] + .1 - u * .2, b[1] + .1 + (i % 2) * .03); } c2.closePath(); fs(c2, gold, A.lw); },
  };
  B.comb = COMB(true); B.wattle = wattleS(true); B.wattleF = wattleF(true);
  B.tailF = (c2, A, P, [x, y]) => { for (const [a, l, col] of [[-.55, .2, dark], [.5, .19, dark], [-.25, .27, '#2f5a55'], [.22, .26, dark], [0, .3, dark], [-.05, .2, gold]]) { c2.save(); c2.translate(x, y - .05); c2.rotate(a + .04 * Math.sin(A.t * 1.6 + a)); const p = bez([0, 0], [.03, -l * .5], [.07, -l * .9], [.11, -l * .95], 12); taper(c2, p, .045, .016); fs(c2, col, A.lw); c2.restore(); } };
  return withR(B, birdDef(B));
};
// --- sisiw: a fluffy yellow chick (blush on). Put several by a manok.
DEF.sisiw = o => {
  const base = o.kulay ?? '#f6d34a';
  const B = {
    y: .042, Lf: .032, Lb: .036, Ht: .03, Hb: .03, tilt: 0, W: .033, head: [.026, -.082], r: .027, nw: 0, neck: [.02, -.02],
    beak: { uri: 'manok', L: .011, H: .009, col: '#f08a2a' }, ex: .32, ey: -.12, er: .4, fer: .36, pisngi: true,
    leg: { x: .0, off: .006, l1: .009, l2: .011, w: .0045, col: '#f08a2a', toe: .008 }, S: .025, lift: .012, rate: 4.5, headBob: true,
    wing: { L: .03, H: .022, x: -.005, y: .0, span: .045, rot: .3 }, tailAt: [-.032, -.008],
    col: { base, belly: shade(base, .35), wing: shade(base, -.06) }, H: .11, headFollow: 0,
    box: [.085, -.125, .01], blob: [.075, .04], lw: .0028, tunogRate: 3.2, headF: -.088,
    drawTail: (c2, A) => { c2.beginPath(); c2.moveTo(0, -.006); c2.lineTo(-.012, -.012); c2.lineTo(-.004, .004); c2.closePath(); fs(c2, base, A.lw); },
    behindHead: (c2, A) => { c2.beginPath(); c2.moveTo(-.006, -.025); c2.quadraticCurveTo(-.004, -.04, .004, -.036); c2.moveTo(.0, -.026); c2.quadraticCurveTo(.006, -.04, .012, -.032); c2.lineWidth = A.lw * 1.2; c2.strokeStyle = INK; c2.stroke(); c2.lineWidth = A.lw * .6; c2.strokeStyle = base; c2.stroke(); },
  };
  return withR(B, birdDef(B));
};
// --- pato: a duck that waddles and swims (gawa 'langoy': stand it on the water's surface). kulay: puti (default) | itik (brown, green head)
DEF.pato = o => {
  const itik = o.kulay === 'itik';
  const base = itik ? '#8a6a4a' : (o.kulay && o.kulay[0] === '#' ? o.kulay : '#f3f1ea');
  const B = {
    y: .15, Lf: .15, Lb: .16, Ht: .08, Hb: .085, tilt: -.03, W: .12, head: [.15, -.285], r: .06, nw: .06, neck: [.11, -.05],
    beak: { uri: 'pato', L: .065, H: .026, col: '#f29a2e', x: .7, y: .12, fy: .32 }, ex: .2, ey: -.2, er: .34, waddle: true,
    leg: { x: .01, off: .03, l1: .052, l2: .052, w: .018, col: '#f29a2e', toe: .045, web: true }, S: .07, lift: .03, rate: 2.4,
    wing: { L: .16, H: .07, x: -.03, y: -.015, span: .22, tip: itik ? '#3a5f8a' : null }, tailAt: [-.14, -.03],
    col: { base, belly: itik ? '#c9a986' : '#ffffff', wing: shade(base, -.08), head: itik ? '#2f6b4a' : base, neck: itik ? '#2f6b4a' : base }, H: .38,
    box: [.35, -.52, .1], blob: [.34, .16], lw: .0075, tunogRate: 2.2,
    drawTail: BTAIL.tulis(.08, base),
    neckSide: itik ? (c2, A, nb, hc) => { const p = [lerp(nb[0], hc[0], .25), lerp(nb[1], hc[1], .25)]; line(c2, [[p[0] - .03, p[1] + .005], [p[0] + .03, p[1] - .01]], .012, '#ffffff'); } : null,
  };
  return withR(B, birdDef(B));
};
// --- ibon: a small brown bird (a maya). gawa 'lipad' flaps (raise root.position.y; or o.taasLipad), 'tuka', 'huni', 'tayo'
DEF.ibon = o => {
  const base = o.kulay ?? '#8a5f3a';
  const B = {
    y: .052, Lf: .04, Lb: .045, Ht: .028, Hb: .029, tilt: -.25, W: .034, head: [.036, -.092], r: .024, nw: .02, neck: [.025, -.012],
    beak: { uri: 'manok', L: .012, H: .01, col: '#3a3036' }, ex: .25, ey: -.12, er: .38,
    leg: { x: .0, off: .006, l1: .014, l2: .016, w: .0035, col: '#c98a6a', toe: .01 }, S: .03, lift: .015, rate: 4, headBob: false,
    wing: { L: .055, H: .03, x: -.012, y: -.004, span: .09, tip: '#5a3a24', wide: .42 }, tailAt: [-.04, -.006], flapRate: 7,
    col: { base, belly: '#e8dcc6', wing: shade(base, -.08), head: '#7a4a2c' }, H: .12,
    box: [.12, -.15, .1], blob: [.08, .04], lw: .0026, tunogRate: 3, headFollow: .5,
    drawTail: BTAIL.mahaba(.045, shade(base, -.15)),
    headPat: (c2, A) => { const r = .024; ell(c2, -r * .05, r * .25, r * .5, r * .35); c2.fillStyle = '#f1e9dc'; c2.fill(); ell(c2, r * .05, r * .32, r * .15, r * .12); c2.fillStyle = INK; c2.fill(); c2.beginPath(); c2.moveTo(r * .5, r * .5); c2.lineTo(r * .9, r * .45); c2.lineTo(r * .7, r * .95); c2.closePath(); c2.fillStyle = INK; c2.fill(); },
    headPatF: (c2, A, P, back) => { const r = .024; if (back) return; c2.beginPath(); c2.moveTo(-r * .35, r * .55); c2.lineTo(r * .35, r * .55); c2.lineTo(0, r * 1.0); c2.closePath(); c2.fillStyle = INK; c2.fill(); },
  };
  return withR(B, birdDef(B));
};
// --- agila: the Philippine eagle, perched upright (dapo), flying with 2 m wings (lipad, lutang). A shaggy crest,
//     a big blue-grey hooked beak, pale blue-grey eyes, a cream breast.
DEF.agila = o => {
  const base = '#6b4a2e', cream = '#f1e6cf';
  const r = .1;
  const B = {
    y: .5, Lf: .18, Lb: .22, Ht: .24, Hb: .17, tilt: -1.05, W: .25, head: [.1, -.88], r, nw: .14, neck: [.15, -.02], fHb: 1.5,
    beak: { uri: 'agila', L: .085, H: .06, col: '#5f7488', x: .7, y: .1, fy: .3 }, ex: .25, ey: -.22, er: .28, iris: '#2b2f3a', puti: '#b9c8d6',
    leg: { x: .02, off: .05, l1: .17, l2: .17, ay: .17, w: .034, col: '#ecc248', toe: .055, kuko: true }, S: .2, lift: .06, rate: 1.6,
    wing: { L: .44, H: .2, x: -.02, y: -.01, span: 1.0, wide: .34, n: 6, jari: true, tip: '#3a2a1e', rot: -.95 }, tailAt: [-.2, .02], flapRate: 1.3, tunogRate: 1.0,
    col: { base, belly: cream, wing: '#5e3f26', head: '#d9c6a4', neck: '#cdb592' }, H: 1.0, headFollow: 0, hsx: 1.05,
    box: [1.15, -1.12, .2], blob: [.45, .24], lw: .013, headF: -.84,
    drawTail: BTAIL.mahaba(.27, '#5e3f26', '#3a2a1e'),
    behindHead: (c2, A) => {   // the crest: long brown feathers flaring back from the head
      c2.beginPath(); c2.moveTo(-r * .2, -r * .9);
      for (let i = 0; i < 7; i++) { const a = -PI * .55 - i * .27, l = r * (1.45 + (i % 2) * .35); c2.lineTo(Math.cos(a) * l - r * .2, Math.sin(a) * l); c2.lineTo(Math.cos(a - .13) * r * .9 - r * .1, Math.sin(a - .13) * r * .9); }
      c2.closePath(); fs(c2, '#8a6440', A.lw);
      c2.strokeStyle = 'rgba(40,25,20,.5)'; c2.lineWidth = A.lw * .6; for (let i = 0; i < 6; i++) { const a = -PI * .6 - i * .27; c2.beginPath(); c2.moveTo(Math.cos(a) * r * .9 - r * .2, Math.sin(a) * r * .9); c2.lineTo(Math.cos(a) * r * 1.35 - r * .2, Math.sin(a) * r * 1.35); c2.stroke(); }
    },
    behindHeadF: (c2, A) => { c2.beginPath(); for (let i = 0; i <= 12; i++) { const a = -PI * .02 - i * PI * .08, l = r * (i % 2 ? 1.25 : 1.75); i ? c2.lineTo(Math.cos(a) * l, Math.sin(a) * l - r * .2) : c2.moveTo(Math.cos(a) * l, Math.sin(a) * l - r * .2); } c2.closePath(); fs(c2, '#8a6440', A.lw); },
    headPat: (c2, A) => { c2.strokeStyle = 'rgba(70,45,30,.45)'; c2.lineWidth = A.lw * .6; for (let i = 0; i < 5; i++) { c2.beginPath(); c2.moveTo(-r * .7 + i * r * .2, -r * .6); c2.lineTo(-r * .75 + i * r * .2, r * .2); c2.stroke(); } },
    patternF: (c2, A, P, [x, y]) => { c2.strokeStyle = 'rgba(120,90,60,.35)'; c2.lineWidth = A.lw * .7; for (let i = 0; i < 6; i++) { c2.beginPath(); c2.moveTo(x - .1 + i * .04, y - .1); c2.lineTo(x - .1 + i * .04, y + .1); c2.stroke(); } },
    tailF: (c2, A, P, [x, y]) => { c2.beginPath(); c2.moveTo(x - .1, y + .05); c2.lineTo(x + .1, y + .05); c2.lineTo(x + .08, y + .35); c2.lineTo(x - .08, y + .35); c2.closePath(); fs(c2, '#5e3f26', A.lw); },
    pose: (g, P, A) => { if (g === 'lipad' || g === 'lutang') { P.hx = .02; } },
  };
  return withR(B, birdDef(B));
};

// ============================================================================================================
// OTHERS: fish, snail, frog, house lizard, snake, bat
// ============================================================================================================
// --- isda: a fish, side view swimming (origin at its middle; stand root.position where it swims, no shadow).
//     uri: 'tilapia' (default) | 'bangus' | 'pulang' (red tilapia). gawa: 'langoy' (default) | 'tayo' (hovering) | 'bilis' (darting) | 'kain' (mouth working)
DEF.isda = o => {
  const uri = o.uri ?? 'tilapia', bangus = uri === 'bangus';
  const base = o.kulay ?? (bangus ? '#c4d0d8' : uri === 'pulang' ? '#ec8a6a' : '#7f8f8a'), back = bangus ? '#5f7a90' : shade(base, -.3);
  const L = bangus ? .2 : .13, Ht = bangus ? .042 : .065, Hb = bangus ? .036 : .055;
  const fin = bangus ? '#8fa6b8' : uri === 'pulang' ? '#e0583c' : '#a5706a';
  return {
    box: [bangus ? .3 : .22, -.13, .13], blob: false, lw: bangus ? .006 : .0065, H: 0, rate: 2.2, gawa0: 'langoy', hakbang: { lakad: .25, takbo: .5 }, maxTilt: .3,
    draw(c, A) {
      const t = A.t, g = A.gawa, lw = A.lw;
      const sp = g === 'bilis' ? 3.2 : g === 'tayo' ? .45 : 1, ph = t * TAU * 2.2 * sp + A.seed;
      const sw = Math.sin(ph), { open } = bibigOf(A, g === 'kain' ? .5 + .5 * Math.sin(t * 8) : (fract(t * .3 + A.seed) < .08 ? .5 : 0));
      if (!A.side) return isdaFront(c, A, { base, back, fin, L, Ht, Hb, sw, open, bangus });
      const tail = () => {
        c.save(); c.translate(-L * .92, 0); c.rotate(.12 * sw); c.scale(1 - .35 * Math.abs(sw), 1);
        c.beginPath();
        if (bangus) { c.moveTo(0, -Ht * .25); c.quadraticCurveTo(-L * .25, -Ht * .5, -L * .48, -Ht * 1.4); c.quadraticCurveTo(-L * .28, -Ht * .1, -L * .48, Ht * 1.35); c.quadraticCurveTo(-L * .25, Hb * .5, 0, Hb * .25); }
        else { c.moveTo(0, -Ht * .25); c.quadraticCurveTo(-L * .25, -Ht * .9, -L * .42, -Ht * .85); c.quadraticCurveTo(-L * .36, 0, -L * .42, Hb * .85); c.quadraticCurveTo(-L * .25, Hb * .9, 0, Hb * .25); }
        c.closePath(); fs(c, fin, lw);
        c.strokeStyle = 'rgba(40,30,40,.3)'; c.lineWidth = lw * .5; for (const a of [-.6, -.2, .2, .6]) { c.beginPath(); c.moveTo(-L * .05, a * Ht * .2); c.lineTo(-L * .38, a * Ht * 1.2); c.stroke(); }
        c.restore();
      };
      tail();
      // dorsal fin (spiny on a tilapia) and the fins below
      c.beginPath();
      if (bangus) { c.moveTo(-L * .05, -Ht * .9); c.lineTo(L * .05, -Ht * 1.7); c.quadraticCurveTo(L * .12, -Ht * 1.2, L * .22, -Ht * .85); }
      else { c.moveTo(-L * .7, -Ht * .65); for (let i = 0; i < 8; i++) { const x = lerp(-L * .6, L * .3, i / 7); c.lineTo(x, -Ht * (1.45 + .1 * Math.sin(i + t))); c.lineTo(x + L * .06, -Ht * 1.15); } c.lineTo(L * .4, -Ht * .82); }
      c.closePath(); fs(c, fin, lw);
      c.beginPath(); c.moveTo(-L * .55, Hb * .7); c.quadraticCurveTo(-L * .55, Hb * 1.45, -L * .75, Hb * 1.35); c.lineTo(-L * .78, Hb * .5); c.closePath(); fs(c, fin, lw);
      c.beginPath(); c.moveTo(L * .2, Hb * .8); c.quadraticCurveTo(L * .1, Hb * 1.5, -L * .05, Hb * 1.3); c.lineTo(-L * .02, Hb * .7); c.closePath(); fs(c, fin, lw);
      // body: a little bend along its length
      c.save(); c.rotate(.025 * sw);
      const body = () => egg(c, 0, 0, L, L * .95, Ht, Hb);
      body(); fs(c, base);
      c.save(); body(); c.clip();
      c.fillStyle = back; ell(c, -L * .1, -Ht * 1.05, L * 1.1, Ht * .62); c.fill();
      c.fillStyle = shade(base, .35); ell(c, L * .05, Hb * 1.0, L * .9, Hb * .5); c.fill();
      if (!bangus) { c.fillStyle = 'rgba(40,40,50,.16)'; for (let i = 0; i < 6; i++) c.fillRect(-L * .7 + i * L * .24, -Ht, L * .07, Ht + Hb); }
      c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = lw * .5;
      for (let i = 0; i < 7; i++) for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(-L * .55 + i * L * .17 + (j & 1) * L * .08, j * Ht * .45, Ht * .2, -PI * .4, PI * .4); c.stroke(); }
      if (bangus) { c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-L, -Ht * .1, L * 2, Ht * .12); }
      c.restore();
      body(); fs(c, null, lw);
      // gill line, pectoral fin flapping
      c.beginPath(); c.arc(L * .42, 0, Ht * .75, -PI * .55, PI * .45); c.lineWidth = lw * .8; c.strokeStyle = INK; c.stroke();
      c.save(); c.translate(L * .3, Ht * .15); c.rotate(.5 + .35 * Math.sin(ph * 1.3)); c.beginPath(); leaf(c, -L * .3, Ht * .45); fs(c, shade(fin, .15), lw * .8); c.restore();
      // eye and mouth
      mata(c, L * .66, -Ht * .18, Math.min(Ht, Hb) * (bangus ? .36 : .3), A, { fwd: .3, lid: base });
      if (open > .05) { ell(c, L * .98, Ht * .12, L * .03, Ht * .14 * open); fs(c, '#5a1f2a', lw * .7); }
      else { c.beginPath(); c.moveTo(L * .99, Ht * .12); c.quadraticCurveTo(L * .92, Ht * .22, L * .86, Ht * .16); c.lineWidth = lw * .8; c.strokeStyle = INK; c.stroke(); }
      c.restore();
    },
  };
};
function isdaFront(c, A, F) {
  const { base, back, fin, L, Ht, Hb, sw, open, bangus } = F, lw = A.lw, W = Ht * .55;
  // the tail swinging behind, the fins out to the sides
  c.save(); c.translate(sw * W * .8, 0); c.beginPath(); c.moveTo(-W * .2, 0); c.lineTo(-W * .15, -Ht * 1.2); c.lineTo(W * .15, -Ht * 1.2); c.lineTo(W * .2, 0); c.lineTo(W * .15, Hb * 1.2); c.lineTo(-W * .15, Hb * 1.2); c.closePath(); fs(c, fin, lw); c.restore();
  c.beginPath(); c.moveTo(-W * .15, -Ht * .8); c.lineTo(0, -Ht * 1.5); c.lineTo(W * .15, -Ht * .8); c.closePath(); fs(c, fin, lw);
  for (const sd of [-1, 1]) { c.save(); c.translate(sd * W * .9, Ht * .2); c.rotate(sd * (1.2 + .3 * Math.sin(A.t * 9 + sd))); c.beginPath(); leaf(c, -L * .28, Ht * .4); fs(c, shade(fin, .1), lw); c.restore(); }
  egg(c, 0, 0, W, W, Ht, Hb); fs(c, base);
  c.save(); egg(c, 0, 0, W, W, Ht, Hb); c.clip(); c.fillStyle = back; ell(c, 0, -Ht * 1.1, W * 1.2, Ht * .6); c.fill(); c.restore();
  egg(c, 0, 0, W, W, Ht, Hb); fs(c, null, lw);
  const er = Math.min(Ht, Hb) * (bangus ? .36 : .3);
  for (const sd of [-1, 1]) mata(c, sd * W * .78, -Ht * .15, er, A, { lid: base });
  ell(c, 0, Hb * .35, W * .28, W * (.12 + .3 * open)); fs(c, '#5a1f2a', lw * .8);
}

// --- kuhol: a golden apple snail that glides; its eyes ride on stalks. gawa: 'lakad' (glide) | 'tayo' | 'tago' (hides in the shell)
DEF.kuhol = o => {
  const shell = o.kulay ?? '#a57a3a', band = shade(shell, -.35), skin = '#d9c9a0';
  return {
    box: [.075, -.075, .006], blob: [.09, .04, .3], lw: .0022, H: .05, rate: .35, gawa0: 'tayo', hakbang: { lakad: .012, takbo: .012 },
    draw(c, A) {
      const t = A.t, g = A.gawa, lw = A.lw, hide = g === 'tago' ? sm(A.lakas) : 0;
      const glide = g === 'lakad' ? Math.sin(A.ph) : 0;
      const L = .055 * (1 + .08 * glide) * (1 - hide * .75), R = .021;
      const sx = -.006 + glide * .002;
      if (!A.side) {
        const st = .022 * (1 - hide);
        for (const sd of [-1, 1]) { const tip = [sd * .014 * (1 - hide), -.012 - st]; line(c, [[sd * .004, -.01], tip], .0045 + lw * 2, INK); line(c, [[sd * .004, -.01], tip], .0045, skin); if (hide < .7) mata(c, tip[0], tip[1], .0055, A, { lid: skin }); }
        ell(c, 0, -.028, R * 1.05, R); fs(c, shell, lw); c.beginPath(); c.arc(0, -.028, R * .55, 0, TAU); c.lineWidth = lw * 1.3; c.strokeStyle = band; c.stroke();
        if (hide < .9) { egg(c, 0, -.006, .016 * (1 - hide * .6), .016 * (1 - hide * .6), .01, .006); fs(c, skin, lw); }
        return;
      }
      // the foot: a long low body, the head lifted at the front
      if (hide < .98) {
        c.beginPath(); c.moveTo(-L * .5, 0); c.quadraticCurveTo(-L * .2, -.012, L * .3, -.009); c.quadraticCurveTo(L * .55, -.02, L * .55, -.006); c.quadraticCurveTo(L * .56, 0, L * .4, 0); c.closePath(); fs(c, skin, lw);
        // stalks with the eyes, and the feelers
        const st = .024 * (1 - hide), hx = L * .42;
        for (const [dx, k] of [[-.004, .8], [0, 1]]) { const tip = [hx + .008 + dx + .002 * Math.sin(t * 2 + dx * 200), -.012 - st * k]; line(c, [[hx + dx, -.01], tip], .0035 + lw * 2, INK); line(c, [[hx + dx, -.01], tip], .0035, k < 1 ? shade(skin, -.15) : skin); if (hide < .7) mata(c, tip[0], tip[1], .0048, A, { fwd: .3, lid: skin }); }
        line(c, [[L * .5, -.005], [L * .62, -.0]], .0028 + lw * 2, INK); line(c, [[L * .5, -.005], [L * .62, -.0]], .0028, skin);
      }
      // the shell
      c.save(); c.translate(sx, -R * 1.02 - .004 * (1 - hide)); c.rotate(-.2);
      ell(c, 0, 0, R * 1.08, R); fs(c, shell, lw);
      c.beginPath(); for (let i = 0; i < 60; i++) { const a = i / 60 * TAU * 2.4, rr = R * (.95 - i / 60 * .85); i ? c.lineTo(Math.cos(a) * rr * 1.05, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr * 1.05, Math.sin(a) * rr); }
      c.lineWidth = lw * 1.2; c.strokeStyle = band; c.stroke();
      ell(c, -R * .35, -R * .45, R * .25, R * .12, -.6); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
      c.restore();
    },
  };
};

// --- palaka: a frog, sitting. gawa: 'tayo' | 'kokak' (throat puffs) | 'talon' (legs stretched: lift root with lukso) | 'dila' (tongue shoots out) | 'lakad' (hops in place)
DEF.palaka = o => {
  const base = o.kulay ?? '#5faa48', dark = shade(base, -.28), belly = '#eef0b8';
  return {
    box: [.16, -.13, .01], blob: [.13, .07], lw: .0035, H: .08, rate: 1.4, gawa0: 'tayo', hakbang: { lakad: .2, takbo: .3 },
    draw(c, A) {
      const t = A.t, g = A.gawa, lw = A.lw;
      const hopK = g === 'lakad' || g === 'takbo' ? Math.max(0, Math.sin(A.ph)) : 0;
      const leap = g === 'talon' ? 1 : hopK;
      const puff = g === 'kokak' ? Math.max(0, Math.sin(t * 5)) : 0;
      const tongue = g === 'dila' ? Math.max(0, Math.sin(fract(t * .7) * PI * 2)) * (fract(t * .7) < .5 ? 1 : 0) : 0;
      const br = 1 + .03 * Math.sin(t * 3 + A.seed);
      const { open } = bibigOf(A, puff > .3 ? .2 : tongue > .05 ? .5 : 0);
      if (!A.side) {   // front: wide, flat, big eyes on top
        for (const sd of [-1, 1]) { const th = [sd * .045, -.022]; limb(c, [[sd * .03, -.025], [sd * .065, -.035], [sd * .07, -.004]], .016, dark, lw); for (const a of [-.4, 0, .4]) limb(c, [[sd * .07, -.004], [sd * .07 + Math.sin(a + sd * .5) * .014, .0]], .004, dark, lw * .7); ell(c, th[0], th[1], .03, .02, sd * .4); fs(c, base, lw); }
        if (puff) { ell(c, 0, -.01, .028 * (.6 + puff * .6), .02 * (.6 + puff * .6)); fs(c, belly, lw); }
        egg(c, 0, -.038, .05, .05, .028 * br, .022); fs(c, base, lw);
        c.save(); egg(c, 0, -.038, .05, .05, .028 * br, .022); c.clip(); for (let i = 0; i < 5; i++) { ell(c, -.03 + hash(i) * .06, -.055 + hash(i + 3) * .02, .006, .005); c.fillStyle = dark; c.fill(); } c.restore();
        for (const sd of [-1, 1]) { limb(c, [[sd * .022, -.02], [sd * .026, -.004]], .008, base, lw); for (const a of [-.5, 0, .5]) limb(c, [[sd * .026, -.004], [sd * .026 + Math.sin(a) * .008, .0]], .003, base, lw * .7); }
        for (const sd of [-1, 1]) { ell(c, sd * .03, -.064, .017, .016); fs(c, base, lw); mata(c, sd * .03, -.066, .012, A, { lid: base }); }
        if (open > .05) bibigBukas(c, 0, -.035, .022, open, lw, 0);
        else { c.beginPath(); c.moveTo(-.04, -.04); c.quadraticCurveTo(0, -.026, .04, -.04); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
        if (A.f.pisngi ?? o.pisngi) for (const sd of [-1, 1]) pisngi(c, sd * .035, -.042, .01);
        return;
      }
      c.save();
      const rot = lerp(-.45, .1, leap);
      // hind leg (far, then near): folded when sitting, stretched back in a leap
      const hip = [-.03, -.025];
      const legH = (dim) => {
        const col = dim ? dark : base;
        const knee = [lerp(.01, -.07, leap), lerp(-.03, -.035, leap)], ankle = [lerp(-.035, -.11, leap), lerp(-.006, -.02, leap)], toe = [lerp(.02, -.15, leap), lerp(0, -.018, leap)];
        if (!dim) { ell(c, hip[0] + .008, hip[1] + .004, .024, .016, -.3 + leap * .3); fs(c, col, lw); }
        limb(c, [knee, ankle], .01, col, lw); limb(c, [ankle, toe], .008, col, lw);
        c.beginPath(); c.moveTo(toe[0], toe[1]); c.lineTo(toe[0] + .016, toe[1] + .003); c.lineTo(toe[0] + .012, toe[1] - .004); c.closePath(); fs(c, col, lw * .7);
      };
      legH(true);
      // front legs
      const sh = [lerp(.03, .045, leap), -.03];
      const hand = (dim) => { const f = [lerp(.04, .1, leap), lerp(-.002, -.03, leap)]; limb(c, [sh, f], .008, dim ? dark : base, lw); for (const a of [-.4, .2, .7]) limb(c, [f, [f[0] + Math.cos(a) * .008, f[1] + Math.sin(a) * .004 + .002]], .003, dim ? dark : base, lw * .7); };
      hand(true);
      // throat
      if (puff) { ell(c, .04, -.018, .02 * (.5 + puff * .7), .017 * (.5 + puff * .7)); fs(c, belly, lw); }
      // body
      c.save(); c.translate(-.004, -.034); c.rotate(rot);
      const body = () => egg(c, 0, 0, .045, .04, .025 * br, .023);
      body(); fs(c, base); c.save(); body(); c.clip(); ell(c, .01, .022, .045, .014); c.fillStyle = belly; c.fill(); for (let i = 0; i < 5; i++) { ell(c, -.03 + hash(i * 2) * .05, -.015 + hash(i * 5) * .012, .005, .004); c.fillStyle = dark; c.fill(); } c.restore(); body(); fs(c, null, lw);
      c.restore();
      legH(false); hand(false);
      // head: the eye bulging on top, a long mouth line
      const hx = lerp(.03, .045, leap), hy = lerp(-.052, -.04, leap);
      c.save(); c.translate(hx, hy); c.rotate(rot * .3);
      egg(c, 0, 0, .025, .02, .015, .013); fs(c, base, lw);
      ell(c, -.002, -.014, .012, .011); fs(c, base, lw); mata(c, -.002, -.015, .0085, A, { fwd: .2, lid: base });
      if (open > .05 || tongue > .05) { c.beginPath(); c.moveTo(-.012, .005); c.lineTo(.024, .002); c.lineTo(.02, .006 + open * .01); c.closePath(); fs(c, '#5a1f2a', lw * .8); }
      else { c.beginPath(); c.moveTo(.024, .003); c.quadraticCurveTo(.005, .01, -.014, .004); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
      if (tongue > .05) { const tl = .14 * tongue; line(c, [[.02, .004], [.02 + tl, -.004]], .004 + lw * 2, INK); line(c, [[.02, .004], [.02 + tl, -.004]], .004, '#e8707e'); ell(c, .02 + tl, -.004, .007, .006); fs(c, '#e8707e', lw); }
      if (A.f.pisngi ?? o.pisngi) pisngi(c, .006, .0, .008);
      c.restore();
      c.restore();
    },
  };
};

// --- butiki: the house lizard, seen from above as it is on a wall or a ceiling (the card lies flat: patag, set the
//     root's rotation to the wall). view 'gilid' crawls along +x; 'harap' crawls up (+y of the card). gawa: 'lakad' | 'tayo' | 'huli' (snaps its head at a bug)
DEF.butiki = o => {
  const base = o.kulay ?? '#d6c39b', spot = shade(base, -.25);
  return {
    box: [.1, -.1, .1], blob: false, lw: .0018, H: 0, rate: 3, gawa0: 'tayo', patag: true, hakbang: { lakad: .03, takbo: .05 }, maxTilt: 0,
    draw(c, A) {
      const t = A.t, lw = A.lw, g = A.gawa, walk = g === 'lakad' || g === 'takbo';
      const ph = walk ? A.ph : 0, w = Math.sin(ph);
      if (!A.side) c.rotate(-PI / 2);
      const spine = []; for (let i = 0; i <= 24; i++) { const u = i / 24, x = lerp(.05, -.085, u); spine.push([x, (walk ? .006 * Math.sin(ph - u * 4) : .002 * Math.sin(t * 1.5 + u * 3)) + (u > .45 ? .008 * Math.sin(u * 6 + t * .7) * (u - .45) : 0)]); }
      const at = u => spine[Math.round(u * 24)];
      // legs: diagonal pairs step together
      for (const [u, sd, o2] of [[.12, 1, 0], [.12, -1, PI], [.4, 1, PI], [.4, -1, 0]]) {
        const s = at(u), f = Math.sin(ph + o2) * .008;
        const knee = [s[0] + .006 + f * .5, s[1] + sd * .014], foot = [s[0] + (u < .2 ? .016 : -.008) + f, s[1] + sd * .022];
        limb(c, [s, knee, foot], .0042, base, lw);
        for (const a of [-.9, -.45, 0, .45, .9]) { const d = [Math.cos(a + (u < .2 ? 0 : PI * .9)) * .006, sd * Math.abs(Math.sin(a)) * .004 + sd * .003]; line(c, [foot, [foot[0] + d[0], foot[1] + d[1]]], .0014, INK); ell(c, foot[0] + d[0], foot[1] + d[1], .0016, .0016); fs(c, base); }
      }
      // body and tail along the spine
      const wf = u => u < .1 ? lerp(.012, .016, u / .1) : u < .45 ? .016 : lerp(.012, .001, (u - .45) / .55);
      taper(c, spine.slice(2), 0, 0, u => wf(.08 + u * .92)); fs(c, base, lw);
      c.save(); taper(c, spine.slice(2), 0, 0, u => wf(.08 + u * .92)); c.clip(); for (let i = 0; i < 14; i++) { const s = at(.1 + i * .045); ell(c, s[0], s[1] + (i % 2 ? .003 : -.003), .0025, .002); c.fillStyle = spot; c.fill(); } c.restore();
      // head
      const hs = at(0), snap = g === 'huli' ? Math.max(0, Math.sin(fract(t * .8) * PI * 3)) * (fract(t * .8) < .33 ? 1 : 0) : 0;
      c.save(); c.translate(hs[0] + snap * .008, hs[1]);
      egg(c, 0, 0, .02, .008, .009, .009); fs(c, base, lw);
      for (const sd of [-1, 1]) { mata(c, .004, sd * .0065, .0035, A, { lid: base }); }
      c.restore();
    },
  };
};

// --- ahas: a snake that slithers (side view) or rises from its coils (front). kulay: berde (default) | sawa (python
//     pattern) | itim. gawa: 'tayo' (head up, tongue flicking) | 'lakad' (slither) | 'tuklaw' (strike) | 'sitsit' (hiss)
DEF.ahas = o => {
  const k = o.kulay ?? 'berde', base = { berde: '#5d9e3f', sawa: '#a98c55', itim: '#3a363c' }[k] ?? k, belly = k === 'itim' ? '#6a6470' : '#e9e0a8', mark = k === 'sawa' ? '#5e4a2c' : shade(base, -.25);
  return {
    box: [.85, -.45, .03], blob: [1.3, .2, .25], lw: .009, H: .3, rate: .8, gawa0: 'tayo', hakbang: { lakad: .35, takbo: .6 },
    draw(c, A) {
      const t = A.t, g = A.gawa, lw = A.lw;
      const flick = fract(t * .9 + A.seed) < .22 || g === 'sitsit';
      const strike = g === 'tuklaw' ? (() => { const v = fract(t / 1.6); return v < .2 ? sm(v / .2) : v < .35 ? 1 : 1 - sm((v - .35) / .4); })() : 0;
      const { open } = bibigOf(A, g === 'sitsit' ? .8 : strike > .5 ? 1 : 0);
      if (!A.side) return ahasFront(c, A, { base, belly, mark, flick, open, strike });
      const N = 60, Ls = 1.35, ph = g === 'lakad' ? A.ph : 0;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        // the neck rises in an S (head up) and reaches forward in a strike; the rest lies in waves on the ground
        const neck = clamp(1 - s / .28), rise = (.27 - strike * .1) * neck * neck;
        const x = .5 + strike * .18 * neck - s * Ls * .9 - .03 * Math.sin(s * 9 - ph) * (1 - neck);
        const wave = s > .25 ? .03 * Math.max(0, Math.sin(s * 14 - ph * 1.0)) * Math.min(1, (s - .25) * 6) : 0;
        pts.push([x + (neck > 0 ? -.06 * Math.sin(neck * PI) * (1 - strike) : 0), -.03 - rise - wave + (s > .9 ? (s - .9) * .1 : 0)]);
      }
      const wf = u => u < .05 ? lerp(.045, .055, u / .05) : u < .35 ? .058 : lerp(.058, .006, (u - .35) / .65);
      taper(c, pts, 0, 0, wf); fs(c, base);
      c.save(); taper(c, pts, 0, 0, wf); c.clip();
      // belly along the lower edge, and bands or diamonds along the back
      for (let i = 2; i < N; i++) { const p = pts[i], q = pts[i + 1]; const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1; const w = wf(i / N); line(c, [[p[0] + dy / d * w * .32, p[1] - dx / d * w * -.32], [q[0] + dy / d * w * .32, q[1] - dx / d * w * -.32]], w * .35, belly); }
      for (let i = 4; i < N - 2; i += 4) { const p = pts[i]; if (k === 'sawa') { c.beginPath(); c.moveTo(p[0] - .02, p[1] - .01); c.lineTo(p[0], p[1] - .028); c.lineTo(p[0] + .02, p[1] - .01); c.lineTo(p[0], p[1] + .008); c.closePath(); c.fillStyle = mark; c.fill(); } else { ell(c, p[0], p[1] - wf(i / N) * .3, .012, .008); c.fillStyle = mark; c.fill(); } }
      c.restore();
      taper(c, pts, 0, 0, wf); fs(c, null, lw);
      // head along the neck's direction
      const h = pts[0], h2 = pts[3], ang = Math.atan2(h[1] - h2[1], h[0] - h2[0]);
      c.save(); c.translate(h[0], h[1]); c.rotate(ang * .5);
      if (flick && open < .3) { const fl = .06 + .02 * Math.sin(t * 40); c.beginPath(); c.moveTo(.05, .012); c.lineTo(.05 + fl, .014); c.lineTo(.05 + fl + .018, .002); c.moveTo(.05 + fl, .014); c.lineTo(.05 + fl + .018, .026); c.lineWidth = .006; c.strokeStyle = '#d33a3a'; c.stroke(); }
      if (open > .05) { c.save(); c.translate(-.01, .012); c.rotate(.5 * open); egg(c, .03, .006, .035, .02, .006, .01); fs(c, base, lw); c.restore(); c.beginPath(); c.moveTo(-.01, .012); c.lineTo(.06, .008); c.lineTo(...rotP([.06, .016], [-.01, .012], .5 * open)); c.closePath(); fs(c, '#7a2a35', lw * .8); if (open > .5) for (const x of [.035, .05]) { c.beginPath(); c.moveTo(x, .01); c.lineTo(x + .004, .022); c.lineTo(x + .008, .01); c.fillStyle = '#fff'; c.fill(); } }
      egg(c, .012, 0, .055, .035, .03, .02); fs(c, base, lw);
      mata(c, .02, -.01, .013, A, { fwd: .4, lid: base, uri: A.f.mata ?? (g === 'tuklaw' && strike > .3 ? 'galit' : undefined) });
      ell(c, .058, -.008, .003, .002); c.fillStyle = INK; c.fill();
      if (open <= .05) { c.beginPath(); c.moveTo(.064, .008); c.quadraticCurveTo(.03, .018, -.005, .01); c.lineWidth = lw * .8; c.strokeStyle = INK; c.stroke(); }
      c.restore();
    },
  };
};
function ahasFront(c, A, S) {
  const { base, belly, mark, flick, open, strike } = S, lw = A.lw, t = A.t;
  // coils stacked on the ground
  for (const [y, w, h] of [[-.05, .32, .06], [-.11, .26, .055], [-.165, .19, .05]]) { ell(c, 0, y, w, h); fs(c, base, lw); c.save(); ell(c, 0, y, w, h); c.clip(); ell(c, 0, y + h * .8, w * .9, h * .4); c.fillStyle = shade(base, -.15); c.fill(); for (let i = -3; i <= 3; i++) { ell(c, i * w * .26, y - h * .2, .012, .008); c.fillStyle = mark; c.fill(); } c.restore(); ell(c, 0, y, w, h); fs(c, null, lw); }
  // the neck rising from the middle, swaying
  const sway = .03 * Math.sin(t * 1.3 + A.seed), up = .36 - strike * .05;
  const pts = bez([0, -.17], [-.06 + sway, -.25], [.06 + sway, -.3], [sway * 1.5, -up], 14);
  taper(c, pts, .06, .05); fs(c, base, lw);
  c.save(); taper(c, pts, .06, .05); c.clip(); for (const p of pts) { ell(c, p[0], p[1], .012, .01); c.fillStyle = belly; c.fill(); } c.restore();
  const h = pts[pts.length - 1], hs = 1 + strike * .35;
  c.save(); c.translate(h[0], h[1] - .02); c.scale(hs, hs);
  if (flick && open < .3) { c.beginPath(); c.moveTo(0, .035); c.lineTo(0, .07); c.lineTo(-.01, .085); c.moveTo(0, .07); c.lineTo(.01, .085); c.lineWidth = .006; c.strokeStyle = '#d33a3a'; c.stroke(); }
  egg(c, 0, 0, .042, .042, .03, .038); fs(c, base, lw);
  for (const sd of [-1, 1]) mata(c, sd * .022, -.005, .013, A, { lid: base });
  if (open > .05) bibigBukas(c, 0, .018, .02, open, lw, 0);
  else for (const sd of [-1, 1]) { ell(c, sd * .006, .018, .0025, .002); c.fillStyle = INK; c.fill(); }
  c.restore();
}

// --- paniki: a bat. Front view (the main one): wings spread, flapping (gawa 'lipad', default); side view in
//     profile; gawa 'bitin': hanging upside down from its feet (the origin is the grip point). mata 'pula' for horror.
DEF.paniki = o => {
  const base = o.kulay ?? '#3b3242', wingC = shade(base, .12), mem = o.lamad ?? '#5a4a5e';
  const S = 1;
  return {
    box: [.36, -.2, .3], blob: false, lw: .004, H: 0, rate: 1, gawa0: 'lipad', hakbang: { lakad: 0, takbo: 0 }, maxTilt: .9,
    draw(c, A) {
      const t = A.t, g = A.gawa, lw = A.lw;
      const v = A.s.yugto ?? (t * (o.flapRate ?? 5.5) * TAU + A.seed), fl = Math.sin(v);
      const { open } = bibigOf(A, g === 'tili' || g === 'sigaw' ? .6 + .4 * Math.sin(t * 9) : 0);
      const ears = (y) => { for (const sd of [-1, 1]) { c.save(); c.translate(sd * .018, y - .02); c.rotate(sd * .35); earShape(c, 'tulis', .05, 1.1); fs(c, base, lw); earInner(c, 'tulis', .05, 1.1); c.fillStyle = '#c98a96'; c.fill(); c.restore(); } };
      const face = (y) => {
        ears(y); ell(c, 0, y, .034, .03); fs(c, base, lw);
        for (const sd of [-1, 1]) mata(c, sd * .014, y - .004, .0095, A, { lid: base, uri: A.f.mata ?? o.mata });
        if (open > .05) bibigBukas(c, 0, y + .012, .009, open, lw, 0);
        else { c.beginPath(); c.moveTo(-.008, y + .013); c.quadraticCurveTo(0, y + .018, .008, y + .013); c.lineWidth = lw * .8; c.strokeStyle = INK; c.stroke(); }
        for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * .004, y + .015); c.lineTo(sd * .005, y + .023); c.lineTo(sd * .007, y + .015); c.closePath(); fs(c, '#ffffff', lw * .5); }
      };
      if (g === 'bitin') {     // hanging from the grip point, wings wrapped like a cloak
        const sw = .05 * Math.sin(t * 1.2 + A.seed);
        c.save(); c.rotate(sw);
        for (const sd of [-1, 1]) line(c, [[sd * .008, 0], [sd * .01, .03]], .004, INK);
        egg(c, 0, .1, .05, .05, .07, .05); fs(c, mem, lw);
        c.strokeStyle = 'rgba(20,10,25,.5)'; c.lineWidth = lw * .7; for (const x of [-.025, 0, .025]) { c.beginPath(); c.moveTo(x * .5, .035); c.lineTo(x, .14); c.stroke(); }
        c.save(); c.translate(0, .175); c.rotate(PI); face(0); c.restore();
        c.restore(); return;
      }
      if (A.side) {        // profile: body, head, wings flapping (foreshortened like a bird's)
        const rot = lerp(-2.3, -.35, (fl + 1) / 2);     // the wing swings in the picture's plane
        const wing = (col, dx, da) => { c.save(); c.translate(dx, -.01); c.rotate(rot + da); batWing(c, A, .3 * S, col, mem, 1); c.restore(); };
        wing(shade(wingC, -.25), -.01, .25);
        egg(c, 0, 0, .04, .05, .025, .028); fs(c, base, lw);
        c.save(); c.translate(.05, -.012); c.rotate(.1);
        for (const dx of [-.008, .004]) { c.save(); c.translate(dx, -.022); c.rotate(-.25); earShape(c, 'tulis', .05, 1.1); fs(c, dx < 0 ? shade(base, -.2) : base, lw); c.restore(); }
        egg(c, .005, 0, .035, .022, .022, .022); fs(c, base, lw);
        mata(c, .012, -.006, .009, A, { fwd: .4, lid: base, uri: A.f.mata ?? o.mata });
        c.beginPath(); c.moveTo(.036, .008); c.lineTo(.018, .012); c.lineWidth = lw * .8; c.strokeStyle = INK; c.stroke();
        c.restore();
        wing(wingC, 0, 0);
        return;
      }
      // front: two wings spread and flapping
      for (const sd of [-1, 1]) { c.save(); c.translate(sd * .025, -.01); c.rotate(sd * (PI / 2 - fl * .55)); c.scale(sd, 1); batWing(c, A, .3 * S, wingC, mem, 1 - Math.max(0, fl) * .25); c.restore(); }
      for (const sd of [-1, 1]) line(c, [[sd * .012, .03], [sd * .016, .055]], .005, INK);
      egg(c, 0, .005, .028, .028, .035, .035); fs(c, base, lw);
      c.save(); egg(c, 0, .005, .028, .028, .035, .035); c.clip(); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = lw * .6; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-.02 + i * .01, -.02); c.lineTo(-.024 + i * .01, .03); c.stroke(); } c.restore();
      face(-.045);
    },
  };
};
// a bat wing from the shoulder pointing up (-y): an arm, four fingers fanning out, the membrane scalloped between
function batWing(c, A, L, col, mem, fold = 1) {
  const lw = A.lw, wrist = [L * .12, -L * .42 * fold];
  const tips = [[L * .3, -L * .98], [L * .05, -L * 1.0 * fold], [-L * .22, -L * .82 * fold], [-L * .42, -L * .5 * fold]];
  c.beginPath(); c.moveTo(0, .01);
  c.lineTo(wrist[0], wrist[1]); c.lineTo(tips[0][0], tips[0][1]);
  for (let i = 1; i < tips.length; i++) { const a = tips[i - 1], b = tips[i]; c.quadraticCurveTo((a[0] + b[0]) / 2 - L * .02, (a[1] + b[1]) / 2 + L * .14, b[0], b[1]); }
  c.quadraticCurveTo(-L * .3, -L * .15, -L * .05, .025); c.closePath();
  fs(c, mem, lw);
  for (const tp of tips) line(c, [wrist, tp], lw * 1.1, col);
  line(c, [[0, 0], wrist], lw * 2.2, col);
  ell(c, wrist[0], wrist[1], L * .025, L * .025); fs(c, col);
}

// ============================================================================================================
// MANY AT ONCE: sprite groups (no per-animal canvas, cheap): a flock in the sky, a swarm of bats, a school of fish
// ============================================================================================================
const SPRITE_FRAMES = 8;
const FRAME_CACHE = new Map();
// a strip of flap frames drawn once: uri 'ibon' (a dark bird seen from below), 'tagak' (a white egret), 'paniki', 'isda'
function frameStrip(uri, kulay) {
  const key = uri + kulay;
  if (FRAME_CACHE.has(key)) return FRAME_CACHE.get(key);
  const S = 128, N = SPRITE_FRAMES, cv = document.createElement('canvas'); cv.width = S * N; cv.height = S;
  const c = cv.getContext('2d'); c.lineJoin = 'round'; c.lineCap = 'round';
  for (let i = 0; i < N; i++) {
    const f = Math.sin(i / N * TAU);       // 1 wings up .. -1 down
    c.save(); c.translate(i * S + S / 2, S / 2); c.scale(S, S);
    if (uri === 'isda') {                  // a little fish side-on, the tail sweeping
      const sw = f;
      c.save(); c.translate(-.2, 0); c.scale(1 - .4 * Math.abs(sw), 1); c.beginPath(); c.moveTo(0, 0); c.lineTo(-.2, -.12); c.lineTo(-.16, 0); c.lineTo(-.2, .12); c.closePath(); c.fillStyle = shade(kulay, -.15); c.fill(); c.lineWidth = .025; c.strokeStyle = INK; c.stroke(); c.restore();
      egg(c, .02, 0, .26, .22, .085, .075); c.fillStyle = kulay; c.fill(); c.save(); c.clip(); c.fillStyle = shade(kulay, -.35); c.fillRect(-.3, -.12, .6, .07); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-.3, .0, .6, .025); c.restore(); egg(c, .02, 0, .26, .22, .085, .075); c.lineWidth = .025; c.strokeStyle = INK; c.stroke();
      ell(c, .17, -.015, .03, .03); c.fillStyle = '#fff'; c.fill(); c.lineWidth = .014; c.stroke(); ell(c, .178, -.015, .015, .015); c.fillStyle = INK; c.fill();
    } else if (uri === 'paniki') {         // a bat: pointed scalloped wings, a body and two ears
      const y = -f * .22;
      c.beginPath(); c.moveTo(0, -.02);
      for (const sd of [1, -1]) {
        c.lineTo(sd * .14, y * .5 - .06); c.lineTo(sd * .44, y - .05);
        c.quadraticCurveTo(sd * .38, y + .08, sd * .3, y + .06); c.quadraticCurveTo(sd * .25, y * .5 + .1, sd * .17, y * .5 + .09); c.quadraticCurveTo(sd * .12, .12, 0, .06);
        if (sd > 0) c.moveTo(0, -.02);
      }
      c.fillStyle = kulay; c.fill();
      ell(c, 0, .01, .05, .07); c.fill();
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * .015, -.05); c.lineTo(sd * .04, -.11); c.lineTo(sd * .045, -.04); c.fill(); }
    } else {                               // a bird seen from below: the gull-wing "m" shape
      const white = uri === 'tagak', y = -f * .2;
      c.beginPath(); c.moveTo(0, .02);
      c.quadraticCurveTo(.12, y * .6 - .06, .22, y * .7 - .04); c.quadraticCurveTo(.34, y - .02, .46, y + .04);
      c.quadraticCurveTo(.32, y * .9 + .06, .2, y * .6 + .05); c.quadraticCurveTo(.1, y * .4 + .07, 0, .07);
      c.quadraticCurveTo(-.1, y * .4 + .07, -.2, y * .6 + .05); c.quadraticCurveTo(-.32, y * .9 + .06, -.46, y + .04);
      c.quadraticCurveTo(-.34, y - .02, -.22, y * .7 - .04); c.quadraticCurveTo(-.12, y * .6 - .06, 0, .02);
      c.closePath(); c.fillStyle = kulay; c.fill();
      if (white) { c.lineWidth = .025; c.strokeStyle = INK; c.stroke(); }
      ell(c, 0, .05, .045, .085); c.fillStyle = kulay; c.fill(); if (white) { c.lineWidth = .025; c.strokeStyle = INK; c.stroke(); }
      if (white) { c.beginPath(); c.moveTo(0, -.03); c.lineTo(0, -.12); c.lineWidth = .03; c.strokeStyle = '#e6b23a'; c.stroke(); }
    }
    c.restore();
  }
  const mats = [];
  for (let i = 0; i < N; i++) {
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(1 / N, 1); tx.offset.set(i / N, 0);
    mats.push(new THREE.SpriteMaterial({ map: tx, transparent: true, alphaTest: .3, depthWrite: false, fog: true }));
  }
  FRAME_CACHE.set(key, mats);
  return mats;
}
// kawan({ n, uri, kulay, laki, lapad, taas, lalim, hugis, galaw, seed, flap }): a flock flying across the sky.
//   uri 'ibon' (dark birds, default) | 'tagak' (white egrets with an outline) | 'paniki' (a swarm of bats: erratic)
//   laki: one bird's wingspan in metres (default .5); lapad/taas/lalim: how far the flock spreads (x, y, z);
//   hugis 'V' (a V formation pointing +x) | 'ulap' (a loose cloud, default); galaw [vx, vy, vz] m/s to drift by itself.
//   group.userData.update(t, camera?): flaps and drifts; the group flies toward +x (rotate the group to aim it).
export function kawan(o = {}) {
  const uri = o.uri ?? 'ibon', n = o.n ?? (uri === 'paniki' ? 40 : 24), kulay = o.kulay ?? (uri === 'tagak' ? '#f6f3ec' : uri === 'paniki' ? '#1d1622' : '#2a2130');
  const mats = frameStrip(uri, kulay), G = new THREE.Group(), r = rnd(o.seed ?? 5);
  const W = o.lapad ?? 10, Hh = o.taas ?? 3, D = o.lalim ?? 4, size = o.laki ?? .5, bats = uri === 'paniki';
  const birds = [];
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(mats[0]); sp.userData.noInk = true; sp.renderOrder = 2;
    let p;
    if (o.hugis === 'V') { const k = Math.ceil(i / 2), sd = i % 2 ? 1 : -1; p = [-k * W / n * 1.6, k * Hh / n * .3 * (r() - .5), sd * k * D / n * 2]; }
    else p = [(r() - .5) * W, (r() - .5) * Hh, (r() - .5) * D];
    const s = size * (.8 + r() * .4);
    sp.scale.set(s, s, 1);
    birds.push({ sp, p, ph: r() * TAU, rate: (o.flap ?? (bats ? 7 : 3.2)) * (.85 + r() * .3), s, wob: r() * 10 });
    G.add(sp);
  }
  G.userData.update = (t, camera) => {
    for (const b of birds) {
      const fr = Math.floor(((t * b.rate + b.ph / TAU) % 1 + 1) % 1 * SPRITE_FRAMES) % SPRITE_FRAMES;
      b.sp.material = mats[fr];
      const j = bats ? .6 : .12;
      b.sp.position.set(b.p[0] + Math.sin(t * (bats ? 2.3 : .7) + b.wob) * j * W * .05, b.p[1] + Math.sin(t * (bats ? 3.1 : 1.1) + b.wob * 2) * j * .5 + (bats ? 0 : Math.sin(t * b.rate * TAU + b.ph) * .03), b.p[2] + Math.cos(t * (bats ? 1.9 : .6) + b.wob) * j * .6);
    }
    if (o.galaw) for (const b of birds) b.sp.position.add(V(o.galaw[0] * t, o.galaw[1] * t, o.galaw[2] * t));
  };
  G.userData.update(0);
  return G;
}
export const panikian = (o = {}) => kawan({ ...o, uri: 'paniki' });
// paaralan({ n, kulay, laki, lapad, taas, lalim, ikot, bilis, seed }): a school of small fish (sprites seen side-on).
//   ikot: true (default) they mill round the group's centre in a ring; false they all swim toward +x of the group.
//   group.userData.update(t, camera): moves them and turns each to face the way it swims on screen (pass the camera).
export function paaralan(o = {}) {
  const n = o.n ?? 30, kulay = o.kulay ?? '#b9c6cf', mats = frameStrip('isda', kulay), G = new THREE.Group(), r = rnd(o.seed ?? 9);
  const W = o.lapad ?? 3, Hh = o.taas ?? 1, D = o.lalim ?? 2, size = o.laki ?? .22, ring = o.ikot ?? true, sp0 = o.bilis ?? .5;
  const fish = [];
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(mats[0]); sp.userData.noInk = true;
    const s = size * (.75 + r() * .5); sp.scale.set(s, s, 1);
    fish.push({ sp, rad: W * .25 + r() * W * .25, y: (r() - .5) * Hh, z: (r() - .5) * D, a0: r() * TAU, ph: r() * TAU, s, x: (r() - .5) * W, sp2: sp0 * (.85 + r() * .3) });
    G.add(sp);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _r = new THREE.Vector3();
  G.userData.update = (t, camera) => {
    G.updateMatrixWorld();
    if (camera) _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
    for (const f of fish) {
      const fr = Math.floor(((t * 3 + f.ph / TAU) % 1 + 1) % 1 * SPRITE_FRAMES) % SPRITE_FRAMES; f.sp.material = mats[fr];
      let dir;
      if (ring) { const a = f.a0 + t * f.sp2 / f.rad; f.sp.position.set(Math.cos(a) * f.rad, f.y + .05 * Math.sin(t * 1.3 + f.ph), Math.sin(a) * f.rad * D / W + f.z * .3); dir = _a.set(-Math.sin(a), 0, Math.cos(a) * D / W); }
      else { const x = ((f.x + t * f.sp2) % W + W * 1.5) % W - W / 2; f.sp.position.set(x, f.y + .05 * Math.sin(t * 1.3 + f.ph), f.z); dir = _a.set(1, 0, 0); }
      if (camera) { _b.copy(dir).transformDirection(G.matrixWorld); f.sp.scale.x = (_b.dot(_r) >= 0 ? 1 : -1) * f.s; }
    }
  };
  G.userData.update(0);
  return G;
}
function rnd(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// every kind hayop() knows
export const HAYOP = Object.keys(DEF);
