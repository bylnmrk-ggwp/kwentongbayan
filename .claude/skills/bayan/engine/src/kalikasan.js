// Nature for the bayan engine (the toon look: canopies of clumped round blobs, flat greens and teals, ink outlines).
// Big trees: balete (an old fig with buttress roots, a hollow, hanging aerial roots, a rope swing, fireflies), niyog
// (coconut palm), saging (banana), mangga (mango), akasya (a huge umbrella rain tree), punoGubat (plain forest trees),
// kawayanKumpol (a clump of bamboo).
// Places: gubat2 / kagubatanGabi (tropical forest, balete forest, coconut grove; a horror night), palayan (rice paddies
// with dikes to walk on) and palayanCrossSection, ilog2 (a river with banks, reeds, rocks, lily pads) with alon
// (ripple rings), bundok2 (a sunset backdrop of layered hills and a volcano). Small things: damo2 (grass and
// wildflowers), bato / batuhan (rocks), alitaptap (fireflies), sinagLiwanag (light shafts), suloKawayan (a bamboo torch).
// Units are metres, +Y up. Every builder returns a THREE.Group (or Object3D); call userData.update(t) for what moves.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mat, std, mesh, box, rod, T, glowSprite, SKIES, ctex } from './bayan.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);
const PI = Math.PI, TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const UP = new THREE.Vector3(0, 1, 0);

// ---------- noise ----------
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, oct = 4) { let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); n += a; a *= .5; f *= 2.03; } return s / n; }

// ---------- geometry helpers ----------
const GEO = new Map();
function keepGeo(key, make) { let g = GEO.get(key); if (!g) { g = make(); g.userData.keep = true; GEO.set(key, g); } return g; }
// non-indexed with position, normal and color (uv only when asked), so pieces can be merged
function prep(g, color, keepUv = false) {
  const h = g.index ? g.toNonIndexed() : g;
  if (!keepUv && h.attributes.uv) h.deleteAttribute('uv');
  if (!h.attributes.normal) h.computeVertexNormals();
  if (!h.attributes.color) {
    const n = h.attributes.position.count, a = new Float32Array(n * 3), c = color?.isColor ? color : C(color ?? 0xffffff);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    h.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return h;
}
// recolour a prepped geometry: fn(x, y, z, ny, color) changes the colour in place
function shade(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, col = g.attributes.color, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.setRGB(col.getX(i), col.getY(i), col.getZ(i)); fn(p.getX(i), p.getY(i), p.getZ(i), n.getY(i), c); col.setXYZ(i, c.r, c.g, c.b); }
  return g;
}
function merge(list) {
  list = list.filter(Boolean).map(g => g.index ? g.toNonIndexed() : g);
  if (!list.length) return null;
  const names = Object.keys(list[0].attributes).filter(k => list.every(g => g.attributes[k]));
  for (const g of list) for (const k of Object.keys(g.attributes)) if (!names.includes(k)) g.deleteAttribute(k);
  return mergeGeometries(list, false);
}
// a plane's uv in metres / per (so tiled textures keep their scale)
function uvM(g, w, h, per = 3) { const a = g.attributes.uv.array; for (let i = 0; i < a.length; i += 2) { a[i] *= w / per; a[i + 1] *= h / per; } return g; }
// a round blob
function blobGeo(p, r, c, det = 2, sy = 1) {
  const g = new THREE.IcosahedronGeometry(r, det); g.deleteAttribute('uv');
  if (sy !== 1) g.scale(1, sy, 1);
  g.translate(p.x, p.y, p.z); return prep(g, c);
}
// a canopy of blobs [{ p, r, c, sy }], darker underneath (the toon "broccoli")
function canopyGeo(blobs, o = {}) {
  const g = merge(blobs.map(b => blobGeo(b.p, b.r, b.c, o.det ?? 2, b.sy ?? 1)));
  let y0 = Infinity, y1 = -Infinity; for (const b of blobs) { y0 = Math.min(y0, b.p.y - b.r); y1 = Math.max(y1, b.p.y + b.r); }
  const lo = o.dilim ?? .58;
  return shade(g, (x, y, z, ny, c) => c.multiplyScalar(lerp(lo, 1.06, sstep(y0, y1, y)) * (.92 + .08 * ny)));
}
// a tube along points with an elliptical section; rf(k) -> [half-width sideways, half-height]; the frame is carried
// along the curve so a root lying flat keeps its tall side up. o.kulay(k, color) colours each ring.
function tubo(pts, rf, o = {}) {
  const cur = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = cur.getLength();
  const nT = o.seg ?? Math.max(6, Math.round(len * (o.dens ?? 3))), nR = o.rad ?? 10;
  const pos = [], nor = [], col = [], idx = [];
  const t = V(), side = V(), u = V(), p = V(), q = V(), cc = C(0xffffff);
  for (let i = 0; i <= nT; i++) {
    const k = i / nT; cur.getPointAt(k, p); cur.getTangentAt(k, t);
    if (i === 0) { side.crossVectors(t, UP); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); }
    else { side.addScaledVector(t, -side.dot(t)); if (side.lengthSq() < 1e-8) side.crossVectors(t, UP); side.normalize(); }
    u.crossVectors(side, t).normalize();
    const [a, b] = rf(k); if (o.kulay) o.kulay(k, cc);
    for (let j = 0; j <= nR; j++) {
      const an = j / nR * TAU, c = Math.cos(an), s = Math.sin(an);
      pos.push(p.x + side.x * c * a + u.x * s * b, p.y + side.y * c * a + u.y * s * b, p.z + side.z * c * a + u.z * s * b);
      q.copy(side).multiplyScalar(c / Math.max(a, 1e-4)).addScaledVector(u, s / Math.max(b, 1e-4)).normalize();
      nor.push(q.x, q.y, q.z); col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < nT; i++) for (let j = 0; j < nR; j++) { const a = i * (nR + 1) + j, b = a + nR + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const out = g.toNonIndexed(); out.userData.curve = cur; return out;
}
// a frustum between two points (a segment of a palm or bamboo stem): radii ra at a, rb at b, with caps
function frustum(a, b, ra, rb, c, seg = 12) {
  const d = b.clone().sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1, false); g.deleteAttribute('uv');
  const m4 = new THREE.Matrix4().compose(a.clone().addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1));
  g.applyMatrix4(m4); return prep(g, c);
}
// a leaf ribbon along +X from the origin: y = L (rise k - fall k^2), half-width hw, edges folded down by tupi * width;
// uv: u from u0 (one edge) to u1 (the other), v = k (0 at the base, 1 at the tip). For alpha-cut leaf textures.
function lasoGeo(L, rise, fall, hw, u0, u1, o = {}) {
  const n = o.seg ?? 10, pos = [], uv = [], idx = [], tupi = o.tupi ?? .3;
  for (let i = 0; i <= n; i++) {
    const k = i / n, cv = o.kurba ?? (k => [L * k, L * (rise * k - fall * k * k)]), [x, y] = cv(k), [xa, ya] = cv(Math.max(0, k - .01)), [xb, yb] = cv(Math.min(1, k + .01));
    const tx = xb - xa, ty = yb - ya, tl = Math.hypot(tx, ty), nx = -ty / tl, ny = tx / tl;
    const w = hw * (o.prof ? o.prof(k) : 1), d = w * tupi, z = (o.ikid ?? 0) * k * k;
    pos.push(x - nx * d, y - ny * d, -w + z, x, y, z, x - nx * d, y - ny * d, w + z);
    uv.push(u0, k, (u0 + u1) / 2, k, u1, k);
  }
  for (let i = 0; i < n; i++) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
// thin blades (grass, rice, reeds) into list: a tuft of n blades from the origin, coloured c0 at the base to c1 at the tip
function talim(list, o) {
  const r = o.r, n = o.n ?? 7, seg = o.seg ?? 3, c0 = C(o.c0), c1 = C(o.c1), cc = C(0xffffff);
  for (let b = 0; b < n; b++) {
    const az = (b / n) * TAU + r() * .8, h = o.h * (.7 + r() * .5), lean = (o.lean ?? .3) * (.5 + r()), w = (o.w ?? .02) * (.8 + r() * .4);
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, droop = o.droop ?? 0;
    const pos = [], col = [];
    const P = k => { const out = lean * h * k ** 1.6 + droop * h * k ** 3 * .6; return [dx * out, h * k - droop * h * k ** 3 * .5, dz * out]; };
    for (let i = 0; i < seg; i++) {
      const k0 = i / seg, k1 = (i + 1) / seg, [x0, y0, z0] = P(k0), [x1, y1, z1] = P(k1), w0 = w * (1 - .85 * k0), w1 = w * (1 - .85 * k1);
      const A = [x0 - sx * w0, y0, z0 - sz * w0], B = [x0 + sx * w0, y0, z0 + sz * w0], Cc = [x1 - sx * w1, y1, z1 - sz * w1], D = [x1 + sx * w1, y1, z1 + sz * w1];
      pos.push(...A, ...B, ...Cc, ...Cc, ...B, ...D);
      const ca = cc.copy(c0).lerp(c1, k0).clone(), cb = cc.copy(c0).lerp(c1, k1).clone();
      for (const c of [ca, ca, cb, cb, ca, cb]) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    // blades are lit like the ground under them: normals lean up so both faces read the same
    const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { const v = V(nn.getX(i), nn.getY(i), nn.getZ(i)); if (v.y < 0) v.negate(); v.y += 1.2; v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
    list.push(g);
  }
  return list;
}

// ---------- materials ----------
const kahoyMat = () => mat('kal-kahoy', () => std(0xffffff, { vertexColors: true, roughness: .95 }));
const dahonMat = () => mat('kal-dahon', () => std(0xffffff, { vertexColors: true, roughness: .85 }));
const palapaMat = () => mat('kal-palapa-m', () => std(0xffffff, { map: tPalapa(), alphaTest: .5, side: THREE.DoubleSide, roughness: .8 }));
const sagingMat = () => mat('kal-saging-m', () => std(0xffffff, { map: tSaging(), alphaTest: .5, side: THREE.DoubleSide, roughness: .75 }));
// wind: one shared clock moves every swaying field (grass, rice, reeds): set by their userData.update(t)
const HANGIN = { value: 0 };
const SWAY = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
float kalH = max( transformed.y, 0.0 );
float kalW = sin( uKalT * 1.6 + mvPosition.x * .31 + mvPosition.z * .17 ) * .7 + sin( uKalT * 2.7 + mvPosition.x * .9 - mvPosition.z * .43 ) * .3;
mvPosition.xz += vec2( 1.0, .45 ) * kalW * uKalSway * kalH * kalH;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
function swayMat(key, amp, o = {}) {
  return mat(key, () => {
    const m = std(0xffffff, { vertexColors: true, roughness: .9, side: THREE.DoubleSide, ...o });
    m.onBeforeCompile = sh => { sh.uniforms.uKalT = HANGIN; sh.uniforms.uKalSway = { value: amp }; sh.vertexShader = 'uniform float uKalT;\nuniform float uKalSway;\n' + sh.vertexShader.replace('#include <project_vertex>', SWAY); };
    m.customProgramCacheKey = () => key;
    return m;
  });
}
// grass, rice and reeds hide the ink lines behind them but get none of their own (ink.js treats a mesh with a
// customDepthMaterial like a person card); with hundreds of tufts their own outlines would be a black scribble
const DEPTH = new THREE.MeshDepthMaterial();
function walangGuhit(o) { o.customDepthMaterial = DEPTH; return o; }

// ---------- textures ----------
// coconut frond atlas: three slots across (young, mature, dry); v runs from the base (0) to the tip (1)
const tPalapa = () => ctex('kal-palapa', 384, 1024, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const SLOT = [['#7cb648', '#5b9a38', '#cfdc8a'], ['#4f8f3b', '#3b742f', '#a9c063'], ['#b48c52', '#8d6a3c', '#d8bd84']];
  const Y = v => (1 - v) * h;
  SLOT.forEach(([fill, vein, rach], s) => {
    const cx = s * 128 + 64, hw = v => 58 * Math.pow(Math.sin(PI * clamp(v * 1.02)), .55) * (1 - .25 * v);
    const n = 17;
    for (const sd of [-1, 1]) {
      g.beginPath(); g.moveTo(cx, Y(.02));
      for (let j = 0; j < n; j++) {
        const v0 = .04 + j / n * .93, v1 = .04 + (j + 1) / n * .93;
        g.lineTo(cx + sd * hw(v0) * .3, Y(v0));
        g.lineTo(cx + sd * hw(v0 + .03), Y(Math.min(.99, v1 + .02)));
      }
      g.lineTo(cx, Y(.995)); g.closePath(); g.fillStyle = fill; g.fill();
      g.strokeStyle = vein; g.lineWidth = 2.5;
      for (let j = 0; j < n; j++) { const v0 = .04 + j / n * .93, v1 = .04 + (j + 1) / n * .93; g.beginPath(); g.moveTo(cx, Y(v0 - .005)); g.lineTo(cx + sd * hw(v0 + .03) * .9, Y(Math.min(.99, v1 + .015))); g.stroke(); }
    }
    g.strokeStyle = rach; g.lineCap = 'round';
    g.lineWidth = 8; g.beginPath(); g.moveTo(cx, Y(0)); g.lineTo(cx, Y(.5)); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(cx, Y(.5)); g.lineTo(cx, Y(.98)); g.stroke();
  });
});
// banana leaf atlas: two slots (green, dry), a petiole then a big blade torn along its veins
const tSaging = () => ctex('kal-saging', 512, 1024, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const Y = v => (1 - v) * h;
  [['#6aac3c', '#3f7f2a', '#d6e89c', '#89c255'], ['#b9964f', '#86662f', '#e3cd8e', '#cfae68']].forEach(([fill, edge, rib, vein], s) => {
    const cx = s * 256 + 128, hw = v => v < .16 ? 9 : 9 + 108 * Math.pow(Math.sin(PI * clamp((v - .16) / .84)), .38);
    g.beginPath();
    for (let i = 0; i <= 120; i++) { const v = i / 120; g.lineTo(cx - hw(v), Y(v)); }
    for (let i = 120; i >= 0; i--) { const v = i / 120; g.lineTo(cx + hw(v), Y(v)); }
    g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = edge; g.stroke();
    g.strokeStyle = vein; g.lineWidth = 2;
    for (let v = .19; v < .96; v += .022) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx, Y(v)); g.lineTo(cx + sd * hw(v + .035) * .96, Y(v + .035)); g.stroke(); }
    g.strokeStyle = rib; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, Y(0)); g.lineTo(cx, Y(.97)); g.stroke();
    // tears: slits from the edge toward the midrib, along the veins
    g.globalCompositeOperation = 'destination-out'; const r = rng(31 + s);
    for (let k = 0; k < (s ? 26 : 16); k++) {
      const v = .24 + r() * .7, sd = r() < .5 ? -1 : 1, d = .3 + r() * .6, e = hw(v + .035);
      g.lineWidth = 3 + r() * 4; g.beginPath(); g.moveTo(cx + sd * e * 1.08, Y(v + .035 * 1.03)); g.lineTo(cx + sd * (e * (1 - d) + 10), Y(v + .035 * (1 - d))); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  });
});
// grain to break up flat ground colours (multiplied)
const tButil = () => ctex('kal-butil', 512, 512, (g, w, h) => {
  const r = rng(53); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
  // blotches drawn wrapped round the edges, so the texture tiles without seams
  for (let i = 0; i < 70; i++) {
    const x0 = r() * w, y0 = r() * h, rad = 20 + r() * 90, cs = r() < .5 ? 'rgba(255,255,255,.22)' : 'rgba(110,110,110,.2)';
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const x = x0 + dx, y = y0 + dy; if (x + rad < 0 || x - rad > w || y + rad < 0 || y - rad > h) continue; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, cs); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  }
  for (let i = 0; i < 16000; i++) { const c = 160 + r() * 95 | 0; g.fillStyle = `rgba(${c},${c},${c},.45)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
});
// a soft cloud puff for mist and smoke
const tUsok = () => ctex('kal-usok', 256, 128, (g, w, h) => {
  const r = rng(19); g.clearRect(0, 0, w, h);
  for (let i = 0; i < 34; i++) { const x = w * (.15 + r() * .7), y = h * (.3 + r() * .4), rad = 18 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
});
// gentle ripples for still water (a tiling normal map)
const tAlonN = () => ctex('kal-alon-n', 256, 256, (g, w, h) => {
  const waves = [[3, 1, 0, 1], [1, 4, 1.3, .8], [5, -2, 2.1, .5], [-2, 7, .7, .35], [8, 3, 2.9, .25], [11, -5, 1.1, .15], [-7, -9, .4, .12]];
  const img = g.createImageData(w, h), n = V();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let dx = 0, dy = 0;
    for (const [a, b, ph, A] of waves) { const c = A * Math.cos(TAU * (a * x / w + b * y / h) + ph); dx += c * a; dy += c * b; }
    n.set(-dx * .05, -dy * .05, 1).normalize(); const i = (y * w + x) * 4;
    img.data[i] = (n.x * .5 + .5) * 255; img.data[i + 1] = (n.y * .5 + .5) * 255; img.data[i + 2] = (n.z * .5 + .5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, { srgb: false });
const hex = n => '#' + (typeof n === 'number' ? n.toString(16).padStart(6, '0') : new THREE.Color(n).getHexString());
// the stage's sky as an equirectangular picture, so glossy water reflects the right sky (with the sun or moon)
export function langitEnv(oras = 'araw') {
  const p = SKIES[oras] ?? SKIES.araw;
  const t = ctex('kal-langit-' + oras, 512, 256, (g, w, h) => {
    const top = C(p.top), mid = C(p.mid), hor = C(p.hor), c = C(0);
    for (let y = 0; y < h; y++) {
      const yy = Math.sin((.5 - (y + .5) / h) * PI);
      c.copy(hor).lerp(mid, sstep(-.02, .25, yy)).lerp(top, sstep(.2, .85, yy));
      if (yy < 0) c.multiplyScalar(lerp(1, .55, sstep(0, -.3, yy)));
      g.fillStyle = '#' + c.getHexString(); g.fillRect(0, y, w, 1);
    }
    const sun = oras === 'gabi' ? V(...(p.moonDir ?? [-.35, .55, -.75])) : V(...p.dir);
    sun.normalize();
    const u = Math.atan2(sun.z, sun.x) / TAU + .5, v = Math.asin(sun.y) / PI + .5, x = u * w, y = (1 - v) * h;
    const rad = oras === 'gabi' ? 10 : oras === 'araw' || oras === 'tuyo' ? 26 : 60, col = oras === 'gabi' ? '255,250,230' : oras === 'araw' || oras === 'tuyo' ? '255,252,235' : '255,214,150';
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(.25, `rgba(${col},.7)`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
// dark glossy water that reflects the sky of the hour
export function tubigMat(o = {}) {
  const oras = o.oras ?? 'araw', col = o.kulay ?? 0x1f3a44;
  return mat(`kal-tubig-${oras}-${col}-${o.kinang ?? 1}-${o.opacity ?? .93}-${o.metal ?? .45}-${o.gaspang ?? .07}`, () => {
    const n = tAlonN();
    return new THREE.MeshStandardMaterial({ color: col, roughness: o.gaspang ?? .07, metalness: o.metal ?? .45, envMap: langitEnv(oras), envMapIntensity: o.kinang ?? 1,
      normalMap: n, normalScale: new THREE.Vector2(.22, .22), transparent: true, opacity: o.opacity ?? .93 });
  });
}

// ---------- bake: a built tree into merged geometry per material (for instanced forests) ----------
function bake(G) {
  G.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), byMat = new Map(), m4 = new THREE.Matrix4(), im = new THREE.Matrix4();
  G.traverse(o => {
    if (!o.isMesh || !o.visible || o.isSprite) return;
    if (o.material.transparent && !o.userData.bake) return;
    // instance colours become vertex colours, under a vertex-coloured copy of the material
    const vc = o.isInstancedMesh && o.instanceColor, M = vc ? (o.material.userData.vc ??= Object.assign(o.material.clone(), { vertexColors: true })) : o.material, ic = new THREE.Color();
    const add = (mtx, i) => {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(mtx);
      if (vc) { o.getColorAt(i, ic); const n = g.attributes.position.count, old = g.attributes.color, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = ic.r * (old ? old.getX(k) : 1); a[k * 3 + 1] = ic.g * (old ? old.getY(k) : 1); a[k * 3 + 2] = ic.b * (old ? old.getZ(k) : 1); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      if (!byMat.has(M)) byMat.set(M, []); byMat.get(M).push(g);
    };
    m4.multiplyMatrices(inv, o.matrixWorld);
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); add(im.clone().premultiply(m4), i); }
    else add(m4.clone());
  });
  const out = [];
  for (const [m, list] of byMat) { const g = merge(list); g.userData.keep = true; out.push([m, g]); }
  return out;
}

// ======================================================================================================
// TREES
// ======================================================================================================
const BARK_BALETE = ['#857766', '#76695b', '#8f8170', '#6c5f52'];
const DAHON_DILIM = ['#2e5b3b', '#34653f', '#264c34', '#3c6d45', '#2f5f4a'];

// balete({ seed, laki, ugat, lubid, alitaptap, det }): a huge old strangler fig. A trunk of twisted, merged buttress
// roots (about 6 m across at the ground) with a hollow at the front (+Z) between two roots, a wide dark canopy (top
// about 13 m, 16 m across), hanging aerial roots that sway, a few that reached the ground and became pillars.
// lubid: a rope swing on a low limb to the front right (userData.lubid: the swing, rotate .rotation.x; its seat is
// lubid.userData.upuan, local). alitaptap: true or a count of fireflies around it.
// userData: update(t) (roots sway, fireflies), butas (a spot in front of the dark hollow), ugat (InstancedMesh of
// the hanging roots), taas, lapad. Positions are in the tree's own frame (scaled by laki).
export function balete(o = {}) {
  const r = rng(o.seed ?? 11), s = o.laki ?? 1, det = o.det ?? 3;
  const G = new THREE.Group(), S = new THREE.Group(); S.scale.setScalar(s); G.add(S);
  const wood = [], blobs = [], hang = [];
  const P = (rad, y, a) => V(Math.cos(a) * rad, y, Math.sin(a) * rad);
  const barkC = i => C(BARK_BALETE[i % BARK_BALETE.length]);
  const barkK = (base) => (k, c) => c.copy(base).multiplyScalar(lerp(.62, 1, sstep(0, .22, k)) * (1 + .06 * Math.sin(k * 40)));
  // the core behind the strands; the hollow is a dark arch on its front (see below)
  const core = new THREE.CylinderGeometry(.92, 1.06, 2.5, 20, 1, true); core.translate(0, .95, 0);
  wood.push(prep(core, C('#5c5045')));
  const core2 = new THREE.CylinderGeometry(.7, .93, 6.0, 16, 1, true); core2.translate(0, 2.1 + 3.0, 0); wood.push(prep(core2, C('#6a5c4f')));
  // strands: buttress roots that rise, twist round the trunk and part into the limbs; the two beside the hollow lean
  // in over it into a pointed arch
  const nS = o.ugatPuno ?? 12, gap = .62, tw = .95, limbs = [];
  for (let i = 0; i < nS; i++) {
    const a0 = PI / 2 + gap + (i / (nS - 1)) * (TAU - 2 * gap) + (i && i < nS - 1 ? (r() - .5) * .12 : 0);
    const arch = i === 0 ? -1 : i === nS - 1 ? 1 : 0;
    const ang = y => a0 + arch * (gap - .1) * sstep(.6, 2.65, y) + tw * sstep(arch ? 2.8 : 2.0, 6.2, y);   // the arch closes at about 2.6 m
    const R0 = 2.2 + r() * 1.4, isLimb = i % 5 !== 2;
    const pts = [[R0 + .5, -.4], [R0, .02], [R0 * .6, .55], [1.26, 1.5], [arch ? 1.12 : 1.16, 2.7], [1.06, 3.8], [.96, 5.0], [.86, 6.1]].map(([rad, y]) => P(rad, y, ang(y)));
    if (isLimb) {
      const aL = ang(6.1) + (r() - .5) * .7, Rl = 3.4 + r() * 3.8, yl = 8.0 + r() * 2.6;
      pts.push(P(1.45, 7.3, aL), P(Rl * .55, yl - .9, aL + .12), P(Rl, yl, aL + .22));
      limbs.push({ end: P(Rl, yl, aL + .22), mid: P(Rl * .55, yl - .9, aL + .12), a: aL });
    } else pts.push(P(.45, 7.4, ang(7.4) + .2));
    const tip = isLimb ? .62 : .82;
    wood.push(tubo(pts, k => { const f = (1 - (isLimb ? .72 : .9) * sstep(tip - .05, 1, k)) * lerp(.22, 1, sstep(0, .07, k)); return [lerp(.22, .3, sstep(0, .2, k)) * f, lerp(.72, .3, sstep(.04, .24, k)) * f]; }, { rad: 12, dens: 3.4, kulay: barkK(barkC(i)) }));
  }
  // the canopy: clumps at the limb ends, a wide dome over them, low clumps to break the outline
  const dc = () => C(pick(r, DAHON_DILIM)).multiplyScalar(.88 + r() * .22);
  for (const L of limbs) for (let k = 0; k < 5; k++) blobs.push({ p: L.end.clone().add(V((r() - .5) * 2.6, (r() - .2) * 1.4, (r() - .5) * 2.6)), r: 1.1 + r() * .6, c: dc() });
  for (let i = 0; i < 64; i++) {
    const a = r() * TAU, e = -.3 + r() * 1.25, ee = Math.min(1, e), rr = 7.6 * Math.sqrt(1 - ee * ee) * (.62 + .38 * r());
    blobs.push({ p: V(Math.cos(a) * rr, 10.4 + 2.5 * ee, Math.sin(a) * rr), r: 1.2 + r() * .7, c: dc() });
  }
  for (let i = 0; i < 12; i++) { const a = r() * TAU, rr = 5.5 + r() * 2.5; blobs.push({ p: V(Math.cos(a) * rr, 7.9 + r() * .9, Math.sin(a) * rr), r: 1.0 + r() * .5, c: dc() }); }
  // the rope swing's limb, low to the front right
  let lubid = null, swingAt = null;
  if (o.lubid) {
    const lp = [V(.5, 4.1, .55), V(1.9, 4.8, 1.35), V(3.5, 5.15, 2.05), V(5.1, 5.8, 2.6), V(6.3, 7.3, 2.8)];
    const lg = tubo(lp, k => { const rr = lerp(.36, .12, k); return [rr, rr]; }, { rad: 10, kulay: barkK(barkC(1)) }); wood.push(lg);
    for (let k = 0; k < 5; k++) blobs.push({ p: V(6.3 + (r() - .5) * 2.2, 7.8 + r(), 2.8 + (r() - .5) * 2.2), r: 1.1 + r() * .5, c: dc() });
    const cur = lg.userData.curve, hp = cur.getPointAt(.5), tg = cur.getTangentAt(.5); swingAt = hp;
    const yaw = new THREE.Group(); yaw.position.copy(hp).add(V(0, -.26, 0)); yaw.rotation.y = Math.atan2(-tg.z, tg.x); S.add(yaw);
    lubid = new THREE.Group(); yaw.add(lubid);
    const Lr = yaw.position.y - .52, rope = mat('kal-lubid', () => std(0xd8c08a, { roughness: 1 })), plank = mat('kal-tabla', () => std(0x8a5a36, { roughness: .9 }));
    for (const x of [-.32, .32]) lubid.add(rod(V(x, .1, 0), V(x, -Lr, 0), .024, rope, 6));
    lubid.add(box(.82, .06, .28, plank, 0, -Lr - .02, 0, { rounded: .02 }));
    lubid.userData.upuan = V(0, -Lr + .01, 0);
    G.userData.lubid = lubid;
  }
  // hanging aerial roots: from under the clumps and the limbs, some reaching the ground; none in front of the hollow
  // or round the swing, so those stay clear to film
  const clear = p => (p.z > .4 && Math.abs(p.x) < 1.9 + p.z * .35) || (swingAt && (Math.hypot(p.x - swingAt.x, p.z - swingAt.z) < 2.4 || (p.z > swingAt.z && Math.abs(p.x - swingAt.x - (p.z - swingAt.z) * .6) < 2.2)));
  for (const b of blobs) if (b.p.y < 11.2 && r() < .85) { const n = 1 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const p = V(b.p.x + (r() - .5) * b.r * 1.2, b.p.y - b.r * .75, b.p.z + (r() - .5) * b.r * 1.2); if (!clear(p)) hang.push(p); } }
  for (const L of limbs) for (let k = 0; k < 3; k++) { const p = L.mid.clone().lerp(L.end, .2 + r() * .7); p.y -= .2; if (!clear(p)) hang.push(p); }
  // pillars: roots that reached the ground and thickened
  for (let i = 0; i < (o.haligi ?? 4); i++) {
    const L = limbs[(i * 2 + 1) % limbs.length], top = L.mid.clone().lerp(L.end, .55 + r() * .3);
    if (Math.hypot(top.x, top.z) < 2.6 || clear(top)) continue;
    const bot = V(top.x * 1.03, -.2, top.z * 1.03), rr = .07 + r() * .06;
    wood.push(tubo([top, top.clone().lerp(bot, .4).add(V((r() - .5) * .3, 0, (r() - .5) * .3)), bot], k => [rr * (1 + .5 * k), rr * (1 + .5 * k)], { rad: 7, kulay: (k, c) => c.copy(C('#7d6f60')) }));
  }
  const kahoy = mesh(merge(wood), kahoyMat()); S.add(kahoy);
  const dahon = mesh(canopyGeo(blobs, { det }), dahonMat()); S.add(dahon);
  // the hollow: a dark arch wrapped on the core's front, framed by the two strands that lean in over it
  // a grid bent into the arch's outline and wrapped round the core (a flat shape would cut inside the round trunk)
  const ag = new THREE.PlaneGeometry(1, 1, 10, 16), ap = ag.attributes.position;
  const aw = y => y < 1.5 ? .6 - .06 * (y + .1) / 1.6 : .54 * Math.pow(Math.max(0, 1 - ((y - 1.5) / 1.05) ** 2), .6);
  for (let i = 0; i < ap.count; i++) { const y = -.1 + (ap.getY(i) + .5) * 2.65, x = ap.getX(i) * 2 * aw(y), R = 1.075 - .056 * Math.max(0, y + .3), th = x / R; ap.setXYZ(i, R * Math.sin(th), y, R * Math.cos(th)); }
  ag.computeVertexNormals();
  const butas = mesh(ag, mat('kal-butas-f', () => new THREE.MeshBasicMaterial({ color: 0x0b0705 })), false, false); butas.name = 'butas'; S.add(butas);
  // the swaying roots: one instanced mesh, matrices updated in update(t)
  const nU = Math.min(hang.length, o.ugat ?? 110);
  const ug = new THREE.InstancedMesh(ugatGeo(), mat('kal-ugat-m', () => Object.assign(std(0xffffff, { roughness: .95 }), { userData: { ugat: true } })), nU); ug.castShadow = true; ug.receiveShadow = true;
  const roots = [];
  for (let i = 0; i < nU; i++) {
    const p = hang[(i * 7919) % hang.length].clone().add(V((r() - .5) * .3, 0, (r() - .5) * .3)), ground = r() < .3;
    const len = ground ? p.y + .15 : p.y * (.18 + r() * .62), w = .7 + r() * .9;
    roots.push({ p, len, w, A: ground ? .006 : .02 + r() * .03, f: .5 + r() * .5, ph: r() * TAU, ry: r() * TAU });
    ug.setColorAt(i, C('#8c7d6a').multiplyScalar(.8 + r() * .35));
  }
  S.add(ug);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V();
  const sway = t => { roots.forEach((u, i) => { e.set(u.A * Math.sin(t * u.f * 2 + u.ph), u.ry, u.A * .8 * Math.cos(t * u.f * 1.6 + u.ph * 1.3), 'XYZ'); q.setFromEuler(e); m4.compose(u.p, q, sc.set(u.w, u.len, u.w)); ug.setMatrixAt(i, m4); }); ug.instanceMatrix.needsUpdate = true; };
  sway(0); ug.computeBoundingSphere();
  let fl = null;
  if (o.alitaptap) { fl = alitaptap({ n: o.alitaptap === true ? 50 : o.alitaptap, gitna: [0, 2.6, 0], sukat: [16, 4.5, 16], seed: (o.seed ?? 11) + 3 }); S.add(fl); }
  Object.assign(G.userData, {
    ugat: ug, butas: V(0, 0, 1.6 * s), taas: 13.5 * s, lapad: 17 * s,
    update(t) { sway(t); fl?.userData.update(t); },
  });
  return G;
}
// a thin hanging root, 1 m long from y 0 down to y -1, a little wavy (scaled in y per root)
const ugatGeo = () => keepGeo('kal-ugat', () => {
  const g = new THREE.CylinderGeometry(.032, .02, 1, 5, 10, true); g.translate(0, -.5, 0);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + .06 * Math.sin(y * 9) * -y); p.setZ(i, p.getZ(i) + .05 * Math.sin(y * 13 + 1) * -y); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
});

// niyog({ taas, lean, ikot, seed, dahon, bunga, tuyo }): a coconut palm. A curved trunk of stacked ring segments (the
// leaf scars read as ink rings) leaning lean metres toward +X (turn it with ikot, radians about Y), a crown of drooping
// fronds and a cluster of coconuts. userData: korona (the crown's centre), dahon[] (frond meshes), bunga[], update(t)
// (fronds sway).
export function niyog(o = {}) {
  const r = rng(o.seed ?? 5), H = o.taas ?? 8, lean = o.lean ?? 1, G = new THREE.Group();
  G.rotation.y = o.ikot ?? 0;
  const X = k => lean * (1.7 * k - .7 * k * k), Cp = k => V(X(k), H * k, 0);
  const wood = [], rings = Math.round(H * 2.3), TR = C(o.kulayPuno ?? '#8e7d68');
  for (let j = -1; j < rings; j++) {
    const k0 = Math.max(0, j / rings), k1 = (j + 1) / rings, b = .16 + .14 * Math.exp(-k0 * 16);
    const a = j < 0 ? Cp(0).add(V(0, -.4, 0)) : Cp(k0), bb = Cp(k1);
    wood.push(frustum(a, bb, b * lerp(.86, .78, k0), b * 1.02, TR.clone().multiplyScalar((j % 2 ? .96 : 1.02) * lerp(.8, 1, sstep(0, .2, k0))), 12));
  }
  const top = Cp(1);
  wood.push(blobGeo(top.clone().add(V(0, -.05, 0)), .3, C('#6d5a3a'), 1, 1.1));
  const G0 = mesh(merge(wood), kahoyMat()); G.add(G0);
  // coconuts
  const nuts = [], nc = o.bunga ?? 8;
  const nutG = keepGeo('kal-niyog-bunga', () => { const g = new THREE.SphereGeometry(.15, 14, 10); g.scale(1, 1.12, 1); return g; });
  for (let i = 0; i < nc; i++) {
    const a = i / nc * TAU + r() * .4, d = .22 + r() * .1;
    const n = mesh(nutG, mat('kal-buko-' + (i % 3), () => std([0x6f9a35, 0x86a33a, 0x7a5a30][i % 3], { roughness: .6 })));
    n.position.copy(top).add(V(Math.cos(a) * d, -.32 - r() * .18, Math.sin(a) * d)); G.add(n); nuts.push(n);
  }
  // fronds: an upper ring arching up, a middle ring out, a lower ring drooping, one dry frond hanging
  const crown = new THREE.Group(); crown.position.copy(top); G.add(crown);
  const fronds = [], NF = o.dahon ?? 15;
  for (let i = 0; i < NF; i++) {
    const layer = i < 5 ? 0 : i < 11 ? 1 : 2, dry = o.tuyo !== false && i === NF - 1;
    const L = dry ? 2.4 : (3.3 + r() * 1.0) * (o.habaDahon ?? 1);
    const rise = dry ? -.55 : [1.0, .5, .1][layer] + (r() - .5) * .2, fall = dry ? .9 : [1.05, 1.0, 1.1][layer];
    const slot = dry ? 2 : layer === 0 ? 0 : 1;
    const piv = new THREE.Group(); piv.rotation.y = dry ? .5 : i * 2.39996 + r() * .3; crown.add(piv);           // the dry one hangs away from the lean
    const fm = mesh(lasoGeo(L, rise, fall, .55, slot / 3, (slot + 1) / 3, { tupi: .38, seg: 12 }), palapaMat()); fm.rotation.x = (r() - .5) * .3; piv.add(fm);
    fronds.push({ m: fm, ph: r() * TAU, a: dry ? .03 : .04 + layer * .02 });
  }
  const update = t => { fronds.forEach(f => { f.m.rotation.z = Math.sin(t * 1.3 + f.ph) * f.a + Math.sin(t * 2.9 + f.ph * 2) * f.a * .3; }); crown.rotation.y = Math.sin(t * .7) * .02; };
  update(0);
  Object.assign(G.userData, { korona: top.clone(), dahon: fronds.map(f => f.m), bunga: nuts, taas: H, update });
  return G;
}

// saging({ taas, seed, bunga, dahon }): a banana plant: a soft green stem, 8 big leaves torn along their veins (one or
// two dry leaves hanging), and a bunch of green bananas with the purple heart (puso) hanging from it.
// userData: buwig (the bunch group), puso, dahon[], update(t).
export function saging(o = {}) {
  const r = rng(o.seed ?? 4), H = o.taas ?? 2.3, G = new THREE.Group();
  const top = V(.04, H, 0);
  const stem = tubo([V(0, -.1, 0), V(.02, H * .5, 0), top], k => { const rr = lerp(.15, .095, k); return [rr, rr]; }, { rad: 12, kulay: (k, c) => c.copy(C('#76803a')).lerp(C('#9cbc58'), sstep(0, .45, k)) });
  G.add(mesh(stem, kahoyMat()));
  const leaves = [], NL = o.dahon ?? 8;
  for (let i = 0; i < NL; i++) {
    const age = i / NL, dry = i >= NL - (o.tuyo ?? 2), bago = i === 0;           // bago: the young leaf, still rolled
    const L = bago ? .45 : dry ? 1.7 : 2.1 + r() * .5 + age * .3, rise = bago ? 2.4 : dry ? -1.6 : lerp(1.45, .35, age) + (r() - .5) * .2, fall = bago ? .3 : dry ? .25 : lerp(1.0, 1.2, age);
    const piv = new THREE.Group(); piv.position.copy(top).add(V(0, -.05 - (dry ? .25 : 0), 0)); piv.rotation.y = i * 2.39996 + r() * .3; G.add(piv);
    const kurba = dry ? (k => [.3 * L * (1 - (1 - k) ** 3), .08 * L * k - .92 * L * k ** 1.25]) : null;
    const lm = mesh(lasoGeo(dry ? 1.5 : L, rise, fall, bago ? .09 : dry ? .17 : .4, dry ? .5 : 0, dry ? 1 : .5, { tupi: bago ? .6 : dry ? .05 : .14, seg: 14, ikid: (r() - .5) * .3, kurba: kurba && (k => kurba(k).map(v => v * 1.5 / L)) }), sagingMat()); lm.rotation.x = (r() - .5) * .5; piv.add(lm);
    leaves.push({ m: lm, ph: r() * TAU, a: dry ? .02 : .05 });
  }
  let buwig = null, puso = null;
  if (o.bunga !== false) {
    buwig = new THREE.Group(); buwig.position.copy(top); buwig.rotation.y = o.ikotBunga ?? .6; G.add(buwig);
    const stalk = [V(0, 0, 0), V(.28, .3, 0), V(.52, .1, 0), V(.6, -.5, 0), V(.6, -1.12, 0)];
    const parts = [tubo(stalk, () => [.035, .035], { rad: 7, kulay: (k, c) => c.copy(C('#7f9a45')) })];
    const fc = C('#8fbf45');
    for (let h = 0; h < 6; h++) {
      const y = -.18 - h * .12, nF = 13 - h;
      for (let f = 0; f < nF; f++) {
        const a = f / nF * TAU + h * .3, d = V(Math.cos(a), 0, Math.sin(a)), c0 = V(.6, y, 0);
        parts.push(tubo([c0.clone().addScaledVector(d, .035), c0.clone().addScaledVector(d, .12).add(V(0, .04, 0)), c0.clone().addScaledVector(d, .16).add(V(0, .16, 0))], k => { const rr = lerp(.036, .02, k) * (1 - .4 * sstep(.8, 1, k)); return [rr, rr]; }, { rad: 7, seg: 5, kulay: (k, c) => c.copy(fc).multiplyScalar(lerp(.8, 1.05, k)) }));
      }
    }
    buwig.add(mesh(merge(parts), kahoyMat()));
    puso = mesh(blobGeo(V(.6, -1.3, 0), .11, C('#7a2647'), 2, 1.8), kahoyMat()); buwig.add(puso);
  }
  const update = t => leaves.forEach(l => { l.m.rotation.z = Math.sin(t * 1.1 + l.ph) * l.a; });
  update(0);
  Object.assign(G.userData, { buwig, puso, dahon: leaves.map(l => l.m), taas: H + 1.2, update });
  return G;
}

// mangga({ seed, laki, bunga, det }): a mango tree: a short thick trunk, four limbs, a round dense dark canopy (about
// 8 m across, 8 m tall); bunga: true hangs yellow and green mangoes under the canopy (userData.bunga, one mesh).
export function mangga(o = {}) {
  const r = rng(o.seed ?? 8), s = o.laki ?? 1, G = new THREE.Group(), S = new THREE.Group(); S.scale.setScalar(s); G.add(S);
  const BK = C('#5d4b3d'), bk = (k, c) => c.copy(BK).multiplyScalar(lerp(.8, 1.05, k));
  const wood = [tubo([V(0, -.3, 0), V(.05, 1.2, 0), V(.1, 2.3, .05)], k => { const rr = .36 - .08 * k + .12 * Math.exp(-k * 8); return [rr, rr]; }, { rad: 12, kulay: bk })];
  const ends = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + r() * .5, R = 1.6 + r() * 1.1, end = V(Math.cos(a) * R, 4.6 + r() * .8, Math.sin(a) * R);
    wood.push(tubo([V(.1, 2.0, .05), V(Math.cos(a) * R * .45, 3.2, Math.sin(a) * R * .45), end], k => { const rr = lerp(.2, .08, k); return [rr, rr]; }, { rad: 8, kulay: bk }));
    ends.push(end);
  }
  const GR = ['#2f6a33', '#3a7a3c', '#28592c', '#447f40', '#2c6a44'], blobs = [];
  const cen = V(0, 5.1, 0);
  for (let i = 0; i < 76; i++) {
    const a = r() * TAU, e = -.5 + r() * 1.45, ee = Math.min(1, e), rr = 3.3 * Math.sqrt(1 - ee * ee) * (.72 + .28 * r());
    blobs.push({ p: cen.clone().add(V(Math.cos(a) * rr, 2.3 * ee, Math.sin(a) * rr)), r: .85 + r() * .45, c: C(pick(r, GR)).multiplyScalar(.92 + r() * .16) });
  }
  for (const e of ends) blobs.push({ p: e.clone().add(V(0, .3, 0)), r: 1.1, c: C(GR[0]) });
  S.add(mesh(merge(wood), kahoyMat()));
  S.add(mesh(canopyGeo(blobs, { det: o.det ?? 3, dilim: .55 }), dahonMat()));
  if (o.bunga) {
    const fr = [], YC = [C('#f2c230'), C('#f0b636'), C('#b9c43e'), C('#e0c43a')], n = o.bunga === true ? 44 : o.bunga;
    for (let i = 0; i < n * 4 && fr.length < n * 2; i++) {
      const b = blobs[(r() * blobs.length) | 0]; if (b.p.y > cen.y + .6) continue;
      const a = r() * TAU, dy = -.75 + r() * .7, d = V(Math.cos(a) * Math.sqrt(1 - dy * dy), dy, Math.sin(a) * Math.sqrt(1 - dy * dy));
      const p = b.p.clone().addScaledVector(d, b.r * .97);
      if (blobs.some(o2 => o2 !== b && o2.p.distanceTo(p) < o2.r * .97)) continue;          // inside another clump
      const g = new THREE.SphereGeometry(.105, 12, 9); g.scale(.85, 1.3, .8); g.translate(p.x, p.y - .2, p.z);
      fr.push(prep(g, pick(r, YC)), prep((() => { const k = new THREE.CylinderGeometry(.01, .01, .12, 4); k.translate(p.x, p.y - .06, p.z); return k; })(), C('#4d6a2a')));
    }
    const fm = mesh(merge(fr), mat('kal-bunga', () => std(0xffffff, { vertexColors: true, roughness: .45 }))); S.add(fm); G.userData.bunga = fm;
  }
  Object.assign(G.userData, { taas: 8.2 * s, lapad: 8 * s });
  return G;
}

// akasya({ seed, laki, det }): a huge old rain tree (the provincial "acacia"): a short thick trunk splitting into six
// long limbs, a wide umbrella canopy about 22 m across with its top near 11 m and a deep shade under it.
// userData: taas, lapad, lilim (a point in the shade, 4 m out to the front).
export function akasya(o = {}) {
  const r = rng(o.seed ?? 6), s = o.laki ?? 1, G = new THREE.Group(), S = new THREE.Group(); S.scale.setScalar(s); G.add(S);
  const BK = C('#5f4e40'), bk = (k, c) => c.copy(BK).multiplyScalar(lerp(.78, 1.05, k));
  const wood = [tubo([V(0, -.3, 0), V(0, 1.4, 0), V(.1, 2.7, 0)], k => { const rr = .7 - .12 * k + .45 * Math.exp(-k * 7); return [rr, rr]; }, { rad: 14, kulay: bk })];
  const ends = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + (r() - .5) * .5, R = 6.5 + r() * 2.5, y = 6.4 + r() * 1.2;
    const mid = V(Math.cos(a) * R * .45, 4.4 + r() * .6, Math.sin(a) * R * .45), end = V(Math.cos(a) * R, y, Math.sin(a) * R);
    wood.push(tubo([V(.05, 2.3, 0), mid, end], k => { const rr = lerp(.42, .12, k); return [rr, rr * .9]; }, { rad: 10, kulay: bk }));
    const a2 = a + (r() - .5) * 1.2, end2 = V(Math.cos(a2) * R * .75, 8.2 + r() * .6, Math.sin(a2) * R * .75);
    wood.push(tubo([mid.clone().lerp(end, .35), mid.clone().lerp(end, .55).add(V(0, 1.3, 0)), end2], k => { const rr = lerp(.17, .07, k); return [rr, rr]; }, { rad: 7, kulay: bk }));
    ends.push(end, end2);
  }
  const GR = ['#4f8f3f', '#5d9c46', '#467f39', '#69a64e', '#3f8a52'], blobs = [];
  for (const [R, n] of [[0, 2], [2.4, 8], [4.8, 14], [7.2, 20], [9.6, 26], [11, 14]]) for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r() * .4, rr = R + (r() - .5) * 1.2;
    const y = 10.4 - 2.4 * (rr / 10.5) ** 2 + (r() - .5) * .5;
    blobs.push({ p: V(Math.cos(a) * rr, y, Math.sin(a) * rr), r: 1.35 + r() * .55, c: C(pick(r, GR)).multiplyScalar(.9 + r() * .18), sy: .72 });
    if (R > 0 && R < 10 && r() < .55) blobs.push({ p: V(Math.cos(a + .2) * rr, y - .95, Math.sin(a + .2) * rr), r: 1.1 + r() * .4, c: C(pick(r, GR)), sy: .7 });
  }
  for (const e of ends) blobs.push({ p: e.clone().add(V(0, .7, 0)), r: 1.3, c: C(GR[2]), sy: .75 });
  S.add(mesh(merge(wood), kahoyMat()));
  S.add(mesh(canopyGeo(blobs, { det: o.det ?? 3, dilim: .5 }), dahonMat()));
  Object.assign(G.userData, { taas: 11.5 * s, lapad: 23 * s, lilim: V(0, 0, 4 * s) });
  return G;
}

// punoGubat({ uri: 'bilog' | 'payong' | 'taas', seed, taas, kulay, det }): plain tropical trees for filling a forest:
// 'bilog' a round tree (about 7 m), 'payong' a flat umbrella crown (about 8 m), 'taas' a tall emergent tree with a
// small buttress and a high umbrella crown (about 17 m). kulay: a base green (hex), else one from a teal-green set.
const GUBAT_GR = ['#3f8a4a', '#4f9a52', '#2f7446', '#2f7d6e', '#3b8f7a', '#5c9a45', '#2e6e55'];
export function punoGubat(o = {}) {
  const uri = o.uri ?? 'bilog', r = rng(o.seed ?? 3), G = new THREE.Group();
  const H = o.taas ?? { bilog: 4.6, payong: 6.2, taas: 14 }[uri];
  const base = C(o.kulay ?? pick(r, GUBAT_GR)), BK = C(uri === 'taas' ? '#8a7d6c' : '#64503f');
  const bk = (k, c) => c.copy(BK).multiplyScalar(lerp(.8, 1.05, k));
  const tt = V((r() - .5) * .8, H, (r() - .5) * .8), wood = [];
  const R0 = uri === 'taas' ? .42 : .24;
  wood.push(tubo([V(0, -.3, 0), V(0, H * .3, 0), tt.clone().multiplyScalar(.75), tt], k => { const rr = lerp(R0, R0 * .5, k) * (1 + .6 * Math.exp(-k * 9)); return [rr, rr]; }, { rad: 9, kulay: bk }));
  if (uri === 'taas') for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + r(); wood.push(tubo([V(Math.cos(a) * 1.5, -.2, Math.sin(a) * 1.5), V(Math.cos(a) * .7, .6, Math.sin(a) * .7), V(Math.cos(a) * .3, 2.2, Math.sin(a) * .3)], k => [.12 * (1 - .5 * k), .5 * (1 - .7 * k)], { rad: 6, kulay: bk })); }
  const blobs = [], cr = { bilog: [2.4, 1.9, 24, .8, 1.2, 1], payong: [3.9, .9, 26, .85, 1.25, .78], taas: [4.4, 1.1, 28, .9, 1.35, .78] }[uri];
  const [R, Hc, n, r0, r1, sy] = cr, cen = tt.clone().add(V(0, uri === 'bilog' ? 1.2 : .3, 0));
  blobs.push({ p: tt.clone().add(V(0, .3, 0)), r: r1 * 1.05, c: base.clone(), sy });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r(), e = V(cen.x + Math.cos(a) * R * .6, cen.y - .2, cen.z + Math.sin(a) * R * .6); wood.push(tubo([tt.clone().multiplyScalar(.85), tt.clone().lerp(e, .5).add(V(0, .3, 0)), e], k => { const rr = lerp(R0 * .55, .06, k); return [rr, rr]; }, { rad: 6, kulay: bk })); }
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, e = -.3 + r() * 1.3, ee = Math.min(1, e), rr = R * Math.sqrt(1 - ee * ee) * (.7 + .3 * r());
    blobs.push({ p: cen.clone().add(V(Math.cos(a) * rr, Hc * ee, Math.sin(a) * rr)), r: r0 + r() * (r1 - r0), c: base.clone().multiplyScalar(.85 + r() * .3), sy });
  }
  G.add(mesh(merge(wood), kahoyMat()));
  G.add(mesh(canopyGeo(blobs, { det: o.det ?? 3 }), dahonMat()));
  G.userData.taas = cen.y + Hc + r1;
  return G;
}
// a low shrub of a few blobs, and a fern (small fronds from the coconut atlas)
function palumpong(o = {}) {
  const r = rng(o.seed ?? 2), G = new THREE.Group(), base = C(o.kulay ?? pick(r, ['#3f8a4a', '#4c9446', '#2f7d5e', '#5a9a3e'])), bl = [];
  const n = 4 + (r() * 3 | 0);
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * .5; bl.push({ p: V(Math.cos(a) * d, .35 + r() * .4, Math.sin(a) * d), r: .45 + r() * .3, c: base.clone().multiplyScalar(.85 + r() * .3) }); }
  G.add(mesh(canopyGeo(bl, { det: o.det ?? 1, dilim: .6 }), dahonMat()));
  return G;
}
function pako(o = {}) {
  const r = rng(o.seed ?? 6), G = new THREE.Group(), n = o.n ?? 9;
  for (let i = 0; i < n; i++) { const piv = new THREE.Group(); piv.rotation.y = i * 2.39996 + r() * .4; piv.position.y = .05; G.add(piv); const L = .8 + r() * .5; const m = mesh(lasoGeo(L, .9 + r() * .4, 1.1, .24, 1 / 3, 2 / 3, { tupi: .3, seg: 8 }), palapaMat()); piv.add(m); }
  return G;
}

// kawayanKumpol({ seed, n, taas }): a clump of bamboo (better than ifugao's kawayanan): n culms of stacked segments
// (the nodes read as ink rings) that lean out and arch over near the top, with feathery leaf sprays along the upper
// half. Each culm sways about its foot: userData.update(t); userData.tangkay[] the culm groups.
export function kawayanKumpol(o = {}) {
  const r = rng(o.seed ?? 2), n = o.n ?? 14, H = o.taas ?? 9, G = new THREE.Group(), culms = [];
  const CANE = [C('#8fae3e'), C('#9cb84a'), C('#7f9f36'), C('#a7b552')];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * .65, h = H * (.6 + r() * .45), lean = .1 + r() * .22, arch = .18 + r() * .3, rad = .065 + r() * .03;
    const dir = V(Math.cos(a), 0, Math.sin(a)), Cp = k => dir.clone().multiplyScalar(h * (lean * k + arch * k ** 2.6)).add(V(0, h * (k - .1 * k ** 3), 0));
    const cg = new THREE.Group(); cg.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); G.add(cg);
    const wood = [], leaves = [], nSeg = Math.max(6, Math.round(h / .5)), cc = pick(r, CANE);
    for (let j = 0; j < nSeg; j++) {
      const k0 = j / nSeg, k1 = (j + 1) / nSeg, rr = rad * (1 - .55 * k0);
      wood.push(frustum(Cp(k0).add(V(0, j ? 0 : -.2, 0)), Cp(k1), rr * .92, rr * 1.03, cc.clone().multiplyScalar(j % 2 ? .96 : 1.03), 8));
      if (k0 > .38 && r() < .92) for (let f = 0; f < 2 + (r() < .5 ? 1 : 0); f++) {
        const L = .7 + r() * .5, sl = r() < .5 ? 0 : 1, g = lasoGeo(L, .35 + r() * .3, 1.0, .2, sl / 3, (sl + 1) / 3, { tupi: .3, seg: 6 });
        g.applyMatrix4(new THREE.Matrix4().compose(Cp(k1), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .5, r() * TAU, -.25 + (r() - .5) * .4)), V(1, 1, 1)));
        leaves.push(g);
      }
    }
    cg.add(mesh(merge(wood), kahoyMat()));
    if (leaves.length) cg.add(mesh(merge(leaves), palapaMat()));
    culms.push({ g: cg, ph: r() * TAU, A: .012 + r() * .01, dir });
  }
  G.userData.tangkay = culms.map(c => c.g);
  G.userData.update = t => culms.forEach(c => { const w = c.A * Math.sin(t * 1.1 + c.ph); c.g.rotation.set(c.dir.z * w, 0, -c.dir.x * w); });
  return G;
}

// ======================================================================================================
// SMALL THINGS
// ======================================================================================================
// alitaptap({ n, gitna: [x, y, z], sukat: [w, h, d], kulay, laki, seed }): fireflies: soft glowing dots that drift and
// blink in a box. userData.update(t). Bloom makes them glow; they read best at night.
const tAlitaptap = () => ctex('kal-alitaptap', 64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.14, 'rgba(255,255,255,1)'); gr.addColorStop(.24, 'rgba(255,255,255,.4)'); gr.addColorStop(.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
export function alitaptap(o = {}) {
  const n = o.n ?? 40, [cx, cy, cz] = o.gitna ?? [0, 1.5, 0], [W, H, D] = o.sukat ?? [10, 3, 10], r = rng(o.seed ?? 9), G = new THREE.Group(), flies = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: tAlitaptap(), color: o.kulay ?? 0xd8ff6a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const sp = new THREE.Sprite(m); sp.userData.own = true; const sz = (o.laki ?? .16) * (.7 + r() * .6); sp.scale.set(sz, sz, 1); G.add(sp);
    flies.push({ sp, b: V(cx + (r() - .5) * W, cy + (r() - .5) * H, cz + (r() - .5) * D), a: [.3 + r() * .4, .5 + r() * .5, .4 + r() * .4], ph: [r() * TAU, r() * TAU, r() * TAU], A: [.4 + r() * .6, .2 + r() * .3, .4 + r() * .6], bf: 1.2 + r() * 1.8, bp: r() * TAU });
  }
  G.userData.update = t => flies.forEach(f => {
    f.sp.position.set(f.b.x + Math.sin(t * f.a[0] + f.ph[0]) * f.A[0], f.b.y + Math.sin(t * f.a[1] + f.ph[1]) * f.A[1], f.b.z + Math.cos(t * f.a[2] + f.ph[2]) * f.A[2]);
    const k = Math.max(0, Math.sin(t * f.bf + f.bp)); f.sp.material.opacity = .12 + .88 * k * k;
  });
  G.userData.update(0);
  return G;
}

// damo2({ area: [x0, x1, z0, z1], n, bulaklak, kulay: 'berde' | 'tuyo' | 'gabi', taas(x, z), iwas(x, z), laki, seed }):
// grass tufts (instanced, swaying) and wildflowers: bulaklak = a count of flowers (white, yellow, pink, purple,
// orange). taas(x, z) gives the ground height (default 0). userData.update(t) moves the wind.
const TUFT_C = { berde: ['#3d6b2a', '#9cc95a'], tuyo: ['#7a7040', '#d4c47a'], gabi: ['#2a4a2a', '#6f9a5a'], palay: ['#4f7d30', '#a9cf63'] };
export function damo2(o = {}) {
  const [x0, x1, z0, z1] = o.area ?? [-8, 8, -8, 8], n = o.n ?? 1200, r = rng(o.seed ?? 3), G = new THREE.Group();
  const kul = o.kulay ?? 'berde', [c0, c1] = TUFT_C[kul] ?? TUFT_C.berde;
  const geo = keepGeo('kal-tuft-' + kul, () => merge(talim([], { r: rng(5), n: 11, h: .36, lean: .45, w: .024, c0, c1 })));
  const hy = o.taas ?? (() => 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V(), col = C(0xffffff);
  const pts = [];
  for (let i = 0; i < n * 2 && pts.length < n; i++) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (o.iwas && o.iwas(x, z)) continue; pts.push([x, z]); }
  const I = walangGuhit(new THREE.InstancedMesh(geo, swayMat('kal-damo-m', .12), pts.length)); I.castShadow = false; I.receiveShadow = true;
  pts.forEach(([x, z], i) => { const s = (o.laki ?? 1) * (.6 + r() * .9); q.setFromAxisAngle(UP, r() * TAU); m4.compose(p.set(x, hy(x, z) - .02, z), q, sc.set(s, s * (.8 + r() * .5), s)); I.setMatrixAt(i, m4); I.setColorAt(i, col.setRGB(.85 + r() * .25, .85 + r() * .25, .8 + r() * .2)); });
  G.add(I);
  const nb = o.bulaklak === true ? Math.round(n * .12) : (o.bulaklak ?? 0);
  if (nb > 0) {
    const head = keepGeo('kal-bulaklak', () => {
      const parts = [];
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, g = new THREE.SphereGeometry(.045, 6, 4); g.scale(1.3, .35, .75); g.rotateY(-a); g.translate(Math.cos(a) * .052, 0, Math.sin(a) * .052); parts.push(prep(g, C(0xffffff))); }
      const c = new THREE.SphereGeometry(.032, 6, 4); c.scale(1, .6, 1); c.translate(0, .016, 0); parts.push(prep(c, C('#ffd23a')));
      const g = merge(parts); g.translate(0, .36, 0);
      const st = prep(new THREE.CylinderGeometry(.007, .009, .36, 4).translate(0, .18, 0), C('#4f7d30'));
      return merge([g, st]);
    });
    const FC = ['#ffffff', '#ffe14a', '#f590bf', '#b48ae8', '#ff9f43', '#ffffff'];
    const F = walangGuhit(new THREE.InstancedMesh(head, swayMat('kal-bulaklak-m', .12, { roughness: .7 }), nb)); F.castShadow = false;
    for (let i = 0; i < nb; i++) { const [x, z] = pts[(r() * pts.length) | 0]; const xx = x + (r() - .5) * .4, zz = z + (r() - .5) * .4, s = .7 + r() * .7; m4.compose(p.set(xx, hy(xx, zz) - .02, zz), q.setFromAxisAngle(UP, r() * TAU), sc.set(s, s, s)); F.setMatrixAt(i, m4); F.setColorAt(i, col.set(pick(r, FC))); }
    G.add(F);
  }
  G.userData.update = t => { HANGIN.value = t; };
  return G;
}

// bato({ laki, seed, lumot, kulay }): one rounded river rock (about laki m across), sitting on y 0; lumot: moss on top.
// batuhan({ area, n, laki: [min, max], taas(x, z), iwas, seed, lumot }): a scatter of rocks, one instanced mesh.
const batoGeo = (seed, lumot) => keepGeo(`kal-bato-${seed % 6}-${!!lumot}`, () => {
  const g = new THREE.IcosahedronGeometry(.5, 3); g.deleteAttribute('uv');
  const p = g.attributes.position, sd = seed % 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = .78 + .4 * fbm(x * 2.2 + sd * 3.1 + y * 1.3, z * 2.2 - y * 1.7 + sd, 3);
    p.setXYZ(i, x * k * 1.2, Math.max(-.12, y * k * .72), z * k);
  }
  const gm = mergeVertices(g); gm.computeVertexNormals(); gm.translate(0, .1, 0);
  const pr = prep(gm, C(0xffffff));
  return shade(pr, (x, y, z, ny, c) => { const v = .82 + .3 * fbm(x * 5 + sd, z * 5 + y * 3, 2); c.set('#7a756c').multiplyScalar(v); if (lumot && ny > .55) c.lerp(C('#6f8f4a'), sstep(.55, .85, ny) * .8); if (y < .02) c.multiplyScalar(.8); });
});
const batoMat = () => mat('kal-bato-m', () => std(0xffffff, { vertexColors: true, roughness: .9 }));
export function bato(o = {}) {
  const G = new THREE.Group(), s = o.laki ?? 1;
  const m = mesh(batoGeo(o.seed ?? 1, o.lumot), batoMat()); m.scale.setScalar(s); G.add(m);
  if (o.kulay) m.material = mat('kal-bato-' + o.kulay, () => std(o.kulay, { vertexColors: true, roughness: .9 }));
  G.userData.taas = .48 * s;
  return G;
}
export function batuhan(o = {}) {
  const [x0, x1, z0, z1] = o.area ?? [-6, 6, -6, 6], n = o.n ?? 40, r = rng(o.seed ?? 4), [l0, l1] = o.laki ?? [.2, .9], hy = o.taas ?? (() => 0);
  const G = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V(), col = C(0xffffff);
  for (let v = 0; v < 3; v++) {
    const pts = [];
    for (let i = 0; i < n; i++) { if (i % 3 !== v) continue; const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (o.iwas && o.iwas(x, z)) continue; pts.push([x, z]); }
    if (!pts.length) continue;
    const I = new THREE.InstancedMesh(batoGeo((o.seed ?? 4) + v, o.lumot), batoMat(), pts.length); I.castShadow = true; I.receiveShadow = true;
    pts.forEach(([x, z], i) => { const s = lerp(l0, l1, r() ** 1.7); q.setFromAxisAngle(UP, r() * TAU); m4.compose(p.set(x, hy(x, z) - .05 * s, z), q, sc.set(s * (.8 + r() * .4), s * (.7 + r() * .5), s)); I.setMatrixAt(i, m4); I.setColorAt(i, col.setScalar(.85 + r() * .3)); });
    G.add(I);
  }
  return G;
}

// sinagLiwanag({ n, area: [w, d], haba, lapad, dir, kulay, lakas, alikabok, seed }): soft light shafts through trees:
// additive planes that hang along dir (from the sun down, default a steep slant toward -X) from a height haba above
// the ground, each turning about its own axis to face the camera; alikabok: a count of dust motes floating in them.
// userData.update(t) (the motes and a slow shimmer). Place the group where the light falls (its origin on the ground).
const tSinag = () => ctex('kal-sinag', 128, 512, (g, w, h) => {
  const img = g.createImageData(w, h), r = rng(7), streak = []; for (let i = 0; i < 9; i++) streak.push([r(), .02 + r() * .05, .3 + r() * .5]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h; let a = Math.sin(PI * u) ** 2 * (1 - v) ** 1.3 * sstep(0, .08, v);
    let st = .55; for (const [c, wd, k] of streak) st += k * Math.exp(-(((u - c) / wd) ** 2)); a *= Math.min(1.4, st);
    const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = clamp(a) * 255;
  }
  g.putImageData(img, 0, 0);
});
export function sinagLiwanag(o = {}) {
  const n = o.n ?? 5, [W, D] = o.area ?? [6, 4], Hh = o.haba ?? 12, r = rng(o.seed ?? 3), G = new THREE.Group();
  const dir = (o.dir ? V(...o.dir) : V(.42, -1, .18)).normalize();
  const shafts = [];
  for (let i = 0; i < n; i++) {
    const w = (o.lapad ?? 1.1) * (.6 + r() * .9);
    const m = new THREE.MeshBasicMaterial({ map: tSinag(), color: o.kulay ?? 0xfff1c8, transparent: true, opacity: (o.lakas ?? .35) * (.6 + r() * .6), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const g = new THREE.PlaneGeometry(w, Hh / Math.abs(dir.y)); g.translate(0, -Hh / Math.abs(dir.y) / 2, 0);
    const sh = new THREE.Mesh(g, m); sh.userData.own = true; sh.userData.noInk = true; sh.renderOrder = 4;
    const foot = V((r() - .5) * W, 0, (r() - .5) * D);
    sh.position.copy(foot).addScaledVector(dir, -Hh / Math.abs(dir.y));
    G.add(sh); shafts.push({ sh, a: sh.material.opacity, ph: r() * TAU });
  }
  // turn each shaft about its axis to face the camera (main.js calls userData.harap(camera) every frame)
  const Y = dir.clone().negate(), Z = V(), X = V(), wp = V(), mx = new THREE.Matrix4(), pq = new THREE.Quaternion();
  G.userData.harap = cam => {
    G.updateMatrixWorld(); G.getWorldQuaternion(pq); pq.invert();
    for (const { sh } of shafts) { sh.getWorldPosition(wp); Z.copy(cam.position).sub(wp).applyQuaternion(pq); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); mx.makeBasis(X, Y, Z); sh.quaternion.setFromRotationMatrix(mx); }
  };
  let motes = null;
  if (o.alikabok) { motes = alitaptap({ n: o.alikabok, gitna: [0, 1.8, 0], sukat: [W, 3, D], kulay: 0xfff4d8, laki: .05, seed: 5 }); G.add(motes); }
  G.userData.update = t => { shafts.forEach(s => { s.sh.material.opacity = s.a * (.85 + .15 * Math.sin(t * .8 + s.ph)); }); motes?.userData.update(t * .3); };
  return G;
}

// suloKawayan({ taas, lakas, seed }): a bamboo torch stuck in the ground: a pole, a burning wick, flame sprites, a warm
// flickering light. userData.update(t), userData.ilaw (the PointLight), userData.apoy (the flame's position).
const tApoy = () => ctex('kal-apoy', 128, 256, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h * .72, 2, w / 2, h * .62, h * .5);
  gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.25, 'rgba(255,200,80,.95)'); gr.addColorStop(.55, 'rgba(255,110,20,.6)'); gr.addColorStop(1, 'rgba(200,40,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w * .95, h * .45, w * .9, h * .95, w / 2, h * .95); g.bezierCurveTo(w * .1, h * .95, w * .05, h * .45, w / 2, 0); g.fill();
});
export function suloKawayan(o = {}) {
  const H = o.taas ?? 1.7, G = new THREE.Group(), r = rng(o.seed ?? 2), L0 = o.lakas ?? 9;
  const cane = mat('kal-kawayan-sulo', () => std(0xa3a24a, { roughness: .55 }));
  const parts = [];
  for (let j = 0; j < 4; j++) parts.push(frustum(V(0, j * H / 4 - (j ? 0 : .2), 0), V(0, (j + 1) * H / 4, 0), .036, .038, C('#9ea24c'), 10));
  G.add(mesh(merge(parts), kahoyMat()));
  const wick = mesh(new THREE.CylinderGeometry(.045, .04, .14, 10), mat('kal-mitsa', () => std(0x2a1d14, { roughness: 1 }))); wick.position.y = H + .07; G.add(wick);
  const fl = [];
  for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tApoy(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); sp.userData.own = true; sp.center.set(.5, .06); sp.position.y = H + .12; G.add(sp); fl.push(sp); }
  const glow = glowSprite(0xffb050, .9, .4); glow.material = glow.material.clone(); glow.material.fog = false; glow.userData.own = true; glow.position.y = H + .35; G.add(glow);
  const light = new THREE.PointLight(0xff9a48, L0, 14, 1.5); light.position.y = H + .45; G.add(light);
  const ph = r() * 10;
  G.userData.update = t => {
    t += ph;
    fl.forEach((sp, i) => { const k = 1 + .22 * Math.sin(t * (10 + i * 3) + i) + .1 * Math.sin(t * 23 + i * 2); sp.scale.set(.2 * (1 - i * .15), .5 * k * (1 - i * .12), 1); sp.material.rotation = .1 * Math.sin(t * 6 + i); });
    light.intensity = L0 * (1 + .15 * Math.sin(t * 17) + .08 * Math.sin(t * 29 + 1)); glow.material.opacity = .45 + .08 * Math.sin(t * 13);
  };
  G.userData.update(0);
  Object.assign(G.userData, { ilaw: light, apoy: V(0, H + .3, 0) });
  return G;
}

// ======================================================================================================
// FORESTS
// ======================================================================================================
// templates: a built tree baked into merged geometry per material, cached
const TPL = new Map();
function tpl(key, build) { if (!TPL.has(key)) TPL.set(key, bake(build())); return TPL.get(key); }
const TPLS = {
  bilog0: () => tpl('bilog0', () => punoGubat({ uri: 'bilog', seed: 1, det: 2, kulay: '#3f8a4a' })),
  bilog1: () => tpl('bilog1', () => punoGubat({ uri: 'bilog', seed: 2, det: 2, kulay: '#2f7d6e', taas: 5.4 })),
  bilog2: () => tpl('bilog2', () => punoGubat({ uri: 'bilog', seed: 3, det: 2, kulay: '#4f9a52', taas: 3.8 })),
  payong: () => tpl('payong', () => punoGubat({ uri: 'payong', seed: 4, det: 2, kulay: '#3b8f7a' })),
  taas: () => tpl('taas', () => punoGubat({ uri: 'taas', seed: 5, det: 2, kulay: '#4a8f48' })),
  taas2: () => tpl('taas2', () => punoGubat({ uri: 'taas', seed: 9, det: 2, kulay: '#2e7a5e', taas: 16 })),
  balete: () => tpl('balete', () => balete({ seed: 21, det: 2, ugat: 60, ugatPuno: 9, haligi: 2 })),
  niyog0: () => tpl('niyog0', () => niyog({ seed: 1, taas: 8.5, lean: .6, tuyo: false })),
  niyog1: () => tpl('niyog1', () => niyog({ seed: 2, taas: 9.5, lean: 1.8 })),
  niyog2: () => tpl('niyog2', () => niyog({ seed: 3, taas: 7, lean: 1.1 })),
  niyog3: () => tpl('niyog3', () => niyog({ seed: 4, taas: 10.5, lean: 2.6, tuyo: false })),
  saging: () => tpl('saging', () => saging({ seed: 7, bunga: false })),
  saging2: () => tpl('saging2', () => saging({ seed: 8, taas: 1.8 })),
  palumpong: () => tpl('palumpong', () => palumpong({ seed: 3 })),
  kawayan: () => tpl('kawayan', () => kawayanKumpol({ seed: 5, n: 10, taas: 8 })),
  palumpong2: () => tpl('palumpong2', () => palumpong({ seed: 9, kulay: '#2f7d5e' })),
  pako: () => tpl('pako', () => pako({ seed: 4 })),
};
// layers: [kinds (with weights), min spacing, m^2 per plant, scale range]
const URI = {
  tropikal: [
    [['taas', 'taas2'], 9, 120, [.85, 1.15]],
    [['bilog0', 'bilog1', 'bilog2', 'payong', 'bilog0', 'bilog1'], 3.8, 20, [.8, 1.25]],
    [['niyog1', 'niyog2'], 7, 220, [.9, 1.1]],
    [['palumpong', 'palumpong2', 'pako', 'pako', 'saging', 'saging2'], 1.5, 5, [.75, 1.3]],
  ],
  balete: [
    [['balete'], 11, 110, [.75, 1.05]],
    [['taas2'], 9, 260, [.9, 1.1]],
    [['bilog1', 'bilog0', 'payong'], 4, 34, [.8, 1.2]],
    [['pako', 'pako', 'palumpong2', 'palumpong'], 1.5, 5, [.8, 1.3]],
  ],
  niyugan: [
    ['grid', 6.5, 0, [.85, 1.15]],
    [['palumpong', 'saging', 'saging2', 'pako'], 2.5, 45, [.8, 1.2]],
  ],
};
// gubat2({ uri: 'tropikal' | 'balete' | 'niyugan', lapad, lalim, seed, linaw: [x, z, r], iwas(x, z), lupa, damo, gabi,
// ulap, alitaptap, siksik }): a forest filling lapad (x) by lalim (z) metres round its origin, in layers (understory,
// trees, emergent trees), every kind one instanced mesh, so hundreds of trees stay cheap. 'tropikal' a dense jungle,
// 'balete' a dark old forest of balete with hanging roots, 'niyugan' a coconut grove in loose rows over grass.
// linaw keeps a round clearing empty; siksik scales the density (1). gabi: darker, bluer colours for night; ulap: low
// mist; alitaptap: a count of fireflies. userData.update(t), userData.puno[] ({ kind, x, z, s }) every tree placed.
export function gubat2(o = {}) {
  const uri = o.uri ?? 'tropikal', LX = o.lapad ?? 40, LZ = o.lalim ?? 30, r = rng(o.seed ?? 21), gabi = !!o.gabi, sk = o.siksik ?? 1;
  const G = new THREE.Group(), placed = [];
  const out = (x, z, pad = 0) => (o.linaw && Math.hypot(x - o.linaw[0], z - o.linaw[1]) < o.linaw[2] + pad) || (o.iwas && o.iwas(x, z));
  const tint = gabi ? new THREE.Color().setRGB(...(o.kulayGabi ?? [.42, .5, .72])) : new THREE.Color().setRGB(...(uri === 'balete' ? [.8, .86, .82] : [1, 1, 1]));
  for (const [kinds, sp, per, [s0, s1]] of URI[uri]) {
    const list = [];
    if (kinds === 'grid') {
      for (let x = -LX / 2 + sp / 2; x < LX / 2; x += sp) for (let z = -LZ / 2 + sp / 2; z < LZ / 2; z += sp * .9) {
        const xx = x + (r() - .5) * sp * .5, zz = z + (r() - .5) * sp * .5; if (out(xx, zz, 1)) continue;
        list.push({ kind: pick(r, ['niyog0', 'niyog1', 'niyog2', 'niyog3']), x: xx, z: zz });
      }
    } else {
      const N = Math.round(LX * LZ / per * sk), cell = sp, grid = new Map(), key = (i, j) => i + ',' + j;
      for (let i = 0; i < N * 4 && list.length < N; i++) {
        const x = (r() - .5) * LX, z = (r() - .5) * LZ; if (out(x, z, sp * .3)) continue;
        const gi = Math.floor(x / cell), gj = Math.floor(z / cell); let ok = true;
        for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (const q of grid.get(key(gi + a, gj + b)) ?? []) if (Math.hypot(q.x - x, q.z - z) < sp) { ok = false; break; }
        if (!ok) continue;
        const it = { kind: pick(r, kinds), x, z }; list.push(it); const k = key(gi, gj); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(it);
      }
    }
    for (const it of list) { it.s = lerp(s0, s1, r()); it.ry = r() * TAU; it.c = tint.clone().multiplyScalar(.82 + r() * .3); it.c.r *= .95 + r() * .1; it.c.b *= .95 + r() * .1; placed.push(it); }
  }
  // one instanced mesh per kind and material
  const byKind = new Map(); for (const it of placed) { if (!byKind.has(it.kind)) byKind.set(it.kind, []); byKind.get(it.kind).push(it); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V();
  for (const [kind, list] of byKind) for (const [m, g] of TPLS[kind]()) {
    const I = new THREE.InstancedMesh(g, m, list.length); I.castShadow = true; I.receiveShadow = true; if (m.userData.ugat) I.userData.noInk = true;   // the far hanging roots: no lines, or they read as black strings
    list.forEach((it, i) => { q.setFromAxisAngle(UP, it.ry); m4.compose(p.set(it.x, 0, it.z), q, sc.setScalar(it.s)); I.setMatrixAt(i, m4); I.setColorAt(i, it.c); });
    I.computeBoundingSphere(); G.add(I);
  }
  // ground
  if (o.lupa !== false) {
    const gc = { tropikal: '#3f5a2e', balete: '#3a4a30', niyugan: '#6f9a45' }[uri], gm = mat('kal-sahig-' + uri + gabi, () => std(C(gc).multiply(gabi ? C('#9aa6c0') : C(0xffffff)), { map: tButil(), roughness: 1 }));
    const pl = mesh(new THREE.PlaneGeometry(LX + 40, LZ + 40), gm, false, true); pl.rotation.x = -PI / 2; pl.position.y = -.01;
    pl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (LX + 40) / 9; }); G.add(pl);
  }
  if (o.damo ?? uri === 'niyugan') G.add(damo2({ area: [-LX / 2, LX / 2, -LZ / 2, LZ / 2], n: Math.round(LX * LZ * (o.damo === true || o.damo == null ? 1.2 : o.damo)), kulay: gabi ? 'gabi' : 'berde', bulaklak: uri === 'niyugan' ? Math.round(LX * LZ * .08) : 0, seed: (o.seed ?? 21) + 1, iwas: o.linaw ? (x, z) => Math.hypot(x - o.linaw[0], z - o.linaw[1]) < o.linaw[2] * .6 : null }));
  const upd = [];
  if (o.ulap) { const u = ulapLupa({ area: [LX, LZ], n: o.ulap === true ? Math.round(LX * LZ / 70) : o.ulap, kulay: gabi ? 0x6a7aa8 : 0xe8eef0, seed: (o.seed ?? 21) + 5, iwas: o.linaw ? (x, z) => Math.hypot(x - o.linaw[0], z - o.linaw[1]) < o.linaw[2] + 3 : null }); G.add(u); upd.push(u); }
  if (o.alitaptap) { const f = alitaptap({ n: o.alitaptap === true ? 80 : o.alitaptap, gitna: [o.linaw?.[0] ?? 0, 1.6, o.linaw?.[1] ?? 0], sukat: o.linaw ? [o.linaw[2] * 2.4, 2.6, o.linaw[2] * 2.4] : [LX * .8, 2.6, LZ * .8], seed: (o.seed ?? 21) + 7 }); G.add(f); upd.push(f); }
  G.userData.update = t => { HANGIN.value = t; upd.forEach(u => u.userData.update(t)); };
  G.userData.puno = placed;
  return G;
}
// kagubatanGabi(o): gubat2 for a horror night: a balete forest, dark blue colours, low mist, fireflies (any gubat2 option)
export function kagubatanGabi(o = {}) { return gubat2({ uri: 'balete', gabi: true, ulap: true, alitaptap: 70, ...o }); }
// low mist: soft sprites hugging the ground, drifting slowly
function ulapLupa(o = {}) {
  const [W, D] = o.area ?? [30, 30], n = o.n ?? 20, r = rng(o.seed ?? 3), G = new THREE.Group(), ps = [];
  for (let i = 0; i < n; i++) {
    const x = (r() - .5) * W, z = (r() - .5) * D; if (o.iwas?.(x, z)) continue;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tUsok(), color: o.kulay ?? 0xdde6ee, transparent: true, opacity: (o.opacity ?? .22) * (.6 + r() * .5), depthWrite: false, fog: true }));
    sp.userData.own = true; const w = 6 + r() * 7; sp.scale.set(w, w * .2, 1); sp.position.set(x, .3 + r() * .6, z); G.add(sp); ps.push([sp, x, r() * TAU]);
  }
  G.userData.update = t => ps.forEach(([sp, x, ph]) => { sp.position.x = x + Math.sin(t * .15 + ph) * 1.5; });
  return G;
}

// ======================================================================================================
// RICE PADDIES
// ======================================================================================================
// a rice hill (one transplanted clump) for each stage; origin at its base
const PALAY = {
  punla: { h: .24, n: 6, lean: .35, w: .012, c0: '#6fae45', c1: '#b9e27a', sp: .26 },
  berde: { h: .74, n: 11, lean: .32, w: .016, c0: '#3f8a34', c1: '#93cc55', sp: .3 },
  ginto: { h: .82, n: 10, lean: .36, w: .016, c0: '#8f9a3e', c1: '#dcc35a', sp: .32, uhay: 5 },
};
const palayGeo = yugto => keepGeo('kal-palay-' + yugto, () => {
  const P = PALAY[yugto], r = rng(17), parts = talim([], { r, n: P.n, h: P.h, lean: P.lean, w: P.w, c0: P.c0, c1: P.c1, seg: 3 });
  // ripe heads: golden panicles arching over from the top of the clump
  for (let i = 0; i < (P.uhay ?? 0); i++) {
    const az = i / P.uhay * TAU + r() * .6, dx = Math.cos(az), dz = Math.sin(az), base = V(dx * .06, P.h * .85, dz * .06);
    const pts = [base, base.clone().add(V(dx * .1, .1, dz * .1)), base.clone().add(V(dx * .22, .04, dz * .22)), base.clone().add(V(dx * .28, -.14, dz * .28))];
    parts.push(tubo(pts, k => { const rr = .012 + .01 * Math.sin(PI * k); return [rr * 1.3, rr]; }, { rad: 4, seg: 6, kulay: (k, c) => c.copy(C('#e7bf4a')).multiplyScalar(lerp(.95, 1.1, k)) }));
  }
  return merge(parts);
});
// a dike (pilapil): a trapezoid of earth with grass on top, along a to b (top at y top), wider when w > 1
function pilapilGeo(a, b, w, top) {
  const d = V(b.x - a.x, 0, b.z - a.z), L = d.length(); d.normalize(); const s = V(-d.z, 0, d.x);
  const A = a.clone().addScaledVector(d, -.3 * w), B = b.clone().addScaledVector(d, .3 * w);
  const sec = [[-.62, -.3], [-.42, top - .16], [-.2, top], [.2, top], [.42, top - .16], [.62, -.3]].map(([x, y]) => [x * w, y]);
  const pos = [], col = [], cG = C('#7d9a48'), cE = C('#8a6a48'), cD = C('#6a5038');
  const at = (P, [x, y]) => [P.x + s.x * x, y, P.z + s.z * x];
  for (let i = 0; i < sec.length - 1; i++) {
    const a0 = at(A, sec[i]), a1 = at(A, sec[i + 1]), b0 = at(B, sec[i]), b1 = at(B, sec[i + 1]);
    pos.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    const c = i === 2 ? cG : (i === 1 || i === 3) ? cG.clone().lerp(cE, .55) : cE;
    for (let k = 0; k < 6; k++) { const y = pos[pos.length - 18 + k * 3 + 1]; const cc = c.clone().lerp(cD, i === 0 || i === 4 ? sstep(top - .2, -.3, y) * .8 : 0); col.push(cc.r, cc.g, cc.b); }
  }
  for (const [P, flip] of [[A, -1], [B, 1]]) for (let i = 1; i < sec.length - 1; i++) {
    const p0 = at(P, sec[0]), p1 = at(P, sec[i]), p2 = at(P, sec[i + 1]);
    if (flip > 0) pos.push(...p0, ...p1, ...p2); else pos.push(...p0, ...p2, ...p1);
    for (let k = 0; k < 3; k++) col.push(cE.r, cE.g, cE.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
// palayan({ lapad, lalim, yugto: 'punla' | 'berde' | 'ginto', tubig, sukat: [x, z], kanal, paligid, oras, seed, siksik, kulayTubig }):
// rice paddies filling lapad (x) by lalim (z) round the origin, in a grid of plots about sukat metres (jittered) with
// raised earth dikes (pilapil, top at y .3) you can walk on, a wide path along the front (+Z) edge, a canal along the
// back (-Z) edge, water at y 0 between the plants that reflects the sky of oras, the rice instanced (seedlings, green,
// or golden with drooping heads). tubig: false for a drained field (default for 'ginto'). paligid: grass round the field.
// userData: pilapil[] ({ a, b } top centre lines: a card walks at a.lerp(b, k)), daan ({ a, b }, the front path),
// taasPilapil (.3), tubigY (0), kanal ({ z, y }), palay (the InstancedMesh), update(t) (rice in the wind).
export function palayan(o = {}) {
  const LX = o.lapad ?? 60, LZ = o.lalim ?? 40, yugto = o.yugto ?? 'berde', basa = o.tubig ?? (yugto !== 'ginto'), r = rng(o.seed ?? 13);
  const [px, pz] = o.sukat ?? [10, 8], nx = Math.max(1, Math.round(LX / px)), nz = Math.max(1, Math.round(LZ / pz)), TOP = .3, MUD = basa ? -.12 : -.06;
  const G = new THREE.Group(), U = { pilapil: [] };
  // grid nodes, jittered inside (the border stays straight)
  const N = []; for (let i = 0; i <= nx; i++) { N.push([]); for (let j = 0; j <= nz; j++) { const ji = i > 0 && i < nx, jj = j > 0 && j < nz; N[i].push(V(-LX / 2 + i * LX / nx + (ji ? (r() - .5) * px * .25 : 0), TOP, -LZ / 2 + j * LZ / nz + (jj ? (r() - .5) * pz * .25 : 0))); } }
  const dikes = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) dikes.push([N[i][j], N[i][j + 1], 1]);
  for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) dikes.push([N[i][j], N[i + 1][j], j === nz ? 2.2 : 1]);
  G.add(mesh(merge(dikes.map(([a, b, w]) => prep(pilapilGeo(a, b, w, TOP)))), kahoyMat(), true, true));
  for (const [a, b] of dikes) U.pilapil.push({ a: a.clone(), b: b.clone() });
  U.daan = { a: N[0][nz].clone(), b: N[nx][nz].clone() };
  // grass along the dikes
  const tufts = [];
  for (const [a, b, w] of dikes) { const L = a.distanceTo(b), n = Math.round(L / .5); for (let k = 0; k < n; k++) { const t = r(), side = (r() < .5 ? -1 : 1) * (.12 + r() * .14) * w, d = V(b.x - a.x, 0, b.z - a.z).normalize(); tufts.push([a.x + (b.x - a.x) * t - d.z * side, a.z + (b.z - a.z) * t + d.x * side]); } }
  const tuftGeo = keepGeo('kal-tuft-palay', () => merge(talim([], { r: rng(6), n: 7, h: .26, lean: .5, w: .02, c0: '#4f7d30', c1: '#a9cf63' })));
  const TI = walangGuhit(new THREE.InstancedMesh(tuftGeo, swayMat('kal-damo-m', .12), tufts.length)); TI.castShadow = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V(), col = C(0xffffff);
  tufts.forEach(([x, z], i) => { const s = .6 + r() * .8; m4.compose(p.set(x, TOP - .03, z), q.setFromAxisAngle(UP, r() * TAU), sc.set(s, s, s)); TI.setMatrixAt(i, m4); TI.setColorAt(i, col.setScalar(.85 + r() * .3)); });
  G.add(TI);
  // the rice: rows inside each plot (bilinear over the plot's four corners)
  const P = PALAY[yugto], sp = P.sp / Math.sqrt(o.siksik ?? 1), spots = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const A = N[i][j], B = N[i + 1][j], Cc = N[i + 1][j + 1], D = N[i][j + 1];
    const w = (A.distanceTo(B) + D.distanceTo(Cc)) / 2, h = (A.distanceTo(D) + B.distanceTo(Cc)) / 2, mg = .55;
    const nu = Math.floor((w - 2 * mg) / sp), nv = Math.floor((h - 2 * mg) / sp);
    for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) {
      const uu = (mg + u * sp) / w, vv = (mg + v * sp) / h;
      const x = lerp(lerp(A.x, B.x, uu), lerp(D.x, Cc.x, uu), vv) + (r() - .5) * .05, z = lerp(lerp(A.z, B.z, uu), lerp(D.z, Cc.z, uu), vv) + (r() - .5) * .05;
      spots.push([x, z]);
    }
  }
  const RI = walangGuhit(new THREE.InstancedMesh(palayGeo(yugto), swayMat('kal-palay-m', yugto === 'punla' ? .05 : .09, { roughness: .8 }), spots.length)); RI.castShadow = false; RI.receiveShadow = true;
  spots.forEach(([x, z], i) => { const s = .85 + r() * .3; m4.compose(p.set(x, MUD, z), q.setFromAxisAngle(UP, r() * TAU), sc.set(s, s * (.9 + r() * .2), s)); RI.setMatrixAt(i, m4); RI.setColorAt(i, col.setRGB(.9 + r() * .15, .9 + r() * .15, .88 + r() * .12)); });
  RI.computeBoundingSphere(); G.add(RI); U.palay = RI;
  // mud and water
  const mud = mesh(uvM(new THREE.PlaneGeometry(LX, LZ), LX, LZ, 6), mat('kal-putik' + basa, () => std(basa ? 0x4a3a28 : 0x6a5236, { map: tButil(), roughness: basa ? .9 : 1 })), false, true);
  mud.rotation.x = -PI / 2; mud.position.y = MUD; G.add(mud);
  let water = null;
  if (basa) {
    water = mesh(uvM(new THREE.PlaneGeometry(LX, LZ), LX, LZ), tubigMat({ oras: o.oras ?? 'araw', kulay: o.kulayTubig ?? 0x6f7f5e, opacity: .86, metal: .35 }), false, true);
    water.rotation.x = -PI / 2; water.position.y = 0; water.renderOrder = 2; G.add(water);
  }
  // the canal along the back
  if (o.kanal !== false) {
    const z0 = -LZ / 2 - .5, zc = z0 - 1.25, Lk = LX + (o.paligid === false ? 0 : 200);
    const sec = [[z0, -.28], [z0 - .45, -.62], [z0 - 2.05, -.62], [z0 - 2.5, .25]];
    const pos = [], cE = C('#6f553a'), cols = [];
    for (let i = 0; i < sec.length - 1; i++) { const [za, ya] = sec[i], [zb, yb] = sec[i + 1]; pos.push(-Lk / 2, ya, za, -Lk / 2, yb, zb, Lk / 2, ya, za, Lk / 2, ya, za, -Lk / 2, yb, zb, Lk / 2, yb, zb); for (let k = 0; k < 6; k++) cols.push(cE.r, cE.g, cE.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
    const tr = mesh(g, mat('kal-lupa-v', () => std(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide })), false, true); G.add(tr);
    const kw = mesh(uvM(new THREE.PlaneGeometry(Lk, 2.4), Lk, 2.4), tubigMat({ oras: o.oras ?? 'araw', kulay: 0x4a5a48, metal: .35 }), false, true); kw.rotation.x = -PI / 2; kw.position.set(0, -.14, zc); kw.renderOrder = 2; G.add(kw);
    U.kanal = { z: zc, y: -.14 };
  }
  // grass all round
  if (o.paligid !== false) {
    const gm = mat('kal-damuhan', () => std(0x7fa452, { map: tButil(), roughness: 1 })), E = 200;
    const zBack = o.kanal !== false ? -LZ / 2 - 3 : -LZ / 2 - .2;
    for (const [x0, x1, z0, z1] of [[-E, E, LZ / 2 + .3, E], [-E, E, -E, zBack], [-E, -LX / 2 - .3, zBack, LZ / 2 + .3], [LX / 2 + .3, E, zBack, LZ / 2 + .3]]) {
      const pl = mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), gm, false, true); pl.rotation.x = -PI / 2; pl.position.set((x0 + x1) / 2, TOP - .05, (z0 + z1) / 2);
      pl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? (z1 - z0) : (x1 - x0)) / 8; }); G.add(pl);
    }
  }
  const nmap = water ? water.material.normalMap : null;
  Object.assign(G.userData, U, { taasPilapil: TOP, tubigY: basa ? 0 : null, update: t => { HANGIN.value = t; if (nmap) nmap.offset.set(t * .004, t * .003); } });
  return G;
}
// palayanCrossSection({ lapad, lalim, yugto }): a cut block of a paddy for an explainer: subsoil, a hard plough pan, the
// soft mud, the water on top, a dike at the left end, rice plants with their pale roots on the cut face (+Z, toward the
// camera). About 2.4 m wide, 1 m deep, the water top at y .95. userData: tubigY, putikY, ugat (the roots), halaman.
const tHiwa = (key, base, dots) => ctex('kal-hiwa-' + key, 256, 256, (g, w, h) => {
  const r = rng(key.length * 7); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, rad = 10 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(0,0,0,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < dots; i++) { const x = r() * w, y = r() * h, s = 2 + r() * 6; g.fillStyle = r() < .5 ? 'rgba(255,240,210,.35)' : 'rgba(40,25,10,.35)'; g.beginPath(); g.ellipse(x, y, s, s * .7, r() * 3, 0, TAU); g.fill(); }
});
export function palayanCrossSection(o = {}) {
  const W = o.lapad ?? 2.4, D = o.lalim ?? 1, yugto = o.yugto ?? 'berde', r = rng(5), G = new THREE.Group();
  const layers = [['ilalim', 0, .42, '#b0773f', 60], ['matigas', .42, .5, '#8d7b68', 20], ['putik', .5, .8, '#5c4229', 30]];
  for (const [k, y0, y1, c, dots] of layers) G.add(box(W, y1 - y0, D, mat('kal-hiwa-m-' + k, () => std(0xffffff, { map: tHiwa(k, c, dots), roughness: 1 })), 0, (y0 + y1) / 2, 0, { tile: .7 }));
  // a dike at the left end, above the water
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, .8); sh.lineTo(-W / 2 + .75, .8); sh.lineTo(-W / 2 + .45, 1.12); sh.lineTo(-W / 2, 1.12); sh.closePath();
  const dg = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false }); dg.translate(0, 0, -D / 2);
  G.add(mesh(dg, mat('kal-hiwa-m-pilapil', () => std(0xffffff, { map: tHiwa('pilapil', '#7a5a3a', 30), roughness: 1 }))));
  G.add(box(.5, .04, D, mat('kal-damo-tuktok', () => std(0x7d9a48, { roughness: 1 })), -W / 2 + .24, 1.14, 0));
  const water = box(W - .6, .15, D, mat('kal-tubig-hiwa', () => new THREE.MeshStandardMaterial({ color: 0x5fb3d9, roughness: .05, metalness: .1, transparent: true, opacity: .5, depthWrite: false })), .3, .875, 0);
  water.castShadow = false; water.renderOrder = 3; G.add(water);
  const plants = new THREE.Group(), roots = [], rootM = mat('kal-ugat-palay', () => std(0xefe3c4, { roughness: .9 }));
  const pg = palayGeo(yugto === 'punla' ? 'berde' : yugto);
  for (const [z, front] of [[D / 2 - .06, true], [-.12, false]]) for (let i = 0; i < 6; i++) {
    const x = -W / 2 + .85 + i * (W - 1.05) / 5;
    const pm = mesh(pg, swayMat('kal-palay-m', .09, { roughness: .8 }), false, true); pm.position.set(x + (front ? 0 : .15), .8, z); pm.rotation.y = r() * TAU; walangGuhit(pm); plants.add(pm);
    if (!front) continue;
    for (let k = 0; k < 16; k++) {
      const ex = x + (r() - .5) * .34, ey = .8 - .08 - r() * .2, mx = lerp(x, ex, .5) + (r() - .5) * .05;
      roots.push(tubo([V(x, .8, D / 2 + .004), V(mx, (.8 + ey) / 2 + .02, D / 2 + .006), V(ex, ey, D / 2 + .006)], k2 => { const rr = lerp(.007, .003, k2); return [rr, rr * .5]; }, { rad: 4, seg: 6, kulay: (k2, c) => c.copy(C('#f1e6c8')) }));
    }
  }
  G.add(plants);
  const ug = mesh(merge(roots), mat('kal-ugat-palay-v', () => std(0xffffff, { vertexColors: true, roughness: .9, emissive: 0x2a2418, emissiveIntensity: .3 })), false, false); ug.userData.noInk = true; G.add(ug);
  Object.assign(G.userData, { tubigY: .95, putikY: .8, ugat: ug, halaman: plants, update: t => { HANGIN.value = t; } });
  return G;
}

// ======================================================================================================
// A RIVER
// ======================================================================================================
// alon({ x, z, y, laki, dami, bilis, kapal, kulay, opacity, ulit }): white ripple rings spreading on water from (x, z)
// at height y: dami rings, each growing to laki metres in bilis seconds and fading; ulit: false for one ring only (a
// drop). userData.update(t). Put y a hair over the water (ilog2's userData.alon does it for you).
export function alon(o = {}) {
  const R = o.laki ?? 1.4;
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uR: { value: R }, uN: { value: o.dami ?? 3 }, uP: { value: o.bilis ?? 2.4 }, uW: { value: o.kapal ?? .05 }, uC: { value: C(o.kulay ?? 0xffffff) }, uA: { value: o.opacity ?? .85 }, uR0: { value: o.simula ?? .1 }, uOnce: { value: o.ulit === false ? 1 : 0 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uT, uR, uN, uP, uW, uA, uR0, uOnce; uniform vec3 uC; varying vec2 vP;
      void main(){ float d = length(vP), a = 0.;
        for (int i = 0; i < 8; i++) { if (float(i) >= uN) break;
          float ph = uOnce > .5 ? clamp((uT - float(i) * uP / uN * .5) / uP, 0., 1.) : fract(uT / uP + float(i) / uN);
          if (uOnce > .5 && (uT - float(i) * uP / uN * .5) < 0.) continue;
          float rr = mix(uR0, uR, 1. - pow(1. - ph, 2.)), w = uW * (1. - .45 * ph);
          a = max(a, (1. - smoothstep(w * .35, w, abs(d - rr))) * pow(1. - ph, 1.1) * smoothstep(0., .06, ph)); }
        if (a < .01) discard; gl_FragColor = vec4(uC, a * uA); }`,
    transparent: true, depthWrite: false,
  });
  const me = new THREE.Mesh(new THREE.PlaneGeometry(2 * R + .2, 2 * R + .2), m);
  me.rotation.x = -PI / 2; me.position.set(o.x ?? 0, o.y ?? .01, o.z ?? 0); me.renderOrder = 3; me.userData.noInk = true; me.userData.own = true;
  const off = o.simulaT ?? 0;
  me.userData.update = t => { m.uniforms.uT.value = t - off; };
  return me;
}
// ilog2({ haba, lapad, lalim, pampang, liko, oras, kulay, seed, damo, tambo, bato, liryo, paligid }): a river along X (haba long,
// lapad wide, lalim deep in the middle) between grassy banks (pampang metres each side) with a muddy edge, rocks,
// reeds with pale plumes (talahib) and lily pads; the water is a glossy teal plane at y -.35 reflecting the sky of oras.
// The bank tops are near y 0; paligid (default on) lays plain grass beyond the banks. The river ends at x = +-haba/2:
// make it long enough to fill the frame. userData: tubigY (-.35), taas(x, z) the ground or riverbed height (stand a card on it:
// a card at 1.6 m stands waist deep where taas is about -1.2), gitna(x) the middle line's z, alon(x, z, o) adds ripple
// rings there and returns them, update(t).
export function ilog2(o = {}) {
  const L = o.haba ?? 40, W = o.lapad ?? 8, Dp = o.lalim ?? 1.5, B = o.pampang ?? 8, sd = o.seed ?? 3, r = rng(sd), WY = -.35;
  const G = new THREE.Group(), upd = [];
  const cz = x => (o.liko ?? 1.2) * Math.sin(x / 9 + sd), hw = x => W / 2 * (1 + .1 * Math.sin(x / 5.3 + sd * 2));
  const taas = (x, z) => {
    const d = Math.abs(z - cz(x)), e = d - hw(x);
    if (e < 0) { const k = clamp(-e / hw(x)); return WY - .12 - Dp * Math.pow(k, .55); }
    return lerp(WY - .12, 0, sstep(0, 1.9, e)) + .2 * (fbm(x * .25 + sd, z * .25, 3) - .5) * sstep(.5, 3, e);
  };
  // terrain
  const ZW = W / 2 + B, nX = Math.round(L / .3), nZ = Math.round(2 * ZW / .25), pos = [], col = [], uv = [], idx = [], c = C(0);
  const cBed = C('#3f3a2c'), cMud = C('#6b5536'), cSand = C('#a08a62'), cG1 = C('#6e9a45'), cG2 = C('#86a852');
  for (let j = 0; j <= nZ; j++) for (let i = 0; i <= nX; i++) {
    const x = -L / 2 + i * L / nX, z = -ZW + j * 2 * ZW / nZ, y = taas(x, z), e = Math.abs(z - cz(x)) - hw(x);
    pos.push(x, y, z); uv.push(x / 4, z / 4);
    c.copy(cG1).lerp(cG2, fbm(x * .2, z * .2, 2));
    c.lerp(cSand, 1 - sstep(.4, 1.4, e)); c.lerp(cMud, 1 - sstep(-.1, .5, e)); c.lerp(cBed, 1 - sstep(-.8, -.1, e));
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < nZ; j++) for (let i = 0; i < nX; i++) { const a = j * (nX + 1) + i, b = a + 1, cc = a + nX + 1, d = cc + 1; idx.push(a, cc, b, b, cc, d); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
  G.add(mesh(tg, mat('kal-lupa-ilog', () => std(0xffffff, { vertexColors: true, map: tButil(), roughness: .95 })), false, true));
  // the water
  const wm = tubigMat({ oras: o.oras ?? 'araw', kulay: o.kulay ?? 0x2d5560, metal: .38 });
  const water = mesh(uvM(new THREE.PlaneGeometry(L, 2 * ZW), L, 2 * ZW), wm, false, true); water.rotation.x = -PI / 2; water.position.y = WY; water.renderOrder = 2; G.add(water);
  // plain grass beyond the banks (paligid: false to leave it out)
  if (o.paligid !== false) for (const sg of [-1, 1]) {
    const E = 200, pl = mesh(new THREE.PlaneGeometry(L, E), mat('kal-damuhan', () => std(0x7fa452, { map: tButil(), roughness: 1 })), false, true);
    pl.rotation.x = -PI / 2; pl.position.set(0, -.04, sg * (ZW - .6 + E / 2)); pl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? E : L) / 8; }); G.add(pl);
  }
  const nmap = wm.normalMap;
  // rocks along the edges and a few in the water
  if (o.bato !== false) G.add(batuhan({ area: [-L / 2, L / 2, -ZW, ZW], n: o.bato ?? Math.round(L * 1.6), laki: [.25, 1.1], taas, seed: sd + 4, iwas: (x, z) => { const e = Math.abs(z - cz(x)) - hw(x); return e < -1.2 || e > 1.6 || hash(x, z) < .25; } }));
  // grass on the banks
  if (o.damo !== false) G.add(damo2({ area: [-L / 2, L / 2, -ZW, ZW], n: Math.round(L * B * 1.6), taas, seed: sd + 5, bulaklak: Math.round(L * B * .06), iwas: (x, z) => Math.abs(z - cz(x)) - hw(x) < 1.3 }));
  // reeds with plumes near the water line
  if (o.tambo !== false) {
    const reed = keepGeo('kal-tambo', () => {
      const rr = rng(8), parts = talim([], { r: rr, n: 12, h: 1.5, lean: .22, w: .024, c0: '#4d7a32', c1: '#a6c867', seg: 4 });
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + rr(), tip = V(Math.cos(a) * .3, 1.75 + rr() * .3, Math.sin(a) * .3); parts.push(prep(new THREE.CylinderGeometry(.006, .009, tip.y, 4).translate(0, tip.y / 2, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, tip.x / tip.y, tip.z / tip.y, 0, 0)), C('#8a9a52'))); const pl = new THREE.SphereGeometry(.07, 8, 6); pl.scale(.7, 3.2, .7); pl.rotateZ(-.25 * Math.cos(a)); pl.rotateX(.25 * Math.sin(a)); pl.translate(tip.x, tip.y + .12, tip.z); pl.deleteAttribute('uv'); parts.push(prep(pl, C('#efe4c8'))); }
      return merge(parts);
    });
    const spots = []; for (let i = 0; i < (o.tambo ?? Math.round(L * 1.4)); i++) { const x = (r() - .5) * L, sgn = r() < .5 ? -1 : 1, e = -.5 + r() * 1.6, z = cz(x) + sgn * (hw(x) + e); spots.push([x, z]); }
    const RI = walangGuhit(new THREE.InstancedMesh(reed, swayMat('kal-tambo-m', .05), spots.length)); RI.castShadow = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V(), cc = C(0xffffff);
    spots.forEach(([x, z], i) => { const s = .7 + r() * .6; m4.compose(p.set(x, Math.max(taas(x, z), WY - .2) - .05, z), q.setFromAxisAngle(UP, r() * TAU), sc.set(s, s * (.8 + r() * .5), s)); RI.setMatrixAt(i, m4); RI.setColorAt(i, cc.setScalar(.85 + r() * .3)); });
    G.add(RI);
  }
  // lily pads in the calm water near the banks, a few flowers
  if (o.liryo !== false) {
    const pad = keepGeo('kal-liryo', () => { const s = new THREE.Shape(); s.absarc(0, 0, 1, .25, TAU - .25, false); s.lineTo(0, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: false, curveSegments: 18 }); g.rotateX(-PI / 2); g.deleteAttribute('uv'); return prep(g, C('#5a9a3e')); });
    const spots = []; for (let i = 0; i < (o.liryo ?? Math.round(L * 1.2)); i++) { const x = (r() - .5) * L, sgn = r() < .5 ? -1 : 1, z = cz(x) + sgn * (hw(x) - .5 - r() * 1.8); spots.push([x, z, .16 + r() * .2]); }
    const PI2 = new THREE.InstancedMesh(pad, mat('kal-liryo-m', () => std(0xffffff, { vertexColors: true, roughness: .6 })), spots.length); PI2.castShadow = false; PI2.receiveShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), p = V(), cc = C(0xffffff);
    spots.forEach(([x, z, s], i) => { m4.compose(p.set(x, WY - .025, z), q.setFromAxisAngle(UP, r() * TAU), sc.set(s, 1, s)); PI2.setMatrixAt(i, m4); PI2.setColorAt(i, cc.setRGB(.8 + r() * .3, .85 + r() * .25, .8 + r() * .2)); });
    G.add(PI2);
    const fl = keepGeo('kal-liryo-bulaklak', () => { const parts = []; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, g = new THREE.SphereGeometry(.05, 8, 5); g.scale(.45, .9, .45); g.rotateZ(.7); g.rotateY(-a); g.translate(Math.cos(a) * .035, .05, Math.sin(a) * .035); g.deleteAttribute('uv'); parts.push(prep(g, C('#f6b8cf'))); } const cg = new THREE.SphereGeometry(.025, 6, 4); cg.translate(0, .05, 0); cg.deleteAttribute('uv'); parts.push(prep(cg, C('#ffd84a'))); return merge(parts); });
    const nf = Math.max(1, Math.round(spots.length / 7)), FI = new THREE.InstancedMesh(fl, mat('kal-liryo-b', () => std(0xffffff, { vertexColors: true, roughness: .6 })), nf);
    for (let i = 0; i < nf; i++) { const [x, z] = spots[i * 7 % spots.length]; m4.compose(p.set(x + .05, WY, z + .05), q.setFromAxisAngle(UP, r() * TAU), sc.setScalar(1.2)); FI.setMatrixAt(i, m4); }
    G.add(FI);
  }
  Object.assign(G.userData, {
    tubigY: WY, taas, gitna: cz,
    alon(x, z, oo = {}) { const a = alon({ x, z, y: WY + .012, ...oo }); G.add(a); upd.push(a); return a; },
    update(t) { HANGIN.value = t; nmap.offset.set(t * .012, t * .004); upd.forEach(u => u.userData.update(t)); },
  });
  return G;
}

// ======================================================================================================
// A SUNSET BACKDROP
// ======================================================================================================
// bundok2({ oras, layo, lapad, taas, bulkan, bulkanAt, usok, araw, arawAt, arawTaas, seed }): layered hill ridges (four, from near to far, each
// paler toward the horizon with mist at its foot) and a volcano cone (bulkan: true, default) in an arc round the
// origin toward -Z, layo metres away (the nearest ridge; the farthest about 2.3 layo). Flat, unlit colours made for
// the hour: 'hapon' purples and pinks, 'araw' blue-greens, 'gabi' navy, 'madaling' dawn mauves. araw: a setting sun
// disc behind the ridges (default on for 'hapon'); usok: a plume from the crater. bulkanAt / arawAt: their angles
// (radians from -Z toward +X); arawTaas: the sun's height (26, scaled with layo). Turn the group to aim it, and put it
// at the camera's x, z (the arc is centred on its origin, so from far off-centre its ends show).
const PALETA = {
  hapon: { L: ['#3e2f52', '#6a4468', '#9a5a7c', '#c98190'], haze: '#f3a07c', bul: '#7f4f73', top: '#ffd0a0' },
  araw: { L: ['#3d7a52', '#5e9873', '#88b6a3', '#b3d1d3'], haze: '#d6e9f2', bul: '#6f9a8c', top: '#e8f4f0' },
  gabi: { L: ['#0f1533', '#18214a', '#232f60', '#334178'], haze: '#2c3a72', bul: '#1d2758', top: '#5a6aa8' },
  madaling: { L: ['#3a3566', '#5c4d7e', '#8a6e94', '#c299a4'], haze: '#ffc6a0', bul: '#6e5788', top: '#ffd8b0' },
};
export function bundok2(o = {}) {
  const oras = o.oras ?? 'hapon', P = PALETA[oras] ?? (oras === 'bagyo' ? { L: ['#2c3138', '#3c434b', '#4f575e', '#646c72'], haze: '#5d656c', bul: '#3a4148', top: '#7a828a' } : PALETA.araw);
  const layo = o.layo ?? 60, span = o.lapad ?? 2.6, ht = (o.taas ?? 1) * layo / 60, sd = o.seed ?? 5, G = new THREE.Group();
  const haze = C(P.haze), mBasic = mat('kal-bundok-m', () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  const DIST = [1, 1.35, 1.8, 2.3], BASE = [2, 5, 9, 14], AMP = [5, 8, 11, 13];
  P.L.forEach((hc, L) => {
    const D = layo * DIST[L], n = 220, pos = [], col = [], idx = [], c0 = C(hc), cTop = c0.clone().lerp(C(P.top), .12), cMid = c0.clone().lerp(haze, .45), cBot = c0.clone().lerp(haze, .8);
    for (let i = 0; i <= n; i++) {
      const a = -span / 2 + span * i / n, x = Math.sin(a) * D, z = -Math.cos(a) * D;
      const h = (BASE[L] + AMP[L] * (fbm(a * (2.2 + L * .8) + L * 7.3 + sd, L * 3.1 + sd, 4) - .32) * 1.7 + AMP[L] * .35 * Math.max(0, Math.sin(a * 3 + L + sd))) * ht;
      pos.push(x, h, z, x, h - 7 * ht, z, x, -8, z);
      col.push(cTop.r, cTop.g, cTop.b, cMid.r, cMid.g, cMid.b, cBot.r, cBot.g, cBot.b);
    }
    for (let i = 0; i < n; i++) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 3, a + 1, a + 4, a + 1, a + 2, a + 4, a + 4, a + 2, a + 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    G.add(mesh(g, mBasic, false, false));
  });
  const upd = [];
  if (o.bulkan !== false) {
    const H = 44 * ht, R = H * 1.25, at = o.bulkanAt ?? .1, D = layo * 2.6, prof = [];   // base front at ~1.7 layo: behind ridges 1 and 2
    for (let i = 0; i <= 40; i++) { const k = i / 40, rr = R * (1 - k) + R * .045 * k; prof.push(new THREE.Vector2(rr, H * Math.pow(Math.max(0, 1 - (rr - R * .045) / (R * .955)), 1.9))); }
    prof.push(new THREE.Vector2(R * .03, H * .985), new THREE.Vector2(0, H * .97));
    const g = new THREE.LatheGeometry(prof, 64); g.deleteAttribute('uv');
    const pg = prep(g, C(P.bul)), sun = V(-1, .3, .4).normalize(), cb = C(P.bul);
    const nn = pg.attributes.normal, pp = pg.attributes.position, cc = pg.attributes.color, cx = C(0);
    for (let i = 0; i < pp.count; i++) { const l = clamp(nn.getX(i) * sun.x + nn.getY(i) * sun.y + nn.getZ(i) * sun.z, -1, 1); cx.copy(cb).multiplyScalar(.82 + .3 * l).lerp(haze, .75 * (1 - sstep(0, H * .7, pp.getY(i)))); if (pp.getY(i) > H * .93) cx.multiplyScalar(.85); cc.setXYZ(i, cx.r, cx.g, cx.b); }
    const v = mesh(pg, mBasic, false, false); v.position.set(Math.sin(at) * D, -H * .12, -Math.cos(at) * D); G.add(v);
    if (o.usok) {
      const top = v.position.clone().add(V(0, H * .97, 0)), ps = [];
      for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tUsok(), color: oras === 'gabi' ? 0x5a6488 : 0xf2e6e0, transparent: true, depthWrite: false, fog: false, opacity: .7 })); sp.userData.own = true; G.add(sp); ps.push(sp); }
      const up = { userData: { update: t => ps.forEach((sp, i) => { const k = ((t * .05 + i / ps.length) % 1); sp.position.copy(top).add(V(k * H * .5, k * H * .45, 0)); const s = H * (.15 + k * .4); sp.scale.set(s * 2, s, 1); sp.material.opacity = .65 * (1 - k) * sstep(0, .1, k); }) } };
      upd.push(up); up.userData.update(0);
    }
  }
  if (o.araw ?? oras === 'hapon') {
    const a = o.arawAt ?? -.18, D = layo * 2.55, e = (o.arawTaas ?? 26) * ht;
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex('kal-araw', 128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,248,220,1)'); gr.addColorStop(.62, 'rgba(255,236,190,1)'); gr.addColorStop(.7, 'rgba(255,200,140,.5)'); gr.addColorStop(1, 'rgba(255,170,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    disc.userData.own = true; disc.position.set(Math.sin(a) * D, e, -Math.cos(a) * D); disc.scale.setScalar(16 * ht); disc.renderOrder = -6; G.add(disc);
    const glow = glowSprite(0xffa060, 70 * ht, .55); glow.material.fog = false; glow.position.copy(disc.position); glow.renderOrder = -6; G.add(glow);
    G.userData.araw = disc;
  }
  G.userData.update = t => upd.forEach(u => u.userData.update(t));
  return G;
}
