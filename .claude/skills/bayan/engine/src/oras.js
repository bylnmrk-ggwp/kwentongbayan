// Props for "Huminto ang oras": rain that can stop in the air (patak), a frozen splash (talsik), a city park with a
// giant clock and its lit board (parke, malakingOrasan), frozen pigeons (kalapati), an expensive restaurant (kainan),
// a hospital room (ospitalSilid, from reel ang-tiyong-tambay-bakit-siya-nakaupo-sa-f095a4), a balloon on a string
// (lobo), bunting (banderitas), a birthday cake (keyk), a basketball (bola), and 2D screens for the ui layer: a
// wristwatch (uiRelo), how sound travels through the air (uiTunog) and a calendar page (uiKalendaryo).
import * as THREE from 'three';
import { rng, mat, std, mesh, box, rod, T, glowSprite, puno, bangko, silid, ctex } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const own = m => { m.userData.own = true; return m; };
const INK = '#2a2130';
const PI = Math.PI;

// ---------- rain that can stop ----------
// patak({ n, area: [w, h, d], r, seed }): drops in a box over a point. userData.update(tau, centre, stretch, cam):
// tau is the world's own clock (hold it still and the rain hangs in the air), stretch 0 = round hanging drops,
// 1 = falling streaks; drops closer than .3 m to cam are hidden.
export function patak(o = {}) {
  const n = o.n ?? 1600, [W, H, D] = o.area ?? [16, 6, 14];
  const geo = new THREE.SphereGeometry(o.r ?? .016, 8, 6);
  const m = own(new THREE.MeshStandardMaterial({ color: 0xeaf5ff, emissive: 0xa8cff5, emissiveIntensity: o.glow ?? .6, roughness: .05, metalness: .25,
    transparent: true, opacity: o.opacity ?? .85, depthWrite: false }));
  const I = new THREE.InstancedMesh(geo, m, n); I.frustumCulled = false; I.userData.noInk = true; I.castShadow = false; I.receiveShadow = false; I.renderOrder = 3;
  const r = rng(o.seed ?? 7), seeds = [];
  for (let i = 0; i < n; i++) seeds.push([r(), r(), r(), .85 + r() * .3]);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), p = V(), sp = o.bilis ?? 9;
  I.userData.update = (tau, c, stretch = 0, cam = null) => {
    for (let i = 0; i < n; i++) {
      const [a, b, d, v] = seeds[i];
      const y = H - ((tau * sp * v + b * H) % H);
      p.set(c.x + (a - .5) * W, c.y + y, c.z + (d - .5) * D);
      const hide = cam && p.distanceToSquared(cam.position) < .09;
      s.set(hide ? 1e-4 : 1, hide ? 1e-4 : 1.3 + stretch * 9, hide ? 1e-4 : 1);
      M.compose(p, q, s); I.setMatrixAt(i, M);
    }
    I.instanceMatrix.needsUpdate = true;
  };
  return I;
}
// a crown of water thrown up by a tyre or a foot, stopped in the air; origin on the ground
export function talsik(o = {}) {
  const G = new THREE.Group(), r = rng(o.seed ?? 3), s = o.laki ?? 1;
  const m = mat('talsik', () => std(0xeaf5ff, { emissive: 0xa8cff5, emissiveIntensity: .5, roughness: .05, metalness: .25, transparent: true, opacity: .8, depthWrite: false }));
  const g = new THREE.SphereGeometry(.022, 8, 6);
  for (let i = 0; i < 26; i++) {
    const a = r() * PI * 2, d = (.12 + r() * .25) * s, h = (.05 + r() * .4) * s * (1 - d / (.5 * s));
    const b = new THREE.Mesh(g, m); b.position.set(Math.cos(a) * d, Math.max(.03, h), Math.sin(a) * d); b.scale.setScalar(.6 + r() * 1.1); b.userData.noInk = true; G.add(b);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.1 * s, .3 * s, 28), mat('talsik-sahig', () => new THREE.MeshBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: .35, depthWrite: false })));
  ring.rotation.x = -PI / 2; ring.position.y = .012; ring.userData.noInk = true; G.add(ring);
  return G;
}

// ---------- a pigeon in flight, stopped ----------
export function kalapati(o = {}) {
  const G = new THREE.Group(); const a = o.pakpak ?? .5;
  const grey = mat('kalapati', () => std(0x8d929c, { roughness: .8 })), dark = mat('kalapati2', () => std(0x5b5f6b, { roughness: .8 }));
  const body = mesh(new THREE.SphereGeometry(.1, 12, 10), grey); body.scale.set(1.6, .9, .9); G.add(body);
  const head = mesh(new THREE.SphereGeometry(.055, 10, 8), dark); head.position.set(.15, .06, 0); G.add(head);
  const beak = mesh(new THREE.ConeGeometry(.015, .05, 6), mat('tuka', () => std(0xd9b36a))); beak.rotation.z = -PI / 2; beak.position.set(.21, .055, 0); G.add(beak);
  const tail = mesh(new THREE.BoxGeometry(.12, .015, .09), dark); tail.position.set(-.18, .01, 0); G.add(tail);
  for (const sd of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(0, .03, sd * .06); w.rotation.x = sd * -a; G.add(w);
    const wing = mesh(new THREE.BoxGeometry(.16, .012, .3), grey); wing.position.z = sd * .15; w.add(wing);
    const tip = mesh(new THREE.BoxGeometry(.1, .01, .14), dark); tip.position.set(-.03, 0, sd * .32); w.add(tip);
  }
  return G;
}

// ---------- the park ----------
const damoTex = () => ctex('damo-parke', 512, 512, (g, w, h) => {
  const r = rng(31); g.fillStyle = '#5d8c3c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < .5 ? 'rgba(40,80,30,.22)' : 'rgba(150,190,90,.18)'; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 70, 14 + r() * 50, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < .5 ? 'rgba(30,60,20,.35)' : 'rgba(190,220,140,.25)'; g.fillRect(r() * w, r() * h, 1.5, 3); }
});
const panelTex = text => ctex('orasan-panel-' + text, 512, 160, (g, w, h) => {
  g.fillStyle = '#0c0d10'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3a3d44'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  for (let x = 14; x < w - 10; x += 8) for (let y = 14; y < h - 10; y += 8) { g.fillStyle = 'rgba(255,90,40,.07)'; g.fillRect(x, y, 4, 4); }
  g.font = `900 ${text.length > 6 ? 84 : 118}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#ff5a28'; g.shadowBlur = 22; g.fillStyle = '#ff7a3c'; g.fillText(text, w / 2, h / 2 + 6);
  g.shadowBlur = 0; g.fillStyle = '#ffd2a8'; g.fillText(text, w / 2, h / 2 + 6);
});
const mukhaOrasan = () => ctex('orasan-malaki', 512, 512, (g, w, h) => {
  g.fillStyle = '#f7f1e1'; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill();
  g.lineWidth = 16; g.strokeStyle = '#1f2a24'; g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(60,50,40,.35)'; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.stroke();
  g.fillStyle = '#1f2a24';
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2, big = i % 5 === 0; g.save(); g.translate(256, 256); g.rotate(a); g.fillRect(-(big ? 4 : 1.5), -232, big ? 8 : 3, big ? 26 : 12); g.restore(); }
  g.font = '900 56px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = i / 12 * PI * 2; g.fillText(String(i), 256 + Math.sin(a) * 170, 256 - Math.cos(a) * 170 + 3); }
});
// malakingOrasan(): a park clock tower, its face toward +Z at userData.mukha (local centre), hands userData.oras and
// .minuto (rotation.z = -angle, set to 10:10), and a lit board on the column: userData.panel(text) shows a text
// ('10:10', '10/10', 'OKT 10'); userData.panelPos its centre.
export function malakingOrasan() {
  const G = new THREE.Group();
  const stone = mat('orasan-bato', () => std(0xd8d1c2, { map: T.semento(), roughness: .9 }));
  const iron = mat('orasan-bakal', () => std(0x2f4a3a, { roughness: .45, metalness: .5 }));
  const gold = mat('orasan-ginto', () => std(0xd9a93e, { roughness: .35, metalness: .7 }));
  G.add(box(2.2, .3, 2.2, stone, 0, .15, 0), box(1.6, .9, 1.6, stone, 0, .75, 0), box(1.8, .12, 1.8, stone, 0, 1.26, 0));
  const col = mesh(new THREE.CylinderGeometry(.16, .22, 3.9, 16), iron); col.position.y = 3.2; G.add(col);
  for (const y of [1.45, 2.0, 4.6]) { const ring = mesh(new THREE.CylinderGeometry(.26, .26, .1, 16), gold); ring.position.y = y; G.add(ring); }
  const Y = 5.7, R = .95;
  const drum = mesh(new THREE.CylinderGeometry(R + .08, R + .08, .34, 40), iron); drum.rotation.x = PI / 2; drum.position.y = Y; G.add(drum);
  const faceM = mat('orasan-mukha', () => std(0xffffff, { map: mukhaOrasan(), roughness: .6, emissive: 0xfff4dc, emissiveIntensity: .18, emissiveMap: mukhaOrasan() }));
  const hand = (sd, l, w) => { const p = new THREE.Group(); p.add(box(w, l, .02, iron, 0, l / 2 - .08, 0, { cast: false })); p.position.set(0, Y, sd * .2); p.scale.z = sd; G.add(p); return p; };
  const hands = { oras: [], minuto: [] };
  for (const sd of [1, -1]) {
    const f = mesh(new THREE.CircleGeometry(R, 48), faceM, false); f.position.set(0, Y, sd * .175); if (sd < 0) f.rotation.y = PI; G.add(f);
    const rim = mesh(new THREE.TorusGeometry(R + .02, .05, 8, 48), gold); rim.position.set(0, Y, sd * .18); G.add(rim);
    hands.oras.push(hand(sd, .55, .07)); hands.minuto.push(hand(sd, .82, .045));
    const cap = mesh(new THREE.CylinderGeometry(.05, .05, .05, 12), gold); cap.rotation.x = PI / 2; cap.position.set(0, Y, sd * .22); G.add(cap);
  }
  const roof = mesh(new THREE.ConeGeometry(.5, .6, 4), iron); roof.position.y = Y + R + .4; roof.rotation.y = PI / 4; G.add(roof);
  const ball = mesh(new THREE.SphereGeometry(.09, 12, 10), gold); ball.position.y = Y + R + .76; G.add(ball);
  // the time: hour hand on 10 and a sixth, minute hand on 2
  const set = (h, m) => { for (const x of hands.oras) x.rotation.z = -((h % 12) + m / 60) / 12 * PI * 2; for (const x of hands.minuto) x.rotation.z = -m / 60 * PI * 2; };
  set(10, 10);
  // the lit board on the column
  const board = box(1.3, .42, .12, mat('panel-kahon', () => std(0x22252b, { roughness: .5, metalness: .4 })), 0, 3.6, .16); G.add(board);
  const pm = own(new THREE.MeshStandardMaterial({ map: panelTex('10:10'), emissiveMap: panelTex('10:10'), emissive: 0xffffff, emissiveIntensity: 1.2, roughness: .4 }));
  const pnl = mesh(new THREE.PlaneGeometry(1.2, .375), pm, false); pnl.position.set(0, 3.6, .225); pnl.userData.noInk = true; G.add(pnl);
  G.userData.panel = text => { const t = panelTex(text); pm.map = t; pm.emissiveMap = t; pm.needsUpdate = true; };
  G.userData.oras = hands.oras; G.userData.minuto = hands.minuto; G.userData.set = set;
  G.userData.mukha = V(0, Y, .18); G.userData.panelPos = V(0, 3.6, .23); G.userData.taas = Y;
  G.userData.panelM = pm;
  return G;
}
// a park lamp: a black post with a white globe
function lampara() {
  const G = new THREE.Group(); const iron = mat('lampara', () => std(0x1d2024, { roughness: .5, metalness: .5 }));
  const p = mesh(new THREE.CylinderGeometry(.05, .08, 3.2, 10), iron); p.position.y = 1.6; G.add(p);
  const glob = mesh(new THREE.SphereGeometry(.2, 14, 10), mat('lampara-bola', () => std(0xfaf6ec, { emissive: 0xfff1d0, emissiveIntensity: .5, roughness: .3 }))); glob.position.y = 3.35; G.add(glob);
  return G;
}
function gusali(seed, w, h, d) {
  const r = rng(seed); const G = new THREE.Group();
  const col = ['#c9c4ba', '#b7bfc6', '#d6cfc0', '#a9b2b9', '#cbbfae'][seed % 5];
  const tex = ctex('gusali-' + seed % 5, 256, 512, (g, W, H) => {
    g.fillStyle = col; g.fillRect(0, 0, W, H);
    for (let y = 16; y < H - 20; y += 34) for (let x = 14; x < W - 20; x += 30) { g.fillStyle = r() < .2 ? '#e8dcb4' : '#5d6670'; g.fillRect(x, y, 18, 22); }
  });
  const m = mat('gusali-m-' + seed % 5, () => std(0xffffff, { map: tex, roughness: .85 }));
  G.add(box(w, h, d, m, 0, h / 2, 0));
  return G;
}
// parke({ seed, ulan }): a round plaza (radius 7) of concrete with the clock in the middle, four paths out along ±X and
// ±Z, grass, benches round the plaza facing in, lamps, hedges, trees and city buildings beyond. anchors: orasan (the
// clock group), bangko[] ({ pos: the seat, yaw }), plaza radius R.
export function parke(o = {}) {
  const G = new THREE.Group(), A = { bangko: [] }, r = rng(o.seed ?? 12);
  const grass = mesh(new THREE.PlaneGeometry(160, 160), mat('damo-parke-m', () => std(0xffffff, { map: damoTex(), roughness: 1 })), false, true);
  grass.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 40; }); grass.rotation.x = -PI / 2; grass.position.y = -.01; G.add(grass);
  const sem = mat('parke-semento', () => std(0xc9c2b4, { map: T.semento(), roughness: .9 }));
  const R = 7;
  const plaza = mesh(new THREE.CircleGeometry(R, 64), sem, false, true); plaza.rotation.x = -PI / 2; plaza.position.y = .01; G.add(plaza);
  const rim = mesh(new THREE.RingGeometry(R, R + .35, 64), mat('parke-gilid', () => std(0x8f8a80, { roughness: .9 })), false, true); rim.rotation.x = -PI / 2; rim.position.y = .015; G.add(rim);
  const inner = mesh(new THREE.RingGeometry(2.4, 2.7, 48), mat('parke-gilid', () => std(0x8f8a80, { roughness: .9 })), false, true); inner.rotation.x = -PI / 2; inner.position.y = .016; G.add(inner);
  for (const a of [0, PI / 2, PI, PI * 1.5]) {
    const p = mesh(new THREE.PlaneGeometry(2.6, 40), sem, false, true); p.rotation.x = -PI / 2; p.rotation.z = a; p.position.set(Math.sin(a) * (R + 19), .008, Math.cos(a) * (R + 19)); G.add(p);
  }
  const clock = malakingOrasan(); G.add(clock); A.orasan = clock;
  // benches facing the clock, between the paths
  for (const a of [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4, PI / 4 + .45, 3 * PI / 4 - .45, 5 * PI / 4 + .45, 7 * PI / 4 - .45]) {
    const b = bangko({ haba: 1.8 }); const d = R - .9;
    b.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); b.rotation.y = a + PI; G.add(b);
    // a back rest
    const wood = mat('kahoy-m');
    b.add(box(1.8, .3, .05, wood, 0, .78, -.17));
    A.bangko.push({ pos: b.position.clone().add(V(0, .45, 0)), yaw: a + PI, a });
  }
  // lamps and hedges round the rim
  for (let k = 0; k < 8; k++) {
    const a = PI / 8 + k * PI / 4;
    const l = lampara(); l.position.set(Math.sin(a) * (R + .9), 0, Math.cos(a) * (R + .9)); G.add(l);
  }
  const hedge = mat('halamang-bakod', () => std(0x3f7a3a, { roughness: .95, flatShading: true }));
  for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) {
    const a = k * PI / 2 + sd * PI / 4;
    const hm = box(3.2, .7, .8, hedge, 0, .35, 0, { rounded: .25 }); hm.position.set(Math.sin(a) * (R + 1.9), .35, Math.cos(a) * (R + 1.9)); hm.rotation.y = a; G.add(hm);
  }
  // trees between the paths, further out
  for (let i = 0; i < 34; i++) {
    const a = r() * PI * 2; const off = Math.abs(((a + PI / 4) % (PI / 2)) - PI / 4);
    if (off < .22) continue;
    const d = R + 4 + r() * 12; const t = puno({ seed: 3 + i % 7, laki: .85 + r() * .4 });
    t.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); t.rotation.y = r() * 6; G.add(t);
  }
  // the city beyond the trees
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * PI * 2 + r() * .1, d = 42 + r() * 14;
    const b = gusali(i, 8 + r() * 8, 14 + r() * 26, 8 + r() * 6); b.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); b.rotation.y = a; G.add(b);
  }
  A.R = R;
  G.userData.anchors = A;
  return { group: G, anchors: A };
}

// ---------- an expensive restaurant ----------
// kainan(): a dark red room with wood panels, gold frames, a chandelier; a round table with a white cloth at
// userData.mesa (top centre), plates of food, wine glasses, candles. userData.upuan: Ethan's seat (behind the table).
export function kainan() {
  const room = silid({ w: 6, d: 5, h: 3.3, kulay: '#7a2a36', sahig: ['#4a3426', '#3a281d'], ilaw: 'dilaw', lakas: 6, bintana: false, pinto: false, oras: 'gabi' });
  const back = -2.5;
  const wood = mat('kainan-kahoy', () => std(0x4a2c1c, { roughness: .5 }));
  const gold = mat('kainan-ginto', () => std(0xd9a93e, { roughness: .3, metalness: .75 }));
  room.add(box(6, 1.0, .05, wood, 0, .5, back + .15), box(6, .06, .08, gold, 0, 1.02, back + .16));
  for (const sd of [-1, 1]) room.add(box(.05, 1.0, 5, wood, sd * 2.9, .5, 0));
  // framed paintings
  const art = (seed) => ctex('kainan-larawan-' + seed, 256, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, seed ? '#f0b46b' : '#7fb0d8'); gr.addColorStop(1, seed ? '#8a3b2a' : '#2f5a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = seed ? '#5a2a1f' : '#1f3a2a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .3, h * .45); g.lineTo(w * .55, h * .75); g.lineTo(w * .8, h * .35); g.lineTo(w, h); g.fill();
  });
  for (const [x, s] of [[-1.6, 0], [1.6, 1]]) {
    room.add(box(1.3, 1.0, .06, gold, x, 2.0, back + .16));
    const p = mesh(new THREE.PlaneGeometry(1.14, .84), mat('kainan-larawan-m-' + s, () => std(0xffffff, { map: art(s), roughness: .8 })), false); p.position.set(x, 2.0, back + .2); room.add(p);
  }
  // chandelier
  const ch = new THREE.Group(); ch.position.set(0, 2.75, -.3); room.add(ch);
  ch.add(rod(V(0, 0, 0), V(0, .55, 0), .015, gold));
  const ring = mesh(new THREE.TorusGeometry(.42, .025, 8, 32), gold); ring.rotation.x = PI / 2; ch.add(ring);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; const g = glowSprite(0xffd28a, .35, .9); g.position.set(Math.cos(a) * .42, .08, Math.sin(a) * .42); ch.add(g);
    const b = mesh(new THREE.SphereGeometry(.035, 8, 6), mat('bombilya-kainan', () => std(0xffffff, { emissive: 0xffd9a0, emissiveIntensity: 4 }))); b.position.copy(g.position); b.userData.noInk = true; ch.add(b); }
  const cl = new THREE.PointLight(0xffc98a, 5, 7, 1.4); cl.position.set(0, 2.5, -.3); room.add(cl);
  // the round table
  const T0 = new THREE.Group(); T0.position.set(0, 0, -.5); room.add(T0);
  const cloth = mat('mantel-puti', () => std(0xfbf8f0, { roughness: .9 }));
  const top = mesh(new THREE.CylinderGeometry(.75, .75, .04, 40), cloth); top.position.y = .78; T0.add(top);
  const skirt = mesh(new THREE.CylinderGeometry(.77, .82, .76, 40, 1, true), cloth); skirt.position.y = .39; T0.add(skirt);
  const plate = (x, z, s = 1) => { const p = mesh(new THREE.CylinderGeometry(.17 * s, .13 * s, .02, 24), mat('plato-puti', () => std(0xffffff, { roughness: .3 }))); p.position.set(x, .81, z); T0.add(p); return p; };
  // a roast on a platter (lechon-style), a steak, a cake, wine
  plate(0, .05, 1.7);
  const roast = mesh(new THREE.CapsuleGeometry(.1, .26, 6, 12), mat('litson', () => std(0xb5642a, { roughness: .4, emissive: 0x3a1a08, emissiveIntensity: .3 }))); roast.rotation.z = PI / 2; roast.position.set(0, .9, .05); T0.add(roast);
  const apple = mesh(new THREE.SphereGeometry(.035, 10, 8), mat('mansanas', () => std(0xc0262c, { roughness: .4 }))); apple.position.set(.25, .9, .05); T0.add(apple);
  plate(-.42, .3); const steak = box(.18, .04, .12, mat('steak', () => std(0x5a2a18, { roughness: .6 })), -.42, .84, .3, { rounded: .015 }); T0.add(steak);
  plate(.42, .3); const cake = mesh(new THREE.CylinderGeometry(.08, .08, .09, 18, 1, false, 0, PI * 1.6), mat('cake-tsoko', () => std(0x4a2a1c, { roughness: .6 }))); cake.position.set(.42, .865, .3); T0.add(cake);
  const glassM = mat('baso-alak', () => std(0xe8f0f4, { transparent: true, opacity: .45, roughness: .05, metalness: .1 }));
  const wineM = mat('alak', () => std(0x7a0f1e, { roughness: .2 }));
  const glass = (x, z) => {
    const g = new THREE.Group(); g.position.set(x, .8, z); T0.add(g);
    const pts = [V(0, 0, 0), V(.04, 0, 0), V(.005, .01, 0), V(.005, .1, 0), V(.045, .14, 0), V(.05, .22, 0)].map(p => new THREE.Vector2(p.x, p.y));
    const gl = mesh(new THREE.LatheGeometry(pts, 16), glassM, false); g.add(gl);
    const w = mesh(new THREE.CylinderGeometry(.045, .02, .05, 16), wineM, false); w.position.y = .145; g.add(w);
    return g;
  };
  glass(-.2, .45); glass(.25, .52);
  for (const x of [-.22, .2]) { const c = mesh(new THREE.CylinderGeometry(.018, .018, .22, 10), mat('kandila-puti', () => std(0xf6f0e0))); c.position.set(x, .9, -.25); T0.add(c);
    const f = glowSprite(0xffb050, .2); f.position.set(x, 1.04, -.25); T0.add(f); }
  const cpl = new THREE.PointLight(0xffa040, 1.2, 3, 1.6); cpl.position.set(0, 1.1, -.25); T0.add(cpl);
  const bottle = mesh(new THREE.CylinderGeometry(.04, .045, .3, 14), mat('bote-alak', () => std(0x1d3a24, { roughness: .2, metalness: .2 }))); bottle.position.set(.05, .95, -.42); T0.add(bottle);
  // chairs
  const cush = mat('kainan-upuan', () => std(0x8a1f2c, { roughness: .8 }));
  const chair = (x, z, yaw) => { const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; room.add(c);
    c.add(box(.5, .08, .48, cush, 0, .47, 0, { rounded: .02 }), box(.5, .62, .06, wood, 0, .8, -.22));
    for (const a of [-.2, .2]) for (const b of [-.19, .19]) c.add(box(.05, .45, .05, wood, a, .22, b)); return c; };
  chair(0, -1.4, 0); chair(-1.1, -.3, PI / 2.2);
  room.userData.mesa = V(0, .8, -.5); room.userData.upuan = V(0, .5, -1.4 + .18);
  room.userData.T0 = T0;
  return room;
}

// ---------- the hospital room (from reel ang-tiyong-tambay-bakit-siya-nakaupo-sa-f095a4) ----------
// ospitalSilid({ oras, lakas }): userData.kama (the bed), userData.higaan (the mattress top, room space),
// userData.beat(t, bpm) draws the monitor line; userData.upuanBata (a stool by the bed), userData.bintana (window)
export function ospitalSilid(o = {}) {
  const room = silid({ w: 4.6, d: 4, kulay: '#cfe2da', sahig: ['#e6ebe7', '#d3dbd6'], oras: o.oras ?? 'araw', ilaw: 'puti', lakas: o.lakas ?? 5, kurtina: '#7fa9a0', bintanaX: 1.1 });
  const back = -2;
  const bed = new THREE.Group();
  const steel = mat('bakal-ospital', () => std(0xc9ced2, { metalness: .6, roughness: .35 }));
  bed.add(box(1.0, .08, 2.0, steel, 0, .55, 0), box(.95, .14, 1.95, mat('kutson-ospital', () => std(0xf4f6f4, { roughness: .95 })), 0, .66, 0, { rounded: .04 }));
  bed.add(box(.9, .06, 1.1, mat('kumot-ospital', () => std(0x9cc7d9, { roughness: .95 })), 0, .75, .4, { rounded: .02 }));
  bed.add(box(.6, .14, .32, mat('unan', () => std(0xfaf8f2, { roughness: .95 })), 0, .78, -.75, { rounded: .06 }));
  for (const x of [-.48, .48]) for (const z of [-.95, .95]) bed.add(box(.04, .55, .04, steel, x, .275, z));
  bed.add(box(1.0, .5, .04, steel, 0, .85, -1.0), box(1.0, .3, .04, steel, 0, .75, 1.0));
  for (const x of [-.5, .5]) bed.add(rod(V(x, .78, -.6), V(x, .78, .5), .015, steel));
  bed.userData.higaan = V(0, .74, 0); bed.userData.lapad = 1; bed.userData.unan = .12;   // kilos.js saKama (humiga({ kama: room.userData.kama }))
  bed.position.set(-.5, 0, back + 1.25); room.add(bed);
  const st = new THREE.Group();
  st.add(rod(V(0, 0, 0), V(0, 1.9, 0), .015, steel), rod(V(-.2, 1.9, 0), V(.2, 1.9, 0), .012, steel));
  for (const a of [0, 2.1, 4.2]) st.add(rod(V(0, .05, 0), V(Math.cos(a) * .25, .02, Math.sin(a) * .25), .015, steel));
  const bag = mesh(new THREE.BoxGeometry(.14, .22, .04), mat('suwero', () => std(0xe8f2f4, { transparent: true, opacity: .8, roughness: .3 })), false); bag.position.set(.15, 1.72, 0); st.add(bag);
  st.position.set(-1.35, 0, back + .7); room.add(st);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
  const g = cv.getContext('2d'); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const scrM = own(new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .9, roughness: .4 }));
  const mon = new THREE.Group();
  mon.add(box(.42, .3, .14, mat('monitor-katawan', () => std(0x34383d, { roughness: .5 })), 0, 0, 0));
  const scr = own(mesh(new THREE.PlaneGeometry(.36, .24), scrM, false)); scr.position.z = .072; scr.userData.noInk = true; mon.add(scr);
  mon.position.set(-1.45, 1.35, back + .45); mon.rotation.y = .45; room.add(mon);
  mon.add(box(.5, .04, .3, steel, 0, -.17, -.02));
  const shelf = box(.12, 1.18, .12, steel, -1.45, .6, back + .45); room.add(shelf);
  room.userData.beat = (t, bpm = 72, spike = 1) => {
    g.fillStyle = '#071512'; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = '#3cf08a'; g.lineWidth = 4; g.beginPath();
    const f = bpm / 60;
    for (let x = 0; x <= 256; x += 2) {
      const ph = ((x / 256) * 2 - t * f) % 1, q = ph < 0 ? ph + 1 : ph;
      const y = 92 - spike * (q > .45 && q < .5 ? (q - .45) * 1400 : q >= .5 && q < .55 ? (.55 - q) * 1400 - 20 : 0);
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke(); g.fillStyle = '#3cf08a'; g.font = '700 30px Cap, sans-serif'; g.fillText(String(Math.round(bpm)), 196, 40);
    tx.needsUpdate = true;
  };
  room.userData.beat(0);
  // a small stool beside the bed (the visitor's side, toward the camera's right)
  const stool = new THREE.Group(); stool.position.set(.45, 0, back + 1.3); room.add(stool);
  stool.add(mesh(new THREE.CylinderGeometry(.18, .18, .05, 16), mat('bangkito-ospital', () => std(0x6f8f9a, { roughness: .6 }))));
  stool.children[0].position.y = .48;
  for (const a of [0, 2.1, 4.2]) stool.add(rod(V(Math.cos(a) * .14, 0, Math.sin(a) * .14), V(Math.cos(a) * .1, .46, Math.sin(a) * .1), .015, steel));
  room.userData.kama = bed; room.userData.higaan = V(-.5, .74, back + 1.25);
  room.userData.upuanBata = V(.45, .5, back + 1.3); room.userData.bintana = V(1.1, 0, back + .55);
  room.userData.monitor = mon; room.userData.bloomMax = .1;
  return room;
}

// ---------- a balloon on a string ----------
// lobo({ kulay }): origin at the balloon's middle; userData.tali(worldPoint) runs the string from the knot down to it
export function lobo(o = {}) {
  const G = new THREE.Group();
  const m = mat('lobo-' + (o.kulay ?? 0xd8262f), () => std(o.kulay ?? 0xd8262f, { roughness: .22, metalness: .05, emissive: o.kulay ?? 0xd8262f, emissiveIntensity: .12 }));
  const b = mesh(new THREE.SphereGeometry(.17, 20, 16), m); b.scale.y = 1.18; G.add(b);
  const k = mesh(new THREE.ConeGeometry(.03, .05, 8), m); k.position.y = -.21; k.rotation.x = PI; G.add(k);
  const shine = mesh(new THREE.SphereGeometry(.035, 8, 6), mat('lobo-kinang', () => std(0xffffff, { emissive: 0xffffff, emissiveIntensity: .8 })), false); shine.position.set(-.07, .09, .13); shine.userData.noInk = true; G.add(shine);
  const N = 14, pos = new Float32Array(N * 3); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = new THREE.Line(lg, mat('tali', () => new THREE.LineBasicMaterial({ color: 0xf4f1ea }))); line.frustumCulled = false; G.add(line);
  const lp = V();
  G.userData.tali = (w, t = 0) => {
    G.updateMatrixWorld(true); lp.copy(w); G.worldToLocal(lp);
    for (let i = 0; i < N; i++) { const k = i / (N - 1); const sw = Math.sin(k * PI) * .06 * Math.sin(t * 2 + k * 3);
      pos.set([lerp(0, lp.x, k) + sw, lerp(-.23, lp.y, k), lerp(0, lp.z, k) + sw * .5], i * 3); }
    lg.attributes.position.needsUpdate = true;
  };
  return G;
}
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- bunting across the street ----------
export function banderitas(a, b, o = {}) {
  const G = new THREE.Group(); const n = o.n ?? 22, sag = o.sag ?? .5;
  const cols = [0xe23b3b, 0xf2c230, 0x2f6fd0, 0x2fa85a, 0xf07ac0, 0xffffff];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-.13, 0, 0, .13, 0, 0, 0, -.3, 0], 3)); geo.computeVertexNormals();
  const pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n; const p = a.clone().lerp(b, k); p.y -= Math.sin(k * PI) * sag; pts.push(p); }
  const lg = new THREE.BufferGeometry().setFromPoints(pts); G.add(new THREE.Line(lg, mat('tali-banderitas', () => new THREE.LineBasicMaterial({ color: 0x333333 }))));
  for (let i = 1; i < n; i++) {
    const f = new THREE.Mesh(geo, mat('banderitas-' + i % 6, () => std(cols[i % 6], { side: THREE.DoubleSide, roughness: .8 })));
    f.position.copy(pts[i]); f.lookAt(pts[i].clone().add(V(0, 0, 1))); f.rotation.y += (i % 2 ? .3 : -.2); G.add(f);
  }
  return G;
}

// ---------- a birthday cake with ten candles ----------
export function keyk() {
  const G = new THREE.Group();
  const ic = mat('keyk-puti', () => std(0xfdf6ec, { roughness: .6 })), pk = mat('keyk-rosas', () => std(0xf2a0b8, { roughness: .6 }));
  const plate = mesh(new THREE.CylinderGeometry(.27, .25, .02, 28), mat('plato-puti', () => std(0xffffff, { roughness: .3 }))); plate.position.y = .01; G.add(plate);
  const t1 = mesh(new THREE.CylinderGeometry(.22, .22, .16, 28), ic); t1.position.y = .1; G.add(t1);
  const t2 = mesh(new THREE.CylinderGeometry(.15, .15, .11, 28), pk); t2.position.y = .235; G.add(t2);
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const d = mesh(new THREE.SphereGeometry(.022, 8, 6), pk); d.position.set(Math.cos(a) * .21, .18, Math.sin(a) * .21); G.add(d); }
  const flames = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * PI * 2; const c = mesh(new THREE.CylinderGeometry(.008, .008, .09, 6), mat('kandila-' + i % 3, () => std([0x5fb0f0, 0xf2c230, 0xe85a8a][i % 3])));
    c.position.set(Math.cos(a) * .1, .335, Math.sin(a) * .1); G.add(c);
    const f = glowSprite(0xffb050, .09); f.position.set(Math.cos(a) * .1, .4, Math.sin(a) * .1); G.add(f); flames.push(f);
  }
  G.userData.apoy = k => flames.forEach(f => { f.material.opacity = k; });
  return G;
}

// ---------- a basketball ----------
export function bola() {
  const tex = ctex('bola', 256, 128, (g, w, h) => { g.fillStyle = '#e0702a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a1a12'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); for (const x of [w / 4, w * 3 / 4]) { g.moveTo(x, 0); g.lineTo(x, h); } g.stroke();
    g.beginPath(); g.ellipse(w / 2, h / 2, w * .12, h * .5, 0, 0, 7); g.stroke(); });
  return mesh(new THREE.SphereGeometry(.12, 20, 14), mat('bola-m', () => std(0xffffff, { map: tex, roughness: .7 })));
}

// ---------- 2D screens for the ui layer ----------
// uiRelo(g, W, H, { k, seg, cx, cy, R }): a wristwatch across the frame at 10:10; seg = the second hand in seconds
export function uiRelo(g, W, H, o = {}) {
  const k = o.k ?? 1; if (k <= 0) return;
  const cx = o.cx ?? W / 2, cy = o.cy ?? 520, R = (o.R ?? 200) * (.85 + .15 * k);
  g.save(); g.globalAlpha = Math.min(1, k * 1.5);
  // the wrist and sleeve
  g.save(); g.translate(cx, cy); g.rotate(-.18);
  g.fillStyle = '#d49a6a'; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.roundRect(-W * .9, -R * .95, W * 1.8, R * 1.9, R * .6); g.fill(); g.stroke();
  g.fillStyle = 'rgba(120,60,30,.18)'; g.beginPath(); g.roundRect(-W * .9, R * .35, W * 1.8, R * .6, R * .3); g.fill();
  g.fillStyle = '#8fbfe6'; g.beginPath(); g.roundRect(-W * .95, -R * 1.05, W * .48, R * 2.1, 30); g.fill(); g.stroke();
  g.fillStyle = '#f4f1ea'; g.fillRect(-W * .52, -R * .3, 18, 22);
  // the strap
  g.fillStyle = '#5a3a24'; g.beginPath(); g.roundRect(-R * .55, -R * 1.1, R * 1.1, R * 2.2, 26); g.fill(); g.stroke();
  g.restore();
  // the case and face
  g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = '#c9ced4'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.arc(cx, cy, R * .86, 0, 7); g.fillStyle = '#fbf6e8'; g.fill(); g.lineWidth = 5; g.stroke();
  g.fillStyle = INK;
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2, big = i % 5 === 0; g.save(); g.translate(cx, cy); g.rotate(a); g.fillRect(-(big ? 4 : 1.5), -R * .82, big ? 8 : 3, big ? R * .13 : R * .06); g.restore(); }
  g.font = `900 ${R * .26}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [n, a] of [[12, 0], [3, PI / 2], [6, PI], [9, PI * 1.5]]) g.fillText(String(n), cx + Math.sin(a) * R * .56, cy - Math.cos(a) * R * .56 + 3);
  const hand = (ang, len, wdt, col) => { g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.roundRect(-wdt / 2, -len, wdt, len + R * .1, wdt / 2); g.fill(); g.restore(); };
  hand((10 + 10 / 60) / 12 * PI * 2, R * .45, R * .07, INK);
  hand(10 / 60 * PI * 2, R * .68, R * .045, INK);
  hand((o.seg ?? 0) / 60 * PI * 2, R * .74, R * .018, '#d23a2e');
  g.beginPath(); g.arc(cx, cy, R * .05, 0, 7); g.fillStyle = '#d23a2e'; g.fill();
  // a crown on the side
  g.fillStyle = '#a9aeb4'; g.fillRect(cx + R * .98, cy - R * .1, R * .12, R * .2); g.strokeRect(cx + R * .98, cy - R * .1, R * .12, R * .2);
  g.restore();
}
// uiTunog(g, W, H, { k, tau, yelo, ekis, alonK, ulo1(g, x, y, w, h), ulo2(...) }): how a voice reaches an ear. The
// girl's head on the left, his on the right, rows of air dots between them; tau moves the wave (hold it and the air
// stops), yelo (0..1) turns the dots icy, ekis (0..1) a red X before his ear, alonK how far the voice arcs have gone
export function uiTunog(g, W, H, o = {}) {
  const k = o.k ?? 1; if (k <= 0) return;
  g.save(); g.globalAlpha = Math.min(1, k * 1.4);
  const top = 300, bot = 900;
  const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, '#1d2244'); gr.addColorStop(1, '#141833');
  g.fillStyle = gr; g.beginPath(); g.roundRect(30, top, W - 60, bot - top, 40); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ecbd52'; g.stroke();
  const cy = 590;
  if (o.ulo1) { g.save(); g.beginPath(); g.arc(120, cy, 92, 0, 7); g.fillStyle = '#2a3158'; g.fill(); g.clip(); o.ulo1(g, 28, cy - 100, 184, 200); g.restore(); g.beginPath(); g.arc(120, cy, 92, 0, 7); g.lineWidth = 5; g.strokeStyle = '#ecbd52'; g.stroke(); }
  if (o.ulo2) { g.save(); g.beginPath(); g.arc(W - 120, cy, 92, 0, 7); g.fillStyle = '#2a3158'; g.fill(); g.clip(); o.ulo2(g, W - 212, cy - 100, 184, 200); g.restore(); g.beginPath(); g.arc(W - 120, cy, 92, 0, 7); g.lineWidth = 5; g.strokeStyle = '#ecbd52'; g.stroke(); }
  // the air: dots pushed back and forth by the wave (longitudinal), frozen when tau stops
  const x0 = 236, x1 = W - 236, tau = o.tau ?? 0, ice = o.yelo ?? 0;
  const cols = 13, rows = 7;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const bx = x0 + (x1 - x0) * i / (cols - 1), by = cy - 120 + 240 * j / (rows - 1) + ((i * 7 + j * 3) % 5 - 2) * 3;
    const front = x0 + (o.alonK ?? 1) * (x1 - x0 + 40);
    const amp = bx < front ? 9 : 0;
    const dx = amp * Math.sin(bx * .045 - tau * 9);
    g.beginPath(); g.arc(bx + dx, by, 7.5, 0, 7);
    g.fillStyle = ice > 0 ? `rgb(${Math.round(lerp(240, 160, ice))},${Math.round(lerp(240, 220, ice))},${Math.round(lerp(240, 255, ice))})` : '#f0f0f0'; g.fill();
    if (ice > .5) { g.lineWidth = 2; g.strokeStyle = 'rgba(200,235,255,.9)'; g.stroke(); }
  }
  // the voice arcs leaving her mouth
  const n = 3, reach = (o.alonK ?? 1) * (x1 - x0);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const d = ((tau * 140 + i * reach / n) % Math.max(1, reach));
    const x = x0 - 10 + d;
    g.globalAlpha = Math.min(1, k * 1.4) * (1 - d / Math.max(1, reach)) * (ice > .5 ? .5 : 1);
    g.beginPath(); g.arc(x - 60, cy, 70, -.55, .55); g.lineWidth = 7; g.strokeStyle = '#ecbd52'; g.stroke();
  }
  g.globalAlpha = Math.min(1, k * 1.4);
  g.font = '900 34px Cap, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(236,189,82,.9)'; g.fillText('HANGIN', W / 2, cy + 175);
  if (o.ekis > 0) {
    const e = o.ekis, s = 46 * (1 + .3 * Math.max(0, 1 - e / .3)), x = W - 250, y = cy;
    g.globalAlpha = Math.min(1, e * 3); g.lineWidth = 18; g.strokeStyle = '#e0392f'; g.beginPath(); g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke();
  }
  g.restore();
}
// uiKalendaryo(g, W, H, { k, bilog, keyk }): a calendar page for OKTUBRE with the 10th ringed in red (bilog 0..1
// draws the ring), and a little cake with a balloon (keyk 0..1)
export function uiKalendaryo(g, W, H, o = {}) {
  const k = o.k ?? 1; if (k <= 0) return;
  const s = .7 + .3 * Math.min(1, k) + .08 * Math.sin(Math.min(1, k) * PI);
  g.save(); g.translate(W / 2, 600); g.scale(s, s); g.rotate(-.04); g.globalAlpha = Math.min(1, k * 2);
  const w = 560, h = 620;
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.roundRect(-w / 2 + 14, -h / 2 + 18, w, h, 22); g.fill();
  g.fillStyle = '#fbf8f0'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 22); g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
  g.fillStyle = '#c62828'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, 120, [22, 22, 0, 0]); g.fill(); g.stroke();
  for (const x of [-150, 150]) { g.fillStyle = '#555'; g.beginPath(); g.roundRect(x - 10, -h / 2 - 30, 20, 60, 10); g.fill(); }
  g.fillStyle = '#fff'; g.font = '900 72px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OKTUBRE', 0, -h / 2 + 64);
  const days = ['L', 'L', 'M', 'M', 'H', 'B', 'S'], cw = w / 7, start = 3;
  g.font = '900 30px Cap, sans-serif'; g.fillStyle = '#c62828'; days.forEach((d, i) => g.fillText(d, -w / 2 + cw * (i + .5), -h / 2 + 160));
  g.font = '800 38px Cap, sans-serif';
  let ring = null;
  for (let d = 1; d <= 31; d++) {
    const c = (start + d - 1) % 7, r = Math.floor((start + d - 1) / 7);
    const x = -w / 2 + cw * (c + .5), y = -h / 2 + 225 + r * 76;
    g.fillStyle = d === 10 ? '#c62828' : '#333'; if (d === 10) g.font = '900 46px Cap, sans-serif';
    g.fillText(String(d), x, y); if (d === 10) { g.font = '800 38px Cap, sans-serif'; ring = [x, y]; }
  }
  if (ring && o.bilog > 0) {
    g.lineWidth = 9; g.strokeStyle = '#d23a2e'; g.lineCap = 'round'; g.beginPath();
    g.ellipse(ring[0], ring[1], 48, 40, -.2, -1.2, -1.2 + Math.min(1, o.bilog) * PI * 2.15); g.stroke();
  }
  if (o.keyk > 0 && ring) {
    const q = Math.min(1, o.keyk); g.save(); g.translate(ring[0] + 4, ring[1] - 92); g.scale(q, q);
    g.fillStyle = '#fdf6ec'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(-34, -8, 68, 38, 8); g.fill(); g.stroke();
    g.fillStyle = '#f2a0b8'; g.beginPath(); g.roundRect(-34, -8, 68, 12, 6); g.fill();
    for (const x of [-16, 0, 16]) { g.fillStyle = '#5fb0f0'; g.fillRect(x - 3, -26, 6, 18); g.fillStyle = '#ffb050'; g.beginPath(); g.ellipse(x, -32, 5, 8, 0, 0, 7); g.fill(); }
    g.restore();
    g.save(); g.translate(ring[0] + 92, ring[1] - 150); g.scale(q, q);
    g.strokeStyle = '#555'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 40); g.quadraticCurveTo(-20, 90, -60, 120); g.stroke();
    g.fillStyle = '#d8262f'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 32, 40, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-11, -14, 7, 10, -.4, 0, 7); g.fill();
    g.restore();
  }
  g.restore();
}
