// THE EDIT. A worked example: 7 shots, 21.5 s, from the legend of Kanlaon (its pictures are the ones in pinta.json).
// Replace CAPTIONS, DURATION and the shots with your reel's; keep the helpers you use.
// Every shot moves from its first frame (zoom, look, parallax, dolly: galaw.js says what each does), a new view every
// 2 to 4 s, something alive on top (a glow, embers, dust, mist, smoke), and the beats land on the words: a white flash on
// the curse, the man turning into the mountain while the line says so, the eruption shaking the frame.
import { painting, glow, particles, mist, flash } from './pinta.js';
import { WORDS } from './words.js';

export const DURATION = 21.5;
// [start, text, end?]
export const CAPTIONS = [
  [0.2, 'Isang panata'], [1.1, 'sa batong dambana'], [3.4, 'Si Kanlaon'], [4.2, 'ang diyos'], [4.9, 'ng apoy'],
  [7.0, 'Isinumpa niya'], [8.0, 'ang lupa'], [10.2, 'At ang katawan niya'], [11.6, 'ay naging bundok'],
  [14.2, 'Nabiyak'], [14.9, 'ang dambana'], [17.4, 'Hanggang ngayon'], [18.5, 'gising pa siya', 21.2],
];
// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black, for a dip inside the reel. None at the end: the reel stops
// on its last shot 0.5 s after the last word, so the replay runs straight into the hook.
export const FADES = [];

// When tl_timing.py has run, time shots from the words: LS(line) = when script line `line` starts, WS(line, k) = its
// k-th word. The fallback is used while words.js is empty (this example).
export const LS = (line, fb) => WORDS.find(w => w.line === line)?.s ?? fb;
export const WS = (line, k, fb) => WORDS.filter(w => w.line === line)[k]?.s ?? fb;

// [start, build, options]: each shot runs until the next one starts. options.in opens it with 'fade' (the last shot
// melts into it), 'white' (a flash) or 'black'; inLen how long that takes.
const SH = [
  // hook: hands on the altar, light growing between the fingers as the camera pushes in
  [0, () => painting('kamay', {
    galaw: { zoom: [1.04, 1.2], look: [[0.5, 0.5], [0.56, 0.55]], dolly: [0, 0.12] },
    layers: [glow({ at: [0.6, 0.56], size: 0.45, color: '#ffc46a', strength: [[0, 0.2], [2.5, 0.9]], pulse: 0.12 }), particles('dust', { strength: 0.8 })],
  })],
  // the god raises his arms to the sky (his clip: a "kilos" in pinta.json), the camera pushing in slowly, sand lifting
  [3.3, () => painting('kanlaon', {
    galaw: { zoom: [1.06, 1.14], look: [[0.5, 0.46], [0.5, 0.42]] },
    layers: [mist({ kind: 'low', color: '#d9c29a', strength: 0.45, h: 0.25 }), particles('dust', { colors: ['#e8d3a8', '#c9a878'] })],
  }), { in: 'fade' }],
  // the curse: a flash, the ground cracking (the sky flashes on the word), the camera shaking; his arms stay up (from:
  // the clip carries on past its end, so it holds its last frame)
  [6.9, () => painting('kanlaon', {
    from: 3.6,
    galaw: { zoom: [1.25, 1.4], look: [0.5, 0.62], shake: [[0, 0.008], [1.5, 0.002]] },
    layers: [flash({ times: [0.05, 1.6] }), particles('embers', { from: [0.5, 0.9], spread: 0.35, rise: 0.3, strength: 0.7 })],
  }), { in: 'white' }],
  // the man turns into the mountain, from his feet up, with a burning edge
  [10.1, () => painting(['tao', 'bundok'], {
    galaw: { zoom: [1.05, 1.15], look: [0.5, 0.48], dolly: [0, -0.08] },
    change: { from: 1.2, to: 3.6, way: 'up', edge: '#ff8a30' },
    layers: [mist({ kind: 'low', strength: 0.5, h: 0.3 }), particles('embers', { from: [0.5, 0.75], spread: 0.3, strength: [[0, 0], [1.4, 0.9]] })],
  }), { in: 'fade' }],
  // the altar splits: lava light pulsing, smoke rising, ash falling
  [14.1, () => painting('dambana', {
    galaw: { zoom: [1.25, 1.08], look: [0.5, 0.55], parallax: [[0, 0.01], [0, -0.01]] },
    layers: [glow({ at: [0.53, 0.74], size: 0.5, color: '#ff7a24', strength: 0.9, pulse: 0.3 }), mist({ kind: 'plume', at: [0.5, 0.1], color: '#5a5350', strength: 0.6, h: 0.5 }), particles('ash')],
  }), { in: 'black', inLen: 0.3 }],
  // today: the volcano, its smoke really billowing (its clip), the camera rising to the crater
  [17.3, () => painting('bulkan', {
    galaw: { zoom: [1.02, 1.14], look: [[0.5, 0.62], [0.5, 0.52]], dolly: [0, 0.04], focus: 0.2 },
    layers: [mist({ kind: 'plume', at: [0.5, 0.5], color: '#6b6460', strength: 0.5, width: 0.03, h: 0.6 }), glow({ at: [0.5, 0.505], size: 0.12, color: '#ff6a20', strength: 1.2, pulse: 0.25 })],
  }), { in: 'fade', inLen: 0.6 }],
  // the cover: closer on the crater, a tremor, the smoke carrying on from the last shot (from: its 2.3 s)
  [19.6, () => painting('bulkan', {
    from: 2.3,
    galaw: { zoom: [1.5, 1.6], look: [0.5, 0.48], shake: 0.003 },
    layers: [mist({ kind: 'plume', at: [0.5, 0.5], color: '#6b6460', strength: 0.55, width: 0.04, h: 0.7 }), glow({ at: [0.5, 0.505], size: 0.18, color: '#ff6a20', strength: 1.4, pulse: 0.3 }), particles('embers', { from: [0.5, 0.505], spread: 0.08, rise: 0.25 })],
  })],
];

export const SHOTS = SH.map(([start, build, o = {}], i) => ({ start, end: SH[i + 1]?.[0] ?? DURATION, build, ...o }));
