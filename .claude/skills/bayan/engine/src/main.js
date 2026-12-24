// Renderer, post-processing and the timeline. Shots come from shots.js; the barangay from bayan.js; people from tauhan.js.
// Based on the zach-d-films engine of claude-animation-skills (MIT).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { InkPass, OverlayPass } from './ink.js';
import { dofFix, headOf, uloNgKard, CAP_TOP } from './kamera.js';
import { paaLalim } from './lakad.js';
import { SHOTS, CAPTIONS, DURATION, FADES } from './shots.js';
import { W, H, Q, PAHIGA } from './frame.js';

const stage = document.getElementById('stage');
stage.style.width = `${W}px`; stage.style.height = `${H}px`; stage.classList.toggle('pahiga', PAHIGA);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);

// soft reflections for metal and paint; dimmed at night by the stage
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
composer.setSize(W, H);   // its pictures at W x H times Q
const dummyScene = new THREE.Scene(), dummyCam = new THREE.PerspectiveCamera();
const renderPass = new RenderPass(dummyScene, dummyCam);
const bokeh = new BokehPass(dummyScene, dummyCam, { focus: 5, aperture: 0.002, maxblur: 0.01 });
// black ink outlines on the 3D world (before the depth of field), then speech bubbles and marks over them
const ink = new InkPass(W, H);
const overlay = new OverlayPass();
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.4, 0.5, 1.0);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.32 }, uSepia: { value: 0 }, uSat: { value: 1.08 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uSepia, uSat; uniform vec3 uTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = (vUv - 0.5) * vec2(${PAHIGA ? '1., .5625' : '.5625, 1.'});   // the short side counts less: the corners darken alike in both frames
      c.rgb *= 1.0 - uVig * smoothstep(0.2, 0.65, length(q));
      c.rgb = mix(vec3(dot(c.rgb, vec3(.299,.587,.114))), c.rgb, uSat) * uTint;   // sat: 0 grey .. 1.08 (default); tint: a colour wash
      float lum = dot(c.rgb, vec3(.299,.587,.114)); c.rgb = mix(c.rgb, vec3(lum * 1.08, lum * .92, lum * .72) + vec3(.04, .02, 0.), uSepia);   // a memory: warm sepia
      c.rgb += (h(vUv*1280.0) - 0.5) * 0.016;
      gl_FragColor = c; }`,
});
composer.addPass(renderPass);
composer.addPass(ink);
composer.addPass(overlay);
composer.addPass(bokeh);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(grade);

// ---------- timeline ----------
const capEl = document.getElementById('cap');
// The caption's words. One too wide for the frame (a very long word) is drawn smaller until it fits, and one that would be
// too small to read is broken over two lines instead. Other captions wrap at their spaces, as always.
function setCap(text) {
  if (capEl.textContent === text) return;
  capEl.textContent = text;
  capEl.style.fontSize = capEl.style.overflowWrap = '';
  const px = parseFloat(getComputedStyle(capEl).fontSize);
  for (let s = px - 2; capEl.scrollWidth > capEl.clientWidth && s >= px * .6; s -= 2) capEl.style.fontSize = `${s}px`;
  if (capEl.scrollWidth > capEl.clientWidth) capEl.style.overflowWrap = 'anywhere';
}
const fadeEl = document.getElementById('fade');
const hud = document.getElementById('hud');
// a 2D layer over the picture and under the captions: a shot's update may return { ui(g, W, H) } to draw phone screens,
// chat windows or photo frames in crisp 2D (cleared every frame)
const uiEl = document.getElementById('ui'), ui = uiEl.getContext('2d');
uiEl.width = W * Q; uiEl.height = H * Q;
const built = new Map();
// a long reel has many shots: free the ones the playhead has left (shared, cached geometry and materials stay)
function dropFar(i) {
  for (const [k, s] of built) {
    if (Math.abs(k - i) <= 1) continue;
    s.scene.traverse(o => {
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      if (o.userData.own && o.material) for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); }   // one material or an array
    });
    built.delete(k);
  }
}
function getShot(i) {
  if (!built.has(i)) {
    dropFar(i);
    const s = SHOTS[i].build({ W, H });
    dofFix(s.scene);   // depth of field sees card people and grills by their cut-out, and skips light beams (kamera.js)
    s.scene.environment = envTex;
    s.scene.environmentIntensity = s.scene.userData.env ?? (s.scene.userData.oras === 'gabi' ? 0.12 : s.scene.userData.oras === 'hapon' ? 0.35 : 0.6);
    built.set(i, s);
  }
  return built.get(i);
}
const pop = k => 1 + 0.14 * Math.max(0, 1 - k / 0.12) ** 2;

window.DURATION = DURATION;
const shotAt = t => { const i = SHOTS.findIndex(s => t >= s.start && t < s.end); return i < 0 ? SHOTS.length - 1 : i; };
// the shot at reel time t, posed: its update run, the camera set, the sky on the camera, the cards turned to it.
// renderAt draws it; window.suri (below) checks it without drawing.
function pose(t) {
  const idx = shotAt(t);
  const def = SHOTS[idx];
  const shot = getShot(idx);
  const lt = t - def.start;
  const r = shot.update(lt, t) || {};
  const cam = shot.camera;
  cam.aspect = W / H; cam.updateProjectionMatrix();
  const sc = shot.scene;
  sc.userData.sky?.position.copy(cam.position);
  // paper people turn to face this camera
  sc.updateMatrixWorld(true);
  sc.traverse(o => { if (o.userData.harap && o.visible) o.userData.harap(cam); });
  return { idx, r, cam, sc };
}
window.renderAt = (t) => {
  const { idx, r, cam, sc } = pose(t);
  renderPass.scene = bokeh.scene = ink.scene = overlay.scene = sc;
  renderPass.camera = bokeh.camera = ink.camera = overlay.camera = cam;
  const inkK = r.ink ?? sc.userData.ink ?? 1;   // a shot's update may return { ink: 0..1 } (0 = no outlines)
  ink.enabled = inkK > 0; ink.setStrength(inkK);
  const dof = r.dof || { focus: 5, aperture: 0, maxblur: 0 };
  bokeh.enabled = dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  // the blur is measured in frame widths: a wide frame takes less of it for the same softness
  const lawak = (9 / 16) / (W / H);
  bokeh.uniforms.aperture.value = dof.aperture * lawak;
  bokeh.uniforms.maxblur.value = (dof.maxblur ?? 0.012) * lawak;
  bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
  bloom.strength = r.bloom ?? (sc.userData.oras === 'gabi' ? 0.55 : 0.3);
  renderer.toneMappingExposure = r.exposure ?? sc.userData.exposure ?? 1.0;
  grade.uniforms.uTime.value = t;
  grade.uniforms.uSepia.value = r.sepia ?? 0;
  grade.uniforms.uVig.value = r.vig ?? 0.32;
  grade.uniforms.uSat.value = r.sat ?? 1.08;
  grade.uniforms.uTint.value.set(...(r.tint ?? [1, 1, 1]));
  composer.render();
  // a second view of the same scene in a window of the frame (a rear-view mirror, a screen): update returns
  // { pip: { camera, rect: [x, y, w, h] } } in frame pixels from the top left. No post on it; cards turn to its camera.
  if (r.pip) {
    const [x, y, w, h] = r.pip.rect.map(Math.round), pc = r.pip.camera;
    pc.aspect = w / h; pc.updateProjectionMatrix(); pc.updateMatrixWorld();
    sc.traverse(o => { if (o.userData.harap && o.visible) o.userData.harap(pc); });
    renderer.setScissorTest(true); renderer.setScissor(x, H - y - h, w, h); renderer.setViewport(x, H - y - h, w, h);
    renderer.render(sc, pc);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  }
  ui.setTransform(Q, 0, 0, Q, 0, 0); ui.clearRect(0, 0, W, H);
  if (r.ui) { ui.save(); r.ui(ui, W, H, t); ui.restore(); }
  // captions pop in, then hold
  const c = CAPTIONS.filter(c => t >= c[0]).pop();
  const on = c && (c[2] == null || t < c[2]);
  setCap(on ? c[1] : '');
  capEl.style.transform = on ? `scale(${pop(t - c[0])})` : '';
  let f = 0;
  for (const [a, b, c2, d] of FADES) if (t >= a && t < d) f = Math.max(f, t < b ? (t - a) / (b - a) : t < c2 ? 1 : (d - t) / (d - c2));
  fadeEl.style.opacity = f;
  hud.textContent = `t=${t.toFixed(2)} shot ${idx}`;
  return idx;
};

// ---------- the check before the render: node render.mjs suri (the rules, the ranges and the report: suri.js) ----------
// window.suri(t) poses the shot at t like renderAt, draws nothing, and looks at every person (tauhan.js marks each root
// with userData.tao) who is shown (it and every parent visible, drawn at alpha >= .5) and on screen (its card's box in
// the frame): where the face lands, what stands between it and the lens, what is under the feet, who stands inside whom.
// → { t, shot (counted from 1: SH's first entry is shot 1), findings: [{ check, who, value, mali }], tao (how many people
// it checked; render.mjs stops with an error when no moment checked anyone) } (window.suri(t, { debug: true }) adds
// people: where each face and foot was measured). A shot switches every check off for one person with
// p.root.userData.suri = false (say why in a comment beside it).
const ray = new THREE.Raycaster(), frustum = new THREE.Frustum(), _m4 = new THREE.Matrix4(), _box = new THREE.Box3();
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DOWN = V3(0, -1, 0), FOOT_R = .12, FLOAT_MALI = .15;
const finite = (...xs) => xs.every(x => (x.elements ?? x.toArray()).every(Number.isFinite));
const errText = e => String(e?.stack?.split('\n').slice(0, 2).map(l => l.trim()).join(' ') || e?.message || e).replace(/https?:\/\/127\.0\.0\.1:\d+\//g, '');
// a mesh hit hides what is behind it: it is drawn opaque (not a person's card, not see-through, not a cut-out)
function opaqueHit(h, skip) {
  const o = h.object;
  if (!o.isMesh || skip.has(o)) return false;
  const m = Array.isArray(o.material) ? o.material[h.face?.materialIndex ?? 0] : o.material;
  return !!m && m.visible !== false && m.colorWrite !== false && !m.transparent && !(m.alphaTest > 0);
}
const isAncestor = (a, b) => { for (let o = b.parent; o; o = o.parent) if (o === a) return true; return false; };
// the first opaque hit along a ray from `near` to `far` (not on `own`'s props), or null. A ray from the lens starts at
// its near plane: what is nearer is never drawn, so it hides nothing.
const firstHit = (from, dir, far, list, skip, own, near = 0) => {
  ray.set(from, dir); ray.near = near; ray.far = far;
  return ray.intersectObjects(list, false).find(h => opaqueHit(h, skip) && !(own && isAncestor(own, h.object))) ?? null;
};
window.suri = (t, o = {}) => {
  const idx = shotAt(t), out = { t, shot: idx + 1, findings: [] }, F = out.findings, dbg = o.debug ? (out.people = []) : null;
  let posed;
  try { posed = pose(t); }
  catch (e) { F.push({ check: 'error', who: built.has(idx) ? 'update' : 'build', value: errText(e), mali: true }); return out; }
  const { cam, sc } = posed;
  sc.updateMatrixWorld(true); cam.updateMatrixWorld();          // the cards just turned
  if (!finite(cam.position)) { F.push({ check: 'nan', who: 'camera', value: 'position', mali: true }); return out; }
  if (!finite(cam.matrixWorld)) { F.push({ check: 'nan', who: 'camera', value: 'aim', mali: true }); return out; }
  if (!finite(cam.projectionMatrix)) { F.push({ check: 'nan', who: 'camera', value: 'fov', mali: true }); return out; }
  frustum.setFromProjectionMatrix(_m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  ray.layers.mask = cam.layers.mask;
  // the people (named by pangalan; a repeated name gets #2, #3 in the scene's order) and what can block a view
  const people = [], seen = new Map(), cards = new Set(), list = [], sky = sc.userData.sky;
  sc.traverse(o => {
    const P = o.userData.tao;
    if (!P) return;
    const n = (seen.get(o.name) ?? 0) + 1; seen.set(o.name, n);
    cards.add(P.card); for (const c of o.children) if (c !== P.card && c.isMesh && c.material?.transparent) cards.add(c);   // its shadow blob
    people.push({ P, who: n > 1 ? `${o.name}#${n}` : o.name });
  });
  sc.traverseVisible(o => { if (o.isMesh && !cards.has(o)) list.push(o); });
  const skip = new Set(cards);
  if (sky) sky.traverse(o => skip.add(o));
  const camPos = cam.getWorldPosition(V3()), camQ = cam.getWorldQuaternion(new THREE.Quaternion());
  const camUp = V3(0, 1, 0).applyQuaternion(camQ), camRight = V3(1, 0, 0).applyQuaternion(camQ);
  const px = v => { const q = v.clone().project(cam); return [(q.x + 1) * W / 2, (1 - q.y) * H / 2]; };
  // a point the camera sees: in front of the lens, in the frame, and nothing opaque on the way (but the last `m` metres)
  const sees = (p, m, own) => {
    const [sx, sy] = px(p), d = p.distanceTo(camPos);
    return p.clone().applyMatrix4(cam.matrixWorldInverse).z < -cam.near && sx >= 0 && sx <= W && sy >= 0 && sy <= H &&
      !firstHit(camPos, p.clone().sub(camPos).normalize(), Math.max(0, d - m), list, skip, own, cam.near);
  };
  const checked = [];
  let tao = 0;
  for (const { P, who } of people) {
    const root = P.root;
    try {
      if (root.userData.suri === false || (P.alpha ?? 1) < .5) continue;
      let shown = true; for (let o = root; o; o = o.parent) if (!o.visible) { shown = false; break; }
      if (!shown || !P.card.visible) continue;
      const wp = root.getWorldPosition(V3());
      if (!finite(wp)) { F.push({ check: 'nan', who, value: 'position', mali: true }); continue; }
      if (!frustum.intersectsBox(_box.setFromObject(P.card))) continue;   // not on screen
      tao++;
      // upo: how seated as drawn, 0 standing to 1 (true) seated; a fraction is part way down or up (lakad.js upoTayo)
      const po = P.pose || {}, upo = po.upo === true ? 1 : Math.min(1, Math.max(0, +po.upo || 0)), laid = !root.userData.harap;
      // on the ground: straight in the scene, standing or seated (not riding, carried, lying, flying, flat on a wall)
      const ground = root.parent === sc && !laid && !po.sakay && !po.higa && !po.lipad;
      if (ground) checked.push({ P, who, wp, po });
      // the camera through the card: nearer to its rectangle than the lens's near plane (+ 5 cm)
      const g = P.card.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const lc = P.card.worldToLocal(camPos.clone()), bb = g.boundingBox;
      const near = P.card.localToWorld(V3(Math.min(bb.max.x, Math.max(bb.min.x, lc.x)), Math.min(bb.max.y, Math.max(bb.min.y, lc.y)), 0)).distanceTo(camPos);
      if (near < cam.near + .05) F.push({ check: 'camera', who, value: near, mali: true });
      // the face: the head's centre where the card draws it (tauhan.js's P.gitnaUlo: with the seat drop, part way too,
      // a kneel's bob, a lean, an old body's stoop and a lying head moved onto its back; kamera.js's headOf is the same
      // point on a standing card turned to the camera, at the look's drawn head height), on the card as it stands,
      // leans or lies, and the point one drawn radius from it along the card (kamera.js uloNgKard): its size on screen
      const T = P.taas, { ulo, Rl, gitna: head, gilid } = uloNgKard(P, upo, po.bob || 0), hl = ulo.y, R = head.distanceTo(gilid);
      const D = dbg && { who, near: +near.toFixed(3), view: P.view }; if (D) dbg.push(D);
      // a face seen from behind (tauhan.js's P.likod: the back views) is the back of a head: no face to cut or cover
      if (!P.likod && head.clone().applyMatrix4(cam.matrixWorldInverse).z < -cam.near) {   // in front of the lens
        const [x, y] = px(head), [xr, yr] = px(gilid), r = Math.hypot(x - xr, y - yr), big = 2 * r >= 30;
        // (kamera.js reads a lying head from the hips on the surface and the way it lies)
        const it = typeof po.higa === 'number' && po.higa > 0 ? { p: P, higa: po.higa, ulo: po.ulo } : { p: P, upo };
        if (D) Object.assign(D, { x: Math.round(x), y: Math.round(y), headPx: Math.round(2 * r), headOf: px(headOf(it, cam.position)).map(Math.round) });
        // some of the head is in the frame (and its centre within a frame of it: a head beside the lens projects wild)
        const near1 = x > -W && x < 2 * W && y > -H && y < 2 * H;
        const inX = near1 && x > -r && x < W + r, inY = near1 && y > -r && y < H + r;
        if (inX && y > CAP_TOP && y <= H) F.push({ check: 'captions', who, value: Math.round(y), mali: big });
        if (inX && inY && y < 50) F.push({ check: 'top', who, value: Math.round(y), mali: big });
        if (inY && inX && (x < 40 || x > W - 40)) F.push({ check: 'side', who, value: Math.round(x), mali: false });
        if (x >= 0 && x <= W && y >= 0 && y <= H) {
          let hid = 0;
          for (const [a, b] of [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]]) {
            const p = head.clone().addScaledVector(camRight, a * R).addScaledVector(camUp, b * R), d = p.distanceTo(camPos);
            if (d > .15 && firstHit(camPos, p.clone().sub(camPos).normalize(), d - .15, list, skip, null, cam.near)) hid++;
          }
          // a face behind something is wrong when the rest of the person shows (their chest, just under the head); a
          // person wholly behind a door or a wall is staging (someone who has left the room): BABALA
          const chest = hid >= 4 && sees(P.card.localToWorld(V3(ulo.x, hl - 1.5 * Rl, 0)), .15);
          if (D) Object.assign(D, { blocked: hid, chest });
          if (hid >= 4) F.push({ check: 'hidden', who, value: hid, mali: big && chest });
        }
      }
      // the feet (a seated pose: the hips, on the seat): the first surface straight below, from 0.3 m above them (not
      // the person's own props). Floating only when nothing holds them up within FOOT_R round that point either (drawn
      // feet are wider than a point, and a card sits on the front edge of its seat); sinking from the point itself.
      // Part way down or up (0 < upo < 1, lakad.js upoY) either holds the body: the feet on the floor (the root) or the
      // hips on the seat (upoTaas over the root, and .2 (1 - upo) of the height more, as drawn); the one that does is
      // checked, else the nearer to its surface. Sitting down on the floor (sahig: lakad.js upoSahig, kilos.js on a
      // banig) the root goes under the floor: the lowest drawn knee or foot (paaLalim under the hips) stands on it
      if (ground) {
        const supports = [], balakang = (P.upoTaas ?? 0) + .2 * (1 - upo) * T;
        if (upo < 1) supports.push(po.sahig ? wp.clone().add(V3(0, balakang - paaLalim(po, P), 0)) : wp.clone());
        if (upo > 0) supports.push(wp.clone().add(V3(0, balakang, 0)));
        const sukat = foot => {
          const gap = (dx, dz) => {
            const h = firstHit(foot.clone().add(V3(dx, .3, dz)), DOWN, 1e4, list, skip, root);
            return { h, g: h ? foot.y - h.point.y : null };
          };
          const c = gap(0, 0), g0 = c.g, around = [g0, ...[[FOOT_R, 0], [-FOOT_R, 0], [0, FOOT_R], [0, -FOOT_R]].map(d => gap(...d).g)].filter(g => g != null);
          const g = around.length ? Math.min(...around) : null;
          return { foot, h: c.h, g0, g, holds: g != null && g <= .08 && !(g0 != null && -g0 > .05) };
        };
        const all = supports.map(sukat), s = all.find(x => x.holds) ?? all.reduce((a, b) => (b.g ?? Infinity) < (a.g ?? Infinity) ? b : a);
        const { foot, g0, g } = s;
        if (D) D.under = s.h && [s.h.object.name || s.h.object.type, s.h.object.material?.type, +s.h.point.y.toFixed(3), +foot.y.toFixed(3)];
        // MALI only past FLOAT_MALI (a contact shadow under the feet hides a smaller gap), where the feet are in the frame
        // and nothing in front hides them (a pew back, a counter); seated or part way, never: the hips' height is
        // upoTaas's estimate and the drawn legs hide the seat from the front (a child raised over a pew back reads as
        // seated), and a standing frame before the move already shows feet off the floor
        const fp = foot.clone().add(V3(0, .02, 0)), feetSeen = sees(fp, .1, root);
        if (D) Object.assign(D, { feetSeen, foot: px(fp).map(Math.round) });
        if (D) Object.assign(D, { gap: g0 == null ? null : +g0.toFixed(3), gapAround: g == null ? null : +g.toFixed(3) });
        if (g == null) F.push({ check: 'floating', who, value: null, mali: false });
        else if (g > .08) F.push({ check: 'floating', who, value: g, mali: g > FLOAT_MALI && feetSeen && !upo });
        else if (g0 != null && -g0 > .05) F.push({ check: 'sinking', who, value: -g0, mali: false });
      }
    } catch (e) { F.push({ check: 'suri', who, value: `the check failed here: ${errText(e)}`, mali: false }); }
  }
  // two people on the ground inside each other: their feet closer than 0.30 m, on the same level
  for (let i = 0; i < checked.length; i++) for (let j = i + 1; j < checked.length; j++) {
    const a = checked[i], b = checked[j];
    if (a.po.yakap || b.po.yakap || isAncestor(a.P.root, b.P.root) || isAncestor(b.P.root, a.P.root)) continue;
    const d = Math.hypot(a.wp.x - b.wp.x, a.wp.z - b.wp.z);
    if (d < .3 && Math.abs(a.wp.y - b.wp.y) < .5) F.push({ check: 'overlap', who: [a.who, b.who].sort().join(' + '), value: d, mali: true });
  }
  out.tao = tao;
  return out;
};

// interactive preview: ?t=12.3 for a still, otherwise realtime playback
const qs = new URLSearchParams(location.search);
window.ready = Promise.all([document.fonts.load('900 60px Cap'), document.fonts.load('800 60px Cap')]).then(() => document.fonts.ready).then(() => true);
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  const audio = new Audio('./audio.m4a');
  let t0 = null;
  document.body.addEventListener('click', () => { audio.currentTime = 0; audio.play(); t0 = performance.now(); });
  const loop = () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
