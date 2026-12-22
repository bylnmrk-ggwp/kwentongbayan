// Light on the flat cards (people in tauhan.js, animals in hayop.js), so they stand in the scene instead of looking
// like stickers on it: a card is shaded like a rounded body, warm on the sun's side and cool on the other, and the
// shadows of houses, grills, trees and furniture fall across it. The lamps light it evenly, as before: rounding their
// light too left grey patches on a face under a street lamp.
import * as THREE from 'three';

// how much of a light stays on a card standing in a shadow, so a face in the shade still reads
const SA_ANINO = .45;

// The roundness comes from the drawing's own outline: around each pixel, the side where the picture ends is the side the
// surface turns to. It reads the picture's mipmaps in the shader, so a mouth redrawn every frame costs nothing.
// The sun's side of the screen decides warm or cool, even when it shines from straight ahead or behind; the moon, a weak
// light, only tints a little.
const LILIM = `
  #if NUM_DIR_LIGHTS > 0
    vec2 px = 1. / vec2(textureSize(map, 0));
    float taas = float(textureSize(map, 0).y);
    vec2 labas = vec2(0.);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * .5236; vec2 d = vec2(cos(a), sin(a));
      labas -= d * textureLod(map, vMapUv + d * taas * .035 * px, 4.).a;
      labas -= d * textureLod(map, vMapUv + d * taas * .085 * px, 5.).a * 1.4;
    }
    vec3 bilog = normalize(normal + (vKardX * labas.x + vKardY * labas.y) * .16);
    vec3 araw = directionalLights[0].direction, kulay = directionalLights[0].color;
    float lakas = max(max(kulay.r, kulay.g), max(kulay.b, .001));
    vec2 gilid = araw.xy / max(length(araw.xy), .001);
    float s = smoothstep(.22, .8, dot(bilog, normalize(vec3(gilid, .4))) * .5 + .5);
    vec3 lamig = vec3(.6, .62, .86), init = mix(vec3(1.12), kulay / lakas * 1.14, .4);
    outgoingLight *= mix(vec3(1.), mix(lamig, init, s), .25 + .75 * smoothstep(.1, 1.6, lakas));
  #endif
`;
function liwanag(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec3 vKardX, vKardY;\nvoid main() {\n  vKardX = normalize(normalMatrix * vec3(1., 0., 0.)); vKardY = normalize(normalMatrix * vec3(0., 1., 0.));');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
      #define getShadow(a, b, c, d, e, f) mix(${SA_ANINO}, 1., getShadow(a, b, c, d, e, f))`)
    .replace('void main() {', 'varying vec3 vKardX, vKardY;\nvoid main() {')
    .replace('#include <opaque_fragment>', LILIM + '\n#include <opaque_fragment>');
}
// the material of a card drawn on the canvas texture tex
export function kardMat(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xe8e8e8, emissiveIntensity: .36, color: 0xeeeeee, alphaTest: .5, side: THREE.DoubleSide });
  m.onBeforeCompile = liwanag;
  return m;
}
