// B1's north half, out under the plaza: a second parking hall, and east of it, along a service tunnel, the rooms
// the building runs on (the fountain's pumps, tenants' storage, bikes, a workshop, road salt).
// Cells z -16 to 0; the old garage starts at z 0.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { sign, pipeLabel } from '../game/things.js';
import { emergency, pipeRun, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeHelpCyl, pipeCap, sprinklerHead } from './common.js';
import { mulberry32 } from '../util.js';

export function drawNorth(m) {
  m.hline(1, 46, 0); m.hline(6, 12, 0, '.');            // the old north wall, and the way through it for cars
  m.vline(20, -15, -1);                                  // the hall's east wall
  m.vline(13, -15, -9); m.hline(13, 20, -9);             // fountain pump room
  m.hline(21, 46, -9); m.vline(35, -15, -10);            // storage and bikes, north of the tunnel
  m.hline(23, 45, -6); m.vline(23, -6, -1); m.vline(33, -6, -1); m.vline(45, -6, -1); // workshop, salt store
  m.vline(25, -15, -12); m.vline(30, -15, -12);          // storage bays
  m.set(29, -8, '#');                                    // a fire door part way along the tunnel
  for (const [x, z, c] of [[13, -12, 'd'], [20, -8, 'g'], [22, 0, 'h'], [25, -9, 'i'], [33, -9, 'j'], [40, -9, 'l'], [35, -12, 'm'], [28, -6, 'n'], [23, -3, 'r'], [38, -6, 't'], [46, 0, 'u'], [29, -7, 'w'], [45, -3, 'x']]) m.set(x, z, c);
}
export const NORTH_REGIONS = [
  [13, -15, 20, -10, { wall: 1 }], [14, -15, 19, -10, { floor: 3 }],
  [21, -16, 47, -1, { wall: 1 }], [36, -15, 46, -10, { floor: 2 }],
];
const steel = { kind: 'steel' };
export const NORTH_DOORS = { d: steel, g: { kind: 'fire' }, h: { kind: 'fire' }, i: steel, j: steel, l: steel, m: steel, n: steel, r: steel, t: steel, u: { kind: 'fire' }, w: { kind: 'fire' }, x: steel };
export const NORTH_LIGHTS = [[9, -3], [9, -11, 'dying'], [16.9, -4], [17, -12.5], [22, -3], [25.5, -7], [37, -7], [44, -7, 'dying'], [27.7, -13.2], [41, -12.7], [28.4, -3], [39.4, -3]];

const steelShelf = (B, g, x, z, rot, len, seed, fill = 0.7) => P.bookshelf(B, g, x, z, rot, { w: len, h: 2.1, d: 0.6, seed, mat: 'painted_metal', fill });

export function buildNorth(floor, B, g) {
  const H = g.ceil, r = mulberry32(431);
  // a printed plate beside each door, on the side you come from
  const plate = (t, x, z, ry, w = 0.6) => sign(B, t, x, 1.62, z, ry, w, 0.13, { bg: '#2a2c2e', font: 'bold 30px Arial' });

  // ---------------- the hall ----------------
  // the west aisle runs straight on north into it; stalls along the west wall, two more against the tunnel's end
  const line = (x0, z0, x1, z1) => { floor.stallLines.push([x0, z0, x1, z1]); B.flat('paint_stall', x0, z0, x1, z1, 0.004); };
  for (const grp of [[-14.8, -12.1, -9.4, -6.7], [-6.0, -3.3, -0.6]]) for (const z of grp) line(0.5, z - 0.05, 5.8, z + 0.05);
  for (const z of [-6.0, -3.3, -0.6]) line(12.4, z - 0.05, 17.8, z + 0.05);
  const hatch = (x0, z0, x1, z1) => {
    for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.1], [x0, z1 - 0.1, x1, z1], [x0, z0, x0 + 0.1, z1], [x1 - 0.1, z0, x1, z1]]) B.flat('paint_yellow', a, b, c, d, 0.004);
    for (let x = x0 + 0.45; x < x1 - 0.3; x += 0.6) B.flat('paint_yellow', x, z0 + 0.1, x + 0.12, z1 - 0.1, 0.004);
  };
  hatch(12.5, -8.3, 20.3, -6.2);                  // the walk to the tunnel door
  for (const z of [-3.6, -11.2]) { B.flat('paint_stall', 9.02, z - 0.5, 9.18, z + 1.1, 0.004); for (let k = 0; k < 4; k++) { const o = 0.5 + k * 0.12, hw = 0.42 - k * 0.11; B.flat('paint_stall', 9.1 - hw, z - o - 0.06, 9.1 + hw, z - o + 0.06, 0.004); } }
  // pilaster and beam, the same as the old half's: against the west wall, over the aisle to the wall opposite
  P.pillar(B, g, 0.6, -6.35, { s: 0.6, h: H, mat: 'wall_conc' }); B.box('yellow_metal', 0.6, 0, -6.35, 0.64, 0.9, 0.64);
  floor.pillars.push([0.6, -6.35]); sign(B, 'W0', 0.905, 1.9, -6.35, R90, 0.3, 0.3, { bg: '#c9a227', fg: '#111', font: 'bold 44px Arial' });
  B.box('wall_conc', 10.65, H - 0.42, -6.35, 19.48, 0.42, 0.5);
  // the tower's outer wall comes down over the way through: a deep beam carries it, in place of the columns it has elsewhere
  B.box('wall_conc', 9.5, 2.45, 0.5, 7.0, H - 2.45, 0.5);
  floor.beamOverN = [5, 13]; // (the structure check: no columns wanted at z 0 between these)
  sign(B, 'PARKING NORTH', 9.5, 2.72, 0.755, 0, 1.7, 0.24, { bg: '#2a2c2e' });
  sign(B, 'EXIT · ELEVATORS · STAIRS', 9.5, 2.72, 0.245, R180, 2.2, 0.24, { bg: '#2a2c2e' });
  for (const [x, z, rot, paint, seed] of [[3.05, -13.45, R90, 'car_paint3', 21], [3.05, -8.05, R270, 'car_paint', 22], [3.05, -1.95, R90, 'car_paint2', 23], [15.15, -4.65, R270, 'car_paint2', 25]]) P.car(B, g, x, z, rot, { paint, seed });
  // the sprinklers' branch carries on up the aisle
  { const y = H - 0.15, a = [8, y, 0.62], b = [8, y, -14.6]; B.pipe('pipe_red', a, b, 0.06, 8); pipeCap(B, 'pipe_red', a, b, 0.06); pipeCap(B, 'pipe_red', b, a, 0.06);
    pipeHangers(B, a, b, 0.06, H, { step: 3, from: 1.6 }); for (let z = -1.6; z > -14; z -= 3) if (Math.abs(z + 6.35) > 0.5) sprinklerHead(B, [8, y, z], 0.06);
    for (const s of [-1, 1]) pipeCollar(B, 'pipe_red', [8, y, -6.35 + s * 0.25], [8, y, -6.35 + s * 2], 0.06); }
  // left at the top end: cones and a sawhorse across a corner somebody meant to fix
  P.sawhorse(B, g, 10.4, -13.6, R0);
  for (const [x, z] of [[8.8, -13.9], [11.9, -13.2]]) { B.cyl('door_fire', x, 0.25, z, 0.03, 0.12, 0.46, 10); B.box('door_fire', x, 0, z, 0.3, 0.02, 0.3); }
  plate('FOUNTAIN PUMPS', 13.38, -10.25, -R90, 0.75); plate('SERVICE TUNNEL', 20.38, -8.75, -R90, 0.75);

  // ---------------- fountain pumps ----------------
  // two pumps on pads feeding one main, which goes up through the slab to the basin on the plaza; a balance tank
  const pump = (z) => {
    B.box('wall_conc', 18.6, 0, z, 1.9, 0.14, 0.8); g.rasterBox(17.65, z - 0.4, 19.55, z + 0.4, 0.95);
    B.box('steel_dark', 18.6, 0.14, z, 1.6, 0.08, 0.5);
    B.cyl('car_paint2', 18.95, 0.52, z, 0.21, 0.21, 0.72, 18, 0, 0, R90); B.cyl('steel_dark', 19.34, 0.52, z, 0.19, 0.19, 0.08, 18, 0, 0, R90);
    for (const dz of [-0.14, 0.14]) B.box('steel_dark', 18.95, 0.22, z + dz, 0.5, 0.12, 0.05);
    B.cyl('steel', 18.5, 0.52, z, 0.03, 0.03, 0.24, 10, 0, 0, R90);
    B.cyl('pipe_green', 18.25, 0.5, z, 0.26, 0.26, 0.2, 20, 0, 0, R90); B.box('steel_dark', 18.25, 0.21, z, 0.18, 0.08, 0.3);
    pipeRun(B, 'pipe_green', [[18.25, 0.7, z], [18.25, 2.3, z]], 0.07); pipeFlange(B, 'pipe_green', [18.25, 0.82, z], [18.25, 2.3, z], 0.07);
    pipeValve(B, 'pipe_green', [18.25, 1.4, z], [18.25, 2.3, z], 0.07, [-1, 0, 0]);
    pipeRun(B, 'pipe_green', [[18.12, 0.5, z], [16.95, 0.5, z]], 0.07); // suction, out of the tank
  };
  pump(-13.4); pump(-11.4);
  pipeRun(B, 'pipe_green', [[18.25, 2.3, -13.4], [18.25, 2.3, -11.4], [18.25, 2.3, -10.4], [18.25, H, -10.4]], 0.09); pipeCollar(B, 'pipe_green', [18.25, H, -10.4], [18.25, 2.3, -10.4], 0.09);
  B.sphere('pipe_green', 18.25, 2.3, -13.4, 0.1);
  pipeLabel(B, 'TO FOUNTAIN', 18.25, 2.3, -12.4, -R90, { r: 0.09, axis: 'z', w: 0.7, color: '#2f5a7a', fg: '#eee' });
  B.cyl('plastic_gray', 16.35, 0.75, -12.4, 0.62, 0.62, 1.5, 28); B.cyl('plastic_dark', 16.35, 1.53, -12.4, 0.25, 0.25, 0.06, 18); P.footAny(g, 16.35, -12.4, 1.2, 1.2, 0, 1.5);
  for (const z of [-13.4, -11.4]) { pipeRun(B, 'pipe_green', [[16.95, 0.5, z], [16.35, 0.5, z], [16.35, 0.5, z + (z < -12.4 ? 0.45 : -0.45)]], 0.07); g.rasterBox(16.2, Math.min(z, -12.4), 16.5, Math.max(z, -12.4), 0.6, { occ: false }); g.rasterBox(16.3, z - 0.1, 17.7, z + 0.1, 0.6, { occ: false }); }
  P.wallPanel(B, 15.2, 1.1, -8.72, R0, { w: 0.6, h: 0.9 });
  sign(B, '', 16.2, 1.6, -8.61, R180, 0.6, 0.3, { bg: '#c9a227', fg: '#111', lines: ['PUMPS LOCKED OUT', 'FOUNTAIN IS DRY'], font: 'bold 24px Arial' });
  steelShelf(B, g, 14.8, -15.1, R180, 1.6, 71, 0.5); P.bucket(B, g, 14.0, -9.0);

  // ---------------- service tunnel ----------------
  // pipes on hangers down the south side, conduit on the north; the walls' numbers are what the staff went by
  { const y = H - 0.28; for (const [z, mat, rr] of [[-6.05, 'pipe_red', 0.05], [-6.3, 'pipe_green', 0.07]]) {
      const a = [20.6, y, z], b = [47.4, y, z]; B.pipe(mat, a, b, rr, 8); pipeCollar(B, mat, a, b, rr); pipeCollar(B, mat, b, a, rr); pipeHangers(B, a, b, rr, H, { step: 3.1, from: 1.4 }); for (const s of [-1, 1]) pipeCollar(B, mat, [29.5 + s * 0.1, y, z], [29.5 + s * 2, y, z], rr); }
    for (const z of [-8.33, -8.25]) for (const [x0, x1] of [[20.6, 29.4], [29.6, 47.4]]) B.pipe('steel_dark', [x0, 2.75, z], [x1, 2.75, z], 0.02, 6);
  }
  plate('STORAGE A', 26.4, -8.38, 0); plate('STORAGE B', 32.0, -8.38, 0); plate('BIKE ROOM', 41.8, -8.38, 0); plate('WORKSHOP', 27.05, -5.62, R180); plate('ROAD SALT', 37.05, -5.62, R180);
  plate('TO GARAGE', 21.3, 0.38, R180, 0.6); plate('SERVICE TUNNEL', 21.05, 0.62, 0, 0.75); plate('SERVICE TUNNEL', 45.0, 0.62, 0, 0.75);
  // a pallet jack's worth of road salt that never got put away, against the wall
  P.pallet(B, g, 43.4, -6.95, 0); bags(B, g, 43.4, -6.95, 3, 5);
  B.box('painted_metal', 21.05, 0, -5.2, 0.45, 1.75, 0.7); B.box('steel_dark', 21.285, 0.9, -5.2, 0.02, 0.12, 0.03); g.rasterBox(20.8, -5.55, 21.3, -4.85, 1.75);

  // ---------------- tenant storage ----------------
  // three bays between stub walls, fenced off with mesh, a locked gate in each, whatever the tenants left behind them
  const mesh = (x0, x1, z) => { B.box('chainlink_b', (x0 + x1) / 2, 0, z, x1 - x0, 2.4, 0.01, 0, 0, 0, 0.4); B.box('steel_dark', (x0 + x1) / 2, 2.4, z, x1 - x0, 0.04, 0.04); for (const x of [x0 + 0.02, x1 - 0.02]) B.box('steel_dark', x, 0, z, 0.04, 2.4, 0.04); g.rasterBox(x0, z - 0.05, x1, z + 0.05, 2.4, { occ: false }); };
  [[20.6, 25.4], [25.6, 30.4], [30.6, 35.4]].forEach(([a, b], i) => {
    const z = -12.3, gx = (a + b) / 2;
    mesh(a, gx - 0.55, z); mesh(gx + 0.55, b, z); mesh(gx - 0.51, gx + 0.51, z - 0.0);
    B.box('steel', gx + 0.43, 1.0, z + 0.03, 0.06, 0.08, 0.04); // the gate's padlock
    sign(B, 'UNIT ' + (i + 1), gx, 2.05, z + 0.022, 0, 0.4, 0.13, { bg: '#e0d8c0', fg: '#22201c', font: 'bold 30px Arial' });
    steelShelf(B, g, a + 0.95, -15.1, R180, 1.6, 80 + i);
    P.boxes(B, g, b - 1.1, -14.7, { n: 5, seed: 90 + i, spread: 0.9 });
    if (i === 0) for (let k = 0; k < 3; k++) P.chair(B, g, a + 0.8 + k * 0.75, -13.1, 0.4 + r() * 5, { seed: 40 + k });
    if (i === 1) P.filing(B, g, b - 0.75, -13.2, R0);
    if (i === 2) P.table(B, g, a + 1.6, -13.3, 0, { w: 1.8, d: 0.8, chairs: 0 });
  });
  P.boxes(B, g, 29.2, -9.4, { n: 4, seed: 97, spread: 0.7 });

  // ---------------- bikes ----------------
  for (let i = 0; i < 9; i++) { // hoops bolted to the floor down the middle, wall side clear
    const x = 37.6 + i * 0.95; for (const s of [-1, 1]) { B.cyl('steel', x, 0.42, -13.4 + s * 0.3, 0.024, 0.024, 0.84, 10); B.box('steel_dark', x, 0, -13.4 + s * 0.3, 0.12, 0.008, 0.12); }
    B.cyl('steel', x, 0.84, -13.4, 0.024, 0.024, 0.65, 10, R90); g.rasterBox(x - 0.05, -13.75, x + 0.05, -13.05, 0.86, { occ: false });
  }
  bike(B, g, 38.75, -13.4, 'car_paint2'); bike(B, g, 42.55, -13.4, 'door_fire', 0.02); bike(B, g, 43.5, -13.4, 'steel_dark');
  P.lockers(B, g, 37.6, -8.85, R0, { n: 4 }); P.slatBench(B, g, 44.0, -9.3, R0);
  sign(B, '', 41, 1.7, -15.38, 0, 0.8, 0.4, { bg: '#e0d8c0', fg: '#8a1a10', lines: ['BIKES LEFT AFTER', 'THE 1ST ARE REMOVED'], font: 'bold 20px Arial' });

  // ---------------- workshop ----------------
  B.box('desk', 30.6, 0.84, -0.0, 3.0, 0.06, 0.7); for (const x of [29.25, 31.95]) for (const z of [-0.28, 0.28]) B.box('steel_dark', x, 0, z, 0.07, 0.84, 0.07); B.box('steel_dark', 30.6, 0.25, 0, 2.8, 0.03, 0.55); g.rasterBox(29.1, -0.35, 32.1, 0.4, 0.9);
  B.box('plywood', 30.6, 1.15, 0.385, 2.8, 1.0, 0.025); // tool board, half of it empty hooks
  for (const [x, y, w, h] of [[29.6, 1.5, 0.04, 0.34], [29.8, 1.55, 0.04, 0.28], [30.05, 1.6, 0.16, 0.05], [30.4, 1.45, 0.05, 0.42], [31.3, 1.5, 0.22, 0.22]]) B.box('steel_dark', x, y, 0.36, w, h, 0.025);
  B.box('steel', 31.7, 0.9, -0.12, 0.16, 0.2, 0.26); B.box('steel_dark', 31.7, 1.02, -0.26, 0.18, 0.08, 0.04); // the vice
  P.papers(B, 30.2, -0.05, { n: 4, seed: 63, spread: 0.45, y: 0.905 });
  P.toolChest(B, g, 26.6, 0.1, R0); steelShelf(B, g, 33.05, -3.6, R90, 2.4, 73); P.ladder(B, g, 24.4, -0.6, 1.2); P.bucket(B, g, 27.9, 0.1);
  B.box('steel_dark', 28.4, 0.002, -3.0, 1.6, 0.006, 0.3); // the wash bay's drain

  // ---------------- road salt ----------------
  for (const [x, z, n, s] of [[35.0, -0.7, 4, 1], [36.5, -0.7, 5, 2], [38.0, -0.7, 2, 3]]) { P.pallet(B, g, x, z, 0); bags(B, g, x, z, n, s); }
  spreader(B, g, 42.9, -0.9); steelShelf(B, g, 33.9, -3.4, -R90, 1.6, 74, 0.5);
  for (let i = 0; i < 3; i++) { const x = 40.0 + i * 0.28; B.cyl('plywood', x, 0.78, 0.27, 0.016, 0.016, 1.5, 8, -0.12); B.box('steel_dark', x, 0.0, 0.14, 0.24, 0.34, 0.02, 0, -0.12); } g.rasterBox(39.85, 0.05, 40.75, 0.4, 1.5, { occ: false }); // snow shovels
  sign(B, 'SALT · KEEP DRY', 36.5, 1.9, 0.378, R180, 0.8, 0.16, { bg: '#c9a227', fg: '#111' });

  // ---------------- emergency lights ----------------
  emergency(floor, B, 14.4, 2.4, -8.0, 0, { dist: 8 }); emergency(floor, B, 36.6, 2.4, -8.0, 0, { dist: 8, flicker: 'dying' });
  // unlit fittings between the lit ones
  for (const [x, z] of [[9, -7.8], [16.9, -1.4], [31.5, -7], [33.2, -13.2], [22.6, -13.2], [44.5, -12.7], [38, -12.7]]) P.troffer(B, x, H, z, { rot: R90 });
}

// n layers of salt bags, two across each layer and turned every other one, on a pallet
function bags(B, g, x, z, n, seed) {
  const r = mulberry32(seed * 13); let top = 0.13;
  for (let k = 0; k < n; k++) { for (const s of [-1, 1]) for (const q of [-1, 1]) { const t = k % 2; B.box(k % 3 === 2 ? 'plastic_gray' : 'laminate', x + (t ? s * 0.27 : s * 0.29) + (r() - 0.5) * 0.03, top - 0.002, z + q * 0.28 + (r() - 0.5) * 0.03, 0.54, 0.13, 0.5, (r() - 0.5) * 0.08); } top += 0.127; }
  g.rasterBox(x - 0.6, z - 0.6, x + 0.6, z + 0.6, top);
}
// a push spreader: hopper on two wheels, a leg, a handle
function spreader(B, g, x, z) {
  for (const s of [-1, 1]) B.cyl('rubber', x + s * 0.3, 0.17, z, 0.17, 0.17, 0.08, 18, 0, 0, R90);
  B.cyl('steel_dark', x, 0.17, z, 0.015, 0.015, 0.6, 8, 0, 0, R90);
  for (const s of [-1, 1]) { B.box('yellow_metal', x + s * 0.2, 0.15, z, 0.04, 0.3, 0.04); pipeHelpCyl(B, 'yellow_metal', [x + s * 0.2, 0.42, z], [x + s * 0.2, 0.98, z - 0.62], 0.016, 8); pipeHelpCyl(B, 'yellow_metal', [x + s * 0.2, 0.55, z - 0.14], [x + s * 0.2, 0, z - 0.42], 0.016, 8); }
  pipeHelpCyl(B, 'rubber', [x - 0.22, 0.98, z - 0.62], [x + 0.22, 0.98, z - 0.62], 0.02, 8);
  B.cyl('yellow_metal', x, 0.62, z, 0.32, 0.14, 0.42, 4, 0, Math.PI / 4);
  g.rasterBox(x - 0.36, z - 0.7, x + 0.36, z + 0.3, 0.95, { occ: false });
}
// a bicycle leaning on its hoop (lean: how far over), front toward -z
function bike(B, g, x, z, paint, lean = 0.06) {
  B.push(x + 0.09, 0, z, 0, 0, lean);
  const tube = (a, b, q = 0.015, mat = paint) => pipeHelpCyl(B, mat, a, b, q, 8);
  for (const s of [-1, 1]) {
    B.push(0, 0.34, s * 0.52, R90); B.add('rubber', new THREE.TorusGeometry(0.32, 0.018, 8, 28)); B.add('steel', new THREE.TorusGeometry(0.3, 0.007, 6, 28));
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 6; pipeHelpCyl(B, 'steel', [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [-Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 0], 0.002, 4); }
    B.pop();
  }
  const hub = [0, 0.34, 0.52], bb = [0, 0.3, 0.08], seat = [0, 0.78, 0.22], head = [0, 0.8, -0.34], fork = [0, 0.34, -0.52];
  tube(hub, bb); tube(hub, seat); tube(bb, seat); tube(bb, head); tube(seat, head); tube(head, fork); tube([-0.06, 0.3, 0.08], [0.06, 0.3, 0.08], 0.012, 'steel'); tube(seat, [0, 0.9, 0.25], 0.012, 'steel'); tube(head, [0, 0.95, -0.3], 0.012, 'steel');
  tube([-0.22, 0.95, -0.3], [0.22, 0.95, -0.3], 0.013, 'rubber'); B.box('rubber', 0, 0.89, 0.25, 0.13, 0.05, 0.25);
  B.cyl('steel_dark', 0.03, 0.3, 0.08, 0.09, 0.09, 0.01, 18, 0, 0, R90); for (const s of [-1, 1]) { tube([s * 0.05, 0.3, 0.08], [s * 0.05, 0.3 + s * 0.16, 0.1], 0.008, 'steel'); B.box('rubber', s * 0.1, 0.29 + s * 0.16, 0.1, 0.09, 0.02, 0.06); }
  B.pop();
  g.rasterBox(x, z - 0.85, x + 0.2, z + 0.85, 1.0, { occ: false });
}
