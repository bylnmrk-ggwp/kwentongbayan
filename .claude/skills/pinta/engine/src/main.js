// Renderer, post-processing and the timeline of the pinta engine. Shots come from shots.js; paintings and what moves
// over them from pinta.js. Renderer, captions and timeline after the bayan engine (itself from zach-d-films, MIT).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { preload } from './pinta.js';
import { SHOTS, CAPTIONS, DURATION, FADES } from './shots.js';
import { W, H, Q, PAHIGA } from './frame.js';

const stage = document.getElementById('stage');
stage.style.width = `${W}px`; stage.style.height = `${H}px`; stage.classList.toggle('pahiga', PAHIGA);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NoToneMapping;   // a painting keeps its own colours
stage.prepend(renderer.domElement);

// Each shot draws into a picture of its own; the two are mixed while one shot gives way to the next.
const target = () => new THREE.WebGLRenderTarget(W * Q, H * Q, { type: THREE.HalfFloatType });
const rtA = target(), rtB = target();
const mixU = { uA: { value: rtA.texture }, uB: { value: rtB.texture }, uK: { value: 1 }, uMode: { value: 0 } };
const mixScene = new THREE.Scene(), mixCam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1);
mixScene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  uniforms: mixU, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }',
  fragmentShader: `uniform sampler2D uA, uB; uniform float uK, uMode; varying vec2 vUv;
    void main(){ vec3 b = texture2D(uB, vUv).rgb;
      vec3 c = uMode < .5 ? mix(texture2D(uA, vUv).rgb, b, uK)          // fade: the last shot melts into this one
        : uMode < 1.5 ? b + vec3(1.) * (1. - uK) * 1.6                  // white: a flash that opens on this shot
        : b * uK;                                                       // black: this shot comes up from black
      gl_FragColor = vec4(c, 1.); }`,
})));

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
composer.setSize(W, H);   // its pictures at W x H times Q
composer.addPass(new RenderPass(mixScene, mixCam));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.4 }, uSat: { value: 1 }, uExp: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uSat, uExp; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = (vUv - 0.5) * vec2(${PAHIGA ? '1., .5625' : '.5625, 1.'});   // the short side counts less: the corners darken alike in both frames
      c.rgb *= uExp * (1.0 - uVig * smoothstep(0.2, 0.68, length(q)));
      c.rgb = mix(vec3(dot(c.rgb, vec3(.299,.587,.114))), c.rgb, uSat);
      c.rgb += (h(vUv*1280.0) - 0.5) * 0.03;   // film grain, so the painting feels like a film
      gl_FragColor = c; }`,
});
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
// a 2D layer over the picture and under the captions: a shot's update may return { ui(g, W, H, t) } (cleared every frame)
const uiEl = document.getElementById('ui'), ui = uiEl.getContext('2d');
uiEl.width = W * Q; uiEl.height = H * Q;
const built = new Map();
// a long reel has many shots: free the ones the playhead has left (the pictures themselves stay loaded)
function dropFar(i) {
  for (const [k, s] of built) {
    if (Math.abs(k - i) <= 1) continue;
    s.scene.traverse(o => {
      o.geometry?.dispose();
      if (o.material?.userData.own) o.material.dispose();
    });
    built.delete(k);
  }
}
function getShot(i) {
  if (!built.has(i)) { dropFar(i); built.set(i, SHOTS[i].build({ W, H })); }
  return built.get(i);
}
const IN = { fade: [0, 0.5], white: [1, 0.35], black: [2, 0.45] };
// a moving picture first loads the clip frame it needs (pinta.js), so drawing a frame waits for it
const draw = async (i, t, rt) => {
  const def = SHOTS[i], shot = getShot(i);
  await shot.prepare?.(t - def.start);
  const r = shot.update(t - def.start, t, def.end - def.start) || {};
  renderer.setRenderTarget(rt);
  renderer.render(shot.scene, shot.camera);
  renderer.setRenderTarget(null);
  return r;
};
const pop = k => 1 + 0.14 * Math.max(0, 1 - k / 0.12) ** 2;

window.DURATION = DURATION;
window.renderAt = async (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const def = SHOTS[idx];
  const r = await draw(idx, t, rtB);
  // a shot may open with in: 'fade' | 'white' | 'black' (inLen seconds)
  const [mode, len] = IN[def.in] ?? [0, 0];
  const k = len ? Math.min(1, (t - def.start) / (def.inLen ?? len)) : 1;
  if (k < 1 && mode === 0 && idx > 0) await draw(idx - 1, t, rtA);
  mixU.uK.value = k < 1 && (mode > 0 || idx > 0) ? k * k * (3 - 2 * k) : 1;
  mixU.uMode.value = mode;
  bloom.strength = r.bloom ?? 0.35;
  grade.uniforms.uTime.value = t;
  grade.uniforms.uVig.value = r.vig ?? 0.4;
  grade.uniforms.uSat.value = r.sat ?? 1;
  grade.uniforms.uExp.value = r.exposure ?? 1;
  composer.render();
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

// interactive preview: ?t=12.3 for a still, otherwise realtime playback
const qs = new URLSearchParams(location.search);
window.ready = Promise.all([document.fonts.load('900 60px Cap'), document.fonts.load('800 60px Cap'), preload()])
  .then(() => document.fonts.ready).then(() => true);
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  const audio = new Audio('./audio.m4a');
  let t0 = null;
  document.body.addEventListener('click', () => { audio.currentTime = 0; audio.play(); t0 = performance.now(); });
  const loop = async () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; await window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
