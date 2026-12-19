// Props and furniture that stand in the world (3D, chunky toon, real sizes in metres, +Y up). Old-time and province
// things (a cloth cradle, mats, a bamboo bed, clay jars and pots, stoves, a hand pump, a washbasin, woven trays, chests,
// lamps, torches, a Christmas star, crosses, a saint, a rosary, a salakot, a rope swing), a modern home (a gas stove,
// a rice cooker, radios, a wardrobe, a vanity, a computer, a laptop, a twin-tub washer, coat racks, posters, a house
// sign, an alarm clock, a sports bag, a cupcake, a sliding gate, a CCTV camera, a window aircon) and the street (a
// fishball cart, a taho vendor's buckets, a market umbrella, a canopy tent, an ATM, a jeepney stop sign, a waiting shed,
// hand-painted signs, a notice board, a ticket kiosk, hollow blocks, a sand pile).
//
//   const k = kaban({ bukas: .6, laman: 'ginto', kinang: 1 }); scene.add(k); k.position.set(x, 0, z);
//   in update(t): k.userData.bukas(kf(t, ...)); gasera.userData.apoy(t); duyan.userData.ugoy(t)
// Every builder returns a THREE.Group whose origin is on the floor (or on the wall for wall things: their back is at
// z = 0 and they stand out toward +Z). Fronts face +Z. Moving parts and spots are in userData (see each builder).
import * as THREE from 'three';
import { mat, std, mesh as bmesh, box, rod, T, KULAY, rng, glowSprite, ctex } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI, TAU = PI * 2;
const own = o => { o.userData.own = true; return o; };           // per-instance material: main.js frees it with the shot
// bayan's mesh(), and a mesh built with an own() material is marked own too (main.js only looks at the mesh)
const mesh = (g, m, cast, receive) => { const o = bmesh(g, m, cast, receive); if ([].concat(m).some(x => x.userData.own)) o.userData.own = true; return o; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---------- shared materials ----------
const M = {
  kahoy: () => mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() })),
  luma: () => mat('gamit-kahoyLuma', () => std(0x8f6a52, { map: T.kahoy(), roughness: .85 })),        // old dark narra
  lumaItim: () => mat('gamit-kahoyItim', () => std(0x5e4232, { map: T.kahoy(), roughness: .8 })),
  chrome: () => mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 })),
  asero: () => mat('gamit-asero', () => std(0xc4c8cc, { metalness: .65, roughness: .32 })),
  bakal: () => mat('gamit-bakal', () => std(0x2c2c30, { metalness: .45, roughness: .55 })),
  itim: () => mat('gamit-itim', () => std(0x1d1d21, { roughness: .5 })),
  goma: () => mat('goma', () => std(0x121214, { roughness: .9 })),
  puti: () => mat('gamit-puti', () => std(0xf1f0ea, { roughness: .45 })),
  ginto: () => mat('gamit-ginto', () => std(0xe0b84a, { metalness: .75, roughness: .3 })),
  lubid: () => mat('gamit-lubid', () => std(0xc9a97a, { roughness: 1 })),
  semento: () => mat('semento-m', () => std(0xb9b4a9, { map: T.semento() })),
  lupa: () => mat('gamit-lupa', () => std(0x9a8262, { map: T.lupa(), roughness: 1 })),
  kawayan: () => mat('gamit-kawayan', () => std(0xffffff, { map: TG.kawayan(), roughness: .7 })),
  tubig: () => mat('gamit-tubig', () => std(0x6f9fb4, { roughness: .06, metalness: .15, transparent: true, opacity: .88 })),
  salaminT: () => mat('gamit-salaminT', () => std(0xcfe6f2, { roughness: .04, metalness: .1, transparent: true, opacity: .18, depthWrite: false })),
  kulay: (c, o = {}) => mat('gamit-k-' + c + (o.k ?? ''), () => std(c, { roughness: .55, ...o.m })),
};
const kulay = (c, rough = .55, extra = {}) => mat(`gamit-c-${c}-${rough}-${JSON.stringify(extra)}`, () => std(c, { roughness: rough, ...extra }));

// ---------- geometry helpers ----------
function uvScale(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
// a solid of revolution from [radius, y] points; list them so y mostly rises (then the outside faces out)
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// a surface from f(u, v) -> [x, y, z] over a (nu x nv) grid, with UVs (u, v); for cloth and other soft shapes
function grid(nu, nv, f) {
  const P = [], U = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// a bamboo pole between two points (nodes every 42 cm)
function kawayan(a, b, r, m = M.kawayan()) {
  const d = b.clone().sub(a), len = d.length();
  const o = mesh(uvScale(new THREE.CylinderGeometry(r, r, len, 10), 1, len / .42), m);
  o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o;
}
// a soft tube along points (ropes, hoses, vines)
function tubo(pts, r, m, seg = 24, radial = 6) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, radial, false), m, true, false);
}
// a rope from a to b that sags by `sag`
function lubid(a, b, r = .007, sag = 0, m = M.lubid()) {
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; const p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); pts.push(p); }
  return tubo(pts, r, m, 12, 5);
}
// a person-scale wall plane facing +Z with a canvas texture (signs, screens); emissive k for screens and lit signs
function plano(w, h, tex, o = {}) {
  const m = o.mat ?? std(0xffffff, { map: tex, roughness: o.rough ?? .8, ...(o.ilaw ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: o.ilaw } : {}), ...(o.alphaTest ? { alphaTest: o.alphaTest, side: THREE.DoubleSide } : {}) });
  const p = mesh(new THREE.PlaneGeometry(w, h), decal(m), o.cast ?? false, true); if (!o.mat && !o.key) own(p); return p;
}

// ---------- fire and smoke ----------
// liyab({ laki, kulay, ilaw, lakas, abot, anino }): a flame on its foot (sprites, no ink), a soft glow and a light.
// userData.update(t, k) flickers it, k 0..1 its strength (0 = out). userData.ilaw: the PointLight (or null).
function liyab(o = {}) {
  const G = new THREE.Group(); const s = o.laki ?? 1, ph = o.ph ?? (o.seed ?? 1) * 1.7;
  const sm = (c) => new THREE.SpriteMaterial({ map: TG.apoy(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const outer = new THREE.Sprite(sm(o.kulay ?? 0xffffff)); outer.center.set(.5, .04); own(outer);
  const core = new THREE.Sprite(sm(o.core ?? 0xfff2c0)); core.center.set(.5, .04); core.position.z = .001; own(core);
  const glow = glowSprite(o.glowKulay ?? 0xff9a40, (o.glow ?? .55) * s, .7); glow.position.y = .05 * s; own(glow);
  G.add(glow, outer, core);
  let light = null;
  if (o.ilaw !== false) {
    light = new THREE.PointLight(o.ilawKulay ?? 0xffa24a, o.lakas ?? 2, o.abot ?? 7, 1.6); light.position.y = .1 * s;
    if (o.anino) { light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -.004; light.shadow.radius = 4; light.shadow.camera.near = .05; }
    G.add(light);
  }
  const W = (o.w ?? .07) * s, H = (o.h ?? .16) * s;
  G.userData.update = (t, k = 1) => {
    const f = 1 + .13 * Math.sin(t * 17 + ph) + .08 * Math.sin(t * 31 + ph * 2.3) + .05 * Math.sin(t * 7.3 + ph);
    outer.scale.set(W * (1 + .06 * Math.sin(t * 11 + ph)), H * f * Math.max(k, .001), 1); outer.material.opacity = k;
    outer.material.rotation = .07 * Math.sin(t * 5 + ph);
    core.scale.set(W * .5, H * .5 * (2 - f) * Math.max(k, .001), 1); core.material.opacity = k;
    glow.material.opacity = .65 * k * (.9 + .1 * Math.sin(t * 13 + ph));
    if (light) light.intensity = (o.lakas ?? 2) * k * (.82 + .18 * f);
  };
  G.userData.update(0, o.sindi === false ? 0 : 1);
  G.userData.ilaw = light; G.userData.noInk = true;
  return G;
}
// usok({ n, kulay, laki, taas, bilis, opacity }): wisps rising from a point (steam, smoke); userData.update(t, k)
function usok(o = {}) {
  const G = new THREE.Group(); const n = o.n ?? 8, r = rng(o.seed ?? 3); const P = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TG.usok(), color: o.kulay ?? 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    own(s); s.renderOrder = 4; G.add(s); P.push([s, r(), r() * TAU]);
  }
  const L = o.laki ?? .12, H = o.taas ?? .5, sp = o.bilis ?? .3, op = o.opacity ?? .5;
  G.userData.update = (t, k = 1) => {
    for (const [s, ph, a] of P) {
      const f = (t * sp + ph) % 1;
      s.position.set(Math.sin(a + t * 1.1 + f * 4) * .04 * (1 + f * 3) * L / .12, f * H, Math.cos(a + t * .9) * .03 * (1 + f * 2) * L / .12);
      s.scale.setScalar(L * (.5 + f * 1.6)); s.material.opacity = k * Math.sin(f * PI) * op;
    }
  };
  G.userData.update(0, 0);
  return G;
}

// ---------- canvas textures (cached by key) ----------
function grain(g, w, h, n, r, a = .1) { for (let i = 0; i < n; i++) { g.fillStyle = (r() < .5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (a * (.4 + r() * .8)) + ')'; const s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); } }
function blot(g, w, h, n, r, col, a, b) { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, rad = a + r() * (b - a); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }
// hand-painted letters: each one a little off its line, size and angle, with a drip now and then
function sulatKamay(g, text, w, h, o = {}) {
  const r = rng(o.seed ?? text.length * 7 + 3); const lines = text.split('\n');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = Math.min(h * .8 / lines.length, (w * .9) / Math.max(...lines.map(l => l.length)) * 1.6);
  g.font = `900 ${size}px Cap, sans-serif`;
  const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > w * .9) size *= w * .9 / mw;
  lines.forEach((l, li) => {
    const y = h / 2 + (li - (lines.length - 1) / 2) * size * 1.12 + (o.dy ?? 0);
    const sz = size * (li === 0 && lines.length > 1 && o.unaMalaki ? 1.08 : 1);
    g.font = `900 ${sz}px Cap, sans-serif`; const lw = g.measureText(l).width; let x = w / 2 - lw / 2;
    for (const ch of l) {
      const cw = g.measureText(ch).width;
      g.save(); g.translate(x + cw / 2 + (r() - .5) * sz * .05, y + (r() - .5) * sz * .1); g.rotate((r() - .5) * .12);
      const k = .94 + r() * .12; g.scale(k, k); g.fillStyle = o.ink ?? '#b3261e'; g.fillText(ch, 0, 0);
      if (ch !== ' ' && r() < (o.patak ?? .18)) { const dx = (r() - .5) * cw * .5, len = sz * (.15 + r() * .35); g.fillRect(dx - 2, sz * .3, 4, len); g.beginPath(); g.arc(dx, sz * .3 + len, 4.5, 0, 7); g.fill(); }
      g.restore(); x += cw;
    }
  });
}
export const TG = {
  apoy: () => ctex('gamit-apoy', 128, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * .8, 2, w / 2, h * .72, h * .62);
    gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(.22, 'rgba(255,214,110,1)'); gr.addColorStop(.5, 'rgba(255,128,30,.85)'); gr.addColorStop(1, 'rgba(210,50,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w * .98, h * .5, w * .92, h * .97, w / 2, h * .97); g.bezierCurveTo(w * .08, h * .97, w * .02, h * .5, w / 2, 0); g.fill();
  }),
  usok: () => ctex('gamit-usok', 64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
  kawayan: () => ctex('gamit-kawayan', 64, 256, (g, w, h) => {
    const r = rng(41); g.fillStyle = '#cdb46a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < .5 ? '120,100,40' : '240,225,160'},${.12 + r() * .15})`; g.fillRect(r() * w, 0, 1 + r() * 2, h); }
    g.fillStyle = '#8a7436'; g.fillRect(0, 0, w, 7); g.fillStyle = 'rgba(250,240,190,.55)'; g.fillRect(0, 7, w, 4); g.fillStyle = 'rgba(90,70,30,.35)'; g.fillRect(0, h - 5, w, 5);
  }),
  // a woven mat in pixel-woven patterns: a border of stripes, a medallion of nested diamonds, diamond lattice between
  banig: (pal) => ctex('gamit-banig-' + pal.join(), 480, 640, (g, w, h) => {
    const c = 8, nx = w / c, ny = h / c, cx = (nx - 1) / 2, cy = (ny - 1) / 2, base = '#cdb077';
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const e = Math.min(i, j, nx - 1 - i, ny - 1 - j);
      let col = base;
      if (e >= 2 && e <= 7) col = [pal[0], base, pal[1], pal[1], base, pal[0]][e - 2];
      else if (e > 9) {
        const dd = Math.abs(i - cx) + Math.abs(j - cy);
        if (dd < 20) { const ring = Math.floor(dd / 2.5); col = ring % 2 ? base : pal[(ring >> 1) % pal.length]; }
        else { const m = Math.abs((i % 12) - 6) + Math.abs((j % 12) - 6); if (m === 4) col = pal[2 % pal.length]; else if (m === 0) col = pal[3 % pal.length]; }
      }
      g.fillStyle = col; g.fillRect(i * c, j * c, c, c);
      if ((i + j) % 2) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(i * c, j * c + 2, c, c - 4); }
      else { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(i * c + 2, j * c, c - 4, c); }
    }
    g.strokeStyle = 'rgba(70,45,20,.22)'; g.lineWidth = 1;
    for (let i = 0; i <= nx; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, h); g.stroke(); }
    for (let j = 0; j <= ny; j++) { g.beginPath(); g.moveTo(0, j * c); g.lineTo(w, j * c); g.stroke(); }
  }),
  banigRolyo: () => ctex('gamit-banigRolyo', 128, 128, (g, w, h) => {
    g.fillStyle = '#cdb27a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a3a'; g.lineWidth = 3; g.beginPath();
    for (let a = 0; a < 40; a += .1) { const rr = 4 + a * 1.45; const x = w / 2 + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr; a ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  }),
  // a bilao's twill: strips over two, under two
  lala: () => ctex('gamit-lala', 256, 256, (g, w, h) => {
    const c = 16; g.fillStyle = '#d6bd84'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w / c; i++) for (let j = 0; j < h / c; j++) {
      const hor = ((i + j) % 4) < 2, x = i * c, y = j * c;
      const gr = hor ? g.createLinearGradient(0, y, 0, y + c) : g.createLinearGradient(x, 0, x + c, 0);
      gr.addColorStop(0, '#a98a4f'); gr.addColorStop(.25, '#e6d09a'); gr.addColorStop(.75, '#d2b679'); gr.addColorStop(1, '#9c7d45');
      g.fillStyle = gr; g.fillRect(x, y, c, c);
    }
  }),
  // an open basket weave with gaps (alpha), for a tiklis
  tiklis: () => ctex('gamit-tiklis', 256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.lineCap = 'butt';
    for (const dir of [1, -1]) for (let k = -8; k < 16; k++) {
      const x0 = k * 32; g.strokeStyle = dir > 0 ? '#d4b878' : '#c2a463'; g.lineWidth = 15;
      g.beginPath(); g.moveTo(x0, dir > 0 ? 0 : h); g.lineTo(x0 + h, dir > 0 ? h : 0); g.stroke();
      g.strokeStyle = 'rgba(110,80,35,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 7, dir > 0 ? 0 : h); g.lineTo(x0 + h + 7, dir > 0 ? h : 0); g.stroke();
    }
    g.fillStyle = '#b8995a'; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22);
  }),
  yantok: () => ctex('gamit-yantok', 256, 32, (g, w, h) => { g.fillStyle = '#a07a44'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6e4f24'; g.lineWidth = 4; for (let x = -32; x < w + 32; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, h); g.stroke(); } }),
  // terracotta with blotches and a band of incised zigzag (bandA..bandB: canvas rows, 0 = the lip)
  putik: (col, band = null, uling = 0) => ctex(`gamit-putik-${col}-${band}-${uling}`, 512, 256, (g, w, h) => {
    const r = rng(23); g.fillStyle = col; g.fillRect(0, 0, w, h);
    blot(g, w, h, 30, r, 'rgba(90,40,20,.18)', 20, 70); blot(g, w, h, 20, r, 'rgba(255,220,180,.12)', 20, 60); grain(g, w, h, 5000, r, .1);
    if (band) {
      const [a, b] = band.map(v => v * h); g.strokeStyle = 'rgba(70,30,15,.55)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, a); g.lineTo(w, a); g.moveTo(0, b); g.lineTo(w, b); g.stroke();
      g.strokeStyle = 'rgba(245,225,190,.8)'; g.lineWidth = 4; g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, (x / 16) % 2 ? a + 5 : b - 5); g.stroke();
    }
    if (uling) { const gr = g.createLinearGradient(0, h * (1 - uling), 0, h); gr.addColorStop(0, 'rgba(20,15,12,0)'); gr.addColorStop(.5, 'rgba(20,15,12,.75)'); gr.addColorStop(1, 'rgba(12,10,8,.95)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  }),
  bigas: () => ctex('gamit-bigas', 256, 256, (g, w, h) => { const r = rng(8); g.fillStyle = '#f3efe4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * PI); g.fillStyle = r() < .5 ? 'rgba(255,255,255,.9)' : 'rgba(190,180,160,.55)'; g.fillRect(-3, -1.2, 6, 2.4); g.restore(); } }),
  bato: () => ctex('gamit-bato', 512, 512, (g, w, h) => {
    const r = rng(77); g.fillStyle = '#8d8a80'; g.fillRect(0, 0, w, h);
    blot(g, w, h, 60, r, 'rgba(40,40,38,.22)', 20, 90); blot(g, w, h, 40, r, 'rgba(220,215,200,.16)', 20, 70);
    blot(g, w, h, 26, r, 'rgba(70,110,50,.5)', 20, 80); grain(g, w, h, 14000, r, .22);
    g.strokeStyle = 'rgba(30,30,28,.6)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 10; k++) { x += (r() - .5) * 50; y += r() * 30; g.lineTo(x, y); } g.stroke(); }
  }),
  // carved stone: suns, spirals and zigzags cut in (dark grooves, a lit lower lip)
  ukit: () => ctex('gamit-ukit', 512, 256, (g, w, h) => {
    const r = rng(5); g.fillStyle = '#86837a'; g.fillRect(0, 0, w, h); blot(g, w, h, 30, r, 'rgba(60,90,45,.45)', 15, 60); grain(g, w, h, 6000, r, .2);
    const cut = (f) => { g.lineCap = 'round'; g.strokeStyle = 'rgba(235,230,215,.55)'; g.lineWidth = 7; g.save(); g.translate(1.5, 2.5); f(); g.restore(); g.strokeStyle = 'rgba(25,24,22,.85)'; g.lineWidth = 6; f(); };
    for (const cx of [w * .2, w * .8]) cut(() => { g.beginPath(); for (let a = 0; a < 16; a += .15) { const rr = 4 + a * 4.6; const x = cx + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr; a ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
    cut(() => { g.beginPath(); g.arc(w / 2, h / 2, 46, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.moveTo(w / 2 + Math.cos(a) * 58, h / 2 + Math.sin(a) * 58); g.lineTo(w / 2 + Math.cos(a) * 92, h / 2 + Math.sin(a) * 92); } g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 14, 0, 7); g.stroke(); });
    cut(() => { g.beginPath(); for (let x = 20; x <= w - 20; x += 20) g.lineTo(x, (x / 20) % 2 ? 20 : 40); g.stroke(); g.beginPath(); for (let x = 20; x <= w - 20; x += 20) g.lineTo(x, (x / 20) % 2 ? h - 20 : h - 40); g.stroke(); });
  }),
  salakot: () => ctex('gamit-salakot', 256, 256, (g, w, h) => {
    g.fillStyle = '#c8a564'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) { g.fillStyle = (y / 12) % 2 ? 'rgba(255,240,200,.25)' : 'rgba(90,60,25,.18)'; g.fillRect(0, y, w, 12); }
    g.strokeStyle = 'rgba(80,52,20,.55)'; g.lineWidth = 2; for (let x = 0; x < w; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#7a4a22'; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, h * .62); g.lineTo(x + 8, h * .56); g.lineTo(x + 16, h * .62); g.lineTo(x + 8, h * .68); g.fill(); }
    g.fillStyle = '#6b4520'; g.fillRect(0, h - 10, w, 10);
  }),
  salamin: () => ctex('gamit-salamin', 256, 384, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e9f3f7'); gr.addColorStop(.5, '#a9c4d2'); gr.addColorStop(1, '#7d97a8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(w * .15, 0); g.lineTo(w * .4, 0); g.lineTo(-w * .1, h * .55); g.lineTo(-w * .1, h * .25); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(w * .55, 0); g.lineTo(w * .62, 0); g.lineTo(w * .1, h * .72); g.lineTo(w * .03, h * .72); g.fill();
  }),
  karatula: (text, bg, ink, w = 1024, h = 512, seed) => ctex(`gamit-kar-${text}-${bg}-${ink}-${w}x${h}`, w, h, (g) => {
    const r = rng(seed ?? text.length); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += h / 4) { g.fillStyle = 'rgba(80,55,30,.12)'; g.fillRect(0, y, w, 3); }      // plank joints
    blot(g, w, h, 14, r, 'rgba(110,80,40,.14)', 30, 140); grain(g, w, h, 5000, r, .08);
    sulatKamay(g, text, w, h, { ink, seed });
    const gr = g.createLinearGradient(0, h * .75, 0, h); gr.addColorStop(0, 'rgba(70,50,30,0)'); gr.addColorStop(1, 'rgba(70,50,30,.28)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }),
};

// =====================================================================================================================
// OLD-TIME AND PROVINCE
// =====================================================================================================================

// duyan({ uri: 'bar' | 'spring', kulay, disenyo, taas, biga, sanggol, lakas }): a cloth baby cradle. 'bar': hanging
// from the top bar of its own A-frame stand (1.55 m); 'spring': hanging from a coil spring under a beam at `taas`
// (2.3 m; biga: false leaves the beam out when you hang it from your own ceiling). sanggol: true puts a sleeping baby
// in it. userData.ugoy(t) sways it (bounces on the spring); userData.ugoyG the swinging group, userData.loob the spot in
// the cloth (in ugoyG), userData.tulak where a mother stands to rock it.
export function duyan(o = {}) {
  const uri = o.uri ?? 'bar', G = new THREE.Group();
  const col = o.kulay ?? '#e58fa8', dis = o.disenyo ?? 'bulaklak';
  const tela = mat('gamit-duyan-' + col + dis, () => std(0xffffff, { map: T.tela(col, dis), side: THREE.DoubleSide, roughness: .95 }));
  const S = new THREE.Group(); G.add(S);
  let B = S, rimY;
  if (uri === 'spring') {
    const H = o.taas ?? 2.3; S.position.y = H;
    if (o.biga !== false) G.add(box(1.8, .14, .12, M.luma(), 0, H + .07, 0));
    const hook = mesh(new THREE.TorusGeometry(.025, .006, 6, 12), M.bakal()); hook.position.y = H - .02; G.add(hook);
    class Helix extends THREE.Curve { getPoint(t, p = new THREE.Vector3()) { const a = t * TAU * 10; return p.set(Math.cos(a) * .035, -t * .38, Math.sin(a) * .035); } }
    const spr = mesh(new THREE.TubeGeometry(new Helix(), 220, .0055, 5, false), M.chrome(), true, false); S.add(spr); S.userData.spr = spr;
    B = new THREE.Group(); B.position.y = -.38; S.add(B);
    B.add(lubid(V(0, 0, 0), V(0, -.3, 0), .011));
    B.add(rod(V(-.42, -.3, 0), V(.42, -.3, 0), .014, M.kahoy()));                              // the spreader stick
    for (const sx of [-1, 1]) B.add(lubid(V(sx * .4, -.3, 0), V(sx * .47, -.44, 0), .011));
    rimY = -.76;
  } else {
    const H = 1.55, L = 1.3; S.position.y = H;
    const w = M.kahoy();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) G.add(rod(V(sx * L / 2, H + .04, 0), V(sx * (L / 2 + .06), 0, sz * .48), .028, w));
      G.add(rod(V(sx * (L / 2 + .045), .35, -.36), V(sx * (L / 2 + .045), .35, .36), .018, w));
    }
    G.add(rod(V(-L / 2 - .12, H, 0), V(L / 2 + .12, H, 0), .032, w));                          // the top bar
    G.add(rod(V(-L / 2, .1, -.44), V(L / 2, .1, -.44), .02, w));
    for (const sx of [-1, 1]) S.add(lubid(V(sx * .3, -.03, 0), V(sx * .47, -.44, 0), .011));
    rimY = -.76;
  }
  // the cloth: a hammock that hangs deepest in the middle, its edges curling in over the baby, gathered at both ends
  const A = .46, cg = grid(30, 16, (u, v) => {
    const x = (u * 2 - 1) * A, e = 1 - (x / A) ** 2, rho = .25 * Math.pow(e, .55) + .015, th = (v * 2 - 1) * 2.0;
    return [x, rimY + .26 * (x / A) ** 2 + .04 - rho * Math.cos(th) * (.75 + .25 * e), rho * Math.sin(th)];
  });
  uvScale(cg, 3, 2); B.add(mesh(cg, tela));
  for (const sx of [-1, 1]) { const k = mesh(new THREE.SphereGeometry(.03, 10, 8), tela); k.position.set(sx * (A + .01), rimY + .32, 0); B.add(k); }
  if (o.sanggol) {
    const sw = mesh(new THREE.CapsuleGeometry(.07, .2, 6, 12), kulay('#f6f0e6', .9)); sw.rotation.z = PI / 2; sw.position.set(-.04, rimY - .02, 0); B.add(sw);
    const kumot = mesh(new THREE.CapsuleGeometry(.074, .14, 6, 12), kulay('#9cc8e8', .95)); kumot.rotation.z = PI / 2; kumot.position.set(-.08, rimY, .005); B.add(kumot);
    const face = ctex('gamit-sanggol', 256, 128, (g, w, h) => {
      g.fillStyle = '#fbf2e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2a22'; g.beginPath(); g.ellipse(64, 14, 30, 12, 0, 0, 7); g.fill();
      g.strokeStyle = '#2a2020'; g.lineWidth = 3.5; g.lineCap = 'round';
      for (const x of [52, 76]) { g.beginPath(); g.arc(x, 58, 6, .15 * PI, .85 * PI); g.stroke(); }
      g.fillStyle = 'rgba(240,130,140,.55)'; for (const x of [44, 84]) { g.beginPath(); g.arc(x, 70, 6, 0, 7); g.fill(); }
      g.beginPath(); g.arc(64, 76, 4, .1 * PI, .9 * PI); g.stroke();
    });
    const head = mesh(new THREE.SphereGeometry(.075, 20, 14), mat('gamit-sanggolMukha', () => std(0xffffff, { map: face, roughness: .8 })));
    head.rotation.x = -.75; head.position.set(.19, rimY + .02, .01); B.add(head);
  }
  G.userData.ugoyG = S; G.userData.loob = V(0, rimY - .05, 0); G.userData.tulak = V(0, 0, .65);
  G.userData.ugoy = (t, k = 1) => {
    if (uri === 'spring') { const b = Math.sin(t * 3.2) * k; S.userData.spr.scale.y = 1 + .16 * b; B.position.y = -.38 * (1 + .16 * b); S.rotation.x = .05 * k * Math.sin(t * 1.6); }
    else S.rotation.x = (o.lakas ?? .17) * k * Math.sin(t * 2.1);
  };
  return G;
}

// banig({ lapad, haba, kulay: 'makulay' | 'payak' | 'asul' | [4 colours], rolyo }): a woven mat (1.5 x 2 m) lying flat, in
// woven diamonds and stripes; rolyo: true rolls it up (a 1.5 m roll lying along X). userData.higaan: where a lying card goes.
const BANIG = { makulay: ['#b0124e', '#1f6e2a', '#e89a10', '#5a148a'], payak: ['#8d5a3a', '#b0804f', '#7a4a2a', '#a06a40'], asul: ['#1e5aa8', '#e0a020', '#c62828', '#2e7d32'] };
export function banig(o = {}) {
  const w = o.lapad ?? 1.5, d = o.haba ?? 2.0, pal = Array.isArray(o.kulay) ? o.kulay : BANIG[o.kulay ?? 'makulay'];
  const G = new THREE.Group(); const tex = TG.banig(pal);
  if (o.rolyo) {
    const side = mat('gamit-banigR-' + pal.join(), () => { const t = tex.clone(); t.repeat.set(1, 3); t.needsUpdate = true; return std(0xffffff, { map: t, roughness: .9 }); });
    const cap = mat('gamit-banigRc', () => std(0xffffff, { map: TG.banigRolyo(), roughness: .9 }));
    const c = mesh(new THREE.CylinderGeometry(.1, .1, w, 24), [side, cap, cap]); c.rotation.z = PI / 2; c.position.y = .1; G.add(c);
    G.userData.higaan = null; return G;
  }
  const m = mat('gamit-banig-' + pal.join(), () => std(0xffffff, { map: tex, roughness: .9 }));
  const b = mesh(new THREE.BoxGeometry(w, .012, d), m, false, true); b.position.y = .006; G.add(b);
  G.userData.higaan = V(0, .015, 0); G.userData.lapad = w; G.userData.unan = 0; G.userData.sahig = true;   // a floor mat: kilos.js saKama
  return G;
}

// papag({ lapad, haba, taas, banig, unan, kulambo }): a bamboo bed (1.2 x 1.9 m, 0.45 m high) of round poles and
// slats, with a woven mat and a pillow (banig/unan: false for bare bamboo); kulambo: true hangs a mosquito net over it.
// The head is at -Z like kama(). userData.higaan (lie), userData.upuan (sit on its foot end).
export function papag(o = {}) {
  const w = o.lapad ?? 1.2, d = o.haba ?? 1.9, h = o.taas ?? .45; const G = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(kawayan(V(sx * (w / 2 - .05), 0, sz * (d / 2 - .05)), V(sx * (w / 2 - .05), h + (sz < 0 ? .3 : 0), sz * (d / 2 - .05)), .042));
  for (const sx of [-1, 1]) G.add(kawayan(V(sx * (w / 2 - .05), h - .05, -d / 2 - .04), V(sx * (w / 2 - .05), h - .05, d / 2 + .04), .038));
  for (const sz of [-1, 1]) G.add(kawayan(V(-w / 2 - .02, h - .03, sz * (d / 2 - .05)), V(w / 2 + .02, h - .03, sz * (d / 2 - .05)), .036));
  G.add(kawayan(V(-w / 2, h + .24, -d / 2 + .05), V(w / 2, h + .24, -d / 2 + .05), .03));                 // the head rail
  for (const sx of [-1, 1]) G.add(kawayan(V(sx * (w / 2 - .05), .14, -d / 2 + .05), V(sx * (w / 2 - .05), .14, d / 2 - .05), .022));
  const n = Math.round((w - .12) / .062);
  for (let i = 0; i < n; i++) G.add(kawayan(V(-w / 2 + .09 + i * (w - .18) / (n - 1), h + .012, -d / 2 + .02), V(-w / 2 + .09 + i * (w - .18) / (n - 1), h + .012, d / 2 - .02), .026));
  const top = h + .04;
  if (o.banig !== false) { const b = banig({ lapad: w - .12, haba: d - .1, kulay: o.kulayBanig ?? 'makulay' }); b.position.y = top; G.add(b); }
  if (o.unan !== false) G.add(box(.5, .12, .3, mat('unan', () => std(0xfaf8f2, { roughness: .95 })), 0, top + .07, -d / 2 + .28, { rounded: .05 }));
  if (o.kulambo) {
    // a mosquito net: four sides and a top of fine mesh with a solid hem, hung by strings from its corners
    const kh = 1.25, tex = ctex('gamit-kulambo', 128, 256, (g, W, H) => {
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, W, 6); g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H);
    });
    const km = mat('gamit-kulambo', () => std(0xffffff, { map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }));
    const N = new THREE.Group(); N.position.y = top; G.add(N);
    for (const [px, pz, ry, len] of [[0, d / 2 + .02, 0, w + .04], [0, -d / 2 - .02, 0, w + .04], [w / 2 + .02, 0, PI / 2, d + .04], [-w / 2 - .02, 0, PI / 2, d + .04]]) {
      const pl = mesh(new THREE.PlaneGeometry(len, kh), km, false, false); pl.position.set(px, kh / 2, pz); pl.rotation.y = ry; pl.userData.noInk = true; pl.renderOrder = 3; N.add(pl);
    }
    const tp = mesh(new THREE.PlaneGeometry(w + .04, d + .04), km, false, false); tp.rotation.x = -PI / 2; tp.position.y = kh; tp.userData.noInk = true; tp.renderOrder = 3; N.add(tp);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.add(lubid(V(sx * (w / 2 + .02), kh, sz * (d / 2 + .02)), V(sx * (w / 2 + .12), kh + .35, sz * (d / 2 + .12)), .004));
    G.userData.kulambo = N;
  }
  G.userData.higaan = V(0, top + .01, .1); G.userData.upuan = V(0, top, d / 2 - .25);
  G.userData.lapad = w; G.userData.unan = o.unan === false ? 0 : .12;   // kilos.js saKama: the width and pillow height
  return G;
}

// banga({ laki, kulay, takip, tabo }): a clay water jar (0.63 m at laki 1) with a band of incised zigzag and water
// inside; takip: true (default) a wooden lid with a coconut-shell dipper on it. userData.takip: the lid (lift it).
export function banga(o = {}) {
  const s = o.laki ?? 1, col = o.kulay ?? '#b8673f'; const G = new THREE.Group(); const S = new THREE.Group(); S.scale.setScalar(s); G.add(S);
  const P = [[0, 0], [.12, 0], [.19, .03], [.25, .11], [.28, .22], [.27, .32], [.22, .42], [.15, .5], [.115, .55], [.12, .59], [.14, .615], [.13, .632], [.105, .622], [.098, .58]];
  const m = mat('gamit-banga-' + col, () => std(0xffffff, { map: TG.putik(col, [.38, .5]), roughness: .85 }));
  S.add(mesh(lathe(P, 32), m));
  const tub = mesh(new THREE.CircleGeometry(.1, 20), mat('gamit-tubigDilim', () => std(0x24323a, { roughness: .05, metalness: .2 })), false); tub.rotation.x = -PI / 2; tub.position.y = .57; S.add(tub);
  if (o.takip !== false) {
    const L = new THREE.Group(); L.position.y = .632; S.add(L);
    const lid = mesh(new THREE.CylinderGeometry(.155, .155, .025, 24), M.kahoy()); lid.position.y = .013; L.add(lid);
    L.add(box(.12, .025, .03, M.kahoy(), 0, .038, 0, { rounded: .008 }));
    if (o.tabo !== false) {
      const shell = mesh(new THREE.SphereGeometry(.055, 16, 8, 0, TAU, PI / 2, PI / 2), mat('gamit-bao', () => std(0x6b4a2e, { roughness: .9, side: THREE.DoubleSide })));
      shell.position.set(.06, .085, .02); shell.rotation.z = .1; L.add(shell);
      L.add(rod(V(.06, .07, .02), V(-.2, .06, .05), .008, M.kahoy()));
    }
    G.userData.takip = L;
  }
  return G;
}

// palayok({ kalan: 'putik' | false, sindi, usok }): a clay cooking pot (soot on its belly, a clay lid) on a clay
// wood-fired stove with burning sticks; kalan: false for the pot alone (0.22 m). userData.apoy(t, k) flickers the fire,
// userData.usok(t, k) the steam, userData.takip the lid, userData.ilaw the fire light.
export function palayok(o = {}) {
  const G = new THREE.Group(); const stove = o.kalan ?? 'putik';
  const clay = mat('gamit-palayok', () => std(0xffffff, { map: TG.putik('#a45a36', null, .55), roughness: .85 }));
  const P = new THREE.Group(); P.position.y = stove ? .245 : 0; G.add(P);
  P.add(mesh(lathe([[0, 0], [.08, 0], [.15, .025], [.2, .08], [.21, .12], [.19, .165], [.16, .19], [.163, .205], [.172, .215], [.158, .218], [.152, .2]], 32), clay));
  const L = new THREE.Group(); L.position.y = .205; P.add(L);
  L.add(mesh(lathe([[.165, -.01], [.168, 0], [.13, .03], [.06, .05], [0, .052]], 28), mat('gamit-palayokTakip', () => std(0xffffff, { map: TG.putik('#a9603a'), roughness: .85 }))));
  const knob = mesh(new THREE.CylinderGeometry(.022, .03, .03, 12), clay); knob.position.y = .062; L.add(knob);
  G.userData.takip = L;
  const steam = usok({ n: 12, laki: .075, taas: .5, bilis: .32, opacity: .32 }); steam.position.set(.1, (stove ? .245 : 0) + .23, 0); G.add(steam);
  G.userData.usok = (t, k = 1) => steam.userData.update(t, k);
  if (stove) {
    const sm = mat('gamit-kalanPutik', () => std(0xffffff, { map: TG.putik('#9a6a48'), roughness: .95 }));
    const soot = mat('gamit-uling', () => std(0x161210, { roughness: 1, side: THREE.DoubleSide }));
    // a thick ring of clay with a mouth cut in its front (+Z), three lugs on top that hold the pot
    const gap = 1.0, a0 = -PI / 2 + gap / 2, a1 = -PI / 2 - gap / 2 + TAU, sh = new THREE.Shape();
    sh.absarc(0, 0, .2, a0, a1, false); sh.absarc(0, 0, .14, a1, a0, true);
    const rg = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: true, bevelThickness: .012, bevelSize: .01, bevelSegments: 2, curveSegments: 28 }); rg.rotateX(-PI / 2); rg.translate(0, .012, 0);
    const ring = mesh(rg, sm); G.add(ring);
    const pit = mesh(new THREE.CylinderGeometry(.145, .15, .2, 24, 1, true), soot); pit.position.y = .11; G.add(pit);
    const floor = mesh(new THREE.CircleGeometry(.145, 20), soot); floor.rotation.x = -PI / 2; floor.position.y = .015; G.add(floor);
    for (const a of [PI, PI * .33, -PI * .33]) G.add(box(.06, .045, .06, sm, Math.sin(a) * .17, .24, Math.cos(a) * .17, { rounded: .018 }));
    const sticks = mat('gamit-panggatong', () => std(0x5a3c24, { roughness: 1 }));
    for (const [x, a] of [[-.05, .14], [0, -.02], [.05, -.16]]) G.add(rod(V(x * .4, .04, -.06), V(x + a * .35, .03 + Math.abs(a) * .1, .42), .022, sticks, 7));
    const ember = mesh(new THREE.SphereGeometry(.08, 10, 8), own(std(0x2a1208, { emissive: 0xff5a18, emissiveIntensity: 2.2, roughness: 1 }))); ember.scale.y = .35; ember.position.set(0, .035, .02); G.add(ember);
    const fires = [[0, .03, .12, 1.25], [-.08, .2, .02, .7], [.09, .2, .03, .65], [0, .2, -.1, .6]].map(([x, y, z, k], i) => { const f = liyab({ laki: k, ilaw: i === 0, lakas: o.lakas ?? 2.2, abot: 5, glow: i ? .6 : 1.1, seed: i + 1, sindi: o.sindi }); f.position.set(x, y, z); G.add(f); return f; });
    fires[0].userData.ilaw.position.set(0, .25, .25);
    G.userData.ilaw = fires[0].userData.ilaw;
    G.userData.apoy = (t, k = 1) => { fires.forEach((f, i) => f.userData.update(t + i * .37, k)); ember.material.emissiveIntensity = (1.4 + .5 * Math.sin(t * 5)) * Math.max(k, .15); };
    G.userData.apoy(0, o.sindi === false ? 0 : 1);
  } else G.userData.apoy = () => {};
  if (o.usok !== false) steam.userData.update(.5, 1);
  return G;
}

// kalanUling({ ihaw, baga }): a charcoal stove (a clay liner in a metal bucket, three lugs on top, a vent at the front)
// with glowing coals and smoke; ihaw: true puts a wire grill of pork barbecue on it. userData.baga(t, k) pulses the
// coals and their light (alias userData.apoy), userData.usok(t, k) the smoke, userData.ilaw the light.
export function kalanUling(o = {}) {
  const G = new THREE.Group();
  const tin = mat('gamit-kalanyero', () => std(0x7d7f80, { metalness: .5, roughness: .6, map: TG.putik('#9a9a98') }));
  G.add(mesh(lathe([[0, 0], [.15, 0], [.158, .02], [.17, .2], [.188, .222], [.184, .236], [.165, .232]], 28), tin));
  const clay = mat('gamit-kalanPutik', () => std(0xffffff, { map: TG.putik('#9a6a48'), roughness: .95, side: THREE.DoubleSide }));
  const top = mesh(new THREE.RingGeometry(.07, .168, 28), clay); top.rotation.x = -PI / 2; top.position.y = .232; G.add(top);
  const pit = mesh(new THREE.CylinderGeometry(.075, .06, .08, 20, 1, true), mat('gamit-uling', () => std(0x161210, { roughness: 1, side: THREE.DoubleSide }))); pit.position.y = .195; G.add(pit);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + PI; G.add(box(.045, .035, .055, mat('gamit-kalanLug', () => std(0x7a5236, { roughness: .95 })), Math.sin(a) * .135, .25, Math.cos(a) * .135, { rounded: .014 })); }
  const vent = box(.11, .07, .02, M.bakal(), 0, .075, .165); G.add(vent);
  const ventIn = mesh(new THREE.PlaneGeometry(.09, .05), own(std(0x200804, { emissive: 0xff5a18, emissiveIntensity: 1.2 })), false); ventIn.position.set(0, .075, .176); G.add(ventIn);
  const r = rng(9); const coals = [];
  for (let i = 0; i < 13; i++) {
    const hot = i % 4 !== 3;
    const c = mesh(new THREE.DodecahedronGeometry(.022 + r() * .014, 0), hot ? own(std(0x140a08, { emissive: 0xff3a0a, emissiveIntensity: 1.1, roughness: 1, flatShading: true })) : mat('gamit-abo', () => std(0x55504a, { roughness: 1, flatShading: true })));
    const a = r() * TAU, d = r() * .07; c.position.set(Math.cos(a) * d, .222 + r() * .025, Math.sin(a) * d); c.rotation.set(r() * 3, r() * 3, 0); G.add(c); if (hot) coals.push([c, r() * 6]);
  }
  const gl = glowSprite(0xff6a20, .5, .55); gl.position.y = .26; own(gl); G.add(gl);
  const light = new THREE.PointLight(0xff7a30, o.lakas ?? 1.4, 3.5, 1.6); light.position.y = .4; G.add(light);
  if (o.ihaw) {
    const grill = new THREE.Group(); grill.position.y = .285; G.add(grill);
    for (let i = -4; i <= 4; i++) grill.add(rod(V(-.2, 0, i * .03), V(.2, 0, i * .03), .003, M.asero(), 5));
    grill.add(rod(V(-.2, 0, -.13), V(-.2, 0, .13), .005, M.asero(), 5), rod(V(.2, 0, -.13), V(.2, 0, .13), .005, M.asero(), 5));
    const meat = mat('gamit-bbq', () => std(0x6a2414, { roughness: .4, emissive: 0x1a0400 })), stick = mat('gamit-stik', () => std(0xd9c08e, { roughness: .9 }));
    for (const z of [-.08, 0, .08]) { grill.add(rod(V(-.28, .02, z), V(.2, .02, z), .003, stick, 5)); for (let k = 0; k < 5; k++) grill.add(box(.032, .026, .03, meat, -.15 + k * .042, .024, z, { rounded: .009 })); }
  }
  const smoke = usok({ n: 9, kulay: 0xbfbfbf, laki: o.ihaw ? .16 : .12, taas: o.ihaw ? .9 : .6, bilis: .28, opacity: o.ihaw ? .5 : .32 }); smoke.position.y = .3; G.add(smoke);
  G.userData.ilaw = light;
  G.userData.baga = G.userData.apoy = (t, k = 1) => {
    for (const [c, ph] of coals) c.material.emissiveIntensity = k * (.8 + .5 * (.5 + .5 * Math.sin(t * 2.3 + ph)));
    ventIn.material.emissiveIntensity = k * (1 + .3 * Math.sin(t * 2.1)); gl.material.opacity = .55 * k; light.intensity = (o.lakas ?? 1.4) * k * (.85 + .15 * Math.sin(t * 2.7));
  };
  G.userData.usok = (t, k = 1) => smoke.userData.update(t, k);
  G.userData.baga(0, o.baga === false ? 0 : 1); smoke.userData.update(.7, o.baga === false ? 0 : 1);
  return G;
}

// poso({ kulay, timba }): a hand water pump on a concrete base with a trough in front (+Z). userData.bomba(t, k)
// pumps it (the handle rises and falls, water runs while k > 0); userData.hawakan the handle's hinge (rotation.x),
// userData.tubig(k) the stream alone, userData.tao where the one pumping stands (at the grip, -Z).
export function poso(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? '#2f5a3c';
  const iron = mat('gamit-poso-' + col, () => std(col, { metalness: .35, roughness: .5 }));
  G.add(box(.55, .3, .55, M.semento(), 0, .15, 0, { rounded: .02 }));
  // the trough
  G.add(box(.62, .05, .48, M.semento(), 0, .025, .52));
  for (const [x, z, w, d] of [[0, .3, .62, .05], [0, .74, .62, .05], [-.285, .52, .05, .48], [.285, .52, .05, .48]]) G.add(box(w, .14, d, M.semento(), x, .07, z));
  const wat = mesh(new THREE.PlaneGeometry(.52, .38), M.tubig(), false); wat.rotation.x = -PI / 2; wat.position.set(0, .1, .52); G.add(wat);
  // the pump
  const c = (r1, r2, h, y) => { const m = mesh(new THREE.CylinderGeometry(r1, r2, h, 18), iron); m.position.y = y; G.add(m); return m; };
  c(.1, .11, .04, .32); c(.065, .07, .62, .64); c(.082, .082, .16, .84); c(.088, .082, .05, 1.0); c(.05, .06, .04, 1.045);
  G.add(rod(V(0, .86, .05), V(0, .82, .3), .03, iron), rod(V(0, .82, .3), V(0, .76, .33), .028, iron));
  for (const sx of [-1, 1]) G.add(box(.012, .12, .05, iron, sx * .03, 1.1, -.06));
  const Hg = new THREE.Group(); Hg.position.set(0, 1.12, -.06); G.add(Hg);
  Hg.add(rod(V(0, 0, .14), V(0, .03, -.72), .021, iron)); const grip = mesh(new THREE.SphereGeometry(.035, 12, 10), iron); grip.position.set(0, .03, -.75); Hg.add(grip);
  const plunger = rod(V(0, 1.03, .08), V(0, 1.16, .08), .012, M.asero()); G.add(plunger);
  const stream = mesh(new THREE.CylinderGeometry(.02, .026, .65, 10, 1, true), mat('gamit-agos', () => std(0xcfe8f4, { emissive: 0x6aa8c8, emissiveIntensity: .35, transparent: true, opacity: .7, roughness: .1, depthWrite: false })), false, false);
  stream.position.set(0, .43, .335); stream.userData.noInk = true; G.add(stream);
  const splash = mesh(new THREE.TorusGeometry(.05, .01, 6, 16), mat('gamit-talsik', () => std(0xffffff, { transparent: true, opacity: .8, depthWrite: false })), false, false); splash.rotation.x = PI / 2; splash.position.set(0, .105, .335); splash.userData.noInk = true; G.add(splash);
  if (o.timba) { const t = timba(o.kulayTimba ?? '#2f7fd0'); t.position.set(0, .05, .5); G.add(t); stream.scale.y = .62; stream.position.y = .55; splash.position.y = .33; }
  G.userData.hawakan = Hg; G.userData.tao = V(0, 0, -.95);
  G.userData.tubig = (k, t = 0) => { stream.visible = splash.visible = k > .02; stream.scale.x = stream.scale.z = .4 + .6 * k; splash.scale.setScalar(.7 + .3 * k + .15 * Math.sin(t * 20)); };
  G.userData.bomba = (t, k = 1) => { const a = .3 * Math.sin(t * 4.5) * (k > 0 ? 1 : 0); Hg.rotation.x = a; plunger.position.y = -.12 * Math.sin(a); G.userData.tubig(k * (.6 + .4 * Math.max(0, Math.sin(t * 4.5 - .8))), t); };
  G.userData.bomba(0, o.agos ?? 0);
  return G;
}
// a plastic pail (0.3 m) with water and a handle
function timba(col = '#2f7fd0') {
  const G = new THREE.Group(); const m = mat('gamit-timba-' + col, () => std(col, { roughness: .4, side: THREE.DoubleSide }));
  G.add(mesh(lathe([[0, 0], [.11, 0], [.115, .01], [.145, .28], [.152, .29], [.14, .29]], 24), m));
  const w = mesh(new THREE.CircleGeometry(.135, 20), M.tubig(), false); w.rotation.x = -PI / 2; w.position.y = .24; G.add(w);
  const hdl = mesh(new THREE.TorusGeometry(.15, .004, 4, 20, PI), M.asero()); hdl.position.y = .29; hdl.rotation.y = .4; G.add(hdl);
  return G;
}

// batya({ kulay, damit, bula }): a round washbasin (0.78 m across) of zinc (kulay: a colour makes it plastic) with soapy
// water, clothes and suds. userData.bula(t) jiggles the suds. palupalo(): the wooden laundry paddle (0.5 m) standing on
// its handle end along +Y (lay it down with rotation.z = PI / 2, y .013); userData.hawak is its grip.
export function batya(o = {}) {
  const G = new THREE.Group();
  const m = o.kulay ? mat('gamit-batyaP-' + o.kulay, () => std(o.kulay, { roughness: .4 })) : mat('gamit-batya', () => std(0xaab2b8, { metalness: .55, roughness: .42 }));
  G.add(mesh(lathe([[0, 0], [.29, 0], [.31, .01], [.37, .2], [.392, .222], [.385, .235], [.362, .21], [.3, .022], [0, .022]], 36), m));
  const w = mesh(new THREE.CircleGeometry(.345, 32), mat('gamit-sabon', () => std(0xb5cdd6, { roughness: .15, metalness: .05, transparent: true, opacity: .92 })), false); w.rotation.x = -PI / 2; w.position.y = .16; G.add(w);
  const r = rng(o.seed ?? 4);
  if (o.damit !== false) for (let i = 0; i < 5; i++) {
    const cg = new THREE.IcosahedronGeometry(.09, 3), cp = cg.attributes.position; for (let k = 0; k < cp.count; k++) { const f = 1 + .22 * Math.sin(cp.getX(k) * 60 + i) * Math.sin(cp.getZ(k) * 50) + .1 * Math.sin(cp.getY(k) * 80); cp.setXYZ(k, cp.getX(k) * f, cp.getY(k) * f, cp.getZ(k) * f); } cg.computeVertexNormals();
    const c = mesh(cg, mat('gamit-labada-' + i % 4, () => std(0xffffff, { map: T.tela(['#4f81bd', '#e8505b', '#f9d56e', '#7fbf7f'][i % 4], i % 2 ? 'bulaklak' : 'guhit'), roughness: .95 })));
    const a = r() * TAU, d = .08 + r() * .18; c.position.set(Math.cos(a) * d, .15, Math.sin(a) * d); c.scale.set(1.3, .45, .9); c.rotation.y = r() * 3; G.add(c);
  }
  const foam = mat('gamit-bulaPatch', () => std(0xffffff, { roughness: .6, transparent: true, opacity: .85, depthWrite: false }));
  for (let i = 0; i < Math.round(4 * (o.bula ?? 1)); i++) { const f = mesh(new THREE.CircleGeometry(.08 + r() * .06, 12), foam, false, false); f.rotation.x = -PI / 2; const a = r() * TAU, d = r() * .22; f.position.set(Math.cos(a) * d, .162, Math.sin(a) * d); f.userData.noInk = true; G.add(f); }
  const n = Math.round(110 * (o.bula ?? 1)), suds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat('gamit-bula', () => std(0xffffff, { roughness: .3, emissive: 0x9fb8c8, emissiveIntensity: .25 })), Math.max(n, 1));
  suds.castShadow = false; const B = [];
  const cl = [0, 1, 2, 3, 4].map(() => { const a = r() * TAU, d = r() * .24; return [Math.cos(a) * d, Math.sin(a) * d]; });
  for (let i = 0; i < n; i++) { const [cx, cz] = cl[i % 5], a = r() * TAU, d = Math.sqrt(r()) * .09, s = .007 + r() * .016; let x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; const q = Math.hypot(x, z); if (q > .33) { x *= .33 / q; z *= .33 / q; } B.push([x, z, s, r() * 6]); }
  const dm = new THREE.Object3D();
  G.userData.bula = (t = 0) => { B.forEach(([x, z, s, ph], i) => { dm.position.set(x, .165 + s * .3, z); dm.scale.setScalar(s * (1 + .08 * Math.sin(t * 3 + ph))); dm.updateMatrix(); suds.setMatrixAt(i, dm.matrix); }); suds.instanceMatrix.needsUpdate = true; };
  if (n) { G.userData.bula(0); G.add(suds); } else G.userData.bula = () => {};
  return G;
}
export function palupalo() {
  const G = new THREE.Group(); const w = mat('gamit-kahoyPuti', () => std(0xe2c79a, { map: T.kahoy(), roughness: .85 }));
  G.add(rod(V(0, 0, 0), V(0, .18, 0), .017, w, 10));
  G.add(box(.085, .33, .022, w, 0, .34, 0, { rounded: .01 }));
  G.userData.hawak = V(0, .08, 0);
  return G;
}

// bilao({ laman, laki }): a flat round woven tray (0.6 m) with a rattan rim; laman: 'bigas' (rice), 'mangga',
// 'saging', 'kakanin' (suman, kutsinta, puto), 'isda' (dried fish), 'kamatis', or null. tiklis({ laman }): an open
// woven basket (0.3 m tall) heaped with 'kamatis' | 'mangga' | 'gulay' | 'saging' | null. userData.laman: the contents.
export function bilao(o = {}) {
  const G = new THREE.Group(); const R = .3 * (o.laki ?? 1);
  const g = new THREE.RingGeometry(.002, R, 40, 6); g.rotateX(-PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const rr = Math.hypot(p.getX(i), p.getZ(i)) / R; p.setY(i, .006 + .035 * rr * rr); } g.computeVertexNormals();
  G.add(mesh(g, mat('gamit-bilao', () => std(0xffffff, { map: TG.lala(), roughness: .9, side: THREE.DoubleSide }))));
  const rim = mesh(new THREE.TorusGeometry(R, .016, 8, 40), mat('gamit-yantokM', () => std(0xffffff, { map: TG.yantok(), roughness: .8 }))); rim.rotation.x = PI / 2; rim.position.y = .042; G.add(rim);
  const L = new THREE.Group(); L.position.y = .01; G.add(L); G.userData.laman = L;
  laman(L, o.laman === undefined ? 'bigas' : o.laman, R * .85, 'flat', o.seed);
  return G;
}
export function tiklis(o = {}) {
  const G = new THREE.Group();
  const m = mat('gamit-tiklisM', () => std(0xffffff, { map: TG.tiklis(), alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }));
  const g = uvScale(lathe([[.15, 0], [.17, .03], [.225, .28], [.235, .3]], 28), 4, 1.2);
  G.add(mesh(g, m));
  const bottom = mesh(new THREE.CircleGeometry(.15, 24), mat('gamit-bilao', () => std(0xffffff, { map: TG.lala(), roughness: .9, side: THREE.DoubleSide }))); bottom.rotation.x = -PI / 2; bottom.position.y = .005; G.add(bottom);
  const rm = mat('gamit-yantokM', () => std(0xffffff, { map: TG.yantok(), roughness: .8 }));
  const rim = mesh(new THREE.TorusGeometry(.235, .014, 8, 32), rm); rim.rotation.x = PI / 2; rim.position.y = .3; G.add(rim);
  const rim2 = mesh(new THREE.TorusGeometry(.17, .01, 6, 28), rm); rim2.rotation.x = PI / 2; rim2.position.y = .03; G.add(rim2);
  const L = new THREE.Group(); L.position.y = .2; G.add(L); G.userData.laman = L;
  laman(L, o.laman === undefined ? 'kamatis' : o.laman, .21, 'tambak', o.seed);
  return G;
}
// fills group L with produce: on a tray ('flat') or heaped in a basket ('tambak')
function laman(L, kind, R, how, seed = 3) {
  if (!kind) return;
  const r = rng(seed);
  const spot = (i, n) => { if (how === 'flat') { const a = i * 2.4, d = R * .85 * Math.sqrt((i + .5) / n); return [Math.cos(a) * d, 0, Math.sin(a) * d]; } const a = i * 2.4, d = R * .9 * Math.sqrt((i + .5) / n); return [Math.cos(a) * d, .1 * (1 - d / R) + r() * .02, Math.sin(a) * d]; };
  if (kind === 'bigas') {
    const g = new THREE.SphereGeometry(R * .8, 24, 10, 0, TAU, 0, PI / 2); g.scale(1, .35, 1);
    L.add(mesh(g, mat('gamit-bigasM', () => std(0xffffff, { map: TG.bigas(), roughness: .9 }))));
    return;
  }
  if (kind === 'kamatis' || kind === 'mangga' || kind === 'gulay') {
    const n = how === 'flat' ? 9 : 16;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = spot(i, n); let m, g;
      if (kind === 'kamatis') { g = new THREE.SphereGeometry(.036, 14, 10); m = mat('gamit-kamatis', () => std(0xd8322a, { roughness: .35 })); }
      else if (kind === 'mangga') { g = new THREE.SphereGeometry(.05, 14, 10); m = mat('gamit-mangga-' + i % 2, () => std(i % 2 ? 0xf2c230 : 0xe9b22a, { roughness: .45 })); }
      else { const t = i % 3; g = t ? new THREE.CapsuleGeometry(.025, .09, 4, 10) : new THREE.SphereGeometry(.045, 12, 10); m = mat('gamit-gulay-' + t, () => std([0x3f8f3a, 0x5a2a6a, 0x7fb83a][t], { roughness: .45 })); }
      const f = mesh(g, m); f.position.set(x, y + (kind === 'mangga' ? .03 : .032), z); if (kind === 'mangga') f.scale.set(1.35, .8, .9); f.rotation.set(r() * .4, r() * 3, (kind === 'gulay' ? PI / 2 : 0) + r() * .3); L.add(f);
      if (kind === 'kamatis') { const s = mesh(new THREE.ConeGeometry(.012, .012, 5), mat('gamit-tangkay', () => std(0x3f7a2a))); s.position.set(x, y + .069, z); L.add(s); }
    }
    return;
  }
  if (kind === 'saging') {
    const ym = mat('gamit-saging', () => std(0xf2cf3a, { roughness: .5 })), dark = mat('gamit-sagingDulo', () => std(0x4a3a20));
    for (let b = 0; b < (how === 'flat' ? 2 : 2); b++) {
      const B = new THREE.Group(); B.position.set(b ? .06 : -.08, how === 'flat' ? .03 : .05, b ? .06 : -.05); B.rotation.y = b ? 2.2 : .3; L.add(B);
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * .22, c = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(Math.cos(a) * .1, .04, Math.sin(a) * .1), V(Math.cos(a) * .2, .06, Math.sin(a) * .2));
        B.add(mesh(new THREE.TubeGeometry(c, 10, .02, 8, false), ym)); const tip = mesh(new THREE.SphereGeometry(.012, 6, 5), dark); tip.position.set(Math.cos(a) * .2, .06, Math.sin(a) * .2); B.add(tip);
      }
      B.add(box(.04, .04, .04, mat('gamit-tangkay', () => std(0x3f7a2a)), 0, 0, 0));
    }
    return;
  }
  if (kind === 'kakanin') {
    const leaf = mat('gamit-dahonSuman', () => std(0x5f8f3a, { roughness: .6 })), kut = mat('gamit-kutsinta', () => std(0xa0521d, { roughness: .25 })), puto = mat('gamit-puto', () => std(0xfaf6ec, { roughness: .8 }));
    for (let i = 0; i < 6; i++) { const s = mesh(new THREE.CapsuleGeometry(.022, .12, 4, 10), leaf); s.rotation.z = PI / 2; s.rotation.y = .5; s.position.set(-.1 + (i % 3) * .05, .025 + Math.floor(i / 3) * .04, -.06 + (i % 3) * .03); L.add(s); }
    for (let i = 0; i < 6; i++) { const k = mesh(new THREE.CylinderGeometry(.03, .026, .02, 14), i % 2 ? kut : puto); k.position.set(.07 + (i % 3) * .06, .012, .05 + Math.floor(i / 3) * .065 - .06); L.add(k); }
    return;
  }
  if (kind === 'isda') {
    const s = new THREE.Shape(); s.moveTo(-.11, 0); s.quadraticCurveTo(-.03, .055, .08, .016); s.lineTo(.13, .045); s.lineTo(.115, 0); s.lineTo(.13, -.045); s.lineTo(.08, -.016); s.quadraticCurveTo(-.03, -.055, -.11, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true, bevelThickness: .003, bevelSize: .004, bevelSegments: 1 }); g.rotateX(-PI / 2);
    const fm = mat('gamit-daing', () => std(0xc08a48, { roughness: .45 })), eye = mat('gamit-matangIsda', () => std(0x2a1a10));
    for (let i = 0; i < 6; i++) { const row = i % 2, k = Math.floor(i / 2); const f = mesh(g, fm); f.position.set((row ? .04 : -.04), .008, -R * .6 + k * R * .6); f.rotation.y = row ? PI : 0; L.add(f); const e = mesh(new THREE.SphereGeometry(.007, 6, 5), eye); e.position.set(f.position.x + (row ? .085 : -.085), .02, f.position.z + .012); L.add(e); }
  }
}

// kaban({ bukas, laman: 'tela' | 'liham' | 'ginto' | null, kinang, kulay }): an old wooden chest (0.9 x 0.5 m) with
// iron straps, a brass lock and a domed lid hinged at the back. userData.bukas(k) opens the lid (0 shut .. 1 thrown
// back), userData.takip the lid's hinge (rotation.x), userData.kinang(k) a warm glow from inside (treasure, a mystery).
export function kaban(o = {}) {
  const G = new THREE.Group(); const w = .9, h = .45, d = .5, t = .03, fy = .2;   // fy: a false floor so the contents show over the rim
  const wd = o.kulay ? mat('gamit-kaban-' + o.kulay, () => std(o.kulay, { map: T.kahoy(), roughness: .85 })) : M.luma();
  const iron = M.bakal(), brass = M.ginto();
  G.add(box(w, t, d, wd, 0, t / 2 + .02, 0), box(w, h - .02, t, wd, 0, h / 2 + .01, d / 2 - t / 2), box(w, h - .02, t, wd, 0, h / 2 + .01, -d / 2 + t / 2));
  for (const sx of [-1, 1]) G.add(box(t, h - .02, d - 2 * t, wd, sx * (w / 2 - t / 2), h / 2 + .01, 0));
  const inner = mesh(new THREE.PlaneGeometry(w - .07, d - .07), mat('gamit-kabanLoob', () => std(0x7a2e2e, { roughness: 1 })), false); inner.rotation.x = -PI / 2; inner.position.y = fy - .004; G.add(inner);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(box(.05, .05, .05, iron, sx * (w / 2 - .02), .045, sz * (d / 2 - .02)), box(.05, .05, .05, iron, sx * (w / 2 - .02), h - .02, sz * (d / 2 - .02)));
  for (const x of [-.3, .3]) for (const sz of [-1, 1]) G.add(box(.05, h - .04, .012, iron, x, h / 2 + .01, sz * (d / 2 + .004)));
  for (const sx of [-1, 1]) { const hd = mesh(new THREE.TorusGeometry(.05, .009, 6, 12, PI), iron); hd.position.set(sx * (w / 2 + .012), .3, 0); hd.rotation.set(0, PI / 2, PI); G.add(hd); }
  G.add(box(.1, .11, .015, brass, 0, h - .07, d / 2 + .008), box(.014, .03, .01, iron, 0, h - .08, d / 2 + .017));
  // the domed lid on its hinge at the back top edge
  const L = new THREE.Group(); L.position.set(0, h, -d / 2); G.add(L);
  const dome = new THREE.CylinderGeometry(d / 2, d / 2, w, 22, 1, false, 0, PI); dome.rotateZ(PI / 2); dome.scale(1, .45, 1);
  const lid = mesh(dome, wd); lid.position.z = d / 2; L.add(lid);
  L.add(box(w, .022, d, wd, 0, .011, d / 2));
  for (const x of [-.3, .3]) { const sg = new THREE.CylinderGeometry(d / 2 + .006, d / 2 + .006, .05, 22, 1, true, 0, PI); sg.rotateZ(PI / 2); sg.scale(1, .45, 1); const s = mesh(sg, iron); s.position.set(x, 0, d / 2); L.add(s); }
  L.add(box(.04, .09, .012, iron, 0, -.03, d + .008));
  // contents
  const C = new THREE.Group(); C.position.y = fy; G.add(C);
  const lm = o.laman === undefined ? 'tela' : o.laman;
  if (lm === 'tela') ['#c0504d', '#4f81bd', '#e0a64d', '#8064a2'].forEach((c, i) => C.add(box(.36, .06, .2, mat('gamit-tupi-' + c, () => std(0xffffff, { map: T.tela(c, i % 2 ? 'bulaklak' : 'guhit'), roughness: .95 })), i < 2 ? -.18 : .18, .03 + (i % 2) * .06, -.05, { rounded: .02 })));
  if (lm === 'liham') {
    const env = mat('gamit-sobre', () => std(0xe8dcc0, { roughness: .9 })); for (let i = 0; i < 5; i++) { const e = box(.2, .012, .11, env, -.15, .01 + i * .013, 0); e.rotation.y = (i - 2) * .12; C.add(e); }
    C.add(box(.21, .02, .02, mat('gamit-laso', () => std(0xb3261e)), -.15, .04, 0));
    const ph = box(.13, .006, .17, mat('gamit-lumangFoto', () => std(0xffffff, { map: ctex('gamit-lumangFoto', 128, 160, (g, W, H) => { g.fillStyle = '#efe3c4'; g.fillRect(0, 0, W, H); g.fillStyle = '#9a7a52'; g.fillRect(10, 10, W - 20, H - 40); g.fillStyle = '#5a4128'; g.beginPath(); g.arc(W / 2, 52, 18, 0, 7); g.fill(); g.fillRect(W / 2 - 26, 72, 52, 50); }) })), .18, .01, 0); ph.rotation.y = -.3; C.add(ph);
  }
  if (lm === 'ginto') {
    const gold = mat('gamit-barya', () => std(0xf0c24a, { metalness: .85, roughness: .25, emissive: 0x5a3a00, emissiveIntensity: .4 }));
    const n = 90, I = new THREE.InstancedMesh(new THREE.CylinderGeometry(.022, .022, .006, 14), gold, n); const r = rng(12), dm = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const x = (r() - .5) * .76, z = (r() - .5) * .38; dm.position.set(x, .02 + .12 * Math.max(0, 1 - Math.hypot(x / .45, z / .25)) * r(), z); dm.rotation.set(r() * 1.2, r() * 3, r() * 1.2); dm.updateMatrix(); I.setMatrixAt(i, dm.matrix); }
    I.castShadow = true; C.add(I);
    for (const [x, c] of [[-.15, 0xd8203a], [.12, 0x2a9ad8], [.02, 0x2ac86a]]) { const gm = mesh(new THREE.OctahedronGeometry(.03, 0), mat('gamit-hiyas-' + c, () => std(c, { roughness: .1, metalness: .2, emissive: c, emissiveIntensity: .35 }))); gm.position.set(x, .12, .03); C.add(gm); }
  }
  const glow = glowSprite(0xffc860, 1.2, 0); glow.position.y = h * .9; own(glow); G.add(glow);
  const pl = new THREE.PointLight(0xffc060, 0, 3.5, 1.6); pl.position.set(0, h * .7, .05); G.add(pl);
  G.userData.takip = L;
  G.userData.bukas = k => { L.rotation.x = -1.95 * clamp(k); };
  G.userData.kinang = k => { pl.intensity = 2.5 * k; glow.material.opacity = .75 * k; };
  G.userData.bukas(o.bukas ?? 0); G.userData.kinang(o.kinang ?? 0);
  return G;
}

// kabangBato({ lubog, liwanag, kulay }): an old carved stone chest half buried in a mound of earth, its heavy lid pushed
// a little askew; lubog 0..1 how deep it sits (default .4). userData.takip the lid (slide it: position.x, rotation.y),
// userData.liwanag(k) an eerie light from the gap (kulay, default teal).
export function kabangBato(o = {}) {
  const G = new THREE.Group(); const w = 1.0, h = .62, d = .64;
  const stone = mat('gamit-batoM', () => std(0xffffff, { map: TG.bato(), roughness: .95 }));
  const C = new THREE.Group(); C.position.y = -(o.lubog ?? .4) * h; G.add(C);
  C.add(box(w, h, d, stone, 0, h / 2, 0, { rounded: .03 }));
  const pnl = mesh(new THREE.PlaneGeometry(w - .14, h * .52), mat('gamit-ukitM', () => std(0xffffff, { map: TG.ukit(), roughness: .95 }))); pnl.position.set(0, h * .55, d / 2 + .003); C.add(pnl);
  for (const sy of [h * .22, h * .88]) C.add(box(w + .03, .05, d + .03, stone, 0, sy, 0, { rounded: .015 }));
  const col = o.kulay ?? 0x5fe8d0;
  const gap = mesh(new THREE.PlaneGeometry(w - .1, d - .1), own(new THREE.MeshBasicMaterial({ color: col, toneMapped: false })), false, false); gap.rotation.x = -PI / 2; gap.position.y = h - .005; C.add(gap);
  const L = new THREE.Group(); L.position.set(.07, h, .02); L.rotation.y = .1; C.add(L);
  L.add(box(w + .08, .13, d + .08, stone, 0, .065, 0, { rounded: .03 }));
  L.add(box(w * .5, .05, d * .5, stone, 0, .15, 0, { rounded: .02 }));
  // the mound and what grows on it
  const mound = mesh(lathe([[1.3, 0], [1.05, .05], [.8, .13], [.64, .17], [.56, .16]], 36), M.lupa()); G.add(mound);
  const r = rng(o.seed ?? 6);
  const rock = mat('gamit-batoMaliit', () => std(0x77746c, { roughness: 1, flatShading: true }));
  for (let i = 0; i < 9; i++) { const a = r() * TAU, dd = .7 + r() * .5; const s = mesh(new THREE.DodecahedronGeometry(.04 + r() * .06, 0), rock); s.position.set(Math.cos(a) * dd, .06, Math.sin(a) * dd); G.add(s); }
  const grass = mat('gamit-damo', () => std(0x5d8f3a, { roughness: .9, flatShading: true }));
  for (let i = 0; i < 16; i++) { const a = r() * TAU, dd = .62 + r() * .6; const g = mesh(new THREE.ConeGeometry(.03, .16 + r() * .12, 4), grass); g.position.set(Math.cos(a) * dd, .1, Math.sin(a) * dd); g.rotation.z = (r() - .5) * .5; G.add(g); }
  const vine = mat('gamit-baging', () => std(0x3f6a2a, { roughness: .8 }));
  for (const [x, s] of [[-.32, 1], [.25, -1]]) G.add(tubo([V(x, .12, d / 2 + .1), V(x + .02 * s, C.position.y + h * .7, d / 2 + .02), V(x + .05 * s, C.position.y + h + .14, d / 2 - .05), V(x + .1 * s, C.position.y + h + .15, 0), V(x + .12 * s, C.position.y + h + .1, -d / 2 - .05)], .012, vine, 24, 5));
  const glow = glowSprite(col, 1.6, 0); glow.position.y = C.position.y + h + .1; own(glow); G.add(glow);
  const pl = new THREE.PointLight(col, 0, 4, 1.6); pl.position.y = C.position.y + h + .3; G.add(pl);
  G.userData.takip = L;
  G.userData.liwanag = k => { pl.intensity = 3 * k; glow.material.opacity = .8 * k; gap.material.color.set(col).multiplyScalar(.15 + .85 * k); };
  G.userData.liwanag(o.liwanag ?? 0);
  return G;
}

// gasera({ uri: 'lata' | 'salamin', sindi, lakas, anino }): an oil lamp. 'lata' (0.16 m): a tin with a wick tube and an
// open flame; 'salamin' (0.32 m): a hurricane lamp with a glass chimney and a bail handle. The flame lights the room
// (lakas 2.5); anino: true makes it cast shadows (one per shot). userData.apoy(t, k) flickers it, userData.ilaw.
export function gasera(o = {}) {
  const G = new THREE.Group(); const uri = o.uri ?? 'lata';
  const tin = mat('gamit-lata', () => std(0xa8aeb0, { metalness: .6, roughness: .4, map: TG.putik('#b0b4b4') }));
  let fy;
  if (uri === 'salamin') {
    G.add(mesh(lathe([[0, 0], [.07, 0], [.075, .01], [.072, .05], [.055, .07], [.03, .075], [.03, .085]], 24), M.ginto()));
    const glass = mesh(lathe([[.04, .085], [.055, .11], [.066, .15], [.06, .2], [.04, .24], [.034, .27]], 24), M.salaminT(), false, false); glass.userData.noInk = true; glass.renderOrder = 3; G.add(glass);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; G.add(rod(V(Math.cos(a) * .072, .06, Math.sin(a) * .072), V(Math.cos(a) * .045, .275, Math.sin(a) * .045), .003, M.bakal(), 4)); }
    const cap = mesh(new THREE.CylinderGeometry(.04, .048, .035, 16), M.bakal()); cap.position.y = .29; G.add(cap);
    const bail = mesh(new THREE.TorusGeometry(.075, .003, 4, 20, PI), M.bakal()); bail.position.y = .27; G.add(bail);
    G.add(rod(V(.03, .075, 0), V(.06, .075, 0), .006, M.ginto(), 6));
    G.add(rod(V(0, .08, 0), V(0, .1, 0), .008, mat('gamit-mitsa', () => std(0x3a2a1a)), 6)); fy = .1;
  } else {
    const can = mesh(new THREE.CylinderGeometry(.045, .047, .085, 18), tin); can.position.y = .0425; G.add(can);
    const cone = mesh(new THREE.CylinderGeometry(.014, .045, .03, 18), tin); cone.position.y = .1; G.add(cone);
    G.add(rod(V(0, .11, 0), V(0, .15, 0), .007, M.ginto(), 8));
    const loop = mesh(new THREE.TorusGeometry(.035, .003, 4, 16), M.bakal()); loop.position.set(.05, .06, 0); loop.rotation.y = PI / 2; G.add(loop);
    fy = .15;
  }
  const f = liyab({ laki: uri === 'salamin' ? .55 : .62, lakas: o.lakas ?? 2.5, abot: o.abot ?? 7, anino: o.anino, glow: 1.3, sindi: o.sindi }); f.position.y = fy; G.add(f);
  G.userData.ilaw = f.userData.ilaw; G.userData.apoy = (t, k = 1) => f.userData.update(t, k);
  return G;
}

// suloTayo({ taas, lakas }): a bamboo torch on a pole stuck in the ground (1.7 m to the flame's foot), its flame and
// a warm light (lakas 9). userData.apoy(t, k) flickers it, userData.ilaw, userData.dulo the flame's foot.
export function suloTayo(o = {}) {
  const G = new THREE.Group(); const H = o.taas ?? 1.7;
  G.add(mesh(new THREE.ConeGeometry(.14, .1, 10), M.lupa()).translateY(.05));
  G.add(kawayan(V(0, -.05, 0), V(0, H - .05, 0), .032));
  G.add(kawayan(V(0, H - .12, 0), V(0, H + .16, 0), .05));
  for (const y of [H - .1, H + .12]) { const t = mesh(new THREE.TorusGeometry(.052, .008, 5, 14), M.lubid()); t.rotation.x = PI / 2; t.position.y = y; G.add(t); }
  const rag = mesh(new THREE.IcosahedronGeometry(.045, 0), mat('gamit-basahan', () => std(0x2a221c, { roughness: 1, flatShading: true }))); rag.position.y = H + .18; G.add(rag);
  const f = liyab({ laki: 3, lakas: o.lakas ?? 9, abot: 16, glow: .9, anino: o.anino, sindi: o.sindi }); f.position.y = H + .17; G.add(f);
  G.userData.ilaw = f.userData.ilaw; G.userData.apoy = (t, k = 1) => f.userData.update(t, k); G.userData.dulo = V(0, H + .17, 0);
  return G;
}

// parol({ kulay, kulay2, laki, sindi, bilog, buntot }): a Christmas star lantern (0.8 m across at laki 1) of coloured
// paper on a frame, a ring around it and two paper tails; origin at the star's centre (hang it from userData.sabit, the
// string's top, about 2.4 m up). sindi: lit from inside (glows, lights the room). userData.kislap(t) twinkles it,
// userData.ugoy(t) swings the tails, userData.ilaw the light.
export function parol(o = {}) {
  const G = new THREE.Group(); const s = o.laki ?? 1, R = .36 * s, r = .165 * s;
  const c1 = o.kulay ?? '#e23a32', c2 = o.kulay2 ?? '#f6c83a', lit = o.sindi !== false;
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) { const a = PI / 2 + i * PI / 5, rr = i % 2 ? r : R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? shape.lineTo(x, y) : shape.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: .07 * s, bevelEnabled: true, bevelThickness: .016 * s, bevelSize: .014 * s, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -.035 * s);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) if (Math.abs(nor.getZ(i)) > .5) uv.setXY(i, pos.getX(i) / (2.4 * R) + .5, pos.getY(i) / (2.4 * R) + .5);
  const tex = ctex(`gamit-parol-${c1}-${c2}`, 512, 512, (q, w, h) => {
    q.fillStyle = c1; q.fillRect(0, 0, w, h); const k = w / 2.4;         // pixels per R
    const star = (rr1, rr2) => { q.beginPath(); for (let i = 0; i <= 10; i++) { const a = -PI / 2 + i * PI / 5, rr = i % 2 ? rr2 : rr1; q.lineTo(w / 2 + Math.cos(a) * rr * k, h / 2 + Math.sin(a) * rr * k); } q.closePath(); };
    star(.68, .33); q.fillStyle = c2; q.fill(); q.lineWidth = 7; q.strokeStyle = 'rgba(80,20,10,.5)'; q.stroke();
    star(.4, .2); q.fillStyle = c1; q.fill(); q.stroke();
    q.beginPath(); q.arc(w / 2, h / 2, .15 * k, 0, 7); q.fillStyle = '#fff6d0'; q.fill(); q.stroke();
    q.strokeStyle = 'rgba(255,255,255,.35)'; q.lineWidth = 3; for (let i = 0; i < 5; i++) { const a = -PI / 2 + i * TAU / 5; q.beginPath(); q.moveTo(w / 2, h / 2); q.lineTo(w / 2 + Math.cos(a) * .95 * k, h / 2 + Math.sin(a) * .95 * k); q.stroke(); }
    const r2 = rng(3); for (let i = 0; i < 3000; i++) { q.fillStyle = `rgba(255,255,255,${.04 + r2() * .05})`; q.fillRect(r2() * w, r2() * h, 2, 2); }
  });
  const paper = own(std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: lit ? 1 : .05, roughness: .85 }));
  const frame = mat('gamit-parolFrame', () => std(0x7a5530, { roughness: .8 }));
  G.add(mesh(g, [paper, frame]));
  if (o.bilog !== false) { const ring = mesh(new THREE.TorusGeometry(R * 1.12, .013 * s, 6, 48), frame); G.add(ring); for (let i = 0; i < 5; i++) { const a = PI / 2 + i * TAU / 5; G.add(rod(V(Math.cos(a) * R * .98, Math.sin(a) * R * .98, 0), V(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, 0), .008 * s, frame, 5)); } }
  // the tails: strips of paper fringe hanging from the two lower points
  const tailTex = ctex(`gamit-buntot-${c1}-${c2}`, 64, 512, (q, w, h) => {
    q.clearRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { q.fillStyle = (y / 64) % 2 ? c1 : c2; q.fillRect(0, y, w, 64); }
    q.globalCompositeOperation = 'destination-out'; for (let x = 4; x < w; x += 10) q.fillRect(x, h * .72, 3, h);
  });
  const tm = own(std(0xffffff, { map: tailTex, emissive: 0xffffff, emissiveMap: tailTex, emissiveIntensity: lit ? .6 : .03, alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }));
  const tails = [];
  if (o.buntot !== false) for (const i of [2, 3]) {
    const a = PI / 2 + i * TAU / 5; const T0 = new THREE.Group(); T0.position.set(Math.cos(a) * R * .95, Math.sin(a) * R * .95, 0); G.add(T0);
    const p = mesh(new THREE.PlaneGeometry(.05 * s, .75 * s), tm, false); p.material = tm; p.position.y = -.375 * s; T0.add(p); tails.push(T0);
  }
  G.add(lubid(V(0, R, 0), V(0, R + .3 * s, 0), .004, 0, M.itim()));
  const glow = glowSprite(c2, 2.6 * R, lit ? .5 : 0); own(glow); G.add(glow);
  const light = new THREE.PointLight(new THREE.Color(c2).lerp(new THREE.Color(c1), .3), lit ? (o.lakas ?? 3) : 0, 8, 1.6); light.position.z = .25 * s; G.add(light);
  G.userData.sabit = V(0, R + .3 * s, 0); G.userData.ilaw = light;
  G.userData.kislap = (t, k = 1) => { const f = .85 + .15 * Math.sin(t * 3) + .08 * Math.sin(t * 7.7); paper.emissiveIntensity = k * f; tm.emissiveIntensity = .6 * k * f; glow.material.opacity = .5 * k * f; light.intensity = (o.lakas ?? 3) * k * f; };
  G.userData.ugoy = (t, k = 1) => tails.forEach((T0, i) => { T0.rotation.z = k * .08 * Math.sin(t * 1.7 + i * 1.3); T0.rotation.x = k * .1 * Math.sin(t * 1.3 + i); });
  if (!lit) G.userData.kislap(0, 0);
  return G;
}

// krus({ uri: 'tayo' | 'pader', taas }): 'tayo' a plain wooden cross stuck in a mound of earth (1.35 m: a grave, a
// roadside cross, a hill); 'pader' a crucifix for a wall (0.38 m, a pale carved figure on dark wood, back at z = 0).
export function krus(o = {}) {
  const G = new THREE.Group();
  if ((o.uri ?? 'tayo') === 'pader') {
    const wd = M.lumaItim(), ivory = mat('gamit-garing', () => std(0xefe3c8, { roughness: .55 }));
    G.add(box(.045, .38, .025, wd, 0, 0, .0125), box(.24, .045, .025, wd, 0, .09, .0125));
    G.add(box(.07, .03, .006, mat('gamit-inri', () => std(0xf1e6c8)), 0, .17, .028));
    const z = .035, body = mesh(new THREE.CapsuleGeometry(.017, .07, 4, 10), ivory); body.position.set(0, .035, z); G.add(body);
    const head = mesh(new THREE.SphereGeometry(.016, 12, 10), ivory); head.position.set(.004, .1, z + .004); G.add(head);
    for (const sx of [-1, 1]) { G.add(rod(V(sx * .012, .07, z), V(sx * .105, .088, z - .002), .007, ivory, 6)); G.add(rod(V(sx * .006, -.005, z), V(sx * .002, -.11, z), .008, ivory, 6)); }
    G.add(box(.04, .022, .02, ivory, 0, 0, z));
    return G;
  }
  const H = o.taas ?? 1.35, wd = M.luma();
  G.add(mesh(new THREE.ConeGeometry(.35, .14, 12), M.lupa()).translateY(.07));
  G.add(box(.1, H, .08, wd, 0, H / 2, 0), box(.62, .1, .08, wd, 0, H * .74, 0));
  G.add(box(.012, .012, .1, M.bakal(), 0, H * .74, 0));
  return G;
}

// santo({ kulay, simboryo }): a small generic saint statue (0.36 m with its dome) in a robe and mantle (kulay, default
// blue) with hands together and a gold halo, on a carved base under a glass dome (simboryo: false for none).
export function santo(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? '#2f5fa8';
  const wd = M.lumaItim(), gold = M.ginto();
  G.add(mesh(new THREE.CylinderGeometry(.12, .13, .04, 28), wd).translateY(.02));
  G.add(mesh(new THREE.CylinderGeometry(.115, .115, .008, 28), gold).translateY(.044));
  G.add(box(.1, .035, .08, wd, 0, .065, 0, { rounded: .008 }));
  const F = new THREE.Group(); F.position.y = .082; G.add(F);
  F.add(mesh(lathe([[0, 0], [.045, 0], [.04, .06], [.03, .13], [.024, .165], [.0, .17]], 20), mat('gamit-santoDamit', () => std(0xf3ecd8, { roughness: .5 }))));
  const mantle = mesh(new THREE.CylinderGeometry(.03, .056, .17, 20, 1, true, PI * .35, PI * 1.3), mat('gamit-santoBalabal-' + col, () => std(col, { roughness: .45, side: THREE.DoubleSide }))); mantle.position.y = .085; F.add(mantle);
  const trim = mesh(new THREE.TorusGeometry(.056, .003, 4, 24, PI * 1.3), gold); trim.rotation.set(PI / 2, 0, PI * .35 - PI / 2); trim.position.y = .002; F.add(trim);
  const head = mesh(new THREE.SphereGeometry(.022, 14, 12), mat('balat-santo', () => std(0xe8c39a))); head.position.y = .192; F.add(head);
  const veil = mesh(new THREE.SphereGeometry(.026, 14, 10, PI * .3, PI * 1.4), mat('gamit-santoBalabal-' + col, () => std(col, { roughness: .45, side: THREE.DoubleSide }))); veil.position.y = .195; F.add(veil);
  const hands = mesh(new THREE.SphereGeometry(.012, 10, 8), mat('balat-santo', () => std(0xe8c39a))); hands.position.set(0, .135, .03); hands.scale.set(.8, 1.4, .8); F.add(hands);
  const halo = mesh(new THREE.TorusGeometry(.034, .004, 6, 24), gold); halo.position.set(0, .2, -.022); F.add(halo);
  if (o.simboryo !== false) {
    const dome = mesh(new THREE.CylinderGeometry(.105, .105, .2, 28, 1, true), M.salaminT(), false, false); dome.position.y = .148; dome.userData.noInk = true; dome.renderOrder = 3; G.add(dome);
    const top = mesh(new THREE.SphereGeometry(.105, 28, 10, 0, TAU, 0, PI / 2), M.salaminT(), false, false); top.position.y = .248; top.userData.noInk = true; top.renderOrder = 3; G.add(top);
    const ring = mesh(new THREE.TorusGeometry(.106, .005, 6, 32), gold); ring.rotation.x = PI / 2; ring.position.y = .05; G.add(ring);
  }
  return G;
}

// rosaryoNakasabit({ kulay }): a rosary hanging from a nail on a wall (the nail at the origin, beads in front of z = 0,
// 0.42 m long). userData.ugoy(t) swings it a little.
export function rosaryoNakasabit(o = {}) {
  const G = new THREE.Group(); const S = new THREE.Group(); G.add(S);
  const nail = mesh(new THREE.CylinderGeometry(.004, .004, .03, 6), M.bakal()); nail.rotation.x = PI / 2; nail.position.z = .015; G.add(nail);
  const pts = [];
  for (let side of [-1, 1]) for (let i = 0; i <= 26; i++) { const s = i / 26; pts.push([side * .075 * Math.sin(PI * s) * (1 - .25 * s), -.025 - .27 * s, (i % 11 === 0 && i > 0 && i < 26) ? 1.35 : 1]); }
  for (let i = 1; i <= 5; i++) pts.push([0, -.3 - i * .018, i === 1 || i === 5 ? 1.35 : 1]);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(.0058, 8, 6), mat('gamit-butil-' + (o.kulay ?? 'kahoy'), () => std(o.kulay ?? 0x6b3a22, { roughness: .35 })), pts.length);
  const dm = new THREE.Object3D(); pts.forEach(([x, y, k], i) => { dm.position.set(x, y, .03); dm.scale.setScalar(k); dm.updateMatrix(); beads.setMatrixAt(i, dm.matrix); }); S.add(beads);
  const sil = mat('gamit-pilak', () => std(0xd0d4d8, { metalness: .8, roughness: .3 }));
  const med = mesh(new THREE.CylinderGeometry(.009, .009, .003, 12), sil); med.rotation.x = PI / 2; med.position.set(0, -.3, .03); S.add(med);
  S.add(box(.007, .05, .004, sil, 0, -.43, .03), box(.032, .007, .004, sil, 0, -.42, .03));
  G.userData.ugoy = (t, k = 1) => { S.rotation.z = .05 * k * Math.sin(t * 1.9); };
  return G;
}

// salakotSabit(): a woven salakot (0.52 m) hung on a wall nail by its chin cord, its crown toward +Z; nail at the origin.
export function salakotSabit(o = {}) {
  const G = new THREE.Group();
  const H = new THREE.Group(); H.position.set(0, -.2, .07); H.rotation.x = PI / 2 - .12; H.rotation.z = .1; G.add(H);
  H.add(mesh(lathe([[.26, -.005], [.262, 0], [.2, .045], [.12, .09], [.05, .115], [0, .12]], 36), mat('gamit-salakotM', () => std(0xffffff, { map: TG.salakot(), roughness: .85 }))));
  const under = mesh(new THREE.CircleGeometry(.258, 36), mat('gamit-salakotIlalim', () => std(0x7a5a32, { roughness: .9, side: THREE.DoubleSide }))); under.rotation.x = PI / 2; under.position.y = -.004; H.add(under);
  const rim = mesh(new THREE.TorusGeometry(.26, .008, 6, 40), mat('gamit-yantokM', () => std(0xffffff, { map: TG.yantok(), roughness: .8 }))); rim.rotation.x = PI / 2; H.add(rim);
  const fin = mesh(new THREE.CylinderGeometry(.012, .022, .05, 10), M.ginto()); fin.position.y = .14; H.add(fin);
  const ball = mesh(new THREE.SphereGeometry(.016, 10, 8), M.ginto()); ball.position.y = .17; H.add(ball);
  const nail = mesh(new THREE.CylinderGeometry(.004, .004, .04, 6), M.bakal()); nail.rotation.x = PI / 2; nail.position.z = .02; G.add(nail);
  G.add(tubo([V(0, 0, .03), V(-.07, -.06, .03), V(-.14, -.14, .03)], .004, M.itim(), 10, 4), tubo([V(0, 0, .03), V(.07, -.06, .03), V(.14, -.14, .03)], .004, M.itim(), 10, 4));
  return G;
}

// lubidDuyan({ taas, puno, kulay }): a rope swing with a plank seat. Origin at the branch it hangs from (the ropes hang
// `taas` - 0.45 m down to a seat 0.45 m above the ground), or puno: true builds a whole tree with a long branch and its
// origin at the ground below the swing. userData.ugoy(t, k) swings it to and fro (along Z); userData.upuanG: a group on
// the seat to parent a sitting card to (root.y = -p.upoTaas).
export function lubidDuyan(o = {}) {
  const G = new THREE.Group(); const H = o.taas ?? 2.6, L = H - .45;
  const S = new THREE.Group(); G.add(S);
  if (o.puno) {
    S.position.y = H;
    const bark = mat('bark', () => std(0x5a4130, { roughness: 1 }));
    G.add(mesh(new THREE.CylinderGeometry(.2, .3, H + 1.2, 10), bark).translateX(-1.4).translateY((H + 1.2) / 2));
    G.add(rod(V(-1.4, H - .4, 0), V(.5, H + .12, 0), .1, bark), rod(V(.4, H + .1, 0), V(1.0, H + .45, .1), .06, bark));
    G.add(rod(V(-1.4, H + .6, 0), V(-2.2, H + 1.3, -.3), .1, bark));
    const r = rng(o.seed ?? 3), greens = [0x3f7d3a, 0x4d8f3f, 0x356b33, 0x5d9b48];
    for (let i = 0; i < 11; i++) { const b = mesh(new THREE.IcosahedronGeometry(.75 + r() * .45, 1), mat('dahon-' + i % 4, () => std(greens[i % 4], { roughness: .9, flatShading: true }))); b.position.set(-1.6 + (r() - .3) * 2.6, H + .9 + r() * 1.1, (r() - .5) * 1.6); b.scale.y = .8; G.add(b); }
    G.add(mesh(new THREE.TorusGeometry(.105, .02, 6, 12), M.lubid()).translateX(-.22).translateY(H).rotateY(PI / 2), mesh(new THREE.TorusGeometry(.1, .02, 6, 12), M.lubid()).translateX(.22).translateY(H + .02).rotateY(PI / 2));
  }
  for (const sx of [-1, 1]) S.add(rod(V(sx * .22, 0, 0), V(sx * .23, -L, 0), .011, M.lubid(), 6));
  const seat = box(.52, .04, .18, M.kahoy(), 0, -L - .02, 0, { rounded: .01 }); S.add(seat);
  const U = new THREE.Group(); U.position.y = -L; S.add(U);
  G.userData.upuanG = U; G.userData.ugoyG = S;
  G.userData.ugoy = (t, k = 1) => { S.rotation.x = (o.lakas ?? .45) * k * Math.sin(t * 2.0); };
  return G;
}

// =====================================================================================================================
// MODERN HOME
// =====================================================================================================================

// place an object (position, then rotation) and return it
function at(o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
// a flat plane with a shared material (no shadow); pulled toward the camera in depth (polygonOffset) so a label laid
// on a surface never loses to it: opaque meshes draw in material-id order, and a few mm is a tie at 4 m
const decal = m => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; return m; };
const pl = (w, h, m) => mesh(new THREE.PlaneGeometry(w, h), decal(m), false, true);
// a screen whose picture can be repainted: a plane with its own canvas; .userData.draw((g, W, H) => …) repaints it
function iskrin(w, h, draw, o = {}) {
  const cv = document.createElement('canvas'); cv.width = o.px ?? 512; cv.height = Math.round(cv.width * h / w);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = decal(new THREE.MeshStandardMaterial({ color: 0x000000, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: o.lakas ?? 1.05, roughness: .3 }));
  const p = own(mesh(new THREE.PlaneGeometry(w, h), m, false, false)); const g = cv.getContext('2d');
  p.userData.draw = fn => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); fn(g, cv.width, cv.height); tex.needsUpdate = true; };
  p.userData.draw(draw ?? EKRAN.itim);
  return p;
}
const rr = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
// ready-made pictures for screens: desktop, laro (a game), chat, itim (off); each is (g, W, H) => …
export const EKRAN = {
  itim: (g, W, H) => { g.fillStyle = '#0c0d10'; g.fillRect(0, 0, W, H); const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); },
  desktop: (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2f7fd8'); gr.addColorStop(1, '#7fd0e8'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffe28a'; g.beginPath(); g.arc(W * .8, H * .25, H * .08, 0, 7); g.fill();
    g.fillStyle = '#2f9a5a'; g.beginPath(); g.moveTo(0, H * .75); g.quadraticCurveTo(W * .3, H * .5, W * .6, H * .72); g.quadraticCurveTo(W * .8, H * .6, W, H * .7); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    for (let i = 0; i < 4; i++) rr(g, 12, 12 + i * H * .13, H * .08, H * .08, 6, ['#f2c230', '#e85a5a', '#5ad1a0', '#ffffff'][i]);
    rr(g, W * .2, H * .12, W * .5, H * .55, 8, '#ffffff'); g.fillStyle = '#2a5db0'; g.fillRect(W * .2, H * .12, W * .5, H * .07);
    g.fillStyle = '#c8ccd4'; for (let i = 0; i < 6; i++) g.fillRect(W * .23, H * (.25 + i * .06), W * (.25 + (i * 37 % 20) / 100), H * .025);
    g.fillStyle = 'rgba(20,24,30,.85)'; g.fillRect(0, H * .92, W, H * .08); for (let i = 0; i < 6; i++) rr(g, 10 + i * H * .07, H * .935, H * .05, H * .05, 4, ['#5aa0ff', '#f2c230', '#e85a5a', '#5ad1a0', '#c08aff', '#ffffff'][i]);
  },
  laro: (g, W, H) => {
    g.fillStyle = '#6ec6ff'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffffff'; for (const [x, y] of [[.15, .18], [.6, .12], [.85, .25]]) { g.beginPath(); g.ellipse(W * x, H * y, W * .08, H * .05, 0, 0, 7); g.fill(); }
    g.fillStyle = '#4caf50'; g.fillRect(0, H * .78, W, H * .22); g.fillStyle = '#8d5a2b'; g.fillRect(0, H * .84, W, H * .16);
    for (const [x, y] of [[.3, .55], [.34, .55], [.38, .55], [.62, .45]]) { g.fillStyle = '#c8682a'; g.fillRect(W * x, H * y, W * .04, W * .04); g.strokeStyle = '#5a2a10'; g.strokeRect(W * x, H * y, W * .04, W * .04); }
    g.fillStyle = '#e53935'; g.fillRect(W * .15, H * .62, W * .05, H * .1); g.fillStyle = '#ffd2a0'; g.fillRect(W * .155, H * .55, W * .04, H * .07); g.fillStyle = '#1e3a8a'; g.fillRect(W * .15, H * .72, W * .05, H * .06);
    g.fillStyle = '#ffffff'; g.font = `900 ${H * .08}px Cap, sans-serif`; g.fillText('SCORE 01200', W * .05, H * .1);
  },
  chat: (g, W, H) => {
    g.fillStyle = '#f2f3f5'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a7cf6'; g.fillRect(0, 0, W, H * .12);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(H * .06, H * .06, H * .035, 0, 7); g.fill(); g.font = `800 ${H * .05}px Cap, sans-serif`; g.fillText('Nanay', H * .12, H * .08);
    [[0, .55, '#ffffff'], [1, .4, '#2a7cf6'], [0, .35, '#ffffff'], [1, .6, '#2a7cf6'], [0, .45, '#ffffff']].forEach(([me, w, c], i) => { const y = H * (.17 + i * .15); rr(g, me ? W * (.95 - w) : W * .05, y, W * w, H * .1, H * .05, c); g.fillStyle = me ? 'rgba(255,255,255,.7)' : '#c8ccd4'; g.fillRect(me ? W * (.98 - w) : W * .08, y + H * .04, W * w * .7, H * .02); });
  },
};

// kalan({ mesa, tangke, kulay, kulayTangke, sindi }): a two-burner gas stove on a wooden table (mesa: false for the
// stove alone, origin at its feet) with an LPG tank on the floor beside it and a hose. sindi: [k0, k1] or one k for
// both (default [1, 0]). userData.apoy(i, k) turns burner i on (k 0..1), userData.update(t) flickers the blue flames,
// userData.burner[i] the spot on its grate where a pot goes (local), userData.tangke the tank group.
export function kalan(o = {}) {
  const G = new THREE.Group(); const tbl = o.mesa !== false, top = tbl ? .78 : 0;
  if (tbl) {
    const w = M.kahoy(); G.add(box(1.05, .04, .56, w, 0, .76, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(box(.05, .74, .05, w, sx * .47, .37, sz * .23));
    G.add(box(.95, .02, .48, w, 0, .2, 0));
  }
  const S = at(new THREE.Group(), tbl ? -.12 : 0, top, 0); G.add(S);
  const body = kulay(o.kulay ?? '#1f2a36', .4);
  S.add(box(.62, .085, .36, body, 0, .0625, 0, { rounded: .015 }), box(.64, .012, .38, M.asero(), 0, .11, 0, { rounded: .004 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.add(at(mesh(new THREE.CylinderGeometry(.015, .015, .02, 8), M.goma()), sx * .27, .01, sz * .15));
  G.userData.burner = []; const flames = [];
  for (const x of [-.16, .16]) {
    S.add(at(mesh(new THREE.CylinderGeometry(.075, .07, .008, 24), M.itim()), x, .12, 0));
    S.add(at(mesh(new THREE.CylinderGeometry(.045, .048, .018, 20), M.bakal()), x, .128, 0));
    S.add(at(mesh(new THREE.TorusGeometry(.088, .006, 5, 24), M.bakal()), x, .145, 0, PI / 2));
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; S.add(at(box(.075, .012, .012, M.bakal()), x + Math.cos(a) * .062, .145, Math.sin(a) * .062, 0, -a)); }
    const fm = own(new THREE.SpriteMaterial({ map: TG.apoy(), color: 0x4f9dff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const F = at(new THREE.Group(), x, .136, 0); S.add(F); F.userData.noInk = true; const tongues = [];
    for (let k = 0; k < 12; k++) { const sp = own(new THREE.Sprite(fm)); sp.center.set(.5, .05); const a = k / 12 * TAU; sp.position.set(Math.cos(a) * .05, 0, Math.sin(a) * .05); F.add(sp); tongues.push(sp); }
    const gl = glowSprite(0x4f8fff, .22, .5); own(gl); gl.position.y = .01; F.add(gl);
    flames.push({ F, fm, gl, tongues, k: 0 });
    G.userData.burner.push(V(S.position.x + x, top + .152, 0));
    S.add(at(mesh(new THREE.CylinderGeometry(.022, .024, .025, 16), M.puti()), x, .06, .19, PI / 2));
    S.add(box(.006, .03, .006, M.itim(), x, .06, .204));
  }
  S.add(box(.2, .03, .005, M.asero(), 0, .06, .181));
  G.userData.apoy = (i, k = 1) => { const f = flames[i]; f.k = k; f.F.visible = k > .01; };
  G.userData.update = (t) => flames.forEach((f, i) => { f.fm.opacity = f.k; f.gl.material.opacity = .5 * f.k; f.tongues.forEach((sp, j) => { const q = 1 + .25 * Math.sin(t * 23 + j * 1.9 + i) + .1 * Math.sin(t * 41 + j); sp.scale.set(.024, .06 * q * (.5 + .5 * f.k), 1); }); });
  const on = o.sindi ?? [1, 0]; [0, 1].forEach(i => G.userData.apoy(i, Array.isArray(on) ? on[i] : on)); G.userData.update(0);
  if (o.tangke ?? tbl) {
    const tc = o.kulayTangke ?? '#2f6fb5', tm = mat('gamit-lpg-' + tc, () => std(tc, { roughness: .35, metalness: .2 }));
    const T0 = at(new THREE.Group(), tbl ? .8 : .5, 0, -.04); G.add(T0);
    T0.add(mesh(lathe([[0, .04], [.13, .04], [.15, .07], [.15, .44], [.138, .5], [.09, .535], [.05, .55], [.03, .56]], 28), tm));
    T0.add(at(mesh(new THREE.CylinderGeometry(.135, .135, .05, 24, 1, true), mat('gamit-lpgPaa', () => std(0x3a3d42, { roughness: .5, side: THREE.DoubleSide }))), 0, .025, 0));
    const lt = ctex('gamit-lpgTatak', 512, 160, (g, w, h) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.font = '900 84px Cap, sans-serif'; g.textAlign = 'center'; g.fillText('LPG', w * .35, 110); g.font = '800 46px Cap, sans-serif'; g.fillStyle = '#1b2a6b'; g.fillText('11 KG', w * .75, 100); });
    T0.add(at(mesh(new THREE.CylinderGeometry(.1515, .1515, .12, 28, 1, true, -PI * .4, PI * .8), mat('gamit-lpgTatak', () => std(0xffffff, { map: lt, roughness: .5 }))), 0, .27, 0));
    T0.add(at(mesh(new THREE.CylinderGeometry(.075, .07, .1, 20, 1, true), mat('gamit-lpgKwelyo-' + tc, () => std(tc, { roughness: .35, metalness: .2, side: THREE.DoubleSide }))), 0, .6, 0));
    T0.add(at(mesh(new THREE.CylinderGeometry(.018, .02, .04, 10), M.ginto()), 0, .58, 0));
    T0.add(box(.07, .045, .055, M.asero(), 0, .62, 0, { rounded: .01 }), at(mesh(new THREE.CylinderGeometry(.022, .022, .02, 12), kulay('#c62828', .4)), 0, .652, 0));
    const sx = S.position.x + .31, tx = T0.position.x;
    G.add(tubo([V(tx - .03, .62, -.04), V(tx - .12, .5, .05), V(tx - .2, .55, .12), V(sx + .1, top - .05, .1), V(sx, top + .06, .05)], .011, kulay('#e07a2a', .6), 30, 6));
    G.userData.tangke = T0;
  }
  return G;
}

// ricecooker({ bukas, kulay, ilaw: 'luto' | 'init' | false, usok }): a rice cooker (0.28 m) with a flower band, its lid
// hinged at the back, a switch and two lights in front; open, it shows the rice. userData.bukas(k), userData.takip,
// userData.ilaw(mode), userData.usok(t, k) the steam (from the vent, or the open pot).
export function ricecooker(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? '#e2577a';
  const tex = ctex('gamit-rc-' + col, 256, 128, (g, w, h) => {
    g.fillStyle = '#f8f6f0'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, h * .33, w, 3); g.fillRect(0, h * .49, w, 3);
    for (let x = 10; x < w; x += 32) { g.fillStyle = '#5aa05a'; g.beginPath(); g.ellipse(x + 9, h * .42, 6, 3, .5, 0, 7); g.fill(); g.fillStyle = col; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.257) * 4, h * .41 + Math.sin(a * 1.257) * 4, 3.4, 0, 7); g.fill(); } g.fillStyle = '#ffd54a'; g.beginPath(); g.arc(x, h * .41, 2, 0, 7); g.fill(); }
  });
  G.add(mesh(lathe([[0, 0], [.12, 0], [.132, .012], [.14, .04], [.14, .165], [.134, .185], [.128, .19]], 32), mat('gamit-rcBody-' + col, () => std(0xffffff, { map: tex, roughness: .35 }))));
  G.add(at(mesh(new THREE.CylinderGeometry(.124, .124, .016, 28), M.bakal()), 0, .008, 0));
  G.add(at(mesh(new THREE.TorusGeometry(.117, .006, 6, 28), M.asero()), 0, .19, 0, PI / 2));
  G.add(at(mesh(new THREE.CircleGeometry(.113, 28), mat('gamit-bigasM', () => std(0xffffff, { map: TG.bigas(), roughness: .9 })), false), 0, .175, 0, -PI / 2));
  for (const sx of [-1, 1]) G.add(box(.03, .018, .05, M.itim(), sx * .148, .15, 0, { rounded: .006 }));
  G.add(box(.075, .05, .02, mat('gamit-rcPanel', () => std(0xd8d8d2, { roughness: .4 })), 0, .075, .136, { rounded: .006 }));
  const lever = box(.018, .028, .016, kulay('#e86a2a', .4), 0, .082, .148, { rounded: .004 }); G.add(lever);
  const leds = ['#ff2a2a', '#ffb02a'].map((c, i) => { const l = at(mesh(new THREE.SphereGeometry(.0055, 8, 6), own(std(0x220000, { emissive: c, emissiveIntensity: 0 })), false), i ? .024 : -.024, .062, .146); G.add(l); return l; });
  const L = at(new THREE.Group(), 0, .19, -.126); G.add(L);
  L.add(at(mesh(lathe([[.133, 0], [.13, .018], [.1, .05], [.05, .066], [0, .07]], 32), mat('gamit-rcTakip', () => std(0xf8f6f0, { roughness: .3 }))), 0, 0, .126));
  L.add(at(mesh(new THREE.CylinderGeometry(.016, .018, .014, 12), M.itim()), 0, .074, .126));
  L.add(at(mesh(new THREE.CircleGeometry(.13, 28), M.asero(), false), 0, .001, .126, PI / 2), at(mesh(new THREE.TorusGeometry(.1, .008, 6, 24), M.itim(), false), 0, .002, .126, PI / 2));
  L.add(box(.07, .018, .03, M.itim(), 0, .02, .255, { rounded: .007 }));
  G.add(tubo([V(0, .03, -.13), V(0, .02, -.25), V(.1, .006, -.35), V(.25, .006, -.4)], .005, M.itim(), 16, 5));
  const steam = usok({ n: 10, laki: .07, taas: .4, bilis: .35, opacity: .35 }); G.add(steam);
  G.userData.takip = L;
  G.userData.bukas = k => { L.rotation.x = -1.45 * clamp(k); steam.position.set(0, k > .3 ? .2 : .265, 0); };
  G.userData.ilaw = mode => { leds[0].material.emissiveIntensity = mode === 'luto' ? 3 : 0; leds[1].material.emissiveIntensity = mode === 'init' ? 3 : 0; lever.position.y = mode === 'luto' ? .072 : .085; };
  G.userData.usok = (t, k = 1) => steam.userData.update(t, k);
  G.userData.bukas(o.bukas ?? 0); G.userData.ilaw(o.ilaw ?? 'luto'); steam.userData.update(.6, o.usok === false ? 0 : 1);
  return G;
}

// radyo({ uri: 'transistor' | 'luma', kulay, bukas, antena }): a portable transistor radio (0.34 m; a speaker grille,
// a tuning dial that glows when on, a handle, a telescopic antenna drawn out 0..1) or 'luma', an old wooden table radio
// with a cloth grille and an arched top. userData.antena (rotation.z tilts it).
export function radyo(o = {}) {
  const G = new THREE.Group(); const on = o.bukas !== false, luma = (o.uri ?? 'transistor') === 'luma';
  const dx = luma ? .62 : .55, dw = luma ? .33 : .4;
  const face = (g, w, h) => {
    g.fillStyle = luma ? '#3a2416' : '#2a2a2e'; g.fillRect(0, 0, w, h);
    if (luma) { g.fillStyle = '#8a6a3a'; g.fillRect(w * .06, h * .1, w * .5, h * .8); g.strokeStyle = 'rgba(60,40,20,.6)'; g.lineWidth = 2; for (let x = w * .06; x < w * .56; x += 5) { g.beginPath(); g.moveTo(x, h * .1); g.lineTo(x, h * .9); g.stroke(); } for (let y = h * .1; y < h * .9; y += 5) { g.beginPath(); g.moveTo(w * .06, y); g.lineTo(w * .56, y); g.stroke(); } g.strokeStyle = '#d8b04a'; g.lineWidth = 6; g.strokeRect(w * .06, h * .1, w * .5, h * .8); }
    else { g.fillStyle = '#9a9ca2'; g.beginPath(); g.arc(w * .27, h * .5, h * .4, 0, 7); g.fill(); g.fillStyle = '#2a2a2e'; for (let x = -10; x <= 10; x++) for (let y = -10; y <= 10; y++) if (x * x + y * y < 90) { g.beginPath(); g.arc(w * .27 + x * h * .036, h * .5 + y * h * .036, h * .011, 0, 7); g.fill(); } }
    g.fillStyle = on ? '#ffd27a' : '#cfc3a0'; g.beginPath(); g.roundRect(w * dx, h * .18, w * dw, h * .34, 8); g.fill();
    g.fillStyle = '#3a2a1a'; g.font = `800 ${h * .07}px Cap, sans-serif`; g.textAlign = 'center';
    ['88', '92', '96', '100', '104'].forEach((n, i) => { const x = w * (dx + dw * (.1 + i * .2)); g.fillRect(x - 1, h * .22, 2, h * .06); g.fillText(n, x, h * .38); });
    ['53', '70', '100', '140'].forEach((n, i) => g.fillText(n, w * (dx + dw * (.15 + i * .23)), h * .48));
    g.fillStyle = '#d42a1a'; g.fillRect(w * (dx + dw * .58), h * .19, 3, h * .32);
    g.fillStyle = '#e8e4da'; g.font = `800 ${h * .08}px Cap, sans-serif`; g.fillText('AM  •  FM', w * (dx + dw / 2), h * .72);
  };
  const k = `gamit-radyo-${luma}-${on}`, tx = ctex(k, 512, 256, face);
  const ex = ctex(k + 'e', 512, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); if (on) { g.fillStyle = '#ffb040'; g.beginPath(); g.roundRect(w * dx, h * .18, w * dw, h * .34, 8); g.fill(); } });
  const fm = mat(k, () => std(0xffffff, { map: tx, roughness: .6, emissive: 0xffffff, emissiveMap: ex, emissiveIntensity: .9 }));
  if (luma) {
    const wd = M.lumaItim();
    G.add(box(.42, .22, .2, wd, 0, .11, 0, { rounded: .02 }));
    const arch = new THREE.CylinderGeometry(.21, .21, .2, 24, 1, false, -PI / 2, PI); arch.rotateX(-PI / 2); arch.scale(1, .45, 1);
    G.add(at(mesh(arch, wd), 0, .22, 0));
    G.add(at(pl(.38, .19, fm), 0, .11, .101));
    for (const x of [-.12, .12]) G.add(at(mesh(new THREE.CylinderGeometry(.022, .024, .025, 16), kulay('#4a2a18', .3)), x, .03, .108, PI / 2));
    G.userData.antena = null; return G;
  }
  const col = o.kulay ?? '#b5302a';
  G.add(box(.34, .2, .09, kulay(col, .35), 0, .1, 0, { rounded: .025 }));
  G.add(at(pl(.3, .15, fm), 0, .1, .0455));
  G.add(at(mesh(new THREE.TorusGeometry(.061, .005, 6, 28), M.chrome()), -.069, .1, .047));
  for (const x of [.08, .13]) G.add(at(mesh(new THREE.CylinderGeometry(.016, .018, .02, 14), M.itim()), x, .205, 0));
  G.add(at(mesh(new THREE.CylinderGeometry(.028, .028, .015, 18), M.chrome()), .175, .12, 0, 0, 0, PI / 2));
  G.add(at(mesh(new THREE.TorusGeometry(.11, .009, 6, 20, PI), M.itim()), 0, .2, -.01));
  const A = at(new THREE.Group(), -.14, .2, -.025, 0, 0, .45); G.add(A);
  const len = .1 + .38 * (o.antena ?? 1); A.add(rod(V(0, 0, 0), V(0, len * .5, 0), .005, M.chrome(), 6), rod(V(0, len * .5, 0), V(0, len, 0), .0035, M.chrome(), 6));
  A.add(at(mesh(new THREE.SphereGeometry(.007, 8, 6), M.chrome()), 0, len, 0));
  G.userData.antena = A;
  return G;
}

// aparador({ bukas, bukasKanan, kulay, salamin }): an old two-door wardrobe (1.0 x 1.9 m) with two drawers below, a
// mirror on its right door (salamin: false for none) and clothes on hangers inside. userData.bukas(left, right = left)
// swings the doors (0 shut .. 1 wide), userData.pinto [left, right] hinges (rotation.y), userData.taguan a spot inside.
export function aparador(o = {}) {
  const G = new THREE.Group(); const W = 1.0, H = 1.9, D = .55;
  const wd = o.kulay ? mat('gamit-apar-' + o.kulay, () => std(o.kulay, { map: T.kahoy(), roughness: .8 })) : M.luma();
  const inner = mat('gamit-aparLoob', () => std(0xd9b58a, { map: T.kahoy(), roughness: .9 }));
  G.add(box(W + .04, .1, D + .02, wd, 0, .05, 0), box(W + .1, .07, D + .08, wd, 0, H - .035, 0), box(.7, .1, .03, wd, 0, H + .05, D / 2 + .02, { rounded: .02 }));
  for (const sx of [-1, 1]) G.add(box(.03, H - .17, D, wd, sx * (W / 2 - .015), .1 + (H - .17) / 2, 0));
  G.add(box(W - .06, H - .17, .02, inner, 0, .1 + (H - .17) / 2, -D / 2 + .01), box(W - .06, .025, D - .02, wd, 0, .56, 0), box(W - .06, .02, D - .04, inner, 0, 1.58, -.01));
  for (const y of [.22, .43]) { G.add(box(W - .08, .19, .03, wd, 0, y, D / 2 - .01, { rounded: .01 })); for (const x of [-.25, .25]) G.add(at(mesh(new THREE.SphereGeometry(.018, 10, 8), M.ginto()), x, y, D / 2 + .015)); }
  G.add(rod(V(-.45, 1.5, -.02), V(.45, 1.5, -.02), .012, M.chrome()));
  const cols = ['#c0504d', '#4f81bd', '#f2e6c8', '#8064a2', '#2f6b4a', '#e0a64d', '#3a3a44'];
  cols.forEach((c, i) => {
    const x = -.38 + i * .125, len = .55 + (i * 37 % 5) * .07;
    G.add(box(.05, len, .42, mat('gamit-damitSabit-' + c, () => std(0xffffff, { map: T.tela(c, i % 3 ? 'guhit' : 'bulaklak'), roughness: .95 })), x, 1.46 - len / 2, -.02, { rounded: .015 }));
    G.add(at(mesh(new THREE.TorusGeometry(.02, .003, 4, 10, PI * 1.4), M.chrome()), x, 1.52, -.02, 0, PI / 2));
  });
  for (let i = 0; i < 2; i++) G.add(box(.4, .06, .35, mat('gamit-tupi-' + cols[i + 3], () => std(0xffffff, { map: T.tela(cols[i + 3], 'guhit'), roughness: .95 })), -.2 + i * .4, 1.625, 0, { rounded: .02 }));
  const dh = H - .17 - .47, dy = .58 + dh / 2, dw = W / 2 - .025, doors = [];
  for (const sx of [-1, 1]) {
    const hg = at(new THREE.Group(), sx * (W / 2 - .005), 0, D / 2); G.add(hg);
    const P = at(new THREE.Group(), -sx * dw / 2, 0, 0); hg.add(P);
    P.add(box(dw, dh, .03, wd, 0, dy, .015, { rounded: .008 }));
    if (sx > 0 && o.salamin !== false) P.add(at(pl(dw - .14, dh - .3, mat('gamit-salaminM', () => std(0xffffff, { map: TG.salamin(), roughness: .05, metalness: .3 }))), 0, dy, .032));
    else P.add(box(dw - .12, dh * .42, .012, wd, 0, dy + dh * .22, .034, { rounded: .01 }), box(dw - .12, dh * .42, .012, wd, 0, dy - dh * .24, .034, { rounded: .01 }));
    P.add(at(mesh(new THREE.SphereGeometry(.02, 10, 8), M.ginto()), -sx * (dw / 2 - .05), dy, .045));
    doors.push(hg);
  }
  G.userData.pinto = doors; G.userData.taguan = V(0, .58, 0);
  G.userData.bukas = (kl, kr = kl) => { doors[0].rotation.y = -1.9 * clamp(kl); doors[1].rotation.y = 1.9 * clamp(kr); };
  G.userData.bukas(o.bukas ?? 0, o.bukasKanan ?? o.bukas ?? 0);
  return G;
}

// tokador({ kulay, silya, kulaySilya }): a vanity (0.9 m) with three drawers, a tall arched mirror and little things on
// top (powder, perfume, a comb, a framed photo) and a padded stool in front (silya: false for none). userData.upuan:
// the stool's seat, userData.salamin: the mirror's centre (local).
export function tokador(o = {}) {
  const G = new THREE.Group(); const W = .9, H = .74, D = .42;
  const wd = o.kulay ? mat('gamit-tok-' + o.kulay, () => std(o.kulay, { map: T.kahoy(), roughness: .8 })) : M.luma();
  G.add(box(W, H - .06, D, wd, 0, .06 + (H - .06) / 2, 0, { rounded: .01 }), box(W + .04, .03, D + .03, wd, 0, H + .015, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(box(.05, .06, .05, wd, sx * (W / 2 - .04), .03, sz * (D / 2 - .04)));
  for (let i = 0; i < 3; i++) { const y = .17 + i * .2; G.add(box(W - .08, .17, .02, wd, 0, y, D / 2 + .005, { rounded: .008 })); for (const x of [-.18, .18]) G.add(at(mesh(new THREE.SphereGeometry(.016, 10, 8), M.ginto()), x, y, D / 2 + .022)); }
  const mw = .58, mh = .78, my = H + .1, sh = new THREE.Shape();
  sh.moveTo(-mw / 2, 0); sh.lineTo(mw / 2, 0); sh.lineTo(mw / 2, mh - mw / 2); sh.absarc(0, mh - mw / 2, mw / 2, 0, PI, false); sh.lineTo(-mw / 2, 0);
  const iw = mw - .08, hole = new THREE.Path(); hole.moveTo(-iw / 2, .04); hole.lineTo(iw / 2, .04); hole.lineTo(iw / 2, mh - mw / 2); hole.absarc(0, mh - mw / 2, iw / 2, 0, PI, false); hole.lineTo(-iw / 2, .04); sh.holes.push(hole);
  G.add(at(mesh(new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 2, curveSegments: 20 }), wd), 0, my, -D / 2 + .04));
  const gs = new THREE.ShapeGeometry(new THREE.Shape(hole.getPoints(24)));
  const pos = gs.attributes.position, uv = gs.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / iw + .5, pos.getY(i) / mh);
  G.add(at(mesh(gs, mat('gamit-salaminM', () => std(0xffffff, { map: TG.salamin(), roughness: .05, metalness: .3 })), false), 0, my, -D / 2 + .055));
  for (const sx of [-1, 1]) G.add(box(.04, .2, .04, wd, sx * (mw / 2 - .02), H + .1, -D / 2 + .05));
  G.add(at(mesh(new THREE.CylinderGeometry(.045, .045, .03, 20), kulay('#f3b6c8', .4)), -.28, H + .045, .05));
  G.add(box(.045, .08, .03, mat('gamit-pabango', () => std(0xf2b8d0, { roughness: .1, metalness: .1, transparent: true, opacity: .8 })), .22, H + .07, .02, { rounded: .01 }), at(mesh(new THREE.SphereGeometry(.014, 10, 8), M.ginto()), .22, H + .118, .02));
  G.add(box(.035, .06, .035, mat('gamit-pabango2', () => std(0xa8d8f0, { roughness: .1, transparent: true, opacity: .8 })), .3, H + .06, .06, { rounded: .01 }));
  G.add(box(.15, .008, .035, kulay('#3a2418', .5), -.08, H + .034, .1));
  const ph = at(new THREE.Group(), -.33, H + .1, -.1, -.15); G.add(ph);
  ph.add(box(.11, .14, .015, wd, 0, 0, 0));
  const ft = ctex('gamit-fotoTok', 128, 160, (g, W2, H2) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, W2, H2); g.fillStyle = '#8fb7d8'; g.fillRect(8, 8, W2 - 16, H2 - 16); g.fillStyle = '#4a3a2a'; for (const x of [.35, .65]) { g.beginPath(); g.arc(W2 * x, H2 * .45, 14, 0, 7); g.fill(); g.fillRect(W2 * x - 18, H2 * .58, 36, H2 * .4); } });
  ph.add(at(pl(.085, .11, mat('gamit-fotoTokM', () => std(0xffffff, { map: ft }))), 0, 0, .009));
  if (o.silya !== false) {
    const st = at(new THREE.Group(), 0, 0, D / 2 + .38); G.add(st);
    st.add(at(mesh(new THREE.CylinderGeometry(.17, .16, .08, 24), kulay(o.kulaySilya ?? '#d86a8a', .8)), 0, .44, 0));
    st.add(at(mesh(new THREE.CylinderGeometry(.165, .165, .03, 24), wd), 0, .39, 0));
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; st.add(rod(V(Math.cos(a) * .12, .38, Math.sin(a) * .12), V(Math.cos(a) * .15, 0, Math.sin(a) * .15), .016, wd)); }
    G.userData.upuan = V(0, .48, D / 2 + .38);
  }
  G.userData.salamin = V(0, my + mh / 2, -D / 2 + .06);
  return G;
}

// computer({ bukas, ekran, kulaySilya, kulayLED, ikotSilya }): a desk (1.1 m) with a monitor, keyboard, mouse and mug, a
// tower with a coloured light strip, and an office chair pulled up in front (+Z, facing the desk). ekran: an EKRAN name
// ('desktop', 'laro', 'chat', 'itim') or (g, W, H) => …; userData.draw(fn) repaints the screen; userData.ilaw: the
// screen's glow on the user's face; userData.upuan: the chair's seat; userData.silya: the chair group (turn it).
export function computer(o = {}) {
  const G = new THREE.Group(); const on = o.bukas !== false;
  const wd = mat('gamit-mesaPC', () => std(0xd9c3a0, { map: T.kahoy(), roughness: .6 }));
  G.add(box(1.1, .03, .6, wd, 0, .735, 0));
  for (const sx of [-1, 1]) G.add(box(.03, .72, .58, wd, sx * .535, .36, 0));
  G.add(box(1.04, .3, .02, wd, 0, .5, -.27));
  G.add(box(.22, .015, .16, M.itim(), 0, .757, -.12, { rounded: .005 }), box(.045, .2, .03, M.itim(), 0, .85, -.14), box(.58, .36, .03, M.itim(), 0, 1.03, -.11, { rounded: .012 }));
  const scr = at(iskrin(.54, .31, typeof o.ekran === 'function' ? o.ekran : EKRAN[on ? (o.ekran ?? 'desktop') : 'itim']), 0, 1.035, -.094); G.add(scr);
  G.userData.draw = scr.userData.draw; G.userData.screen = scr;
  const kt = ctex('gamit-keyboard', 512, 160, (g, w, h) => { g.fillStyle = '#1e1f24'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4c54'; for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) { if (r === 4 && c > 3 && c < 11) continue; g.fillRect(8 + c * 33.5, 8 + r * 30, 28, 24); } g.fillRect(8 + 4 * 33.5, 8 + 4 * 30, 7 * 33.5 - 6, 24); });
  G.add(box(.44, .02, .15, M.itim(), 0, .76, .1, { rounded: .006 }), at(pl(.42, .13, mat('gamit-keyboardM', () => std(0xffffff, { map: kt, roughness: .6 }))), 0, .7705, .1, -PI / 2));
  G.add(box(.24, .004, .2, kulay('#2a2c34', .9), .36, .752, .1), box(.06, .03, .1, M.itim(), .36, .768, .1, { rounded: .015 }));
  G.add(at(mesh(new THREE.CylinderGeometry(.04, .036, .1, 16), kulay('#e8e2d2', .4)), -.38, .8, .05));
  G.add(at(mesh(new THREE.TorusGeometry(.028, .007, 6, 12, PI), kulay('#e8e2d2', .4)), -.42, .8, .05, 0, 0, PI / 2));
  G.add(box(.2, .44, .44, M.itim(), .36, .22, -.04, { rounded: .015 }));
  G.add(own(box(.006, .36, .01, own(std(0x000000, { emissive: o.kulayLED ?? 0x7a5aff, emissiveIntensity: on ? 2.5 : 0 })), .25, .22, .18, { cast: false })));
  G.add(at(mesh(new THREE.SphereGeometry(.006, 6, 5), own(std(0x000000, { emissive: 0x3aff6a, emissiveIntensity: on ? 3 : 0 }))), .36, .4, .18));
  const C = at(new THREE.Group(), -.05, 0, .62, 0, o.ikotSilya ?? .2); G.add(C);
  const cc = kulay(o.kulaySilya ?? '#2a2c34', .7);
  C.add(box(.5, .08, .48, cc, 0, .49, 0, { rounded: .03 }), box(.46, .62, .07, cc, 0, .9, .27, { rounded: .03 }), box(.06, .25, .05, M.itim(), 0, .6, .25));
  for (const sx of [-1, 1]) C.add(box(.05, .03, .26, M.itim(), sx * .27, .67, .02, { rounded: .01 }), box(.03, .14, .03, M.itim(), sx * .27, .6, .05));
  C.add(at(mesh(new THREE.CylinderGeometry(.025, .03, .35, 10), M.chrome()), 0, .27, 0));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; C.add(rod(V(0, .1, 0), V(Math.cos(a) * .3, .06, Math.sin(a) * .3), .018, M.itim(), 6)); C.add(at(mesh(new THREE.SphereGeometry(.028, 8, 6), M.itim()), Math.cos(a) * .3, .028, Math.sin(a) * .3)); }
  G.userData.silya = C; G.userData.upuan = V(-.05, .53, .62);
  const l = new THREE.PointLight(0x9cc8ff, on ? (o.lakas ?? 1.2) : 0, 3, 1.6); l.position.set(0, 1.05, .35); G.add(l); G.userData.ilaw = l;
  return G;
}

// laptop({ bukas, ekran, kulay, lakas }): a laptop (0.34 m) whose lid opens on its hinge (bukas 0 shut .. 1 open,
// default 1); userData.bukas(k), userData.takip (rotation.x), userData.draw(fn) repaints the screen, userData.ilaw.
export function laptop(o = {}) {
  const G = new THREE.Group(); const body = mat('gamit-laptop-' + (o.kulay ?? 'pilak'), () => std(o.kulay ?? 0xb8bcc4, { metalness: .5, roughness: .35 }));
  G.add(box(.34, .018, .24, body, 0, .009, 0, { rounded: .006 }));
  const kt = ctex('gamit-lapKeys', 512, 190, (g, w, h) => { g.fillStyle = '#2a2c32'; g.fillRect(0, 0, w, h); g.fillStyle = '#50535c'; for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) { if (r === 4 && c > 3 && c < 10) continue; g.fillRect(6 + c * 36, 6 + r * 37, 30, 30); } g.fillRect(6 + 4 * 36, 6 + 4 * 37, 6 * 36 - 6, 30); });
  G.add(at(pl(.3, .11, mat('gamit-lapKeysM', () => std(0xffffff, { map: kt, roughness: .6 }))), 0, .0185, -.035, -PI / 2));
  G.add(at(pl(.1, .06, mat('gamit-touchpad', () => std(0x9a9ea6, { metalness: .4, roughness: .4 }))), 0, .0186, .075, -PI / 2));
  const L = at(new THREE.Group(), 0, .018, -.118); G.add(L);
  L.add(box(.34, .01, .236, body, 0, .005, .118, { rounded: .004 }));
  L.add(at(pl(.32, .21, mat('gamit-lapBezel', () => std(0x16171a, { roughness: .4 }))), 0, -.0003, .118, PI / 2));
  const scr = at(iskrin(.3, .19, typeof o.ekran === 'function' ? o.ekran : EKRAN[o.ekran ?? 'chat']), 0, -.0008, .122, PI / 2); L.add(scr);
  const l = new THREE.PointLight(0x9cc8ff, 0, 2, 1.6); l.position.set(0, .18, .25); G.add(l);
  G.userData.takip = L; G.userData.draw = scr.userData.draw; G.userData.ilaw = l;
  G.userData.bukas = k => { L.rotation.x = -1.85 * clamp(k); l.intensity = k > .3 ? (o.lakas ?? .6) : 0; };
  G.userData.bukas(o.bukas ?? 1);
  return G;
}

// washing({ bukas, bukasSpin, kulay, ikot }): a twin-tub washing machine (0.78 x 0.9 m): the washer on the left with
// soapy water and clothes, the spinner on the right, timer knobs on a back panel. userData.bukas(kWash, kSpin) lifts
// the lids, userData.takip [wash, spin], userData.ikot(t) swirls the clothes.
export function washing(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? '#7fb8e0';
  const wh = M.puti(), acc = kulay(col, .4);
  G.add(box(.8, .06, .48, kulay('#9aa0a8', .5), 0, .03, 0, { rounded: .01 }), box(.78, .82, .46, wh, 0, .47, 0, { rounded: .03 }));
  G.add(box(.79, .03, .47, acc, 0, .87, 0, { rounded: .01 }), box(.78, .12, .09, acc, 0, .94, -.185, { rounded: .02 }));
  for (const x of [-.28, -.12, .14, .28]) { G.add(at(mesh(new THREE.CylinderGeometry(.026, .028, .022, 16), M.puti()), x, .95, -.13, PI / 2)); G.add(box(.006, .02, .004, M.itim(), x, .962, -.118)); }
  const dt = ctex('gamit-washDecal-' + col, 512, 366, (g, w, h) => {
    g.fillStyle = '#f1f0ea'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.beginPath(); g.moveTo(0, h * .7); g.bezierCurveTo(w * .3, h * .55, w * .6, h * .9, w, h * .7); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; for (const [x, y, r] of [[.2, .45, 18], [.3, .35, 10], [.75, .4, 22], [.85, .3, 12], [.6, .5, 8]]) { g.beginPath(); g.arc(w * x, h * y, r, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = '#2a4f7a'; g.font = '900 44px Cap, sans-serif'; g.textAlign = 'center'; g.fillText('TWIN TUB', w / 2, h * .2); g.font = '800 22px Cap, sans-serif'; g.fillText('WASH  •  SPIN', w / 2, h * .28);
  });
  G.add(at(pl(.7, .5, mat('gamit-washDecalM-' + col, () => std(0xffffff, { map: dt, roughness: .4 }))), 0, .5, .231));
  G.add(at(mesh(new THREE.CircleGeometry(.165, 28), M.itim(), false), -.17, .886, 0, -PI / 2));
  G.add(at(mesh(new THREE.CircleGeometry(.155, 28), mat('gamit-sabon', () => std(0xb5cdd6, { roughness: .15, metalness: .05, transparent: true, opacity: .92 })), false), -.17, .887, 0, -PI / 2));
  const swirl = at(new THREE.Group(), -.17, .888, 0); G.add(swirl);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const c = mesh(new THREE.IcosahedronGeometry(.045, 1), mat('gamit-labadaW-' + i % 3, () => std(['#e8505b', '#4f81bd', '#f9d56e'][i % 3], { roughness: .95, flatShading: true }))); c.scale.set(1.4, .35, .8); c.position.set(Math.cos(a) * .09, 0, Math.sin(a) * .09); c.rotation.y = -a; swirl.add(c); }
  for (let i = 0; i < 14; i++) { const a = i * 2.4, d = .03 + (i % 5) * .025; swirl.add(at(mesh(new THREE.SphereGeometry(.01 + (i % 3) * .006, 8, 6), mat('gamit-bula', () => std(0xffffff, { roughness: .3, emissive: 0x9fb8c8, emissiveIntensity: .25 })), false), Math.cos(a) * d, .008, Math.sin(a) * d)); }
  const sp = ctex('gamit-spinTub', 128, 128, (g, w, h) => { g.fillStyle = '#c4c8cc'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a5e64'; for (let r = 10; r < 64; r += 10) for (let a = 0; a < TAU; a += 10 / r) { g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2, 0, 7); g.fill(); } });
  G.add(at(mesh(new THREE.CircleGeometry(.1, 24), mat('gamit-spinTubM', () => std(0xffffff, { map: sp, metalness: .5, roughness: .35 })), false), .22, .886, .02, -PI / 2));
  const lidM = mat('gamit-takipWash-' + col, () => std(col, { roughness: .2, transparent: true, opacity: .8 }));
  const lids = [[-.17, .4, .38], [.22, .3, .34]].map(([x, w, d]) => { const L = at(new THREE.Group(), x, .89, -.13); G.add(L); L.add(box(w, .02, d, lidM, 0, .01, d / 2 - .02, { rounded: .008 })); L.add(box(.08, .015, .02, M.puti(), 0, .025, d - .03, { rounded: .005 })); return L; });
  G.add(tubo([V(.39, .06, .1), V(.45, .03, .2), V(.5, .01, .35), V(.6, .01, .45)], .012, kulay('#8a8e94', .6), 16, 6));
  G.userData.takip = lids;
  G.userData.bukas = (a, b = 0) => { lids[0].rotation.x = -1.6 * clamp(a); lids[1].rotation.x = -1.6 * clamp(b); };
  G.userData.ikot = t => { swirl.rotation.y = t * 4; };
  G.userData.bukas(o.bukas ?? 0, o.bukasSpin ?? 0); G.userData.ikot(o.ikot ?? 0);
  return G;
}

// sabitan({ uri: 'pader' | 'tayo' }): 'pader' a peg board on a wall (0.9 m; back at z = 0) with a towel, two caps, a bag
// and an umbrella hanging; 'tayo' a standing coat rack (1.75 m) with a jacket, a cap and a bag.
export function sabitan(o = {}) {
  const G = new THREE.Group(); const wd = M.kahoy();
  const tt = ctex('gamit-twalya', 128, 256, (q, w, h) => { q.fillStyle = '#f4f0e6'; q.fillRect(0, 0, w, h); q.fillStyle = '#d84a5a'; q.fillRect(0, h * .78, w, 18); q.fillRect(0, h * .86, w, 8); const r2 = rng(4); for (let i = 0; i < 2000; i++) { q.fillStyle = 'rgba(0,0,0,.05)'; q.fillRect(r2() * w, r2() * h, 2, 2); } });
  const twalya = () => { const g = new THREE.Group(); g.add(box(.24, .42, .025, mat('gamit-twalyaM', () => std(0xffffff, { map: tt, roughness: 1 })), 0, -.21, .02, { rounded: .01 })); return g; };
  const sumbrero = c => { const g = new THREE.Group(); g.add(at(mesh(new THREE.SphereGeometry(.085, 16, 10, 0, TAU, 0, PI / 2), kulay(c, .8)), 0, -.08, .03, PI / 2 - .2)); g.add(at(box(.13, .012, .09, kulay(c, .8), 0, 0, 0, { rounded: .005 }), 0, -.15, .1, .9)); return g; };
  const bag = c => { const g = new THREE.Group(); g.add(box(.26, .28, .08, kulay(c, .7), 0, -.3, .05, { rounded: .02 })); g.add(tubo([V(-.08, -.17, .05), V(-.03, 0, .03), V(.03, 0, .03), V(.08, -.17, .05)], .008, kulay(c, .7), 12, 5)); g.add(box(.2, .1, .005, kulay('#f2e6c8', .8), 0, -.33, .093)); return g; };
  const payongS = () => { const g = new THREE.Group(); g.add(at(mesh(new THREE.TorusGeometry(.035, .009, 6, 14, PI * 1.2), M.itim()), 0, -.03, .04, 0, PI / 2, PI * .9)); g.add(rod(V(0, -.06, .07), V(0, -.68, .07), .008, M.itim())); g.add(at(mesh(new THREE.ConeGeometry(.045, .5, 8), kulay('#2a4f7a', .7)), 0, -.36, .07, PI)); return g; };
  if ((o.uri ?? 'pader') === 'tayo') {
    G.add(rod(V(0, 0, 0), V(0, 1.75, 0), .022, wd));
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; G.add(rod(V(0, .25, 0), V(Math.cos(a) * .3, 0, Math.sin(a) * .3), .018, wd)); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; G.add(rod(V(0, 1.6, 0), V(Math.cos(a) * .17, 1.72, Math.sin(a) * .17), .012, wd)); }
    const jc = kulay('#5a7a3a', .85), J = at(new THREE.Group(), .1, 1.66, .1, 0, .45, 0); G.add(J);
    J.add(box(.36, .56, .09, jc, 0, -.34, 0, { rounded: .035 }), at(mesh(new THREE.SphereGeometry(.09, 12, 8, 0, TAU, 0, PI / 2), jc), 0, -.07, -.01, -.3));
    for (const sx of [-1, 1]) J.add(at(mesh(new THREE.CapsuleGeometry(.045, .42, 4, 10), jc), sx * .2, -.36, -.005, 0, 0, sx * .06));
    J.add(box(.008, .5, .004, kulay('#d8d8d8', .4), 0, -.36, .047, { cast: false }), box(.12, .07, .004, kulay('#3f5a28', .85), .08, -.5, .047, { cast: false }));
    G.add(at(sumbrero('#c62828'), -.15, 1.74, .05, 0, -.6));
    G.add(at(bag('#e0a64d'), -.05, 1.7, -.16, 0, 2.8));
    G.add(at(mesh(new THREE.SphereGeometry(.03, 10, 8), wd), 0, 1.77, 0));
    return G;
  }
  G.add(box(.9, .1, .025, wd, 0, 0, .0125, { rounded: .006 }));
  const items = [twalya(), sumbrero('#2f6b4a'), bag('#c0504d'), payongS(), sumbrero('#e0a64d')];
  items.forEach((it, i) => { const x = -.36 + i * .18; G.add(rod(V(x, 0, .02), V(x, .025, .1), .011, wd, 8)); G.add(at(mesh(new THREE.SphereGeometry(.016, 8, 6), wd), x, .028, .105)); G.add(at(it, x, .01, .04)); });
  return G;
}

// poster({ teksto, kulay, kulay2, larawan: 'bituin' | 'bola' | 'bundok' | 'puso' | 'gitara' | null, lapad, taas }): a
// paper poster (0.5 x 0.7 m) taped to a wall (back at z = 0) with big bold text and a simple graphic, corners curling.
export function poster(o = {}) {
  const t = o.teksto ?? 'MANGARAP\nKA!', bg = o.kulay ?? '#1e3a8a', fg = o.kulay2 ?? '#ffd23a', pic = o.larawan === undefined ? 'bituin' : o.larawan;
  const W = o.lapad ?? .5, H = o.taas ?? .7, key = `gamit-poster-${t}-${bg}-${fg}-${pic}-${W}x${H}`;
  const tex = ctex(key, 512, Math.round(512 * H / W), (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h * .35, 10, w / 2, h * .35, w * .7); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * .36); g.fillStyle = fg; g.strokeStyle = '#111'; g.lineWidth = 8; g.lineJoin = 'round'; const R = w * .26;
    if (pic === 'bituin') { g.beginPath(); for (let i = 0; i <= 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? R * .45 : R; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.stroke(); }
    if (pic === 'bola') { g.fillStyle = '#e0702a'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke(); g.beginPath(); g.arc(-R * 1.25, 0, R * .9, -.8, .8); g.stroke(); g.beginPath(); g.arc(R * 1.25, 0, R * .9, PI - .8, PI + .8); g.stroke(); }
    if (pic === 'bundok') { g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(R * .5, -R * .45, R * .35, 0, 7); g.fill(); g.stroke(); g.fillStyle = fg; g.beginPath(); g.moveTo(-R * 1.4, R * .8); g.lineTo(-R * .3, -R * .6); g.lineTo(R * .3, R * .1); g.lineTo(R * .7, -R * .2); g.lineTo(R * 1.4, R * .8); g.closePath(); g.fill(); g.stroke(); }
    if (pic === 'puso') { g.fillStyle = '#e53950'; g.beginPath(); g.moveTo(0, R * .9); g.bezierCurveTo(-R * 1.5, -R * .1, -R * .6, -R * 1.2, 0, -R * .4); g.bezierCurveTo(R * .6, -R * 1.2, R * 1.5, -R * .1, 0, R * .9); g.fill(); g.stroke(); }
    if (pic === 'gitara') { g.rotate(-.5); g.fillStyle = '#c8823a'; g.beginPath(); g.ellipse(0, R * .45, R * .55, R * .5, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, -R * .1, R * .4, R * .36, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.beginPath(); g.arc(0, R * .2, R * .14, 0, 7); g.fill(); g.fillStyle = '#5a3a1a'; g.fillRect(-R * .07, -R * 1.25, R * .14, R * .9); g.strokeRect(-R * .07, -R * 1.25, R * .14, R * .9); }
    g.restore();
    const lines = t.split('\n'); let sz = Math.min(h * .14, w * .9 / Math.max(...lines.map(l => l.length)) * 1.6);
    g.font = `900 ${sz}px Cap, sans-serif`; const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > w * .9) { sz *= w * .9 / mw; g.font = `900 ${sz}px Cap, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { const y = h * .76 + (i - (lines.length - 1) / 2) * sz * 1.05; g.lineWidth = sz * .16; g.strokeStyle = '#111'; g.strokeText(l, w / 2, y); g.fillStyle = '#ffffff'; g.fillText(l, w / 2, y); });
    const r = rng(t.length); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${r() * .06})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  const G = new THREE.Group();
  const p = mesh(new THREE.PlaneGeometry(W, H, 8, 8), mat(key + 'M', () => std(0xffffff, { map: tex, roughness: .75, side: THREE.DoubleSide })), false, true);
  const pos = p.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / (W / 2), y = pos.getY(i) / (H / 2); const c = Math.max(0, x * x * y * y - .55) * 2.4; pos.setZ(i, .004 + c * .03 * (y < 0 ? 1.3 : .6)); } p.geometry.computeVertexNormals();
  G.add(p);
  const tape = mat('gamit-teyp', () => std(0xefe2b8, { roughness: .6, transparent: true, opacity: .85 }));
  for (const sx of [-1, 1]) G.add(at(box(.07, .025, .002, tape, 0, 0, 0, { cast: false }), sx * (W / 2 - .02), H / 2 - .015, .008, 0, 0, sx * .6));
  return G;
}

// karatulaBahay({ teksto, kulay }): a framed house sign (0.62 x 0.26 m) hung on a wall nail by a string (back at z = 0,
// the nail at the origin, the frame below it): 'GOD BLESS OUR HOME' in script on cream, little flowers in the corners.
export function karatulaBahay(o = {}) {
  const t = o.teksto ?? 'GOD BLESS\nOUR HOME', bg = o.kulay ?? '#f4ead2';
  const G = new THREE.Group(); const W = .62, H = .26, wd = M.lumaItim();
  const F = at(new THREE.Group(), 0, -.16, .02, -.06); G.add(F);
  F.add(box(W, .035, .025, wd, 0, H / 2 - .0175, 0), box(W, .035, .025, wd, 0, -H / 2 + .0175, 0), box(.035, H, .025, wd, -W / 2 + .0175, 0, 0), box(.035, H, .025, wd, W / 2 - .0175, 0, 0));
  const tex = ctex(`gamit-kbahay-${t}-${bg}`, 768, 320, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); grain(g, w, h, 3000, rng(3), .05);
    for (const [x, y] of [[40, 40], [w - 40, 40], [40, h - 40], [w - 40, h - 40]]) { g.fillStyle = '#5aa05a'; for (const a of [.3, 2.4]) { g.beginPath(); g.ellipse(x + Math.cos(a) * 14, y + Math.sin(a) * 10, 12, 5, a, 0, 7); g.fill(); } g.fillStyle = '#d8506a'; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.257) * 8, y + Math.sin(a * 1.257) * 8, 7, 0, 7); g.fill(); } g.fillStyle = '#ffd54a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const lines = t.split('\n'); g.fillStyle = '#5a2a1a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let sz = Math.min(h * .7 / lines.length, w * .78 / Math.max(...lines.map(l => l.length)) * 1.9); g.font = `italic 800 ${sz}px Georgia, serif`;
    const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > w * .8) { sz *= w * .8 / mw; g.font = `italic 800 ${sz}px Georgia, serif`; }
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * sz * 1.1));
  });
  F.add(at(pl(W - .06, H - .06, mat(`gamit-kbahayM-${t}-${bg}`, () => std(0xffffff, { map: tex, roughness: .7 }))), 0, 0, .006));
  G.add(lubid(V(0, 0, .02), V(-W * .38, -.16 + H / 2 - .02, .03), .003, 0, M.itim()), lubid(V(0, 0, .02), V(W * .38, -.16 + H / 2 - .02, .03), .003, 0, M.itim()));
  G.add(at(mesh(new THREE.CylinderGeometry(.004, .004, .03, 6), M.bakal()), 0, 0, .015, PI / 2));
  return G;
}

// alarmClock({ oras, kulay }): a bedside digital clock (0.15 m) with glowing red digits (oras: '6:00'). userData.oras(text)
// shows another time, userData.kurap(t, flash) blinks the colon (and the whole display when flash is true).
export function alarmClock(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? '#1d1d22';
  const sh = new THREE.Shape(); sh.moveTo(-.04, 0); sh.lineTo(.04, 0); sh.lineTo(.03, .075); sh.lineTo(-.035, .07); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: .15, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 2 }); g.rotateY(PI / 2); g.translate(-.075, .006, 0);
  G.add(mesh(g, kulay(col, .35)));
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.6 });
  const scr = own(at(mesh(new THREE.PlaneGeometry(.12, .045), m, false, false), 0, .043, .048, -.07)); G.add(scr);
  const q = cv.getContext('2d'); let txt = o.oras ?? '6:00', colon = true;
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcfgd' };
  const paint = () => {
    q.fillStyle = '#120404'; q.fillRect(0, 0, 256, 96); const digs = txt.replace(':', '').padStart(4, ' '); const W2 = 40, H2 = 70, th = 8, y0 = 13;
    const draw = (d, x0) => { for (const s of 'abcdefg') { q.fillStyle = SEG[d]?.includes(s) ? '#ff2a1a' : 'rgba(255,40,20,.08)'; const R = { a: [x0 + th, y0, W2 - 2 * th, th], d: [x0 + th, y0 + H2 - th, W2 - 2 * th, th], g: [x0 + th, y0 + H2 / 2 - th / 2, W2 - 2 * th, th], f: [x0, y0 + th, th, H2 / 2 - th], b: [x0 + W2 - th, y0 + th, th, H2 / 2 - th], e: [x0, y0 + H2 / 2, th, H2 / 2 - th], c: [x0 + W2 - th, y0 + H2 / 2, th, H2 / 2 - th] }[s]; q.fillRect(...R); } };
    [16, 66, 140, 190].forEach((x, i) => draw(digs[i], x));
    q.fillStyle = colon ? '#ff2a1a' : 'rgba(255,40,20,.08)'; q.fillRect(119, 30, 10, 10); q.fillRect(119, 58, 10, 10); tex.needsUpdate = true;
  };
  paint();
  G.add(at(mesh(new THREE.CylinderGeometry(.012, .012, .008, 12), kulay('#d8d8d8', .4)), .04, .082, 0));
  G.userData.oras = s => { txt = s; paint(); };
  G.userData.kurap = (t, flash = false) => { colon = (t % 1) < .5; m.emissiveIntensity = flash && (t % .5) > .25 ? .1 : 1.6; paint(); };
  return G;
}

// duffel({ kulay, kulay2 }): a sports bag (0.6 m) lying on the floor, two handles over the top, a shoulder strap beside.
export function duffel(o = {}) {
  const G = new THREE.Group(); const c1 = kulay(o.kulay ?? '#1f4fa8', .7), c2 = kulay(o.kulay2 ?? '#f2f2ee', .7);
  const g = new THREE.CapsuleGeometry(.15, .32, 8, 20); g.rotateZ(PI / 2); g.scale(1, .85, .85);
  G.add(at(mesh(g, c1), 0, .13, 0));
  for (const sx of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(.15, 20, 12, 0, TAU, 0, PI / 2), c2); e.scale.set(.86, .3, .86); at(e, sx * .3, .13, 0, 0, 0, -sx * PI / 2); G.add(e); }
  G.add(box(.62, .03, .006, c2, 0, .13, .128, { cast: false }));
  G.add(rod(V(-.2, .255, 0), V(.2, .255, 0), .005, M.itim(), 5));
  for (const sz of [-1, 1]) G.add(tubo([V(-.12, .235, sz * .05), V(-.07, .33, sz * .05), V(.07, .33, sz * .05), V(.12, .235, sz * .05)], .012, c1, 16, 6));
  G.add(tubo([V(-.32, .14, .05), V(-.45, .03, .2), V(-.2, .01, .32), V(.2, .01, .3), V(.36, .14, .06)], .01, M.itim(), 30, 5));
  return G;
}

// cupcake({ kandila, kulay, lakas }): a cupcake (0.09 m) in a pleated paper cup with swirled frosting, sprinkles and one
// candle (kandila: false for none). userData.apoy(t, k) flickers the candle.
export function cupcake(o = {}) {
  const G = new THREE.Group(); const fc = o.kulay ?? '#f6b8cc';
  const cup = new THREE.CylinderGeometry(.034, .026, .04, 24, 1, true); const cp = cup.attributes.position;
  for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getZ(i), cp.getX(i)), f = 1 + .06 * Math.sign(Math.sin(a * 12)); cp.setX(i, cp.getX(i) * f); cp.setZ(i, cp.getZ(i) * f); } cup.computeVertexNormals();
  const pm = mat('gamit-cupPapel', () => std(0x7fc8e8, { roughness: .7, side: THREE.DoubleSide, flatShading: true }));
  G.add(at(mesh(cup, pm), 0, .02, 0), at(mesh(new THREE.CylinderGeometry(.026, .026, .002, 16), pm), 0, .001, 0));
  const fm = mat('gamit-frosting-' + fc, () => std(fc, { roughness: .45 }));
  [[.036, .012, .046], [.028, .011, .062], [.018, .01, .076]].forEach(([R, t, y]) => G.add(at(mesh(new THREE.TorusGeometry(R - t, t, 8, 24), fm), 0, y, 0, PI / 2)));
  G.add(at(mesh(new THREE.ConeGeometry(.012, .02, 12), fm), 0, .088, 0));
  const r = rng(11), cols = [0xe53935, 0xfdd835, 0x43a047, 0x1e88e5, 0xffffff];
  const tiers = [[.036, .012, .046], [.028, .011, .062], [.018, .01, .076]];
  for (let i = 0; i < 18; i++) { const [R, t, y] = tiers[i % 3], a = r() * TAU, f = .25 + r() * 1.1, d = R - t + t * Math.cos(f); G.add(at(mesh(new THREE.CapsuleGeometry(.0018, .006, 2, 4), mat('gamit-sprinkle-' + i % 5, () => std(cols[i % 5], { roughness: .4 })), false), Math.cos(a) * d, y + t * Math.sin(f) + .001, Math.sin(a) * d, r() * 3, r() * 3, r() * 3)); }
  if (o.kandila !== false) {
    const ct = ctex('gamit-kandilaGuhit', 32, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e0457a'; g.lineWidth = 6; for (let y = -32; y < h + 32; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 16); g.stroke(); } });
    G.add(at(mesh(new THREE.CylinderGeometry(.004, .004, .05, 8), mat('gamit-kandilaGuhitM', () => std(0xffffff, { map: ct }))), 0, .115, 0));
    const f = liyab({ laki: .2, lakas: o.lakas ?? .5, abot: 2.5, glow: 1.4 }); f.position.y = .141; G.add(f);
    G.userData.apoy = (t, k = 1) => f.userData.update(t, k);
  } else G.userData.apoy = () => {};
  return G;
}

// pintoGate({ bukas, kulay, lapad, taas, bakod }): a sliding steel gate (lapad 2.6 x taas 1.8 m) between two concrete
// pillars, scroll grille on top, a painted steel sheet below, on wheels in a floor track. The origin is the middle of the
// opening on the ground; the street side faces +Z. bakod: true (default) adds the concrete wall the leaf slides behind
// (to -X) and a stub on the other side. userData.bukas(k) slides it open (0 shut .. 1 open), userData.dahon the leaf.
export function pintoGate(o = {}) {
  const G = new THREE.Group(); const W = o.lapad ?? 2.6, H = o.taas ?? 1.8, col = o.kulay ?? '#2f5d4a';
  const st = mat('gamit-gate-' + col, () => std(col, { metalness: .35, roughness: .5 }));
  const sem = mat('gamit-pader', () => std(0xe9e1d0, { map: T.pintura(), roughness: .9 }));
  const px = W / 2 + .14;
  for (const sx of [-1, 1]) { G.add(box(.26, H + .35, .26, sem, sx * px, (H + .35) / 2, 0, { vSpan: true })); G.add(box(.32, .08, .32, sem, sx * px, H + .39, 0)); }
  if (o.bakod !== false) {
    G.add(box(W + .3, H + .1, .16, sem, -px - .13 - (W + .3) / 2, (H + .1) / 2, 0, { vSpan: true }), box(W + .36, .06, .22, sem, -px - .13 - (W + .3) / 2, H + .13, 0));
    G.add(box(.8, H + .1, .16, sem, px + .13 + .4, (H + .1) / 2, 0, { vSpan: true }), box(.86, .06, .22, sem, px + .13 + .4, H + .13, 0));
  }
  G.add(box(W * 2 + .6, .02, .08, M.bakal(), -W / 2, .01, -.2));
  const D = at(new THREE.Group(), 0, 0, -.2); G.add(D);
  const fr = .05, y0 = .1;
  D.add(box(W, fr, fr, st, 0, y0, 0), box(W, fr, fr, st, 0, H, 0), box(W, fr * .8, fr * .8, st, 0, H * .62, 0));
  for (const sx of [-1, 1]) D.add(box(fr, H - y0 + fr, fr, st, sx * (W / 2 - fr / 2), (H + y0) / 2, 0));
  for (let x = -W / 2 + .14; x < W / 2 - .1; x += .14) D.add(box(.018, H * .38 - fr, .018, st, x, H * .81, 0));
  const sheetG = uvScale(new THREE.PlaneGeometry(W - fr * 2, H * .62 - y0 - fr), W / .8, 1);
  D.add(at(mesh(sheetG, mat('gamit-gateYero-' + col, () => std(col, { map: T.yero(), metalness: .35, roughness: .55, side: THREE.DoubleSide }))), 0, (H * .62 + y0) / 2, 0));
  const top = new THREE.PlaneGeometry(W - fr * 2, H * .38 - fr); uvScale(top, W / 1.1, (H * .38) / 1.1);
  D.add(at(mesh(top, mat('gamit-gateRehas-' + col, () => std(col, { alphaMap: T.rehas('kulot'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }))), 0, H * .81, 0));
  D.add(box(.04, .16, .05, st, W / 2 - .02, H * .5, .05), box(.12, .05, .05, M.ginto(), W / 2 + .02, H * .5, .02));
  for (const sx of [-1, 1]) { D.add(at(mesh(new THREE.CylinderGeometry(.045, .045, .03, 14), M.bakal()), sx * (W / 2 - .25), .05, 0, 0, 0, PI / 2)); D.add(box(.1, .05, .06, st, sx * (W / 2 - .25), .08, 0)); }
  G.userData.dahon = D;
  G.userData.bukas = k => { D.position.x = -clamp(k) * (W + .1); };
  G.userData.bukas(o.bukas ?? 0);
  return G;
}

// cctv({ kulay }): a bullet CCTV camera on a wall bracket (0.3 m; back at z = 0, the origin on the wall), tilted down,
// a dark lens and a red light. userData.ulo the head (rotation.y pans it, rotation.x tilts), userData.kurap(t) blinks.
export function cctv(o = {}) {
  const G = new THREE.Group(); const w = kulay(o.kulay ?? '#ecebe6', .35);
  G.add(at(mesh(new THREE.CylinderGeometry(.05, .05, .015, 20), w), 0, 0, .0075, PI / 2));
  G.add(rod(V(0, 0, .01), V(0, -.02, .12), .014, w, 10));
  G.add(at(mesh(new THREE.SphereGeometry(.022, 12, 10), w), 0, -.02, .12));
  const U = at(new THREE.Group(), 0, -.02, .12, .35); G.add(U);
  U.add(at(mesh(new THREE.CapsuleGeometry(.04, .14, 6, 16), w), 0, -.035, .1, PI / 2));
  U.add(at(box(.1, .008, .23, w, 0, 0, 0, { rounded: .003 }), 0, .012, .11));
  U.add(at(mesh(new THREE.CylinderGeometry(.034, .034, .012, 20), M.itim()), 0, -.035, .2, PI / 2));
  U.add(at(mesh(new THREE.SphereGeometry(.022, 16, 10, 0, TAU, 0, PI / 2), mat('gamit-lente', () => std(0x0b1622, { metalness: .6, roughness: .08 }))), 0, -.035, .205, PI / 2));
  const led = own(at(mesh(new THREE.SphereGeometry(.005, 8, 6), own(std(0x200000, { emissive: 0xff2020, emissiveIntensity: 3 })), false), .024, -.012, .2));
  U.add(led);
  G.userData.ulo = U;
  G.userData.kurap = t => { led.material.emissiveIntensity = (t % 1.2) < .25 ? 4 : .15; };
  return G;
}

// aircon({ bukas, kulay, laso }): a window-type aircon set in the wall (0.6 x 0.42 m face). The origin is on the wall
// plane at the bottom middle of the unit; the room side faces +Z, the body sticks out the back (-Z, 0.5 m) for outdoor
// shots. laso: true (default) ties two little ribbons to the grille that flutter when on. userData.update(t) swings
// the louvres and the ribbons (when bukas), userData.bukas(on).
export function aircon(o = {}) {
  const G = new THREE.Group(); const c = kulay(o.kulay ?? '#ece6d6', .45), W = .6, H = .42;
  G.add(box(W + .08, H + .08, .04, M.kahoy(), 0, H / 2, .0, { rounded: .005 }));
  G.add(box(W, H, .52, c, 0, H / 2, -.24, { rounded: .02 }));
  G.add(box(W - .04, H - .04, .02, c, 0, H / 2, .035, { rounded: .015 }));
  const gt = ctex('gamit-acGrille', 256, 256, (g, w, h) => { g.fillStyle = '#e4dece'; g.fillRect(0, 0, w, h); g.fillStyle = '#b6ae9c'; for (let y = 6; y < h; y += 12) g.fillRect(6, y, w - 12, 5); });
  G.add(at(pl(W * .62, H * .56, mat('gamit-acGrilleM', () => std(0xffffff, { map: gt, roughness: .7 }))), -.08, H * .36, .046));
  const pn = ctex('gamit-acPanel', 128, 256, (g, w, h) => {
    g.fillStyle = '#d9d2c0'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4a4a'; g.font = '800 15px Cap, sans-serif'; g.textAlign = 'center';
    g.fillText('COOL', w / 2, 30); g.fillText('FAN', w / 2, 130); g.fillStyle = '#2a7cf6'; g.fillRect(w * .2, h * .88, w * .6, 6);
  });
  G.add(at(pl(.12, .3, mat('gamit-acPanelM', () => std(0xffffff, { map: pn, roughness: .6 }))), .22, H * .5, .046));
  for (const y of [H * .62, H * .3]) G.add(at(mesh(new THREE.CylinderGeometry(.03, .032, .025, 18), M.puti()), .22, y, .058, PI / 2), box(.008, .04, .008, M.itim(), .22, y, .072));
  const lv = []; for (let i = 0; i < 4; i++) { const L = at(new THREE.Group(), -.08, H * .7 + i * .025, .05); L.add(box(W * .6, .02, .004, M.puti(), 0, 0, 0, { cast: false })); G.add(L); lv.push(L); }
  G.add(box(W * .64, .012, .02, c, -.08, H * .7 - .02, .05), box(W * .64, .012, .02, c, -.08, H * .7 + .1, .05));
  const lasos = []; if (o.laso !== false) for (const [x, cc] of [[-.22, '#e53950'], [.04, '#2a7cf6']]) { const R = at(new THREE.Group(), x, H * .68, .06); const strip = mesh(new THREE.PlaneGeometry(.026, .22, 1, 6), mat('gamit-laso-' + cc, () => std(cc, { side: THREE.DoubleSide, roughness: .6 })), false); strip.geometry.translate(0, -.11, 0); R.add(strip); G.add(R); lasos.push(R); }
  let on = o.bukas !== false;
  G.userData.bukas = v => { on = v; };
  G.userData.update = t => {
    lv.forEach((L, i) => { L.rotation.x = on ? -.5 + .25 * Math.sin(t * 1.2) : 0; });
    lasos.forEach((R, i) => { R.rotation.x = on ? -.9 - .25 * Math.sin(t * 13 + i * 2) - .15 * Math.sin(t * 29 + i) : 0; R.rotation.z = on ? .1 * Math.sin(t * 7 + i) : 0; });
  };
  G.userData.update(.3);
  return G;
}

// =====================================================================================================================
// STREET AND TOWN
// =====================================================================================================================

// a market umbrella's canopy: n panels in alternating colours, a scalloped valance; radius R, rise h
function payongBubong(R, h, cols, n = 8) {
  const G = new THREE.Group(); const key = `gamit-payong-${cols.join('-')}-${n}`;
  const tex = ctex(key, 512, 64, (g, w) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * w / n, 0, w / n + 1, 64); } });
  const m = mat(key, () => std(0xffffff, { map: tex, roughness: .8, side: THREE.DoubleSide }));
  const geo = grid(n * 6, 8, (u, v) => { const a = u * TAU, rib = Math.abs(Math.sin(u * n * PI)), r = R * v * (1 - .05 * rib); return V(Math.sin(a) * r, h * (1 - v) * (1 + .25 * v) - .05 * rib * v, Math.cos(a) * r); });
  G.add(mesh(geo, m));
  const vt = ctex(key + 'v', 512, 64, (g, w, h2) => { g.clearRect(0, 0, w, h2); for (let i = 0; i < n * 3; i++) { g.fillStyle = cols[Math.floor(i / 3) % cols.length]; g.beginPath(); g.moveTo(i * w / (n * 3), 0); g.lineTo((i + 1) * w / (n * 3), 0); g.lineTo((i + 1) * w / (n * 3), h2 * .45); g.arc((i + .5) * w / (n * 3), h2 * .45, w / (n * 6), 0, PI); g.closePath(); g.fill(); } });
  G.add(at(mesh(new THREE.CylinderGeometry(R, R, .12, n * 6, 1, true), mat(key + 'vM', () => std(0xffffff, { map: vt, alphaTest: .5, side: THREE.DoubleSide, roughness: .8 }))), 0, -.06 + .03, 0));
  for (let i = 0; i < n; i++) { const a = i / n * TAU; G.add(rod(V(0, h * .92, 0), V(Math.sin(a) * R * .98, .01, Math.cos(a) * R * .98), .006, M.asero(), 4)); }
  G.add(at(mesh(new THREE.SphereGeometry(.04, 10, 8), M.asero()), 0, h + .01, 0));
  return G;
}

// payong({ kulay, laki, taas, base: 'gulong' | 'timba' | false, tagilid }): a big market umbrella (laki 2.2 m across)
// on a pole (taas 2.3 m) standing in a cement-filled tyre or pail. kulay: an array of panel colours.
// userData.bubong the canopy (tilt it with rotation.z).
export function payong(o = {}) {
  const G = new THREE.Group(); const R = (o.laki ?? 2.2) / 2, Ht = o.taas ?? 2.3, cols = o.kulay ?? ['#d8312a', '#f4f0e6', '#f2b51c', '#f4f0e6', '#2a78c8', '#f4f0e6'];
  G.add(rod(V(0, 0, 0), V(0, Ht + .05, 0), .022, M.asero(), 10));
  const base = o.base ?? 'gulong';
  if (base === 'gulong') { G.add(at(mesh(new THREE.TorusGeometry(.24, .09, 10, 24), M.goma()), 0, .09, 0, PI / 2), at(mesh(new THREE.CylinderGeometry(.2, .2, .16, 20), M.semento()), 0, .08, 0)); }
  if (base === 'timba') { G.add(mesh(lathe([[0, 0], [.13, 0], [.16, .3], [.15, .3], [.12, .02], [0, .02]], 20), kulay('#2f7fd0', .5)), at(mesh(new THREE.CircleGeometry(.15, 20), M.semento()), 0, .27, 0, -PI / 2)); }
  const B = payongBubong(R, R * .32, cols); B.position.y = Ht - R * .32 + .02; B.rotation.z = o.tagilid ?? 0; G.add(B);
  G.userData.bubong = B;
  return G;
}

// tent({ kulay, kulay2, teksto, lapad }): a 3 x 3 m pop-up canopy tent (for a wake, a fiesta, a vaccination drive):
// four legs, a peaked roof, a printed valance on all four sides (teksto). userData.loob: the middle of the floor.
export function tent(o = {}) {
  const G = new THREE.Group(); const S = o.lapad ?? 3, Hl = 2.1, c = o.kulay ?? '#1f5fa8', c2 = o.kulay2 ?? '#f4f0e6', t = o.teksto ?? 'BARANGAY';
  const leg = mat('gamit-tentPaa', () => std(0xc8ccd0, { metalness: .55, roughness: .35 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { G.add(box(.04, Hl, .04, leg, sx * S / 2, Hl / 2, sz * S / 2)); G.add(box(.16, .01, .16, leg, sx * S / 2, .005, sz * S / 2)); }
  for (let i = 0; i < 4; i++) { const a = i * PI / 2, f = V(Math.sin(a), 0, Math.cos(a)), s2 = V(Math.cos(a), 0, -Math.sin(a)); for (const k of [-1, 1]) G.add(rod(f.clone().multiplyScalar(S / 2).addScaledVector(s2, k * S / 2).setY(Hl - .3), f.clone().multiplyScalar(S / 2).setY(Hl - .02), .012, leg)); }
  const roof = new THREE.ConeGeometry(S / Math.SQRT2 * 1.02, .75, 4, 1, true); roof.rotateY(PI / 4);
  G.add(at(mesh(roof, mat('gamit-tent-' + c, () => std(c, { roughness: .8, side: THREE.DoubleSide }))), 0, Hl + .375, 0));
  const vt = ctex(`gamit-tentVal-${t}-${c}-${c2}`, 1024, 96, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = c2; g.fillRect(0, 4, w, 4); g.font = `900 ${h * .55}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h * .52); g.fillRect(0, h - 8, w, 4); });
  const vm = mat(`gamit-tentValM-${t}-${c}`, () => std(0xffffff, { map: vt, roughness: .8, side: THREE.DoubleSide }));
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; G.add(at(pl(S, .28, vm), Math.sin(a) * S / 2, Hl - .1, Math.cos(a) * S / 2, 0, a)); }
  G.userData.loob = V(0, 0, 0);
  return G;
}

// atm({ teksto, kulay, ekran }): a free-standing ATM (0.8 x 1.75 m) with a lit sign on top, a hooded screen, keypad,
// card slot and cash slot. userData.draw(fn) repaints the screen, userData.pera(k) pushes bills out (0..1),
// userData.tayuan where a user stands (local). (Not .harap: main.js calls userData.harap on everything.)
export function atm(o = {}) {
  const G = new THREE.Group(); const c = o.kulay ?? '#1d4f91', t = o.teksto ?? 'ATM';
  const body = kulay('#d9dde2', .4, { metalness: .3 }), acc = kulay(c, .4);
  G.add(box(.8, 1.45, .7, body, 0, .725, 0, { rounded: .02 }), box(.82, .08, .72, acc, 0, .04, 0));
  G.add(box(.8, .14, .7, acc, 0, 1.52, 0, { rounded: .01 }));
  const st = ctex(`gamit-atmSign-${t}-${c}`, 512, 96, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * .7}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h * .54); g.font = `800 ${h * .25}px Cap, sans-serif`; g.textAlign = 'right'; g.fillText('24 HRS', w - 16, h * .55); });
  G.add(at(pl(.76, .13, mat(`gamit-atmSignM-${t}-${c}`, () => std(0xffffff, { map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .9 }))), 0, 1.52, .351));
  const Hd = at(new THREE.Group(), 0, 1.15, .36, -.25); G.add(Hd);
  Hd.add(box(.66, .5, .1, body, 0, 0, 0), box(.56, .4, .01, M.itim(), 0, 0, .055));
  Hd.add(box(.66, .04, .14, body, 0, .27, .1), box(.04, .5, .14, body, -.33, 0, .1), box(.04, .5, .14, body, .33, 0, .1));
  const scr = iskrin(.5, .34, typeof o.ekran === 'function' ? o.ekran : (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a6fd0'); gr.addColorStop(1, '#123a7a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `900 ${h * .11}px Cap, sans-serif`; g.textAlign = 'center'; g.fillText('WELCOME', w / 2, h * .25); g.font = `700 ${h * .07}px Cap, sans-serif`; g.fillText('Please insert your card', w / 2, h * .4); for (let i = 0; i < 4; i++) { rr(g, i % 2 ? w * .55 : w * .05, h * (.55 + Math.floor(i / 2) * .2), w * .4, h * .14, 8, 'rgba(255,255,255,.9)'); g.fillStyle = '#123a7a'; g.font = `800 ${h * .06}px Cap, sans-serif`; g.fillText(['WITHDRAW', 'BALANCE', 'TRANSFER', 'CANCEL'][i], (i % 2 ? w * .75 : w * .25), h * (.64 + Math.floor(i / 2) * .2)); } });
  scr.position.z = .0605; Hd.add(scr);
  G.userData.draw = scr.userData.draw;
  const sh = at(box(.62, .03, .16, body, 0, 0, 0), 0, .86, .42, .35); G.add(sh);
  const kp = ctex('gamit-atmKeys', 256, 256, (g, w, h) => { g.fillStyle = '#2a2c32'; g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c2 = 0; c2 < 3; c2++) { rr(g, 14 + c2 * 62, 14 + r * 60, 52, 48, 6, '#c8ccd4'); } [['#e53935', 0], ['#fdd835', 1], ['#43a047', 2]].forEach(([cc, i]) => rr(g, 200, 14 + i * 60, 46, 48, 6, cc)); });
  G.add(at(pl(.24, .13, mat('gamit-atmKeysM', () => std(0xffffff, { map: kp, roughness: .5 }))), -.08, .8746, .4262, -PI / 2 + .35));
  const cs = at(new THREE.Group(), .2, .8746, .4262, .35); G.add(cs); cs.add(box(.12, .035, .06, M.itim(), 0, .0175, 0), own(box(.07, .006, .012, own(std(0x003300, { emissive: 0x30ff60, emissiveIntensity: 2.5 })), 0, .036, .0, { cast: false })));
  G.add(box(.3, .04, .05, M.itim(), 0, .72, .36));
  const bills = new THREE.Group(); bills.position.set(0, .72, .33); G.add(bills);
  const bm = mat('gamit-pera', () => std(0xffffff, { map: ctex('gamit-peraT', 128, 64, (g, w, h) => { g.fillStyle = '#9ac39a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a7a4a'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#4a7a4a'; g.beginPath(); g.arc(w * .3, h / 2, 14, 0, 7); g.fill(); g.font = '900 22px Cap, sans-serif'; g.fillText('100', w * .55, h * .65); }), roughness: .8 }));
  for (let i = 0; i < 4; i++) bills.add(at(box(.15, .004, .07, bm, 0, 0, 0, { cast: false }), (i - 1.5) * .01, i * .005, 0, .08));
  G.userData.pera = k => { bills.position.z = .33 + .09 * clamp(k); bills.visible = k > .02; };
  G.userData.pera(o.pera ?? 0);
  G.userData.tayuan = V(0, 0, .75);
  return G;
}

// jeepStop({ teksto, teksto2, kulay }): a road sign on a pole (2.6 m): a jeepney pictogram and 'JEEPNEY STOP', a
// smaller plate under it ('LOADING / UNLOADING'). Both texts are yours to change.
export function jeepStop(o = {}) {
  const G = new THREE.Group(); const t = o.teksto ?? 'JEEPNEY\nSTOP', t2 = o.teksto2 ?? 'LOADING / UNLOADING', c = o.kulay ?? '#1b5fb4';
  G.add(rod(V(0, 0, -.05), V(0, 2.65, -.05), .03, mat('gamit-posteSign', () => std(0x9aa0a6, { metalness: .5, roughness: .4 })), 10));
  G.add(at(mesh(new THREE.CylinderGeometry(.14, .17, .12, 16), M.semento()), 0, .06, -.05));
  const tx = ctex(`gamit-jstop-${t}-${c}`, 512, 640, (g, w, h) => {
    rr(g, 0, 0, w, h, 30, '#ffffff'); rr(g, 14, 14, w - 28, h - 28, 22, c);
    g.save(); g.translate(w / 2, h * .32); g.fillStyle = '#fff';
    rr(g, -170, -70, 340, 120, 20, '#fff'); g.fillStyle = c; g.fillRect(-150, -50, 80, 50); g.fillRect(-55, -50, 80, 50); g.fillRect(40, -50, 80, 50);
    g.fillStyle = '#fff'; g.fillRect(-190, -95, 380, 22); g.fillRect(-120, -125, 60, 30);
    for (const x of [-100, 110]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 60, 42, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, 60, 18, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const ls = t.split('\n'); let sz = Math.min(110, w * .85 / Math.max(...ls.map(l => l.length)) * 1.7); g.font = `900 ${sz}px Cap, sans-serif`; const mw = Math.max(...ls.map(l => g.measureText(l).width)); if (mw > w * .86) { sz *= w * .86 / mw; g.font = `900 ${sz}px Cap, sans-serif`; }
    ls.forEach((l, i) => g.fillText(l, w / 2, h * .72 + (i - (ls.length - 1) / 2) * sz * 1.02));
  });
  G.add(box(.62, .78, .02, mat('gamit-signLikod', () => std(0xb8bcc0, { metalness: .5, roughness: .4 })), 0, 2.2, -.01));
  G.add(at(pl(.62, .78, mat(`gamit-jstopM-${t}-${c}`, () => std(0xffffff, { map: tx, roughness: .5 }))), 0, 2.2, .001));
  if (t2) {
    const tx2 = ctex(`gamit-jstop2-${t2}`, 512, 128, (g, w, h) => { rr(g, 0, 0, w, h, 16, '#ffffff'); rr(g, 8, 8, w - 16, h - 16, 10, '#f2c230'); g.fillStyle = '#1d1d21'; g.textAlign = 'center'; g.textBaseline = 'middle'; let sz = Math.min(h * .5, w * .9 / t2.length * 1.8); g.font = `900 ${sz}px Cap, sans-serif`; const mw = g.measureText(t2).width; if (mw > w * .88) { sz *= w * .88 / mw; g.font = `900 ${sz}px Cap, sans-serif`; } g.fillText(t2, w / 2, h * .54); });
    G.add(box(.62, .155, .02, mat('gamit-signLikod', () => std(0xb8bcc0)), 0, 1.69, -.01), at(pl(.62, .155, mat(`gamit-jstop2M-${t2}`, () => std(0xffffff, { map: tx2, roughness: .5 }))), 0, 1.69, .001));
  }
  for (const y of [2.45, 1.95, 1.69]) G.add(box(.08, .04, .05, M.bakal(), 0, y, -.03));
  return G;
}

// waitingShed({ teksto, handog, kulay, lapad }): a roadside concrete waiting shed (3 x 1.6 m, 2.7 m tall): four posts,
// a low back wall, a concrete bench along it, a sloped GI roof, a painted fascia ('WAITING SHED') and a small donor
// line (handog). userData.upuan: three seat spots on the bench (local), facing +Z.
export function waitingShed(o = {}) {
  const G = new THREE.Group(); const W = o.lapad ?? 3, D = 1.6, c = o.kulay ?? '#f2e9d8', t = o.teksto ?? 'WAITING SHED', h = o.handog ?? 'PROYEKTO NG BARANGAY';
  const sem = mat('gamit-shed-' + c, () => std(c, { map: T.pintura(), roughness: .9 })), trim = kulay(o.kulay2 ?? '#3f7f5a', .7);
  G.add(box(W + .3, .12, D + .2, M.semento(), 0, .06, 0, { tile: 2 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(box(.2, sz < 0 ? 2.45 : 2.65, .2, sem, sx * (W / 2 - .1), (sz < 0 ? 2.45 : 2.65) / 2 + .12, sz * (D / 2 - .1), { vSpan: true }));
  G.add(box(W - .2, .95, .14, sem, 0, .12 + .475, -D / 2 + .07, { vSpan: true }), box(W - .1, .08, .22, trim, 0, 1.11, -D / 2 + .08));
  G.add(box(W - .3, .07, .42, M.semento(), 0, .5, -D / 2 + .36), box(.14, .38, .3, M.semento(), -W / 2 + .5, .31, -D / 2 + .32), box(.14, .38, .3, M.semento(), W / 2 - .5, .31, -D / 2 + .32));
  const roofM = mat('gamit-shedYero', () => std(0x6f8f9c, { map: T.yero(), metalness: .35, roughness: .55, side: THREE.DoubleSide }));
  const rg = new THREE.PlaneGeometry(W + .5, D + .6); const ru = rg.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getY(i), ru.getX(i) * (W + .5) / .7);
  const roof = mesh(rg, roofM); roof.rotation.x = -PI / 2 - Math.atan2(.2, D); roof.position.set(0, 2.7, 0); G.add(roof);
  const ft = ctex(`gamit-shedFascia-${t}-${h}`, 1024, 160, (g, w, hh) => { g.fillStyle = '#3f7f5a'; g.fillRect(0, 0, w, hh); g.fillStyle = '#f4efe2'; g.fillRect(0, 8, w, 4); g.fillRect(0, hh - 12, w, 4); sulatKamay(g, t, w, hh * .72, { ink: '#fff6d8', seed: 5, patak: 0 }); g.font = `800 ${hh * .14}px Cap, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#ffe08a'; g.fillText(h, w / 2, hh * .84); });
  G.add(box(W + .1, .34, .1, trim, 0, 2.62, D / 2 - .05), at(pl(W + .1, .34, mat(`gamit-shedFasciaM-${t}-${h}`, () => std(0xffffff, { map: ft, roughness: .8 }))), 0, 2.62, D / 2 + .0005));
  G.add(box(W + .1, .2, .1, trim, 0, 2.5, -D / 2 + .05));
  for (const sx of [-1, 1]) G.add(box(.1, .2, D, trim, sx * (W / 2 - .05), 2.56, 0));
  G.userData.upuan = [-.8, 0, .8].map(x => V(x, .54, -D / 2 + .4));
  return G;
}

// karatula({ teksto, kulay, ink, uri: 'poste' | 'pader' | 'tayo', lapad, taas }): a hand-painted plank sign with
// uneven letters and drips. 'poste' nailed to a wooden stake in the ground (1.6 m), 'pader' nailed to a wall (back at
// z = 0, the sign's middle at the origin), 'tayo' an A-frame board standing on the floor. Text: \n breaks lines.
export function karatula(o = {}) {
  const G = new THREE.Group(); const t = o.teksto ?? 'BAWAL\nUMIHI DITO', bg = o.kulay ?? '#f2e2b8', ink = o.ink ?? '#b3261e', uri = o.uri ?? 'poste';
  const W = o.lapad ?? (uri === 'tayo' ? .6 : .9), H = o.taas ?? (uri === 'tayo' ? .75 : W * .5);
  const tex = TG.karatula(t, bg, ink, 1024, Math.round(1024 * H / W), o.seed);
  const face = mat(`gamit-karM-${t}-${bg}-${ink}-${W}x${H}`, () => std(0xffffff, { map: tex, roughness: .9 })), wd = M.luma();
  const board = (parent, y, z, rx = 0) => { const B = at(new THREE.Group(), 0, y, z, rx); B.add(box(W, H, .025, wd, 0, 0, -.0125), at(pl(W - .01, H - .01, face), 0, 0, .0005)); const r = rng(t.length); for (const [x, yy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(at(mesh(new THREE.CylinderGeometry(.006, .006, .004, 8), M.bakal()), x * (W / 2 - .04) + (r() - .5) * .02, yy * (H / 2 - .04), .002, PI / 2)); parent.add(B); return B; };
  if (uri === 'pader') { board(G, 0, .025); return G; }
  if (uri === 'tayo') {
    const a = .2;
    for (const s of [1, -1]) { const B = at(new THREE.Group(), 0, 0, 0, 0, s < 0 ? PI : 0); G.add(B); const P = at(new THREE.Group(), 0, (H + .1) * Math.cos(a), 0, -a); B.add(P); P.add(box(W + .06, H + .1, .03, wd, 0, -(H + .1) / 2, .02)); P.add(at(pl(W - .04, H - .04, face), 0, -(H + .1) / 2, .036)); }
    G.add(rod(V(-W / 2, .35, -.1), V(-W / 2, .35, .1), .006, M.bakal()), rod(V(W / 2, .35, -.1), V(W / 2, .35, .1), .006, M.bakal()));
    return G;
  }
  const r = rng(9); const post = box(.07, 1.6, .06, M.luma(), 0, .8, -.04); post.rotation.z = (r() - .5) * .04; G.add(post);
  G.add(at(mesh(new THREE.ConeGeometry(.2, .06, 8), M.lupa()), 0, .03, -.04));
  const B = board(G, 1.6 - H / 2 - .06, 0); B.rotation.z = (r() - .5) * .06;
  return G;
}

// paskil({ pamagat, pader, papel }): a notice board (1.2 x 0.9 m cork in a wooden frame, a painted header) with papers
// pinned on it. pader: true hangs it on a wall (back at z = 0, origin at its bottom middle); false (default) stands it
// on two posts (origin on the ground). papel: an array of { teksto, kulay } notes, or leave the defaults.
export function paskil(o = {}) {
  const G = new THREE.Group(); const t = o.pamagat ?? 'PAALALA', wall = !!o.pader, W = 1.2, H = .9, y0 = wall ? 0 : 1.0;
  const notes = o.papel ?? [{ teksto: 'NAWAWALANG\nASO', kulay: '#fffdf2', larawan: 'aso' }, { teksto: 'FOR RENT\nROOM', kulay: '#fff4a8' }, { teksto: 'LIGA NG\nBASKETBOL', kulay: '#cfe8ff' }, { teksto: 'BAWAL ANG\nMAGTAPON\nNG BASURA', kulay: '#ffffff' }, { teksto: 'LIBRENG\nBAKUNA', kulay: '#d8f5d0' }, { teksto: 'CURFEW\n10PM', kulay: '#ffd8d8' }];
  const tex = ctex(`gamit-paskil-${t}-${JSON.stringify(notes)}`, 768, 640, (g, w, h) => {
    g.fillStyle = '#b8875a'; g.fillRect(0, 0, w, h); grain(g, w, h, 9000, rng(5), .12); blot(g, w, h, 20, rng(6), 'rgba(90,60,30,.12)', 20, 90);
    const slots = [[.04, .03, .3, .36, -.04], [.37, .05, .28, .28, .03], [.68, .03, .29, .4, -.02], [.05, .5, .3, .44, .05], [.39, .4, .26, .3, -.06], [.68, .52, .28, .36, .04]];
    notes.slice(0, 6).forEach((n, i) => {
      const [x, y, nw, nh, rot] = slots[i]; g.save(); g.translate(w * (x + nw / 2), h * (y + nh / 2)); g.rotate(rot);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-w * nw / 2 + 5, -h * nh / 2 + 6, w * nw, h * nh); g.fillStyle = n.kulay ?? '#fff'; g.fillRect(-w * nw / 2, -h * nh / 2, w * nw, h * nh);
      let ty = -h * nh * .25;
      if (n.larawan === 'aso') { g.fillStyle = '#c8a070'; g.beginPath(); g.ellipse(0, -h * nh * .18, w * nw * .22, h * nh * .14, 0, 0, 7); g.fill(); g.fillStyle = '#8a5a30'; g.beginPath(); g.ellipse(-w * nw * .2, -h * nh * .28, 12, 22, .4, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * nw * .2, -h * nh * .28, 12, 22, -.4, 0, 7); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(-12, -h * nh * .2, 5, 0, 7); g.arc(12, -h * nh * .2, 5, 0, 7); g.fill(); ty = h * nh * .1; }
      g.fillStyle = '#1d1d21'; g.textAlign = 'center'; g.textBaseline = 'middle'; const ls = n.teksto.split('\n'); let sz = Math.min(h * nh * .2, w * nw * .85 / Math.max(...ls.map(l => l.length)) * 1.7); g.font = `900 ${sz}px Cap, sans-serif`;
      ls.forEach((l, j) => g.fillText(l, 0, ty + j * sz * 1.1)); g.fillStyle = '#9a9ca4'; for (let k = 0; k < 3; k++) g.fillRect(-w * nw * .35, ty + (ls.length + k * .7) * sz * 1.1 - sz * .3, w * nw * .7 * (1 - k * .2), 4);
      g.fillStyle = ['#e53935', '#1e88e5', '#fdd835', '#43a047'][i % 4]; g.beginPath(); g.arc(0, -h * nh / 2 + 10, 9, 0, 7); g.fill(); g.restore();
    });
  });
  const wd = M.luma();
  if (!wall) for (const sx of [-1, 1]) { G.add(box(.08, y0 + H + .25, .08, wd, sx * (W / 2 + .02), (y0 + H + .25) / 2, -.04)); }
  G.add(box(W + .1, H + .1, .04, wd, 0, y0 + H / 2, -.02), at(pl(W, H, mat(`gamit-paskilM-${t}-${JSON.stringify(notes)}`, () => std(0xffffff, { map: tex, roughness: .9 }))), 0, y0 + H / 2, .0005));
  const ht = ctex(`gamit-paskilH-${t}`, 768, 128, (g, w, h) => { g.fillStyle = '#2f5d8a'; g.fillRect(0, 0, w, h); sulatKamay(g, t, w, h, { ink: '#fff8e0', seed: 2, patak: 0 }); });
  G.add(box(W + .2, .2, .05, wd, 0, y0 + H + .2, -.02), at(pl(W + .16, .17, mat(`gamit-paskilHM-${t}`, () => std(0xffffff, { map: ht, roughness: .8 }))), 0, y0 + H + .2, .006));
  G.add(at(box(W + .3, .04, .16, wd, 0, 0, 0), 0, y0 + H + .32, .02, .25));
  return G;
}

// kioskLotto({ teksto, teksto2, kulay }): a small street ticket booth (1.4 x 1.1 m, 2.5 m to the top of its sign): a
// painted steel booth with a counter window (a grille with a slot, a shelf), a lit tube inside, a results board on
// the side and a big sign on the roof. Text generic and yours: teksto on the sign, teksto2 under it.
// userData.tindera: where the seller stands inside, behind the window (local); userData.bintana: the window's middle.
export function kioskLotto(o = {}) {
  const G = new THREE.Group(); const W = 1.4, D = 1.1, H = 2.1, c = o.kulay ?? '#f2c230', t = o.teksto ?? 'LOTTO', t2 = o.teksto2 ?? 'TICKETS  •  RESULTS';
  const wall = mat('gamit-kiosk-' + c, () => std(c, { roughness: .6 })), dark = kulay('#2a3c6a', .55), inside = mat('gamit-kioskLoob', () => std(0xf0ece0, { roughness: .9 }));
  const wy = 1.0, wh = .6, ww = .9;
  G.add(box(W, wy, .05, wall, 0, wy / 2, D / 2 - .025), box(W, H - wy - wh, .05, wall, 0, wy + wh + (H - wy - wh) / 2, D / 2 - .025));
  G.add(box((W - ww) / 2, wh, .05, wall, -(W + ww) / 4, wy + wh / 2, D / 2 - .025), box((W - ww) / 2, wh, .05, wall, (W + ww) / 4, wy + wh / 2, D / 2 - .025));
  G.add(box(W, H, .05, wall, 0, H / 2, -D / 2 + .025));
  for (const sx of [-1, 1]) G.add(box(.05, H, D - .1, wall, sx * (W / 2 - .025), H / 2, 0));
  G.add(box(W + .04, .14, D + .04, dark, 0, .07, 0), box(W + .3, .06, D + .4, dark, 0, H + .03, .12));
  G.add(box(W - .1, .02, D - .1, inside, 0, H - .02, 0), box(W - .1, .02, D - .1, mat('gamit-kioskSahig', () => std(0x8a8478)), 0, .15, 0));
  G.add(box(W - .1, H - .2, .01, inside, 0, H / 2 + .05, -D / 2 + .055));
  G.add(box(ww + .1, .04, .3, M.kahoy(), 0, wy, D / 2 + .08), box(ww + .1, .04, .3, M.kahoy(), 0, wy - .02, D / 2 - .2));
  const gr = new THREE.PlaneGeometry(ww, wh * .78); uvScale(gr, ww / .5, wh * .78 / .5);
  G.add(at(mesh(gr, mat('gamit-kioskRehas', () => std(0x3a3d42, { alphaMap: T.rehas('bars'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }))), 0, wy + wh * .61, D / 2 - .01));
  G.add(box(ww, .03, .06, dark, 0, wy + wh * .22, D / 2), box(ww, .04, .06, dark, 0, wy + wh, D / 2));
  const tube = own(box(.6, .03, .03, own(std(0xffffff, { emissive: 0xf4f8ff, emissiveIntensity: 2.2 })), 0, H - .06, .1, { cast: false })); G.add(tube);
  const L = new THREE.PointLight(0xf4f8ff, o.lakas ?? 1.5, 3.5, 1.5); L.position.set(0, H - .25, .1); G.add(L);
  const sg = ctex(`gamit-kioskSign-${t}-${t2}-${c}`, 1024, 300, (g, w, h) => {
    g.fillStyle = '#fbf6e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a3c6a'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
    const balls = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00'];
    balls.forEach((bc, i) => { const x = i < 3 ? 70 + i * 26 : w - 70 - (i - 3) * 26, y = 90 + (i % 2) * 70; g.fillStyle = bc; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); g.fillStyle = '#222'; g.font = '900 20px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String([7, 14, 21, 32, 3, 45][i]), x, y + 1); });
    g.fillStyle = '#c62828'; g.textAlign = 'center'; g.textBaseline = 'middle'; let sz = Math.min(h * .55, w * .6 / t.length * 1.7); g.font = `900 ${sz}px Cap, sans-serif`; const mw = g.measureText(t).width; if (mw > w * .62) { sz *= w * .62 / mw; g.font = `900 ${sz}px Cap, sans-serif`; }
    g.lineWidth = sz * .1; g.strokeStyle = '#2a3c6a'; g.strokeText(t, w / 2, h * .42); g.fillText(t, w / 2, h * .42);
    g.fillStyle = '#2a3c6a'; g.font = `800 ${h * .12}px Cap, sans-serif`; g.fillText(t2, w / 2, h * .8);
  });
  const sm = mat(`gamit-kioskSignM-${t}-${t2}-${c}`, () => std(0xffffff, { map: sg, emissive: 0xffffff, emissiveMap: sg, emissiveIntensity: .25, roughness: .7 }));
  G.add(box(W + .2, .44, .06, dark, 0, H + .3, D / 2 - .05), at(pl(W + .14, .4, sm), 0, H + .3, D / 2 - .0185));
  const rb = ctex('gamit-kioskResult', 384, 512, (g, w, h) => { g.fillStyle = '#1d2a4a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe08a'; g.font = '900 44px Cap, sans-serif'; g.textAlign = 'center'; g.fillText('RESULTS', w / 2, 60); g.font = '800 30px Cap, sans-serif'; const r = rng(7); for (let i = 0; i < 5; i++) { g.fillStyle = '#fff'; g.fillText(Array.from({ length: 6 }, () => String(1 + Math.floor(r() * 45)).padStart(2, '0')).join(' '), w / 2, 130 + i * 70); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(30, 150 + i * 70, w - 60, 2); } });
  G.add(box(.02, .7, .54, dark, W / 2 + .01, 1.35, 0), at(pl(.5, .66, mat('gamit-kioskResultM', () => std(0xffffff, { map: rb, roughness: .6 }))), W / 2 + .0205, 1.35, 0, 0, PI / 2));
  G.userData.tindera = V(0, .15, -.1); G.userData.bintana = V(0, wy + wh / 2, D / 2);
  return G;
}

// hollowBlocks({ n, ayos: 'patong' | 'kalat', seed }): concrete hollow blocks (0.4 x 0.2 x 0.15 m each) — 'patong' a
// neat cross-stacked pile of n (default 30), 'kalat' a few lying around. One instanced mesh, cheap in any number.
export function hollowBlocks(o = {}) {
  const G = new THREE.Group(); const n = o.n ?? 30, r = rng(o.seed ?? 4);
  const sh = new THREE.Shape(); sh.moveTo(-.2, -.075); sh.lineTo(.2, -.075); sh.lineTo(.2, .075); sh.lineTo(-.2, .075); sh.closePath();
  for (const x of [-.1, .1]) { const h = new THREE.Path(); h.moveTo(x - .07, -.045); h.lineTo(x - .07, .045); h.lineTo(x + .07, .045); h.lineTo(x + .07, -.045); h.closePath(); sh.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); g.rotateX(-PI / 2); g.translate(0, 0, 0);
  const pos = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) * 2, pos.getY(i) * 2);
  const m = mat('gamit-chb', () => std(0xa8a49c, { map: T.semento(), roughness: 1 }));
  const list = [];
  if ((o.ayos ?? 'patong') === 'kalat') for (let i = 0; i < n; i++) { const a = r() * TAU, d = .2 + r() * .9, side = r() < .3; list.push([Math.cos(a) * d, side ? .075 : 0, Math.sin(a) * d, side ? PI / 2 : 0, r() * TAU, 0]); }
  else for (let k = 0; k < n; k++) { const L = Math.floor(k / 10), j = k % 10, u = (j % 2 - .5) * .405 + (r() - .5) * .01, v = (Math.floor(j / 2) - 2) * .16 + (r() - .5) * .01; list.push(L % 2 ? [v, L * .2, u, 0, PI / 2, 0] : [u, L * .2, v, 0, 0, 0]); }
  const I = new THREE.InstancedMesh(g, m, list.length); I.castShadow = true; I.receiveShadow = true; const d = new THREE.Object3D();
  list.forEach(([x, y, z, rx, ry, rz], i) => { d.position.set(x, y, z); d.rotation.set(rx, ry + (r() - .5) * .03, rz); d.updateMatrix(); I.setMatrixAt(i, d.matrix); });
  G.add(I);
  return G;
}

// buhangin({ laki, pala, graba }): a pile of sand (laki 1.6 m across) with a shovel stuck in it (pala: false for none);
// graba: true adds a smaller pile of grey gravel beside it. userData.pala the shovel (lift it out, it is a group).
export function buhangin(o = {}) {
  const G = new THREE.Group(); const R = (o.laki ?? 1.6) / 2, r = rng(o.seed ?? 6);
  const pile = (R, H, m, seed) => { const rr2 = rng(seed); const ph = [rr2() * TAU, rr2() * TAU, rr2() * TAU]; const geo = grid(48, 14, (u, v) => { const a = u * TAU, rad = R * v * (1 + .08 * Math.sin(a * 3 + ph[0]) + .05 * Math.sin(a * 5 + ph[1])), hgt = H * Math.pow(Math.max(0, 1 - v * v), 1.1) * (1 + .06 * Math.sin(a * 2 + ph[2])); return V(Math.cos(a) * rad, hgt, -Math.sin(a) * rad); }); return mesh(geo, m); };
  const st = ctex('gamit-buhangin', 256, 256, (g, w, h) => { g.fillStyle = '#d6b882'; g.fillRect(0, 0, w, h); grain(g, w, h, 14000, rng(2), .14); blot(g, w, h, 12, rng(3), 'rgba(150,110,60,.18)', 20, 60); });
  const sm = mat('gamit-buhanginM', () => std(0xffffff, { map: st, roughness: 1 }));
  const p = pile(R, R * .6, sm, o.seed ?? 6); uvScale(p.geometry, 4, 2); G.add(p);
  if (o.graba) { const gt = ctex('gamit-graba', 256, 256, (g, w, h) => { g.fillStyle = '#8f8c86'; g.fillRect(0, 0, w, h); const q = rng(8); for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(30,${4 + q() * 8}%,${35 + q() * 40}%)`; g.beginPath(); g.ellipse(q() * w, q() * h, 2 + q() * 4, 2 + q() * 3, q() * 3, 0, 7); g.fill(); } }); const gp = pile(R * .62, R * .42, mat('gamit-grabaM', () => std(0xffffff, { map: gt, roughness: 1 })), 9); uvScale(gp.geometry, 4, 2); gp.position.set(R * 1.25, 0, -R * .3); G.add(gp); }
  if (o.pala !== false) {
    const P = at(new THREE.Group(), R * .25, R * .5, R * .25, .45, -.5, .25); G.add(P);
    const bs = new THREE.Shape(); bs.moveTo(-.11, 0); bs.lineTo(.11, 0); bs.lineTo(.11, -.2); bs.quadraticCurveTo(.08, -.3, 0, -.33); bs.quadraticCurveTo(-.08, -.3, -.11, -.2); bs.closePath();
    const bg = new THREE.ExtrudeGeometry(bs, { depth: .006, bevelEnabled: false }); const bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setZ(i, bp.getZ(i) - x * x * 1.6); } bg.computeVertexNormals();
    P.add(at(mesh(bg, mat('gamit-palaM', () => std(0x5a5e64, { metalness: .5, roughness: .5, side: THREE.DoubleSide }))), 0, -.0, 0));
    P.add(rod(V(0, -.05, .004), V(0, .08, .004), .024, M.bakal(), 10), rod(V(0, .06, .004), V(0, .9, .004), .021, M.kahoy(), 10));
    P.add(mesh(new THREE.ConeGeometry(.035, .06, 10), M.bakal()).translateY(.93).translateZ(.004));
    for (const sx of [-1, 1]) P.add(rod(V(sx * .03, .94, .004), V(sx * .065, 1.07, .004), .012, M.itim(), 6));
    P.add(rod(V(-.075, 1.07, .004), V(.075, 1.07, .004), .016, M.itim(), 8));
    G.userData.pala = P;
  }
  return G;
}

// fishball({ ilaw, payong, teksto }): a street fishball cart (1.3 m long, counter at 0.9 m) on two bicycle wheels: a
// wok of bubbling oil with balls in it, three sauce jars with ladles, skewers in a cup, a glass case of uncooked balls,
// a little LPG tank under, a painted front, a market umbrella (payong: false for none) and a hanging bulb (ilaw, lit at
// night). userData.update(t) bubbles the oil and bobs the balls; userData.tindero (behind, -Z) and userData.bibili (in
// front, +Z) are where people stand (local); userData.ilaw the bulb's light.
export function fishball(o = {}) {
  const G = new THREE.Group(); const t = o.teksto ?? 'FISHBALL\nKIKIAM • SQUIDBALL', L = 1.3, D = .62, Hc = .9;
  const wd = M.kahoy(), stl = M.asero();
  G.add(box(L, .5, D, wd, 0, .55, 0, { rounded: .01 }), box(L + .06, .04, D + .06, stl, 0, Hc - .02, 0));
  const ft = ctex(`gamit-fishFront-${t}`, 1024, 400, (g, w, h) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.fillRect(0, 0, w, 28); g.fillRect(0, h - 28, w, 28); for (const [x, c] of [[90, '#e8a060'], [150, '#d07038'], [w - 150, '#f0c080'], [w - 90, '#e8a060']]) { g.fillStyle = c; g.beginPath(); g.arc(x, h * .5, 34, 0, 7); g.fill(); g.strokeStyle = '#7a3a10'; g.lineWidth = 4; g.stroke(); } g.fillStyle = '#8a5a2a'; g.fillRect(118, h * .2, 6, h * .6); g.fillRect(w - 122, h * .2, 6, h * .6); g.save(); g.translate(w * .13, h * .1); sulatKamay(g, t, w * .74, h * .8, { ink: '#b3261e', seed: 4, patak: .08, unaMalaki: true }); g.restore(); });
  G.add(at(pl(L - .04, .46, mat(`gamit-fishFrontM-${t}`, () => std(0xffffff, { map: ft, roughness: .8 }))), 0, .55, D / 2 + .001));
  for (const sx of [-1, 1]) G.add(at(mesh(new THREE.TorusGeometry(.28, .025, 8, 28), M.goma()), L / 2 - .28, .305, sx * (D / 2 + .05)));
  for (const sx of [-1, 1]) { const hub = L / 2 - .28; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; G.add(rod(V(hub, .3, sx * (D / 2 + .05)), V(hub + Math.cos(a) * .28, .3 + Math.sin(a) * .28, sx * (D / 2 + .05)), .003, M.asero(), 3)); } }
  G.add(rod(V(L / 2 - .28, .3, -D / 2 - .06), V(L / 2 - .28, .3, D / 2 + .06), .015, M.bakal()));
  G.add(box(.05, .3, .05, wd, -L / 2 + .1, .15, D / 2 - .06), box(.05, .3, .05, wd, -L / 2 + .1, .15, -D / 2 + .06));
  for (const sz of [-1, 1]) G.add(rod(V(-L / 2, Hc - .1, sz * .25), V(-L / 2 - .35, Hc - .05, sz * .25), .018, stl));
  G.add(rod(V(-L / 2 - .35, Hc - .05, -.25), V(-L / 2 - .35, Hc - .05, .25), .02, M.goma()));
  // the wok of oil, on a stove ring
  const wx = .25;
  G.add(at(mesh(new THREE.CylinderGeometry(.2, .2, .05, 20, 1, true), M.bakal()), wx, Hc + .02, 0));
  const wok = mesh(lathe([[0, 0], [.12, .01], [.22, .06], [.27, .13], [.28, .135], [.275, .14], [.26, .13], [.21, .07], [.12, .025], [0, .015]], 32), mat('gamit-wok', () => std(0x2a2a2e, { metalness: .6, roughness: .4, side: THREE.DoubleSide })));
  wok.position.set(wx, Hc + .04, 0); G.add(wok);
  for (const sx of [-1, 1]) G.add(at(mesh(new THREE.TorusGeometry(.035, .008, 6, 12, PI), M.bakal()), wx + sx * .29, Hc + .17, 0, 0, 0, sx > 0 ? -PI / 2 : PI / 2));
  const oil = mesh(new THREE.CircleGeometry(.235, 28), mat('gamit-mantika', () => std(0xc8902a, { roughness: .12, metalness: .1, emissive: 0x3a2004, emissiveIntensity: .5 })), false); oil.rotation.x = -PI / 2; oil.position.set(wx, Hc + .13, 0); G.add(oil);
  const ballCols = [0xe8b070, 0xd28a40, 0xf0d0a0];
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 10, 8), mat('gamit-bolaIsda', () => std(0xffffff, { roughness: .6 })), 22); balls.castShadow = true;
  const bp = []; const rb = rng(12); for (let i = 0; i < 22; i++) { const a = rb() * TAU, d = Math.sqrt(rb()) * .19; bp.push([wx + Math.cos(a) * d, Hc + .133, Math.sin(a) * d, rb() * TAU]); balls.setColorAt(i, new THREE.Color(ballCols[i % 3])); }
  G.add(balls);
  const kik = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.012, .07, 4, 8), mat('gamit-kikiam', () => std(0x8a4a20, { roughness: .7 })), 5); for (let i = 0; i < 5; i++) { const d = new THREE.Object3D(); d.position.set(wx - .08 + i * .04, Hc + .136, .08 - i * .03); d.rotation.set(PI / 2, 0, i * .7); d.updateMatrix(); kik.setMatrixAt(i, d.matrix); } G.add(kik);
  const steam = usok({ n: 8, laki: .14, taas: .5, bilis: .35, opacity: .3 }); steam.position.set(wx, Hc + .14, 0); G.add(steam);
  // sauces, skewers, the glass case
  const jarM = mat('gamit-garapa', () => std(0xdfeef2, { roughness: .08, transparent: true, opacity: .4, depthWrite: false }));
  [['#5a2a12', -.12], ['#a8521a', -.24], ['#d8d0a0', -.36]].forEach(([c, x]) => {
    G.add(at(mesh(new THREE.CylinderGeometry(.06, .055, .12, 16), mat('gamit-sarsa-' + c, () => std(c, { roughness: .2 }))), x, Hc + .06, .16));
    G.add(at(mesh(new THREE.CylinderGeometry(.064, .06, .15, 16, 1, true), jarM), x, Hc + .075, .16));
    G.add(rod(V(x, Hc + .08, .16), V(x + .03, Hc + .26, .14), .006, M.asero(), 5));
  });
  G.add(at(mesh(new THREE.CylinderGeometry(.04, .035, .12, 12), kulay('#e53935', .5)), -.5, Hc + .06, .18));
  for (let i = 0; i < 14; i++) { const a = i * 2.4, d = (i % 4) * .008; G.add(rod(V(-.5 + Math.cos(a) * d, Hc + .02, .18 + Math.sin(a) * d), V(-.5 + Math.cos(a) * (d + .03), Hc + .3, .18 + Math.sin(a) * (d + .03)), .0025, mat('gamit-stick', () => std(0xe8d8b0)), 3)); }
  G.add(box(.5, .02, .26, stl, -.32, Hc + .01, -.15));
  const caseG = at(new THREE.Group(), -.32, Hc + .02, -.15); G.add(caseG);
  caseG.add(box(.5, .2, .26, mat('gamit-salaminCase', () => std(0xd8eef4, { roughness: .05, transparent: true, opacity: .25, depthWrite: false })), 0, .1, 0));
  for (const [x, z] of [[-.25, -.13], [.25, -.13], [-.25, .13], [.25, .13]]) caseG.add(box(.015, .2, .015, stl, x, .1, z));
  caseG.add(box(.5, .015, .26, stl, 0, .2, 0));
  const raw = new THREE.InstancedMesh(new THREE.SphereGeometry(.016, 8, 6), mat('gamit-hilaw', () => std(0xf0e0c0, { roughness: .6 })), 30); const dd = new THREE.Object3D(); const rr3 = rng(5);
  for (let i = 0; i < 30; i++) { dd.position.set(-.2 + (i % 10) * .042 + (rr3() - .5) * .01, .03 + Math.floor(i / 20) * .025, -.07 + Math.floor((i % 20) / 10) * .06 + (rr3() - .5) * .01); dd.updateMatrix(); raw.setMatrixAt(i, dd.matrix); raw.setColorAt(i, new THREE.Color([0xf0e0c0, 0xf4c890, 0xe8d8d0][i % 3])); } caseG.add(raw);
  // a little LPG tank on the shelf under
  G.add(at(mesh(lathe([[0, 0], [.09, 0], [.1, .03], [.1, .22], [.07, .27], [.03, .29]], 16), kulay('#2f6fb5', .35)), wx, .3, -.05));
  G.add(tubo([V(wx, .6, -.05), V(wx + .1, .7, -.15), V(wx + .05, Hc - .05, -.12), V(wx, Hc + .02, -.1)], .008, kulay('#e07a2a', .6), 12, 5));
  // umbrella and bulb
  let light = null;
  if (o.payong !== false) {
    const px = -.02, pz = -D / 2 + .02;
    G.add(rod(V(px, Hc, pz), V(px, 2.35, pz), .02, M.asero(), 8));
    const B = payongBubong(1.05, .34, o.kulayPayong ?? ['#2a78c8', '#f4f0e6', '#d8312a', '#f4f0e6']); B.position.set(px, 2.35 - .34 + .02, pz); B.rotation.x = .08; G.add(B);
    if (o.ilaw !== false) {
      const lit = o.ilaw === true;
      G.add(lubid(V(px + .2, 2.26, pz + .2), V(px + .2, 1.8, pz + .2), .004, 0, M.itim()));
      const bulb = own(at(mesh(new THREE.SphereGeometry(.035, 12, 10), own(std(0xfff2d0, { emissive: 0xffd890, emissiveIntensity: lit ? 3 : 0, roughness: .3 })), false), px + .2, 1.77, pz + .2)); G.add(bulb);
      G.add(at(mesh(new THREE.CylinderGeometry(.015, .018, .03, 10), M.itim()), px + .2, 1.81, pz + .2));
      light = new THREE.PointLight(0xffc880, lit ? (o.lakas ?? 3) : 0, 5, 1.6); light.position.set(px + .2, 1.72, pz + .25); G.add(light);
      if (lit) { const gl = glowSprite(0xffc070, .5, .8); own(gl); gl.position.copy(bulb.position); G.add(gl); }
    }
  }
  G.userData.update = (tt) => { const d = new THREE.Object3D(); bp.forEach(([x, y, z, ph], i) => { d.position.set(x + .005 * Math.sin(tt * 3 + ph), y + .006 * Math.sin(tt * 6 + ph), z + .005 * Math.cos(tt * 2.6 + ph)); d.updateMatrix(); balls.setMatrixAt(i, d.matrix); }); balls.instanceMatrix.needsUpdate = true; steam.userData.update(tt, 1); };
  G.userData.update(.7);
  G.userData.tindero = V(-.1, 0, -D / 2 - .45); G.userData.bibili = V(0, 0, D / 2 + .5); G.userData.ilaw = light;
  return G;
}

// taho({ pasan, taas, ugoy }): a taho vendor's load: two aluminium buckets hanging from a shoulder pole (along X, so a
// card walking sideways carries it), the front one with a ladle and cups, the back one with the syrup and sago jars.
// pasan: true (default) — the pole is at shoulder height taas (1.08 m: a bayan card's shoulder is ~0.68 of its height; put it
// just in front of the card: z = .03); false — set down on the ground with the pole lying across. userData.ugoy(t, k)
// swings the buckets as they walk, userData.balikat the shoulder point (local).
export function taho(o = {}) {
  const G = new THREE.Group(); const pasan = o.pasan !== false, Hs = o.taas ?? 1.08, al = mat('gamit-aluminyo', () => std(0xc8ccd2, { metalness: .7, roughness: .3 }));
  const half = .55;
  const bucket = (front) => {
    const B = new THREE.Group();
    B.add(mesh(lathe([[0, 0], [.15, 0], [.16, .01], [.175, .3], [.18, .31], [.172, .312]], 24), al));
    B.add(at(mesh(new THREE.TorusGeometry(.176, .008, 6, 24), al), 0, .31, 0, PI / 2), at(mesh(new THREE.TorusGeometry(.162, .006, 6, 24), al), 0, .1, 0, PI / 2));
    B.add(at(mesh(lathe([[.18, 0], [.17, .03], [.1, .06], [0, .065]], 24), al), 0, .31, 0));
    B.add(at(mesh(new THREE.SphereGeometry(.02, 8, 6), M.itim()), 0, .38, 0));
    if (front) {
      for (let i = 0; i < 4; i++) B.add(at(mesh(new THREE.CylinderGeometry(.03, .024, .06, 12, 1, true), mat('gamit-tasa', () => std(0xf4f0e6, { roughness: .4, side: THREE.DoubleSide }))), .09, .4 + i * .012, .02));
      B.add(rod(V(-.08, .36, .02), V(-.02, .5, -.02), .006, al), at(mesh(new THREE.SphereGeometry(.035, 12, 8, 0, TAU, PI / 2, PI / 2), mat('gamit-sandok', () => std(0xc8ccd2, { metalness: .7, roughness: .3, side: THREE.DoubleSide }))), -.09, .36, .02));
    } else {
      B.add(at(mesh(new THREE.CylinderGeometry(.06, .06, .14, 14), mat('gamit-arnibal', () => std(0x6a2a0a, { roughness: .15, transparent: true, opacity: .9 }))), -.06, .43, 0), at(mesh(new THREE.CylinderGeometry(.05, .05, .11, 14), mat('gamit-sago', () => std(0xe8e0d0, { roughness: .2, transparent: true, opacity: .85 }))), .08, .415, 0));
      B.add(at(mesh(new THREE.CylinderGeometry(.062, .062, .015, 14), kulay('#c62828', .5)), -.06, .505, 0), at(mesh(new THREE.CylinderGeometry(.052, .052, .015, 14), kulay('#c62828', .5)), .08, .475, 0));
    }
    return B;
  };
  const poleY = pasan ? Hs : .4, sag = pasan ? .05 : 0;
  const pole = at(new THREE.Group(), 0, poleY, 0); G.add(pole);
  const pts = []; for (let i = 0; i <= 10; i++) { const x = -half - .1 + i * (half * 2 + .2) / 10; pts.push(V(x, -sag * (x / half) ** 2, 0)); }
  pole.add(tubo(pts, .022, M.kawayan(), 20, 8));
  const hangers = [];
  for (const [sx, front] of [[1, true], [-1, false]]) {
    const H = at(new THREE.Group(), sx * half, -sag, 0); pole.add(H);
    const by = pasan ? .28 - (poleY - sag) : -poleY, B = bucket(front); B.position.y = by; H.add(B);
    if (pasan) for (const a of [0, 1, 2]) { const ang = a / 3 * TAU + .5; H.add(lubid(V(0, 0, 0), V(Math.cos(ang) * .165, by + .31, Math.sin(ang) * .165), .004, 0, M.lubid())); }
    hangers.push(H);
  }
  G.userData.balikat = V(0, Hs, 0);
  G.userData.ugoy = (t, k = 1) => { if (!pasan) return; hangers.forEach((H, i) => { H.rotation.z = k * .08 * Math.sin(t * 5.2 + i * .9); H.rotation.x = k * .05 * Math.sin(t * 2.6 + i); }); pole.position.y = poleY + k * .012 * Math.abs(Math.sin(t * 5.2)); };
  return G;
}
