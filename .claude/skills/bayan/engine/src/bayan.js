// The 3D barangay: a street at any hour, houses with grilled windows and steel gates, a sari-sari store, electric posts
// with tangled wires and street lamps, motorcycles, tricycles, trees, a basketball ring. Units are metres; +Y is up.
//
//   const scene = bayanStage({ oras: 'gabi' });                 // 'araw' day, 'hapon' dusk, 'gabi' night
//   const B = barangay({ oras: 'gabi', seed: 4 }); scene.add(B.group);
//   B.anchors.tindahan.harap   // a Vector3 on the sidewalk in front of the store, and many more (see barangay())
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- random ----------
export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- canvas textures (cached) ----------
const TEX = new Map();
function ctex(key, w, h, draw, { srgb = true } = {}) {
  if (TEX.has(key)) return TEX.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  TEX.set(key, t); return t;
}
function grain(g, w, h, n, r, light = 'rgba(255,255,255,', dark = 'rgba(0,0,0,', a = .12) {
  for (let i = 0; i < n; i++) { g.fillStyle = (r() < .5 ? light : dark) + (a * (.4 + r() * .8)) + ')'; const s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); }
}
function blotches(g, w, h, n, r, col, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rmin + r() * (rmax - rmin);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
export const T = {
  aspalto: () => ctex('aspalto', 512, 512, (g, w, h) => {
    const r = rng(11); g.fillStyle = '#62656d'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 50, r, 'rgba(25,25,35,.22)', 30, 110); blotches(g, w, h, 30, r, 'rgba(150,150,160,.14)', 20, 80);
    grain(g, w, h, 14000, r, 'rgba(190,190,195,', 'rgba(15,15,20,', .3);
    g.strokeStyle = 'rgba(25,25,32,.6)'; g.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += (r() - .5) * 46; y += (r() - .5) * 46; g.lineTo(x, y); } g.stroke(); }
  }),
  semento: () => ctex('semento', 512, 512, (g, w, h) => {
    const r = rng(5); g.fillStyle = '#bdb8ad'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 40, r, 'rgba(90,80,70,.14)', 20, 90); blotches(g, w, h, 25, r, 'rgba(255,255,250,.12)', 20, 70);
    grain(g, w, h, 9000, r, 'rgba(255,255,255,', 'rgba(40,35,30,', .22);
    g.strokeStyle = 'rgba(60,55,50,.55)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
  }),
  pintura: () => ctex('pintura', 256, 512, (g, w, h) => {      // painted wall, v spans the wall's height
    const r = rng(7); g.fillStyle = '#f2efe8'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 30, r, 'rgba(120,110,100,.10)', 20, 70);
    grain(g, w, h, 5000, r, 'rgba(255,255,255,', 'rgba(60,50,40,', .12);
    for (let i = 0; i < 18; i++) { const x = r() * w, y = r() * h * .5, len = 40 + r() * 160; const gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(70,60,50,.16)'); gr.addColorStop(1, 'rgba(70,60,50,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 6, len); }
    const b = g.createLinearGradient(0, h * .8, 0, h); b.addColorStop(0, 'rgba(70,55,40,0)'); b.addColorStop(1, 'rgba(70,55,40,.42)'); g.fillStyle = b; g.fillRect(0, h * .8, w, h * .2);
  }),
  yero: () => ctex('yero', 256, 256, (g, w, h) => {           // corrugated roof sheet; ridges run along v
    const r = rng(3);
    for (let x = 0; x < w; x++) { const k = .72 + .28 * Math.sin(x / w * Math.PI * 2 * 8); const c = Math.round(255 * k); g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x, 0, 1, h); }
    blotches(g, w, h, 14, r, 'rgba(150,70,30,.35)', 8, 40); grain(g, w, h, 3000, r, undefined, undefined, .1);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, w, 3);
  }),
  kahoy: () => ctex('kahoy', 256, 256, (g, w, h) => {
    const r = rng(9); g.fillStyle = '#9a6b44'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(${60 + r() * 40},${35 + r() * 20},20,.25)`; g.fillRect(i * w / 4, 0, w / 4, h); g.fillStyle = 'rgba(40,20,10,.6)'; g.fillRect(i * w / 4, 0, 2, h); }
    g.strokeStyle = 'rgba(50,25,10,.22)'; for (let i = 0; i < 40; i++) { const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * .3, x - 6, h * .6, x + 3, h); g.stroke(); }
  }),
  rehas: (style = 'kulot') => ctex('rehas-' + style, 512, 512, (g, w, h) => {   // window grill, alpha cut-out
    g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
    g.lineWidth = 10;
    if (style === 'diamond') { for (let i = -4; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + h, h); g.moveTo(i * 64 + h, 0); g.lineTo(i * 64, h); g.stroke(); } }
    else if (style === 'bars') { for (let x = 64; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); }
    else {
      for (let x = 128; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      for (let x = 0; x < w; x += 128) for (let y = 0; y < h; y += 256) {
        g.beginPath(); g.arc(x + 64, y + 80, 34, Math.PI * .1, Math.PI * 1.6); g.stroke();
        g.beginPath(); g.arc(x + 64, y + 176, 34, Math.PI * 1.1, Math.PI * 2.6); g.stroke();
        g.beginPath(); g.moveTo(x + 64, y + 114); g.lineTo(x + 64, y + 142); g.stroke();
      }
    }
  }, { srgb: false }),
  produkto: (seed = 1) => ctex('produkto-' + seed, 512, 512, (g, w, h) => {    // shelves full of goods
    const r = rng(seed * 31); g.fillStyle = '#4a3326'; g.fillRect(0, 0, w, h);
    const COLS = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#f4f4f4', '#d81b60', '#00acc1', '#6d4c41'];
    const rows = 4, rh = h / rows;
    for (let i = 0; i < rows; i++) {
      const y0 = i * rh; let x = 6;
      while (x < w - 10) {
        const kind = r(), col = pick(r, COLS);
        if (kind < .4) { const bw = 26 + r() * 30, bh = rh * (.45 + r() * .35); g.fillStyle = col; g.fillRect(x, y0 + rh - 14 - bh, bw, bh); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x + 4, y0 + rh - 14 - bh * .7, bw - 8, bh * .25); x += bw + 3; }
        else if (kind < .75) { const bw = 16 + r() * 8, bh = rh * (.55 + r() * .3); g.fillStyle = col; g.beginPath(); g.roundRect(x, y0 + rh - 14 - bh, bw, bh, [8, 8, 2, 2]); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, y0 + rh - 10 - bh, 3, bh - 8); g.fillStyle = '#222'; g.fillRect(x + bw / 2 - 4, y0 + rh - 22 - bh, 8, 10); x += bw + 4; }
        else { const bw = 22, bh = 30; for (let k = 0; k < 2; k++) { g.fillStyle = col; g.fillRect(x, y0 + rh - 14 - bh * (k + 1), bw, bh - 2); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, y0 + rh - 14 - bh * (k + 1) + 8, bw, 6); } x += bw + 3; }
      }
      g.fillStyle = '#7a5537'; g.fillRect(0, y0 + rh - 14, w, 14); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y0 + rh - 2, w, 2);
    }
  }),
  sachet: () => ctex('sachet', 256, 512, (g, w, h) => {        // strips of sachets hanging in the store window
    const r = rng(17); g.clearRect(0, 0, w, h);
    const COLS = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#d81b60', '#00acc1'];
    for (let s = 0; s < 4; s++) {
      const x = 12 + s * 62, col = pick(r, COLS), n = 5 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) { g.fillStyle = col; g.beginPath(); g.roundRect(x, 10 + i * 58, 48, 54, 6); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x + 8, 24 + i * 58, 32, 12); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 60 + i * 58, 48, 3); }
    }
  }),
  tela: (col = '#c0504d', style = 'bulaklak') => ctex(`tela-${col}-${style}`, 256, 256, (g, w, h) => {
    const r = rng(2); g.fillStyle = col; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, 0, 6, h); }
    if (style === 'bulaklak') for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h; g.fillStyle = 'rgba(255,255,255,.45)'; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.257) * 6, y + Math.sin(a * 1.257) * 6, 5, 0, 7); g.fill(); } }
  }),
  rehilyas: () => ctex('rehilyas', 256, 256, (g, w, h) => {     // drain grate
    g.fillStyle = '#26272b'; g.fillRect(0, 0, w, h);
    for (let x = 10; x < w; x += 24) { g.fillStyle = '#5b5d63'; g.fillRect(x, 0, 12, h); }
    g.strokeStyle = '#3a3b40'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }),
  piko: () => ctex('piko', 512, 1024, (g, w, h) => {           // chalk hopscotch
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(245,245,240,.85)'; g.lineWidth = 10; g.lineCap = 'round';
    const box = (x, y, s) => { g.strokeRect(x, y, s, s); };
    const s = 150, cx = w / 2;
    box(cx - s / 2, h - 170, s); box(cx - s / 2, h - 170 - s, s); box(cx - s, h - 170 - 2 * s, s); box(cx, h - 170 - 2 * s, s); box(cx - s / 2, h - 170 - 3 * s, s); box(cx - s, h - 170 - 4 * s, s); box(cx, h - 170 - 4 * s, s);
    g.beginPath(); g.arc(cx, h - 170 - 4 * s, s * .75, Math.PI, 0); g.stroke();
    g.fillStyle = 'rgba(245,245,240,.85)'; g.font = '900 70px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [[cx, h - 95], [cx, h - 95 - s], [cx - s / 2, h - 95 - 2 * s], [cx + s / 2, h - 95 - 2 * s], [cx, h - 95 - 3 * s], [cx - s / 2, h - 95 - 4 * s], [cx + s / 2, h - 95 - 4 * s]].forEach(([x, y], i) => g.fillText(String(i + 1), x, y));
  }),
  karatula: (text, bg = '#f6d33c', ink = '#b3261e') => ctex(`karatula-${text}-${bg}-${ink}`, 1024, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const r = rng(text.length); blotches(g, w, h, 10, r, 'rgba(90,60,20,.12)', 30, 120);
    g.strokeStyle = ink; g.lineWidth = 14; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n'); let size = Math.min(150 / lines.length, (w - 80) / Math.max(...lines.map(l => l.length)) * 1.75);
    g.font = `900 ${size}px Cap, sans-serif`;
    const mw = Math.max(...lines.map(l => g.measureText(l).width));      // the guess above overflows on wide capitals
    if (mw > w - 80) { size *= (w - 80) / mw; g.font = `900 ${size}px Cap, sans-serif`; }
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05 + 4));
  }),
  plaka: (text) => ctex('plaka-' + text, 256, 128, (g, w, h) => { g.fillStyle = '#f3f3ef'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b2a6b'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#1b2a6b'; g.font = '900 64px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); }),
  glow: () => ctex('glow', 128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
  sinag: () => ctex('sinag', 64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.5, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { srgb: false }),
  lupa: () => ctex('lupa', 512, 512, (g, w, h) => { const r = rng(21); g.fillStyle = '#6f6a4f'; g.fillRect(0, 0, w, h); blotches(g, w, h, 60, r, 'rgba(70,110,50,.35)', 20, 90); blotches(g, w, h, 30, r, 'rgba(120,90,60,.3)', 20, 70); grain(g, w, h, 12000, r, 'rgba(200,210,160,', 'rgba(30,30,20,', .25); }),
};

// ---------- materials and geometry helpers ----------
const MATS = new Map();
export function mat(key, make) { if (!MATS.has(key)) MATS.set(key, make()); return MATS.get(key); }
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .88, metalness: 0, ...o });
const pinturaMat = col => mat('pintura-' + col, () => std(col, { map: T.pintura() }));
const KUL = {
  pader: ['#f2d16b', '#9fd3c7', '#f4a6a0', '#b9d98a', '#f6efe0', '#a9c6ea', '#e9b872', '#d8b4e2', '#f0e1c6', '#8fc1a9'],
  trim: ['#f6f1e6', '#e9e2d0', '#fffaf0'],
  gate: ['#a8322c', '#2f6b4a', '#2a4f7a', '#3b3b40', '#7a2f5a', '#d6d2c6'],
  bubong: ['#9aa3a9', '#b04a3a', '#2f6d8f', '#4f7d4a', '#a7a59d'],
};
export const KULAY = KUL;
// a box whose UVs are in metres / tile, so textures keep their scale on any size (v spans the height when vSpan)
export function boxGeo(w, h, d, tile = 1, vSpan = false) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; const side = f !== 2 && f !== 3;
    uv.setXY(k, uv.getX(k) * dims[f][0] / tile, side && vSpan ? uv.getY(k) : uv.getY(k) * dims[f][1] / tile);
  }
  return g;
}
export function mesh(geo, m, cast = true, receive = true) { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = receive; return o; }
export function box(w, h, d, m, x = 0, y = 0, z = 0, o = {}) { const b = mesh(o.rounded ? new RoundedBoxGeometry(w, h, d, 3, o.rounded) : boxGeo(w, h, d, o.tile ?? 1, o.vSpan), m, o.cast ?? true, o.receive ?? true); b.position.set(x, y, z); return b; }
// a thin cylinder between two points
export function rod(a, b, r, m, seg = 8) {
  const d = b.clone().sub(a), len = d.length();
  const o = mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o;
}
// a wall (in the XY plane, front at z = 0, back at -thick) with rectangular holes [x, y, w, h]; UVs in metres
function wallWithHoles(w, h, holes, thick, m, tile = 2) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const [x, y, hw, hh] of holes) { const p = new THREE.Path(); p.moveTo(x - hw / 2, y); p.lineTo(x + hw / 2, y); p.lineTo(x + hw / 2, y + hh); p.lineTo(x - hw / 2, y + hh); p.closePath(); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -thick);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    uv.setXY(i, (nx > .5 ? z : x) / tile, ny > .5 ? z / tile : y / h);
  }
  return mesh(g, m);
}
function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1); return s;
}
export { glowSprite };

// ---------- a window: frame, sill, grill, curtains, and the room light behind it ----------
// placed with its centre at (x, y) on a facade whose front is z = 0; cavity = how deep the room behind it is
function bintana(group, x, y, w, h, o) {
  const trim = mat('trim-' + o.trim, () => std(o.trim, { roughness: .7 }));
  const f = .07;
  group.add(box(w + f * 2, f, .1, trim, x, y + h / 2 + f / 2, .03), box(w + f * 2, f, .1, trim, x, y - h / 2 - f / 2, .03));
  group.add(box(f, h, .1, trim, x - w / 2 - f / 2, y, .03), box(f, h, .1, trim, x + w / 2 + f / 2, y, .03));
  group.add(box(w + .3, .07, .2, trim, x, y - h / 2 - f - .03, .07));     // sill
  if (o.rehas !== false) {
    const gm = mat('rehas-' + o.rehas + o.gate, () => std(o.gate, { alphaMap: T.rehas(o.rehas || 'kulot'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }));
    const gp = mesh(new THREE.PlaneGeometry(w, h), gm); gp.position.set(x, y, .06); group.add(gp);
  }
  // jalousie slats or curtains just behind the opening
  if (o.jalousie) {
    const gl = mat('salamin', () => std(0x9fb8c8, { transparent: true, opacity: .45, roughness: .1, metalness: .2 }));
    for (let k = 0; k < 6; k++) { const s = box(w - .04, .02, h / 6.5, gl, x, y - h / 2 + (k + .5) * h / 6, -o.thick - .05); s.rotation.x = -.5; s.castShadow = false; group.add(s); }
  }
  if (o.kurtina) {
    const cm = mat('kurtina-' + o.kurtina, () => std(0xffffff, { map: T.tela(o.kurtina), side: THREE.DoubleSide }));
    for (const sx of [-1, 1]) { const c = mesh(new THREE.PlaneGeometry(w * .34, h), cm, false); c.position.set(x + sx * w * .33, y, -o.thick - .12); group.add(c); }
  }
  // the room light: a warm panel at the back of the room (lit) or a dark one (none for a window seen from inside)
  if (o.walangLikod) return;
  const lit = o.ilaw ?? 0;
  const lm = mat('ilaw-' + lit.toFixed(2), () => std(0x3a2a26, { emissive: 0xffb15c, emissiveIntensity: lit * 1.6, roughness: 1 }));
  const back = mesh(new THREE.PlaneGeometry(w + .9, h + .7), lm, false); back.position.set(x, y + .05, -o.thick - o.cavity + .02); group.add(back);
}

// ---------- house ----------
// bahay({ w, d, floors, kulay, kulay2, trim, gate, bubong: 'yero' | 'patag', bakod, bakuran, ilaw, seed, tindahan })
// The front faces +Z; the origin is the front of the property at ground level (the fence line if it has a fence).
// userData.anchors: pinto (outside the front door), gate (outside the gate), bintana[] ({ pos: where someone inside
// stands to look out, center: the window's middle, floor: 0 | 1 }), harap (the sidewalk in front), and for a store:
// tindera (behind the counter), bangko (the bench seat), karatula (the sign's middle).
export function bahay(o = {}) {
  const r = rng(o.seed ?? 1);
  const w = o.w ?? 6.5, d = o.d ?? 7, floors = o.floors ?? 2;
  const h1 = 3.0, h2 = 2.8, thick = .15;
  const c1 = o.kulay ?? pick(r, KUL.pader), c2 = o.kulay2 ?? (r() < .5 ? c1 : pick(r, KUL.pader));
  const trim = o.trim ?? pick(r, KUL.trim), gateC = o.gate ?? pick(r, KUL.gate);
  const roofC = o.kulayBubong ?? pick(r, KUL.bubong);
  const store = o.tindahan;
  const yard = o.bakod ? (o.bakuran ?? 2.2) : 0;
  const lights = o.ilaw ?? 0;            // 0..1: how many windows have the light on (at night)
  const G = new THREE.Group(); const A = { bintana: [] };
  const H = new THREE.Group(); H.position.z = -yard; G.add(H);   // the house itself, behind the yard
  const wallM = c => pinturaMat(c);
  const trimM = mat('trim-' + trim, () => std(trim, { roughness: .7 }));
  const inner = mat('loob', () => std(0x2c2220, { roughness: 1 }));
  const winOpts = (lit) => ({ trim, gate: gateC, rehas: pick(r, ['kulot', 'kulot', 'diamond', 'bars']), kurtina: r() < .7 ? pick(r, ['#c0504d', '#4f81bd', '#9bbb59', '#e0a64d', '#8064a2']) : null, jalousie: r() < .4, thick, ilaw: lit });

  // ground floor: a door and windows, or the store opening
  const cav1 = store ? 1.8 : .8;
  const doorW = 1.0, doorH = 2.2, doorX = store ? w / 2 - .9 : -w / 2 + 1.1 + r() * .4;
  const holes1 = [[doorX, 0, doorW, doorH]], wins1 = [];
  if (store) { const sw = Math.min(3.2, w - 2.6); const sx = doorX - doorW / 2 - .5 - sw / 2; holes1.push([sx, .95, sw, 1.35]); A.storeX = sx; A.storeW = sw; }
  else {
    const a = doorX + doorW / 2 + .4, b = w / 2 - .3, n = b - a > 3.6 ? 2 : 1, ww = Math.min(1.4, (b - a) / n - .4);
    for (let i = 0; i < n; i++) { const x = a + (i + .5) * (b - a) / n; if (ww > .6) { holes1.push([x, 1.0, ww, 1.25]); wins1.push([x, 1.0 + .625, ww, 1.25]); } }
  }
  H.add(wallWithHoles(w, h1, holes1, thick, wallM(c1)));
  // the body behind the facade: sides and back painted, its front (seen through the windows) the room's dark back
  const body1 = mesh(boxGeo(w, h1, d - thick - cav1, 2, true), [wallM(c1), wallM(c1), inner, inner, inner, wallM(c1)]);
  body1.position.set(0, h1 / 2, -thick - cav1 - (d - thick - cav1) / 2); H.add(body1);
  for (const sx of [-1, 1]) H.add(box(.12, h1, cav1, wallM(c1), sx * (w / 2 - .06), h1 / 2, -thick - cav1 / 2, { vSpan: true, tile: 2 }));
  H.add(box(w, .05, cav1, inner, 0, .02, -thick - cav1 / 2));
  for (const [x, y, ww, hh] of wins1) {
    const lit = r() < lights ? .6 + r() * .4 : 0;
    bintana(H, x, y, ww, hh, { ...winOpts(lit), cavity: cav1 });
    A.bintana.push({ pos: V(x, 0, -yard - thick - cav1 * .55), center: V(x, y, -yard), floor: 0, lit });
  }
  // door: a wooden panel inside the hole, hinged at its left edge (userData.door.rotation.y opens it)
  const doorM = mat('pinto-' + (o.pinto ?? 'kahoy'), () => std(o.pinto ?? 0xffffff, { map: T.kahoy(), roughness: .75 }));
  const hinge = new THREE.Group(); hinge.position.set(doorX - doorW / 2, 0, -thick + .04); H.add(hinge);
  const door = box(doorW - .02, doorH - .02, .05, doorM, doorW / 2, doorH / 2, 0); hinge.add(door);
  const knob = mesh(new THREE.SphereGeometry(.035, 10, 8), mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 })));
  knob.position.set(doorW - .12, 1.0, .05); hinge.add(knob);
  H.add(box(doorW + .16, .08, .12, trimM, doorX, doorH + .04, .03));
  G.userData.door = hinge;
  A.pinto = V(doorX, 0, -yard + .5);
  // the doorstep and a light over the door
  H.add(box(doorW + .5, .12, .45, mat('semento-m', () => std(0xb9b4a9, { map: T.semento() })), doorX, .06, .2));

  // the store: counter, shelves, sachets, a bulb, the sign and an awning
  if (store) {
    const sx = A.storeX, sw = A.storeW;
    const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
    H.add(box(sw + .3, .07, .5, wood, sx, .95, -.05));                    // the counter ledge
    const gm = mat('rehas-bars' + gateC, () => std(gateC, { alphaMap: T.rehas('bars'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }));
    const gp = mesh(new THREE.PlaneGeometry(sw, 1.35), gm); gp.position.set(sx, .95 + .675, .06); H.add(gp);
    const shelves = mesh(new THREE.PlaneGeometry(sw + .6, 2.0), mat('produkto-m', () => std(0xffffff, { map: T.produkto(o.seed ?? 1), roughness: .7, emissive: 0xffffff, emissiveMap: T.produkto(o.seed ?? 1), emissiveIntensity: .08 })), false);
    shelves.position.set(sx, 1.25, -thick - cav1 + .04); H.add(shelves);
    const sm = mat('sachet-m', () => std(0xffffff, { map: T.sachet(), transparent: true, alphaTest: .3, side: THREE.DoubleSide }));
    const sa = mesh(new THREE.PlaneGeometry(.55, 1.1), sm, false); sa.position.set(sx - sw / 2 + .45, 1.72, -.25); H.add(sa);
    const sb = sa.clone(); sb.position.x = sx + sw / 2 - .4; H.add(sb);
    const bulb = mesh(new THREE.SphereGeometry(.07, 12, 10), mat('bulb', () => std(0xffffff, { emissive: 0xfff0c8, emissiveIntensity: 4 })), false);
    bulb.position.set(sx, 2.55, -thick - cav1 * .5); H.add(bulb);
    const pl = new THREE.PointLight(0xffc27a, o.lakasTindahan ?? 6, 6, 1.6); pl.position.copy(bulb.position).add(V(0, -.15, .2)); H.add(pl);
    G.userData.storeLight = pl;
    const signText = typeof store === 'string' ? store : (store.karatula ?? 'SARI-SARI STORE');
    const sign = mesh(new THREE.PlaneGeometry(sw + .8, (sw + .8) / 4), mat('kar-' + signText, () => std(0xffffff, { map: T.karatula(signText, store.bg, store.ink), roughness: .8, emissive: 0xffffff, emissiveMap: T.karatula(signText, store.bg, store.ink), emissiveIntensity: .12 })));
    sign.position.set(sx, h1 - .32, .05); H.add(sign);
    // awning of corrugated sheet on two thin posts
    const aw = box(sw + 1.2, .03, 1.3, mat('yero-aw', () => std(0x9aa3a9, { map: T.yero(), metalness: .35, roughness: .55 })), sx, h1 - .72, .62, { tile: 1.5 });
    aw.rotation.x = .22; H.add(aw);
    A.tindera = V(sx, 0, -yard - thick - .75);
    A.storeCenter = V(sx, 1.6, -yard);
    A.karatula = V(sx, h1 - .32, -yard + .05);
  }
  // the slab between floors, sticking out a little
  const oh = floors > 1 ? .5 : 0;
  H.add(box(w + .14, .2, d + oh + .1, trimM, 0, h1 + .1, -d / 2 + oh / 2));
  let top = h1 + .2;
  if (floors > 1) {
    const cav2 = .8; const U = new THREE.Group(); U.position.set(0, top, oh); H.add(U);
    const n = w > 7 ? 3 : 2; const holes2 = [];
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * w / n; holes2.push([x, .95, 1.3, 1.35]); }
    U.add(wallWithHoles(w, h2, holes2, thick, wallM(c2)));
    const body2 = mesh(boxGeo(w, h2, d + oh - thick - cav2, 2, true), [wallM(c2), wallM(c2), inner, inner, inner, wallM(c2)]);
    body2.position.set(0, h2 / 2, -thick - cav2 - (d + oh - thick - cav2) / 2); U.add(body2);
    for (const sx of [-1, 1]) U.add(box(.12, h2, cav2, wallM(c2), sx * (w / 2 - .06), h2 / 2, -thick - cav2 / 2, { vSpan: true, tile: 2 }));
    U.add(box(w, .05, cav2, inner, 0, .02, -thick - cav2 / 2));
    for (const [x, y, ww, hh] of holes2) {
      const lit = r() < lights ? .6 + r() * .4 : 0;
      bintana(U, x, y + hh / 2, ww, hh, { ...winOpts(lit), cavity: cav2 });
      A.bintana.push({ pos: V(x, top, -yard + oh - thick - cav2 * .55), center: V(x, top + y + hh / 2, -yard + oh), floor: 1, lit });
    }
    if (r() < .6) { const ac = box(.7, .45, .5, mat('aircon', () => std(0xe9e8e2, { roughness: .5 })), holes2[n - 1][0], .5, .25); U.add(ac); }
    top += h2;
  }
  // roof
  const style = o.bubong ?? (r() < .65 ? 'yero' : 'patag');
  const front = floors > 1 ? oh : 0;
  if (style === 'yero') {
    const pitch = .32, ov = .45, run = (d + front) / 2 + ov, span = run / Math.cos(pitch);
    const rm = mat('yero-' + roofC, () => std(roofC, { map: T.yero(), metalness: .35, roughness: .55 }));
    const midZ = (front - d) / 2, rise = Math.tan(pitch) * ((d + front) / 2);
    for (const sgn of [1, -1]) {
      const p = box(w + .8, .04, span, rm, 0, 0, 0, { tile: 1.5 });
      p.position.set(0, top + rise / 2 + .05, midZ + sgn * (run / 2 - ov / 2)); p.rotation.x = sgn * pitch; H.add(p);
    }
    // gable triangles at both ends
    const tri = new THREE.Shape(); tri.moveTo(-(d + front) / 2, 0); tri.lineTo((d + front) / 2, 0); tri.lineTo(0, rise); tri.closePath();
    const tg = new THREE.ExtrudeGeometry(tri, { depth: .12, bevelEnabled: false });
    for (const sx of [-1, 1]) { const m = mesh(tg, wallM(c2)); m.rotation.y = Math.PI / 2; m.position.set(sx * (w / 2) - .06, top, midZ); H.add(m); }
    H.add(box(w + .8, .08, .18, mat('ridge', () => std(0x6f7479, { metalness: .4, roughness: .5 })), 0, top + rise + .06, midZ));
  } else {
    H.add(box(w + .1, .2, d + front + .1, trimM, 0, top + .1, -d / 2 + front / 2));
    for (const [px, pz, pw, pd] of [[0, front, w, .15], [0, -d, w, .15], [-w / 2, (front - d) / 2, .15, d + front], [w / 2, (front - d) / 2, .15, d + front]]) H.add(box(pw, .7, pd, wallM(c2), px, top + .55, pz, { vSpan: true }));
    const tank = mesh(new THREE.CylinderGeometry(.55, .55, 1.3, 20), mat('tangke', () => std(0x2f6fb5, { roughness: .45 })));
    tank.position.set(w / 2 - 1.2, top + .85, -d / 2); H.add(tank);
    const cap = mesh(new THREE.CylinderGeometry(.3, .3, .08, 16), mat('tangke', () => std(0x2f6fb5, { roughness: .45 }))); cap.position.set(w / 2 - 1.2, top + 1.54, -d / 2); H.add(cap);
  }
  // the fence and gate
  if (o.bakod) {
    const fm = wallM(o.kulayBakod ?? c1), gw = 2.4, gx = o.gateX ?? doorX;
    const fh = 1.5;
    const segs = [[-w / 2, gx - gw / 2], [gx + gw / 2, w / 2]];
    for (const [a, b] of segs) if (b - a > .05) {
      H.parent.add(box(b - a, fh, .18, fm, (a + b) / 2, fh / 2, -.09, { vSpan: true, tile: 2 }));
      H.parent.add(box(b - a + .04, .08, .24, trimM, (a + b) / 2, fh + .04, -.09));
    }
    for (const px of [-w / 2, gx - gw / 2 - .12, gx + gw / 2 + .12, w / 2]) H.parent.add(box(.3, fh + .35, .3, trimM, px, (fh + .35) / 2, -.09, { vSpan: true }));
    for (const sx of [-1, 1]) H.parent.add(box(.18, fh, yard, fm, sx * (w / 2 - .09), fh / 2, -yard / 2, { vSpan: true, tile: 2 }));
    const gm = mat('gate-' + gateC, () => std(gateC, { metalness: .4, roughness: .45 }));
    const leaves = [];
    for (const sx of [-1, 1]) {
      const hinge = new THREE.Group(); hinge.position.set(gx + sx * gw / 2, 0, -.09); H.parent.add(hinge);
      const lw = gw / 2;
      const bars = new THREE.Group(); hinge.add(bars);
      bars.add(box(lw, .08, .06, gm, -sx * lw / 2, .1, 0), box(lw, .08, .06, gm, -sx * lw / 2, fh + .15, 0), box(lw, .06, .05, gm, -sx * lw / 2, fh * .55, 0));
      for (let k = 0; k <= 6; k++) { const bx = -sx * (k + .5) * lw / 7.2; bars.add(box(.035, fh + .3, .035, gm, bx, (fh + .3) / 2 + .02, 0)); const sp = mesh(new THREE.ConeGeometry(.04, .12, 6), gm); sp.position.set(bx, fh + .38, 0); bars.add(sp); }
      // a sheet over the lower half, for privacy
      bars.add(box(lw - .04, fh * .45, .02, gm, -sx * lw / 2, fh * .3, -.01));
      leaves.push(hinge);
    }
    G.userData.gate = leaves;                 // gate[0].rotation.y = 1.25 and gate[1].rotation.y = -1.25 swing it in, to the yard (the other signs swing it out over the sidewalk)
    A.gate = V(gx, 0, .7);
    // the yard: concrete, a few pots
    H.parent.add(box(w, .04, yard, mat('semento-m', () => std(0xb9b4a9, { map: T.semento() })), 0, .02, -yard / 2));
    for (let i = 0; i < 3; i++) { const p = halaman({ seed: (o.seed ?? 1) * 7 + i }); p.position.set(-w / 2 + .6 + i * .7, 0, -yard + .5 + r() * .5); if (Math.abs(p.position.x - doorX) > .8) H.parent.add(p); }
  }
  A.harap = V(store ? A.storeX : (o.bakod ? (o.gateX ?? doorX) : doorX), 0, 1.0);
  G.userData.anchors = A; G.userData.w = w; G.userData.d = d + yard; G.userData.taas = top;
  return G;
}
export const tindahan = (o = {}) => bahay({ floors: 2, ...o, tindahan: o.tindahan ?? { karatula: o.karatula ?? 'SARI-SARI STORE' } });

// ---------- street ----------
// kalye({ haba, lapad, bangketa, piko }): the road runs along X, centred on z = 0, with a raised sidewalk, a painted
// curb and drain grates on both sides. piko: [x, z] puts a chalk hopscotch on the road there.
export function kalye(o = {}) {
  const L = o.haba ?? 60, W = o.lapad ?? 6, sw = o.bangketa ?? 1.3;
  const G = new THREE.Group();
  const asp = mesh(new THREE.PlaneGeometry(L, W), mat('aspalto-m', () => std(0xffffff, { map: T.aspalto(), roughness: .95 })), false);
  asp.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? W : L) / 4; });
  asp.rotation.x = -Math.PI / 2; G.add(asp);
  const sem = mat('semento-m', () => std(0xb9b4a9, { map: T.semento() }));
  const curb = mat('curb', () => std(0xe8c33b, { roughness: .8 }));
  const curbDark = mat('curb2', () => std(0x2f2f33, { roughness: .8 }));
  for (const sz of [-1, 1]) {
    G.add(box(L, .16, sw, sem, 0, .08, sz * (W / 2 + sw / 2), { tile: 1.2 }));
    // painted curb: yellow and black blocks
    for (let x = -L / 2; x < L / 2; x += 1.2) G.add(box(1.2, .17, .14, Math.round((x + L / 2) / 1.2) % 2 ? curb : curbDark, x + .6, .085, sz * (W / 2 + .07), { cast: false }));
    for (let x = -L / 2 + 2; x < L / 2; x += 6) { const gr = box(.9, .01, .32, mat('grate', () => std(0xffffff, { map: T.rehilyas(), roughness: .6, metalness: .3 })), x, .005, sz * (W / 2 - .2), { cast: false }); G.add(gr); }
  }
  const dirt = mesh(new THREE.PlaneGeometry(L + 80, 160), mat('lupa-m', () => std(0x585443, { map: T.lupa() })), false);
  dirt.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 30; }); dirt.rotation.x = -Math.PI / 2; dirt.position.y = -.01; G.add(dirt);
  if (o.piko) { const p = piko(o.pikoRot); p.position.set(o.piko[0], .012, o.piko[1]); G.add(p); }
  G.userData = { haba: L, lapad: W, bangketa: sw };
  return G;
}

// a chalk hopscotch drawn on the road (lies flat; rot turns it about the vertical)
export function piko(rot = 0) {
  const p = mesh(new THREE.PlaneGeometry(1.4, 2.8), mat('piko-m', () => std(0xffffff, { map: T.piko(), transparent: true, depthWrite: false, roughness: 1 })), false, true);
  p.rotation.x = -Math.PI / 2; p.rotation.z = rot; p.position.y = .012; return p;
}

// ---------- electric post, wires, street lamp ----------
// poste(): a concrete post with a crossarm, a transformer and a lamp arm reaching toward +Z (turn it to face the
// road). userData.lamp is the lamp head (local), userData.wires the points where wires attach (local).
export function poste(o = {}) {
  const G = new THREE.Group();
  const cm = mat('poste', () => std(0x9d9a92, { map: T.semento(), roughness: .9 }));
  const p = mesh(new THREE.CylinderGeometry(.11, .16, 8.5, 12), cm); p.position.y = 4.25; G.add(p);
  const wood = mat('crossarm', () => std(0x5b4a3a, { roughness: .9 }));
  G.add(box(.12, .12, 1.8, wood, 0, 7.9, 0), box(.1, .1, 1.3, wood, 0, 7.3, 0));
  const ins = mat('insulator', () => std(0xd8d0c0, { roughness: .4 }));
  const wires = [];
  for (const [y, zs] of [[8.02, [-.8, -.3, .3, .8]], [7.4, [-.55, .55]]]) for (const z of zs) { const i = mesh(new THREE.CylinderGeometry(.04, .05, .12, 8), ins); i.position.set(0, y, z); G.add(i); wires.push(V(0, y + .08, z)); }
  if (o.transformer !== false) {
    const tm = mat('transformer', () => std(0x8f9497, { metalness: .5, roughness: .45 }));
    const tr = mesh(new THREE.CylinderGeometry(.3, .3, .85, 16), tm); tr.position.set(-.38, 6.4, 0); G.add(tr);
    G.add(box(.1, .5, .1, tm, -.12, 6.4, 0));
  }
  // the lamp arm and head
  const arm = mat('armlamp', () => std(0x5d6064, { metalness: .5, roughness: .5 }));
  G.add(rod(V(0, 6.3, 0), V(0, 6.6, 1.0), .04, arm), rod(V(0, 6.6, 1.0), V(0, 6.55, 1.6), .04, arm));
  G.add(box(.25, .1, .5, arm, 0, 6.5, 1.75));
  const lens = mesh(new THREE.PlaneGeometry(.2, .42), mat('lens', () => std(0xffffff, { emissive: 0xffd9a0, emissiveIntensity: o.ilaw === false ? 0 : 6 })), false);
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 6.44, 1.75); G.add(lens);
  // a coil of spare cable, the "spaghetti" every post has
  const coil = mesh(new THREE.TorusGeometry(.32, .025, 6, 20), mat('kable', () => std(0x16161a, { roughness: .6 }))); coil.position.set(.15, 5.6, .05); coil.rotation.y = .4; G.add(coil);
  const coil2 = coil.clone(); coil2.position.y = 5.45; coil2.scale.setScalar(.8); G.add(coil2);
  G.userData.lamp = V(0, 6.4, 1.75); G.userData.wires = wires;
  return G;
}
// a sagging wire between two world points
export function kable(a, b, sag = .45, r = .014) {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); pts.push(p); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 4, false);
  const m = mesh(g, mat('kable', () => std(0x16161a, { roughness: .6 })), true, false); return m;
}
// a soft beam of light: strongest near the lamp and where the cone is seen face-on, fading out at its edges and its foot
function beamMat(col, op) {
  return new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(col) }, op: { value: op } },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying float vY;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vP = mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float op; varying vec3 vN; varying vec3 vP; varying float vY;
      void main(){ float f = abs(dot(normalize(vN), normalize(-vP))); float a = op * f * f * pow(clamp(vY, 0., 1.), 1.6);
        gl_FragColor = vec4(col * a, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
}
// a street light: a spot cone of warm light from pos down to the road, a glow and a faint visible beam.
// Returns a group; userData.spot is the SpotLight (intensity), userData.beam the cone mesh (its material.opacity).
export function ilaw(pos, o = {}) {
  const G = new THREE.Group();
  const col = o.kulay ?? 0xffb867;
  const spot = new THREE.SpotLight(col, o.lakas ?? 220, o.abot ?? 22, o.angle ?? .85, .9, 1.7);
  spot.position.copy(pos); spot.target.position.copy(pos).add(o.tutok ?? V(0, -6, .6));
  if (o.anino !== false) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0006; spot.shadow.normalBias = .03; spot.shadow.camera.near = .5; spot.shadow.camera.far = 20; }
  G.add(spot, spot.target);
  const glow = glowSprite(col, o.glow ?? 1.6, .9); glow.position.copy(pos).add(V(0, -.08, 0)); G.add(glow);
  const glow2 = glowSprite(0xffffff, .45, 1); glow2.position.copy(glow.position); G.add(glow2);
  if (o.sinag !== false) {
    const h = pos.y - .05, rad = Math.tan(o.angle ?? .82) * h * .55;
    const beam = mesh(new THREE.CylinderGeometry(.12, rad, h, 32, 1, true), beamMat(col, o.sinagLakas ?? .1), false, false);
    beam.position.copy(pos).add(V(0, -h / 2 - .05, .15)); G.add(beam); G.userData.beam = beam;
  }
  G.userData.spot = spot; G.userData.glow = glow;
  return G;
}

// ---------- vehicles ----------
// motor({ kulay, ilaw, plaka }): an underbone motorcycle facing +X, wheels on the ground. userData.upuan is the seat
// (where a rider's feet-origin goes: put a 'sakay' person there), userData.manibela the handlebar, userData.headlight
// the headlight's SpotLight when ilaw is on.
export function motor(o = {}) {
  const G = new THREE.Group();
  const col = o.kulay ?? 0xc62f2f;
  const body = mat('motor-' + col, () => std(col, { roughness: .35, metalness: .15 }));
  const black = mat('motor-itim', () => std(0x1c1c20, { roughness: .6 }));
  const rubber = mat('goma', () => std(0x121214, { roughness: .9 }));
  const chrome = mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 }));
  const grey = mat('motor-abo', () => std(0x55585e, { metalness: .5, roughness: .45 }));
  for (const x of [.64, -.64]) {
    const tire = mesh(new THREE.TorusGeometry(.24, .07, 10, 28), rubber); tire.position.set(x, .31, 0); G.add(tire);
    const rim = mesh(new THREE.CylinderGeometry(.19, .19, .06, 20), grey); rim.rotation.x = Math.PI / 2; rim.position.set(x, .31, 0); G.add(rim);
    const hub = mesh(new THREE.CylinderGeometry(.06, .06, .14, 12), chrome); hub.rotation.x = Math.PI / 2; hub.position.set(x, .31, 0); G.add(hub);
  }
  for (const z of [-.07, .07]) G.add(rod(V(.64, .31, z), V(.47, .98, z), .025, chrome));
  G.add(box(.36, .05, .2, body, .62, .6, 0, { rounded: .02 }));                  // front fender
  G.add(box(.22, .22, .32, body, .5, .98, 0, { rounded: .06 }));                 // headlight cowl
  G.add(rod(V(.44, 1.07, -.34), V(.44, 1.07, .34), .02, black));                // handlebar
  for (const z of [-.34, .34]) { G.add(rod(V(.44, 1.07, z), V(.4, 1.3, z * 1.15), .01, black)); const m = mesh(new THREE.CylinderGeometry(.05, .05, .02, 12), chrome); m.rotation.z = Math.PI / 2; m.position.set(.4, 1.32, z * 1.15); G.add(m); }
  G.add(box(.12, .5, .36, body, .33, .62, 0, { rounded: .05 }));                // leg shield
  G.add(rod(V(.42, .85, 0), V(.05, .42, 0), .045, grey));                       // underbone
  G.add(box(.36, .26, .24, grey, .02, .38, 0, { rounded: .05 }));               // engine
  G.add(box(.78, .28, .3, body, -.34, .7, 0, { rounded: .1 }));                 // rear body
  G.add(box(.72, .1, .28, black, -.22, .88, 0, { rounded: .045 }));             // seat
  G.add(box(.3, .06, .18, body, -.68, .56, 0, { rounded: .03 }));               // rear fender
  for (const z of [-.08, .08]) G.add(rod(V(.0, .36, z), V(-.64, .31, z), .022, grey));
  G.add(rod(V(-.05, .3, .17), V(-.68, .42, .17), .045, chrome));                // exhaust
  const tail = box(.04, .06, .14, mat('tail', () => std(0x550000, { emissive: 0xff2010, emissiveIntensity: o.ilaw ? 2.5 : .4 })), -.75, .74, 0); G.add(tail);
  const plate = mesh(new THREE.PlaneGeometry(.26, .13), mat('plaka-' + (o.plaka ?? '123 ABC'), () => std(0xffffff, { map: T.plaka(o.plaka ?? '123 ABC') })));
  plate.rotation.y = -Math.PI / 2; plate.position.set(-.79, .6, 0); G.add(plate);
  const lamp = mesh(new THREE.CircleGeometry(.07, 16), mat('headlamp-' + !!o.ilaw, () => std(0xffffff, { emissive: 0xfff2d0, emissiveIntensity: o.ilaw ? 8 : .3 })), false);
  lamp.rotation.y = Math.PI / 2; lamp.position.set(.615, .99, 0); G.add(lamp);
  if (o.ilaw) {
    const gl = glowSprite(0xfff0d0, .9); gl.position.set(.66, .99, 0); G.add(gl);
    const s = new THREE.SpotLight(0xfff0d0, o.lakas ?? 60, 18, .5, .5, 1.6); s.position.set(.66, .99, 0); s.target.position.set(6, 0, 0); G.add(s, s.target); G.userData.headlight = s;
  }
  G.userData.upuan = V(-.22, .67, 0); G.userData.manibela = V(.44, 1.07, 0);
  return G;
}
// traysikel({ kulay, kulay2, pangalan, ilaw }): a motorcycle with a covered sidecar on its right (+Z), facing +X
export function traysikel(o = {}) {
  const G = motor({ kulay: o.kulayMotor ?? 0x2a2c33, ilaw: o.ilaw, plaka: o.plaka ?? '456 TRY' });
  const col = o.kulay ?? 0x1f6fb2, col2 = o.kulay2 ?? 0xf2c230;
  const body = mat('trike-' + col, () => std(col, { roughness: .4, metalness: .15 }));
  const body2 = mat('trike2-' + col2, () => std(col2, { roughness: .45 }));
  const black = mat('motor-itim', () => std(0x1c1c20, { roughness: .6 }));
  const S = new THREE.Group(); S.position.set(-.05, 0, .92); G.add(S);
  S.add(box(1.55, .65, 1.0, body, 0, .62, 0, { rounded: .12 }));
  S.add(box(1.57, .08, 1.02, body2, 0, .78, 0));
  for (const [x, z] of [[.72, -.45], [.72, .45], [-.72, -.45], [-.72, .45]]) S.add(box(.05, .85, .05, black, x, 1.35, z));
  S.add(box(1.85, .1, 1.2, body, -.05, 1.8, -.12, { rounded: .04 }));        // the roof, reaching over the rider
  S.add(box(1.86, .12, 1.22, body2, -.05, 1.72, -.12));
  S.add(box(.04, .6, .9, mat('windshield', () => std(0xa9c7d8, { transparent: true, opacity: .35, roughness: .1 })), .76, 1.32, 0, { cast: false }));
  if (o.pangalan) { const n = mesh(new THREE.PlaneGeometry(1.2, .3), mat('trikename-' + o.pangalan, () => std(0xffffff, { map: T.karatula(o.pangalan, '#f2c230', '#1a3f75') }))); n.position.set(0, .62, .51); S.add(n); }
  const tire = mesh(new THREE.TorusGeometry(.2, .065, 10, 24), mat('goma', () => std(0x121214, { roughness: .9 }))); tire.position.set(-.1, .27, .5); S.add(tire);
  S.add(box(.9, .08, .8, black, 0, .92, 0));                                    // the bench inside
  G.userData.upuanSidecar = V(-.05, .6, .92);
  return G;
}

// ---------- small things ----------
export function puno(o = {}) {
  const r = rng(o.seed ?? 3); const G = new THREE.Group(); const s = o.laki ?? 1;
  const bark = mat('bark', () => std(0x5a4130, { roughness: 1 }));
  const trunk = mesh(new THREE.CylinderGeometry(.16 * s, .28 * s, 3.2 * s, 9), bark); trunk.position.y = 1.6 * s; G.add(trunk);
  G.add(rod(V(0, 2.4 * s, 0), V(.9 * s, 3.6 * s, .3 * s), .1 * s, bark), rod(V(0, 2.6 * s, 0), V(-.8 * s, 3.8 * s, -.2 * s), .1 * s, bark));
  const greens = [0x3f7d3a, 0x4d8f3f, 0x356b33, 0x5d9b48];
  for (let i = 0; i < 9; i++) {
    const m = mat('dahon-' + i % 4, () => std(greens[i % 4], { roughness: .9, flatShading: true }));
    const b = mesh(new THREE.IcosahedronGeometry((1.1 + r() * .6) * s, 1), m);
    const a = r() * Math.PI * 2, d = r() * 1.3 * s;
    b.position.set(Math.cos(a) * d, (3.6 + r() * 1.4) * s, Math.sin(a) * d); b.scale.y = .8; G.add(b);
  }
  return G;
}
export function halaman(o = {}) {
  const r = rng(o.seed ?? 5); const G = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(.18, .13, .3, 12), mat('paso-' + (o.seed ?? 5) % 3, () => std([0xb5553a, 0x2f6fb5, 0xe9e3d6][(o.seed ?? 5) % 3], { roughness: .8 })));
  pot.position.y = .15; G.add(pot);
  for (let i = 0; i < 5; i++) { const l = mesh(new THREE.IcosahedronGeometry(.14 + r() * .08, 0), mat('dahon-' + i % 4, () => std([0x3f7d3a, 0x4d8f3f, 0x356b33, 0x5d9b48][i % 4], { roughness: .9, flatShading: true }))); l.position.set((r() - .5) * .25, .4 + r() * .25, (r() - .5) * .25); G.add(l); }
  return G;
}
export function bangko(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 1.6;
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  G.add(box(L, .06, .32, wood, 0, .45, 0));
  for (const x of [-L / 2 + .12, L / 2 - .12]) for (const z of [-.11, .11]) G.add(box(.06, .45, .06, wood, x, .225, z));
  G.userData.upuan = V(0, .45, 0);
  return G;
}
export function kahon(o = {}) {        // a plastic crate of bottles
  const col = o.kulay ?? 0xd8382f;
  const G = new THREE.Group();
  G.add(box(.45, .3, .33, mat('crate-' + col, () => std(col, { roughness: .6 })), 0, .15, 0, { rounded: .02 }));
  const gl = mat('bote', () => std(0x3b2414, { roughness: .2, metalness: .1 }));
  for (let i = 0; i < 6; i++) { const b = mesh(new THREE.CylinderGeometry(.03, .035, .16, 8), gl); b.position.set(-.15 + (i % 3) * .15, .36, i < 3 ? -.07 : .07); G.add(b); }
  return G;
}
export function basurahan() {
  const G = new THREE.Group();
  G.add(mesh(new THREE.CylinderGeometry(.3, .27, .85, 16, 1, true), mat('drum', () => std(0x2e6e4f, { roughness: .6, metalness: .3, side: THREE.DoubleSide }))));
  G.children[0].position.y = .43; return G;
}
// a basketball ring on a pole, facing +Z
export function ring() {
  const G = new THREE.Group();
  const pole = mat('ringpole', () => std(0x3a5a8a, { metalness: .4, roughness: .5 }));
  G.add(rod(V(0, 0, -.6), V(0, 3.4, -.6), .07, pole), rod(V(0, 3.4, -.6), V(0, 3.4, -.1), .06, pole));
  G.add(box(1.5, 1.0, .05, mat('board', () => std(0xf4f2ec, { roughness: .6 })), 0, 3.4, -.05));
  G.add(box(.6, .45, .01, mat('boardsq', () => std(0xd23a2f, { roughness: .6 })), 0, 3.25, -.02), box(.5, .35, .01, mat('board', () => std(0xf4f2ec, { roughness: .6 })), 0, 3.25, -.012));
  const hoop = mesh(new THREE.TorusGeometry(.23, .015, 6, 24), mat('hoop', () => std(0xe8601c, { metalness: .4, roughness: .4 }))); hoop.rotation.x = Math.PI / 2; hoop.position.set(0, 3.05, .25); G.add(hoop);
  const net = mesh(new THREE.CylinderGeometry(.23, .15, .4, 12, 3, true), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, wireframe: true })); net.position.set(0, 2.85, .25); G.add(net);
  return G;
}
// a clothesline between two points, with clothes hanging
export function sampayan(a, b, o = {}) {
  const G = new THREE.Group(); G.add(kable(a, b, .12, .006));
  const r = rng(o.seed ?? 8), COLS = ['#e8505b', '#f9d56e', '#14b1ab', '#f3ecc2', '#4f81bd', '#ffffff'];
  const n = Math.floor(a.distanceTo(b) / .55);
  for (let i = 1; i < n; i++) {
    const t = i / n, p = a.clone().lerp(b, t); p.y -= .12 * 4 * t * (1 - t);
    const w = .35 + r() * .2, h = .4 + r() * .35;
    const cl = mesh(new THREE.PlaneGeometry(w, h), mat('damit-' + i % 6, () => std(COLS[i % 6], { side: THREE.DoubleSide, roughness: .9 })));
    cl.position.copy(p).add(V(0, -h / 2, 0)); cl.lookAt(cl.position.clone().add(V(-(b.z - a.z), 0, b.x - a.x)));
    G.add(cl);
  }
  return G;
}

// ---------- the sky and the stage ----------
const SKIES = {
  araw: { top: 0x2e7fd9, mid: 0x6fb0ef, hor: 0xcfe6f7, fog: 0xbfd8ec, fogD: .012, hemi: [0xcfe4ff, 0x8a7f6a, 1.1], key: [0xfff1dc, 2.6], dir: [-14, 22, 10], stars: 0, moon: 0, exposure: 1.0, tao: .45 },
  hapon: { top: 0x3a4a8f, mid: 0xc9708a, hor: 0xffb46b, fog: 0xc98d7a, fogD: .018, hemi: [0xffc9a0, 0x4a3a50, .8], key: [0xffb070, 2.2], dir: [-24, 8, 6], stars: .25, moon: 0, exposure: 1.0, tao: .45 },
  gabi: { top: 0x0b1030, mid: 0x1c2b66, hor: 0x3a4f8f, fog: 0x1b2550, fogD: .028, hemi: [0x5a72c0, 0x141828, .55], key: [0x9fb4ff, .55], dir: [10, 22, -8], stars: 1, moon: 1, exposure: 1.15, tao: .5 },
  // the Ifugao flood reel: a drought day, a storm, the dawn
  tuyo: { top: 0x4f8fc8, mid: 0xa9c6d8, hor: 0xf3e2b8, fog: 0xe0cca2, fogD: .004, hemi: [0xfff0d0, 0x8a6a40, .95], key: [0xfff0d0, 2.8], dir: [-10, 30, 8], stars: 0, moon: 0, exposure: .95, tao: .45, env: .55 },
  bagyo: { top: 0x1d2229, mid: 0x3a424c, hor: 0x5d656c, fog: 0x4a525a, fogD: .012, hemi: [0x8a96a6, 0x2a2622, .9], key: [0xb8c4d4, .55], dir: [-10, 30, 8], stars: 0, moon: 0, exposure: 1.1, tao: .45, env: .3 },
  madaling: { top: 0x2b3f7a, mid: 0x9a7fa8, hor: 0xffc58a, fog: 0xd9a98f, fogD: .004, hemi: [0xffd9b8, 0x4a3a50, .85], key: [0xffc080, 2.0], dir: [30, 9, -20], stars: .1, moon: 0, exposure: 1.0, tao: .45, env: .4 },
};
export { SKIES };
function skyMat(p) {
  return new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(p.top) }, mid: { value: new THREE.Color(p.mid) }, hor: { value: new THREE.Color(p.hor) },
      stars: { value: p.stars }, moon: { value: p.moon }, moonDir: { value: (p.moonDir ? new THREE.Vector3(...p.moonDir) : new THREE.Vector3(-.35, .55, -.75)).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, mid, hor, moonDir; uniform float stars, moon; varying vec3 vDir;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){
        vec3 d = normalize(vDir); float y = d.y;
        vec3 c = mix(hor, mid, smoothstep(-.02, .25, y)); c = mix(c, top, smoothstep(.2, .85, y));
        if (stars > 0.) { vec3 g = d * 420.; vec3 q = floor(g); vec3 f = fract(g) - .5 - (vec3(h(q + 1.), h(q + 2.), h(q + 5.)) - .5) * .5;
          float tw = step(.996, h(q)) * smoothstep(.28, .05, length(f)) * smoothstep(.0, .3, y); c += vec3(.95, .95, 1.) * tw * stars * (.4 + .6 * h(q + 3.)); }
        if (moon > 0.) { float m = dot(d, moonDir); c += vec3(1., .97, .88) * smoothstep(.9993, .9996, m) * moon; c += vec3(.5, .55, .7) * pow(max(m, 0.), 220.) * .5 * moon; }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
  });
}
// bayanStage({ oras, sentro, laki }): a scene with the sky, fog, sky light and the sun or moon casting shadows over a
// square of side 2 * laki around sentro. scene.userData: sky, key, hemi, oras, exposure.
export function bayanStage(o = {}) {
  const p = { ...SKIES[o.oras ?? 'gabi'], ...(o.langit || {}) };
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 24), skyMat(p)); sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  scene.fog = new THREE.FogExp2(p.fog, o.fog ?? p.fogD);
  const hemi = new THREE.HemisphereLight(...p.hemi); scene.add(hemi);
  const key = new THREE.DirectionalLight(...p.key);
  const c = V(...(o.sentro ?? [0, 0, 0])), L = o.laki ?? 22;
  key.position.copy(c).add(V(...p.dir)); key.target.position.copy(c);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera; sc.left = sc.bottom = -L; sc.right = sc.top = L; sc.near = 1; sc.far = 90;
  key.shadow.bias = -.0005; key.shadow.normalBias = .04; key.shadow.radius = 3;
  scene.add(key, key.target);
  scene.userData = { sky, key, hemi, oras: o.oras ?? 'gabi', exposure: p.exposure, taoGlow: p.tao, env: p.env };
  return scene;
}

// ---------- a whole street, ready to shoot ----------
// barangay({ oras, seed, haba, tindahan: 'TINDAHAN NI ALING ROSA', piko }) builds a street along X with houses on both
// sides (the store on the north side near x = 0), posts with wires and lamps on the south side, a parked motorcycle and
// tricycle, a tree and a basketball ring. Everything is in one group; lamps are on at 'gabi' and 'hapon'.
// anchors: kalye { z: 0, lapad, bangketaN: z of the north sidewalk, bangketaS }, tindahan { harap, tindera, bangko,
// karatula, storeCenter, pinto }, bahay[] (north row then south row, each with harap, pinto, gate?, bintana[], x, side),
// poste[] (lamp positions), motor, traysikel (their groups), sasakyan ([motor, traysikel]: the parked vehicles for
// kamera.js's iwas, which lifts a camera over them; push a reel's own parked ones in), ring.
export function barangay(o = {}) {
  const r = rng(o.seed ?? 4); const oras = o.oras ?? 'gabi';
  const night = oras !== 'araw';
  const L = o.haba ?? 56, W = 6, sw = 1.3;
  const G = new THREE.Group(); const A = { bahay: [], poste: [] };
  const road = kalye({ haba: L, lapad: W, bangketa: sw }); G.add(road);
  const edge = W / 2 + sw;
  A.kalye = { z: 0, lapad: W, bangketaN: -(W / 2 + sw / 2), bangketaS: W / 2 + sw / 2 };
  const lightsOn = night ? (o.ilawBahay ?? .55) : 0;
  // north row (facing +Z), the store second from the middle
  const row = (sgn) => {
    let x = -L / 2 + .5 + r() * 1.5; let i = 0;
    while (x < L / 2 - 5) {
      const isStore = sgn < 0 && i === 3;
      const w = isStore ? 7 : 5.6 + r() * 2.4;
      const fence = !isStore && r() < .55;
      const h = isStore
        ? tindahan({ w, seed: 100 + i, karatula: o.tindahan ?? 'SARI-SARI STORE', ilaw: lightsOn, kulay: o.kulayTindahan ?? '#f2d16b', lakasTindahan: night ? 7 : 2 })
        : bahay({ w, seed: (sgn < 0 ? 10 : 50) + i, floors: r() < .7 ? 2 : 1, bakod: fence, ilaw: lightsOn });
      const cx = x + w / 2;
      h.position.set(cx, 0, sgn * edge); h.rotation.y = sgn < 0 ? 0 : Math.PI;
      G.add(h); h.updateMatrixWorld(true);
      const a = h.userData.anchors, toW = v => v && h.localToWorld(v.clone());
      const rec = { x: cx, side: sgn < 0 ? 'N' : 'S', group: h, harap: toW(a.harap), pinto: toW(a.pinto), gate: toW(a.gate), bintana: a.bintana.map(b => ({ ...b, pos: toW(b.pos), center: toW(b.center) })) };
      A.bahay.push(rec);
      if (isStore) {
        A.tindahan = { group: h, harap: toW(a.harap), tindera: toW(a.tindera), karatula: toW(a.karatula), storeCenter: toW(a.storeCenter), pinto: toW(a.pinto), x: cx };
        const b = bangko(); b.position.copy(toW(V(a.storeX - .2, 0, .45))); G.add(b); A.tindahan.bangko = b.position.clone().add(V(0, .45, 0));
        const k1 = kahon(); k1.position.copy(toW(V(a.storeX + a.storeW / 2 + .35, .16, .4))); G.add(k1);
        const k2 = kahon({ kulay: 0xf2c230 }); k2.position.copy(k1.position).add(V(0, .3, 0)); G.add(k2);
      }
      x += w + .25 + r() * .6; i++;
    }
  };
  row(-1); row(1);
  // houses across both ends of the street, so a shot down the street ends in houses and not in empty ground
  for (const sgn of [-1, 1]) for (const [k, z] of [[0, -8.2], [1, -1.6], [2, 5.4]]) {
    const w = 6.4 + (k === 1 ? .4 : 0);
    const h = bahay({ w, seed: 200 + k + (sgn > 0 ? 10 : 0), floors: 2, bakod: k === 1, ilaw: lightsOn });
    h.position.set(sgn * (L / 2 + .3), 0, z + w / 2 - 3.2); h.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2; G.add(h);
  }
  // a hopscotch on the road near the store (piko: false for none, or [x, z])
  if (o.piko !== false) { const pk = piko(Math.PI / 2); const at = o.piko ?? [(A.tindahan?.x ?? 0) + 3.2, .4]; pk.position.set(at[0], .012, at[1]); G.add(pk); A.piko = V(at[0], 0, at[1]); }
  // posts on the south sidewalk with lamps reaching over the road, wires along the street and drops to the houses
  const posts = [];
  for (let x = -L / 2 + 6; x < L / 2 - 2; x += 13) {
    const p = poste({ ilaw: night }); p.position.set(x, 0, W / 2 + .45); p.rotation.y = Math.PI; G.add(p); p.updateMatrixWorld(true);
    posts.push(p); A.poste.push(p.localToWorld(p.userData.lamp.clone()));
    if (night) { const l = ilaw(p.localToWorld(p.userData.lamp.clone()), { anino: o.aninoIlaw ?? true, tutok: V(0, -6, -1.2) }); G.add(l); }
  }
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i], b = posts[i + 1];
    a.userData.wires.forEach((w, k) => G.add(kable(a.localToWorld(w.clone()), b.localToWorld(b.userData.wires[k].clone()), .5 + (k % 3) * .2)));
  }
  // service drops: wires from the posts to a few houses on the north side
  for (const h of A.bahay.filter(h => h.side === 'N')) {
    const near = posts.reduce((m, p) => Math.abs(p.position.x - h.x) < Math.abs(m.position.x - h.x) ? p : m, posts[0]);
    G.add(kable(near.localToWorld(V(0, 7.4, (r() - .5) * .8)), V(h.x + (r() - .5) * 2, Math.min(5.6, h.group.userData.taas - .4), -edge - .3), .7));
  }
  // parked vehicles, a tree, a ring
  const m = motor({ kulay: o.kulayMotor ?? 0x2f62b8 }); m.position.set((A.tindahan?.x ?? 0) + 4.4, 0, -W / 2 + .7); m.rotation.y = .15; G.add(m); A.motor = m;
  const t = traysikel({ pangalan: o.trike ?? 'TODA', kulay: 0x1f8a5a }); t.position.set(-9, 0, W / 2 - 1.45); t.rotation.y = Math.PI; G.add(t); A.traysikel = t;
  A.sasakyan = [m, t];
  const tr = puno({ seed: 6 }); tr.position.set(L / 2 - 6, 0, edge + 1.2); G.add(tr);
  const rg = ring(); rg.position.set(L / 2 - 2.5, 0, -edge + .3); G.add(rg); A.ring = rg;
  G.userData.anchors = A;
  return { group: G, anchors: A };
}

// ---------- inside a house ----------
const tiles = (a = '#efe6d2', b = '#d9ccb2') => ctex(`tiles-${a}-${b}`, 256, 256, (g, w, h) => {
  const r = rng(13); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * w / 2, j * h / 2, w / 2, h / 2); }
  blotches(g, w, h, 12, r, 'rgba(90,70,50,.08)', 20, 60); g.strokeStyle = 'rgba(60,50,40,.35)'; g.lineWidth = 2;
  for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(k * w / 2, 0); g.lineTo(k * w / 2, h); g.moveTo(0, k * h / 2); g.lineTo(w, k * h / 2); g.stroke(); }
});
// silid({ w, d, h, kulay, sahig: [a, b], oras, bintana: true, pinto: true, ilaw: 'puti' | 'dilaw' | 0 }): a room with
// three walls (back -Z, left, right) and the front open to the camera. Origin at the middle of the floor; the back
// wall is at z = -d / 2. userData.anchors: gitna (middle of the floor), bintana (window centre), pinto (door).
// Put furniture in it: sopa, mesa + silya, tv, bentilador, ref, kama, altar, orasan, kalendaryo.
export function silid(o = {}) {
  const w = o.w ?? 5.2, d = o.d ?? 4.2, h = o.h ?? 2.8, col = o.kulay ?? '#a9d3c6';
  const G = new THREE.Group(); const A = {};
  const wm = pinturaMat(col);
  const floor = mesh(boxGeo(w, .06, d, 1.0), mat('sahig-' + (o.sahig ?? 'x'), () => std(0xffffff, { map: tiles(...(o.sahig ?? [])), roughness: .55 })));
  floor.position.y = -.03; G.add(floor);
  // back wall with a window, the outside behind it
  const holes = o.bintana === false ? [] : [[o.bintanaX ?? w * .18, 1.0, 1.5, 1.2]];
  const back = wallWithHoles(w, h, holes, .12, wm); back.position.z = -d / 2 + .12; G.add(back);
  if (holes.length) {
    const [x, y, ww, hh] = holes[0];
    // the frame, grill and curtains sit on the back wall's front face (bintana builds on a facade at z = 0)
    const wg = new THREE.Group(); wg.position.z = -d / 2 + .12; G.add(wg);
    bintana(wg, x, y + hh / 2, ww, hh, { trim: '#f4efe4', gate: '#3b3b40', rehas: 'kulot', kurtina: o.kurtina ?? '#c0504d', jalousie: true, thick: .12, cavity: .01, walangLikod: true });
    const night = (o.oras ?? 'gabi') === 'gabi';
    const sky = mesh(new THREE.PlaneGeometry(ww + 2, hh + 2), new THREE.MeshBasicMaterial({ color: night ? 0x18234f : (o.oras === 'hapon' ? 0xf0a070 : 0xbfe0f6) }), false, false);
    sky.position.set(x, y + hh / 2, -d / 2 - 1.2); G.add(sky);
    A.bintana = V(x, y + hh / 2, -d / 2);
  }
  // side walls; a door in the right one
  const left = mesh(boxGeo(.12, h, d, 2, true), wm); left.position.set(-w / 2 + .06, h / 2, 0); G.add(left);
  if (o.pinto !== false) {
    const right = wallWithHoles(d, h, [[-d * .15, 0, .95, 2.15]], .12, wm); right.rotation.y = -Math.PI / 2; right.position.x = w / 2 - .12; G.add(right);
    const dm = mat('pinto-kahoy', () => std(0xffffff, { map: T.kahoy(), roughness: .75 }));
    const hinge = new THREE.Group(); hinge.position.set(w / 2 - .05, 0, -d * .15 + .475); G.add(hinge);
    hinge.add(box(.05, 2.13, .93, dm, 0, 1.065, -.465)); G.userData.door = hinge;      // rotation.y opens it
    A.pinto = V(w / 2 - .6, 0, -d * .15);
  } else { const right = mesh(boxGeo(.12, h, d, 2, true), wm); right.position.set(w / 2 - .06, h / 2, 0); G.add(right); }
  G.add(box(w, .1, .03, mat('trim-f4efe4', () => std('#f4efe4', { roughness: .7 })), 0, .05, -d / 2 + .135));   // skirting
  const ceil = mesh(new THREE.PlaneGeometry(w, d), mat('kisame', () => std(0xf3efe6, { side: THREE.DoubleSide })), false, false);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = h; G.add(ceil);
  // the light: a white fluorescent tube (puti) or a warm bulb (dilaw)
  const kind = o.ilaw ?? 'puti';
  if (kind) {
    const white = kind === 'puti';
    const tube = mesh(white ? new THREE.CylinderGeometry(.025, .025, 1.2, 8) : new THREE.SphereGeometry(.08, 12, 10), mat('tube-' + kind, () => std(0xffffff, { emissive: white ? 0xeaf4ff : 0xffd9a0, emissiveIntensity: 5 })), false, false);
    if (white) tube.rotation.z = Math.PI / 2; tube.position.set(0, h - .08, -.2); G.add(tube);
    const pl = new THREE.PointLight(white ? 0xe6f0ff : 0xffc98a, o.lakas ?? 9, 12, 1.3); pl.position.set(0, h - .35, .2); pl.castShadow = true;
    pl.shadow.mapSize.set(1024, 1024); pl.shadow.bias = -.002; pl.shadow.radius = 4; G.add(pl); G.userData.light = pl;
  }
  A.gitna = V(0, 0, 0);
  G.userData.anchors = A; G.userData.w = w; G.userData.d = d; G.userData.h = h;
  return G;
}
export function sopa(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 1.9;
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  const cush = mat('cushion-' + (o.kulay ?? 0x8f3b3b), () => std(o.kulay ?? 0x8f3b3b, { roughness: .95 }));
  G.add(box(L, .12, .7, wood, 0, .35, 0), box(L, .5, .1, wood, 0, .72, -.32), box(.08, .35, .7, wood, -L / 2, .55, 0), box(.08, .35, .7, wood, L / 2, .55, 0));
  for (let i = 0; i < 3; i++) G.add(box(L / 3 - .04, .12, .6, cush, -L / 3 + i * L / 3, .47, .02, { rounded: .04 }), box(L / 3 - .06, .4, .1, cush, -L / 3 + i * L / 3, .72, -.24, { rounded: .04 }));
  for (const x of [-L / 2 + .05, L / 2 - .05]) for (const z of [-.3, .3]) G.add(box(.06, .3, .06, wood, x, .15, z));
  G.userData.upuan = V(0, .5, .05);
  return G;
}
export function mesa(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 1.4;
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  G.add(box(L, .05, .85, wood, 0, .76, 0));
  for (const x of [-L / 2 + .07, L / 2 - .07]) for (const z of [-.36, .36]) G.add(box(.06, .74, .06, wood, x, .37, z));
  if (o.tela !== false) G.add(box(L + .02, .008, .87, mat('mantel', () => std(0xffffff, { map: T.tela('#d9e8f5', 'plain'), roughness: .9 })), 0, .79, 0, { cast: false }));
  G.userData.ibabaw = V(0, .8, 0);
  return G;
}
export function silya(o = {}) {         // a white monobloc chair
  const G = new THREE.Group(); const m = mat('monobloc-' + (o.kulay ?? 0xf4f4f0), () => std(o.kulay ?? 0xf4f4f0, { roughness: .45 }));
  G.add(box(.46, .05, .44, m, 0, .44, 0, { rounded: .02 }), box(.46, .45, .05, m, 0, .7, -.2, { rounded: .02 }));
  for (const x of [-.2, .2]) for (const z of [-.18, .18]) G.add(rod(V(x * 1.1, 0, z * 1.15), V(x, .44, z), .025, m));
  G.userData.upuan = V(0, .47, 0);
  return G;
}
export function tv(o = {}) {
  const G = new THREE.Group();
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  G.add(box(1.2, .55, .45, wood, 0, .275, 0));
  G.add(box(1.0, .6, .06, mat('tvbody', () => std(0x1a1a1e, { roughness: .4 })), 0, .9, 0));
  const scr = mesh(new THREE.PlaneGeometry(.92, .52), mat('tvscreen-' + (o.kulay ?? 0x5fa8ff), () => std(0x000000, { emissive: o.kulay ?? 0x5fa8ff, emissiveIntensity: o.bukas === false ? 0 : 1.4 })), false);
  scr.position.set(0, .9, .035); G.add(scr); G.userData.screen = scr;
  if (o.bukas !== false) { const l = new THREE.PointLight(o.kulay ?? 0x5fa8ff, 1.5, 4, 1.5); l.position.set(0, .9, .5); G.add(l); }
  return G;
}
// electric stand fan; userData.elisi spins (rotation.z = t * 25)
export function bentilador(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? 0x3d7cc9;
  const m = mat('fan-' + col, () => std(col, { roughness: .45 })), wire = mat('fanwire', () => std(0xe8e8e8, { metalness: .5, roughness: .4 }));
  const base = mesh(new THREE.CylinderGeometry(.22, .25, .05, 20), m); base.position.y = .025; G.add(base);
  G.add(rod(V(0, .05, 0), V(0, 1.1, 0), .025, wire));
  G.add(box(.16, .16, .22, m, 0, 1.18, -.05, { rounded: .05 }));
  const head = new THREE.Group(); head.position.set(0, 1.18, .12); G.add(head);
  const cage = mesh(new THREE.TorusGeometry(.24, .012, 6, 30), wire); head.add(cage);
  const elisi = new THREE.Group(); head.add(elisi);
  for (let i = 0; i < 3; i++) { const b = mesh(new THREE.CircleGeometry(.11, 12), mat('fanblade', () => std(0x9fd0ff, { transparent: true, opacity: .8, side: THREE.DoubleSide }))); b.scale.set(1, .55, 1); b.position.set(Math.cos(i * 2.09) * .11, Math.sin(i * 2.09) * .11, 0); b.rotation.z = i * 2.09; elisi.add(b); }
  G.userData.elisi = elisi;
  return G;
}
export function ref() {
  const G = new THREE.Group(); const m = mat('ref', () => std(0xeef0ee, { roughness: .35 }));
  G.add(box(.7, 1.6, .65, m, 0, .8, 0, { rounded: .04 }));
  G.add(box(.69, .01, .02, mat('refline', () => std(0x9aa0a0)), 0, 1.15, .33));
  G.add(box(.04, .3, .04, mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 })), -.28, 1.35, .35), box(.04, .3, .04, mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 })), -.28, .85, .35));
  const COLS = [0xe53935, 0xfdd835, 0x43a047, 0x1e88e5];
  for (let i = 0; i < 5; i++) G.add(box(.07, .07, .01, mat('magnet-' + i % 4, () => std(COLS[i % 4])), .05 + (i % 3) * .1, 1.3 + Math.floor(i / 3) * .12, .335, { cast: false }));
  return G;
}
export function kama(o = {}) {
  const G = new THREE.Group();
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  G.add(box(1.5, .3, 2.0, wood, 0, .2, 0), box(1.5, .7, .08, wood, 0, .55, -1.0));
  G.add(box(1.42, .16, 1.9, mat('kutson', () => std(0xf0ece2, { roughness: .95 })), 0, .43, .02, { rounded: .05 }));
  G.add(box(1.42, .05, 1.2, mat('kumot-' + (o.kulay ?? 'x'), () => std(0xffffff, { map: T.tela(o.kulay ?? '#7fa7d9', 'bulaklak'), roughness: .95 })), 0, .53, .35, { rounded: .02 }));
  for (const x of [-.35, .35]) G.add(box(.55, .14, .35, mat('unan', () => std(0xfaf8f2, { roughness: .95 })), x, .58, -.7, { rounded: .06 }));
  G.userData.higaan = V(0, .52, 0); G.userData.lapad = 1.5; G.userData.unan = .12;   // kilos.js saKama
  return G;
}
// a corner shelf with a small saint figure and two candles (lit: true for flames)
export function altar(o = {}) {
  const G = new THREE.Group(); const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  G.add(box(.7, .04, .35, wood, 0, 1.4, 0), box(.7, .3, .04, wood, 0, 1.25, -.16));
  const robe = mesh(new THREE.ConeGeometry(.08, .32, 12), mat('robe', () => std(0xb3261e, { roughness: .6 }))); robe.position.set(0, 1.58, 0); G.add(robe);
  const head = mesh(new THREE.SphereGeometry(.035, 10, 8), mat('balat-santo', () => std(0xe8c39a))); head.position.set(0, 1.77, 0); G.add(head);
  const crown = mesh(new THREE.CylinderGeometry(.03, .022, .04, 8), mat('gold', () => std(0xe0b84a, { metalness: .8, roughness: .3 }))); crown.position.set(0, 1.81, 0); G.add(crown);
  for (const x of [-.22, .22]) {
    const c = mesh(new THREE.CylinderGeometry(.025, .025, .18, 10), mat('kandila', () => std(0xf6f0e0))); c.position.set(x, 1.51, .05); G.add(c);
    if (o.sindi !== false) { const f = glowSprite(0xffb050, .22); f.position.set(x, 1.63, .05); G.add(f); const l = new THREE.PointLight(0xffa040, .6, 2.5, 1.6); l.position.set(x, 1.65, .1); G.add(l); }
  }
  return G;
}
export function orasan() {
  const G = new THREE.Group();
  const face = ctex('orasan', 256, 256, (g, w) => { g.fillStyle = '#fbf8ef'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#2b2b30'; g.stroke(); g.fillStyle = '#2b2b30'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.fillRect(128 + Math.cos(a) * 100 - 5, 128 + Math.sin(a) * 100 - 5, 10, 10); } });
  const m = mesh(new THREE.CircleGeometry(.18, 24), mat('orasan-m', () => std(0xffffff, { map: face })), false); G.add(m);
  const hand = (l, wdt) => { const p = new THREE.Group(); const b = box(wdt, l, .01, mat('kamay', () => std(0x1d1d22)), 0, l / 2, .01, { cast: false }); p.add(b); G.add(p); return p; };
  G.userData.oras = hand(.1, .015); G.userData.minuto = hand(.15, .01);   // rotation.z = -angle
  return G;
}
export function kalendaryo(text = 'DISYEMBRE') {
  return mesh(new THREE.PlaneGeometry(.4, .55), mat('kal-' + text, () => std(0xffffff, { map: ctex('kal-' + text, 256, 352, (g, w, h) => {
    g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.fillRect(0, 0, w, 70); g.fillStyle = '#fff'; g.font = '900 34px Cap, sans-serif'; g.textAlign = 'center'; g.fillText(text, w / 2, 48);
    g.fillStyle = '#333'; g.font = '700 22px Cap, sans-serif'; for (let i = 0; i < 31; i++) g.fillText(String(i + 1), 24 + (i % 7) * 35, 110 + Math.floor(i / 7) * 48);
  }) })), false);
}

// for reels that build their own rooms
export { wallWithHoles, pinturaMat, ctex };
