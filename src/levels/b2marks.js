// The basement's corridors look alike in the dark, so each corner has one thing you'd remember it by, fixed to the wall and there for a
// reason: a fire hose on its reel by the air handlers, the first aid point where the corridor turns up past the boilers, and the
// right extinguisher outside the electrical room. (The emergency shower used to stand alone out here. It's in the cooling plant now, by the
// chemicals it was for.)
import * as THREE from 'three';
import { defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { sign } from '../game/things.js';
import { pipeRun, pipeCollar } from './common.js';
import * as P from '../world/props.js';
import { floorDrain } from '../world/drain.js';

const E = Math.PI / 2, Q = Math.PI / 2;
defineMat('reel_red', () => new THREE.MeshStandardMaterial({ color: 0x8e1c14, roughness: 0.45, metalness: 0.25 }));
defineMat('hose_old', () => new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.85 }));
defineMat('canvas_orange', () => new THREE.MeshStandardMaterial({ color: 0x9c4a1c, roughness: 0.95 }));
defineMat('aid_green', () => new THREE.MeshStandardMaterial({ color: 0x1d6b41, roughness: 0.6 }));
defineMat('stripe_yb', () => new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvasTex(128, 128, (c, w, h) => {
  c.fillStyle = '#b58a1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1916'; for (let i = -h; i < w; i += 64) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 32, h); c.lineTo(i + 32 + h, 0); c.lineTo(i + h, 0); c.fill(); } }, { wrap: true }) }));

export function cornerMarks(floor, B, g) {
  const H = g.ceil;
  // ---- the fire hose, on the core's east side, across from the service bay's door: 30 m of it on a red drum
  {
    const x = 29.6, z = 20.4, y = 1.35;
    B.box('steel_dark', x + 0.03, y - 0.09, z, 0.06, 0.18, 0.5); B.cyl('steel_dark', x + 0.17, y, z, 0.05, 0.05, 0.32, 12, 0, 0, Q);
    for (const d of [0.09, 0.27]) { B.cyl('reel_red', x + d, y, z, 0.4, 0.4, 0.012, 40, 0, 0, Q); }
    B.cyl('hose_old', x + 0.18, y, z, 0.33, 0.33, 0.165, 32, 0, 0, Q);
    B.cyl('steel', x + 0.283, y, z, 0.09, 0.09, 0.02, 20, 0, 0, Q);
    // the loose end: down off the drum to its nozzle in a clip
    B.pipe('hose_old', [x + 0.18, y - 0.12, z + 0.33], [x + 0.14, y - 0.62, z + 0.36], 0.016); B.cyl('brass', x + 0.13, y - 0.72, z + 0.365, 0.014, 0.024, 0.2, 12); B.box('steel_dark', x + 0.05, y - 0.7, z + 0.365, 0.1, 0.03, 0.05);
    // its feed: up the wall to the main, with a stop valve
    pipeRun(B, 'pipe_red', [[x + 0.06, y, z - 0.1], [x + 0.06, y, z - 0.52], [x + 0.06, H, z - 0.52]], 0.024); pipeCollar(B, 'pipe_red', [x + 0.06, H, z - 0.52], [x + 0.06, y, z - 0.52], 0.024);
    B.cyl('pipe_red', x + 0.13, y + 0.45, z - 0.52, 0.055, 0.055, 0.018, 14, 0, 0, Q); B.cyl('steel_dark', x + 0.095, y + 0.45, z - 0.52, 0.01, 0.01, 0.07, 8, 0, 0, Q);
    sign(B, 'FIRE HOSE', x + 0.012, y + 0.62, z, E, 0.62, 0.17, { bg: '#7a1a12', fg: '#eee6d6' });
    g.rasterBox(x, z - 0.4, x + 0.29, z + 0.4, 1.8);
  }
  // ---- first aid, on the wall you walk toward down the south corridor: the cabinet, and a stretcher strapped up beside it
  {
    const x = 11.6, z = 22.95;
    B.box('painted_metal', x + 0.08, 1.2, z, 0.16, 0.62, 0.5); B.box('steel_dark', x + 0.162, 1.215, z, 0.004, 0.59, 0.47); B.box('painted_metal', x + 0.166, 1.225, z, 0.006, 0.57, 0.45);
    B.box('aid_green', x + 0.171, 1.33, z, 0.004, 0.36, 0.12); B.box('aid_green', x + 0.171, 1.45, z, 0.004, 0.12, 0.36); B.box('steel', x + 0.176, 1.48, z - 0.2, 0.014, 0.08, 0.02);
    sign(B, 'FIRST AID', x + 0.012, 1.98, z + 0.28, E, 1.02, 0.2, { bg: '#1d5b39', fg: '#eee6d6' });
    const s = z + 0.62; // the stretcher: canvas between two poles, stood on end in brackets
    for (const d of [-0.2, 0.2]) { B.cyl('desk', x + 0.09, 1.0, s + d, 0.018, 0.018, 1.9, 10); }
    B.box('canvas_orange', x + 0.075, 0.24, s, 0.012, 1.5, 0.38); for (const y of [0.45, 1.45]) { B.box('rubber', x + 0.095, y, s, 0.03, 0.05, 0.46); B.box('steel_dark', x + 0.03, y, s, 0.06, 0.05, 0.06); }
    g.rasterBox(x, z - 0.25, x + 0.18, s + 0.24, 1.9);
  }
  // ---- and outside the electrical room, the one extinguisher you could use on it, on its own board
  {
    const x = 12.6, z = 11.62; B.box('painted_metal', x + 0.008, 0.72, z, 0.016, 1.12, 0.36);
    P.extinguisher(B, x + 0.13, 0.86, z, [-1, 0]); sign(B, '', x + 0.018, 1.66, z, E, 0.3, 0.13, { lines: ['CO2', 'ELECTRICAL FIRES'], bg: '#16181a', fg: '#eee6d6' });
  }
}

// the emergency shower and eyewash over its own drain, fed from the floor: on a wall at x, facing +x. It stands a few steps from where they
// handled the cooling water's chemicals (b2rooms.js), and for nothing else
export function emergencyShower(B, g, x, z) {
  const X = x + 0.42; // (green, not yellow: the only yellow pipe down here is the fuel's)
  for (const s of [-1, 1]) B.box('stripe_yb', x + 0.52, 0, z + s * 0.48, 1.04, 0.005, 0.1); B.box('stripe_yb', x + 0.99, 0, z, 0.1, 0.005, 0.86); // kept clear
  floorDrain(B, X + 0.08, 0, z);
  pipeRun(B, 'aid_green', [[x + 0.1, 0, z], [x + 0.1, 2.3, z], [X, 2.3, z], [X, 2.16, z]], 0.026); pipeCollar(B, 'aid_green', [x + 0.1, 0, z], [x + 0.1, 1, z], 0.026);
  for (const y of [0.6, 1.9]) B.box('steel_dark', x + 0.05, y, z, 0.1, 0.03, 0.06);
  B.cyl('aid_green', X, 2.12, z, 0.03, 0.15, 0.09, 24); // the rose
  B.pipe('steel', [X - 0.2, 2.28, z + 0.024], [X - 0.2, 1.72, z + 0.024], 0.005); B.pipe('steel', [X - 0.2, 1.72, z + 0.024], [X - 0.29, 1.58, z + 0.024], 0.006); B.pipe('steel', [X - 0.2, 1.72, z + 0.024], [X - 0.11, 1.58, z + 0.024], 0.006); B.pipe('steel', [X - 0.29, 1.58, z + 0.024], [X - 0.11, 1.58, z + 0.024], 0.007); // its pull
  B.cyl('aid_green', x + 0.32, 0.98, z, 0.17, 0.06, 0.1, 24); B.cyl('steel_dark', x + 0.32, 1.032, z, 0.155, 0.155, 0.004, 24); pipeRun(B, 'aid_green', [[x + 0.1, 0.9, z], [x + 0.32, 0.9, z], [x + 0.32, 0.935, z]], 0.02); // the bowl
  for (const d of [-0.05, 0.05]) B.cyl('steel', x + 0.32, 1.06, z + d, 0.012, 0.012, 0.06, 10);
  B.box('steel', x + 0.36, 1.0, z + 0.2, 0.12, 0.012, 0.09, 0, 0, 0.3);
  sign(B, 'EMERGENCY SHOWER', x + 0.012, 1.42, z - 0.62, E, 0.72, 0.17, { bg: '#1d5b39', fg: '#eee6d6' });
  g.rasterBox(x, z - 0.18, x + 0.5, z + 0.18, 1.1);
}
