// The Ifugao flood legend's world, for the bayan engine: the flat world before the flood (grass, a river, a village of
// bale houses on posts, bamboo), the two mountains Amuyao and Kalawitan, the drought, the pit and the spring, the storm,
// the flood, and the land of mountains and valleys (with rice terraces) after it. Units are metres; +Y is up.
import * as THREE from 'three';
import { rng, mat, std, mesh, box, rod, glowSprite, T, puno } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// ---------- noise ----------
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct = 4) { let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); n += a; a *= .5; f *= 2.03; } return s / n; }
function ridged(x, z, oct = 4) { let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(vnoise(x * f, z * f) * 2 - 1)) ** 2; n += a; a *= .5; f *= 2.1; } return s / n; }

// ---------- the map ----------
// The river runs along X south of the village; the pit is dug in its bed; the two mountains rise far to the north.
export const RIVER = x => 8 + 2.6 * Math.sin(x / 15) + 1.2 * Math.sin(x / 6.1 + 1);
export const RW = 3.4;                                   // half the river's width
export const HUKAY = { x: 5, z: RIVER(5) };
export const AMUYAO = { x: -95, z: -150, h: 52, r: 30, name: 'AMUYAO', seed: 3 };
export const KALAWITAN = { x: 110, z: -168, h: 55, r: 31, name: 'KALAWITAN', seed: 7 };
export const BUNDOK = [AMUYAO, KALAWITAN];
// a mountain's height above its base at distance r from its peak (a dome, so the top is a small island in the flood)
export function bundokH(M, r, a = 0) {
  const n = fbm(Math.cos(a) * r * .06 + M.seed * 10, Math.sin(a) * r * .06 + M.seed * 3, 4) - .5;
  const prof = Math.exp(-((r / M.r) ** 2)) * .8 + .2 * Math.max(0, 1 - r / (M.r * 2.6)) ** 2;
  return M.h * prof * (1 + n * .35 * sstep(3, 18, r));
}
export const peak = M => V(M.x, bundokH(M, 0), M.z);
// the ground's height at a point on the summit, with the slope continued (for placing people and props)
export function saBundok(M, dx, dz) { const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx); return V(M.x + dx, bundokH(M, r, a), M.z + dz); }

// ---------- textures ----------
const TEXC = new Map();
function ctex(key, w, h, draw, srgb = true) {
  if (TEXC.has(key)) return TEXC.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  TEXC.set(key, t); return t;
}
// neutral grain to break up vertex colours (multiplied)
const tButil = () => ctex('butil', 512, 512, (g, w, h) => {
  const r = rng(31); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, rad = 20 + r() * 80, gr = g.createRadialGradient(x, y, 0, x, y, rad); const k = r() < .5 ? 'rgba(255,255,255,.25)' : 'rgba(120,120,120,.22)'; gr.addColorStop(0, k); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < 22000; i++) { const c = 150 + r() * 105 | 0; g.fillStyle = `rgba(${c},${c},${c},.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
});
// cracked dry mud, with alpha fading at the strip's edges (v across the river)
const tBitak = () => ctex('bitak', 512, 512, (g, w, h) => {
  const r = rng(77); g.clearRect(0, 0, w, h);
  g.fillStyle = '#b39e78'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, rad = 20 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(150,120,80,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  // cells: random points, cracks drawn as jagged lines between neighbours
  const pts = []; for (let i = 0; i < 70; i++) pts.push([r() * w, r() * h]);
  g.strokeStyle = 'rgba(48,30,18,.92)'; g.lineCap = 'round';
  for (const [x, y] of pts) {
    const near = pts.map(p => [Math.hypot(p[0] - x, p[1] - y), p]).sort((a, b) => a[0] - b[0]).slice(1, 4);
    for (const [, [px, py]] of near) {
      g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x, y);
      const n = 5; for (let k = 1; k <= n; k++) { const t = k / n; g.lineTo(x + (px - x) * t + (r() - .5) * 10, y + (py - y) * t + (r() - .5) * 10); }
      g.stroke();
    }
  }
});
// a normal map of waves: many sines with integer frequencies (so it tiles), mostly along one wind, small ones weaker
const tAlon = () => ctex('alon', 512, 512, (g, w, h) => {
  const r = rng(41), waves = [];
  for (let i = 0; i < 46; i++) {
    const f = 2 + (r() ** 1.6) * 22, ang = .5 + (r() - .5) * 2.2 + (r() < .2 ? Math.PI / 2 : 0);
    const a = Math.round(Math.cos(ang) * f), b = Math.round(Math.sin(ang) * f); if (!a && !b) continue;
    waves.push([a, b, r() * TAU, 1 / Math.hypot(a, b) ** 1.25]);
  }
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h); let ss = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let dx = 0, dy = 0;
    for (const [a, b, ph, A] of waves) { const c = A * Math.cos(TAU * (a * x / w + b * y / h) + ph); dx += c * a; dy += c * b; }
    const k = y * w + x; gx[k] = dx; gy[k] = dy; ss += dx * dx + dy * dy;
  }
  const sc = .42 / Math.sqrt(ss / (w * h)), img = g.createImageData(w, h), n = new THREE.Vector3();
  for (let k = 0; k < w * h; k++) {
    n.set(-gx[k] * sc, -gy[k] * sc, 1).normalize(); const i = k * 4;
    img.data[i] = (n.x * .5 + .5) * 255; img.data[i + 1] = (n.y * .5 + .5) * 255; img.data[i + 2] = (n.z * .5 + .5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false);
// thatch (cogon) for the roofs
const tKugon = () => ctex('kugon', 256, 256, (g, w, h) => {
  const r = rng(12); g.fillStyle = '#9b7b45'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) { const x = r() * w, y = r() * h, l = 14 + r() * 26; g.strokeStyle = `rgba(${90 + r() * 90 | 0},${70 + r() * 60 | 0},${30 + r() * 30 | 0},.7)`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 4, y + l); g.stroke(); }
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(40,25,10,.25)'; g.fillRect(0, y, w, 3); }
});
const tSulo = () => ctex('apoy', 128, 256, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h * .72, 2, w / 2, h * .62, h * .5);
  gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.25, 'rgba(255,200,80,.95)'); gr.addColorStop(.55, 'rgba(255,110,20,.6)'); gr.addColorStop(1, 'rgba(200,40,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w * .95, h * .45, w * .9, h * .95, w / 2, h * .95); g.bezierCurveTo(w * .1, h * .95, w * .05, h * .45, w / 2, 0); g.fill();
});
const tUlap = (seed = 1, dark = false) => ctex('ulap-' + seed + dark, 512, 256, (g, w, h) => {
  const r = rng(seed * 13); g.clearRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const x = w * (.12 + r() * .76), y = h * (.35 + r() * .35), rad = 30 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const c = dark ? `${50 + r() * 30 | 0},${56 + r() * 30 | 0},${66 + r() * 30 | 0}` : `${235 + r() * 20 | 0},${235 + r() * 20 | 0},${240 + r() * 15 | 0}`;
    gr.addColorStop(0, `rgba(${c},.9)`); gr.addColorStop(.6, `rgba(${c},.5)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}, true);

// ---------- terrain on a grid that is fine in the middle and coarse far out ----------
const GEO = new Map();
function warpGrid(S, N, a, height, colour, key) {
  if (key && GEO.has(key)) return GEO.get(key);
  const n1 = N + 1, pos = new Float32Array(n1 * n1 * 3), col = new Float32Array(n1 * n1 * 3), uv = new Float32Array(n1 * n1 * 2);
  const f = u => S * Math.sinh(a * u) / Math.sinh(a);
  const c = new THREE.Color();
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = f(i / N * 2 - 1), z = f(j / N * 2 - 1), k = j * n1 + i;
    const y = height(x, z);
    pos.set([x, y, z], k * 3); uv.set([x / 6, z / 6], k * 2);
    colour(x, z, y, c); col.set([c.r, c.g, c.b], k * 3);
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a0 = j * n1 + i, b = a0 + 1, cc = a0 + n1, d = cc + 1; idx.push(a0, cc, b, b, cc, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); g.userData.keep = true;
  if (key) GEO.set(key, g);
  return g;
}
const groundMat = () => mat('lupa-ifugao', () => std(0xffffff, { vertexColors: true, map: tButil(), roughness: .95 }));

// the flat world: o.tuyo 0..1 (green to drought brown), o.hukay pit depth in metres (0 = none)
export function hPatag(x, z, o = {}) {
  let h = .3 * (fbm(x * .03 + 5, z * .03) - .5) + .08 * (fbm(x * .25, z * .25) - .5);
  const d = Math.abs(z - RIVER(x));
  h -= 1.7 * (1 - sstep(RW - .8, RW + 2.4, d)) + .15 * (1 - sstep(0, RW, d));
  if (o.hukay) {
    const r = Math.hypot(x - HUKAY.x, z - HUKAY.z);
    h -= o.hukay * (1 - sstep(1.3, 2.7, r));
    h += .55 * Math.min(1, o.hukay / 1.5) * Math.exp(-((r - 3.5) ** 2) / .9) * (.8 + .4 * vnoise(Math.atan2(z - HUKAY.z, x - HUKAY.x) * 3, 1));
  }
  return h;
}
const GREEN = [new THREE.Color('#5f8f3a'), new THREE.Color('#77a347'), new THREE.Color('#4c7a32')];
const DRY = [new THREE.Color('#b59a5e'), new THREE.Color('#c8ae72'), new THREE.Color('#a08552')];
const MUD = new THREE.Color('#6d5438'), MUDDRY = new THREE.Color('#b9a37a'), DIRT = new THREE.Color('#7a5a3a');
export function lupaPatag(o = {}) {
  const tuyo = o.tuyo ?? 0, hk = o.hukay ?? 0;
  const key = `patag-${tuyo}-${hk}`;
  const c1 = new THREE.Color(), c2 = new THREE.Color();
  const g = warpGrid(520, o.N ?? 300, 4.2, (x, z) => hPatag(x, z, { hukay: hk }), (x, z, y, c) => {
    const n = fbm(x * .08, z * .08, 3), m = vnoise(x * .5, z * .5);
    c1.copy(GREEN[0]).lerp(GREEN[1], n).lerp(GREEN[2], m * .5);
    c2.copy(DRY[0]).lerp(DRY[1], n).lerp(DRY[2], m * .5);
    c.copy(c1).lerp(c2, tuyo);
    const d = Math.abs(z - RIVER(x));
    const bed = 1 - sstep(RW - .2, RW + 1.6, d);
    c.lerp(c1.copy(MUD).lerp(MUDDRY, tuyo), bed);
    if (hk) { const r = Math.hypot(x - HUKAY.x, z - HUKAY.z); c.lerp(DIRT, 1 - sstep(3.5, 5, r)); if (r < 2.4) c.multiplyScalar(lerp(.45, 1, sstep(-hk, 0, y))); }
  }, key);
  const m = mesh(g, groundMat(), false, true);
  return m;
}
// the cracked bed of the dried river: a strip along the river, opacity = how dry
export function bitak(o = {}) {
  const pts = [], uv = [], idx = []; const W = RW + 1.2, x0 = o.x0 ?? -160, x1 = o.x1 ?? 160, n = Math.round((x1 - x0) / .8);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n;
    for (let j = 0; j <= 6; j++) { const v = j / 6, z = RIVER(x) - W + 2 * W * v; let y = hPatag(x, z, { hukay: o.hukay }); if (o.hukay && Math.hypot(x - HUKAY.x, z - HUKAY.z) < 4.6) y = -9; pts.push(x, y + .04, z); uv.push(x / 4.5, v * 1.6); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const a = i * 7 + j, b = a + 7; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const alpha = ctex('bitak-alpha', 16, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000'); gr.addColorStop(.25, '#fff'); gr.addColorStop(.75, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }, false);
  alpha.wrapS = THREE.RepeatWrapping; alpha.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map: tBitak(), color: 0xa89a82, envMapIntensity: .5, alphaMap: alpha, transparent: true, opacity: o.opacity ?? 1, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const me = mesh(g, m, false, true); me.renderOrder = 1;
  // the alpha map needs the strip's v (0..1 across) not the tiled uv: give it its own uv channel
  const uv2 = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= 6; j++) uv2.push(0, j / 6);
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv2, 2)); alpha.channel = 1;
  return me;
}

// the world after the flood: mountains and valleys, the river in a flat valley floor, terraces on the near slopes
export function hLambak(x, z) {
  const d = Math.abs(z - RIVER(x));
  const floor = sstep(14, 70, d);                         // 0 on the valley floor near the river
  let h = 46 * ridged(x * .009 + 3, z * .009 + 1, 5) ** 1.5 + 14 * fbm(x * .025, z * .025);
  h = h * floor;
  for (const M of BUNDOK) { const r = Math.hypot(x - M.x, z - M.z); h = Math.max(h, bundokH(M, r, Math.atan2(z - M.z, x - M.x)) * 1.05); }
  h += .25 * (fbm(x * .3, z * .3) - .5);
  h -= 1.7 * (1 - sstep(RW - .8, RW + 2.4, d)) + .15 * (1 - sstep(0, RW, d));
  // terraces: steps 1.3 m high on the slopes above the valley floor near the middle of the map
  const tm = terraceMask(x, z, h);
  if (tm > 0) { const s = 1.3, q = h / s, fl = Math.floor(q), fr = q - fl; const st = (fl + sstep(.78, 1, fr)) * s; h = lerp(h, st, tm); }
  return h;
}
function terraceMask(x, z, h) { const r = Math.hypot(x, z + 20); return (1 - sstep(70, 130, r)) * sstep(.6, 2.5, h) * (1 - sstep(26, 34, h)); }
const RICE = [new THREE.Color('#8cc63f'), new THREE.Color('#a6d153'), new THREE.Color('#6fae3a')];
const FOREST = [new THREE.Color('#2f5a2a'), new THREE.Color('#3d6c31'), new THREE.Color('#284d26')];
const WALL = new THREE.Color('#5d6b3c'), ROCK = new THREE.Color('#7d7a6e');
export function lupaLambak(o = {}) {
  const c1 = new THREE.Color();
  const g = warpGrid(560, o.N ?? 340, 4.0, hLambak, (x, z, y, c) => {
    const n = fbm(x * .05, z * .05, 3), m = vnoise(x * .4, z * .4);
    c.copy(FOREST[0]).lerp(FOREST[1], n).lerp(FOREST[2], m * .6);
    const d = Math.abs(z - RIVER(x));
    const floor = 1 - sstep(10, 30, d);
    c.lerp(c1.copy(GREEN[0]).lerp(GREEN[1], n), floor);
    const tm = terraceMask(x, z, y);
    if (tm > .3) { const s = 1.3, fr = (y / s) % 1; c.lerp(fr > .03 && fr < .9 ? c1.copy(RICE[0]).lerp(RICE[1], m).lerp(RICE[2], n) : WALL, sstep(.3, .7, tm)); }
    if (y > 44) c.lerp(ROCK, sstep(44, 56, y) * .5);
    c.lerp(MUD, 1 - sstep(RW - .2, RW + 1.6, d));
  }, 'lambak');
  return mesh(g, groundMat(), false, true);
}

// ---------- a mountain (radial mesh: fine at the top, coarse at the foot) ----------
const PINE = [0x2c5a34, 0x356b3a, 0x24492b];
export function bundok(M, o = {}) {
  const key = 'bundok-' + M.name;
  let g = GEO.get(key);
  if (!g) {
    const NR = 90, NA = 120, Rmax = M.r * 2.7, pos = [], col = [], uv = [], idx = [];
    const c = new THREE.Color(), cg = new THREE.Color();
    for (let i = 0; i <= NR; i++) {
      const r = Rmax * (i / NR) ** 1.7;
      for (let j = 0; j <= NA; j++) {
        const a = j / NA * TAU; let y = bundokH(M, r, a); if (i === NR) y -= 1.5;
        const x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, y, z); uv.push((M.x + x) / 6, (M.z + z) / 6);
        const n = fbm(x * .07 + M.seed, z * .07, 3), m = vnoise(x * .35, z * .35);
        c.copy(new THREE.Color(PINE[0])).lerp(new THREE.Color(PINE[1]), n).lerp(new THREE.Color(PINE[2]), m * .7);
        const rock = sstep(.55, .8, fbm(x * .12 + 9, z * .12 + M.seed, 3)) * sstep(6, 16, r) * (1 - sstep(40, 60, r));
        c.lerp(ROCK, rock * .8);
        cg.copy(GREEN[0]).lerp(GREEN[1], m); c.lerp(cg, 1 - sstep(5, 9, r));          // the grassy crown
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.userData.keep = true; GEO.set(key, g);
  }
  const G = new THREE.Group(); G.position.set(M.x, 0, M.z);
  G.add(mesh(g, groundMat(), false, true));
  // pines over the slopes (not on the crown), as one instanced mesh
  if (o.puno !== false) {
    const r = rng(M.seed * 7 + 1), n = o.dami ?? 750;
    const cone = mat('pine-cone', () => std(0xffffff, { roughness: .9, flatShading: true }));
    const geo = pineGeo();
    const inst = new THREE.InstancedMesh(geo, cone, n); inst.castShadow = true; inst.receiveShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), p = V(0, 0, 0), cc = new THREE.Color();
    let k = 0;
    for (let tries = 0; k < n && tries < n * 6; tries++) {
      const rr = (o.min ?? 11) + (r() ** .8) * M.r * 2.2, a = r() * TAU;
      if (fbm(Math.cos(a) * rr * .1 + 3, Math.sin(a) * rr * .1, 2) < .42) continue;      // clearings
      const y = bundokH(M, rr, a), hh = 3 + r() * 4.5;
      p.set(Math.cos(a) * rr, y - .3, Math.sin(a) * rr); s.set(hh * .32, hh, hh * .32); q.setFromAxisAngle(V(0, 1, 0), r() * TAU);
      m4.compose(p, q, s); inst.setMatrixAt(k, m4); inst.setColorAt(k, cc.setHex(PINE[k % 3]).multiplyScalar(.85 + r() * .3)); k++;
    }
    inst.count = k; G.add(inst);
  }
  return G;
}
function pineGeo() { return GEO.get('pine-geo') || (() => { const a = new THREE.ConeGeometry(1, 1, 7); a.translate(0, .5, 0); const b = new THREE.ConeGeometry(.78, .8, 7); b.translate(0, .95, 0); const m = mergeGeos([a, b]); m.userData.keep = true; GEO.set('pine-geo', m); return m; })(); }
// gubat(): pine forest over the land after the flood (not on the terraces or the valley floor), one instanced mesh
export function gubat(o = {}) {
  const r = rng(o.seed ?? 17), n = o.n ?? 3000;
  const cone = mat('pine-cone', () => std(0xffffff, { roughness: .9, flatShading: true }));
  const inst = new THREE.InstancedMesh(pineGeo(), cone, n); inst.castShadow = true; inst.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1), p = V(), cc = new THREE.Color();
  let k = 0;
  for (let i = 0; i < n * 8 && k < n; i++) {
    const x = (r() - .5) * 560, z = (r() - .5) * 560, h = hLambak(x, z);
    if (Math.abs(z - RIVER(x)) < 20 || h < 2.5 || terraceMask(x, z, h) > .12) continue;
    if (fbm(x * .02 + 7, z * .02, 2) < .4) continue;
    const hh = 3 + r() * 5; p.set(x, h - .4, z); sc.set(hh * .32, hh, hh * .32); q.setFromAxisAngle(V(0, 1, 0), r() * TAU);
    m4.compose(p, q, sc); inst.setMatrixAt(k, m4); inst.setColorAt(k, cc.setHex(PINE[k % 3]).multiplyScalar(.85 + r() * .3)); k++;
  }
  inst.count = k; return inst;
}
function mergeGeos(list) {
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g0 of list) { const g = g0.index ? g0 : g0; const p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(nn.getX(i), nn.getY(i), nn.getZ(i)); } if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); off += p.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setIndex(idx); return m;
}

// ---------- water ----------
// tubig({ y, kulay, size, labo }): a water plane at height y; anything below it is hidden by depth, so one plane is the
// river (y about -1.1), the spring's pool or the flood. userData.update(t) moves the waves.
export function tubig(o = {}) {
  const col = o.kulay ?? 0x2f6f86;
  const n = tAlon().clone(); n.needsUpdate = true; n.anisotropy = 16; n.repeat.set((o.size ?? 900) / (o.alon ?? 16), (o.size ?? 900) / (o.alon ?? 16));
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: o.gaspang ?? .2, metalness: .05, normalMap: n, normalScale: new THREE.Vector2(o.lakas ?? .55, o.lakas ?? .55), transparent: true, opacity: o.opacity ?? .93, envMapIntensity: o.kinang ?? .9 });
  const w = mesh(new THREE.PlaneGeometry(o.size ?? 900, o.size ?? 900, 1, 1), m, false, true);
  w.rotation.x = -Math.PI / 2; w.position.set(o.x ?? 0, o.y ?? -1.1, o.z ?? 0); w.renderOrder = 2;
  const sp = o.agos ?? .02;
  w.userData.update = t => { n.offset.set(t * sp, t * sp * .6); };
  return w;
}

// ---------- the village ----------
// bale({ seed }): an Ifugao house on four posts with rat guards, a steep pyramid of thatch, a ladder. Front faces +Z.
export function bale(o = {}) {
  const r = rng(o.seed ?? 1), s = o.laki ?? 1;
  const G = new THREE.Group();
  const wood = mat('bale-kahoy', () => std(0xffffff, { map: T.kahoy(), color: 0x8a6a4a }));
  const dark = mat('bale-dilim', () => std(0x3a2618, { roughness: 1 }));
  const thatch = mat('bale-kugon', () => std(0xffffff, { map: tKugon(), roughness: 1 }));
  const postH = 1.7 * s, room = 2.6 * s;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    G.add(box(.22 * s, postH, .22 * s, wood, x * room * .38, postH / 2, z * room * .38));
    const g = mesh(new THREE.CylinderGeometry(.34 * s, .34 * s, .06 * s, 16), wood); g.position.set(x * room * .38, postH - .25 * s, z * room * .38); G.add(g);   // rat guard
  }
  G.add(box(room, .12 * s, room, wood, 0, postH + .06 * s, 0));                               // floor
  const wall = box(room * .92, 1.0 * s, room * .92, wood, 0, postH + .62 * s, 0); G.add(wall);  // the room (walls lean out in real ones)
  G.add(box(.55 * s, .8 * s, .04, dark, 0, postH + .55 * s, room * .46 + .01));               // the doorway
  // roof: a tall pyramid reaching down over the walls
  const roof = mesh(new THREE.ConeGeometry(room * .95, 3.2 * s, 4, 1), thatch); roof.rotation.y = Math.PI / 4; roof.position.y = postH + 1.05 * s + 1.6 * s; G.add(roof);
  const tip = mesh(new THREE.ConeGeometry(.12 * s, .5 * s, 6), dark); tip.position.y = postH + 1.05 * s + 3.25 * s; G.add(tip);
  // ladder
  const lad = new THREE.Group(); for (const x of [-.22, .22]) lad.add(rod(V(x * s, 0, room * .5 + .8 * s), V(x * s, postH + .1, room * .5 + .05), .04 * s, wood));
  for (let i = 1; i < 5; i++) { const t = i / 5; lad.add(rod(V(-.22 * s, postH * t, room * .5 + .8 * s * (1 - t) + .05 * t), V(.22 * s, postH * t, room * .5 + .8 * s * (1 - t) + .05 * t), .03 * s, wood)); }
  G.add(lad);
  G.userData.harapan = V(0, 0, room * .5 + 1.6 * s); G.userData.taas = postH + 4.4 * s;
  if (o.sindi) { const lm = mat('bale-ilaw', () => std(0x3a2a20, { emissive: 0xffa050, emissiveIntensity: 1.2 })); G.add(box(.5 * s, .7 * s, .02, lm, 0, postH + .55 * s, room * .46 + .02)); }
  return G;
}
// kawayanan({ seed, n }): a clump of bamboo
export function kawayanan(o = {}) {
  const r = rng(o.seed ?? 2), G = new THREE.Group();
  const cane = mat('kawayan', () => std(0x7a9a3a, { roughness: .6 }));
  const leaf = mat('kawayan-dahon', () => std(0x5d8f35, { roughness: .9, flatShading: true, side: THREE.DoubleSide }));
  const n = o.n ?? 9;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r() * .7, h = 5 + r() * 4, lean = .12 + r() * .25;
    const base = V(Math.cos(a) * d, 0, Math.sin(a) * d), top = base.clone().add(V(Math.cos(a) * h * lean, h, Math.sin(a) * h * lean));
    G.add(rod(base, top, .06, cane, 6));
    for (let k = 0; k < 4; k++) { const p = base.clone().lerp(top, .55 + k * .13); const l = mesh(new THREE.IcosahedronGeometry(.6 + r() * .5, 0), leaf); l.position.copy(p).add(V((r() - .5) * .8, 0, (r() - .5) * .8)); l.scale.set(1.4, .45, 1); G.add(l); }
  }
  return G;
}
// pino({ h }): one Cordillera pine
export function pino(o = {}) {
  const h = o.h ?? 6, G = new THREE.Group();
  const bark = mat('pine-bark', () => std(0x4f3a2a, { roughness: 1 }));
  const nd = mat('pine-dahon', () => std(0x2f5f36, { roughness: .9, flatShading: true }));
  G.add(rod(V(0, 0, 0), V(0, h * .5, 0), h * .03, bark, 6));
  for (let i = 0; i < 4; i++) { const c = mesh(new THREE.ConeGeometry(h * (.3 - i * .055), h * .36, 7), nd); c.position.y = h * (.36 + i * .17); G.add(c); }
  return G;
}
// a field of grass tufts (instanced) in a rectangle; colour by dryness
export function damuhan(o = {}) {
  const r = rng(o.seed ?? 4), n = o.n ?? 2500, [x0, x1, z0, z1] = o.area ?? [-30, 30, -30, 6];
  const geo = GEO.get('tuft') || (() => { const g = new THREE.ConeGeometry(.06, .5, 3); g.translate(0, .25, 0); g.userData.keep = true; GEO.set('tuft', g); return g; })();
  const m = mat('tuft', () => std(0xffffff, { roughness: 1, flatShading: true }));
  const inst = new THREE.InstancedMesh(geo, m, n); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), p = V(), c = new THREE.Color();
  const g1 = new THREE.Color('#6f9e3e'), g2 = new THREE.Color('#c2a865');
  let k = 0;
  for (let i = 0; i < n * 2 && k < n; i++) {
    const x = lerp(x0, x1, r()), z = lerp(z0, z1, r());
    if (Math.abs(z - RIVER(x)) < RW + 1.2) continue;
    if (o.iwas && o.iwas(x, z)) continue;
    p.set(x, hPatag(x, z) - .05, z); q.setFromEuler(new THREE.Euler((r() - .5) * .5, r() * TAU, (r() - .5) * .5)); const h = .5 + r() * .9; s.set(1 + r(), h, 1 + r());
    m4.compose(p, q, s); inst.setMatrixAt(k, m4); inst.setColorAt(k, c.copy(g1).lerp(g2, clamp((o.tuyo ?? 0) + (r() - .5) * .3)).multiplyScalar(.8 + r() * .35)); k++;
  }
  inst.count = k; inst.receiveShadow = true; return inst;
}
// the village: houses north of the river, bamboo, trees, a granary. Returns { group, bahay: [positions] }
export const BAHAY_AT = [[-14, -9, .3], [-6, -14, -.2], [3, -11, .1], [11, -16, -.4], [-21, -18, .5], [18, -8, -.3], [-2, -24, .2], [9, -27, 0], [24, -20, -.5], [-28, -10, .4]];
export function nayon(o = {}) {
  const G = new THREE.Group();
  BAHAY_AT.forEach(([x, z, ry], i) => { const b = bale({ seed: i + 1, laki: .95 + (i % 3) * .06, sindi: o.sindi && i % 2 === 0 }); b.position.set(x, hPatag(x, z), z); b.rotation.y = ry; G.add(b); });
  for (const [x, z, s] of [[-30, -2, 1], [30, -4, 2], [-9, -3, 3], [15, -2.5, 4], [-36, -22, 5], [36, -28, 6]]) { const k = kawayanan({ seed: s }); k.position.set(x, hPatag(x, z), z); G.add(k); }
  for (const [x, z, s] of [[-40, -6, 1.1], [40, -12, 1.2], [-18, -34, 1], [28, -38, 1.3], [-48, -30, 1.2], [5, -40, 1.1]]) { const p = puno({ seed: x | 0, laki: s }); p.position.set(x, hPatag(x, z), z); G.add(p); }
  if (o.damo !== false) G.add(damuhan({ tuyo: o.tuyo, area: [-45, 45, -45, 20], n: o.dami ?? 3000, iwas: (x, z) => BAHAY_AT.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 2.2) }));
  return G;
}

// ---------- weather and effects ----------
// ulan({ n, area }): rain streaks in a box that follows a point; userData.update(t, centre)
export function ulan(o = {}) {
  const n = o.n ?? 4000, [W, H, D] = o.area ?? [36, 22, 36], len = o.haba ?? .55;
  const pos = new Float32Array(n * 6); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const r = rng(5), seeds = []; for (let i = 0; i < n; i++) seeds.push([r(), r(), r(), .8 + r() * .4]);
  const m = new THREE.LineBasicMaterial({ color: o.kulay ?? 0xc7d3e0, transparent: true, opacity: o.opacity ?? .55, depthWrite: false, fog: true });
  const L = new THREE.LineSegments(g, m); L.frustumCulled = false; L.renderOrder = 3;
  const wind = o.hangin ?? .25, sp = o.bilis ?? 16;
  L.userData.update = (t, c) => {
    for (let i = 0; i < n; i++) {
      const [a, b, d, v] = seeds[i];
      const y = H - ((t * sp * v + b * H) % H);
      const x = c.x + (a - .5) * W + y * wind, z = c.z + (d - .5) * D;
      pos.set([x, c.y + y - H * .45, z, x - wind * len, c.y + y - H * .45 + len, z], i * 6);
    }
    g.attributes.position.needsUpdate = true;
  };
  return L;
}
// kidlat(a, b, seed): a jagged lightning bolt between two points (white, glowing); show it for a flash
export function kidlat(a, b, seed = 1) {
  const r = rng(seed), pts = [a.clone()]; const n = 14;
  for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); p.x += (r() - .5) * 6; p.z += (r() - .5) * 3; pts.push(p); }
  pts.push(b.clone());
  const G = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xeef4ff, toneMapped: false, fog: false });
  for (let i = 0; i < pts.length - 1; i++) G.add(rod(pts[i], pts[i + 1], .35, m, 4));
  // a branch
  const k = 6; const bp = [pts[k].clone()]; for (let i = 1; i < 6; i++) { const p = bp[i - 1].clone().add(V(3 + r() * 3, -(b.y - a.y) / -n * 1.0 - 3, (r() - .5) * 2)); bp.push(p); }
  for (let i = 0; i < bp.length - 1; i++) G.add(rod(bp[i], bp[i + 1], .2, m, 4));
  G.children.forEach(c => { c.castShadow = false; c.receiveShadow = false; });
  return G;
}
// ulapan({ y, n, dark, area }): a ceiling of cloud sprites
export function ulapan(o = {}) {
  const G = new THREE.Group(), r = rng(o.seed ?? 9), n = o.n ?? 40, [W, D] = o.area ?? [500, 500];
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: tUlap(1 + i % 4, !!o.dark), transparent: true, opacity: (o.opacity ?? .9) * (.6 + r() * .4), depthWrite: false, fog: true, color: o.kulay ?? 0xffffff });
    const s = new THREE.Sprite(m); const w = 60 + r() * 90; s.scale.set(w, w * .5, 1);
    s.position.set((o.x ?? 0) + (r() - .5) * W, (o.y ?? 60) + (r() - .5) * 12, (o.z ?? 0) + (r() - .5) * D); s.userData.v = (r() - .5) * 2; G.add(s);
  }
  G.userData.update = t => G.children.forEach(s => { s.position.x += 0; s.material.rotation = 0; });
  return G;
}
// apoy({ laki }): a campfire with logs, flickering flames, a warm light and sparks; userData.update(t)
export function apoy(o = {}) {
  const s = o.laki ?? 1, G = new THREE.Group();
  const log = mat('troso', () => std(0x4a3020, { roughness: 1 }));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; G.add(rod(V(Math.cos(a) * .55 * s, .05, Math.sin(a) * .55 * s), V(Math.cos(a) * .08 * s, .35 * s, Math.sin(a) * .08 * s), .07 * s, log, 6)); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; const st = mesh(new THREE.DodecahedronGeometry(.16 * s, 0), mat('bato-abo', () => std(0x6f6a62, { roughness: 1, flatShading: true }))); st.position.set(Math.cos(a) * .75 * s, .08, Math.sin(a) * .75 * s); G.add(st); }
  const fl = []; const fm = () => new THREE.SpriteMaterial({ map: tSulo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: 0xffffff });
  for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(fm()); sp.center.set(.5, .05); G.add(sp); fl.push(sp); }
  const glow = glowSprite(0xff8a30, 4.5 * s, .55); glow.position.y = .6 * s; G.add(glow);
  const light = new THREE.PointLight(0xff9040, (o.lakas ?? 40) * s, 40 * s, 1.6); light.position.y = 1.1 * s; light.castShadow = !!o.anino; G.add(light);
  const sparks = []; for (let i = 0; i < 18; i++) { const sp = glowSprite(0xffc060, .12 * s, 1); G.add(sp); sparks.push(sp); }
  G.userData.update = t => {
    fl.forEach((sp, i) => { const k = 1 + .25 * Math.sin(t * (9 + i * 2.3) + i * 1.7) + .12 * Math.sin(t * 23 + i); sp.scale.set(.75 * s * (1 - i * .08) * (1 + .1 * Math.sin(t * 7 + i)), 1.5 * s * k * (1 - i * .07), 1); sp.position.set(Math.sin(i * 2.1) * .14 * s, .12 * s, Math.cos(i * 1.7) * .14 * s); sp.material.rotation = .12 * Math.sin(t * 5 + i); });
    light.intensity = (o.lakas ?? 40) * s * (1 + .18 * Math.sin(t * 17) + .1 * Math.sin(t * 29 + 1));
    sparks.forEach((sp, i) => { const ph = (t * .6 + i / sparks.length) % 1; sp.position.set(Math.sin(i * 3.7 + t * .8) * .4 * s * ph, (.3 + ph * 3.2) * s, Math.cos(i * 2.3 + t) * .4 * s * ph); sp.material.opacity = (1 - ph) * .9; });
    glow.material.opacity = .5 + .1 * Math.sin(t * 13);
  };
  G.userData.light = light;
  return G;
}
// bulwak(): the spring bursting out of the pit: a column of water, spray falling back, foam; userData.update(t, k) with
// k 0..1 the strength (height), at the pit's centre
export function bulwak(o = {}) {
  const G = new THREE.Group();
  const wm = mat('bulwak-tubig', () => new THREE.MeshStandardMaterial({ color: 0x9fc9d8, roughness: .1, transparent: true, opacity: .7, emissive: 0x3a6a7a, emissiveIntensity: .25, depthWrite: false }));
  const fm = mat('bula', () => std(0xf4f8fa, { roughness: .6, transparent: true, opacity: .85 }));
  const cols = []; for (let i = 0; i < 4; i++) { const c = mesh(new THREE.CylinderGeometry(.35 + i * .18, .9 + i * .25, 1, 16, 6, true), wm, false, false); c.renderOrder = 3; G.add(c); cols.push(c); }
  const foam = mesh(new THREE.TorusGeometry(1.6, .35, 8, 24), fm, false, false); foam.rotation.x = Math.PI / 2; G.add(foam);
  const drops = []; const r = rng(3);
  const dm = () => new THREE.SpriteMaterial({ map: T.glow(), color: 0xdff2fa, transparent: true, depthWrite: false, opacity: .9 });
  for (let i = 0; i < 160; i++) { const sp = new THREE.Sprite(dm()); G.add(sp); drops.push([sp, r(), r(), r()]); }
  const mist = glowSprite(0xcfe8f2, 6, .25); G.add(mist);
  G.userData.update = (t, k) => {
    const H = 9 * k;
    cols.forEach((c, i) => { const h = H * (1 - i * .2) * (1 + .06 * Math.sin(t * 9 + i)); c.scale.set(1 + .08 * Math.sin(t * 13 + i * 2), Math.max(.01, h), 1 + .08 * Math.cos(t * 11 + i)); c.position.y = h / 2 - .3; c.visible = k > .01; });
    foam.scale.setScalar(.6 + k * .8 + .05 * Math.sin(t * 7)); foam.position.y = .05; foam.visible = k > .01;
    drops.forEach(([sp, a, b, c]) => {
      const life = 1.4, ph = ((t + a * life) % life) / life, ang = b * TAU, v = (3 + c * 4) * k;
      const x = Math.cos(ang) * v * ph * 1.2, z = Math.sin(ang) * v * ph * 1.2, y = H * (.7 + .3 * c) + (v * 1.2) * ph * life - 9.8 * (ph * life) ** 2 * 1.6;
      sp.position.set(x, Math.max(-.2, y), z); const sz = (.25 + c * .35) * (k > .01 ? 1 : 0); sp.scale.set(sz, sz, 1); sp.material.opacity = .85 * (1 - ph * .5);
    });
    mist.position.y = H * .6; mist.scale.setScalar(4 + 8 * k); mist.material.opacity = .25 * k;
  };
  return G;
}
// tatak('AMUYAO'): a name label in the channel's gold with a dark outline, always facing the camera (height in metres)
export function tatak(text, o = {}) {
  const cv = document.createElement('canvas'); const fsz = 150; cv.width = 1400; cv.height = 260; const g = cv.getContext('2d');
  g.font = `900 ${fsz}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(1360, g.measureText(text).width + 120);
  if (o.likod !== false) { g.fillStyle = 'rgba(20,16,40,.72)'; g.beginPath(); g.roundRect((1400 - w) / 2, 30, w, 200, 100); g.fill(); g.strokeStyle = '#ecbd52'; g.lineWidth = 10; g.stroke(); }
  g.lineWidth = 22; g.strokeStyle = '#1b1430'; g.lineJoin = 'round'; g.strokeText(text, 700, 136); g.fillStyle = o.kulay ?? '#ecbd52'; g.fillText(text, 700, 136);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
  const h = o.laki ?? 2; sp.scale.set(h * 1400 / 260, h, 1); sp.renderOrder = 20; sp.center.set(.5, 0);
  return sp;
}
// a big river rock (Maknongan appears on it)
export function batoMalaki(o = {}) {
  const s = o.laki ?? 1, G = new THREE.Group();
  const m = mat('bato-malaki', () => std(0x8a8478, { roughness: .95, flatShading: true }));
  const g = new THREE.DodecahedronGeometry(1.4 * s, 1); const p = g.attributes.position; const r = rng(4);
  for (let i = 0; i < p.count; i++) { const k = .82 + .3 * vnoise(p.getX(i) * 1.3 + 3, p.getZ(i) * 1.3 + p.getY(i)); p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * .7, p.getZ(i) * k); }
  g.computeVertexNormals();
  const b = mesh(g, m); b.position.y = .55 * s; G.add(b);
  G.userData.taas = 1.4 * s;                       // the top, where someone stands
  return G;
}
// kawayan na may bigas: a bamboo tube split open lengthwise, rice inside; lies along X, centre at origin
export function kawayanBigas(o = {}) {
  const G = new THREE.Group(), L = o.haba ?? 1.2, R = .11;
  const cane = mat('kawayan-close', () => std(0x86a83f, { roughness: .45 }));
  const inner = mat('kawayan-loob', () => std(0xe8dcb0, { roughness: .8, side: THREE.DoubleSide }));
  const half = mesh(new THREE.CylinderGeometry(R, R, L, 24, 1, true, 0, Math.PI), cane); half.rotation.z = Math.PI / 2; half.rotation.x = Math.PI; G.add(half);
  const halfIn = mesh(new THREE.CylinderGeometry(R * .93, R * .93, L, 24, 1, true, 0, Math.PI), inner); halfIn.rotation.z = Math.PI / 2; halfIn.rotation.x = Math.PI; G.add(halfIn);
  for (const x of [-L / 2, -L / 6, L / 6, L / 2]) { const n = mesh(new THREE.TorusGeometry(R, .012, 6, 24), cane); n.rotation.y = Math.PI / 2; n.position.x = x; G.add(n); }
  // rice: small white grains piled in the trough, some spilling out
  const gr = new THREE.SphereGeometry(.012, 6, 4); gr.scale(1.8, 1, 1);
  const rm = mat('bigas', () => std(0xf7f3e6, { roughness: .5, emissive: 0x2a2620, emissiveIntensity: .2 }));
  const n = 900, inst = new THREE.InstancedMesh(gr, rm, n), r = rng(8), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), p = V();
  for (let i = 0; i < n; i++) {
    const spill = i > n * .8; const x = spill ? L / 2 + r() * .35 : (r() - .5) * L * .96;
    const a = Math.PI * (.15 + r() * .7); const rr = r() * R * .85;
    p.set(x, spill ? -R + r() * .03 : -Math.sin(a) * rr * .6 - .01, spill ? (r() - .5) * .3 : Math.cos(a) * rr);
    q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)); m4.compose(p, q, s); inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true; G.add(inst);
  G.userData.bigas = inst;
  return G;
}
