// Props for "Ang huling pasahero ni Mang Tonyo": a passenger jeepney (dyip) inside and out, coins that are cold as ice,
// steam off warm bread, a rosary on the rear-view mirror, a coffin for a wake (kabaong), and a few 2D helpers.
//
//   const J = dyip({ ilaw: true }); scene.add(J); J.position.set(x, 0, z); J.rotation.y = Math.PI;   // faces +X by default
//   J.userData.tsuper / .tabi / .upuan(side, x) / .likod(side)   seat points (local; add the card's -upoTaas yourself)
//   J.userData.katawan  the body (bounce it: position.y, rotation.z), J.userData.gulong[] wheels (rotation.z rolls them)
//   J.userData.preno(k)  brake lights 0..1, J.userData.salamin  the rear-view mirror's glass centre (local)
import * as THREE from 'three';
import { mat, std, mesh, box, rod, ctex, glowSprite, rng } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const own = o => { o.userData.own = true; return o; };

// ---------- the jeepney ----------
// Dimensions (m): body x -3.05 (rear) to 1.75 (windshield), hood to 3.05, bumper 3.2; width 2.0 (z -1..1);
// floor top y .78, bench seat top y 1.17, roof y 2.38..2.46. Driver on the left (z < 0) when facing +X.
export const DY = { FL: .78, SEAT: 1.17, ROOF: 2.38, XR: -3.05, XW: 1.75, XF: 3.05, Z: 1.0, BZ: .7, TSUPER: V(1.22, 1.2, -.46), TABI: V(1.22, 1.2, .46) };
const tatak = (text, bg, ink, w = 1024, h = 160, font = 96) => ctex(`dyip-tatak-${text}-${bg}-${ink}-${w}`, w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = ink; g.font = `900 ${font}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const m = g.measureText(text).width; if (m > w - 60) g.font = `900 ${font * (w - 60) / m}px Cap, sans-serif`;
  g.fillText(text, w / 2, h / 2 + 6);
});
export function dyip(o = {}) {
  const G = new THREE.Group(); const K = new THREE.Group(); G.add(K);
  const { FL, SEAT, ROOF, XR, XW, XF, Z } = DY;
  const col = o.kulay ?? '#c8352b', band = o.guhit ?? '#f2e3c2', col3 = o.kulay3 ?? '#2b56a6';
  const body = mat('dyip-' + col, () => std(col, { roughness: .4, metalness: .1 }));
  const bandM = mat('dyip-' + band, () => std(band, { roughness: .45 }));
  const blue = mat('dyip-' + col3, () => std(col3, { roughness: .45 }));
  const gold = mat('dyip-ginto', () => std(0xecbd52, { roughness: .4, metalness: .2 }));
  const chrome = mat('dyip-chrome', () => std(0xdfe3e8, { metalness: .85, roughness: .22 }));
  const black = mat('motor-itim', () => std(0x1c1c20, { roughness: .6 }));
  const rubber = mat('goma', () => std(0x121214, { roughness: .9 }));
  const vinyl = mat('dyip-vinyl-' + (o.upuan ?? 'pula'), () => std(o.upuan === 'asul' ? 0x2f4f8f : 0x9a2a2a, { roughness: .5 }));
  const ceil = mat('dyip-kisame', () => std(0xe9e2d0, { roughness: .9, side: THREE.DoubleSide }));
  const floorM = mat('dyip-sahig', () => std(0x2a2a2e, { roughness: .95 }));
  const glass = mat('dyip-salamin', () => std(0xa9c7d8, { transparent: true, opacity: .22, roughness: .05, metalness: .3 }));

  // chassis, floor, wheels
  K.add(box(XF - XR - .2, .34, 1.3, black, (XF + XR) / 2, .52, 0));
  K.add(box(XW - XR, .06, 2 * Z, floorM, (XW + XR) / 2, FL - .03, 0));
  const gulong = [];
  for (const [x, zz] of [[2.42, .86], [-1.9, .9]]) for (const s of [-1, 1]) {
    const W = new THREE.Group(); W.position.set(x, .4, s * zz); G.add(W);
    const tire = mesh(new THREE.CylinderGeometry(.4, .4, .26, 22), rubber); tire.rotation.x = Math.PI / 2; W.add(tire);
    const cap = mesh(new THREE.CylinderGeometry(.22, .22, .27, 16), chrome); cap.rotation.x = Math.PI / 2; W.add(cap);
    for (let k = 0; k < 5; k++) { const b = box(.05, .05, .02, black, Math.cos(k * 1.257) * .14, Math.sin(k * 1.257) * .14, s * .14, { cast: false }); W.add(b); }
    gulong.push(W);
  }
  // the hood and the front: chrome hood, grille, round headlights, bumper, fenders
  K.add(box(XF - XW, .55, 1.62, body, (XF + XW) / 2 + .02, 1.02, 0, { rounded: .07 }));
  K.add(box(XF - XW - .05, .06, 1.5, chrome, (XF + XW) / 2 + .03, 1.31, 0, { rounded: .02 }));               // hood top
  K.add(box(.05, .5, 1.1, chrome, XF + .06, 1.0, 0));                                                     // grille plate
  for (let k = -5; k <= 5; k++) K.add(box(.04, .46, .035, black, XF + .09, 1.0, k * .09, { cast: false }));
  for (const s of [-1, 1]) {
    const hl = mesh(new THREE.CylinderGeometry(.13, .13, .1, 18), chrome); hl.rotation.z = Math.PI / 2; hl.position.set(XF + .06, 1.03, s * .66); K.add(hl);
    const lens = mesh(new THREE.CircleGeometry(.1, 18), mat('dyip-ilaw-' + !!o.ilaw, () => std(0xffffff, { emissive: 0xfff2d0, emissiveIntensity: o.ilaw ? 7 : .25 })), false);
    lens.rotation.y = Math.PI / 2; lens.position.set(XF + .115, 1.03, s * .66); lens.userData.noInk = true; K.add(lens);
    if (o.ilaw) { const gl = glowSprite(0xfff0d0, 1.1, .9); gl.position.set(XF + .2, 1.03, s * .66); K.add(gl); }
    // front fenders: a flat black guard over each front wheel
    K.add(box(1.05, .07, .34, black, 2.42, .86, s * .93, { rounded: .02 }));
    K.add(box(1.0, .3, .05, body, 2.42, .72, s * 1.08, { rounded: .02 }));
    // the side mirrors on stalks
    K.add(rod(V(XW + .1, 1.55, s * .92), V(XW + .15, 1.85, s * 1.18), .015, chrome));
    K.add(box(.04, .18, .12, chrome, XW + .15, 1.9, s * 1.2, { rounded: .02 }));
    // two chrome antennas with little flags on the hood
    K.add(rod(V(XF - .25, 1.33, s * .62), V(XF - .2, 2.05, s * .62), .008, chrome));
    const fl = box(.16, .1, .005, s < 0 ? bandM : gold, XF - .27, 1.98, s * .62, { cast: false }); K.add(fl);
  }
  K.add(box(.12, .14, 2.0, chrome, XF + .14, .58, 0, { rounded: .04 }));                                 // bumper
  K.add(box(.06, .2, .5, mat('plaka-dyip', () => std(0xffffff, { map: tatak('PUJ 1984', '#f3f3ef', '#1b2a6b', 512, 160, 110) })), XF + .21, .58, 0, { cast: false }));
  // a chrome horse on the hood
  const kabayo = horse(chrome); kabayo.position.set(XF - .1, 1.34, 0); K.add(kabayo);

  // the windshield: frame, two panes, a sun visor
  K.add(box(.08, .08, 2 * Z, body, XW, 1.42, 0), box(.08, .08, 2 * Z, body, XW, 2.22, 0));
  for (const z of [-.98, 0, .98]) K.add(box(.08, .82, .07, body, XW, 1.82, z));
  for (const s of [-1, 1]) K.add(box(.02, .74, .9, glass, XW + .01, 1.82, s * .49, { cast: false }));
  // the passenger box: lower side panels (with the rear wheel arch), stripes, window pillars, the roof
  for (const s of [-1, 1]) {
    const z = s * (Z - .03);
    for (const [a, b, y0] of [[XR, -2.42, .62], [-2.42, -1.38, .88], [-1.38, XW, .62]]) {
      K.add(box(b - a, 1.52 - y0, .06, body, (a + b) / 2, (1.52 + y0) / 2, z));
    }
    K.add(box(XW - XR, .12, .07, bandM, (XW + XR) / 2, 1.42, s * Z));          // cream band under the windows
    K.add(box(XW - XR, .03, .07, gold, (XW + XR) / 2, 1.33, s * Z));
    K.add(box(XW - XR - 1.1, .07, .07, blue, (XW + XR) / 2 + .55, 1.05, s * Z)); // a blue stripe low on the side
    K.add(box(1.04, .05, .2, black, -1.9, .9, s * (Z - .02)));                   // fender lip over the rear wheel
    K.add(box(XW - XR, .05, .09, chrome, (XW + XR) / 2, 1.53, s * (Z + .005)));  // window sill (chrome)
    for (const x of [-3.0, -2.1, -1.2, -.3, .6, 1.42]) K.add(box(.07, ROOF - 1.53, .06, body, x, (ROOF + 1.53) / 2, z));
    // the route sign along the top of the side
    const rs = mesh(new THREE.PlaneGeometry(3.6, .16), mat('dyip-ruta-' + (o.ruta ?? 'BAYAN • PALENGKE'), () => std(0xffffff, { map: tatak(o.ruta ?? 'BAYAN • PALENGKE', '#f2e3c2', '#93302a'), emissive: 0xffffff, emissiveMap: tatak(o.ruta ?? 'BAYAN • PALENGKE', '#f2e3c2', '#93302a'), emissiveIntensity: .25 })), false);
    rs.position.set(-.7, ROOF - .1, s * (Z + .04)); rs.rotation.y = s > 0 ? 0 : Math.PI; K.add(rs);
    // the benches along each side, facing the aisle, and their backrests on the wall
    K.add(box(4.0, .36, .42, black, -1.0, FL + .18, s * .68));
    K.add(box(4.0, .09, .44, vinyl, -1.0, SEAT - .045, s * .68, { rounded: .03 }));
    K.add(box(4.0, .34, .07, vinyl, -1.0, 1.36, s * .92, { rounded: .03 }));
    // a grab rail under the roof on each side
    K.add(rod(V(XR + .1, ROOF - .14, s * .55), V(1.0, ROOF - .14, s * .55), .015, chrome));
  }
  K.add(box(XW - XR + .3, .08, 2 * Z + .1, body, (XW + XR) / 2 + .15, ROOF + .04, 0, { rounded: .03 }));      // the roof
  K.add(box(XW - XR + .3, .03, 2 * Z + .14, gold, (XW + XR) / 2 + .15, ROOF - .015, 0));
  const ci = mesh(new THREE.PlaneGeometry(XW - XR, 2 * Z - .1), ceil, false); ci.rotation.x = Math.PI / 2; ci.position.set((XW + XR) / 2, ROOF - .005, 0); K.add(ci);
  // the visor over the windshield with the jeep's name
  K.add(box(.5, .06, 2.1, body, XW + .3, ROOF + .02, 0));
  const nm = mesh(new THREE.PlaneGeometry(2.0, .26), mat('dyip-pangalan-' + (o.pangalan ?? 'BIYAHENG BAYAN'), () => std(0xffffff, { map: tatak(o.pangalan ?? 'BIYAHENG BAYAN', '#1d2244', '#ecbd52'), emissive: 0xffffff, emissiveMap: tatak(o.pangalan ?? 'BIYAHENG BAYAN', '#1d2244', '#ecbd52'), emissiveIntensity: .3 })), false);
  nm.rotation.y = Math.PI / 2; nm.position.set(XW + .56, ROOF + .18, 0); K.add(nm);
  K.add(box(.05, .3, 2.08, body, XW + .54, ROOF + .18, 0));
  // the back: two side pieces around the open door, a header, grab bars, the step, tail lights, mud flaps
  for (const s of [-1, 1]) {
    K.add(box(.06, .9, .58, body, XR, 1.07, s * .71));
    K.add(box(.07, .12, .58, bandM, XR - .005, 1.42, s * .71));
    for (const z of [.43, .97]) K.add(box(.06, ROOF - 1.53, .06, body, XR, (ROOF + 1.53) / 2, s * z));
    K.add(rod(V(XR - .06, .95, s * .43), V(XR - .06, 2.15, s * .43), .018, chrome));
    K.add(box(.4, .4, .02, black, -2.35, .45, s * 1.0, { cast: false }));
  }
  K.add(box(.06, .16, 2 * Z, body, XR, ROOF - .08, 0));
  K.add(box(.34, .05, .9, chrome, XR - .2, .45, 0));                                  // the step (estribo)
  K.add(box(.06, .3, .06, black, XR - .05, .6, -.4), box(.06, .3, .06, black, XR - .05, .6, .4));
  const tailM = own(std(0x550000, { emissive: 0xff2010, emissiveIntensity: o.ilaw ? 1.6 : .3 }));
  for (const s of [-1, 1]) { const tl = box(.04, .16, .14, tailM, XR - .04, .92, s * .78, { cast: false }); tl.userData.noInk = true; K.add(tl); }
  const tailGlow = [];
  for (const s of [-1, 1]) { const g = glowSprite(0xff2a18, .55, 0); g.position.set(XR - .12, .92, s * .78); K.add(g); tailGlow.push(g); }
  // the cab: dashboard, steering wheel, the front seat and its backrest (the partition)
  K.add(box(.2, .3, 2 * Z - .1, black, XW - .1, 1.42, 0));
  const wheel = mesh(new THREE.TorusGeometry(.19, .022, 8, 24), black); wheel.position.set(XW - .36, 1.63, -.46); wheel.rotation.y = Math.PI / 2; wheel.rotation.x = 0; wheel.rotateOnAxis(V(0, 0, 1), 0); K.add(wheel);
  wheel.rotation.set(0, Math.PI / 2, 0); wheel.rotateX(-.45);
  K.add(rod(V(XW - .36, 1.63, -.46), V(XW - .1, 1.45, -.46), .025, black));
  K.add(box(.46, .1, 1.8, vinyl, 1.22, 1.15, 0, { rounded: .03 }));
  K.add(box(.42, .36, 1.8, black, 1.22, .96, 0));
  K.add(box(.08, .5, 1.84, vinyl, .95, 1.42, 0, { rounded: .03 }));
  // the rear-view mirror on the top of the windshield, and a rosary hanging from it
  const sal = new THREE.Group(); sal.position.set(XW - .14, 2.12, 0); K.add(sal);
  sal.add(rod(V(.1, .1, 0), V(0, 0, 0), .012, black));
  sal.add(box(.035, .1, .34, black, 0, 0, 0, { rounded: .015 }));
  const sg = mesh(new THREE.PlaneGeometry(.31, .075), mat('salamin-likod', () => std(0xb9c6cf, { metalness: .9, roughness: .12 })), false); sg.rotation.y = -Math.PI / 2; sg.position.x = -.02; sal.add(sg);
  const ros = rosaryo(); ros.position.set(.0, -.04, .22); sal.add(ros);
  // the inside light: a purple neon tube along the ceiling (the jeepney's own colour at night)
  const neonC = o.neon ?? 0xb57bff;
  const tube = mesh(new THREE.CylinderGeometry(.018, .018, 3.6, 8), own(std(0xffffff, { emissive: neonC, emissiveIntensity: o.neonLakas ?? .8 })), false, false);
  tube.rotation.z = Math.PI / 2; tube.position.set(-.9, ROOF - .05, 0); tube.userData.noInk = true; K.add(tube);
  const lights = [];
  if (o.loob !== false) for (const x of [-2.2, -.2]) { const l = new THREE.PointLight(neonC, o.loobLakas ?? 1.6, 4.5, 1.4); l.position.set(x, ROOF - .3, 0); K.add(l); lights.push(l); }
  if (o.ilaw) {
    const s = new THREE.SpotLight(0xfff0d0, o.lakas ?? 90, 26, .55, .6, 1.5); s.position.set(XF + .2, 1.05, 0); s.target.position.set(XF + 12, 0, 0); K.add(s, s.target); G.userData.headlight = s;
  }
  G.userData.katawan = K; G.userData.gulong = gulong; G.userData.tube = tube; G.userData.loob = lights;
  G.userData.salamin = V(XW - .16, 2.12, 0); G.userData.salaminGrp = sal; G.userData.rosaryo = ros;
  G.userData.tsuper = DY.TSUPER.clone(); G.userData.tabi = DY.TABI.clone();
  G.userData.upuan = (side, x) => V(x, SEAT, side * .45);
  G.userData.likod = side => V(-2.7, SEAT, side * .45);
  G.userData.estribo = V(XR - .2, .48, 0);
  G.userData.preno = k => { tailM.emissiveIntensity = (o.ilaw ? 1.6 : .3) + k * 4; tailGlow.forEach(g => { g.material.opacity = k * .85; }); };
  G.userData.preno(0);
  return G;
}
// a chrome horse standing on the hood (a flat silhouette, extruded)
function horse(m) {
  const s = new THREE.Shape();
  const P = [[0, 0], [.02, .07], [.0, .1], [.04, .12], [.1, .12], [.13, .16], [.16, .19], [.19, .18], [.17, .15], [.15, .14], [.14, .09], [.12, .07], [.13, 0], [.11, 0], [.1, .06], [.05, .06], [.04, 0]];
  s.moveTo(P[0][0] - .08, P[0][1]); for (const [x, y] of P.slice(1)) s.lineTo(x - .08, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .025, bevelEnabled: false }); g.translate(0, 0, -.0125);
  const o = mesh(g, m); o.scale.setScalar(1.3); return o;
}
// a wooden rosary hanging in a loop with a small cross
export function rosaryo() {
  const G = new THREE.Group(); const bm = mat('rosaryo', () => std(0x6a3f22, { roughness: .5 }));
  const geo = new THREE.SphereGeometry(.009, 6, 5);
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; const b = mesh(geo, bm, false, false); b.position.set(0, -.09 + Math.cos(a) * .09, Math.sin(a) * .04); G.add(b); }
  const cr = mat('rosaryo-krus', () => std(0xc9a646, { metalness: .6, roughness: .35 }));
  G.add(box(.006, .06, .012, cr, 0, -.23, 0, { cast: false }), box(.006, .012, .04, cr, 0, -.215, 0, { cast: false }));
  for (let i = 0; i < 3; i++) { const b = mesh(geo, bm, false, false); b.position.set(0, -.18 - i * .0, 0); }
  return G;
}

// ---------- coins ----------
// barya({ n, lamig }): a little heap of peso coins (silver and gold), origin at the heap's bottom; userData.lamig(k)
// turns them icy (a pale blue sheen and frost), userData.coins the meshes
export function barya(o = {}) {
  const G = new THREE.Group(); const r = rng(o.seed ?? 3); const n = o.n ?? 5;
  const silver = own(std(0xcfd4da, { metalness: .9, roughness: .3 })), goldC = own(std(0xd7b24a, { metalness: .85, roughness: .3 }));
  const geo = new THREE.CylinderGeometry(.012, .012, .0025, 20);
  const coins = [];
  for (let i = 0; i < n; i++) {
    const c = mesh(geo, i % 3 === 1 ? goldC : silver, false, false); c.position.set((r() - .5) * .025, .0013 + i * .0026, (r() - .5) * .025); c.rotation.set((r() - .5) * .25, 0, (r() - .5) * .25); G.add(c); coins.push(c);
  }
  G.userData.coins = coins;
  G.userData.lamig = k => { for (const m of [silver, goldC]) { m.emissive.setRGB(.35 * k, .55 * k, .8 * k); m.emissiveIntensity = 1; } };
  G.userData.lamig(0);
  return G;
}
// usok({ n, kulay, laki, taas }): wisps rising from a point (steam off warm bread, or cold mist off ice); userData.update(t, k)
// with k the strength 0..1
export function usok(o = {}) {
  const G = new THREE.Group(); const n = o.n ?? 7, r = rng(o.seed ?? 4); const P = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: wispTex(), color: o.kulay ?? 0xffffff, transparent: true, opacity: 0, depthWrite: false })));
    s.renderOrder = 4; G.add(s); P.push([s, r(), r() * Math.PI * 2]);
  }
  const L = o.laki ?? .12, H = o.taas ?? .35, sp = o.bilis ?? .35;
  G.userData.update = (t, k = 1) => {
    for (const [s, ph, a] of P) {
      const f = (t * sp + ph) % 1;
      s.position.set(Math.sin(a + t * 1.3 + f * 4) * .03 * (1 + f * 3), f * H * (o.pababa ? -1 : 1), Math.cos(a + t) * .02 * (1 + f * 2));
      s.scale.setScalar(L * (.5 + f * 1.4)); s.material.opacity = k * Math.sin(f * Math.PI) * (o.opacity ?? .55);
    }
  };
  G.userData.update(0, 0);
  return G;
}
const wispTex = () => ctex('usok-wisp', 64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(.5, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });

// ---------- a coffin at a wake ----------
// kabaong(): a white coffin on a stand, its lid's glass window at the head end (toward -X), origin on the floor at its
// middle; candles on tall stands at both ends and a wreath of flowers
export function kabaong(o = {}) {
  const G = new THREE.Group();
  const wh = mat('kabaong-puti', () => std(0xf4f1ea, { roughness: .35 })), gd = mat('dyip-ginto', () => std(0xecbd52, { roughness: .4, metalness: .2 }));
  const dark = mat('kabaong-tela', () => std(0x3a2a40, { roughness: .9 }));
  G.add(box(2.1, .62, .9, dark, 0, .31, 0));                               // the draped stand
  G.add(box(2.0, .42, .66, wh, 0, .83, 0, { rounded: .05 }));
  G.add(box(2.04, .06, .7, gd, 0, 1.05, 0));
  G.add(box(1.9, .1, .62, wh, 0, 1.12, 0, { rounded: .04 }));
  G.add(box(.62, .02, .38, mat('dyip-salamin', () => std(0xa9c7d8, { transparent: true, opacity: .22, roughness: .05, metalness: .3 })), -.55, 1.175, 0, { cast: false }));
  for (const s of [-1, 1]) for (const x of [-.7, 0, .7]) G.add(box(.12, .05, .02, gd, x, .8, s * .34));
  return G;
}
// an electric candle stand of a wake: a tall gold stand with a glowing bulb candle
export function kandilaPatayan() {
  const G = new THREE.Group(); const gd = mat('dyip-ginto', () => std(0xecbd52, { roughness: .4, metalness: .2 }));
  G.add(rod(V(0, 0, 0), V(0, 1.25, 0), .025, gd), box(.3, .03, .3, gd, 0, .015, 0));
  const c = mesh(new THREE.CylinderGeometry(.03, .03, .2, 10), mat('kandila', () => std(0xf6f2e6, { roughness: .6, emissive: 0x332a10, emissiveIntensity: .3 })), false); c.position.y = 1.35; G.add(c);
  const f = glowSprite(0xffb050, .3, 1); f.position.y = 1.5; G.add(f);
  const l = new THREE.PointLight(0xffa850, .8, 3.5, 1.6); l.position.y = 1.55; G.add(l);
  G.userData.apoy = f;
  return G;
}

// ---------- 2D ----------
// a chip of gold text on a dark pill at the top of the frame (a time, a count)
export const chip = (text, T, t0, y = 200) => (g, W) => {
  if (T < t0) return; const k = Math.min(1, (T - t0) / .25), s = 1 + .25 * (1 - k) * (1 - k) - .25 * (1 - k);
  g.save(); g.translate(W / 2, y); g.scale(Math.max(.01, s), Math.max(.01, s)); g.globalAlpha = Math.min(1, (T - t0) / .12);
  g.font = '900 44px Cap, sans-serif'; const w = g.measureText(text).width + 74;
  g.fillStyle = 'rgba(20,16,40,.82)'; g.beginPath(); g.roundRect(-w / 2, -40, w, 80, 40); g.fill(); g.lineWidth = 5; g.strokeStyle = '#ecbd52'; g.stroke();
  g.fillStyle = '#ecbd52'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3); g.restore();
};
// a dark vignette with a cold blue edge (a chill)
export const lamigUI = k => (g, W, H) => {
  if (k <= 0) return; const gr = g.createRadialGradient(W / 2, H * .45, H * .25, W / 2, H * .45, H * .75);
  gr.addColorStop(0, 'rgba(120,170,255,0)'); gr.addColorStop(1, `rgba(120,170,255,${.35 * k})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
};
export const flashUI = (T, t0, d = .3, col = '255,255,255') => (g, W, H) => { const a = T < t0 ? 0 : Math.max(0, 1 - (T - t0) / d); if (a > 0) { g.fillStyle = `rgba(${col},${a})`; g.fillRect(0, 0, W, H); } };
export const both = (...fs) => (g, W, H, t) => fs.forEach(f => f && f(g, W, H, t));
