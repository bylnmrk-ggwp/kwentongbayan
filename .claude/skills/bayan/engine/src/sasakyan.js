// Vehicles and aircraft for the bayan engine: cars (sedan, taxi, SUV, van, pickup, cargo truck, ambulance, police
// car), a provincial bus you can see into, a bicycle and a pedicab, a horse carriage, an outrigger boat and a small
// ferry, a passenger jet, a small propeller plane, a helicopter, and a small airport to film them in. Metres, +Y up.
// Every vehicle faces +X with its origin on the ground under its middle (the jet: under its main wheels).
//
//   const car = kotse({ kulay: '#c8352b', ilaw: true }); scene.add(car); car.position.set(x, 0, z);
//   car.userData.gulong[]     wheels: roll them with rotation.z = -distance / radius (userData.gulong[i].userData.r)
//   car.userData.upuan(row, side)   a seat's top (local): row 0 is the front, side -1 left (driver, -Z) / 1 right;
//                               seat a card there with root.y = seat.y - p.upoTaas (and p.maxTilt = 0 inside)
//   car.userData.buksan(k, i)   open door i (or every door) by k 0..1; userData.pinto[] the door groups
//   car.userData.preno(k)       brake lights 0..1; userData.headlight the SpotLight when ilaw is on
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, std, mesh, box, rod, ctex, glowSprite, rng, T } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
const own = o => { o.userData.own = true; return o; };
const noInk = o => { o.userData.noInk = true; return o; };
const css = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;

// ---------- shared materials ----------
const M = {
  goma: () => mat('ss-goma', () => std(0x2a2b30, { roughness: .92 })),
  itim: () => mat('ss-itim', () => std(0x2c2e35, { roughness: .6 })),
  abo: () => mat('ss-abo', () => std(0x7d828c, { roughness: .5, metalness: .3 })),
  chrome: () => mat('ss-chrome', () => std(0xdfe3e8, { metalness: .85, roughness: .22 })),
  rim: c => mat('ss-rim-' + c, () => std(c, { metalness: .55, roughness: .35 })),
  pintura: c => mat('ss-pintura-' + c, () => std(c, { roughness: .38, metalness: .12 })),
  matte: c => mat('ss-matte-' + c, () => std(c, { roughness: .8 })),
  loob: () => mat('ss-loob', () => std(0x464954, { roughness: .85 })),
  sahig: () => mat('ss-sahig', () => std(0x393b42, { roughness: .95 })),
  tela: c => mat('ss-tela-' + c, () => std(c, { roughness: .9 })),
  salamin: (op = .74) => mat('ss-salamin-' + op, () => std(0xffffff, { map: tSalamin(), transparent: true, opacity: op, roughness: .08, metalness: .25 })),
  wala: () => mat('ss-wala', () => new THREE.MeshBasicMaterial({ visible: false })),
  kahoy: () => mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() })),
  kawayan: () => mat('ss-kawayan', () => std(0xc9b26a, { roughness: .7 })),
};
// glass: pale blue with two white glints, a period of about 1.4 m (UVs of the extruded panels are in metres)
const tSalamin = () => {
  const t = ctex('ss-salamin', 256, 256, (g, w, h) => {
    g.fillStyle = '#6f97ae'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(w * .1, h); g.lineTo(w * .32, h); g.lineTo(w * .72, 0); g.lineTo(w * .5, 0); g.fill();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(w * .4, h); g.lineTo(w * .47, h); g.lineTo(w * .87, 0); g.lineTo(w * .8, 0); g.fill();
  });
  t.repeat.set(.7, .7); return t;
};

// text on a canvas, mirrored when the side it is painted on is seen from behind
function sulat(g, text, x, y, size, color, mirror = false, o = {}) {
  g.save(); g.translate(x, y); if (mirror) g.scale(-1, 1);
  g.font = `${o.weight ?? 900} ${size}px Cap, sans-serif`; g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.maxW) { const m = g.measureText(text).width; if (m > o.maxW) g.font = `${o.weight ?? 900} ${size * o.maxW / m}px Cap, sans-serif`; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.stroke; g.strokeStyle = o.strokeColor ?? '#fff'; g.strokeText(text, 0, 0); }
  g.fillStyle = color; g.fillText(text, 0, 2); g.restore();
}
// a flat sign: text on a coloured board (cached by its text and colours)
export function karatulaTex(text, bg = '#1d2244', ink = '#ffd34d', w = 1024, h = 192, o = {}) {
  return ctex(`ss-kar-${text}-${bg}-${ink}-${w}-${h}-${o.border ?? 1}`, w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (o.border !== 0) { g.strokeStyle = ink; g.lineWidth = Math.max(6, h * .06); g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
    const lines = text.split('\n');
    lines.forEach((l, i) => sulat(g, l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * .78 / lines.length, h * .7 / lines.length, ink, false, { maxW: w - h * .4 }));
  });
}
function plaka(text) {
  return mat('ss-plaka-' + text, () => std(0xffffff, { map: karatulaTex(text, '#f3f3ef', '#1b2a6b', 256, 96), roughness: .5 }));
}
// a sign mesh (a plane, no ink); emissive when lit
function karatula(text, w, h, o = {}) {
  const tex = karatulaTex(text, o.bg, o.ink, o.px ?? 1024, Math.round((o.px ?? 1024) * h / w), o);
  const m = mat(`ss-karm-${text}-${o.bg}-${o.ink}-${o.ilaw ?? 0}`, () => std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: o.ilaw ?? .15, roughness: .5 }));
  return mesh(new THREE.PlaneGeometry(w, h), m, false, false);
}

// ---------- 2D profiles (a vehicle's side, x forward, y up) ----------
// keep the part of polygon P on one side of a line: axis 0 (x) or 1 (y), keep = 1 (>= v) or -1 (<= v)
function clip(P, ax, v, keep) {
  const out = [], inside = p => keep * (p[ax] - v) >= -1e-9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (v - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const band = (P, x0, x1, y0 = -1e9, y1 = 1e9) => clip(clip(clip(clip(P, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1);
// a wheel arch along the bottom edge, walked from front (+x) to rear: a notch over a wheel at (cx, cy) radius r
function arko(cx, cy, r, yb, n = 9) {
  const a0 = Math.asin(Math.max(-1, Math.min(1, (yb - cy) / r))), out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (PI - 2 * a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// extrude a side profile between z0 and z1, with rounded (bevelled) edges. mats: one material, or
// [lid +Z, sides, lid -Z] to paint each side's face on its own (liveries with words that must not read backwards)
function slab(P, z0, z1, mats, bv = 0) {
  if (P.length < 3) return new THREE.Group();
  bv = Math.min(bv, (z1 - z0) * .45);
  const s = new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, z1 - z0 - 2 * bv), bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv * .8, bevelOffset: -bv * .8, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, z0 + bv);
  if (Array.isArray(mats) && mats.length === 3) {
    const [lid, side] = g.groups, half = lid.count / 2;
    g.clearGroups(); g.addGroup(lid.start, half, 2); g.addGroup(lid.start + half, half, 0); g.addGroup(side.start, side.count, 1);
  }
  return mesh(g, mats);
}
// a livery painted on a vehicle's sides: draw(g, X, Y, mirror, ppm) with X(x), Y(y) in canvas pixels. Returns the
// [+Z, -Z] side materials; the canvas covers x xR..xF and y 0..H of the side profile (the extruded faces' UVs are metres)
function liveryMats(key, xR, xF, H, col, draw) {
  const L = xF - xR, w = 1024, h = Math.round(1024 * H / L);
  const mk = mirror => mat(`ss-liv-${key}-${css(col)}-${mirror}`, () => {
    const t = ctex(`ss-livt-${key}-${css(col)}-${mirror}`, w, h, g => {
      g.fillStyle = css(col); g.fillRect(0, 0, w, h);
      draw(g, x => (x - xR) / L * w, y => (1 - y / H) * h, mirror, w / L);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1 / L, 1 / H); t.offset.set(-xR / L, 0);
    return std(0xffffff, { map: t, roughness: .38, metalness: .12 });
  });
  return [mk(false), mk(true)];
}

// ---------- parts ----------
// a wheel: tyre, rim and hub with spokes so the roll shows; its axle along Z. Roll with rotation.z.
export function gulong(r = .31, w = .21, o = {}) {
  const G = new THREE.Group();
  const prof = []; const e = Math.min(w * .3, r * .25);
  prof.push(new THREE.Vector2(r * .55, -w / 2));
  for (let i = 0; i <= 4; i++) { const a = -PI / 2 + i / 4 * PI / 2; prof.push(new THREE.Vector2(r - e + Math.cos(a) * e, -w / 2 + e + Math.sin(a) * e)); }
  for (let i = 0; i <= 4; i++) { const a = i / 4 * PI / 2; prof.push(new THREE.Vector2(r - e + Math.cos(a) * e, w / 2 - e + Math.sin(a) * e)); }
  prof.push(new THREE.Vector2(r * .55, w / 2));
  const tire = mesh(new THREE.LatheGeometry(prof, 28), M.goma()); tire.rotation.x = PI / 2; G.add(tire);
  const rr = r * (o.rim ?? .62), rimM = M.rim(o.kulayRim ?? 0xc9ccd2);
  const rim = mesh(new THREE.CylinderGeometry(rr, rr, w * .86, 22), rimM); rim.rotation.x = PI / 2; G.add(rim);
  const hub = mesh(new THREE.CylinderGeometry(rr * .3, rr * .34, w * .96, 12), M.chrome()); hub.rotation.x = PI / 2; G.add(hub);
  const dark = M.itim();
  for (const s of [-1, 1]) for (let k = 0; k < (o.butas ?? 5); k++) {
    const a = k / (o.butas ?? 5) * PI * 2, d = rr * .66;
    const b = box(rr * .42, rr * .2, .01, dark, Math.cos(a) * d, Math.sin(a) * d, s * w * .43, { cast: false }); b.rotation.z = a; G.add(b);
  }
  G.userData.r = r;
  return G;
}
// lamps on a face: rects [x, y, z, w, h] (w along Z, h along Y), facing +X (dir 1) or -X (dir -1)
function lampara(K, list, m, dir, depth = .06) {
  for (const [x, y, z, w, h] of list) { const l = box(depth, h, w, m, x, y, z, { rounded: Math.min(w, h) * .3, cast: false }); l.userData.noInk = true; K.add(l); }
}
// headlights (with glows and one SpotLight when on) and tail lights with brakes (userData.preno)
function ilawan(G, K, harap, likod, on, o = {}) {
  const hm = mat('ss-headlamp-' + !!on, () => std(0xffffff, { emissive: 0xfff2d0, emissiveIntensity: on ? 7 : .35, roughness: .2 }));
  lampara(K, harap, hm, 1);
  const tailM = own(std(0x6a0a08, { emissive: 0xff2010, emissiveIntensity: on ? 1.6 : .35, roughness: .3 }));
  lampara(K, likod, tailM, -1);
  const glows = [];
  for (const [x, y, z, w, h] of likod) { const gl = glowSprite(0xff2a18, Math.max(w, h) * 2.4, 0); gl.position.set(x - .08, y, z); K.add(gl); glows.push(gl); }
  if (on && harap.length) {
    for (const [x, y, z, w, h] of harap) { const gl = glowSprite(0xfff0d0, Math.max(w, h) * 4.5, .9); gl.position.set(x + .1, y, z); K.add(gl); }
    const x = Math.max(...harap.map(l => l[0])), y = harap.reduce((s, l) => s + l[1], 0) / harap.length;
    const s = new THREE.SpotLight(0xfff0d0, o.lakas ?? 90, 28, .55, .6, 1.5); s.position.set(x + .2, y, 0); s.target.position.set(x + 12, 0, 0);
    K.add(s, s.target); G.userData.headlight = s;
  }
  G.userData.preno = k => { tailM.emissiveIntensity = (on ? 1.6 : .35) + k * 4; glows.forEach(g => { g.material.opacity = Math.min(1, (on ? .45 : 0) + k * .85); }); };
  G.userData.preno(0);
}
// a car seat facing +X, origin on the floor under the cushion's middle; userData.upuan its top
function upuanKotse(m, w = .5, o = {}) {
  const G = new THREE.Group(); const h = o.taas ?? .16;
  G.add(box(.5, h, w, m, 0, h / 2, 0, { rounded: .045 }));
  const back = new THREE.Group(); back.position.set(-.22, h, 0); back.rotation.z = .2; G.add(back);
  back.add(box(.13, o.likod ?? .62, w, m, -.04, (o.likod ?? .62) / 2, 0, { rounded: .05 }));
  if (o.headrest !== false) back.add(box(.11, .16, Math.min(w * .6, .3), m, -.04, (o.likod ?? .62) + .1, 0, { rounded: .04 }));
  G.userData.upuan = V(0, h, 0);
  return G;
}
// a steering wheel at p, tilted toward the driver (-X)
function manibela(p, r = .19, tilt = .45) {
  const G = new THREE.Group(); G.position.copy(p);
  const w = mesh(new THREE.TorusGeometry(r, .025, 8, 24), M.itim()); w.rotation.y = PI / 2; G.add(w);
  G.add(box(.03, .04, r * 2, M.itim(), 0, 0, 0)); G.add(rod(V(0, 0, 0), V(.25, -.12, 0), .03, M.itim()));
  G.rotation.z = -tilt; return G;
}

// ---------- the road-vehicle builder ----------
// S: W (width), prof (the lower body's side, wheel arches included), sill (door bottom), belt (top of the doors), xN
// (nose cut: front of the front door), xT (tail cut), panels [x0, x1, kindLeft, kindRight] between them ('pinto' a door
// hinged at its front, 'dulas' a sliding door, 'balat' fixed skin), cab (the glasshouse's side), tumble (how far the
// glass sits in from the sides), roofY (top of the cab), gulong [[x, r]], tireW, rows [{ x, n: 2 | 3, bench }],
// tail: 'solid' | 'kama' (an open bed: bedY its floor), salamin(panelIndex) false for a painted (blind) window.
function oto(S, o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const W = S.W, hw = W / 2, bv = S.bevel ?? .08, col = o.kulay ?? S.kulay ?? '#c8352b';
  const paint = M.pintura(col);
  const xs = S.prof.map(p => p[0]), xR = Math.min(...xs), xF = Math.max(...xs);
  const liv = S.livery ? liveryMats(S.key, xR, xF, S.roofY + .05, col, S.livery) : null;
  const L3 = liv ? [liv[0], paint, liv[1]] : paint;
  const inner = M.loob();
  // the nose, the tail and the floor between them are solid across the width
  K.add(slab(band(S.prof, S.xN, 99), -hw, hw, L3, bv));
  if (S.tail !== 'kama') K.add(slab(band(S.prof, -99, S.xT), -hw, hw, L3, bv));
  K.add(slab(band(S.prof, S.xT, S.xN, -99, S.sill), -hw, hw, L3, bv));
  const fl = box(S.xN - S.xT, .02, W - .2, M.sahig(), (S.xN + S.xT) / 2, S.sill + .01, 0, { cast: false }); K.add(fl);
  if (S.tail === 'kama') {
    const by = S.bedY;
    K.add(slab(band(S.prof, -99, S.xT, -99, by), -hw, hw, L3, bv));
    K.add(box(S.xT - xR - .1, .02, W - .2, M.sahig(), (S.xT + xR) / 2, by + .01, 0, { cast: false }));
    for (const s of [-1, 1]) K.add(slab(band(S.prof, xR + .06, S.xT, by - .02), s > 0 ? hw - .07 : -hw, s > 0 ? hw : -hw + .07, s > 0 ? [liv?.[0] ?? paint, paint, paint] : [paint, paint, liv?.[1] ?? paint], .025));
    K.add(slab(band(S.prof, xR - .1, xR + .07, by - .02), -hw, hw, paint, .03));          // the tailgate
    K.add(slab(band(S.prof, S.xT - .08, S.xT, S.sill), -hw, hw, paint, .03));          // cab back = bed front
  }
  // the glasshouse: glass all round (its sides are the doors' and panels' own windows), a painted roof, pillars
  const zg = hw - (S.tumble ?? .08);
  const cabTop = Math.max(...S.cab.map(p => p[1])), roofT = S.roofT ?? .11;
  const gh = slab(band(S.cab, -99, 99, -99, cabTop - roofT * .5), -zg + .02, zg - .02, [M.wala(), M.salamin(S.salamin), M.wala()]); K.add(gh);
  K.add(slab(band(S.cab, -99, 99, cabTop - roofT), -zg - .05, zg + .05, paint, .045));
  // pillars at the ends of the glasshouse (along its sloped front and back edges)
  const cx = S.cab.map(p => p[0]), cxR = Math.min(...cx), cxF = Math.max(...cx);
  const pillar = (x0, x1, m) => { for (const s of [-1, 1]) K.add(slab(band(S.cab, x0, x1), s * zg - .035, s * zg + .035, m, .015)); };
  pillar(cxF - .02 - (S.aPillar ?? .1), cxF + .02, paint);                                 // A
  pillar(cxR - .02, cxR + (S.cPillar ?? .12), paint);                                     // C (or D)
  // the windshield's sloped edges get a pillar along the slope (the band above only covers its foot)
  const fr = S.cab.filter(p => p[0] > (cxF + cxR) / 2).sort((a, b) => a[1] - b[1]);
  for (const s of [-1, 1]) for (let i = 0; i < fr.length - 1; i++) K.add(rod(V(fr[i][0], fr[i][1], s * zg), V(fr[i + 1][0], fr[i + 1][1], s * zg), .045, paint));
  const bk = S.cab.filter(p => p[0] < (cxF + cxR) / 2).sort((a, b) => a[1] - b[1]);
  for (const s of [-1, 1]) for (let i = 0; i < bk.length - 1; i++) K.add(rod(V(bk[i][0], bk[i][1], s * zg), V(bk[i + 1][0], bk[i + 1][1], s * zg), .045, paint));
  // side panels: doors, sliding doors, fixed skins; each with its window above the belt
  const doors = [];
  S.panels.forEach(([x0, x1, kL, kR], pi) => {
    for (const s of [-1, 1]) {
      const kind = s < 0 ? kL : kR;
      const D = new THREE.Group();
      const hinge = kind === 'pinto' ? V(x1, 0, s * hw) : V(0, 0, 0);
      D.position.copy(hinge); K.add(D);
      const P = new THREE.Group(); P.position.copy(hinge).negate(); D.add(P);
      const mats = s > 0 ? [liv?.[0] ?? paint, paint, inner] : [inner, paint, liv?.[1] ?? paint];
      P.add(slab(band(S.prof, x0 + .012, x1 - .012, S.sill, S.belt + .005), s > 0 ? hw - .07 : -hw, s > 0 ? hw : -hw + .07, mats, .025));
      const win = band(S.cab, x0 + .02, x1 - .02, S.belt);
      if (!S.bulag?.(pi, s)) {
        P.add(bingit(win, S.belt, s * zg, .028, S.frame ?? M.itim()));
        P.add(slab(win, s * zg - .02, s * zg + .02, M.salamin(S.salamin)));
      }
      if (kind !== 'balat') {
        const hx = kind === 'dulas' ? x1 - .15 : x1 - .28;
        P.add(box(.16, .035, .03, M.itim(), hx, S.belt - .1, s * (hw + .005), { cast: false }));
        D.userData = { side: s, kind, x0, x1 }; doors.push(D);
      }
    }
    // a pillar at each panel's front edge (between windows), unless it is the A pillar
    if (x1 < cxF - .2 && !(S.bulag?.(pi, 1) && S.bulag?.(pi + 1, 1))) for (const s of [-1, 1]) K.add(slab(band(S.cab, x1 - .05, x1 + .05), s * zg - .03, s * zg + .03, S.bPillar ?? M.itim(), .012));
  });
  // blind windows (an ambulance's back room): one painted panel per side over every blind panel in a row
  if (S.bulag) {
    const bl = S.panels.filter((_, pi) => S.bulag(pi, 1));
    if (bl.length) {
      const x0 = Math.min(...bl.map(p => p[0])), x1 = Math.max(...bl.map(p => p[1]));
      for (const s of [-1, 1]) K.add(slab(band(S.cab, x0 - .04, x1 - .02, S.belt - .01), s * zg - .035, s * zg + .035, s > 0 ? [liv?.[0] ?? paint, paint, inner] : [inner, paint, liv?.[1] ?? paint], .015));
    }
  }
  // wheels and dark wells behind the arches
  G.userData.gulong = [];
  for (const [x, r, ar0] of S.gulong) {
    const ar = ar0 ?? r + .11, tw = S.tireW ?? .21;
    for (const s of [-1, 1]) { const w = gulong(r, tw, { kulayRim: o.kulayRim ?? S.kulayRim }); w.position.set(x, r, s * (hw - tw / 2 - .03)); G.add(w); G.userData.gulong.push(w); }
    K.add(box(ar * 2, ar + r * .2, W - tw * 2 - .02, M.itim(), x, r * .8 + (ar + r * .2) / 2, 0, { cast: false }));
  }
  // seats
  const seat = M.tela(o.kulayUpuan ?? S.kulayUpuan ?? 0x5d6272);
  const spots = [];
  // the seat cushion's top: low enough that a seated card's head (about 1.06 m above it) clears the roof
  const seatY = Math.min(S.sill + .16, Math.max(...S.cab.map(p => p[1])) - 1.12);
  (S.rows ?? []).forEach((rw, ri) => {
    const zs = rw.n === 3 ? [-.5, 0, .5].map(z => z * (W - .5) / 1.0) : [-1, 1].map(z => z * (W / 2 - .45));
    if (rw.bench) { const b = upuanKotse(seat, W - .3, { headrest: false, likod: rw.likod }); b.position.set(rw.x, seatY - .16, 0); K.add(b); }
    else for (const z of zs) { const b = upuanKotse(seat, .52); b.position.set(rw.x, seatY - .16, z); K.add(b); }
    spots.push(zs.map(z => V(rw.x, seatY, z)));
  });
  G.userData.upuan = (row = 0, side = -1) => { const r = spots[Math.min(row, spots.length - 1)]; if (!r) return V(0, seatY, 0); const i = side < 0 ? 0 : side > 0 ? r.length - 1 : Math.floor(r.length / 2); return r[i].clone(); };
  if (S.rows?.length) { G.userData.tsuper = G.userData.upuan(0, -1); K.add(manibela(V(Math.min(S.rows[0].x + .38, S.xN - .46), seatY + .39, G.userData.tsuper.z), .19)); }
  // dashboard under the windshield
  K.add(box(.42, .3, W - .16, inner, S.xN - .2, S.belt - .08, 0, { rounded: .05 }));
  G.userData.katawan = K; G.userData.pinto = doors;
  G.userData.buksan = (k, i) => {
    (i == null ? doors : [doors[i]]).forEach(D => {
      if (!D) return; const u = D.userData;
      if (u.kind === 'pinto') D.rotation.y = u.side * k * 1.15;
      else { const out = Math.min(1, k * 5); D.position.set(-k * (u.x1 - u.x0 + .04), 0, u.side * out * .1); }
    });
  };
  if (Array.isArray(o.pinto)) o.pinto.forEach((k, i) => G.userData.buksan(k, i)); else if (o.pinto) G.userData.buksan(o.pinto === true ? 1 : o.pinto);
  G.userData.haba = xF - xR; G.userData.lapad = W; G.userData.taas = cabTop;
  return G;
}
// a trim along a window's edges above y0 (its frame), at z
function bingit(P, y0, z, r, m) {
  const G = new THREE.Group();
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if (a[1] < y0 + .015 && b[1] < y0 + .015) continue;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .01) continue;
    G.add(rod(V(a[0], a[1], z), V(b[0], b[1], z), r, m, 6));
  }
  return G;
}
// side mirrors on stalks near the A pillars
function salaminGilid(K, x, y, hw, m) {
  for (const s of [-1, 1]) {
    K.add(box(.08, .04, .14, m, x, y, s * (hw + .05)));
    K.add(box(.1, .12, .17, m, x - .02, y + .07, s * (hw + .13), { rounded: .03 }));
    const g = mesh(new THREE.PlaneGeometry(.13, .09), M.chrome(), false, false); g.rotation.y = -PI / 2; g.position.set(x - .075, y + .07, s * (hw + .13)); K.add(g);
  }
}
function bumper(K, x, y, d, h, W, m) { K.add(box(d, h, W, m, x, y, 0, { rounded: Math.min(d, h) * .35 })); }
function plates(K, xf, yf, xr, yr, text) {
  const p = plaka(text);
  const a = mesh(new THREE.PlaneGeometry(.42, .14), p, false, false); a.rotation.y = PI / 2; a.position.set(xf, yf, 0); K.add(a);
  const b = mesh(new THREE.PlaneGeometry(.42, .14), p, false, false); b.rotation.y = -PI / 2; b.position.set(xr, yr, 0); K.add(b);
}
// a roof light bar: lamps left (red) and right (blue or white); userData.ilaw(t) flashes them (also lights at night)
function lightbar(G, K, x, y, w, kulay = [0xff2020, 0x2a5bff], o = {}) {
  const base = box(.32, .1, w, M.itim(), x, y + .05, 0, { rounded: .04 }); K.add(base);
  const lamps = [], lights = [];
  const n = o.n ?? 2;
  for (let i = 0; i < n * 2; i++) {
    const side = i < n ? -1 : 1, c = kulay[i < n ? 0 : 1];
    const z = side * (w / 2) * ((i % n) + .5) / n;
    const m = own(std(0xffffff, { color: c, emissive: c, emissiveIntensity: .4, transparent: true, opacity: .92, roughness: .2 }));
    const l = box(.28, .13, w / (n * 2) - .02, m, x, y + .16, z, { rounded: .04, cast: false }); K.add(l);
    const g = glowSprite(c, .9, 0); g.position.set(x, y + .2, z); K.add(g);
    lamps.push({ m, g, side, i: i % n });
  }
  for (const s of [-1, 1]) { const pl = new THREE.PointLight(kulay[s < 0 ? 0 : 1], 0, 9, 1.6); pl.position.set(x, y + .6, s * w * .3); K.add(pl); lights.push(pl); }
  const lakas = o.lakas ?? 6;
  G.userData.ilaw = (t, on = 1) => {
    const ph = (t * (o.bilis ?? 2.2)) % 1, a = ph < .5 ? 1 : 0;            // left half, then right half
    const strobe = .6 + .4 * Math.round(.5 + .5 * Math.sin(t * 40));        // two quick pulses inside each half
    lamps.forEach(L => { const k = on * ((L.side < 0) === (a === 1) ? strobe : .0); L.m.emissiveIntensity = .4 + 6 * k; L.g.material.opacity = k * .95; L.g.scale.setScalar(.9 + k * .8); });
    lights[0].intensity = on * lakas * (a === 1 ? strobe : 0); lights[1].intensity = on * lakas * (a === 0 ? strobe : 0);
  };
  G.userData.ilaw(0, 0);
}

// ---------- cars ----------
// kotse({ kulay, ilaw, pinto, plaka, taxi, pangalan, numero }): a sedan 4.5 m long, 1.76 m wide, 1.6 m tall.
// taxi: true makes a white taxi with a lit TAXI roof sign (kulay: '#f2c230' for an old yellow one); pangalan its
// company, numero its body number. Rows: 0 front (two seats), 1 back (three).
export function kotse(o = {}) {
  const taxi = !!o.taxi, pulis = !!o.pulis;
  const col = o.kulay ?? (taxi || pulis ? '#f4f4f0' : '#c8352b');
  const yb = .24;
  const prof = [[-2.26, .34], [-2.3, .62], [-2.25, .9], [-1.75, .97], [-1.25, .98], [1.0, .97], [1.7, .91], [2.17, .82], [2.29, .68], [2.31, .42], [2.2, yb],
    ...arko(1.38, .31, .42, yb), ...arko(-1.32, .31, .42, yb), [-2.16, yb]];
  const S = {
    key: 'kotse' + (taxi ? '-taxi-' + (o.pangalan ?? '') + (o.numero ?? '') : pulis ? '-pulis' : ''), W: 1.76, prof, sill: .42, belt: .97, xN: .98, xT: -1.28,
    panels: [[-1.28, -.92, 'balat', 'balat'], [-.92, -.08, 'pinto', 'pinto'], [-.08, .98, 'pinto', 'pinto']],
    cab: [[-1.28, .97], [.98, .97], [.3, 1.53], [-.2, 1.57], [-.8, 1.53]], roofY: 1.6, tumble: .1, cPillar: .32,
    gulong: [[1.38, .31, .42], [-1.32, .31, .42]], rows: [{ x: .25, n: 2 }, { x: -.72, n: 3, bench: true }],
  };
  if (taxi) S.livery = (g, X, Y, m, ppm) => {
    g.fillStyle = o.kulay ? '#1d2244' : '#2b56a6'; g.fillRect(0, Y(.66), g.canvas.width, Y(.58) - Y(.66));
    sulat(g, o.pangalan ?? 'BAYAN TAXI', X(-.1), Y(.8), .2 * ppm, '#1d2244', m, { maxW: 1.7 * ppm });
    sulat(g, o.numero ?? 'TX-1234', X(-1.6), Y(.8), .11 * ppm, '#1d2244', m);
  };
  if (pulis) S.livery = (g, X, Y, m, ppm) => {
    g.fillStyle = '#1f3f9a'; g.fillRect(0, Y(.62), g.canvas.width, Y(.38) - Y(.62));
    g.fillStyle = '#e8b52c'; g.fillRect(0, Y(.66), g.canvas.width, Y(.62) - Y(.66));
    sulat(g, 'PULIS', X(.0), Y(.8), .22 * ppm, '#1f3f9a', m);
    sulat(g, 'PATROL', X(.05), Y(.5), .1 * ppm, '#ffffff', m);
    sulat(g, o.numero ?? 'BP-117', X(-1.75), Y(.8), .09 * ppm, '#1f3f9a', m);
  };
  const G = oto(S, { ...o, kulay: col });
  const K = G.userData.katawan, hw = .88;
  bumper(K, 2.28, .44, .16, .2, 1.74, M.pintura(col)); bumper(K, -2.27, .46, .14, .2, 1.74, M.pintura(col));
  K.add(box(.04, .14, .9, M.itim(), 2.32, .62, 0, { rounded: .02 }));                           // grille
  ilawan(G, K, [[2.29, .72, .6, .36, .12], [2.29, .72, -.6, .36, .12]], [[-2.27, .78, .62, .34, .13], [-2.27, .78, -.62, .34, .13]], o.ilaw, o);
  salaminGilid(K, .9, 1.0, hw, M.pintura(col));
  plates(K, 2.37, .44, -2.35, .62, o.plaka ?? (taxi ? 'TXI 456' : pulis ? 'SAG 117' : 'ABC 1234'));
  if (taxi) {
    const sign = new THREE.Group(); sign.position.set(-.25, 1.6, 0); K.add(sign);
    sign.add(box(.3, .06, .5, M.itim(), 0, .03, 0));
    const lit = o.ilaw ? 2.2 : .35, tex = karatulaTex('TAXI', '#f2c230', '#1d2244', 512, 192);
    const sm = mat('ss-taxisign-' + lit, () => std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: lit, roughness: .4 }));
    sign.add(box(.22, .2, .62, sm, 0, .16, 0, { rounded: .03 }));
    if (o.ilaw) { const gl = glowSprite(0xffd760, 1.0, .5); gl.position.set(0, .2, 0); sign.add(gl); }
  }
  if (pulis) lightbar(G, K, -.2, 1.6, 1.2, [0xff2424, 0x2a6bff], o);
  return G;
}
// mobilPulis(o): a police patrol car (a white sedan with a blue band, PULIS on the doors and a light bar);
// userData.ilaw(t, on) flashes the bar red / blue and lights the street around it at night
export const mobilPulis = (o = {}) => kotse({ ...o, pulis: true });

// suv({ kulay, ilaw, pinto }): a seven-seat SUV, 4.8 m long, 1.86 m tall. Rows 0, 1 (bench).
export function suv(o = {}) {
  const col = o.kulay ?? '#3b4a5c', yb = .34;
  const prof = [[-2.38, .48], [-2.42, .78], [-2.39, 1.12], [1.15, 1.12], [1.75, 1.07], [2.3, 1.0], [2.42, .86], [2.44, .52], [2.32, yb],
    ...arko(1.45, .38, .5, yb), ...arko(-1.35, .38, .5, yb), [-2.3, yb]];
  const S = {
    key: 'suv', W: 1.86, prof, sill: .56, belt: 1.12, xN: 1.15, xT: -2.3,
    panels: [[-2.3, -1.28, 'balat', 'balat'], [-1.28, -.12, 'pinto', 'pinto'], [-.12, 1.15, 'pinto', 'pinto']],
    cab: [[-2.37, 1.12], [1.15, 1.12], [.4, 1.78], [-.4, 1.84], [-2.25, 1.83]], roofY: 1.86, tumble: .09, cPillar: .2,
    gulong: [[1.45, .38, .5], [-1.35, .38, .5]], tireW: .26, rows: [{ x: .35, n: 2 }, { x: -.78, n: 3, bench: true }, { x: -1.78, n: 3, bench: true, likod: .5 }],
    kulayRim: 0x9aa0aa,
  };
  const G = oto(S, { ...o, kulay: col }); const K = G.userData.katawan;
  bumper(K, 2.4, .56, .2, .26, 1.84, M.itim()); bumper(K, -2.37, .56, .16, .24, 1.84, M.itim());
  K.add(box(.05, .24, 1.0, M.itim(), 2.45, .78, 0, { rounded: .03 }));
  for (let k = 0; k < 3; k++) K.add(box(.02, .03, .9, M.chrome(), 2.48, .7 + k * .08, 0, { cast: false }));
  ilawan(G, K, [[2.42, .9, .64, .4, .14], [2.42, .9, -.64, .4, .14]], [[-2.39, .98, .72, .2, .3], [-2.39, .98, -.72, .2, .3]], o.ilaw, o);
  salaminGilid(K, 1.05, 1.17, .93, M.pintura(col));
  for (const s of [-1, 1]) K.add(box(1.9, .05, .05, M.itim(), -.5, 1.9, s * .66), box(.06, .06, .06, M.itim(), .4, 1.87, s * .66), box(.06, .06, .06, M.itim(), -1.4, 1.87, s * .66));
  // dark fender flares
  for (const [x] of S.gulong) for (const s of [-1, 1]) K.add(slab(arko(x, .38, .6, .3, 12).concat(arko(x, .38, .5, .3, 12).reverse()), s * .93 - .06, s * .93 + .06, M.itim(), .02));
  plates(K, 2.51, .55, -2.47, .78, o.plaka ?? 'NBC 4521');
  return G;
}

// van({ kulay, ilaw, pinto, ruta }): an Asian passenger van (a high-roof commuter van), 5.3 m long, 2.25 m tall, a
// sliding door on the right (+Z). pinto[] order: front-left, front-right, sliding door. Rows 0 (driver) to 3.
export function van(o = {}) {
  const col = o.kulay ?? '#eef0f2', yb = .3, amb = !!o.ambulansya;
  const prof = [[-2.62, .36], [-2.66, 1.18], [1.22, 1.18], [1.5, 1.07], [2.25, .99], [2.58, .9], [2.66, .5], [2.55, yb],
    ...arko(1.75, .34, .44, yb), ...arko(-1.25, .34, .44, yb), [-2.52, yb]];
  const roof = amb ? 2.42 : 2.25;
  const S = {
    key: amb ? 'ambulansya' : 'van-' + (o.ruta ?? ''), W: 1.9, prof, sill: .5, belt: 1.18, xN: 1.22, xT: -2.52,
    panels: [[-2.52, -1.65, 'balat', 'balat'], [-1.65, -.95, 'balat', 'balat'], [-.95, .45, 'balat', amb ? 'balat' : 'dulas'], [.45, 1.22, 'pinto', 'pinto']],
    cab: [[-2.66, 1.18], [1.22, 1.18], [.7, roof - .08], [.45, roof], [-2.58, roof], [-2.66, roof - .1]], roofY: roof, roofT: roof - 1.92, tumble: .04, aPillar: .08, cPillar: .1,
    gulong: [[1.75, .34, .44], [-1.25, .34, .44]], tireW: .22, salamin: .66,
    rows: [{ x: .78, n: 2 }, { x: -.25, n: 3, bench: true }, { x: -1.15, n: 3, bench: true }, { x: -2.0, n: 3, bench: true }],
  };
  if (amb) {
    S.bulag = pi => pi < 3;                                       // the patient's room has blind windows
    S.livery = (g, X, Y, m, ppm) => {
      g.fillStyle = '#d8262b'; g.fillRect(0, Y(.95), g.canvas.width, Y(.7) - Y(.95));
      g.fillStyle = '#f08a1c'; g.fillRect(0, Y(.68), g.canvas.width, Y(.6) - Y(.68));
      sulat(g, 'AMBULANSYA', X(-1.0), Y(1.55), .34 * ppm, '#d8262b', m, { maxW: 2.9 * ppm });
      sulat(g, o.pangalan ?? 'BAYAN RESCUE', X(-1.0), Y(1.22), .16 * ppm, '#1f3f9a', m, { maxW: 2.6 * ppm });
      starOfLife(g, X(.95), Y(1.72), .2 * ppm);
    };
  } else if (o.ruta !== false) {
    S.livery = (g, X, Y, m, ppm) => {
      g.fillStyle = o.guhit ?? '#2b8a5a'; g.fillRect(0, Y(.86), g.canvas.width, Y(.74) - Y(.86));
      g.fillStyle = o.guhit2 ?? '#f2c230'; g.fillRect(0, Y(.72), g.canvas.width, Y(.68) - Y(.72));
    };
  }
  const G = oto(S, { ...o, kulay: col }); const K = G.userData.katawan;
  bumper(K, 2.62, .42, .18, .22, 1.88, M.abo()); bumper(K, -2.62, .42, .16, .22, 1.88, M.abo());
  K.add(box(.05, .22, 1.0, M.itim(), 2.64, .74, 0, { rounded: .03 }));
  ilawan(G, K, [[2.6, .82, .66, .36, .16], [2.6, .82, -.66, .36, .16]], [[-2.67, .9, .82, .16, .44], [-2.67, .9, -.82, .16, .44]], o.ilaw, o);
  salaminGilid(K, 1.12, 1.24, .95, M.itim());
  plates(K, 2.73, .42, -2.71, .7, o.plaka ?? 'UV 8821');
  // the rear door's window line and handle, a rear step
  K.add(box(.03, .03, .2, M.itim(), -2.67, 1.0, 0, { cast: false }));
  if (!amb && o.ruta !== false) {
    const rs = karatula(o.ruta ?? 'CUBAO • ANTIPOLO', 1.25, .22, { bg: '#f6efe0', ink: '#93302a', ilaw: o.ilaw ? .8 : .15 });
    rs.position.set(1.0, 1.36, .4); rs.rotation.set(0, PI / 2, 0); rs.rotateX(-.3); K.add(rs);          // a route card on the dashboard
  }
  if (amb) {
    lightbar(G, K, .55, roof, 1.5, [0xff2020, 0xffffff], { n: 3, ...o });
    const back = box(.1, .12, 1.4, M.itim(), -2.5, roof + .05, 0, { rounded: .03 }); K.add(back);
    const word = mesh(new THREE.PlaneGeometry(1.0, .2), mat('ss-amb-hood', () => std(0xffffff, { map: ctex('ss-amb-hood', 512, 102, g => { g.clearRect(0, 0, 512, 102); sulat(g, 'AMBULANSYA', 256, 51, 80, '#d8262b', true, { maxW: 490 }); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), false, false);
    word.userData.noInk = true; word.rotation.set(-PI / 2, 0, -PI / 2); word.position.set(1.95, 1.035, 0); K.add(word);
    // a stretcher inside, along the left
    K.add(box(1.8, .08, .55, M.tela(0xd9dde4), -1.55, .95, -.45, { rounded: .03 }));
    for (const x of [-2.3, -.8]) K.add(box(.05, .4, .5, M.chrome(), x, .73, -.45));
  }
  return G;
}
// ambulansya(o): a white high-roof van with red and orange bands, AMBULANSYA on the sides (and mirrored on the hood),
// blind rear windows, a stretcher, and a red / white light bar: userData.ilaw(t, on)
export const ambulansya = (o = {}) => van({ ...o, ambulansya: true, kulay: o.kulay ?? '#f4f5f2' });
function starOfLife(g, x, y, r) {
  g.save(); g.translate(x, y); g.fillStyle = '#1f5fbf';
  for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * PI / 3); g.fillRect(-r * .22, -r, r * .44, r * 2); g.restore(); }
  g.fillStyle = '#fff'; g.fillRect(-r * .05, -r * .7, r * .1, r * 1.4); g.restore();
}

// pickup({ kulay, ilaw, pinto, karga }): a double-cab pickup with an open bed (bed floor userData.kama, local), 5.3 m.
export function pickup(o = {}) {
  const col = o.kulay ?? '#d9dde2', yb = .34;
  const prof = [[-2.6, .5], [-2.64, 1.1], [1.15, 1.1], [1.8, 1.05], [2.5, .98], [2.62, .84], [2.64, .52], [2.5, yb],
    ...arko(1.75, .38, .5, yb), ...arko(-1.45, .38, .5, yb), [-2.52, yb]];
  const S = {
    key: 'pickup', W: 1.85, prof, sill: .56, belt: 1.1, xN: 1.15, xT: -.75, tail: 'kama', bedY: .86,
    panels: [[-.75, .22, 'pinto', 'pinto'], [.22, 1.15, 'pinto', 'pinto']],
    cab: [[-.74, 1.1], [1.15, 1.1], [.42, 1.76], [-.2, 1.82], [-.7, 1.8]], roofY: 1.82, tumble: .09, cPillar: .1,
    gulong: [[1.75, .38, .5], [-1.45, .38, .5]], tireW: .26, rows: [{ x: .55, n: 2 }, { x: -.38, n: 3, bench: true, likod: .55 }],
  };
  const G = oto(S, { ...o, kulay: col }); const K = G.userData.katawan;
  bumper(K, 2.62, .56, .2, .26, 1.84, M.chrome()); bumper(K, -2.66, .52, .14, .18, 1.84, M.itim());
  K.add(box(.05, .26, 1.1, M.itim(), 2.65, .8, 0, { rounded: .03 }));
  ilawan(G, K, [[2.62, .9, .64, .38, .14], [2.62, .9, -.64, .38, .14]], [[-2.64, .98, .82, .14, .3], [-2.64, .98, -.82, .14, .3]], o.ilaw, o);
  salaminGilid(K, 1.05, 1.15, .925, M.pintura(col));
  plates(K, 2.73, .56, -2.74, .6, o.plaka ?? 'PKP 3307');
  for (const [x] of S.gulong) for (const s of [-1, 1]) K.add(slab(arko(x, .38, .6, .3, 12).concat(arko(x, .38, .5, .3, 12).reverse()), s * .925 - .06, s * .925 + .06, M.itim(), .02));
  G.userData.kama = V(-1.7, .87, 0);
  if (o.karga) { for (let i = 0; i < 4; i++) K.add(box(.5, .4, .45, M.matte(['#b88a52', '#9a6b44', '#c9a06a', '#a87a48'][i]), -1.2 - (i % 2) * .6, 1.07, i < 2 ? -.4 : .35, { rounded: .02 })); }
  return G;
}

// a side wall: outer contour P with rectangular holes [x0, x1, y0, y1], extruded between z0 and z1
function pader(P, holes, z0, z1, mats, bv = 0) {
  const s = new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1])));
  for (const [x0, x1, y0, y1] of holes) s.holes.push(new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]));
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv * .8, bevelOffset: -bv * .8, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, z0 + bv);
  if (Array.isArray(mats) && mats.length === 3) {
    const [lid, side] = g.groups, half = lid.count / 2;
    g.clearGroups(); g.addGroup(lid.start, half, 2); g.addGroup(lid.start + half, half, 0); g.addGroup(side.start, side.count, 1);
  }
  return mesh(g, mats);
}
// shared rounded boxes for parts repeated many times (bus seats)
const RB = new Map();
function rbox(w, h, d, r, m, x, y, z) {
  const k = [w, h, d, r].join(',');
  if (!RB.has(k)) { const g = new RoundedBoxGeometry(w, h, d, 2, r); g.userData.keep = true; RB.set(k, g); }
  const o = mesh(RB.get(k), m); o.position.set(x, y, z); return o;
}

// ---------- the provincial bus ----------
// bus({ kulay, guhit, guhit2, pangalan, numero, ruta, ilaw, loob, aircon, salamin, hiwa, bubong, pinto, kulayUpuan }): a 12 m
// provincial bus, 2.5 m wide, 3.3 m tall (3.5 with the aircon), facing +X; the door at the front right (+Z).
// Inside: 13 rows of 2 + 2 seats (white cloths on the headrests), luggage racks, the driver at the front left.
// Window glass is light (salamin: its opacity, .4) so people seated inside show; aircon: false leaves the windows
// open (an ordinary bus, no roof unit). hiwa: true takes the right side wall off above the floor (a cut-away to film
// the inside from the side); bubong: false takes the roof off (film from above). loob: interior lights on.
// userData.upuan(row, side, k): row 0 (behind the door) to 11, 12 the back bench (k 0..4 across); side -1 left / 1
// right; k 0 the window seat, 1 the aisle seat. userData.tsuper the driver's seat, userData.pinto[0] the door
// (buksan(k)), userData.gulong, userData.preno, userData.headlight, userData.sahig (floor y = 1.1).
export const BUS = { L: 12, W: 2.5, FL: 1.1, SILL: 1.78, TOP: 2.86, ROOF: 3.3, X0: 3.9, PITCH: .8 };
export function bus(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const { W, FL, SILL, TOP, ROOF } = BUS, hw = W / 2, xF = 6, xR = -6, yb = .45;
  const col = o.kulay ?? '#f3efe6', c1 = o.guhit ?? '#1f5fbf', c2 = o.guhit2 ?? '#e0392b';
  const paint = M.pintura(col), dark = M.itim(), inner = M.matte(0xe6e1d6);
  const name = o.pangalan ?? 'BAYAN LINER', num = o.numero ?? '215';
  const liv = liveryMats(`bus-${name}-${num}-${css(c1)}-${css(c2)}`, xR, xF, ROOF + .05, col, (g, X, Y, m, ppm) => {
    const w = g.canvas.width;
    // a swoosh rising toward the front, a thin second stripe over it, a dark band along the windows
    g.fillStyle = c1; g.beginPath(); g.moveTo(0, Y(.5)); g.lineTo(0, Y(1.25)); g.bezierCurveTo(X(-1), Y(1.25), X(2), Y(1.6), w, Y(1.72)); g.lineTo(w, Y(.5)); g.fill();
    g.fillStyle = c2; g.beginPath(); g.moveTo(0, Y(1.33)); g.bezierCurveTo(X(-1), Y(1.33), X(2), Y(1.66), w, Y(1.78)); g.lineTo(w, Y(1.7)); g.bezierCurveTo(X(2), Y(1.58), X(-1), Y(1.27), 0, Y(1.27)); g.fill();
    g.fillStyle = 'rgba(40,44,56,.9)'; g.fillRect(0, Y(TOP + .04), w, Y(SILL - .04) - Y(TOP + .04));
    sulat(g, name, X(.55), Y(1.0), .42 * ppm, '#ffffff', m, { maxW: 4.4 * ppm, stroke: .06 * ppm, strokeColor: css(c1) });
    sulat(g, num, X(4.0), Y(1.45), .3 * ppm, css(c1), m);
    g.fillStyle = 'rgba(30,30,36,.85)'; g.fillRect(0, Y(.52), w, Y(.45) - Y(.52));
  });
  const L3 = [liv[0], paint, liv[1]];
  // side walls with windows; the right one has the door
  const arches = [...arko(3.7, .52, .64, yb), ...arko(-2.6, .52, .64, yb)];
  const wins = [[2.9, 4.35], [1.3, 2.75], [-.3, 1.15], [-1.9, -.45], [-3.5, -2.05], [-5.1, -3.65], [-5.78, -5.25]];
  for (const s of [-1, 1]) {
    const door = s > 0 ? [[5.45, yb], [5.45, 2.95], [4.5, 2.95], [4.5, yb]] : [];
    const P = [[xR, yb], [xR, ROOF - .1], [xF, ROOF - .1], [xF, yb], ...door, ...arches];
    const holes = wins.map(([a, b]) => [a, b, SILL, TOP]);
    if (s < 0) holes.push([4.5, 5.75, SILL - .1, TOP]);
    const z0 = s > 0 ? hw - .07 : -hw, z1 = z0 + .07;
    const mats = s > 0 ? [liv[0], paint, inner] : [inner, paint, liv[1]];
    if (s > 0 && o.hiwa) K.add(pader(band(P, -99, 99, -99, FL), [], z0, z1, mats, .02));
    else K.add(pader(P, holes, z0, z1, mats, .02));
    if (!(s > 0 && o.hiwa)) {
      if (o.aircon !== false) for (const [a, b] of wins) K.add(box(b - a, TOP - SILL, .02, M.salamin(o.salamin ?? .4), (a + b) / 2, (SILL + TOP) / 2, s * (hw - .035), { cast: false }));
      else for (const [a, b] of wins) K.add(box((b - a) * .5, (TOP - SILL) * .45, .02, M.salamin(.4), b - (b - a) * .25, TOP - (TOP - SILL) * .225, s * (hw - .05), { cast: false }));   // half-open slides
      if (s < 0) K.add(box(1.25, TOP - SILL + .1, .02, M.salamin(o.salamin ?? .4), 5.12, (SILL - .1 + TOP) / 2, -hw + .035, { cast: false }));
      for (const [a, b] of wins) K.add(box(b - a + .04, .04, .1, dark, (a + b) / 2, SILL, s * (hw - .03), { cast: false }));     // sills
    }
  }
  // the front: a lower panel with grille and lamps, a raked two-pane windshield, the route sign over it
  K.add(box(.18, 1.1, W, paint, xF - .03, yb + .55, 0, { rounded: .07 }));
  K.add(box(.05, .32, W * .66, dark, xF + .07, .95, 0, { rounded: .03 }));
  for (let k = 0; k < 4; k++) K.add(box(.02, .03, W * .62, M.chrome(), xF + .1, .84 + k * .075, 0, { cast: false }));
  K.add(box(.22, .26, W + .04, M.abo(), xF + .06, .55, 0, { rounded: .06 }));                                     // bumper
  const ws = new THREE.Group(); ws.position.set(xF - .02, 1.55, 0); ws.rotation.z = .07; K.add(ws);
  for (const s of [-1, 1]) ws.add(box(.03, 1.38, hw - .06, M.salamin(.62), 0, .69, s * (hw / 2 + .0), { cast: false }));
  ws.add(box(.06, 1.42, .06, dark, .01, .69, 0), box(.06, .06, W, dark, .01, .0, 0), box(.06, .06, W, dark, .01, 1.38, 0));
  for (const s of [-1, 1]) ws.add(box(.07, 1.42, .08, paint, .0, .69, s * (hw - .04)));
  for (const s of [-1, 1]) K.add(rod(V(xF + .03, 1.6, s * .15), V(xF - .02, 2.2, s * .55), .014, dark));        // wipers
  K.add(box(.2, ROOF - 2.98, W, paint, xF - .1, (ROOF + 2.98) / 2, 0, { rounded: .06 }));
  const sign = karatula(o.ruta ?? 'MAYNILA – BATANGAS', 2.0, .26, { bg: '#141418', ink: '#ffb52e', ilaw: o.ilaw || o.loob ? 2.2 : .9, border: 0 });
  sign.rotation.y = PI / 2; sign.position.set(xF + .01, 3.14, 0); sign.userData.noInk = true; K.add(sign);
  const plac = karatula((o.ruta ?? 'MAYNILA – BATANGAS').split(/[–-]/).pop().trim(), .7, .24, { bg: '#f6efe0', ink: '#93302a' });
  plac.rotation.y = PI / 2; plac.position.set(xF - .12, 1.72, .62); K.add(plac);
  // rabbit-ear mirrors
  for (const s of [-1, 1]) {
    const a = V(xF - .1, 2.95, s * (hw - .05)), b = V(xF + .45, 2.95, s * (hw + .12)), c = V(xF + .5, 2.45, s * (hw + .14));
    K.add(rod(a, b, .025, dark), rod(b, c, .025, dark));
    K.add(box(.06, .36, .2, dark, xF + .5, 2.3, s * (hw + .14), { rounded: .03 }));
  }
  // the back: panel, rear window, engine grille, lamps
  K.add(box(.16, 1.5, W, paint, xR + .02, yb + .75, 0, { rounded: .07 }));
  K.add(box(.04, .3, W * .7, dark, xR - .07, 1.05, 0, { rounded: .03 }));
  K.add(box(.03, .8, W - .3, M.salamin(.75), xR + .02, 2.4, 0, { cast: false }));
  K.add(box(.16, ROOF - 2.8 - .1, W, paint, xR + .02, (ROOF - .1 + 2.8) / 2, 0, { rounded: .05 }));
  for (const s of [-1, 1]) K.add(box(.16, 2.86 - 1.95, .2, paint, xR + .02, (2.86 + 1.95) / 2, s * (hw - .1)));
  K.add(box(.22, .24, W + .04, M.abo(), xR - .05, .58, 0, { rounded: .06 }));
  ilawan(G, K, [[xF + .1, .82, .82, .28, .14], [xF + .1, .82, -.82, .28, .14], [xF + .1, .82, .52, .22, .14], [xF + .1, .82, -.52, .22, .14]],
    [[xR - .07, 1.35, .98, .16, .55], [xR - .07, 1.35, -.98, .16, .55]], o.ilaw, { lakas: 140, ...o });
  // the roof and the aircon unit
  if (o.bubong !== false) {
    K.add(box(12.08, .14, W + .02, paint, 0, ROOF - .05, 0, { rounded: .06 }));
    if (o.aircon !== false) K.add(box(3.4, .24, 1.7, M.matte(0xd7d9de), .6, ROOF + .12, 0, { rounded: .1 }));
    const ceil = mesh(new THREE.PlaneGeometry(12, W - .14), inner, false, false); ceil.rotation.x = PI / 2; ceil.position.set(0, ROOF - .13, 0); K.add(ceil);
  }
  // the floor (and the body under it), the aisle runner, the steps at the door
  K.add(box(12, FL - yb - .05, W - .14, dark, 0, (FL + yb) / 2 - .02, 0));
  K.add(box(11.6, .02, W - .16, M.sahig(), 0, FL, 0, { cast: false }));
  K.add(box(10.4, .025, .42, M.matte(0x8a2f2f), -.4, FL + .005, 0, { cast: false }));
  K.add(box(.9, .3, .45, M.abo(), 4.97, .62, hw - .3), box(.9, .3, .3, M.abo(), 4.97, .92, hw - .5));
  // wheels (doubles at the back) and wells
  G.userData.gulong = [];
  for (const [x, tw] of [[3.7, .3], [-2.6, .46]]) {
    for (const s of [-1, 1]) { const w = gulong(.52, tw, { kulayRim: 0xd0d3d8, butas: 8 }); w.position.set(x, .52, s * (hw - tw / 2 - .04)); G.add(w); G.userData.gulong.push(w); }
    K.add(box(1.28, .8, W - .95, dark, x, .95, 0, { cast: false }));
  }
  // seats: 2 + 2 rows, a back bench of five, the driver's seat and wheel
  const cloth = M.tela(o.kulayUpuan ?? 0x2f4f8f), white = M.tela(0xf4f1ea), frame = M.abo();
  const seatAt = [], seatH = FL + .45;
  const one = (x, z, w = .44) => {
    K.add(rbox(.46, .12, w, .04, cloth, x, seatH - .06, z));
    const back = rbox(.12, .78, w, .05, cloth, x - .26, seatH + .34, z); back.rotation.z = .12; K.add(back);
    const cv = rbox(.14, .24, w * .8, .04, white, x - .31, seatH + .66, z); cv.rotation.z = .12; K.add(cv);
  };
  for (let r = 0; r < 12; r++) {
    const x = BUS.X0 - r * BUS.PITCH, row = [];
    for (const s of [-1, 1]) {
      for (const k of [0, 1]) { const z = s * (k ? .46 : .91); one(x, z); row.push([s, k, V(x, seatH, z)]); }
      K.add(box(.3, seatH - FL - .12, .06, frame, x, (FL + seatH - .12) / 2, s * .68, { cast: false }));
    }
    seatAt.push(row);
  }
  const bx = -5.55, bench = [];
  for (let k = 0; k < 5; k++) { const z = -.92 + k * .46; one(bx, z, .44); bench.push([0, k, V(bx, seatH, z)]); }
  seatAt.push(bench);
  // luggage racks along the sides over the windows
  for (const s of [-1, 1]) K.add(box(10.4, .05, .34, M.abo(), -.6, TOP + .1, s * (hw - .24), { cast: false }), rod(V(-5.8, TOP + .14, s * (hw - .41)), V(4.6, TOP + .14, s * (hw - .41)), .015, M.chrome(), 6));
  const drv = upuanKotse(M.tela(0x3a3f4f), .5); drv.position.set(5.05, FL, -.78); K.add(drv);
  const mw = manibela(V(5.52, FL + .78, -.78), .24, 1.0); K.add(mw);
  K.add(box(.5, .6, W - .2, dark, 5.7, FL + .3, 0, { rounded: .05 }));
  // the door: a leaf that slides back along the outside, glass in its upper half
  const D = new THREE.Group(); D.position.set(5.45, 0, hw - .02); K.add(D);
  D.add(box(.92, 1.25, .05, paint, -.47, .45 + .63, 0, { rounded: .02 }));
  D.add(box(.8, 1.0, .02, M.salamin(o.salamin ?? .4), -.47, 2.4, 0, { cast: false }));
  D.add(box(.92, .06, .06, dark, -.47, 2.93, 0), box(.06, 1.25, .06, dark, -.05, 2.3, 0), box(.06, 1.25, .06, dark, -.89, 2.3, 0));
  D.userData = { side: 1 };
  G.userData.pinto = [D];
  G.userData.buksan = k => { D.position.set(5.45 - k * .98, 0, hw - .02 + Math.min(1, k * 5) * .1); };
  if (o.pinto) G.userData.buksan(o.pinto === true ? 1 : o.pinto);
  // lights inside
  const lamp = own(std(0xffffff, { emissive: 0xfff3dc, emissiveIntensity: o.loob ? 2.2 : .15 }));
  for (const s of [-1, 1]) K.add(noInk(box(10.4, .03, .1, lamp, -.6, ROOF - .16, s * .5, { cast: false })));
  G.userData.loob = [];
  if (o.loob) for (const x of [-4, 0, 3.6]) { const l = new THREE.PointLight(0xffe9c8, o.loobLakas ?? 4, 7, 1.5); l.position.set(x, ROOF - .45, 0); K.add(l); G.userData.loob.push(l); }
  G.userData.katawan = K; G.userData.sahig = FL;
  G.userData.upuan = (row = 0, side = 1, k = 0) => {
    const r = seatAt[Math.max(0, Math.min(row, seatAt.length - 1))];
    if (row >= 12) return r[Math.max(0, Math.min(4, k))][2].clone();
    return (r.find(([s, kk]) => s === Math.sign(side || 1) && kk === (k ? 1 : 0)) ?? r[0])[2].clone();
  };
  G.userData.tsuper = V(5.05, FL + .16, -.78);
  G.userData.haba = 12; G.userData.lapad = W; G.userData.taas = ROOF;
  return G;
}

// ---------- a cargo truck ----------
// trak({ kulay, karga: 'trapal' | 'bukas' | 'kahon', kulayTrapal, pangalan, ilaw, pinto }): a cab-over cargo truck
// 7.4 m long: a flat-faced cab and a bed with wooden sides ('bukas'), the same under a canvas tarp on hoops
// ('trapal'), or a closed aluminium van box ('kahon', pangalan painted on it). userData.kama the bed floor's middle
// (local), userData.upuan(0, side) the cab bench, double rear wheels.
export function trak(o = {}) {
  const col = o.kulay ?? '#2f6fb2', yb = .6;
  const prof = [[2.0, yb], [2.0, 1.75], [3.5, 1.75], [3.72, 1.62], [3.77, .98], [3.73, yb], ...arko(2.95, .45, .56, yb)];
  const S = {
    key: 'trak', W: 2.1, prof, sill: 1.04, belt: 1.75, xN: 3.6, xT: 2.06, bevel: .07,
    panels: [[2.06, 3.6, 'pinto', 'pinto']],
    cab: [[2.02, 1.75], [3.62, 1.75], [3.52, 2.52], [3.36, 2.64], [2.1, 2.64], [2.02, 2.58]], roofY: 2.64, roofT: .13, tumble: .05, aPillar: .06, cPillar: .06,
    gulong: [[2.95, .45, .56]], tireW: .28, rows: [{ x: 2.65, n: 3, bench: true }], kulayRim: 0xe8e8e8,
  };
  const G = oto(S, { ...o, kulay: col }); const K = G.userData.katawan;
  const dark = M.itim(), hw = 1.05;
  K.add(box(.1, .8, 2.0, M.pintura(col), 2.08, 2.18, 0));                                            // cab back
  K.add(box(.06, .3, 1.7, dark, 3.8, 1.25, 0, { rounded: .03 }));                                      // grille
  for (let k = 0; k < 3; k++) K.add(box(.02, .03, 1.6, M.chrome(), 3.84, 1.16 + k * .09, 0, { cast: false }));
  K.add(box(.26, .26, 2.16, M.abo(), 3.82, .7, 0, { rounded: .06 }));                                // bumper
  ilawan(G, K, [[3.88, .9, .78, .34, .16], [3.88, .9, -.78, .34, .16]], [[-3.62, .92, .9, .2, .14], [-3.62, .92, -.9, .2, .14]], o.ilaw, o);
  salaminGilid(K, 3.5, 2.0, hw, dark);
  for (const s of [-1, 1]) K.add(box(.5, .06, .36, dark, 2.95, 1.02, s * .92));                       // step
  plates(K, 3.96, .7, -3.62, .7, o.plaka ?? 'TRK 7720');
  // chassis, rear double wheels, mud flaps
  for (const s of [-1, 1]) K.add(box(6.6, .22, .14, dark, -.3, .72, s * .45));
  G.userData.gulong.push(...[-1, 1].map(s => { const w = gulong(.45, .42, { kulayRim: 0xe8e8e8, butas: 8 }); w.position.set(-1.65, .45, s * (hw - .23)); G.add(w); return w; }));
  for (const s of [-1, 1]) K.add(box(.04, .45, .4, dark, -2.35, .55, s * .85));
  // the bed
  const kind = o.karga ?? 'trapal', by = 1.16, bx0 = -3.6, bx1 = 1.9, bl = bx1 - bx0;
  const wood = M.kahoy();
  K.add(box(bl, .14, 2.2, dark, (bx0 + bx1) / 2, by - .07, 0));
  if (kind === 'kahon') {
    const name = o.pangalan ?? 'BAYAN CARGO';
    const tx = ctex('ss-kahon-' + name, 1024, 432, g => {
      g.fillStyle = '#d9dde2'; g.fillRect(0, 0, 1024, 432);
      for (let x = 0; x < 1024; x += 32) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x, 0, 3, 432); }
      g.fillStyle = css(col); g.fillRect(0, 330, 1024, 46);
      sulat(g, name, 512, 190, 120, css(col), false, { maxW: 900 });
    });
    const side = mat('ss-kahonm-' + name, () => std(0xffffff, { map: tx, roughness: .45, metalness: .25 })), plain = M.matte(0xd9dde2);
    const b = mesh(new THREE.BoxGeometry(bl, 2.3, 2.24), [plain, plain, plain, plain, side, side]); b.position.set((bx0 + bx1) / 2, by + 1.15, 0); K.add(b);
    K.add(box(.06, 2.3, .06, dark, bx0 - .02, by + 1.15, 0));
  } else {
    // wooden sides: three planks with a gap, stakes, a front headboard
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) K.add(box(bl, .16, .06, wood, (bx0 + bx1) / 2, by + .12 + k * .2, s * 1.08));
    for (let k = 0; k < 3; k++) K.add(box(.06, .16, 2.2, wood, bx0, by + .12 + k * .2, 0));
    K.add(box(.08, 1.0, 2.2, wood, bx1 - .04, by + .5, 0));
    for (const s of [-1, 1]) for (let x = bx0 + .02; x <= bx1; x += bl / 4) K.add(box(.07, .66, .08, dark, x, by + .31, s * 1.1));
    if (kind === 'trapal') {
      const tcol = o.kulayTrapal ?? '#2f62a8';
      const sh = new THREE.Shape(); const hh = 1.55, R = .5;
      sh.moveTo(-1.13, 0); sh.lineTo(-1.13, hh - R); sh.quadraticCurveTo(-1.13, hh, -1.13 + R, hh); sh.lineTo(1.13 - R, hh); sh.quadraticCurveTo(1.13, hh, 1.13, hh - R); sh.lineTo(1.13, 0); sh.lineTo(-1.13, 0);
      const tg = new THREE.ExtrudeGeometry(sh, { depth: bl - .1, bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 2, curveSegments: 6 });
      const ttex = ctex('ss-trapal-' + tcol, 256, 256, g => { g.fillStyle = tcol; g.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 64) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 6, 256); } blot(g, 256, 256, 'rgba(255,255,255,.05)'); });
      const tm = mat('ss-trapalm-' + tcol, () => std(0xffffff, { map: ttex, roughness: .95 }));
      const tarp = mesh(tg, tm); tarp.rotation.y = PI / 2; tarp.position.set(bx0 + .05, by + .62, 0); K.add(tarp);   // extruded along +X
      // ropes across the tarp
      for (let x = bx0 + .5; x < bx1; x += 1.1) for (const s of [-1, 1]) K.add(rod(V(x, by + .55, s * 1.15), V(x, by + 1.7, s * 1.15), .012, M.matte(0xe8e0c8), 4));
    }
  }
  G.userData.kama = V((bx0 + bx1) / 2, by, 0);
  G.userData.haba = 7.5; G.userData.lapad = 2.2; G.userData.taas = kind === 'kahon' ? by + 2.3 : kind === 'trapal' ? by + 2.2 : 2.64;
  return G;
}
function blot(g, w, h, col) { const r = rng(5); for (let i = 0; i < 20; i++) { const x = r() * w, y = r() * h, rad = 10 + r() * 40; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }

// ---------- bicycles ----------
// a thin spoked wheel (a bicycle's, a kalesa's): axle along Z, roll with rotation.z
function gulongRayos(r, o = {}) {
  const G = new THREE.Group();
  const tire = mesh(new THREE.TorusGeometry(r - (o.kapal ?? .025), o.kapal ?? .025, 8, 36), o.goma ?? M.goma()); G.add(tire);
  G.add(mesh(new THREE.TorusGeometry(r - (o.kapal ?? .025) * 2 - .01, o.rimKapal ?? .012, 6, 36), o.rim ?? M.chrome()));
  const n = o.rayos ?? 16, rr = r - (o.kapal ?? .025) * 2 - .01;
  for (let k = 0; k < n; k++) { const a = k / n * PI * 2; G.add(rod(V(0, 0, (k % 2 ? 1 : -1) * (o.hub ?? .03)), V(Math.cos(a) * rr, Math.sin(a) * rr, 0), o.rayosKapal ?? .004, o.rayosMat ?? M.chrome(), 4)); }
  const hub = mesh(new THREE.CylinderGeometry(o.hubR ?? .025, o.hubR ?? .025, (o.hub ?? .03) * 2 + .02, 10), o.hubMat ?? M.abo()); hub.rotation.x = PI / 2; G.add(hub);
  G.userData.r = r;
  return G;
}
// bisikleta({ kulay, basket, ilaw }): a bicycle facing +X, 1.7 m long. userData.upuan the saddle top (a rider card
// with pose 'sakay' and view 'gilid': root.y = upuan.y - p.upoTaas), userData.manibela, userData.pedal the crank
// (rotation.z, pedalling), userData.gulong.
export function bisikleta(o = {}) {
  const G = new THREE.Group();
  const col = o.kulay ?? '#2f8a6a', fr = M.pintura(col), dark = M.itim(), r = .34;
  const A = { bb: V(0, .3, 0), sc: V(-.17, .86, 0), ht: V(.4, .9, 0), hb: V(.44, .7, 0), fa: V(.56, r, 0), ra: V(-.55, r, 0) };
  const tube = (a, b, rr = .021) => G.add(rod(a, b, rr, fr, 8));
  tube(A.bb, A.sc); tube(A.sc, A.ht); tube(A.bb, A.hb, .025); tube(A.hb, A.ht, .028);
  for (const s of [-1, 1]) {
    const z = s * .055;
    G.add(rod(V(A.bb.x, A.bb.y, z * .6), V(A.ra.x, A.ra.y, z), .013, fr, 6));
    G.add(rod(V(A.sc.x, A.sc.y - .03, z * .4), V(A.ra.x, A.ra.y, z), .012, fr, 6));
    G.add(rod(V(A.hb.x, A.hb.y, z * .5), V(A.fa.x, A.fa.y, z), .014, fr, 6));
  }
  // the seat post and saddle, the stem and handlebar with grips
  G.add(rod(A.sc, V(-.2, .95, 0), .015, M.chrome(), 6));
  G.add(box(.24, .06, .13, dark, -.22, .97, 0, { rounded: .025 }));
  G.add(rod(A.ht, V(.38, 1.04, 0), .016, M.chrome(), 6));
  const bar = [V(.3, 1.06, -.27), V(.38, 1.05, -.1), V(.38, 1.05, .1), V(.3, 1.06, .27)];
  for (let i = 0; i < 3; i++) G.add(rod(bar[i], bar[i + 1], .013, M.chrome(), 6));
  for (const s of [-1, 1]) G.add(rod(V(.3, 1.06, s * .2), V(.27, 1.065, s * .32), .02, dark, 8));
  // wheels, fenders
  G.userData.gulong = [];
  for (const p of [A.fa, A.ra]) { const w = gulongRayos(r); w.position.copy(p); G.add(w); G.userData.gulong.push(w); }
  for (const p of [A.fa, A.ra]) { const f = mesh(new THREE.TorusGeometry(r + .04, .012, 4, 20, PI * .75), M.pintura(col)); f.scale.z = 3; f.position.copy(p); f.rotation.z = p === A.fa ? PI * .2 : PI * .05; G.add(f); }
  // crank, chainring, pedals; the chain
  const C = new THREE.Group(); C.position.copy(A.bb); G.add(C);
  C.add(mesh(new THREE.TorusGeometry(.09, .012, 6, 20), M.abo()));
  for (const s of [-1, 1]) {
    const arm = box(.03, .17, .02, M.chrome(), 0, -s * .085, s * .08); C.add(arm);
    const pd = new THREE.Group(); pd.position.set(0, -s * .17, s * .12); C.add(pd);
    pd.add(box(.09, .02, .08, dark)); pd.userData.counter = true;
  }
  G.add(rod(V(0, .39, .03), V(-.55, .38, .03), .006, dark, 4), rod(V(0, .21, .03), V(-.55, .3, .03), .006, dark, 4));
  // a kickstand, a basket, a lamp
  G.add(rod(V(-.12, .3, .05), V(-.3, .02, .16), .01, dark, 4));
  if (o.basket !== false) {
    const bk = new THREE.Group(); bk.position.set(.58, .95, 0); G.add(bk);
    const wv = M.matte(0xc9a46a);
    bk.add(box(.3, .02, .36, wv, 0, -.12, 0));
    for (const [x, z, w, d] of [[.15, 0, .02, .36], [-.15, 0, .02, .36], [0, .18, .3, .02], [0, -.18, .3, .02]]) bk.add(box(w, .24, d, wv, x, 0, z));
  }
  const lamp = mesh(new THREE.CylinderGeometry(.04, .045, .07, 12), M.chrome()); lamp.rotation.z = PI / 2; lamp.position.set(.47, .98, 0); G.add(lamp);
  const lens = mesh(new THREE.CircleGeometry(.035, 12), mat('ss-bikelamp-' + !!o.ilaw, () => std(0xffffff, { emissive: 0xfff2d0, emissiveIntensity: o.ilaw ? 6 : .3 })), false); lens.rotation.y = PI / 2; lens.position.set(.51, .98, 0); lens.userData.noInk = true; G.add(lens);
  if (o.ilaw) { const gl = glowSprite(0xfff0d0, .5, .9); gl.position.set(.55, .98, 0); G.add(gl); }
  G.userData.upuan = V(-.22, 1.0, 0); G.userData.manibela = V(.32, 1.06, 0); G.userData.pedal = C;
  G.userData.padyak = t => { C.rotation.z = -t; C.children.forEach(ch => { if (ch.userData.counter) ch.rotation.z = t; }); };
  G.userData.haba = 1.75;
  return G;
}
// padyak({ kulay, kulay2, kulayBisikleta, pangalan, ilaw }): a pedicab: a bicycle with a covered sidecar on its right (+Z).
// userData.upuanSidecar the sidecar's seat (a passenger card), the rest as bisikleta.
export function padyak(o = {}) {
  const G = bisikleta({ kulay: o.kulayBisikleta ?? '#3b3f4a', basket: false, ilaw: o.ilaw });
  const col = o.kulay ?? '#d23b30', col2 = o.kulay2 ?? '#f2c230';
  const body = M.pintura(col), body2 = M.pintura(col2), dark = M.itim();
  const S = new THREE.Group(); S.position.set(-.05, 0, .78); G.add(S);
  S.add(box(1.15, .1, .74, dark, 0, .36, 0));
  S.add(box(1.15, .48, .05, body, 0, .62, .36), box(1.15, .48, .05, body, 0, .62, -.36));          // sides
  S.add(box(.05, .62, .74, body, .55, .69, 0, { rounded: .02 }), box(.05, .5, .74, body, -.56, .64, 0));   // nose, back
  S.add(box(1.17, .06, .78, body2, 0, .88, .0));
  S.add(box(.5, .08, .62, M.tela(0x7a2e2e), -.22, .55, 0, { rounded: .03 }), box(.08, .42, .62, M.tela(0x7a2e2e), -.48, .78, 0, { rounded: .03 }));
  for (const [x, z] of [[.5, .33], [.5, -.33], [-.53, .33], [-.53, -.33]]) S.add(rod(V(x, .88, z), V(x * .96, 1.62, z), .016, M.chrome(), 6));
  S.add(box(1.3, .06, .9, body2, -.02, 1.64, 0, { rounded: .03 }), box(1.32, .07, .92, body, -.02, 1.59, 0));
  if (o.pangalan !== false) { const n = karatula(o.pangalan ?? 'PADYAK NI MANG ITO', 1.0, .2, { bg: css(col2), ink: '#1a3f75', ilaw: .1 }); n.position.set(0, .62, .39); S.add(n); }
  const w = gulongRayos(.26, { rayos: 12 }); w.position.set(-.05, .26, .4); S.add(w); G.userData.gulong.push(w);
  S.add(rod(V(-.05, .26, .36), V(-.05, .36, .2), .02, dark, 6));
  G.add(rod(V(-.3, .45, .06), V(-.3, .4, .42), .02, dark, 6), rod(V(.25, .5, .06), V(.25, .42, .42), .02, dark, 6));       // the frame arms
  G.userData.upuanSidecar = V(-.27, .59, .78);
  return G;
}

// ---------- a horse carriage ----------
// kalesa({ kulay, kulay2, kulayBubong, ilaw }): a two-wheeled carriage with a curved canopy, brass lamps and shafts reaching
// forward (+X) to where the horse stands: userData.kabayo is that spot (the horse's feet, its middle; it faces +X;
// another module draws the horse). The shafts sit level at harness height. userData.kutsero the driver's seat at the
// front, userData.upuan(i) the passenger bench (i 0 left, 1 right), userData.gulong the wheels (radius .78).
export function kalesa(o = {}) {
  const G = new THREE.Group();
  const col = o.kulay ?? '#8a2a2a', col2 = o.kulay2 ?? '#e8b84a', roofC = o.kulayBubong ?? '#2b2b33';
  const body = M.pintura(col), trim = mat('ss-brass', () => std(0xd8b04a, { metalness: .6, roughness: .3 })), dark = M.itim();
  const wood = mat('ss-kalesa-kahoy', () => std(0x7a5233, { roughness: .7 })), r = .78;
  // wheels on an axle
  G.userData.gulong = [];
  for (const s of [-1, 1]) {
    const w = gulongRayos(r, { kapal: .03, rim: wood, rimKapal: .045, rayos: 14, rayosKapal: .018, rayosMat: M.pintura(col2), hub: .07, hubR: .09, hubMat: trim, goma: dark });
    w.position.set(0, r, s * .8); G.add(w); G.userData.gulong.push(w);
  }
  G.add(rod(V(0, r, -.85), V(0, r, .85), .03, dark, 6));
  // springs and the body: a floor, low sides that curve up at the back, a dash board at the front
  for (const s of [-1, 1]) G.add(box(.9, .06, .08, dark, 0, r + .1, s * .5, { rounded: .02 }));
  const fl = 1.0;
  G.add(box(1.7, .08, 1.24, wood, -.15, fl, 0));
  const side = [[-1.0, fl], [-1.0, fl + .62], [-.85, fl + .7], [-.3, fl + .45], [.65, fl + .38], [.7, fl]];
  for (const s of [-1, 1]) G.add(slab(side, s * .62 - .04, s * .62 + .04, body, .02));
  for (const s of [-1, 1]) G.add(rod(V(-.95, fl + .66, s * .66), V(.68, fl + .4, s * .66), .018, trim, 6));
  G.add(box(.08, .5, 1.24, body, -1.0, fl + .3, 0, { rounded: .02 }));
  G.add(box(.06, .62, 1.18, body, .7, fl + .3, 0, { rounded: .02 }));                         // the dash
  // passenger bench at the back, the driver's seat at the front
  G.add(box(.55, .14, 1.1, M.tela(0x5a2626), -.62, fl + .42, 0, { rounded: .04 }), box(.1, .5, 1.1, M.tela(0x5a2626), -.9, fl + .7, 0, { rounded: .04 }));
  G.add(box(.4, .3, 1.1, wood, -.62, fl + .2, 0));
  G.add(box(.36, .12, .9, M.tela(0x5a2626), .45, fl + .55, 0, { rounded: .03 }), box(.34, .45, .9, wood, .45, fl + .25, 0));
  // the canopy: posts and a curved roof with a scalloped fringe
  for (const [x, s] of [[-.98, -1], [-.98, 1], [.3, -1], [.3, 1]]) G.add(rod(V(x, fl + .55, s * .6), V(x, fl + 1.56, s * .6), .02, trim, 6));
  const rf = new THREE.CylinderGeometry(.75, .75, 1.55, 20, 1, true, PI * .14, PI * .72);
  const roof = mesh(rf, mat('ss-kalesa-bubong-' + roofC, () => std(roofC, { roughness: .8, side: THREE.DoubleSide })));
  roof.rotation.set(0, 0, PI / 2); roof.position.set(-.34, fl + 1.1, 0); G.add(roof);
  G.add(box(1.6, .05, .05, trim, -.34, fl + 1.85, 0));
  const fr = ctex('ss-palawit-' + col2, 256, 64, g => { g.clearRect(0, 0, 256, 64); g.fillStyle = css(col2); g.fillRect(0, 0, 256, 18); for (let x = 0; x < 256; x += 32) { g.beginPath(); g.arc(x + 16, 18, 16, 0, PI); g.fill(); } });
  fr.wrapS = THREE.RepeatWrapping; fr.repeat.set(5, 1);
  const frM = mat('ss-palawit-m-' + col2, () => std(0xffffff, { map: fr, transparent: true, alphaTest: .5, side: THREE.DoubleSide }));
  for (const s of [-1, 1]) { const f = mesh(new THREE.PlaneGeometry(1.55, .16), frM, false, false); f.position.set(-.34, fl + 1.35, s * .68); G.add(f); }
  // brass lamps at the front corners
  for (const s of [-1, 1]) {
    G.add(rod(V(.68, fl + .5, s * .62), V(.72, fl + .85, s * .66), .012, trim, 4));
    G.add(box(.12, .18, .12, trim, .72, fl + .93, s * .66, { rounded: .03 }));
    const gl = mesh(new THREE.BoxGeometry(.09, .12, .09), mat('ss-kalesa-ilaw-' + !!o.ilaw, () => std(0xfff2d0, { emissive: 0xffc870, emissiveIntensity: o.ilaw ? 3 : .3 }))); gl.position.set(.72, fl + .93, s * .66); gl.userData.noInk = true; G.add(gl);
    if (o.ilaw) { const gs = glowSprite(0xffc870, .7, .8); gs.position.set(.72, fl + .93, s * .66); G.add(gs); }
  }
  // the shafts, level at harness height, to a crossbar
  for (const s of [-1, 1]) G.add(rod(V(.4, fl - .05, s * .58), V(3.3, 1.1, s * .42), .03, wood, 8));
  G.add(rod(V(3.3, 1.1, -.42), V(3.3, 1.1, .42), .025, wood, 6));
  G.add(box(.25, .04, .5, wood, -1.1, fl - .15, 0));                                          // a step at the back
  G.userData.kabayo = V(2.35, 0, 0);
  G.userData.kutsero = V(.45, fl + .61, 0);
  G.userData.upuan = (i = 0) => V(-.6, fl + .49, i ? .28 : -.28);
  G.userData.haba = 4.4;
  return G;
}

// ---------- boats ----------
// a hull surface: x along the boat, half-width w(x), deck height top(x), depth below it d(x); the cross-section is a U
// (pow 1) or a box (pow < 1). Its UVs: u along, v round from one gunwale (0) under the keel (.5) to the other (1).
function kaskoGeo(L, w, top, d, pw = 1, ni = 48, nj = 16) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= ni; i++) {
    const x = -L / 2 + L * i / ni;
    for (let j = 0; j <= nj; j++) {
      const th = PI * j / nj, s = Math.sin(th);
      pos.push(x, top(x) - d(x) * Math.pow(s, pw), w(x) * Math.cos(th));
      uv.push(i / ni, j / nj);
    }
  }
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * (nj + 1) + j, b = a + nj + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const tKasko = (c, s1, s2, bottom) => ctex(`ss-kasko-${c}-${s1}-${s2}-${bottom}`, 64, 256, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  g.fillStyle = bottom; g.fillRect(0, h * .3, w, h * .4);
  for (const k of [0, 1]) { const y0 = k ? h * .9 : 0; g.fillStyle = s1; g.fillRect(0, y0, w, h * .1); g.fillStyle = s2; g.fillRect(0, k ? h * .87 : h * .1, w, h * .03); }
});
// bangka({ kulay, guhit, guhit2, kulayLoob, pangalan, makina, kulayMakina, bubong, haba }): a wooden outrigger boat 7.6 m long floating with its
// waterline at y = 0: bamboo outriggers on both sides on three curved crossbeams, plank seats (userData.upuan[i],
// bow to stern, i 0..3), a small engine with a long-tail propeller at the stern when makina (userData.elisi spins
// about X: rotation.x), a light roof on posts when bubong. userData.tumba(t) rocks it on the water (call each frame).
export function bangka(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const L = o.haba ?? 7.6, W = .95, col = o.kulay ?? '#f3f0e8', s1 = o.guhit ?? '#2b6cb5', s2 = o.guhit2 ?? '#e8b23a';
  const w = x => W / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * x / L), 2.2)), .55);
  const top = x => .38 + .5 * Math.pow(Math.abs(2 * x / L), 4) * (x > 0 ? 1.2 : .8);
  const d = x => .62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * x / L), 3)), .4);
  const geo = kaskoGeo(L, w, top, d, 1);
  const outM = mat(`ss-kaskom-${col}-${s1}-${s2}`, () => std(0xffffff, { map: tKasko(col, s1, s2, '#9a3a2a'), roughness: .55 }));
  K.add(mesh(geo, outM));
  const inn = mesh(geo, mat('ss-kasko-loob-' + (o.kulayLoob ?? '#cfdcd8'), () => std(o.kulayLoob ?? '#cfdcd8', { roughness: .9, side: THREE.BackSide }))); K.add(inn);
  // short decks at the bow and the stern
  for (const [x0, x1] of [[L / 2 - 1.5, L / 2 - .05], [-L / 2 + .05, -L / 2 + 1.0]]) {
    const pl = []; for (let i = 0; i <= 10; i++) { const x = x0 + (x1 - x0) * i / 10; pl.push([x, w(x) - .01]); } for (let i = 10; i >= 0; i--) { const x = x0 + (x1 - x0) * i / 10; pl.push([x, -w(x) + .01]); }
    const dk = mesh(new THREE.ShapeGeometry(new THREE.Shape(pl.map(p => new THREE.Vector2(p[0], p[1])))), mat('ss-bangka-deck-' + s1, () => std(s1, { roughness: .7, side: THREE.DoubleSide })), false, true);
    dk.rotation.x = PI / 2; dk.position.y = top((x0 + x1) / 2) - .03; K.add(dk);
  }
  // the gunwale rail and the bow and stern posts
  const wood = mat('ss-bangka-kahoy', () => std(0x6b4a30, { roughness: .8 }));
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 24; i++) { const x = -L / 2 + .05 + (L - .1) * i / 24; pts.push(V(x, top(x) + .01, s * w(x))); } K.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .03, 5), wood)); }
  K.add(rod(V(L / 2 - .02, top(L / 2) - .2, 0), V(L / 2 + .2, top(L / 2) + .25, 0), .045, M.pintura(s1), 6));
  K.add(rod(V(-L / 2 + .02, top(-L / 2) - .2, 0), V(-L / 2 - .12, top(-L / 2) + .15, 0), .04, M.pintura(s1), 6));
  // plank seats
  G.userData.upuan = [];
  for (const x of [2.0, .8, -.4, -1.6]) { K.add(box(.22, .05, w(x) * 2 + .04, wood, x, .3, 0)); G.userData.upuan.push(V(x, .33, 0)); }
  // outriggers: crossbeams (tarik) arching over the hull, bent struts down to the bamboo floats (katig)
  const bam = M.kawayan(), span = 2.35;
  for (const x of [1.9, .1, -1.7]) {
    const pts = []; for (let i = 0; i <= 12; i++) { const z = -span + 2 * span * i / 12; pts.push(V(x, .62 + .12 * (1 - Math.pow(z / span, 2)), z)); }
    K.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .045, 6), bam));
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([V(x, .62, s * span), V(x, .45, s * (span + .08)), V(x, .2, s * (span + .03)), V(x, .06, s * span)]);
      K.add(mesh(new THREE.TubeGeometry(c, 10, .025, 5), wood));
    }
  }
  for (const s of [-1, 1]) {
    const fl = 5.6, pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, x = -fl / 2 + fl * t, e = Math.pow(Math.abs(2 * t - 1), 6); pts.push(V(x, .02 + e * .32, s * span)); }
    K.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .085, 8), bam));
    for (let i = 1; i < 6; i++) { const r = mesh(new THREE.TorusGeometry(.088, .012, 4, 10), mat('ss-kawayan-buko', () => std(0x9a8448, { roughness: .8 }))); r.rotation.y = PI / 2; r.position.set(-2.5 + i * .85, .02, s * span); K.add(r); }
  }
  // the engine and long-tail propeller
  if (o.makina !== false) {
    const eng = new THREE.Group(); eng.position.set(-2.4, .25, 0); K.add(eng);
    eng.add(box(.55, .38, .4, M.pintura(o.kulayMakina ?? '#c8352b'), 0, .19, 0, { rounded: .05 }));
    eng.add(box(.3, .12, .3, M.abo(), .05, .44, 0, { rounded: .03 }));
    eng.add(rod(V(.1, .38, .12), V(.1, .9, .12), .025, M.itim(), 6));
    eng.add(mesh(new THREE.TorusGeometry(.12, .03, 6, 14), M.itim()).translateX(.28).translateY(.2).rotateY(PI / 2));
    const sh0 = V(-L / 2 + .4, .38, 0), sh1 = V(-L / 2 - 1.1, -.28, 0);
    K.add(rod(sh0, sh1, .025, M.abo(), 6));
    const E = new THREE.Group(); E.position.copy(sh1); E.rotation.z = Math.atan2(sh1.y - sh0.y, sh1.x - sh0.x) - PI; K.add(E);
    for (let k = 0; k < 3; k++) { const b = box(.03, .2, .08, M.chrome(), 0, 0, 0); b.geometry.translate(0, .1, 0); b.rotation.x = k * PI * 2 / 3; E.add(b); }
    G.userData.elisi = E;
  }
  if (o.bubong) {
    for (const x of [1.4, -1.0]) for (const s of [-1, 1]) K.add(rod(V(x, .35, s * .38), V(x, 1.85, s * .4), .02, wood, 5));
    K.add(box(3.0, .06, 1.15, M.pintura(s1), .2, 1.88, 0, { rounded: .03 }));
  }
  // its name on the bow, both sides
  if (o.pangalan !== false) for (const s of [-1, 1]) {
    const name = o.pangalan ?? 'MARIA', n = mesh(new THREE.PlaneGeometry(.9, .18), mat('ss-bangka-pangalan-' + name, () => std(0xffffff, { map: ctex('ss-bangka-pan-' + name, 512, 102, g => { g.clearRect(0, 0, 512, 102); sulat(g, name, 256, 51, 76, '#1d2244', false, { maxW: 480 }); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), false, false);
    n.userData.noInk = true; const x = L / 2 - 1.3; n.position.set(x, top(x) - .12, s * (w(x) + .012)); n.rotation.y = s > 0 ? 0 : PI; n.rotation.y += s * Math.atan2(w(x + .1) - w(x - .1), .2) * -1; K.add(n);
  }
  G.userData.katawan = K;
  G.userData.tumba = (t, k = 1) => { K.rotation.x = Math.sin(t * 1.3) * .035 * k; K.rotation.z = Math.sin(t * .9 + 1) * .02 * k; K.position.y = Math.sin(t * 1.7) * .03 * k; };
  G.userData.haba = L + 1.5; G.userData.lapad = span * 2;
  return G;
}
// alon({ haba, lapad, n }): white ripple rings spreading on the water around something floating (an ellipse haba x
// lapad); userData.update(t). Put it at the water's height (+.01).
export function alon(o = {}) {
  const G = new THREE.Group(); const n = o.n ?? 4, a = (o.haba ?? 8) / 2, b = (o.lapad ?? 3) / 2;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const m = own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, depthWrite: false }));
    const r = mesh(new THREE.RingGeometry(.96, 1, 64), m, false, false); r.rotation.x = -PI / 2; r.userData.noInk = true; r.renderOrder = 3; G.add(r); rings.push(r);
  }
  G.userData.update = t => rings.forEach((r, i) => {
    const f = (t * (o.bilis ?? .22) + i / n) % 1, k = 1 + f * (o.abot ?? 1.2);
    r.scale.set(a * k, b * k + f * a * .3, 1); r.material.opacity = (o.lakas ?? .55) * (1 - f) * Math.min(1, f * 6);
  });
  G.userData.update(0);
  return G;
}

// lantsa({ kulay, guhit, pangalan, ilaw }): a small passenger ferry 13 m long: a hull with a raised bow floating at
// y = 0, a long cabin with open windows and benches (userData.upuan(row, side), rows 0..5), an open upper deck with
// rails and life rings, a wheelhouse at the front, a mast with a flag. userData.tumba(t) rocks it.
export function lantsa(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const L = 13, W = 3.6, col = o.kulay ?? '#f3f0e8', s1 = o.guhit ?? '#1f5fbf';
  const w = x => { const t = (x + L / 2) / L; return W / 2 * (t > .72 ? Math.pow(Math.max(0, (1 - t) / .28), .6) : .88 + .12 * Math.min(1, t * 5)); };
  const top = x => 1.0 + .7 * Math.pow(Math.max(0, (x - 2) / (L / 2 - 2)), 2);
  const d = x => 1.25 - .2 * Math.max(0, (x - 3) / 3.5);
  const geo = kaskoGeo(L, w, top, d, .45, 56, 16);
  K.add(mesh(geo, mat(`ss-lantsam-${col}-${s1}`, () => std(0xffffff, { map: tKasko(col, s1, '#e8b23a', '#7a2a2a'), roughness: .5 }))));
  K.add(mesh(geo, mat('ss-lantsa-loob', () => std(0x6a6f78, { roughness: .9, side: THREE.BackSide }))));
  // the transom (the flat stern) and the deck
  const sec = []; for (let j = 0; j <= 16; j++) { const th = PI * j / 16; sec.push(new THREE.Vector2(w(-L / 2) * Math.cos(th), top(-L / 2) - d(-L / 2) * Math.pow(Math.sin(th), .45))); }
  const tr = mesh(new THREE.ShapeGeometry(new THREE.Shape(sec)), mat('ss-lantsa-transom-' + s1, () => std(s1, { roughness: .6, side: THREE.DoubleSide }))); tr.rotation.y = -PI / 2; tr.position.x = -L / 2; K.add(tr);
  const plan = []; for (let i = 0; i <= 40; i++) { const x = -L / 2 + L * i / 40; plan.push(new THREE.Vector2(x, w(x) - .02)); } for (let i = 40; i >= 0; i--) { const x = -L / 2 + L * i / 40; plan.push(new THREE.Vector2(x, -w(x) + .02)); }
  const deck = mesh(new THREE.ShapeGeometry(new THREE.Shape(plan)), mat('ss-lantsa-deck', () => std(0x9a7a58, { map: T.kahoy(), roughness: .9, side: THREE.DoubleSide })), false, true);
  deck.rotation.x = PI / 2; deck.position.y = 1.0; K.add(deck);
  // the cabin: posts, a waist wall, open windows, a roof that is the upper deck
  const cx0 = -5.6, cx1 = 3.2, cw = 1.55, roofY = 3.15, paint = M.pintura(col), band2 = M.pintura(s1);
  for (const s of [-1, 1]) {
    K.add(box(cx1 - cx0, .9, .08, paint, (cx0 + cx1) / 2, 1.45, s * cw));
    K.add(box(cx1 - cx0, .12, .1, band2, (cx0 + cx1) / 2, 1.95, s * cw));
    for (let x = cx0; x <= cx1 + .01; x += (cx1 - cx0) / 6) K.add(box(.12, roofY - 1.9, .12, paint, x, (roofY + 1.9) / 2, s * cw));
    K.add(box(cx1 - cx0, .3, .09, paint, (cx0 + cx1) / 2, roofY - .15, s * cw));
  }
  K.add(box(.1, roofY - 1.0, cw * 2, paint, cx1, (roofY + 1) / 2, 0));
  K.add(box(.1, 1.0, cw * 2, paint, cx0, 1.5, 0));
  K.add(box(cx1 - cx0 + .6, .12, cw * 2 + .5, paint, (cx0 + cx1) / 2, roofY + .06, 0, { rounded: .04 }));
  K.add(box(cx1 - cx0 + .62, .1, cw * 2 + .52, band2, (cx0 + cx1) / 2, roofY - .03, 0));
  // benches facing forward, two each side of an aisle
  const seat = M.tela(0x2f6fb2), rows = [];
  for (let r = 0; r < 6; r++) {
    const x = 2.4 - r * 1.25, row = [];
    for (const s of [-1, 1]) { K.add(box(.42, .08, 1.0, seat, x, 1.45, s * .85), box(.08, .45, 1.0, seat, x - .22, 1.7, s * .85), box(.3, .42, .9, M.abo(), x, 1.2, s * .85)); row.push(V(x, 1.49, s * .85)); }
    rows.push(row);
  }
  // the upper deck: rails, life rings, a wheelhouse at the front and a mast with a flag
  for (const s of [-1, 1]) {
    K.add(rod(V(cx0 - .2, roofY + .9, s * (cw + .2)), V(cx1 + .2, roofY + .9, s * (cw + .2)), .025, M.chrome(), 6));
    for (let x = cx0; x <= cx1 + .01; x += 1.1) K.add(rod(V(x, roofY + .1, s * (cw + .2)), V(x, roofY + .9, s * (cw + .2)), .02, M.chrome(), 4));
    for (const x of [-3.6, -.6, 2.2]) { const ring = mesh(new THREE.TorusGeometry(.28, .08, 8, 18), mat('ss-salbabida', () => std(0xf26a1c, { roughness: .6 }))); ring.position.set(x, 2.45, s * (cw + .09)); K.add(ring); }
  }
  const wh = new THREE.Group(); wh.position.set(2.2, roofY + .12, 0); K.add(wh);
  wh.add(box(1.6, 1.3, 2.1, paint, 0, .65, 0, { rounded: .05 }));
  wh.add(box(.04, .55, 1.8, M.salamin(.7), .81, .85, 0, { cast: false }));
  for (const s of [-1, 1]) wh.add(box(1.2, .5, .04, M.salamin(.7), 0, .85, s * 1.06, { cast: false }));
  wh.add(box(1.8, .1, 2.3, band2, 0, 1.36, 0, { rounded: .03 }));
  K.add(rod(V(1.6, roofY + 1.4, 0), V(1.6, roofY + 3.2, 0), .04, M.abo(), 6));
  const flag = mesh(new THREE.PlaneGeometry(.7, .42), mat('ss-bandila', () => std(0xffffff, { map: ctex('ss-bandila', 128, 76, g => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 128, 38); g.fillStyle = '#d8262b'; g.fillRect(0, 38, 128, 38); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(60, 38); g.lineTo(0, 76); g.fill(); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(18, 38, 8, 0, 7); g.fill(); }), side: THREE.DoubleSide })), false, false);
  flag.position.set(1.22, roofY + 2.95, 0); K.add(flag); G.userData.bandila = flag;
  // a name on the bow, a bow rail, lights
  for (const s of [-1, 1]) {
    const name = o.pangalan ?? 'MV BAYAN', n = mesh(new THREE.PlaneGeometry(2.4, .4), mat('ss-lantsa-pan-' + name, () => std(0xffffff, { map: ctex('ss-lantsa-pan-' + name, 1024, 170, g => { g.clearRect(0, 0, 1024, 170); sulat(g, name, 512, 85, 130, '#1d2244', false, { maxW: 980 }); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), false, false);
    n.userData.noInk = true; n.position.set(3.6, 1.3, s * (w(3.6) + .02)); n.rotation.y = s > 0 ? -.08 : PI + .08; K.add(n);
    const pts = []; for (let i = 0; i <= 10; i++) { const x = 3.6 + (L / 2 - 3.6) * i / 10; pts.push(V(x, top(x) + .7, s * Math.max(.05, w(x) - .1))); }
    K.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .025, 5), M.chrome()));
  }
  if (o.ilaw) for (const [x, y, c] of [[1.6, roofY + 3.2, 0xffffff], [cx0, roofY + .5, 0xffffff]]) { const g = glowSprite(c, 1.0, .9); g.position.set(x, y, 0); K.add(g); }
  G.userData.katawan = K;
  G.userData.upuan = (row = 0, side = 1) => rows[Math.max(0, Math.min(5, row))][side < 0 ? 0 : 1].clone();
  G.userData.tumba = (t, k = 1) => { K.rotation.x = Math.sin(t * 1.1) * .02 * k; K.rotation.z = Math.sin(t * .7 + 1) * .012 * k; K.position.y = Math.sin(t * 1.4) * .04 * k; };
  G.userData.haba = L; G.userData.lapad = W;
  return G;
}

// ---------- aircraft ----------
// a fuselage: a lathe of radius r(x) from xT (tail) to xN (nose) laid along X, its centre line raised by off(x) (the
// tail sweeps up), centre height y0. UVs: u round (0 the +Z side, .25 under, .5 the -Z side, .75 on top), v along
// (0 at the tail, 1 at the nose), so a livery canvas paints stripes and windows by angle and length.
function katawanLipad(xT, xN, r, off, y0, n = 90, seg = 40) {
  const pts = []; for (let j = 0; j < n; j++) { const x = xT + (xN - xT) * j / (n - 1); pts.push(new THREE.Vector2(Math.max(.001, r(x)), x)); }
  const g = new THREE.LatheGeometry(pts, seg); g.rotateZ(-PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + off(x) + y0); }
  g.computeVertexNormals();
  return g;
}
// a livery canvas for such a fuselage: draw(g, U(alpha, side), Y(x), W, H); alpha the angle above the side's middle
function liveryLipad(key, xT, xN, base, draw, W = 512, H = 2048) {
  const t = ctex('ss-lipad-' + key, W, H, g => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const U = (a, side) => side > 0 ? (((-a / (2 * PI)) % 1) + 1) % 1 * W : (.5 + a / (2 * PI)) * W;
    const Y = x => (1 - (x - xT) / (xN - xT)) * H;
    draw(g, U, Y, W, H);
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
// a band of angle a0..a1 on one side between x0 and x1 (wrapping across u = 0 on the +Z side)
function bandLipad(g, U, Y, W, side, a0, a1, x0, x1, col, round = 0) {
  g.fillStyle = col;
  let u0 = U(a1, side), u1 = U(a0, side); if (side < 0) [u0, u1] = [U(a0, side), U(a1, side)];
  const y0 = Y(x1), y1 = Y(x0);
  const rect = (a, b) => { if (round) { g.beginPath(); g.roundRect(a, y0, b - a, y1 - y0, round); g.fill(); } else g.fillRect(a, y0, b - a, y1 - y0); };
  if (u1 < u0) { rect(u0, W); rect(0, u1); rect(u0 - W, u1); } else { rect(u0, u1); rect(u0 + W, u1 + W); rect(u0 - W, u1 - W); }
}
// text along a fuselage side, reading nose-right on +Z and nose-left on -Z
function sulatLipad(g, U, Y, text, side, a, x, size, col, o = {}) {
  g.save(); g.translate(U(a, side), Y(x)); g.rotate(side > 0 ? -PI / 2 : PI / 2);
  sulat(g, text, 0, 0, size, col, false, o); g.restore();
}
// a planform (x, span) extruded thin and laid flat: shape y -> +Z, thickness downward from y = 0
function pakpak(P, th, m, bv = .06) {
  const s = new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, th - 2 * bv), bevelEnabled: true, bevelThickness: bv, bevelSize: bv * .9, bevelOffset: -bv * .9, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, bv); g.rotateX(PI / 2);
  return mesh(g, m);
}
// blinking aircraft lights: a coloured glow at p (kind 'nav' steady, 'beacon' red pulse, 'strobe' white double flash)
function ilawLipad(G, list, p, col, kind, size = 1.4) {
  const s = glowSprite(col, size, 0); s.position.copy(p); G.add(s);
  const core = mesh(new THREE.SphereGeometry(size * .05, 8, 6), own(std(col, { emissive: col, emissiveIntensity: .5 })), false, false); core.position.copy(p); core.userData.noInk = true; G.add(core);
  list.push({ s, core, kind, size });
}
function kurapLipad(list, t, on) {
  for (const L of list) {
    let k = 0;
    if (L.kind === 'nav') k = 1;
    else if (L.kind === 'beacon') k = Math.max(0, Math.sin(t * PI * 2 * .9)) ** 6;
    else { const f = (t * .85) % 1; k = (f < .05 || (f > .12 && f < .17)) ? 1 : 0; }
    k *= on;
    L.s.material.opacity = Math.min(1, .15 * on + k); L.s.scale.setScalar(L.size * (L.kind === 'strobe' ? 1 + k * 1.5 : 1));
    L.core.material.emissiveIntensity = .5 + k * 6;
  }
}

// eroplano({ kulay, guhit, guhit2, pangalan, gulong, ilaw, laki }): a twin-engine passenger jet at real size (37.5 m
// long, 34 m span, 11.7 m tall), facing +X. The origin is on the ground under the main wheels, so rotation.z pitches it
// nose-up about them (a take-off). gulong: false folds the landing gear (userData.gear(k): 1 down .. 0 up).
// userData.ilaw(t, on) blinks the beacons and wingtip strobes (red left, green right; on 0..1); ilaw: true also turns
// on the landing lights (userData.headlight). userData.elisi[] the two fans (rotation.x), userData.ikot(t) spins them.
// laki scales the whole plane (keep 1 to be believable next to people).
export function eroplano(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const R = 2.0, Y0 = 3.45, xT = -20.1, xN = 17.4, c1 = o.guhit ?? '#1f5fbf', c2 = o.guhit2 ?? '#e8b23a', base = o.kulay ?? '#f6f6f2';
  const name = o.pangalan ?? 'BAYAN AIR';
  const r = x => x > 11 ? R * Math.pow(Math.max(0, 1 - Math.pow((x - 11) / (xN - 11), 2.3)), 1 / 2.3) : x < -7.5 ? R * (1 - .9 * Math.pow((-7.5 - x) / (-7.5 - xT), 1.25)) : R;
  const off = x => x < -7.5 ? (R - r(x)) * .93 : x > 11 ? -(R - r(x)) * .3 : 0;
  const tex = liveryLipad(`jet-${name}-${c1}-${c2}-${base}`, xT, xN, base, (g, U, Y, W) => {
    for (const s of [-1, 1]) {
      bandLipad(g, U, Y, W, s, -.95, -.45, xT, xN, '#c9ccd2');                 // grey belly
      bandLipad(g, U, Y, W, s, -.3, -.08, xT + 2, xN - 2.5, c1);              // the cheatline
      bandLipad(g, U, Y, W, s, -.38, -.33, xT + 3, xN - 3, c2);
      for (let x = 10.4; x > -7.2; x -= .54) if (Math.abs(x - 2.1) > .5) bandLipad(g, U, Y, W, s, .18, .38, x - .17, x + .17, '#2c3646', 6);
      for (const [a, b] of [[12.1, 12.95], [-7.6, -6.85]]) { g.strokeStyle = '#9aa0aa'; g.lineWidth = 3; const u0 = U(.55, s), u1 = U(-.25, s); g.strokeRect(Math.min(u0, u1), Y(b), Math.abs(u1 - u0), Y(a) - Y(b)); }
      bandLipad(g, U, Y, W, s, .3, .62, 14.9, 15.5, '#2c3646', 4);             // cockpit side windows
      bandLipad(g, U, Y, W, s, .55, .95, 15.6, 16.15, '#2c3646', 4);           // windshield
      sulatLipad(g, U, Y, name, s, .8, 1.0, 72, c1, { maxW: 900 });
    }
  });
  const fus = mesh(katawanLipad(xT, xN, r, off, Y0), mat('ss-jetm-' + tex.uuid, () => std(0xffffff, { map: tex, roughness: .35, metalness: .1 })));
  K.add(fus);
  const white = M.pintura(base), grey = M.matte(0xc9ccd2), dark = M.itim();
  // wings with a little dihedral, winglets, flap-track pods
  const wy = Y0 - R * .62, wingP = [[3.0, 1.0], [-6.7, 17.0], [-8.4, 17.0], [-3.2, 5.8], [-4.3, 1.0]];
  for (const s of [-1, 1]) {
    const Wg = new THREE.Group(); Wg.position.set(0, wy, 0); Wg.scale.z = s; Wg.rotation.x = s * -.09; K.add(Wg);
    Wg.add(pakpak(wingP, .42, white, .13));
    const wl = slab([[-6.6, 0], [-8.4, 0], [-8.9, 2.2], [-8.1, 2.2]], -.05, .05, M.pintura(c1), .02); wl.position.set(0, 0, 17.0); Wg.add(wl);
    for (const z of [7.5, 11.5, 14.6]) { const x = -3.2 - (z - 5.8) * (5.2 / 11.2); const pod = mesh(new THREE.SphereGeometry(.22, 10, 6), grey); pod.scale.set(4, 1, 1); pod.position.set(x, -.5, z); Wg.add(pod); }
  }
  // the two engines under the wings, their fans spinning
  const elisi = [];
  const nac = [[.2, -2.7], [.42, -2.4], [.66, -1.9], [.86, -1.1], [1.02, .4], [1.05, 1.5], [.98, 2.15]].map(([rr, x]) => new THREE.Vector2(rr, x));
  for (const s of [-1, 1]) {
    const E = new THREE.Group(); E.position.set(1.0, wy - 1.4, s * 5.8); K.add(E);
    const ng = new THREE.LatheGeometry(nac, 28); ng.rotateZ(-PI / 2);
    E.add(mesh(ng, mat('ss-nacelle', () => std(0xe9eaee, { roughness: .35, metalness: .25, side: THREE.DoubleSide }))));
    const lip = mesh(new THREE.TorusGeometry(.95, .07, 8, 28), M.chrome()); lip.rotation.y = PI / 2; lip.position.x = 2.15; E.add(lip);
    const face = mesh(new THREE.CircleGeometry(.92, 28), dark, false, false); face.rotation.y = PI / 2; face.position.x = 1.7; E.add(face);
    const F = new THREE.Group(); F.position.x = 1.78; E.add(F);
    const sp = mesh(new THREE.ConeGeometry(.3, .55, 16), M.chrome()); sp.rotation.z = -PI / 2; sp.position.x = .2; F.add(sp);
    for (let k = 0; k < 14; k++) { const b = box(.04, .62, .14, M.abo(), 0, 0, 0, { cast: false }); b.geometry.translate(0, .55, 0); b.rotation.x = k / 14 * PI * 2; b.rotateY(.35); F.add(b); }
    elisi.push(F);
    const cone = mesh(new THREE.ConeGeometry(.42, 1.0, 16), grey); cone.rotation.z = PI / 2; cone.position.x = -2.9; E.add(cone);
    K.add(box(3.2, 1.1, .3, white, .3, wy - .7, s * 5.8, { rounded: .1 }));             // pylon
    E.add(box(1.2, .06, .5, M.pintura(c1), .9, 1.0, 0, { cast: false }));
  }
  // the tail: stabilisers and a fin carrying the airline's mark
  for (const s of [-1, 1]) { const H = new THREE.Group(); H.scale.z = s; H.position.y = Y0 + 1.1; H.rotation.x = s * -.1; H.add(pakpak([[-15.6, .3], [-19.0, 6.3], [-20.0, 6.3], [-19.0, .3]], .24, white, .08)); K.add(H); }
  const finP = [[-13.6, 0], [-18.3, 6.4], [-20.1, 6.4], [-19.9, 0]];
  const finLiv = liveryMats(`jetfin-${c1}-${c2}`, -20.2, -13.5, 6.5, base, (g, X, Y, m, ppm) => {
    g.fillStyle = c1; g.beginPath(); g.moveTo(X(-13.6), Y(0)); g.lineTo(X(-18.3), Y(6.4)); g.lineTo(X(-20.2), Y(6.4)); g.lineTo(X(-20.2), Y(0)); g.fill();
    g.fillStyle = c2; g.beginPath(); g.arc(X(-17.9), Y(3.5), 1.05 * ppm, 0, PI * 2); g.fill();
    g.strokeStyle = base; g.lineWidth = .22 * ppm; g.beginPath(); g.moveTo(X(-19.4), Y(2.3)); g.bezierCurveTo(X(-18.6), Y(3.0), X(-17.6), Y(1.7), X(-16.6), Y(2.6)); g.stroke();
  });
  const fin = slab(finP, -.2, .2, [finLiv[0], white, finLiv[1]], .07); fin.position.y = Y0 + 1.82; K.add(fin);
  // landing gear: a nose leg and two main legs with double wheels; userData.gear(k) folds them
  const gears = [];
  const leg = (x, z, top, rr, fold) => {
    const P = new THREE.Group(); P.position.set(x, top, z); K.add(P);
    P.add(rod(V(0, 0, 0), V(0, -(top - rr - .05), 0), .13, M.chrome(), 8));
    for (const dz of [-.36, .36]) { const w = gulong(rr, .34, { kulayRim: 0xb9bdc4, butas: 6 }); w.position.set(0, -(top - rr), dz); P.add(w); }
    P.add(rod(V(0, -(top - rr), -.4), V(0, -(top - rr), .4), .06, M.abo(), 6));
    gears.push({ P, fold });
  };
  leg(12.6, 0, Y0 - R * .8, .42, [0, 0, 1]);
  for (const s of [-1, 1]) leg(0, s * 3.9, wy - .3, .58, [s, 0, 0]);
  G.userData.gear = k => gears.forEach(({ P, fold }) => { const a = (1 - k) * 1.55; P.rotation.set(fold[0] * a, 0, fold[2] * a); P.visible = k > .03; });
  G.userData.gear(o.gulong === false ? 0 : 1);
  // lights
  const lights = [];
  for (const s of [-1, 1]) { const tip = V(-7.6, wy + .1 + 17 * .09, s * 17.05); ilawLipad(K, lights, tip, s < 0 ? 0xff2a2a : 0x2aff6a, 'nav', 1.6); ilawLipad(K, lights, tip.clone().add(V(-.6, 0, 0)), 0xffffff, 'strobe', 2.2); }
  ilawLipad(K, lights, V(xT + .1, Y0 + off(xT) + .1, 0), 0xffffff, 'nav', 1.2);
  ilawLipad(K, lights, V(1.5, Y0 + R + .12, 0), 0xff3020, 'beacon', 1.8);
  ilawLipad(K, lights, V(-1.0, Y0 - R - .12, 0), 0xff3020, 'beacon', 1.8);
  if (o.ilaw) {
    for (const s of [-1, 1]) { const g = glowSprite(0xfff4dc, 3.2, .95); g.position.set(2.2, wy - .2, s * 2.6); K.add(g); }
    const nl = glowSprite(0xfff4dc, 2.2, .9); nl.position.set(12.9, 1.6, 0); K.add(nl);
    const sl = new THREE.SpotLight(0xfff0d8, o.lakas ?? 900, 160, .32, .5, 1.4); sl.position.set(4, wy, 0); sl.target.position.set(60, -2, 0); K.add(sl, sl.target); G.userData.headlight = sl;
  }
  G.userData.ilaw = (t, on = 1) => kurapLipad(lights, t, on);
  G.userData.ilaw(0, o.ilaw ? 1 : 0);
  G.userData.elisi = elisi;
  G.userData.ikot = (t, bilis = 1) => elisi.forEach(F => { F.rotation.x = t * 9 * bilis; });
  G.userData.katawan = K;
  if (o.laki) G.scale.setScalar(o.laki);
  G.userData.haba = 37.5; G.userData.lapad = 34; G.userData.taas = 11.7;
  return G;
}

// a spinning-propeller blur: a pale disc that shows as the blades go fast
function blurDisc(r, m) { const d = mesh(new THREE.CircleGeometry(r, 40), m, false, false); d.userData.noInk = true; return d; }
const blurMat = (c = 0xdfe6ee) => own(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));

// maliitNaEroplano({ kulay, guhit, guhit2, rehistro, ilaw }): a four-seat high-wing propeller plane (8.3 m long,
// 11 m span, 2.7 m tall) on fixed wheels, facing +X with its origin on the ground under its middle.
// userData.elisi the propeller (rotation.x); userData.ikot(t, bilis) spins it and fades in a blur disc when fast
// (bilis 0 stopped .. 1 full); userData.ilaw(t, on) wingtip lights and beacon; userData.upuan(row, side) the seats.
export function maliitNaEroplano(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const Y0 = 1.32, xT = -4.7, xN = 3.45, c1 = o.guhit ?? '#d23b30', c2 = o.guhit2 ?? '#1f3f9a', base = o.kulay ?? '#f6f6f2', reg = o.rehistro ?? 'RP-C 4512';
  const r = x => x > 2.3 ? .66 * Math.pow(Math.max(0, 1 - Math.pow((x - 2.3) / (xN - 2.3), 2.5)), .5) * (1 - .25 * (x - 2.3) / (xN - 2.3)) + .02 : x < -.6 ? .68 * (1 - .84 * Math.pow((-.6 - x) / (-.6 - xT), 1.1)) : .68;
  const off = x => x < -.6 ? (.68 - r(x)) * .75 : x > 2.3 ? -.08 : 0;
  const tex = liveryLipad(`cessna-${reg}-${c1}-${c2}-${base}`, xT, xN, base, (g, U, Y, W) => {
    for (const s of [-1, 1]) {
      bandLipad(g, U, Y, W, s, -.35, -.1, xT + .3, xN - .4, c1);
      bandLipad(g, U, Y, W, s, -.45, -.38, xT + .3, xN - .5, c2);
      bandLipad(g, U, Y, W, s, .1, .75, .15, 1.0, '#2c3a4c', 10);              // side windows
      bandLipad(g, U, Y, W, s, .1, .65, -.55, .05, '#2c3a4c', 10);
      bandLipad(g, U, Y, W, s, .6, 1.5, 1.2, 1.85, '#2c3a4c', 6);              // windshield
      sulatLipad(g, U, Y, reg, s, .15, -2.4, 60, c2, { maxW: 600 });
    }
  });
  K.add(mesh(katawanLipad(xT, xN, r, off, Y0, 70, 32), mat('ss-cessnam-' + tex.uuid, () => std(0xffffff, { map: tex, roughness: .4, metalness: .05 }))));
  const white = M.pintura(base), dark = M.itim();
  // a high wing on top with struts, a tail
  const wy = Y0 + .78;
  const wing = pakpak([[1.65, -5.5], [1.65, 5.5], [.15, 5.5], [.15, -5.5]], .2, white, .07); wing.position.y = wy; K.add(wing);
  for (const s of [-1, 1]) { K.add(box(1.5, .05, .7, M.pintura(c1), .9, wy + .01, s * 5.15, { cast: false })); K.add(rod(V(.85, Y0 - .35, s * .62), V(.85, wy - .2, s * 2.7), .035, white, 6)); }
  K.add(box(1.4, .2, 1.1, white, .9, wy - .1, 0, { rounded: .06 }));
  for (const s of [-1, 1]) { const H = new THREE.Group(); H.scale.z = s; H.position.y = Y0 + .45; H.add(pakpak([[-3.9, 0], [-4.35, 1.7], [-4.8, 1.7], [-4.75, 0]], .1, white, .035)); K.add(H); }
  const finL = liveryMats(`cessnafin-${c1}`, -4.9, -3.0, 1.6, base, (g, X, Y) => { g.fillStyle = c1; g.fillRect(0, Y(1.0), g.canvas.width, Y(.8) - Y(1.0)); g.fillStyle = c2; g.fillRect(0, Y(.75), g.canvas.width, Y(.68) - Y(.75)); });
  const fin = slab([[-3.1, 0], [-4.3, 1.45], [-4.85, 1.45], [-4.75, 0]], -.06, .06, [finL[0], white, finL[1]], .025); fin.position.y = Y0 + .5; K.add(fin);
  // the propeller and its spinner, the blur disc
  const P = new THREE.Group(); P.position.set(xN + .02, Y0 - .08, 0); K.add(P);
  const sp = mesh(new THREE.ConeGeometry(.17, .42, 16), M.pintura(c1)); sp.rotation.z = -PI / 2; sp.position.set(xN + .14, Y0 - .08, 0); K.add(sp);
  for (const s of [-1, 1]) { const b = box(.04, .95, .12, dark, 0, s * .5, 0, { rounded: .02 }); b.rotation.y = s * .25; P.add(b); }
  const bm = blurMat(), disc = blurDisc(.98, bm); disc.rotation.y = PI / 2; disc.position.set(xN + .04, Y0 - .08, 0); K.add(disc);
  // fixed tricycle gear with wheel fairings
  const pant = M.pintura(base);
  for (const s of [-1, 1]) {
    K.add(rod(V(-.1, Y0 - .55, s * .4), V(-.15, .3, s * 1.2), .04, dark, 6));
    const w = gulong(.28, .16, { kulayRim: 0xdddddd }); w.position.set(-.15, .28, s * 1.22); K.add(w);
    const f = mesh(new THREE.SphereGeometry(.32, 14, 10), pant); f.scale.set(1.6, .85, .55); f.position.set(-.12, .34, s * 1.22); K.add(f);
  }
  K.add(rod(V(2.55, Y0 - .5, 0), V(2.6, .25, 0), .04, M.chrome(), 6));
  const nw = gulong(.24, .14, { kulayRim: 0xdddddd }); nw.position.set(2.6, .24, 0); K.add(nw);
  const nf = mesh(new THREE.SphereGeometry(.28, 14, 10), pant); nf.scale.set(1.5, .8, .5); nf.position.set(2.62, .3, 0); K.add(nf);
  // two seats in front, two behind
  for (const [x, z] of [[.55, -.3], [.55, .3], [-.35, -.3], [-.35, .3]]) { const st = upuanKotse(M.tela(0x5d6272), .42, { taas: .1, likod: .55 }); st.position.set(x, Y0 - .55, z); K.add(st); }
  const lights = [];
  for (const s of [-1, 1]) ilawLipad(K, lights, V(1.0, wy - .02, s * 5.55), s < 0 ? 0xff2a2a : 0x2aff6a, 'nav', .8);
  ilawLipad(K, lights, V(-4.45, Y0 + .5 + 1.47, 0), 0xff3020, 'beacon', .9);
  ilawLipad(K, lights, V(-4.8, Y0 + .4, 0), 0xffffff, 'nav', .6);
  G.userData.ilaw = (t, on = 1) => kurapLipad(lights, t, on);
  G.userData.ilaw(0, o.ilaw ? 1 : 0);
  G.userData.elisi = P;
  G.userData.ikot = (t, bilis = 1) => { P.rotation.x = t * 40 * bilis; bm.opacity = Math.max(0, Math.min(1, (bilis - .3) / .5)) * .32; P.children.forEach(b => { b.visible = bilis < .85; }); };
  G.userData.upuan = (row = 0, side = -1) => V(row ? -.35 : .55, Y0 - .45, side < 0 ? -.3 : .3);
  G.userData.katawan = K;
  G.userData.haba = 8.3; G.userData.lapad = 11; G.userData.taas = 2.7;
  return G;
}

// helikopter({ kulay, guhit, rehistro, ilaw }): a light helicopter: a rounded cabin with a glass bubble, a tail boom
// with a tail rotor, skids, a four-blade main rotor 10.7 m across. Origin on the ground under the mast, facing +X.
// userData.elisi the main rotor (rotation.y), userData.elisiLikod the tail rotor (rotation.z); userData.ikot(t, bilis)
// spins both and fades in blur discs (bilis 0 stopped .. 1 flying); userData.ilaw(t, on); userData.upuan(0, side)
// the front seats (a pilot card shows through the bubble); ilaw: true adds a searchlight (userData.headlight).
export function helikopter(o = {}) {
  const G = new THREE.Group(), K = new THREE.Group(); G.add(K);
  const col = o.kulay ?? '#d23b30', c1 = o.guhit ?? '#f6f6f2', dark = M.itim();
  const st = ctex(`ss-heli-${col}-${c1}`, 256, 256, g => { g.fillStyle = col; g.fillRect(0, 0, 256, 256); g.fillStyle = c1; g.fillRect(0, 150, 256, 22); g.fillStyle = '#2b2b33'; g.fillRect(0, 175, 256, 8); });
  const body = mat(`ss-helim-${col}-${c1}`, () => std(0xffffff, { map: st, roughness: .4, metalness: .1 }));
  const cy = 1.55;
  const cab = mesh(new THREE.SphereGeometry(1, 36, 22), body); cab.scale.set(1.95, 1.2, 1.08); cab.position.set(.3, cy, 0); K.add(cab);
  const bub = mesh(new THREE.SphereGeometry(1, 36, 22, PI - 1.05, 2.1, .3, 1.45), M.salamin(.55)); bub.scale.set(1.97, 1.22, 1.1); bub.position.copy(cab.position); K.add(bub);
  // the boom, tail fin, stabiliser, tail rotor
  const boom = mesh(new THREE.CylinderGeometry(.13, .32, 5.0, 14), M.pintura(col)); boom.rotation.z = PI / 2 - .07; boom.position.set(-3.6, cy + .38, 0); K.add(boom);
  const finS = slab([[-5.6, 0], [-6.35, 1.25], [-6.75, 1.25], [-6.4, -.35], [-6.0, -.35]], -.05, .05, M.pintura(col), .02); finS.position.y = cy + .5; K.add(finS);
  const hs = pakpak([[-5.0, -.8], [-5.0, .8], [-5.45, .8], [-5.45, -.8]], .06, M.pintura(c1), .02); hs.position.y = cy + .62; K.add(hs);
  const TR = new THREE.Group(); TR.position.set(-6.45, cy + 1.35, .16); K.add(TR);
  for (const s of [-1, 1]) TR.add(box(.08, .62, .02, dark, 0, s * .31, 0));
  const tdm = blurMat(0x30343c), tdisc = blurDisc(.65, tdm); tdisc.position.set(-6.45, cy + 1.35, .18); K.add(tdisc);
  // the engine cowling, mast, hub and blades
  K.add(box(1.7, .5, .95, M.pintura(col), -.45, cy + 1.2, 0, { rounded: .2 }));
  K.add(box(.5, .22, .6, dark, -1.35, cy + 1.15, 0, { rounded: .08 }));
  K.add(rod(V(0, cy + 1.4, 0), V(0, cy + 1.78, 0), .08, M.abo(), 10));
  const MR = new THREE.Group(); MR.position.set(0, cy + 1.8, 0); K.add(MR);
  MR.add(mesh(new THREE.CylinderGeometry(.2, .2, .14, 12), M.abo()));
  for (let k = 0; k < 4; k++) { const g2 = new THREE.Group(); g2.rotation.y = k * PI / 2; g2.add(box(5.2, .05, .3, dark, 2.75, 0, 0, { rounded: .02 })); MR.add(g2); }
  const mdm = blurMat(0x30343c), mdisc = blurDisc(5.35, mdm); mdisc.rotation.x = -PI / 2; mdisc.position.set(0, cy + 1.82, 0); K.add(mdisc);
  // skids
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(-1.6, .08, s * 1.05), V(1.3, .08, s * 1.05), V(1.75, .2, s * 1.05), V(1.85, .38, s * 1.05)]);
    K.add(mesh(new THREE.TubeGeometry(c, 16, .05, 6), M.abo()));
    for (const x of [-.8, .9]) K.add(rod(V(x, .08, s * 1.05), V(x * .9, cy - .9, s * .55), .045, M.abo(), 6));
  }
  // seats and a dashboard inside the bubble
  for (const z of [-.38, .38]) { const s2 = upuanKotse(M.tela(0x3a3f4f), .45, { taas: .12, likod: .6 }); s2.position.set(.55, cy - .72, z); K.add(s2); }
  K.add(box(.3, .3, 1.4, dark, 1.6, cy - .25, 0, { rounded: .08 }));
  if (o.rehistro !== false) for (const s of [-1, 1]) {
    const reg = o.rehistro ?? 'RP-C 7788', n = mesh(new THREE.PlaneGeometry(1.5, .22), mat('ss-heli-reg-' + reg, () => std(0xffffff, { map: ctex('ss-heli-reg-' + reg, 512, 76, g => { g.clearRect(0, 0, 512, 76); sulat(g, reg, 256, 38, 60, '#ffffff', false, { maxW: 500 }); }), transparent: true, depthWrite: false })), false, false);
    n.userData.noInk = true; n.position.set(-3.4, cy + .38, s * .28); n.rotation.y = s > 0 ? 0 : PI; n.rotation.z = s * -.07; K.add(n);
  }
  const lights = [];
  ilawLipad(K, lights, V(-.45, cy + 1.48, 0), 0xff3020, 'beacon', 1.0);
  ilawLipad(K, lights, V(.2, .3, 0), 0xff3020, 'beacon', 1.0);
  for (const s of [-1, 1]) ilawLipad(K, lights, V(-5.2, cy + .66, s * .82), s < 0 ? 0xff2a2a : 0x2aff6a, 'nav', .7);
  ilawLipad(K, lights, V(-6.8, cy + .6, 0), 0xffffff, 'strobe', 1.0);
  if (o.ilaw) { const sl = new THREE.SpotLight(0xfff4e0, o.lakas ?? 300, 60, .35, .5, 1.3); sl.position.set(1.8, .6, 0); sl.target.position.set(8, -20, 0); K.add(sl, sl.target); G.userData.headlight = sl; const g = glowSprite(0xfff4e0, 1.4, .9); g.position.set(1.9, .55, 0); K.add(g); }
  G.userData.ilaw = (t, on = 1) => kurapLipad(lights, t, on);
  G.userData.ilaw(0, o.ilaw ? 1 : 0);
  G.userData.elisi = MR; G.userData.elisiLikod = TR;
  G.userData.ikot = (t, bilis = 1) => {
    MR.rotation.y = -t * 12 * bilis; TR.rotation.z = t * 40 * bilis;
    const k = Math.max(0, Math.min(1, (bilis - .25) / .5));
    mdm.opacity = k * .22; tdm.opacity = k * .3;
    MR.children.forEach((b, i) => { if (i) b.visible = bilis < .85; }); TR.visible = bilis < .85;
  };
  G.userData.upuan = (row = 0, side = -1) => V(.55, cy - .6, side < 0 ? -.38 : .38);
  G.userData.katawan = K;
  G.userData.haba = 12; G.userData.lapad = 2.2; G.userData.taas = 3.5;
  return G;
}

// ---------- a small airport ----------
// paliparan({ haba, ilaw, pangalan }): a runway along X (haba long, default 900 m, 30 m wide, centred on z = 0) with
// markings (threshold stripes, runway numbers 09 / 27, centre dashes, aiming blocks, edge lines), edge lights every
// 60 m, green and red threshold lights, approach lights before the 09 end; a taxiway along z = -55 with blue edge lights
// and three links to the runway; an apron, a small terminal with its name and a control tower; grass all round, a
// windsock. ilaw: true (dusk, night) lights it all up. userData.anchors: runway { x0, x1, z, lapad }, simula (where a
// take-off roll starts, facing +X), taxiway (its z), apron, terminal (its front middle), tore (the tower's foot),
// windsock; userData.update(t) pulses the tower's beacon.
export function paliparan(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 900, RW = 30, TZ = -55, TW = 18, on = !!o.ilaw;
  const grassT = ctex('ss-damo', 256, 256, g => { const r = rng(31); g.fillStyle = '#5f8a45'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 40; i++) { const x = r() * 256, y = r() * 256, rad = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, r() < .5 ? 'rgba(120,160,80,.35)' : 'rgba(60,100,50,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } for (let i = 0; i < 4000; i++) { g.fillStyle = r() < .5 ? 'rgba(150,190,110,.25)' : 'rgba(40,70,30,.25)'; g.fillRect(r() * 256, r() * 256, 2, 2); } });
  grassT.repeat.set(160, 160);
  const grass = mesh(new THREE.PlaneGeometry(L + 2400, 2400), mat('ss-damo-m', () => std(0xffffff, { map: grassT, roughness: 1 })), false, true); grass.rotation.x = -PI / 2; grass.position.y = -.06; G.add(grass);
  const asph = mat('ss-runway', () => std(0x8a8c92, { map: T.aspalto(), roughness: .95 }));
  const flat = (w, d, m, x, z, y = 0, rz = 0) => { const p = mesh(new THREE.PlaneGeometry(w, d), m, false, true); p.rotation.x = -PI / 2; p.rotation.z = rz; p.position.set(x, y, z); G.add(p); return p; };
  const rwy = flat(L, RW, asph, 0, 0, .03); rwy.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? RW : L) / 12; });
  const paint = mat('ss-runway-puti', () => std(0xf2f2ee, { roughness: .8 })), yellow = mat('ss-taxi-dilaw', () => std(0xf2c230, { roughness: .8 }));
  // markings
  for (const s of [-1, 1]) flat(L - 4, .9, paint, 0, s * (RW / 2 - 1.2), .09);
  for (let x = -L / 2 + 90; x < L / 2 - 120; x += 50) flat(30, .9, paint, x + 15, 0, .09);
  for (const e of [-1, 1]) {
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) flat(30, 1.8, paint, e * (L / 2 - 21), s * (2.7 + k * 3.6), .09);
    flat(1.2, RW - 3, paint, e * (L / 2 - 3), 0, .09);
    for (const s of [-1, 1]) flat(45, 6, paint, e * (L / 2 - 330), s * 6.5, .09);
    for (const d of [150, 450]) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) flat(22, 1.8, paint, e * (L / 2 - d), s * (5 + k * 3), .09);
    const num = e < 0 ? '09' : '27';
    const nt = ctex('ss-rwy-' + num, 256, 512, g => { g.clearRect(0, 0, 256, 512); g.fillStyle = '#f2f2ee'; g.font = '900 300px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 128, 270); });
    const n = flat(9, 18, mat('ss-rwy-num-' + num, () => std(0xffffff, { map: nt, transparent: true, depthWrite: false, roughness: .8 })), e * (L / 2 - 62), 0, .1, e < 0 ? -PI / 2 : PI / 2);
    n.userData.noInk = true;
  }
  // the taxiway, its links, the apron
  const tw = flat(L - 80, TW, asph, 0, TZ, .03); tw.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? TW : L) / 12; });
  flat(L - 90, .5, yellow, 0, TZ, .09);
  for (const x of [-L / 2 + 50, 0, L / 2 - 50]) { flat(TW, -TZ - RW / 2 + 2, asph, x, (TZ - RW / 2) / 2, .031); flat(.5, -TZ - RW / 2, yellow, x, (TZ - RW / 2) / 2, .091); }
  const AZ0 = TZ - TW / 2, AZ1 = AZ0 - 70;
  flat(320, 70, mat('ss-apron', () => std(0xb9b5ab, { map: T.semento(), roughness: .9 })), 0, (AZ0 + AZ1) / 2, .025);
  for (let x = -120; x <= 120; x += 60) flat(.4, 40, yellow, x, AZ1 + 25, .08);
  // the terminal: a long low hall with a glass front and a deep roof, the name over it
  const T0 = new THREE.Group(); T0.position.set(-20, 0, AZ1 - 12); G.add(T0);
  const wall = M.matte(0xe9e3d6);
  T0.add(box(130, 9, 22, wall, 0, 4.5, -11));
  const glass = mat('ss-terminal-salamin-' + on, () => std(0x6f97ae, { roughness: .1, metalness: .3, emissive: 0xffd9a0, emissiveIntensity: on ? .9 : .02 }));
  T0.add(box(120, 6, .3, glass, 0, 3.6, .05));
  for (let x = -60; x <= 60; x += 5) T0.add(box(.35, 6.2, .5, M.abo(), x, 3.6, .1));
  T0.add(box(136, 1.0, 28, M.matte(0xf4f1ea), 0, 9.5, -10, { rounded: .3 }));
  T0.add(box(136, .5, 28.2, M.pintura('#1f5fbf'), 0, 8.95, -10));
  const sign = karatula(o.pangalan ?? 'PALIPARAN NG BAYAN', 40, 3.2, { bg: '#1f5fbf', ink: '#ffffff', ilaw: on ? 1.2 : .2, border: 0 }); sign.position.set(0, 11.7, 4.0); T0.add(sign);
  T0.add(box(42, 3.6, .4, M.pintura('#1f5fbf'), 0, 11.7, 3.75));
  if (on) for (let x = -50; x <= 50; x += 25) { const l = new THREE.PointLight(0xffd9a0, 60, 30, 1.6); l.position.set(x, 5, 6); T0.add(l); }
  // the control tower
  const TO = new THREE.Group(); TO.position.set(150, 0, AZ1 - 20); G.add(TO);
  const cyl = (rt, rb, h, m, y, seg = 16) => { const c = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.y = y; TO.add(c); return c; };
  cyl(2.6, 3.4, 26, wall, 13);
  cyl(5.2, 3.0, 2.4, M.matte(0xd9d3c6), 27.2, 8);
  cyl(5.0, 4.6, 4, mat('ss-tore-salamin-' + on, () => std(0x5f8aa2, { roughness: .1, metalness: .3, emissive: 0x9fd0ff, emissiveIntensity: on ? .6 : .02 })), 30.4, 8);
  cyl(5.8, 5.8, .8, M.pintura('#1f5fbf'), 32.8, 8);
  TO.add(rod(V(0, 33, 0), V(0, 38, 0), .12, M.abo(), 6));
  const beacon = glowSprite(0x8fffb0, 4, on ? .9 : .2); beacon.position.set(0, 38.3, 0); TO.add(beacon);
  // a windsock
  const WS = new THREE.Group(); WS.position.set(-L / 2 + 220, 0, RW / 2 + 22); G.add(WS);
  WS.add(rod(V(0, 0, 0), V(0, 6.5, 0), .08, M.abo(), 6));
  const sock = mesh(new THREE.CylinderGeometry(.18, .5, 3.2, 14, 4, true), mat('ss-windsock', () => std(0xffffff, { map: ctex('ss-windsock', 64, 256, g => { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#f6f6f2' : '#f26a1c'; g.fillRect(0, i * 256 / 5, 64, 256 / 5); } }), side: THREE.DoubleSide, roughness: .8 })));
  sock.rotation.z = PI / 2 - .25; sock.position.set(1.7, 6.0, 0); WS.add(sock);
  // lights: edges (white, amber near the far end), thresholds (green at 09, red at 27), approach bars, taxiway (blue)
  const post = mat('ss-ilaw-poste', () => std(0x3a3d44, { roughness: .6 })), lamps = [];
  const lamp = (x, z, col, size = 2.4) => {
    G.add(box(.25, .35, .25, post, x, .17, z, { cast: false }));
    const s = glowSprite(col, size, on ? .95 : .2); s.position.set(x, .5, z); G.add(s); lamps.push(s);
  };
  for (let x = -L / 2; x <= L / 2 + .1; x += 60) for (const s of [-1, 1]) lamp(x, s * (RW / 2 + 1.5), x > L / 2 - 180 ? 0xffd27a : 0xfff4e6);
  for (let z = -RW / 2 + 1; z <= RW / 2 - 1; z += 3.5) { lamp(-L / 2 - 1, z, 0x3dff7a, 2.2); lamp(L / 2 + 1, z, 0xff3a30, 2.2); }
  for (let k = 1; k <= 5; k++) for (let z = -6; z <= 6; z += 3) lamp(-L / 2 - k * 30, z, 0xfff4e6, 2.6);
  for (let x = -L / 2 + 40; x <= L / 2 - 40; x += 40) for (const s of [-1, 1]) lamp(x, TZ + s * (TW / 2 + .8), 0x4f7dff, 1.8);
  G.userData.lamps = lamps;
  G.userData.update = t => { beacon.material.opacity = (on ? .5 : .1) + (on ? .5 : .15) * Math.max(0, Math.sin(t * 3)); };
  G.userData.anchors = {
    runway: { x0: -L / 2, x1: L / 2, z: 0, lapad: RW }, simula: V(-L / 2 + 60, 0, 0), taxiway: TZ,
    apron: V(0, 0, (AZ0 + AZ1) / 2), terminal: V(-20, 0, AZ1 - 12), tore: V(150, 0, AZ1 - 20), windsock: WS.position.clone(),
  };
  return G;
}
