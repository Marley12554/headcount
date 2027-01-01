// The basement's three corners that used to be nothing: two tunnels ran on past their last door to a blank wall, and the south corridor
// did the same past the fire pump. Now each belongs to a room. The west tunnel's end is the cooling plant's, where the water for the
// tower was treated and the plant's motors were switched. The east one's is old storage's, with the office furniture nobody wanted.
// The corridor's is the trash room, by the service bay, where the truck came.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R270 } from '../world/props.js';
import { defineMat } from '../render/materials.js';
import { sign } from '../game/things.js';
import { floorDrain } from '../world/drain.js';
import { label } from '../render/textures.js';
import { emergencyShower } from './b2marks.js';
import { pipeRun, pipeCollar, pipeHangers } from './common.js';

const E = Math.PI / 2, N = Math.PI, CARD = { bg: '#e6e0cc', fg: '#111' };
defineMat('bin_bag', () => new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.38, metalness: 0.05 }));
defineMat('bin_body', () => new THREE.MeshStandardMaterial({ color: 0x2c3a30, roughness: 0.7 }));
defineMat('glove_rub', () => new THREE.MeshStandardMaterial({ color: 0x2c5044, roughness: 0.7 }));
defineMat('sack_white', () => new THREE.MeshStandardMaterial({ color: 0x8f8b7e, roughness: 0.9 }));

// a tied bag, sat on the floor or on others
const BAG = [[0, 0.004], [0.2, 0.01], [0.285, 0.08], [0.3, 0.2], [0.245, 0.33], [0.12, 0.43], [0.035, 0.475], [0.03, 0.495], [0.06, 0.55], [0.015, 0.565]].map(([a, b]) => new THREE.Vector2(a, b));
const bagG = new THREE.LatheGeometry(BAG, 14); { const p = bagG.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.06 * Math.sin(a * 5) * Math.sin(p.getY(i) * 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } bagG.computeVertexNormals(); }
function bag(B, g, x, z, ry, k = 1, y = 0) {
  B.push(x, y, z, ry); B.add('bin_bag', bagG, new THREE.Matrix4().makeScale(k * 1.08, k, k * 0.94)); B.pop();
  if (!y) g.rasterBox(x - 0.26 * k, z - 0.24 * k, x + 0.26 * k, z + 0.24 * k, 0.5 * k, { occ: false });
}
// a four-wheeled bin, 1.3 m wide, the size a truck lifts. lid: how far up (0 shut), full: bags stood in it
function wheelBin(B, g, x, z, rot, { lid = 0, full = false } = {}) {
  const w = 1.3, d = 0.95, h = 1.18, t = 0.03; B.push(x, 0, z, rot); P.wallReg(B, 'wheeled bin', w, d, 1.3);
  B.box('bin_body', 0, 0.2, 0, w - 0.1, t, d - 0.1);
  for (const s of [-1, 1]) { B.box('bin_body', s * (w / 2 - 0.035), 0.2, 0, t, h - 0.2, d - 0.06, 0, 0, -s * 0.03); B.box('bin_body', 0, 0.2, s * (d / 2 - 0.035), w - 0.06, h - 0.2, t, 0, s * 0.03); }
  for (const s of [-1, 1]) { B.box('bin_body', s * (w / 2), h - 0.05, 0, 0.06, 0.06, d + 0.02); B.box('bin_body', 0, h - 0.05, s * (d / 2), w + 0.06, 0.06, 0.06); B.cyl('steel', s * (w / 2 + 0.06), h - 0.03, 0, 0.018, 0.018, 0.1, 10, 0, 0, E); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) { B.cyl('rubber', a * (w / 2 - 0.17), 0.08, b * (d / 2 - 0.15), 0.08, 0.08, 0.04, 14, 0, 0, E); B.box('steel_dark', a * (w / 2 - 0.17), 0.1, b * (d / 2 - 0.15), 0.07, 0.1, 0.07); }
  B.push(0, h + 0.01, d / 2, 0, lid); B.box('bin_body', 0, 0, -d / 2, w + 0.06, 0.035, d + 0.05); B.box('bin_body', 0, 0.035, -d / 2, w * 0.7, 0.02, d * 0.6); B.pop(); // hinged along the back
  B.pop(); P.footAny(g, x, z, w, d, rot, 1.25, { occ: false });
  if (full) { const c = Math.cos(rot), s = Math.sin(rot); for (const [u, v, a, k] of [[-0.3, -0.08, 0.4, 0.95], [0.28, -0.12, 1.9, 1.0], [0.02, 0.1, 3.0, 0.9]]) bag(B, g, x + u * c + v * s, z - u * s + v * c, a, k, 0.78); }
}

// ---------------- the trash room (x 41.6 to 47.4, z 24.6 to 28.4) ----------------
// bins in a row with their backs to the bay's wall, what was folded flat and tied across from them, and a clear way from the door to
// each. A tap and a drain, because it was hosed down
export function trashRoom(floor, B, g, H) {
  wheelBin(B, g, 43.75, 27.84, R0); wheelBin(B, g, 45.25, 27.84, R0, { lid: 0.5, full: true }); wheelBin(B, g, 46.72, 27.84, R0);
  bag(B, g, 44.5, 27.08, 0.7, 1); bag(B, g, 45.12, 27.05, 2.4, 0.92);
  // cardboard, flat, tied in bundles on a pallet
  P.pallet(B, g, 46.7, 25.25, 0); B.push(46.7, 0.13, 25.25, N); P.wallReg(B, 'cardboard bales', 1.15, 1.2, 0.8); B.pop();
  for (let i = 0; i < 4; i++) {
    const a = [0.02, -0.03, 0.015, 0.05][i], y = 0.13 + i * 0.19; for (let k = 0; k < 6; k++) B.box('cardboard', 46.7 + ((i * 3 + k * 5) % 7 - 3) * 0.006, y + k * 0.0305, 25.25 + ((i * 5 + k * 3) % 5 - 2) * 0.007, 1.06 - (k % 3) * 0.03, 0.029, 0.96 - (k % 2) * 0.04, a);
    for (const s of [-0.26, 0.26]) B.box('plastic_beige', 46.7 + s, y - 0.002, 25.25, 0.012, 0.188, 1.0, a);
  }
  g.rasterBox(46.12, 24.65, 47.3, 25.85, 0.9, { occ: false });
  // the two tubs for bottles and cans, and the hose on its tap
  for (const [x, m] of [[44.75, 'pipe_blue'], [45.4, 'pipe_blue']]) { B.push(x, 0, 24.9, N); P.wallReg(B, 'recycling tub', 0.56, 0.5, 0.85); B.box(m, 0, 0, 0, 0.5, 0.8, 0.46); B.box('plastic_dark', 0, 0.8, 0, 0.56, 0.05, 0.52); B.cyl('black', 0, 0.852, 0, 0.1, 0.1, 0.006, 18); B.pop(); g.rasterBox(x - 0.28, 24.62, x + 0.28, 25.17, 0.85, { occ: false }); }
  sign(B, 'BOTTLES AND CANS', 45.08, 1.35, 24.602, 0, 0.62, 0.13, CARD);
  const X = 43.1; pipeRun(B, 'steel', [[X, H, 24.68], [X, 1.0, 24.68]], 0.016); pipeCollar(B, 'steel', [X, H, 24.68], [X, 1, 24.68], 0.016); for (const y of [1.3, 2.4]) B.box('steel_dark', X, y, 24.64, 0.07, 0.03, 0.08);
  B.cyl('brass', X, 1.0, 24.74, 0.018, 0.018, 0.12, 10, E); B.cyl('brass', X, 1.035, 24.76, 0.006, 0.006, 0.06, 8); B.cyl('door_fire', X, 1.06, 24.76, 0.035, 0.035, 0.012, 12); B.pipe('brass', [X, 1.0, 24.79], [X, 0.94, 24.8], 0.014, 8);
  for (let k = 0; k < 4; k++) B.add('hose_old', new THREE.TorusGeometry(0.2 - k * 0.006, 0.014, 8, 28), new THREE.Matrix4().makeTranslation(X + 0.32, 1.02 - k * 0.012, 24.64 + k * 0.026)); B.box('steel_dark', X + 0.32, 1.16, 24.67, 0.16, 0.04, 0.14);
  B.pipe('hose_old', [X, 0.95, 24.8], [X + 0.14, 0.9, 24.7], 0.013, 8);
  floorDrain(B, 43.9, 0, 26.2);
  sign(B, 'FLATTEN ALL BOXES', 46.7, 1.6, 24.602, 0, 0.7, 0.13, CARD);
}

// ---------------- the cooling plant's south end (x 0.6 to 4.4, z -3.4 to 0.4) ----------------
export function plantEnd(floor, B, g, H) {
  // the switchboard for the pumps and the chillers, under the cable tray that comes through from the tunnel: its back to the wall, doors west
  const X = 4.12, Z = -1.75; B.push(X, 0, Z, R90); P.wallReg(B, 'motor starters', 2.4, 0.5, 2.1);
  B.box('steel_dark', 0, 0, 0, 2.4, 0.08, 0.5);
  for (let i = 0; i < 3; i++) {
    const x = -0.8 + i * 0.8; B.box('painted_metal', x, 0.08, 0, 0.79, 2.0, 0.5);
    for (let k = 0; k < 3; k++) { const y = 0.14 + k * 0.64; B.box('steel_dark', x, y, -0.2515, 0.72, 0.6, 0.004); B.box('painted_metal', x, y + 0.01, -0.256, 0.7, 0.58, 0.008); B.box('plastic_dark', x - 0.2, y + 0.3, -0.272, 0.05, 0.14, 0.026); B.cyl('steel', x + 0.28, y + 0.3, -0.264, 0.014, 0.014, 0.014, 10, E); for (const [e, m] of [[0.02, 'lamp_off_green'], [0.1, 'lamp_off_red']]) B.cyl(m, x + e, y + 0.47, -0.266, 0.016, 0.016, 0.014, 12, E); }
  }
  B.pop(); P.footAny(g, X, Z, 2.4, 0.5, R90, 2.1);
  sign(B, 'COOLING PLANT · MOTORS', X - 0.262, 2.0, Z, -E, 1.0, 0.07, { bg: '#c9a227', fg: '#111' });
  for (const z of [-2.5, -1.75, -1.0]) { const y = z < -2.4 ? H - 0.63 : H; pipeRun(B, 'steel', [[X + 0.05, 2.08, z], [X + 0.05, H, z]], 0.03); pipeCollar(B, 'steel', [X + 0.05, H, z], [X + 0.05, 2.08, z], 0.03); }
  B.box('rubber', X - 0.72, 0, Z, 0.8, 0.008, 2.5);
  // what went in the tower's water: two drums stood in a tray, a pump for each over them, and their thin line up into the main
  B.push(1.05, 0, -2.3, R270); P.wallReg(B, 'drums in a tray', 1.5, 0.84, 0.95); B.pop();
  B.box('yellow_metal', 1.05, 0, -2.3, 0.84, 0.03, 1.5); for (const s of [-1, 1]) { B.box('yellow_metal', 1.05 + s * 0.41, 0, -2.3, 0.02, 0.16, 1.5); B.box('yellow_metal', 1.05, 0, -2.3 + s * 0.74, 0.84, 0.16, 0.02); }
  for (const z of [-2.65, -1.95]) { B.cyl('pipe_blue', 1.05, 0.03 + 0.44, z, 0.29, 0.29, 0.88, 28); for (const y of [0.05, 0.33, 0.62, 0.9]) B.cyl('pipe_blue', 1.05, y, z, 0.3, 0.3, 0.02, 28); B.cyl('steel_dark', 1.05, 0.915, z, 0.27, 0.27, 0.01, 24); B.cyl('steel', 1.17, 0.93, z + 0.1, 0.03, 0.03, 0.03, 12); }
  g.rasterBox(0.62, -3.05, 1.48, -1.55, 0.95, { occ: false });
  // what's in each, on its label; the near one's the one you'd want the shower for
  for (const [z, bg, lines] of [[-2.65, '#e6e0cc', ['SCALE INHIBITOR', 'COOLING TOWER']], [-1.95, '#c9a227', ['BIOCIDE', 'CORROSIVE']]]) {
    const q = new THREE.CylinderGeometry(0.2935, 0.2935, 0.24, 14, 1, true, E - 0.62, 1.24);
    B.geo(new THREE.MeshStandardMaterial({ map: label('', { w: 384, h: 256, lines, bg, fg: '#141414', font: 'bold 40px Arial', grime: 0.5, seed: 7 - z | 0 }), roughness: 0.8 }), q, 1.05, 0.475, z);
  }
  // a dosing pump for each on a shelf over them, its suction hose down into the drum's bung, and the two thin lines joined into one
  const y = H - 0.5; B.box('steel_dark', 0.7, 1.3, -2.3, 0.2, 0.025, 0.72); for (const z of [-2.58, -2.02]) B.box('steel_dark', 0.66, 1.18, z, 0.1, 0.12, 0.02);
  for (const [z, d] of [[-2.48, -2.65], [-2.12, -1.95]]) {
    B.box('plastic_gray', 0.7, 1.325, z, 0.16, 0.2, 0.17); B.box('steel_dark', 0.783, 1.41, z, 0.006, 0.09, 0.13); B.cyl('plastic_dark', 0.795, 1.37, z, 0.026, 0.026, 0.02, 14, 0, 0, E); B.cyl('steel', 0.7, 1.55, z, 0.012, 0.012, 0.05, 10);
    const hose = [[0.77, 1.34, z + Math.sign(d - z) * 0.085], [0.86, 1.25, z + (d - z) * 0.5], [1.05, 1.12, d + 0.06], [1.16, 1.06, d + 0.1], [1.17, 0.93, d + 0.1]]; for (let i = 0; i < 4; i++) { B.pipe('plastic_dark', hose[i], hose[i + 1], 0.008, 8); if (i) B.sphere('plastic_dark', ...hose[i], 0.0082); }
    B.pipe('steel', [0.7, 1.57, z], [0.7, 1.72, z], 0.007, 8); B.pipe('steel', [0.7, 1.72, z], [0.72, 1.72, -2.3], 0.007, 8); B.sphere('steel', 0.7, 1.72, z, 0.0075);
  }
  pipeRun(B, 'steel', [[0.72, 1.7, -2.3], [0.72, y, -2.3], [1.35, y, -2.3], [1.35, y, -5.2]], 0.018); pipeHangers(B, [1.35, y, -2.5], [1.35, y, -5.1], 0.018, H, { step: 1.1, from: 0.4 });
  for (const q of [1.9, 2.5]) B.box('steel_dark', 0.66, q, -2.3, 0.12, 0.03, 0.05);
  sign(B, 'TOWER WATER TREATMENT', 0.602, 2.05, -1.35, E, 0.8, 0.12, CARD); sign(B, 'GLOVES AND GOGGLES', 0.602, 1.88, -1.35, E, 0.8, 0.1, { bg: '#c9a227', fg: '#111' });
  // and they're still there, on the two hooks under it
  for (const z of [-1.58, -1.14]) { B.box('steel_dark', 0.606, 1.68, z, 0.012, 0.07, 0.03); B.pipe('steel', [0.61, 1.7, z], [0.68, 1.7, z], 0.005, 6); B.pipe('steel', [0.68, 1.7, z], [0.685, 1.725, z], 0.005, 6); }
  for (const s of [-1, 1]) { // the gloves, by their cuffs
    const x = 0.645 + s * 0.012, z = -1.58 + s * 0.05; B.push(x, 1.69, z, E + s * 0.1, 0, -s * 0.16);
    B.box('glove_rub', 0, -0.17, 0, 0.084, 0.17, 0.02); B.box('glove_rub', 0, -0.25, 0, 0.074, 0.09, 0.022); for (let k = 0; k < 4; k++) B.cyl('glove_rub', -0.029 + k * 0.0193, -0.292 - (k === 1 || k === 2 ? 0.008 : 0), 0, 0.0105, 0.0095, 0.085, 8); B.cyl('glove_rub', s * 0.052, -0.232, 0, 0.011, 0.01, 0.075, 8, 0, 0, s * 0.6); B.pop();
  }
  { const z = -1.14; for (const s of [-1, 1]) { B.pipe('rubber', [0.665, 1.705, z], [0.64, 1.56, z + s * 0.082], 0.005, 6); B.cyl('plastic_dark', 0.648, 1.53, z + s * 0.04, 0.036, 0.04, 0.045, 18, 0, 0, E); B.cyl('glass_int', 0.672, 1.53, z + s * 0.04, 0.031, 0.031, 0.004, 18, 0, 0, E); } B.box('rubber', 0.64, 1.525, z, 0.02, 0.012, 0.02); }
  // the shower, a few steps along the same wall, well away from the switchboard
  emergencyShower(B, g, 0.6, -4.75);
  // salt for the softener, on its pallet in the corner
  P.pallet(B, g, 1.35, -0.28, 0); B.push(1.35, 0.13, -0.28, R0); P.wallReg(B, 'sacks', 1.1, 1.0, 0.6); B.pop();
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { if (i === 3 && s > 0) continue; const o = i % 2; B.box('sack_white', 1.35 + (o ? 0 : s * 0.28), 0.13 + i * 0.125, -0.28 + (o ? s * 0.26 : 0), o ? 0.98 : 0.5, 0.12, o ? 0.48 : 0.98, (i * 3 + s) * 0.012); }
  g.rasterBox(0.72, -0.9, 1.98, 0.36, 0.63, { occ: false });
}

// ---------------- old storage's south end (x 42.6 to 47.4, z -3.4 to 0.4) ----------------
// desks with their backs to the wall, the drawer units off some others, and the panels from between them leant where they'd stand
export function storeEnd(floor, B, g) {
  P.desk(B, g, 43.75, -0.04, R0, { seed: 241, w: 1.6, clutter: false, monitor: false }); P.desk(B, g, 45.45, -0.04, R0, { seed: 242, w: 1.6, clutter: false, monitor: false });
  for (const z of [-1.3, -1.72, -2.14, -2.56]) P.filing(B, g, 47.09, z, R90, { h: z < -2 ? 0.7 : 1.3, drawers: z < -2 ? 2 : 4 });
  B.push(42.72, 0, -2.0, R270); P.wallReg(B, 'office panels', 1.6, 0.4, 1.6, { back: 0.12 }); B.pop();
  for (let i = 0; i < 5; i++) { const x = 42.69 + i * 0.062; B.box('fabric_blue', x + 0.06, 0.01, -2.0 + (i % 2) * 0.05, 0.045, 1.55, 1.5, 0, 0, 0.075); B.box('steel_dark', x + 0.0, 1.555, -2.0 + (i % 2) * 0.05, 0.05, 0.03, 1.52, 0, 0, 0.075); }
  g.rasterBox(42.6, -2.8, 43.12, -1.2, 1.6, { occ: false });
}
