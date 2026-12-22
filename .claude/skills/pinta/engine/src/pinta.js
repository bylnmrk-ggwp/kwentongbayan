// The pinta world: a painting the camera glides through (with its depth map, so near things move against far ones),
// one painting turning into another, and what moves over a painting: glows, embers, dust, sparkles, rain, ash,
// fireflies, mist and smoke, lightning. Every look is a function of time only, so any frame can be drawn alone.
// The camera math is galaw.js (tested); the frame is FRAME wide and 1 high, y up, centred on 0 (an ortho camera).
import * as THREE from 'three';
import { at, view, toFrame, frameAt, FRAME } from './galaw.js';
import { H, Q } from './frame.js';

// what a 9:16 frame's numbers become in this one (1 in 9:16): how much wider the frame is for its height, and how many
// drawn pixels a particle's pixel is
const LAPAD = FRAME / (9 / 16), PX = H * Q / 1280;

// ---------- the pictures (paint.py writes pics/<name>.png and pics/<name>.depth.png) ----------
const PICS = new Map();
const loader = new THREE.TextureLoader();
function readDepth(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, data: g.getImageData(0, 0, img.width, img.height).data };
}
// Loads every picture pinta.json names, before the first frame (main.js waits for it). A picture with a movement
// ("kilos") is played from its clip (buhay.py), whose frames load as its shot needs them.
export async function preload() {
  const plan = await (await fetch('./pinta.json')).json();
  await Promise.all(plan.larawan.map(async ({ name, kilos }) => {
    const [tex, dtex] = await Promise.all([loader.loadAsync(`pics/${name}.png`), loader.loadAsync(`pics/${name}.depth.png`)]);
    tex.colorSpace = THREE.SRGBColorSpace;
    for (const t of [tex, dtex]) { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
    tex.anisotropy = 4;
    let clip = null;
    if (String(kilos ?? '').trim()) {
      const made = await fetch(`pics/${name}.kilos.json`);
      if (!made.ok) throw new Error(`no clip for "${name}": run buhay.py`);
      const { count, width, height } = await made.json();
      clip = { count, aspect: width / height };
    }
    PICS.set(name, { name, tex, dtex, aspect: tex.image.width / tex.image.height, depth: readDepth(dtex.image), clip });
  }));
}
const pic = name => {
  const p = PICS.get(name);
  if (!p) throw new Error(`no picture "${name}": add it to pinta.json and run paint.py`);
  return p;
};
// A picture as a shot shows it: the still painting, or its clip a frame at a time (rate .5 plays it at half speed, from
// starts it that many seconds in; past its end it holds the last frame). A clip's frames load as the shot needs them
// (prepare) and go with the shot.
function source(P, rate = 1, from = 0) {
  if (!P.clip) return { ...P, prepare: async () => {}, show() {} };
  const tex = new THREE.Texture(P.tex.image);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const frames = new Map(), ready = new Map();
  const load = i => {
    if (!frames.has(i)) {
      frames.set(i, new Promise((ok, fail) => {
        const img = new Image();
        img.onload = () => { ready.set(i, img); ok(img); };
        img.onerror = () => fail(new Error(`frame ${i} of "${P.name}" is missing: run buhay.py`));
        img.src = `pics/${P.name}/${String(i).padStart(4, '0')}.jpg`;
      }));
    }
    return frames.get(i);
  };
  let shown = -1;
  return {
    ...P, tex, aspect: P.clip.aspect,
    async prepare(lt) {
      const i = frameAt(lt, P.clip.count, rate, from);
      for (let k = 1; k <= 6 && i + k < P.clip.count; k++) load(i + k).catch(() => {});
      await load(i);
    },
    show(lt) {
      const i = frameAt(lt, P.clip.count, rate, from), img = ready.get(i);
      if (img && i !== shown) { tex.image = img; tex.needsUpdate = true; shown = i; }
    },
  };
}

// A picture's depth at a picture point, 0 (far) .. 1 (near).
export function depthAt(name, [x, y]) {
  const { depth: { w, h, data } } = pic(name);
  const i = Math.min(h - 1, Math.max(0, Math.round(y * (h - 1)))) * w + Math.min(w - 1, Math.max(0, Math.round(x * (w - 1))));
  return data[i * 4] / 255;
}

const COMMON = /* glsl */`
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v / .97; }
`;
const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const quad = mat => { const m = new THREE.Mesh(new THREE.PlaneGeometry(FRAME, 1), mat); m.frustumCulled = false; return m; };
const color = c => new THREE.Color(c ?? '#ffffff');

// ---------- the painting ----------
const PAINT_FRAG = /* glsl */`
  uniform sampler2D uA, uDA, uB, uDB;
  uniform float uAspA, uAspB, uFillA, uFillB;
  uniform vec2 uLook, uPar; uniform float uZoom, uDolly, uFocus, uRoll;
  uniform float uChange, uWay, uOn; uniform vec3 uEdge; uniform float uBright; uniform vec3 uTint;
  const float FRAME = ${FRAME.toFixed(6)};
  ${COMMON}
  // the same mapping as galaw.js toPicture, solved for this pixel's own depth
  vec2 look(sampler2D dep, float asp, float fill, vec2 f) {
    vec2 a = vec2((f.x - .5) * FRAME, f.y - .5);
    float c = cos(uRoll), n = sin(uRoll);
    vec2 p = vec2(a.x * c - a.y * n, a.x * n + a.y * c) * fill;
    p.x /= asp;
    float d = uFocus; vec2 q;
    for (int i = 0; i < 6; i++) {
      q = uLook + p / (uZoom * (1. + uDolly * (d - uFocus))) + uPar * (d - uFocus);
      d = mix(d, texture2D(dep, vec2(q.x, 1. - q.y)).r, .7);
    }
    return uLook + p / (uZoom * (1. + uDolly * (d - uFocus))) + uPar * (d - uFocus);
  }
  void main() {
    vec2 f = vec2(vUv.x, 1. - vUv.y);
    vec2 qa = look(uDA, uAspA, uFillA, f);
    vec3 col = texture2D(uA, vec2(qa.x, 1. - qa.y)).rgb;
    if (uOn > .5) {
      vec2 qb = look(uDB, uAspB, uFillB, f);
      vec3 b = texture2D(uB, vec2(qb.x, 1. - qb.y)).rgb;
      // the change sweeps through a cloudy pattern: everywhere at once, from the bottom up, from the top, or out from the middle
      float n = fbm(qa * 7.);
      float g = uWay < 1.5 ? 1. - qa.y : uWay < 2.5 ? qa.y : 1.6 * length(qa - .5);   // low values change first
      float field = uWay < .5 ? n : mix(g, n, .35);
      float th = uChange * 1.2 - .1;
      float k = 1. - smoothstep(th - .015, th + .015, field);
      float edge = (1. - smoothstep(0., .06, abs(field - th))) * step(.001, uChange) * step(uChange, .999);
      col = mix(col, b, k) + uEdge * edge * 2.2;
    }
    gl_FragColor = vec4(col * uBright * uTint, 1.);
  }`;

const way = { noise: 0, up: 1, down: 2, out: 3 };
// A painting the camera moves through.
//   painting('kamay', { galaw: { zoom: [1.05, 1.2], look: [.5, .6] }, layers: [glow(...), particles('dust')] })
// A picture with a movement in pinta.json plays its clip (people, water, fire really moving); rate: its speed (1);
// from: the second of the clip the shot starts at (carry on the movement the last shot showed; past its end, its last frame).
// Two names turn the first picture into the second (best when both are painted from the same view):
//   painting(['tao', 'bundok'], { change: { from: 1, to: 3.2, way: 'up', edge: '#ff9a40' } })
// bright: the painting's brightness (a value over the shot, 1 = as painted); tint: [r, g, b] multipliers.
// The shot's update returns what main.js uses: bloom, vig, sat, exposure.
export function painting(names, opts = {}) {
  const [a, b] = [].concat(names);
  const A = source(pic(a), opts.rate, opts.from), B = b ? source(pic(b), opts.rate, opts.from) : A;
  const fill = asp => (asp > FRAME ? 1 : asp / FRAME);
  const u = {
    uA: { value: A.tex }, uDA: { value: A.dtex }, uB: { value: B.tex }, uDB: { value: B.dtex },
    uAspA: { value: A.aspect }, uAspB: { value: B.aspect }, uFillA: { value: fill(A.aspect) }, uFillB: { value: fill(B.aspect) },
    uLook: { value: new THREE.Vector2() }, uPar: { value: new THREE.Vector2() },
    uZoom: { value: 1 }, uDolly: { value: 0 }, uFocus: { value: 0.5 }, uRoll: { value: 0 },
    uChange: { value: 0 }, uWay: { value: way[opts.change?.way ?? 'noise'] ?? 0 }, uOn: { value: b ? 1 : 0 },
    uEdge: { value: color(opts.change?.edge ?? '#ffb060') }, uBright: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
  };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#000');
  const mesh = quad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: PAINT_FRAG, depthTest: false, depthWrite: false }));
  mesh.renderOrder = -10;
  mesh.material.userData.own = true;
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-FRAME / 2, FRAME / 2, 0.5, -0.5, -10, 10);
  const layers = opts.layers ?? [];
  for (const l of layers) scene.add(l.object);
  return {
    scene, camera,
    prepare: lt => Promise.all([A.prepare(lt), B.prepare(lt)]),
    update(lt, t, dur) {
      A.show(lt); if (b) B.show(lt);
      const v = view(opts.galaw, lt, dur, A.aspect);
      u.uLook.value.set(...v.look); u.uPar.value.set(...v.parallax);
      u.uZoom.value = v.zoom; u.uDolly.value = v.dolly; u.uFocus.value = v.focus; u.uRoll.value = v.roll;
      if (b) {
        const c = opts.change ?? {};
        u.uChange.value = Math.min(1, Math.max(0, (lt - (c.from ?? 0)) / Math.max(0.01, (c.to ?? dur) - (c.from ?? 0))));
      }
      u.uBright.value = at(opts.bright, lt, dur) ?? 1;
      u.uTint.value.set(...(opts.tint ?? [1, 1, 1]));
      // where a picture point is in the frame now, at its own depth: for layers that sit on the painting
      const shown = u.uChange.value > 0.5 ? b : a;
      const place = (p, d) => {
        const [fx, fy] = toFrame(v, p, d ?? depthAt(shown, p), A.aspect);
        return [(fx - 0.5) * FRAME, 0.5 - fy];
      };
      const ctx = { lt, t, dur, view: v, place, zoom: v.zoom };
      for (const l of layers) l.update(ctx);
      return { bloom: at(opts.bloom, lt, dur), vig: opts.vig, sat: opts.sat, exposure: at(opts.exposure, lt, dur) };
    },
  };
}

// ---------- a glow: light on the painting (magic, fire, lava, the sun, a lamp) ----------
const GLOW_FRAG = /* glsl */`uniform vec3 uColor; uniform float uK; varying vec2 vUv;
  void main() { float r = length(vUv - .5) * 2.; float a = exp(-r * r * 4.) + .35 * exp(-r * r * 18.); gl_FragColor = vec4(uColor * a * uK, 1.); }`;
// at: the picture point it sits on (a point, from/to, or keyframes); size: how wide, in frame heights; strength: how
// bright (a value over the shot; past 1 it blooms); pulse: how much it flickers (.1 a candle, .3 a fire).
export function glow({ at: where = [0.5, 0.5], size = 0.4, color: c = '#ffcf80', strength = 1, pulse = 0, depth } = {}) {
  const u = { uColor: { value: color(c) }, uK: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERT, fragmentShader: GLOW_FRAG, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false }));
  m.frustumCulled = false;
  m.material.userData.own = true;
  return {
    object: m,
    update({ lt, dur, place, zoom }) {
      const [x, y] = place(at(where, lt, dur, true), depth);
      m.position.set(x, y, 1);
      m.scale.setScalar(size * Math.sqrt(zoom));
      const flick = pulse ? 1 - pulse * (0.5 + 0.5 * Math.sin(lt * 9.1) * Math.sin(lt * 5.3 + 1.7)) : 1;
      u.uK.value = (at(strength, lt, dur) ?? 1) * flick;
    },
  };
}

// ---------- particles ----------
const PART_VERT = /* glsl */`attribute float aSize, aAlpha; attribute vec3 aColor; varying float vA; varying vec3 vC;
  void main() { vA = aAlpha; vC = aColor; gl_PointSize = aSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const PART_FRAG = /* glsl */`uniform float uStreak, uSlant; varying float vA; varying vec3 vC;
  void main() { vec2 p = gl_PointCoord - .5;
    float a;
    if (uStreak > .5) { p.x += p.y * uSlant; a = (1. - smoothstep(.02, .07, abs(p.x))) * (1. - smoothstep(.3, .5, abs(p.y))); }
    else { float r = length(p) * 2.; a = exp(-r * r * 3.5) * (1. - smoothstep(.85, 1., r)); }
    gl_FragColor = vec4(vC * vA * a, vA * a); }`;
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const wrap = x => x - Math.floor(x);
// Each kind: how many by default, additive (light) or not, and where particle i is at time t:
// [x, y] in frame units (y up, centred), its size in pixels, alpha and colour mix (0..1 between the two colours).
const KINDS = {
  dust: { count: 70, add: true, colors: ['#fff1d6', '#ffd9a0'], at(i, t, o) {
    const x = wrap(rnd(i, 1) + t * (rnd(i, 2) - 0.5) * 0.02 * o.speed), y = wrap(rnd(i, 3) + t * 0.012 * o.speed * (0.5 + rnd(i, 4)));
    return [(x - 0.5) * FRAME + Math.sin(t * 0.7 + i) * 0.01, y - 0.5, 2 + 4 * rnd(i, 5), (0.15 + 0.35 * rnd(i, 6)) * (0.6 + 0.4 * Math.sin(t * (1 + rnd(i, 7) * 2) + i)), rnd(i, 8)];
  } },
  embers: { count: 90, add: true, colors: ['#ff6a1a', '#ffd27a'], at(i, t, o, from) {
    const life = 1.6 + 2.2 * rnd(i, 1), k = wrap(t * o.speed / life + rnd(i, 2));
    const x = from[0] + (rnd(i, 3) - 0.5) * o.spread + Math.sin(t * 2.3 + i) * 0.03 * k;
    return [x, from[1] + k * o.rise * (0.6 + 0.4 * rnd(i, 4)), 3 + 5 * rnd(i, 5) * (1 - k * 0.6), (1 - k) ** 1.4 * (0.6 + 0.4 * Math.sin(t * 13 + i * 3)), rnd(i, 6) * (1 - k)];
  } },
  sparkles: { count: 40, add: true, colors: ['#fff6d8', '#ffd36b'], at(i, t, o, from) {
    const a = rnd(i, 1) * 6.283, r = Math.sqrt(rnd(i, 2)) * o.spread;
    const tw = Math.max(0, Math.sin(t * (2 + 3 * rnd(i, 3)) * o.speed + i * 2.1)) ** 6;
    return [from[0] + Math.cos(a) * r, from[1] + Math.sin(a) * r + t * 0.01, 4 + 9 * rnd(i, 4) * tw, tw, rnd(i, 5)];
  } },
  fireflies: { count: 26, add: true, colors: ['#d9ff7a', '#fff2a0'], at(i, t, o) {
    const s = 0.25 * o.speed;
    const x = 0.5 + 0.45 * Math.sin(t * s * (0.5 + rnd(i, 1)) + rnd(i, 2) * 6.283), y = 0.15 + 0.7 * wrap(rnd(i, 3) + 0.04 * Math.sin(t * s + i));
    return [(x - 0.5) * FRAME, y - 0.5, 5 + 5 * rnd(i, 4), Math.max(0, Math.sin(t * (1 + rnd(i, 5)) + i)) ** 2, rnd(i, 6)];
  } },
  ash: { count: 80, add: false, colors: ['#9a948c', '#d8d2c8'], at(i, t, o) {
    const y = wrap(rnd(i, 1) - t * 0.035 * o.speed * (0.6 + rnd(i, 2)));
    return [(rnd(i, 3) - 0.5) * FRAME + Math.sin(t * 0.9 + rnd(i, 4) * 6.283) * 0.03, y - 0.5, 2.5 + 4 * rnd(i, 5), 0.35 + 0.4 * rnd(i, 6), rnd(i, 7)];
  } },
  rain: { count: 160, add: false, streak: true, colors: ['#c8d6e8', '#eef4ff'], at(i, t, o) {
    const y = wrap(rnd(i, 1) - t * 1.7 * o.speed * (0.8 + 0.4 * rnd(i, 2)));
    return [wrap(rnd(i, 3) + (1 - y) * 0.12 / LAPAD) * FRAME * 1.2 - FRAME * 0.6, y * 1.1 - 0.55, 26 + 26 * rnd(i, 4), 0.18 + 0.25 * rnd(i, 5), rnd(i, 6)];
  } },
};
// particles('dust' | 'embers' | 'sparkles' | 'fireflies' | 'ash' | 'rain', { count, colors: [a, b], strength, speed,
//   from (embers, sparkles: the picture point they rise from or gather round), spread (how wide, in frame heights),
//   rise (how high embers go) })
export function particles(kind, o = {}) {
  const K = KINDS[kind];
  if (!K) throw new Error(`no particles "${kind}": ${Object.keys(KINDS).join(', ')}`);
  const n = o.count ?? Math.round(K.count * (kind === 'embers' || kind === 'sparkles' ? 1 : LAPAD));   // as thick over a wide frame
  const opt = { speed: o.speed ?? 1, spread: o.spread ?? (kind === 'sparkles' ? 0.12 : 0.18), rise: o.rise ?? 0.45 };
  const [c0, c1] = (o.colors ?? K.colors).map(color);
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uStreak: { value: K.streak ? 1 : 0 }, uSlant: { value: -0.12 } }, vertexShader: PART_VERT, fragmentShader: PART_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
    blending: K.add ? THREE.AdditiveBlending : THREE.CustomBlending,
    ...(K.add ? {} : { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) }));
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  pts.material.userData.own = true;
  const tmp = new THREE.Color();
  return {
    object: pts,
    update({ lt, t, dur, place, zoom }) {
      const k = at(o.strength, lt, dur) ?? 1, from = o.from ? place(at(o.from, lt, dur, true)) : [0, 0];
      const sc = Math.sqrt(zoom);
      for (let i = 0; i < n; i++) {
        const [x, y, s, a, m] = K.at(i, t, { ...opt, spread: opt.spread * sc, rise: opt.rise * sc }, from);
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = 2;
        size[i] = s * (o.size ?? 1) * sc * PX; alpha[i] = Math.max(0, Math.min(1, a * k));
        tmp.copy(c0).lerp(c1, m);
        col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      }
      for (const name of ['position', 'aSize', 'aAlpha', 'aColor']) g.attributes[name].needsUpdate = true;
    },
  };
}

// ---------- mist and smoke ----------
const MIST_FRAG = /* glsl */`uniform vec3 uColor; uniform float uK, uT, uMode, uH; uniform vec2 uAt; uniform float uW;
  ${COMMON}
  void main() {
    vec2 p = vec2((vUv.x - .5) * ${FRAME.toFixed(6)}, vUv.y - .5);
    float m;
    vec2 flow;
    if (uMode < .5) { m = 1. - smoothstep(0., uH, vUv.y); flow = vec2(uT * .03, 0.); }                 // low: along the ground
    else if (uMode < 1.5) { m = 1.; flow = vec2(uT * .02, uT * .005); }                                   // all: a haze
    else { float up = p.y - uAt.y; float w = uW + max(0., up) * .9;                                       // plume: smoke rising
      m = (1. - smoothstep(0., w, abs(p.x - uAt.x - up * .15))) * smoothstep(-.02, .04, up) * (1. - smoothstep(uH * .5, uH, up));
      flow = vec2(0., -uT * .06); }
    float n = fbm(p * vec2(3.5, 5.) + flow * 6. + vec2(0., uMode > 1.5 ? -uT * .25 : 0.));
    float a = uK * m * smoothstep(.25, .85, n);
    gl_FragColor = vec4(uColor * a, a); }`;
// mist({ kind: 'low' (ground fog, up to height h of the frame) | 'all' (a haze) | 'plume' (smoke rising from a
//   picture point `at`, `width` wide at its foot), color, strength, speed, h })
export function mist({ kind = 'low', color: c = '#d8dde6', strength = 0.5, speed = 1, h = 0.35, at: where = [0.5, 0.5], width = 0.04 } = {}) {
  const u = { uColor: { value: color(c) }, uK: { value: 0 }, uT: { value: 0 }, uMode: { value: { low: 0, all: 1, plume: 2 }[kind] ?? 0 },
    uH: { value: h }, uAt: { value: new THREE.Vector2() }, uW: { value: width } };
  const m = quad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: MIST_FRAG, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.renderOrder = 1;
  m.material.userData.own = true;
  return {
    object: m,
    update({ lt, t, dur, place }) {
      u.uK.value = at(strength, lt, dur) ?? 0.5;
      u.uT.value = t * speed;
      if (kind === 'plume') u.uAt.value.set(...place(at(where, lt, dur, true)));
    },
  };
}

// ---------- lightning: the whole frame flashes, twice, at each time given (shot seconds) ----------
export function flash({ times = [], color: c = '#e8eeff', strength = 0.8 } = {}) {
  const m = quad(new THREE.MeshBasicMaterial({ color: color(c), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  m.renderOrder = 5;
  m.material.userData.own = true;
  const spike = u => (u < 0 ? 0 : Math.exp(-u * 14) + (u > 0.16 ? 0.7 * Math.exp(-(u - 0.16) * 9) : 0));
  return {
    object: m,
    update({ lt }) { m.material.opacity = Math.min(1, strength * times.reduce((s, ti) => s + spike(lt - ti), 0)); },
  };
}
