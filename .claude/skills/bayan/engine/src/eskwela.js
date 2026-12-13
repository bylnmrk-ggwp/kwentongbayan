// The street school: a kariton (pushcart) classroom and the places it goes: a dumpsite with shanties, a market, a
// cemetery, an award stage. From the reel si-efren-penaflorida-at-ang-paaralan-sa-509f57. Metres, +Y up; fronts face +Z.
//
//   const k = kariton({ laman: ['libro', 'pisara', 'mesa', 'upuan'] });   // k.userData.laman.libro … pop in by scale
//   const t = tambakan({ w: 30, d: 18 }); t.userData.taas(x, z)          // a garbage mountain and its height (local)
import * as THREE from 'three';
import { T, mat, std, mesh, box, rod, rng, glowSprite } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- canvas textures (cached) ----------
const TEX = new Map();
function ctex(key, w, h, draw, repeat = true) {
  if (TEX.has(key)) return TEX.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  TEX.set(key, t); return t;
}
// a blackboard with chalk writing: lines of text, smudges, a ledge of dust
export function pisaraTex(lines = ['A  BA  KA  DA', '1 + 1 = 2']) {
  return ctex('pisara-' + lines.join('|'), 1024, 640, (g, w, h) => {
    const r = rng(17);
    g.fillStyle = '#2c4a3b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, rad = 60 + r() * 160; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(230,240,230,.07)'); gr.addColorStop(1, 'rgba(230,240,230,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const size = Math.min(150, 1700 / Math.max(...lines.map(l => l.length)));
    g.font = `700 ${size}px "Segoe Print", "Comic Sans MS", cursive`;
    lines.forEach((l, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.35;
      g.fillStyle = 'rgba(248,248,238,.93)'; g.fillText(l, w / 2, y);
      g.globalCompositeOperation = 'destination-out';       // chalk is grainy
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${.25 + r() * .5})`; g.fillRect(w / 2 - 470 + r() * 940, y - size * .55 + r() * size * 1.1, 2, 2); }
      g.globalCompositeOperation = 'source-over';
    });
    g.fillStyle = 'rgba(240,240,230,.25)'; g.fillRect(0, h - 18, w, 18);
  }, false);
}
// a garbage heap seen up close: dark ground full of plastic, paper and cans
const basuraTex = () => ctex('basura', 512, 512, (g, w, h) => {
  const r = rng(31); g.fillStyle = '#4f4a40'; g.fillRect(0, 0, w, h);
  const cols = ['#e9e6dc', '#d9d3c4', '#5f8fd0', '#e06a8a', '#7cc27a', '#c9a46a', '#2f2b28', '#b8b2a4', '#e8c84a', '#9a7a58'];
  for (let i = 0; i < 1500; i++) {
    g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6.3);
    g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = .55 + r() * .45;
    const s = 3 + r() * 12; if (r() < .5) g.fillRect(-s, -s * .6, s * 2, s * 1.2); else { g.beginPath(); g.ellipse(0, 0, s, s * .6, 0, 0, 6.3); g.fill(); }
    g.restore();
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${r() < .5 ? '20,18,15' : '220,215,200'},${.15 + r() * .2})`; g.fillRect(r() * w, r() * h, 2, 2); }
});
const toldaTex = (a, b) => ctex(`tolda-${a}-${b}`, 256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * w / 8, 0, w / 8, h); } g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, h - 8, w, 8); });

// ---------- the kariton classroom ----------
// kariton({ laman, kulay, kulay2, sulat }): a wooden pushcart on two bicycle wheels, the handles toward +X, the long
// side facing +Z. laman: what is in it: 'pisara' (a blackboard standing on its back side), 'libro' (a little shelf of
// books), 'mesa' (a small table), 'upuan' (stacked stools), 'basura' (a scavenger's load: boxes, sacks, bottles).
// userData.laman[name] is each group (origin on the bed: scale it from 0 to pop it in), userData.gulong the wheels
// (rotation.z rolls them), userData.hawakan the grip (where a pusher's hands go).
export function kariton(o = {}) {
  const G = new THREE.Group();
  const L = 1.5, W = .82, R = .33, BED = .5, SIDE = .3;
  const body = mat('kariton-' + (o.kulay ?? '#ecbd52'), () => std(o.kulay ?? '#ecbd52', { roughness: .7 }));
  const trim = mat('kariton2-' + (o.kulay2 ?? '#93302a'), () => std(o.kulay2 ?? '#93302a', { roughness: .7 }));
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  const iron = mat('kariton-bakal', () => std(0x2b2b30, { metalness: .5, roughness: .5 }));
  G.add(box(L, .05, W, wood, 0, BED, 0));
  for (const s of [-1, 1]) G.add(box(L, SIDE, .04, body, 0, BED + SIDE / 2, s * (W / 2 - .02)), box(.04, SIDE, W, body, s * (L / 2 - .02), BED + SIDE / 2, 0));
  for (const s of [-1, 1]) G.add(box(L + .05, .05, .07, trim, 0, BED + SIDE, s * (W / 2 - .02)), box(.07, .05, W, trim, s * (L / 2 - .02), BED + SIDE, 0));
  // wheels under the middle, on an axle
  const tire = mat('goma', () => std(0x1c1c20, { roughness: .9 }));
  const rim = mat('rim', () => std(0xb9bcc2, { metalness: .6, roughness: .35 }));
  G.userData.gulong = [];
  for (const s of [-1, 1]) {
    const wg = new THREE.Group(); wg.position.set(0, R, s * (W / 2 + .08));
    wg.add(mesh(new THREE.TorusGeometry(R - .035, .035, 8, 28), tire), mesh(new THREE.TorusGeometry(R - .075, .012, 6, 28), rim));
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI, q = R - .075; wg.add(rod(V(Math.cos(a) * q, Math.sin(a) * q, 0), V(-Math.cos(a) * q, -Math.sin(a) * q, 0), .007, rim, 4)); }
    const hub = mesh(new THREE.CylinderGeometry(.045, .045, .07, 10), rim); hub.rotation.x = Math.PI / 2; wg.add(hub);
    G.add(wg); G.userData.gulong.push(wg);
  }
  G.add(rod(V(0, R, -W / 2 - .08), V(0, R, W / 2 + .08), .02, iron));
  for (const s of [-1, 1]) G.add(box(.07, BED - R, .05, iron, 0, (BED + R) / 2, s * (W / 2 - .1)));
  // handles toward +X, legs at -X
  for (const s of [-1, 1]) {
    G.add(rod(V(L / 2 - .15, BED - .02, s * .3), V(L / 2 + .85, BED + .32, s * .28), .022, wood));
    G.add(rod(V(-L / 2 + .1, BED, s * (W / 2 - .08)), V(-L / 2 + .12, 0, s * (W / 2 - .06)), .025, wood));
  }
  G.add(rod(V(L / 2 + .85, BED + .32, -.3), V(L / 2 + .85, BED + .32, .3), .025, trim));
  G.userData.hawakan = V(L / 2 + .85, BED + .32, 0);

  const laman = {}; G.userData.laman = laman;
  const want = new Set(o.laman ?? []);
  const slot = (name, x, z) => { const g = new THREE.Group(); g.position.set(x, BED + .025, z); G.add(g); laman[name] = g; return g; };
  if (want.has('pisara')) {
    const g = slot('pisara', 0, -W / 2 + .07);
    for (const x of [-.62, .62]) g.add(rod(V(x, 0, 0), V(x, 1.45, 0), .025, wood));
    g.add(box(1.36, .86, .04, wood, 0, 1.0, .01));
    const face = mesh(new THREE.PlaneGeometry(1.26, .76), mat('pisara-' + (o.sulat ?? []).join('|'), () => std(0xffffff, { map: pisaraTex(o.sulat), roughness: .95 })), false, true);
    face.position.set(0, 1.0, .035); g.add(face);
  }
  if (want.has('libro')) {
    const g = slot('libro', -.12, -.12);
    const shelf = mat('estante', () => std(0x8a5a36, { map: T.kahoy() }));
    g.add(box(.56, .03, .26, shelf, 0, .5, 0), box(.56, .03, .26, shelf, 0, .25, 0), box(.03, .52, .26, shelf, -.27, .26, 0), box(.03, .52, .26, shelf, .27, .26, 0), box(.56, .52, .02, shelf, 0, .26, -.12));
    const cols = [0xc0392b, 0x2f6fb5, 0x2e8b57, 0xe8a33a, 0x7b4fa3, 0xd65a8a, 0x1f8a8a, 0xf0c63b];
    const r = rng(5);
    for (const y0 of [.015, .265]) {
      let x = -.245;
      while (x < .23) {
        const bw = .03 + r() * .025, bh = .15 + r() * .07, col = cols[Math.floor(r() * cols.length)];
        g.add(box(bw, bh, .17, mat('libro-' + col, () => std(col, { roughness: .6 })), x + bw / 2, y0 + bh / 2, .02));
        x += bw + .004;
      }
    }
  }
  if (want.has('mesa')) {
    const g = slot('mesa', .45, .05);
    const top = mat('mesita', () => std(0xd7b98c, { map: T.kahoy() }));
    g.add(box(.5, .04, .42, top, 0, .46, 0));
    for (const x of [-.2, .2]) for (const z of [-.16, .16]) g.add(rod(V(x, 0, z), V(x, .45, z), .015, iron));
  }
  if (want.has('panulat')) {                        // a cup of pencils on top of the book shelf
    const g = slot('panulat', .02, -.1); g.position.y += .52;
    const cup = mesh(new THREE.CylinderGeometry(.05, .045, .11, 12), mat('tasa-panulat', () => std(0x2f6fb5, { roughness: .5 }))); cup.position.y = .055; g.add(cup);
    const pc = [0xf0c63b, 0xd8382f, 0x2e9b57, 0xf0c63b, 0x7b4fa3];
    pc.forEach((col, i) => { const a = i / pc.length * 6.28, rr = .022; const top = V(Math.cos(a) * rr * 2.4, .2 + (i % 2) * .03, Math.sin(a) * rr * 2.4); g.add(rod(V(Math.cos(a) * rr, .02, Math.sin(a) * rr), top, .009, mat('lapis-' + col, () => std(col, { roughness: .6 })), 6)); });
  }
  if (want.has('upuan')) {
    const g = slot('upuan', -.52, .12);
    for (let i = 0; i < 3; i++) { const b = bangkito({ kulay: [0xd8382f, 0x2f6fb5, 0x2e9b57][i] }); b.position.y = i * .1; g.add(b); }
  }
  if (want.has('basura')) {
    const g = slot('basura', 0, 0); const r = rng(9);
    const karton = mat('karton', () => std(0xb08a5a, { roughness: .95 }));
    const sako = mat('sako', () => std(0xe8e2d0, { roughness: 1 }));
    const bote = mat('bote-plastik', () => std(0x9fd0e8, { roughness: .2, transparent: true, opacity: .8 }));
    const sup = [0xe06a8a, 0x5f8fd0, 0xf2f2ec, 0x7cc27a];
    for (let i = 0; i < 7; i++) { const b = box(.3 + r() * .2, .2 + r() * .15, .25 + r() * .15, karton, (r() - .5) * 1.0, .12 + r() * .25, (r() - .5) * .45); b.rotation.set((r() - .5) * .4, r() * 3, (r() - .5) * .4); g.add(b); }
    for (let i = 0; i < 3; i++) { const s = mesh(new THREE.SphereGeometry(.17, 10, 8), sako); s.scale.set(1.3, .8, 1); s.position.set((r() - .5) * 1.0, .35 + r() * .2, (r() - .5) * .4); g.add(s); }
    for (let i = 0; i < 9; i++) { const b = mesh(new THREE.CylinderGeometry(.045, .045, .26, 8), bote); b.position.set((r() - .5) * 1.1, .55 + r() * .25, (r() - .5) * .5); b.rotation.set(r() * 3, 0, r() * 3); g.add(b); }
    for (let i = 0; i < 6; i++) { const col = sup[i % 4]; const s = mesh(new THREE.IcosahedronGeometry(.09, 0), mat('supot-' + col, () => std(col, { roughness: .6, flatShading: true }))); s.position.set((r() - .5) * 1.1, .6 + r() * .25, (r() - .5) * .45); g.add(s); }
  }
  return G;
}
// a small plastic stool for a child (userData.upuan: the seat top)
export function bangkito(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? 0xd8382f;
  const m = mat('bangkito-' + col, () => std(col, { roughness: .45 }));
  G.add(box(.3, .04, .3, m, 0, .27, 0, { rounded: .015 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) G.add(rod(V(x * .15, 0, z * .15), V(x * .11, .26, z * .11), .018, m, 6));
  G.userData.upuan = V(0, .29, 0);
  return G;
}
// a low table for children
export function mesita(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 1.1;
  const top = mat('mesita', () => std(0xd7b98c, { map: T.kahoy() }));
  G.add(box(L, .04, .5, top, 0, .46, 0));
  for (const x of [-L / 2 + .06, L / 2 - .06]) for (const z of [-.19, .19]) G.add(box(.04, .45, .04, top, x, .225, z));
  G.userData.ibabaw = V(0, .48, 0);
  return G;
}
// a blackboard on an A-frame, facing +Z (sulat: lines of chalk)
export function pisara(o = {}) {
  const G = new THREE.Group();
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  for (const x of [-.55, .55]) G.add(rod(V(x, 0, .25), V(x, 1.85, 0), .025, wood), rod(V(x, 0, -.35), V(x, 1.75, -.02), .022, wood));
  G.add(box(1.24, .82, .04, wood, 0, 1.35, 0));
  const face = mesh(new THREE.PlaneGeometry(1.14, .72), mat('pisara-' + (o.sulat ?? []).join('|'), () => std(0xffffff, { map: pisaraTex(o.sulat), roughness: .95 })), false, true);
  face.position.set(0, 1.35, .025); G.add(face);
  G.add(box(1.1, .03, .08, wood, 0, .93, .04));
  return G;
}

// ---------- the dumpsite ----------
// tambakan({ w, d, taas, seed, bunton }): a garbage mountain over w x d metres (centred on the origin), mounds up to
// taas high, falling to the ground at the edges, littered with boxes, bags and bottles. userData.taas(x, z): its
// height at a local point (to stand someone on it).
export function tambakan(o = {}) {
  const w = o.w ?? 30, d = o.d ?? 18, H = o.taas ?? 4, r = rng(o.seed ?? 7);
  const bumps = Array.from({ length: o.bunton ?? 6 }, () => [(r() - .5) * w * .7, (r() - .5) * d * .55, H * (.45 + r() * .55), 2.6 + r() * 3.6]);
  const hf = (x, z) => {
    let h = 0; for (const [bx, bz, bh, br] of bumps) h += bh * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (br * br));
    h += .25 + .12 * Math.sin(x * 1.7 + z * .9) * Math.sin(z * 2.3 - x * .4) + .08 * Math.sin(x * 4.1 + 1) * Math.sin(z * 3.7);
    return h * sstep(0, 2.5, w / 2 - Math.abs(x)) * sstep(0, 2.5, d / 2 - Math.abs(z));
  };
  const G = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w * 3), Math.round(d * 3)); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { p.setY(i, hf(p.getX(i), p.getZ(i))); uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3); }
  geo.computeVertexNormals();
  G.add(mesh(geo, mat('basura-m', () => std(0xffffff, { map: basuraTex(), roughness: .95 })), true, true));
  // litter: boxes, bags and bottles on the surface (instanced)
  const put = (geo2, m, n, size, colors) => {
    const im = new THREE.InstancedMesh(geo2, m, n); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), at = V();
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = (r() - .5) * (w - 3), z = (r() - .5) * (d - 3), k = size * (.6 + r() * .8);
      at.set(x, hf(x, z) + k * .15, z); q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); s.setScalar(k); M.compose(at, q, s); im.setMatrixAt(i, M);
      if (colors) im.setColorAt(i, col.set(colors[Math.floor(r() * colors.length)]));
    }
    im.castShadow = im.receiveShadow = true; G.add(im); return im;
  };
  put(new THREE.BoxGeometry(1, .7, .8), mat('karton-i', () => std(0xffffff, { roughness: .95 })), o.kahon ?? 140, .38, ['#b08a5a', '#a07a4c', '#c9a46a', '#8c6a44']);
  put(new THREE.IcosahedronGeometry(.5, 0), mat('supot-i', () => std(0xffffff, { roughness: .6, flatShading: true })), o.supot ?? 260, .32, ['#f2f2ec', '#e06a8a', '#5f8fd0', '#7cc27a', '#2f2b28', '#e8c84a', '#f2f2ec']);
  put(new THREE.CylinderGeometry(.18, .18, 1, 7), mat('bote-i', () => std(0xffffff, { roughness: .25 })), o.bote ?? 140, .28, ['#9fd0e8', '#7ab87a', '#e9e6dc', '#c94f3d']);
  G.userData.taas = hf;
  return G;
}
// barongBarong({ w, d, h, seed }): a shanty of plywood and rusty iron sheets, a tire on the roof, a cloth door. Origin
// at the middle of its floor, the front (door) at z = d / 2.
export function barongBarong(o = {}) {
  const w = o.w ?? 3.2, d = o.d ?? 2.8, h = o.h ?? 2.3, r = rng(o.seed ?? 3);
  const G = new THREE.Group();
  const ply = mat('plywood', () => std(0xb7a385, { map: T.kahoy(), roughness: .95 }));
  const yero = mat('yero-kalawang', () => std(0xa58a76, { map: T.yero(), metalness: .25, roughness: .7 }));
  const dark = mat('loob-dilim', () => std(0x16120f, { roughness: 1 }));
  G.add(box(w, h, .06, ply, 0, h / 2, -d / 2), box(.06, h, d, ply, -w / 2, h / 2, 0), box(.06, h, d, ply, w / 2, h / 2, 0));
  // the front: plywood around a door
  const dx = (r() - .5) * w * .3, dw = .8;
  G.add(box((w / 2 + dx - dw / 2), h, .06, ply, (-w / 2 + dx - dw / 2) / 2, h / 2, d / 2));
  G.add(box((w / 2 - dx - dw / 2), h, .06, ply, (w / 2 + dx + dw / 2) / 2, h / 2, d / 2));
  G.add(box(dw, h - 1.85, .06, ply, dx, 1.85 + (h - 1.85) / 2, d / 2));
  G.add(box(dw, 1.85, .02, dark, dx, .925, d / 2 - .1));
  const col = ['#c0504d', '#4f81bd', '#e0a64d', '#9bbb59'][Math.floor(r() * 4)];
  const cloth = mesh(new THREE.PlaneGeometry(dw * .9, 1.4), mat('kurtina-' + col, () => std(col, { side: THREE.DoubleSide, roughness: 1 })), false);
  cloth.position.set(dx, 1.12, d / 2 + .04); G.add(cloth);
  // patches of iron sheet on the walls
  for (let i = 0; i < 3; i++) { const pw = .7 + r() * .9, ph = .6 + r() * .9; const px = (r() - .5) * (w - pw), py = .3 + r() * (h - ph - .4); if (Math.abs(px - dx) < (pw + dw) / 2) continue; const s = box(pw, ph, .02, yero, px, py + ph / 2, d / 2 + .045); s.rotation.z = (r() - .5) * .08; G.add(s); }
  // the roof: one iron sheet sloping to the back, an old tire and stones holding it down
  const roof = box(w + .5, .03, d + .6, yero, 0, h + .12, 0); roof.rotation.x = -.1; G.add(roof);
  const tire = mesh(new THREE.TorusGeometry(.3, .1, 8, 18), mat('goma', () => std(0x1c1c20, { roughness: .9 }))); tire.rotation.x = Math.PI / 2 - .1; tire.position.set((r() - .5) * w * .5, h + .26, .2); G.add(tire);
  for (let i = 0; i < 3; i++) { const s = mesh(new THREE.DodecahedronGeometry(.12, 0), mat('bato', () => std(0x8a8478, { roughness: 1 }))); s.position.set((r() - .5) * w, h + .2, (r() - .5) * d * .6); G.add(s); }
  G.userData.pinto = V(dx, 0, d / 2 + .5);
  return G;
}

// ---------- the market ----------
// puwesto({ w, laman, tolda: [a, b], karatula }): a market stall facing +Z: a table of produce under a striped awning.
// laman: 'kamatis', 'sibuyas', 'kalamansi', 'saging', 'isda', 'talong'. userData.tindera: where the vendor stands.
const PRODUKTO = {
  kamatis: { col: 0xd8382f, r: .045 }, sibuyas: { col: 0x8a3a6a, r: .04 }, kalamansi: { col: 0x5a9a2a, r: .022 },
  saging: { col: 0xf0c63b, r: .03, sx: 3 }, isda: { col: 0xb8c4cc, r: .04, sx: 3.2, metal: .5 }, talong: { col: 0x5a2a6a, r: .035, sx: 3 },
};
export function puwesto(o = {}) {
  const G = new THREE.Group(); const w = o.w ?? 2.2, r = rng(o.seed ?? 2);
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  const pole = mat('tubo', () => std(0x8f9497, { metalness: .5, roughness: .45 }));
  G.add(box(w, .06, .9, wood, 0, .85, 0));
  for (const x of [-w / 2 + .08, w / 2 - .08]) for (const z of [-.38, .38]) G.add(box(.06, .82, .06, wood, x, .41, z));
  const items = o.laman ?? ['kamatis', 'sibuyas', 'kalamansi'];
  const tray = mat('bilao', () => std(0xc9a46a, { roughness: .9 }));
  items.forEach((k, i) => {
    const P = PRODUKTO[k] || PRODUKTO.kamatis; const tw = (w - .2) / items.length, cx = -w / 2 + .1 + tw * (i + .5);
    G.add(box(tw - .06, .04, .7, tray, cx, .9, 0));
    const n = 70, geo = new THREE.SphereGeometry(P.r, 8, 6); if (P.sx) geo.scale(P.sx, 1, 1);
    const im = new THREE.InstancedMesh(geo, mat('prod-' + k, () => std(P.col, { roughness: .45, metalness: P.metal ?? 0 })), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), at = V();
    for (let j = 0; j < n; j++) {
      const u = r() - .5, v = r() - .5, mound = 1 - (u * u + v * v) * 2.2;
      at.set(cx + u * (tw - .14), .93 + P.r + Math.max(0, mound) * .12 * r(), v * .6); q.setFromEuler(new THREE.Euler(0, r() * 6, (r() - .5) * .4)); M.compose(at, q, s); im.setMatrixAt(j, M);
    }
    im.castShadow = true; G.add(im);
  });
  // the awning: four poles and a striped sheet sloping to the front
  const [a, b] = o.tolda ?? ['#2f6fb5', '#f2f2ee'];
  for (const x of [-w / 2 - .05, w / 2 + .05]) G.add(rod(V(x, 0, .55), V(x, 2.15, .55), .025, pole), rod(V(x, 0, -.6), V(x, 2.45, -.6), .025, pole));
  const tm = mat(`tolda-${a}-${b}`, () => std(0xffffff, { map: toldaTex(a, b), side: THREE.DoubleSide, roughness: .85 }));
  const sheet = mesh(new THREE.PlaneGeometry(w + .4, 1.5), tm); sheet.rotation.x = -Math.PI / 2 - .21; sheet.position.set(0, 2.3, -.03); G.add(sheet);
  const val = mesh(new THREE.PlaneGeometry(w + .4, .22), tm, false); val.position.set(0, 2.06, .7); G.add(val);
  if (o.karatula) { const sg = mesh(new THREE.PlaneGeometry(1.1, .28), mat('kar-' + o.karatula, () => std(0xffffff, { map: T.karatula(o.karatula, '#f6efe0', '#93302a'), roughness: .8 })), false); sg.position.set(0, 1.78, .58); G.add(sg); }
  G.userData.tindera = V(0, 0, -.75);
  return G;
}
// palengke({ haba, seed }): a covered market lane along X: stalls on both sides (z = -2.3 facing +Z, z = 2.3 facing
// -Z), a concrete floor, a high iron roof on posts. userData.puwesto[]: the stalls (group, side, tindera in world).
export function palengke(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 24, r = rng(o.seed ?? 4);
  const floor = mesh(new THREE.PlaneGeometry(L + 40, 60), mat('palengke-sahig', () => std(0xa9a49a, { map: T.semento() })), false, true);
  floor.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 20; }); floor.rotation.x = -Math.PI / 2; G.add(floor);
  const sets = [['kamatis', 'sibuyas', 'kalamansi'], ['saging', 'talong'], ['isda', 'isda'], ['kalamansi', 'kamatis'], ['talong', 'sibuyas', 'saging']];
  const signs = ['GULAY', 'PRUTAS', 'ISDA', 'GULAY', 'PRUTAS'];
  const tolda = [['#2f6fb5', '#f2f2ee'], ['#c0392b', '#f6efe0'], ['#2e8b57', '#f2f2ee'], ['#e8a33a', '#f6efe0'], ['#7b4fa3', '#f2f2ee']];
  const stalls = [];
  for (const side of [-1, 1]) {
    let i = side > 0 ? 2 : 0;
    for (let x = -L / 2 + 1.5; x < L / 2 - 1; x += 2.6) {
      const k = i++ % sets.length;
      const s = puwesto({ w: 2.3, laman: sets[k], tolda: tolda[k], karatula: signs[k], seed: i * 7 + (side > 0 ? 50 : 0) });
      s.position.set(x, 0, side * 2.3); s.rotation.y = side > 0 ? Math.PI : 0; G.add(s); s.updateMatrixWorld(true);
      stalls.push({ group: s, side: side < 0 ? 'N' : 'S', x, tindera: s.localToWorld(s.userData.tindera.clone()) });
    }
  }
  if (o.bubong !== false) {
    const yero = mat('yero-palengke', () => std(0xb9bcbf, { map: T.yero(), metalness: .3, roughness: .6, side: THREE.DoubleSide }));
    const steel = mat('palengke-bakal', () => std(0x3a5a7a, { metalness: .4, roughness: .55 }));
    for (let x = -L / 2; x <= L / 2; x += 6) for (const z of [-4, 4]) G.add(rod(V(x, 0, z), V(x, 4.6, z), .1, steel));
    const roof = box(L + 2, .04, 9.5, yero, 0, 4.7, 0, { cast: false }); G.add(roof);
  }
  G.userData.puwesto = stalls;
  return G;
}

// ---------- the cemetery ----------
// nitso({ kulay, krus, patong }): a whitewashed tomb, long along Z, a headstone with a cross at -Z (patong: a second
// tomb stacked on it). apartment({ hanay, taas }): a wall of niches, front at +Z.
export function nitso(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? 0xeeeae0;
  const m = mat('nitso-' + col, () => std(col, { map: T.semento(), roughness: .9 }));
  const lvl = o.patong ? 2 : 1;
  for (let k = 0; k < lvl; k++) G.add(box(.95, .6, 2.1, m, 0, .3 + k * .62, 0, { rounded: .02 }));
  const top = .6 * lvl + .02 * (lvl - 1);
  G.add(box(.85, .55, .1, m, 0, top + .27, -.95));
  G.add(box(.4, .26, .015, mat('lapida', () => std(0x2e2a30, { roughness: .4 })), 0, top + .3, -.895));
  if (o.krus !== false) { G.add(box(.08, .55, .08, m, 0, top + .8, -.95), box(.34, .08, .08, m, 0, top + .9, -.95)); }
  G.userData.ibabaw = top;
  return G;
}
export function apartment(o = {}) {
  const G = new THREE.Group(); const cols = o.hanay ?? 5, rows = o.taas ?? 3, cw = .82, rh = .62;
  const tex = ctex(`apartment-${cols}-${rows}`, 512, 512, (g, w, h) => {
    g.fillStyle = '#ece7da'; g.fillRect(0, 0, w, h); const r = rng(cols * 10 + rows);
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(90,80,60,${.04 + r() * .06})`; g.fillRect(r() * w, r() * h, 20 + r() * 80, 10 + r() * 120); }
    const cw2 = w / cols, rh2 = h / rows;
    for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
      g.strokeStyle = 'rgba(80,70,60,.7)'; g.lineWidth = 6; g.strokeRect(c * cw2 + 6, rr * rh2 + 6, cw2 - 12, rh2 - 12);
      g.fillStyle = '#2e2a30'; g.fillRect(c * cw2 + cw2 * .3, rr * rh2 + rh2 * .3, cw2 * .4, rh2 * .32);
    }
  }, false);
  const m = mat('apartment-' + cols + '-' + rows, () => [std(0xeeeae0), std(0xeeeae0), std(0xeeeae0), std(0xeeeae0), std(0xffffff, { map: tex, roughness: .9 }), std(0xeeeae0)]);
  const b = mesh(new THREE.BoxGeometry(cols * cw, rows * rh, 2.3), m); b.position.y = rows * rh / 2; G.add(b);
  G.add(box(cols * cw + .2, .1, 2.5, mat('nitso-' + 0xeeeae0, () => std(0xeeeae0, { map: T.semento(), roughness: .9 })), 0, rows * rh + .05, 0));
  return G;
}
// kandila(): a white candle with a small flame and glow (userData.apoy flickers if you scale it)
export function kandila() {
  const G = new THREE.Group();
  G.add(mesh(new THREE.CylinderGeometry(.018, .02, .16, 8), mat('kandila', () => std(0xf6f2e6, { roughness: .6, emissive: 0x332a10, emissiveIntensity: .3 })), false));
  G.children[0].position.y = .08;
  const f = glowSprite(0xffa040, .22, 1); f.position.y = .2; G.add(f);
  const f2 = glowSprite(0xfff0c0, .07, 1); f2.position.y = .19; G.add(f2);
  G.userData.apoy = f;
  return G;
}
// sementeryo({ seed, hanay, lalim }): rows of tombs on dry grass, a wall of niches behind, candles and flowers.
// userData.daan: the z of the path between the two front rows.
export function sementeryo(o = {}) {
  const G = new THREE.Group(); const r = rng(o.seed ?? 6);
  const ground = mesh(new THREE.PlaneGeometry(90, 90), mat('lupa-m', () => std(0x585443, { map: T.lupa() })), false, true);
  ground.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 30; }); ground.rotation.x = -Math.PI / 2; G.add(ground);
  const path = mesh(new THREE.PlaneGeometry(60, 1.6), mat('daan-semento', () => std(0xb9b4a9, { map: T.semento() })), false, true);
  path.rotation.x = -Math.PI / 2; path.position.set(0, .01, 0); G.add(path);
  const cols = [0xeeeae0, 0xeeeae0, 0xdfe8ee, 0xf0e2d0, 0xe2ecdc];
  const flowers = [0xe8435a, 0xf0c63b, 0xf2f2ec, 0xd65a8a];
  for (let zi = 0; zi < (o.lalim ?? 4); zi++) for (const sgn of [-1, 1]) {
    for (let x = -14; x < 14; x += 1.25 + r() * .3) {
      if (r() < .12) continue;
      const n = nitso({ kulay: cols[Math.floor(r() * cols.length)], patong: r() < .25, krus: r() < .75 });
      const z = sgn * (2.0 + zi * 2.6);
      n.position.set(x, 0, z); n.rotation.y = sgn < 0 ? 0 : Math.PI; n.rotation.y += (r() - .5) * .06; G.add(n);
      if (r() < .45) { const k = kandila(); k.position.set(x + (r() - .5) * .3, n.userData.ibabaw, z + sgn * -.6); G.add(k); }
      if (r() < .5) { const fc = flowers[Math.floor(r() * flowers.length)]; for (let j = 0; j < 4; j++) { const f = mesh(new THREE.IcosahedronGeometry(.05, 0), mat('bulaklak-' + fc, () => std(fc, { roughness: .6, flatShading: true }))); f.position.set(x + (r() - .5) * .3, n.userData.ibabaw + .04, z + sgn * (-.2 + r() * .3)); G.add(f); } }
    }
  }
  for (const x of [-10, -4.2, 1.6, 7.4]) { const a = apartment({ hanay: 7, taas: 3 }); a.position.set(x, 0, -14); G.add(a); }
  // and a wall of niches closing the west end of the path
  for (const z of [-5.8, 0, 5.8]) { const a = apartment({ hanay: 7, taas: 4 }); a.position.set(-17, 0, z); a.rotation.y = Math.PI / 2; G.add(a); }
  G.userData.daan = 0;
  return G;
}

// ---------- the award stage ----------
// entablado({ teksto, taon }): a dark hall with a stage, a big screen with a gold star, a light truss and confetti.
// userData.update(t) moves the confetti; userData.gitna: centre stage (where the winner stands).
export function entablado(o = {}) {
  const G = new THREE.Group();
  const floor = mesh(new THREE.PlaneGeometry(60, 60), mat('bulwagan-sahig', () => std(0x1a1622, { roughness: .6 })), false, true);
  floor.rotation.x = -Math.PI / 2; G.add(floor);
  const carpet = mat('entablado', () => std(0x5a1622, { roughness: .9 }));
  const gold = mat('ginto', () => std(0xecbd52, { metalness: .8, roughness: .3, emissive: 0x3a2a08, emissiveIntensity: .4 }));
  G.add(box(10, .8, 4.2, carpet, 0, .4, -2.4), box(10.05, .06, .06, gold, 0, .8, -.29));
  for (let i = 0; i < 3; i++) G.add(box(2.4, .27 * (i + 1), .35, carpet, 0, .135 * (i + 1), .05 + (2 - i) * .35));
  // the back wall and screen
  G.add(box(16, 7, .3, mat('dingding-bulwagan', () => std(0x141a3a, { roughness: .8 })), 0, 3.5, -4.6));
  const scr = ctex('iskrin-' + (o.teksto ?? '') + (o.taon ?? ''), 1024, 576, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * .5, 20, w / 2, h * .5, w * .7); gr.addColorStop(0, '#3a3a8a'); gr.addColorStop(1, '#0e1030'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * .52);
    for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.fillStyle = i % 2 ? 'rgba(236,189,82,.16)' : 'rgba(236,189,82,.07)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-40, -700); g.lineTo(40, -700); g.closePath(); g.fill(); }
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 48 : 120; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath();
    g.fillStyle = '#ecbd52'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff3c0'; g.stroke(); g.restore();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f6efe0'; g.font = '900 78px Cap, sans-serif';
    if (o.teksto) g.fillText(o.teksto, w / 2, h * .14);
    g.fillStyle = '#ecbd52'; g.font = '900 64px Cap, sans-serif'; if (o.taon) g.fillText(o.taon, w / 2, h * .27);
  }, false);
  const screen = mesh(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false, color: 0xbbbbbb }), false, false);
  screen.position.set(0, 3.55, -4.42); screen.userData.noInk = true; G.add(screen);
  G.add(box(6.7, .12, .15, gold, 0, 1.7, -4.4), box(6.7, .12, .15, gold, 0, 5.4, -4.4));
  // the truss with lamps
  const truss = mat('truss', () => std(0x2a2a30, { metalness: .6, roughness: .4 }));
  G.add(box(11, .25, .25, truss, 0, 6.6, -.6));
  for (let x = -4.5; x <= 4.5; x += 1.5) { const l = box(.22, .3, .22, truss, x, 6.35, -.6); G.add(l); const gl = glowSprite(0xfff0d0, .5, .9); gl.position.set(x, 6.2, -.45); G.add(gl); }
  // confetti
  const N = 420, cf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.07, .045), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: .4, metalness: .3, emissive: 0x222222 }), N);
  cf.userData.noInk = true; cf.frustumCulled = false;
  const r = rng(12), cc = ['#ecbd52', '#f6efe0', '#93302a', '#e8435a', '#5fa8e8', '#ecbd52'], C = new THREE.Color();
  const seeds = Array.from({ length: N }, () => [(r() - .5) * 9, r() * 7, -3.5 + r() * 6, r() * 6, .4 + r() * .5, r() * 6]);
  for (let i = 0; i < N; i++) cf.setColorAt(i, C.set(cc[i % cc.length]));
  G.add(cf);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), at = V(), e = new THREE.Euler();
  G.userData.update = (t, on = 1) => {
    cf.visible = on > 0;
    for (let i = 0; i < N; i++) {
      const [x, y0, z, ph, sp, rot] = seeds[i];
      const y = 7.2 - ((y0 + t * sp * 1.6) % 7.2);
      at.set(x + Math.sin(t * 1.3 + ph) * .25, y, z); e.set(t * 3 + rot, t * 2.1 + ph, rot); q.setFromEuler(e); M.compose(at, q, s); cf.setMatrixAt(i, M);
    }
    cf.instanceMatrix.needsUpdate = true;
  };
  G.userData.gitna = V(0, .8, -1.4);
  return G;
}

// ---------- a flag ----------
// watawat({ guhit: ['#ce1126', '#ffffff'], taas, lapad }): a flag of horizontal bands on a pole; userData.update(t) waves it
export function watawat(o = {}) {
  const G = new THREE.Group(); const H = o.taas ?? 3.2; const bands = o.guhit ?? ['#ce1126', '#ffffff'];
  G.add(rod(V(0, 0, 0), V(0, H, 0), .03, mat('tubo', () => std(0x8f9497, { metalness: .5, roughness: .45 }))));
  const tex = ctex('watawat-' + bands.join(), 256, 170, (g, w, h) => { bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h / bands.length, w, h / bands.length + 1); }); }, false);
  const fw = o.lapad ?? 1.2; const geo = new THREE.PlaneGeometry(fw, fw * 2 / 3, 16, 4); geo.translate(fw / 2, 0, 0);
  const base = Float32Array.from(geo.attributes.position.array);
  const flag = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: .8 }), true, false);
  flag.position.y = H - fw / 3 - .05; G.add(flag);
  G.userData.update = t => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = base[i * 3]; p.setZ(i, Math.sin(x * 4 - t * 6) * .08 * x); p.setY(i, base[i * 3 + 1] - x * x * .03); }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  G.userData.update(0);
  return G;
}

// ---------- things held in the hand (tao().set({ hawak: HAWAK.libro })) ----------
const INK = '#2a2130';
export const HAWAK = {
  // an open book held up in front
  libro(c, sd) {
    c.rotate(-sd * .15); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-.085, -.07); c.lineTo(.085, -.07); c.lineTo(.085, .03); c.lineTo(-.085, .03); c.closePath(); c.fillStyle = '#2f6fb5'; c.fill(); c.lineWidth = .009; c.strokeStyle = INK; c.stroke();
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -.06); c.quadraticCurveTo(s * .04, -.075, s * .078, -.065); c.lineTo(s * .078, .02); c.quadraticCurveTo(s * .04, .01, 0, .022); c.closePath(); c.fillStyle = '#fbf8ef'; c.fill(); c.lineWidth = .007; c.stroke(); }
    c.lineWidth = .004; c.strokeStyle = 'rgba(42,33,48,.55)';
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const y = -.045 + k * .017; c.beginPath(); c.moveTo(s * .012, y); c.lineTo(s * .066, y); c.stroke(); }
  },
  // a gold star trophy raised high
  tropeo(c) {
    c.lineJoin = 'round'; c.lineWidth = .009; c.strokeStyle = INK;
    c.beginPath(); c.rect(-.035, -.01, .07, .035); c.fillStyle = '#4a3a2a'; c.fill(); c.stroke();
    c.beginPath(); c.rect(-.012, -.1, .024, .09); c.fillStyle = '#ecbd52'; c.fill(); c.stroke();
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? .035 : .085; c.lineTo(Math.cos(a) * rr, -.17 + Math.sin(a) * rr); } c.closePath();
    c.fillStyle = '#f2c94c'; c.fill(); c.stroke();
    c.beginPath(); c.arc(-.02, -.19, .012, 0, 6.3); c.fillStyle = '#fff6d0'; c.fill();
  },
  // a bowl of porridge with a spoon
  mangkok(c) {
    c.lineJoin = 'round'; c.lineWidth = .008; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(-.07, -.02); c.quadraticCurveTo(0, .09, .07, -.02); c.closePath(); c.fillStyle = '#2f6fb5'; c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0, -.02, .07, .018, 0, 0, 6.3); c.fillStyle = '#eadfb8'; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(.02, -.02); c.lineTo(.06, -.09); c.lineWidth = .012; c.strokeStyle = '#d8d8d8'; c.stroke();
  },
  // a tube of ointment
  gamot(c, sd) {
    c.rotate(-sd * .5); c.lineJoin = 'round'; c.lineWidth = .007; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(-.02, -.07); c.lineTo(.02, -.07); c.lineTo(.026, .03); c.lineTo(-.026, .03); c.closePath(); c.fillStyle = '#f4f2ec'; c.fill(); c.stroke();
    c.fillStyle = '#2e9b57'; c.fillRect(-.014, -.04, .028, .028);
    c.beginPath(); c.rect(-.01, .03, .02, .022); c.fillStyle = '#d8382f'; c.fill(); c.stroke();
  },
  // a gold medal on a ribbon, held up
  medalya(c) {
    c.lineJoin = 'round'; c.lineWidth = .008; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(-.03, -.03); c.lineTo(0, -.12); c.lineTo(.03, -.03); c.lineWidth = .02; c.strokeStyle = '#2f4fa0'; c.stroke();
    c.beginPath(); c.arc(0, -.16, .045, 0, 6.3); c.fillStyle = '#f2c94c'; c.fill(); c.lineWidth = .008; c.strokeStyle = INK; c.stroke();
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? .012 : .028; c.lineTo(Math.cos(a) * rr, -.16 + Math.sin(a) * rr); } c.closePath(); c.fillStyle = '#fff1b0'; c.fill();
  },
  // a stick of chalk
  tisa(c, sd) { c.rotate(-sd * .6); c.beginPath(); c.rect(-.008, -.045, .016, .05); c.fillStyle = '#f6f4ec'; c.fill(); c.lineWidth = .006; c.strokeStyle = INK; c.stroke(); },
};

// ---------- from the reel si-efren-penaflorida-ang-ganti-ng-batang-cac1c4 ----------
// supot({ libro, seed }): a white plastic bag of books standing on the ground, handles up. userData.libro[]: the books
// (each a group at its place in the bag: move or scale them to unpack).
export function supot(o = {}) {
  const G = new THREE.Group(); const n = o.libro ?? 5, r = rng(o.seed ?? 4);
  const plas = mat('supot-plastik', () => std(0xf4f2ea, { roughness: .45, transparent: true, opacity: .9, side: THREE.DoubleSide }));
  const geo = new THREE.CylinderGeometry(.2, .17, .42, 16, 6, true);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + .05 * Math.sin(y * 23 + Math.atan2(z, x) * 5); p.setXYZ(i, x * k * 1.3, y, z * k * .7); }
  geo.computeVertexNormals();
  const body = mesh(geo, plas); body.position.y = .21; G.add(body);
  const bottom = mesh(new THREE.CircleGeometry(.17, 16), plas); bottom.rotation.x = -Math.PI / 2; bottom.scale.set(1.3, .7, 1); bottom.position.y = .005; G.add(bottom);
  for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(.075, .014, 6, 14, Math.PI), plas); h.position.set(s * .17, .42, 0); h.rotation.y = Math.PI / 2; G.add(h); }
  const cols = [0xc0392b, 0x2f6fb5, 0x2e8b57, 0xe8a33a, 0x7b4fa3, 0xd65a8a];
  G.userData.libro = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group(); const bw = .05 + r() * .03, bh = .3 + r() * .08, col = cols[i % cols.length];
    const b = box(bw, bh, .2, mat('libro-' + col, () => std(col, { roughness: .6 })), 0, bh / 2, 0);
    const pg = box(bw * .8, bh * .96, .19, mat('pahina', () => std(0xf6f1e2, { roughness: .9 })), 0, bh / 2, .008); pg.scale.x = 1.02;
    g.add(b, pg); g.position.set(-.16 + i * .32 / Math.max(1, n - 1), .02, (r() - .5) * .06); g.rotation.z = (r() - .5) * .25; G.add(g); G.userData.libro.push(g);
  }
  return G;
}
// kaldero(): a big aluminium pot with a lid (userData.takip, lift it), for a feeding. mangkok(): a plastic bowl.
export function kaldero() {
  const G = new THREE.Group(); const al = mat('aluminyo', () => std(0xc9ccd0, { metalness: .7, roughness: .35 }));
  const pot = mesh(new THREE.CylinderGeometry(.24, .22, .28, 20, 1, true), al); pot.position.y = .14; G.add(pot);
  const base = mesh(new THREE.CircleGeometry(.22, 20), al); base.rotation.x = -Math.PI / 2; base.position.y = .002; G.add(base);
  const soup = mesh(new THREE.CircleGeometry(.23, 20), mat('lugaw', () => std(0xeadfb8, { roughness: .6 }))); soup.rotation.x = -Math.PI / 2; soup.position.y = .24; G.add(soup);
  for (const s of [-1, 1]) G.add(box(.07, .03, .05, al, s * .27, .24, 0));
  const lid = new THREE.Group(); lid.position.y = .28;
  const l = mesh(new THREE.SphereGeometry(.25, 20, 6, 0, 6.29, 0, .5), al); l.scale.y = .5; l.position.y = -.07; lid.add(l);
  lid.add(box(.06, .04, .04, mat('itim-hawakan', () => std(0x1c1c20, { roughness: .6 })), 0, .07, 0)); G.add(lid); G.userData.takip = lid;
  return G;
}
export function mangkok(o = {}) {
  const col = o.kulay ?? 0x2f6fb5;
  const G = new THREE.Group();
  const b = mesh(new THREE.SphereGeometry(.08, 14, 6, 0, 6.29, Math.PI / 2, Math.PI / 2), mat('mangkok-' + col, () => std(col, { roughness: .4, side: THREE.DoubleSide }))); b.position.y = .08; G.add(b);
  const f = mesh(new THREE.CircleGeometry(.075, 14), mat('lugaw', () => std(0xeadfb8, { roughness: .6 }))); f.rotation.x = -Math.PI / 2; f.position.y = .065; G.add(f);
  return G;
}
// kahonGamot(): a white first-aid box with a green cross
export function kahonGamot() {
  const G = new THREE.Group();
  const tex = ctex('gamot-kahon', 128, 96, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#2e9b57'; g.fillRect(w / 2 - 12, 18, 24, h - 36); g.fillRect(w / 2 - 30, h / 2 - 12, 60, 24); }, false);
  G.add(box(.34, .2, .22, mat('gamot-kahon', () => std(0xffffff, { map: tex, roughness: .5 })), 0, .1, 0, { rounded: .02 }));
  G.add(box(.12, .03, .03, mat('itim-hawakan', () => std(0x1c1c20, { roughness: .6 })), 0, .215, 0));
  return G;
}
// mukhaPader({ cols, rows, laki, seed, bida }): a wall of little portrait photos facing +Z (centred on the origin, its
// bottom at y = 0), for "thousands of candidates". userData.tile(i) → tile centre (local); userData.update(out, T)
// covers tile i when T passes out[i] (a dark square slides over it) and rings the ones in userData.piling (a Set)
// with gold. bida: the index of the hero's tile (drawn as Efren: moreno, short hair, a gold shirt).
export function mukhaPader(o = {}) {
  const C = o.cols ?? 56, R = o.rows ?? 34, S = o.laki ?? .34, P = 32, bida = o.bida ?? Math.floor(R / 2) * C + Math.floor(C / 2);
  const skins = ['#efc9a4', '#d49a6a', '#bf8257', '#a96b43', '#7d4b2e', '#f3d7c0', '#8d5a3b'];
  const hairs = ['#221a1f', '#4a2e22', '#a9a4a8', '#c9973f', '#7a2a22', '#221a1f', '#221a1f'];
  const bgs = ['#3a5a8c', '#8c3a4a', '#3a7c6a', '#7c6a3a', '#5a3a7c', '#2f4f6f', '#6f4f2f', '#4f6f2f'];
  const shirts = ['#e9e4d8', '#5a8fd6', '#d8577a', '#2f3a4f', '#7cc27a', '#e07b4f', '#f0c63b', '#3d7d6a'];
  const face = (g, x, y, s, sk, hc, bg, sh, me) => {
    g.fillStyle = bg; g.fillRect(x, y, s, s);
    g.fillStyle = sh; g.beginPath(); g.ellipse(x + s / 2, y + s * 1.02, s * .42, s * .3, 0, 0, 6.3); g.fill();
    g.fillStyle = sk; g.beginPath(); g.arc(x + s / 2, y + s * .48, s * .25, 0, 6.3); g.fill();
    g.fillStyle = hc; g.beginPath(); g.arc(x + s / 2, y + s * .44, s * .26, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    g.fillStyle = '#1b1430'; g.fillRect(x + s * .4, y + s * .47, s * .06, s * .07); g.fillRect(x + s * .54, y + s * .47, s * .06, s * .07);
    g.strokeStyle = '#1b1430'; g.lineWidth = Math.max(1, s * .04); g.beginPath(); g.arc(x + s / 2, y + s * .55, s * .09, .3, Math.PI - .3); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1, s * .05); g.strokeRect(x + 1, y + 1, s - 2, s - 2);
  };
  const tex = ctex(`mukha-pader-${C}x${R}-${o.seed ?? 1}-${bida}`, C * P, R * P, (g) => {
    const r = rng(o.seed ?? 1);
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
      const k = j * C + i, pick = a => a[Math.floor(r() * a.length)];
      if (k === bida) face(g, i * P, j * P, P, '#a96b43', '#221a1f', '#93302a', '#ecbd52');
      else face(g, i * P, j * P, P, pick(skins), pick(hairs), pick(bgs), pick(shirts));
    }
  }, false);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const G = new THREE.Group(); const Wd = C * S, Ht = R * S;
  const wall = mesh(new THREE.PlaneGeometry(Wd, Ht), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xd8d8d8 }), false, false);
  wall.position.y = Ht / 2; wall.userData.noInk = true; G.add(wall);
  // the hero's photo again, big and sharp, on top of its tile (the wall texture is too small to push into)
  const big = ctex('mukha-bida', 256, 256, g => face(g, 0, 0, 256, '#a96b43', '#221a1f', '#93302a', '#ecbd52'), false);
  const tile = k => V(-Wd / 2 + (k % C + .5) * S, Ht - (Math.floor(k / C) + .5) * S, 0);
  const hero = mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ map: big, toneMapped: false, color: 0xd8d8d8 }), false, false);
  hero.position.copy(tile(bida)).add(V(0, 0, .004)); hero.userData.noInk = true; G.add(hero);
  const N = C * R;
  const cover = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ color: 0x07060c, transparent: true, opacity: .9, toneMapped: false }), N);
  cover.userData.noInk = true; cover.frustumCulled = false; G.add(cover);
  const ringGeo = new THREE.RingGeometry(S * .5, S * .6, 4, 1); ringGeo.rotateZ(Math.PI / 4);
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd76a, toneMapped: false }), 64);
  rings.userData.noInk = true; rings.frustumCulled = false; G.add(rings);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1);
  G.userData = { ...G.userData, C, R, S, bida, tile, piling: new Set(), hero };
  G.userData.update = (out, T) => {
    for (let k = 0; k < N; k++) {
      const a = out ? clamp((T - out[k]) / .18) : 0;
      sc.set(1, a, 1); const at = tile(k).add(V(0, S * (1 - a) / 2, .006)); M.compose(at, q, sc); cover.setMatrixAt(k, M);
    }
    cover.instanceMatrix.needsUpdate = true;
    let n = 0;
    for (const k of G.userData.piling) { if (n >= 64) break; if (out && T >= out[k]) continue; M.compose(tile(k).add(V(0, 0, .008)), q, V(1, 1, 1)); rings.setMatrixAt(n++, M); }
    rings.count = n; rings.instanceMatrix.needsUpdate = true;
  };
  G.userData.update(null, 0);
  return G;
}
