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
import { dofFix } from './kamera.js';
import { SHOTS, CAPTIONS, DURATION, FADES } from './shots.js';

const W = 720, H = 1280;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').prepend(renderer.domElement);

// soft reflections for metal and paint; dimmed at night by the stage
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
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
      vec2 q = vUv - 0.5; q.x *= 0.5625;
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
const fadeEl = document.getElementById('fade');
const hud = document.getElementById('hud');
// a 2D layer over the picture and under the captions: a shot's update may return { ui(g, W, H) } to draw phone screens,
// chat windows or photo frames in crisp 2D (cleared every frame)
const uiEl = document.getElementById('ui'), ui = uiEl.getContext('2d');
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
window.renderAt = (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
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
  renderPass.scene = bokeh.scene = ink.scene = overlay.scene = sc;
  renderPass.camera = bokeh.camera = ink.camera = overlay.camera = cam;
  const inkK = r.ink ?? sc.userData.ink ?? 1;   // a shot's update may return { ink: 0..1 } (0 = no outlines)
  ink.enabled = inkK > 0; ink.setStrength(inkK);
  const dof = r.dof || { focus: 5, aperture: 0, maxblur: 0 };
  bokeh.enabled = dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  bokeh.uniforms.aperture.value = dof.aperture;
  bokeh.uniforms.maxblur.value = dof.maxblur ?? 0.012;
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
  ui.setTransform(1, 0, 0, 1, 0, 0); ui.clearRect(0, 0, W, H);
  if (r.ui) { ui.save(); r.ui(ui, W, H, t); ui.restore(); }
  // captions pop in, then hold
  const c = CAPTIONS.filter(c => t >= c[0]).pop();
  const on = c && (c[2] == null || t < c[2]);
  capEl.textContent = on ? c[1] : '';
  capEl.style.transform = on ? `scale(${pop(t - c[0])})` : '';
  let f = 0;
  for (const [a, b, c2, d] of FADES) if (t >= a && t < d) f = Math.max(f, t < b ? (t - a) / (b - a) : t < c2 ? 1 : (d - t) / (d - c2));
  fadeEl.style.opacity = f;
  hud.textContent = `t=${t.toFixed(2)} shot ${idx}`;
  return idx;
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
