// Black ink outlines on the 3D world, the look of the viral "2D people in a 3D world" shorts. Ported from the
// cartoon-3d-short skill's ink.ts (github.com/mromidev/claude-animated-shorts, Copyright (c) 2026 Mr omi, MIT licence in
// ink.LICENSE next to this file), with its measured widths: 5.1 px at 6 m to
// 3.3 px at 90 m on a 1080x1920 frame, near-black, lines only on silhouettes, depth jumps and creases.
//
//  1. The world is drawn again with a normal material into its own target: view-space normal (rgb), coverage (a) and
//     depth. People cards write a = 0.4: they hide the lines behind them but never get an outline of their own (they
//     carry their own drawn one). Sprites, points, lines (rain), glows and anything that doesn't write depth are left out.
//  2. Edge mask: a depth jump inks the NEAR side only (2nd difference of 1/z, zero on any plane), a crease (normals
//     more than 35-50 degrees apart at the same depth) inks both sides; widths shrink a little with distance.
//  3. The mask is blended over the frame in display gamma (like the canvas-drawn people), before depth of field, so
//     the blur softens the lines with the background.
// Speech bubbles and marks (layer OVERLAY) are drawn by OverlayPass after the ink, so no line crosses them.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

/** Layer for overlays drawn after the ink: speech bubbles, ! and ? marks (tauhan.js puts bula/marka there). */
export const OVERLAY = 4;

const DEF = {
  color: '#030303', strength: 1.0,
  widthNear: 5.1, widthFar: 3.3, distNear: 6, distFar: 90, creaseScale: 0.8,
  depthLo: 0.01, depthHi: 0.03, angleLo: 35, angleHi: 50, concaveGain: 0.7,
  farOpacity: 0.95, fadeNear: 150, fadeFar: 450, fogInk: 1.0, fogStart: 0,
  // things thinner than this on screen get no outline: far grass, stubble, pebbles and grains would turn into black
  // specks. Measured on the half-width of the object's middle box dimension (so a tall thin stalk counts as thin and a
  // flat sign or grille as wide), in px on a 1280-high frame. Full lines from tinyHi px.
  tinyLo: 6, tinyHi: 14,
};

const NORMAL_VERT = /* glsl */ `
#include <common>
uniform mat3 cutUv;
uniform vec3 bCenter;     // geometry bounding box: centre and size, in object units
uniform vec3 bSize;
uniform float pxPerUnit;  // screen px per view-space unit at distance 1 (p11 * height / 2)
uniform vec2 tiny;        // tinyLo, tinyHi (px)
varying vec3 vN;
varying vec3 vV;
varying vec2 vCut;
varying float vInk;
void main() {
  #ifdef USE_INSTANCING
    mat4 inkIm = instanceMatrix;
  #else
    mat4 inkIm = mat4(1.0);
  #endif
  mat3 m3 = mat3(modelMatrix) * mat3(inkIm);
  vec3 ext = bSize * vec3(length(m3[0]), length(m3[1]), length(m3[2]));
  float mid = ext.x + ext.y + ext.z - max(ext.x, max(ext.y, ext.z)) - min(ext.x, min(ext.y, ext.z));
  vec4 cv = modelViewMatrix * (inkIm * vec4(bCenter, 1.0));
  vInk = smoothstep(tiny.x, tiny.y, 0.5 * mid * pxPerUnit / max(-cv.z, 0.01));
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  vN = transformedNormal;
  vCut = (cutUv * vec3(uv, 1.0)).xy;
  #include <begin_vertex>
  #include <project_vertex>
  vV = mvPosition.xyz;
}`;
const NORMAL_FRAG = /* glsl */ `
uniform sampler2D tCut;
uniform float cut;      // alphaTest of the source material (0 = no cut-out)
uniform float cutG;     // 1 = the cut-out is an alphaMap (green channel), 0 = the map's alpha
uniform float marker;   // 1 = world, 0.4 = a person card (hides lines, gets none)
varying vec3 vN;
varying vec3 vV;
varying vec2 vCut;
varying float vInk;
void main() {
  if (cut > 0.0) { vec4 s = texture2D(tCut, vCut); if (mix(s.a, s.g, cutG) < cut) discard; }
  vec3 n;
  if (dot(vN, vN) < 1e-8) n = normalize(cross(dFdx(vV), dFdy(vV)));
  else n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  // a: < 0.5 = no ink here (card); 0.5..1 = world, with its own line strength (0 for tiny things)
  gl_FragColor = vec4(n, marker < 1.0 ? marker : 0.5 + 0.5 * vInk);
}`;

const MASK_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float cNear, cFar, p00, p11;
uniform float wNear, wFar, dNear, dFar, creaseScale, depthLo, depthHi, cosLo, cosHi, concaveGain;
uniform float farOpacity, fadeNear, fadeFar, strength, pxScale;
uniform int fogMode;      // 0 none, 1 linear (fogA = near, fogB = far), 2 exp2 (fogA = density)
uniform float fogA, fogB, fogStart;
varying vec2 vUv;

const vec2 STEP[4] = vec2[4](vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(1.0, 1.0), vec2(1.0, -1.0));
const float SLEN[4] = float[4](1.0, 1.0, 1.41421, 1.41421);
#define RMAX 9

float dist(vec2 uv) { return -perspectiveDepthToViewZ(textureLod(tDepth, uv, 0.0).x, cNear, cFar); }
vec3 viewPos(vec2 uv, float d) { vec2 n = uv * 2.0 - 1.0; return vec3(n.x * d / p00, n.y * d / p11, -d); }

float crease(vec3 n0, vec3 P0, float zc, vec2 uq, float zq) {
  vec4 nq = textureLod(tNormal, uq, 0.0);
  if (nq.a < 0.5 || abs(zq - zc) > zc * depthLo) return 0.0;
  float k = 1.0 - smoothstep(cosHi, cosLo, dot(n0, nq.xyz));
  if (dot(viewPos(uq, zq) - P0, n0) > 0.0) k *= concaveGain;
  return k;
}

void main() {
  vec4 nc = textureLod(tNormal, vUv, 0.0);
  if (nc.a < 0.5) { gl_FragColor = vec4(0.0); return; }   // sky, people cards: no ink here
  float zc = dist(vUv);
  float t = clamp(log(zc / dNear) / log(dFar / dNear), 0.0, 1.0);
  float w = mix(wNear, wFar, t) * pxScale;
  float hc = 0.5 * w * creaseScale;
  float Wc = 1.0 / zc;
  vec3 n0 = nc.xyz;
  vec3 P0 = viewPos(vUv, zc);
  float eD = 0.0, eN = 0.0;
  for (int a = 0; a < 4; a++) {
    for (int r = 1; r <= RMAX; r++) {
      vec2 o = STEP[a] * texel * float(r);
      float d = (float(r) - 0.5) * SLEN[a];
      float cw = clamp(w + 0.5 - d, 0.0, 1.0);
      float ch = clamp(hc + 0.5 - d, 0.0, 1.0);
      if (cw <= 0.0 && ch <= 0.0) break;
      float z1 = dist(vUv - o), z2 = dist(vUv + o);
      float s = (1.0 / z1 + 1.0 / z2 - 2.0 * Wc) / Wc;
      eD = max(eD, smoothstep(depthLo, depthHi, -s) * cw);
      if (ch > 0.0) eN = max(eN, max(crease(n0, P0, zc, vUv - o, z1), crease(n0, P0, zc, vUv + o, z2)) * ch);
    }
  }
  float ink = max(eD, eN) * clamp((nc.a - 0.5) * 2.0, 0.0, 1.0) * strength * mix(1.0, farOpacity, t) * (1.0 - smoothstep(fadeNear, fadeFar, zc));
  float fz = max(zc - fogStart, 0.0), fogK = 0.0;
  if (fogMode == 1 && fogB > fogA) fogK = clamp((zc - max(fogA, fogStart)) / (fogB - max(fogA, fogStart)), 0.0, 1.0);
  if (fogMode == 2) fogK = 1.0 - exp(-fogA * fogA * fz * fz);
  gl_FragColor = vec4(ink, fogK, 0.0, 1.0);
}`;

const COMP_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tMask;
uniform vec2 texel;
uniform vec3 inkColor, fogColor;
uniform float fogInk;
uniform int debug;
varying vec2 vUv;
float m(float x, float y) { return texture2D(tMask, vUv + vec2(x, y) * texel).r; }
void main() {
  float a = (4.0 * m(0.0, 0.0) + 2.0 * (m(1.0, 0.0) + m(-1.0, 0.0) + m(0.0, 1.0) + m(0.0, -1.0))
    + m(1.0, 1.0) + m(-1.0, 1.0) + m(1.0, -1.0) + m(-1.0, -1.0)) / 16.0;
  vec4 c = texture2D(tDiffuse, vUv);
  if (debug == 1) { gl_FragColor = vec4(vec3(1.0 - a), 1.0); return; }
  float fk = texture2D(tMask, vUv).g;
  fk = max(fk, max(texture2D(tMask, vUv + vec2(texel.x, 0.0)).g, texture2D(tMask, vUv - vec2(texel.x, 0.0)).g));
  fk = max(fk, max(texture2D(tMask, vUv + vec2(0.0, texel.y)).g, texture2D(tMask, vUv - vec2(0.0, texel.y)).g));
  vec3 inkC = mix(inkColor, fogColor, fk * fogInk);
  vec3 g = pow(max(c.rgb, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(pow(mix(g, pow(inkC, vec3(1.0 / 2.2)), a), vec3(2.2)), c.a);
}`;

const FS_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// what the ink does with an object: 'skip' (left out), 'card' (hides lines, gets none) or 'world'
function role(o) {
  if (o.userData.noInk) return 'skip';
  if (o.isSprite || o.isPoints || o.isLine) return 'skip';
  if (!o.isMesh) return null;
  if (o.customDepthMaterial) return 'card';                     // tauhan.js people
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  if (mats.some(m => m && (m.depthWrite === false || (m.isMeshBasicMaterial && m.alphaTest > 0)))) return 'skip';
  return 'world';
}

export class InkPass extends Pass {
  constructor(width, height, options = {}) {
    super();
    const o = { ...DEF, ...options };
    this.scene = null; this.camera = null;
    this.debug = 0;               // 1 = show only the ink mask
    this.rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      generateMipmaps: false, depthBuffer: true, samples: 0, depthTexture: new THREE.DepthTexture(width, height),
    });
    this.maskRT = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false,
    });
    this.normalMat = new THREE.ShaderMaterial({
      vertexShader: NORMAL_VERT, fragmentShader: NORMAL_FRAG, side: THREE.DoubleSide,
      uniforms: { tCut: { value: null }, cut: { value: 0 }, cutG: { value: 0 }, cutUv: { value: new THREE.Matrix3() }, marker: { value: 1 },
        bCenter: { value: new THREE.Vector3() }, bSize: { value: new THREE.Vector3(1e6, 1e6, 1e6) }, pxPerUnit: { value: 1 }, tiny: { value: new THREE.Vector2(o.tinyLo, o.tinyHi) } },
    });
    // per object: its own cut-out (map or alphaMap + alphaTest), its own culling side, and whether it is a person card
    this.normalMat.onBeforeRender = (_r, _s, _c, _g, obj, group) => {
      const mat = Array.isArray(obj.material) ? obj.material[group?.materialIndex ?? 0] : obj.material;
      const u = this.normalMat.uniforms;
      const tex = mat && mat.alphaTest > 0 ? (mat.alphaMap || mat.map) : null;
      u.tCut.value = tex; u.cut.value = tex ? mat.alphaTest : 0; u.cutG.value = tex && tex === mat.alphaMap ? 1 : 0;
      if (tex) { tex.updateMatrix(); u.cutUv.value.copy(tex.matrix); }
      u.marker.value = obj.userData.inkRole === 'card' ? 0.4 : 1.0;
      const g = obj.geometry; if (g && !g.boundingBox) g.computeBoundingBox();
      const bb = g?.boundingBox;
      if (bb && !bb.isEmpty()) { bb.getCenter(u.bCenter.value); bb.getSize(u.bSize.value); } else { u.bCenter.value.set(0, 0, 0); u.bSize.value.set(1e6, 1e6, 1e6); }
      this.normalMat.side = mat?.side ?? THREE.FrontSide;
      this.normalMat.uniformsNeedUpdate = true;
    };
    const texel = new THREE.Vector2(1 / width, 1 / height);
    this.maskMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: MASK_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tNormal: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, texel: { value: texel },
        cNear: { value: .1 }, cFar: { value: 1000 }, p00: { value: 1 }, p11: { value: 1 },
        wNear: { value: o.widthNear }, wFar: { value: o.widthFar }, dNear: { value: o.distNear }, dFar: { value: o.distFar },
        creaseScale: { value: o.creaseScale }, depthLo: { value: o.depthLo }, depthHi: { value: o.depthHi },
        cosLo: { value: Math.cos(o.angleLo * Math.PI / 180) }, cosHi: { value: Math.cos(o.angleHi * Math.PI / 180) },
        concaveGain: { value: o.concaveGain }, farOpacity: { value: o.farOpacity }, fadeNear: { value: o.fadeNear },
        fadeFar: { value: o.fadeFar }, strength: { value: o.strength }, pxScale: { value: height / 1920 },
        fogMode: { value: 0 }, fogA: { value: 0 }, fogB: { value: 0 }, fogStart: { value: o.fogStart },
      },
    });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, tMask: { value: this.maskRT.texture }, texel: { value: texel },
        inkColor: { value: new THREE.Color(o.color) }, fogColor: { value: new THREE.Color() }, fogInk: { value: o.fogInk }, debug: { value: 0 },
      },
    });
    this.quad = new FullScreenQuad(this.maskMat);
    this.base = { strength: o.strength };
    this.hidden = [];
  }

  /** per shot: ink strength 0..1 (0 turns the lines off) */
  setStrength(k) { this.maskMat.uniforms.strength.value = this.base.strength * k; }

  render(renderer, writeBuffer, readBuffer) {
    const scene = this.scene, cam = this.camera;
    // 1) world normals + depth, people cards as line-blockers, effects left out
    const hidden = this.hidden; hidden.length = 0;
    scene.traverse(o => {
      const r = role(o); if (!r) return;
      o.userData.inkRole = r;
      if (r === 'skip' && o.visible) { o.visible = false; hidden.push(o); }
    });
    const override = scene.overrideMaterial, background = scene.background, shadowAuto = renderer.shadowMap.autoUpdate;
    const clear = new THREE.Color(); renderer.getClearColor(clear); const clearA = renderer.getClearAlpha();
    this.normalMat.uniforms.pxPerUnit.value = cam.projectionMatrix.elements[5] * this.maskRT.height / 2 * (1280 / this.maskRT.height);
    scene.overrideMaterial = this.normalMat; scene.background = null; renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt); renderer.clear(true, true, false);
    renderer.render(scene, cam);
    scene.overrideMaterial = override; scene.background = background; renderer.shadowMap.autoUpdate = shadowAuto;
    renderer.setClearColor(clear, clearA);
    for (const o of hidden) o.visible = true;

    // 2) edge mask
    const u = this.maskMat.uniforms, e = cam.projectionMatrix.elements, fog = scene.fog;
    u.cNear.value = cam.near; u.cFar.value = cam.far; u.p00.value = e[0]; u.p11.value = e[5];
    u.fogMode.value = fog?.isFogExp2 ? 2 : fog?.isFog ? 1 : 0;
    u.fogA.value = fog?.isFogExp2 ? fog.density : fog?.near ?? 0; u.fogB.value = fog?.far ?? 0;
    if (fog) this.compMat.uniforms.fogColor.value.copy(fog.color);
    this.quad.material = this.maskMat;
    renderer.setRenderTarget(this.maskRT); this.quad.render(renderer);

    // 3) composite over the frame
    this.compMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.compMat.uniforms.debug.value = this.debug;
    this.quad.material = this.compMat;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  setSize(width, height) {
    this.rt.setSize(width, height); this.maskRT.setSize(width, height);
    this.maskMat.uniforms.texel.value.set(1 / width, 1 / height);
    this.maskMat.uniforms.pxScale.value = height / 1920;
  }

  dispose() {
    this.rt.depthTexture?.dispose(); this.rt.dispose(); this.maskRT.dispose();
    this.normalMat.dispose(); this.maskMat.dispose(); this.compMat.dispose(); this.quad.dispose();
  }
}

/** Draws only the OVERLAY layer (speech bubbles, marks) over the inked frame. Skipped when a shot has none. */
export class OverlayPass extends RenderPass {
  constructor() { super(new THREE.Scene(), new THREE.PerspectiveCamera()); this.clear = false; }
  render(renderer, writeBuffer, readBuffer, dt, maskActive) {
    let any = false;
    this.scene.traverseVisible(o => { if (o.layers.isEnabled(OVERLAY)) any = true; });
    if (!any) return;
    const cam = this.camera, layers = cam.layers.mask, bg = this.scene.background, shadowAuto = renderer.shadowMap.autoUpdate;
    cam.layers.set(OVERLAY); this.scene.background = null; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(readBuffer); renderer.clearDepth();
    super.render(renderer, writeBuffer, readBuffer, dt, maskActive);
    cam.layers.mask = layers; this.scene.background = bg; renderer.shadowMap.autoUpdate = shadowAuto;
  }
}
