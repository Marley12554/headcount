// B2 under the front plaza (z -16 to 0): the plant that serves the tower and wouldn't fit under it. The cooling plant
// and its tunnel on the west, the water tanks in the middle with the tunnel jogging round them, the street mains, a
// pipe store, and a deep storage room nobody has cleared on the east. Walls and doors are in b2.js.
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { sign, pipeLabel } from '../game/things.js';
import { emergency, powerTroffers, pipeRun, pipeCap, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeHelpCyl } from './common.js';
import { mulberry32 } from '../util.js';

const YEL = { bg: '#c9a227', fg: '#111' }, CARD = { bg: '#e6e0cc', fg: '#111' };

export function b2North(floor, B, g) {
  const H = g.ceil, r = mulberry32(216);

  // ---------------- cooling plant (x 0.6 to 13.4, z -15.4 to -3.6) ----------------
  // two water chillers side by side on housekeeping pads, each a pair of long barrels with the compressor and its
  // control panel on top; room to walk all the way round both. Their mains go up to a pair of headers and out
  for (const [i, z] of [[1, -12.2], [2, -7.6]]) {
    const x = 6.5;
    B.box('wall_conc', x, 0, z, 4.8, 0.12, 2.3);
    for (const dx of [-1.7, 1.7]) B.box('steel_dark', x + dx, 0.12, z, 0.14, 0.35, 1.9);
    for (const [dz, y, rr, m] of [[-0.5, 0.92, 0.48, 'pipe_green'], [0.52, 0.85, 0.42, 'painted_metal']]) {
      B.cyl(m, x, y, z + dz, rr, rr, 4.0, 20, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) { B.cyl('steel_dark', x + s * 2.03, y, z + dz, rr + 0.05, rr + 0.05, 0.08, 20, 0, 0, Math.PI / 2); B.cyl(m, x + s * 2.14, y, z + dz, rr - 0.04, rr - 0.04, 0.16, 20, 0, 0, Math.PI / 2); }
    }
    // compressor across the top, its motor, the suction bend down into the big barrel
    B.box('steel_dark', x - 0.2, 1.36, z - 0.05, 1.9, 0.08, 0.7);
    B.cyl('painted_metal', x - 0.55, 1.78, z - 0.05, 0.36, 0.36, 0.8, 18, 0, 0, Math.PI / 2);
    B.cyl('gen_body', x + 0.35, 1.76, z - 0.05, 0.3, 0.3, 1.0, 18, 0, 0, Math.PI / 2);
    pipeRun(B, 'pipe_green', [[x - 0.95, 1.78, z - 0.05], [x - 1.35, 1.78, z - 0.05], [x - 1.35, 1.78, z - 0.5], [x - 1.35, 1.3, z - 0.5]], 0.12);
    // control panel on the aisle side
    B.box('painted_metal', x + 1.35, 1.1, z + 0.98, 0.7, 0.8, 0.16); B.box('screen_off', x + 1.35, 1.52, z + 1.063, 0.34, 0.2, 0.008);
    for (const dy of [0.45, 1.02]) B.box('steel_dark', x + 1.35, 0.12 + dy, z + 0.93, 0.5, 0.05, 0.1);
    B.box('steel_dark', x + 1.35, 0.12, z + 0.95, 0.08, 1.0, 0.06);
    sign(B, 'CHILLER ' + i, x + 1.35, 1.8, z + 1.063, 0, 0.42, 0.08, CARD);
    g.rasterBox(x - 2.4, z - 1.15, x + 2.4, z + 1.1, 2.0);
    // chilled water out of the east end, up to the headers
    for (const [dz, y, m, hx, hy] of [[-0.5, 0.92, 'pipe_green', 9.9, H - 0.35], [0.52, 0.85, 'steel_dark', 10.4, H - 0.65]]) {
      pipeRun(B, m, [[x + 2.2, y, z + dz], [9.1 + (dz > 0 ? 0.3 : 0), y, z + dz], [9.1 + (dz > 0 ? 0.3 : 0), hy, z + dz], [hx, hy, z + dz]], 0.09);
      pipeFlange(B, m, [x + 2.42, y, z + dz], [9.0, y, z + dz], 0.09);
      pipeValve(B, m, [9.1 + (dz > 0 ? 0.3 : 0), 1.6, z + dz], [9.1 + (dz > 0 ? 0.3 : 0), hy, z + dz], 0.09, [1, 0, 0]);
    }
    g.rasterBox(8.95, z - 0.65, 9.55, z + 0.67, 2.4);
  }
  // the headers: along the room, through its south wall, across the west tunnel and up into the slab for the tower
  for (const [m, x, y] of [['pipe_green', 9.9, H - 0.35], ['steel_dark', 10.4, H - 0.65]]) {
    pipeRun(B, m, [[x, y, -13.6], [x, y, -1.4], [x, H, -1.4]], 0.12);
    pipeCap(B, m, [x, y, -13.6], [x, y, -1.4], 0.12); pipeCollar(B, m, [x, H, -1.4], [x, y, -1.4], 0.12);
    for (const [a, b] of [[-3.6, -10], [-3.4, 0]]) pipeCollar(B, m, [x, y, a], [x, y, b], 0.12);
    pipeHangers(B, [x, y, -13.6], [x, y, -4.2], 0.12, H, { step: 2.6, from: 0.7 });
  }
  pipeLabel(B, 'CHILLED WATER', 9.9, H - 0.35, -5.6, -Math.PI / 2, { r: 0.12, color: '#2f4a33', fg: '#eee', axis: 'z' });
  // condenser water pumps on the west wall, and the riser to the cooling tower
  for (const [i, z] of [[1, -11.6], [2, -8.4]]) {
    B.box('wall_conc', 1.55, 0, z, 1.5, 0.12, 0.8);
    B.cyl('gen_body', 1.95, 0.5, z, 0.22, 0.22, 0.6, 16, 0, 0, Math.PI / 2); B.box('steel_dark', 1.75, 0.12, z, 1.0, 0.16, 0.4);
    B.cyl('pipe_green', 1.35, 0.5, z, 0.3, 0.3, 0.26, 18, 0, 0, Math.PI / 2); B.box('steel_dark', 1.6, 0.46, z, 0.2, 0.08, 0.08);
    pipeRun(B, 'rust', [[1.35, 0.7, z], [1.35, H - 0.5, z]], 0.09);
    pipeValve(B, 'rust', [1.35, 1.5, z], [1.35, H - 0.5, z], 0.09, [1, 0, 0]);
    sign(B, 'CONDENSER PUMP ' + i, 0.61, 1.55, z + 0.55, Math.PI / 2, 0.42, 0.07, CARD);
    g.rasterBox(0.8, z - 0.4, 2.3, z + 0.4, 1.0);
  }
  pipeRun(B, 'rust', [[1.35, H - 0.5, -5.2], [1.35, H - 0.5, -14.2], [1.35, H, -14.2]], 0.13);
  pipeCap(B, 'rust', [1.35, H - 0.5, -5.2], [1.35, H - 0.5, -14.2], 0.13); pipeCollar(B, 'rust', [1.35, H, -14.2], [1.35, H - 0.5, -14.2], 0.13);
  pipeHangers(B, [1.35, H - 0.5, -5.2], [1.35, H - 0.5, -14.2], 0.13, H, { step: 2.4, from: 0.5 });
  P.toolChest(B, g, 12.0, -15.14, R180); P.ladder(B, g, 3.6, -15.0, R90);
  P.boxes(B, g, 12.6, -4.6, { n: 4, seed: 221, spread: 0.6 }); P.bucket(B, g, 11.2, -15.0);
  P.extinguisher(B, 13.39, 0.9, -9.4, [-1, 0]);

  // ---------------- west tunnel (z -3.4 to 0.4) ----------------
  // a cable tray along its north side, heavy cables sagging in it, and what got left at the dead end
  const tray = (x0, x1, z) => {
    for (const dz of [-0.18, 0.18]) B.box('steel_dark', (x0 + x1) / 2, H - 0.62, z + dz, x1 - x0, 0.07, 0.015);
    for (let x = x0 + 0.15; x < x1; x += 0.45) B.box('steel_dark', x, H - 0.62, z, 0.03, 0.012, 0.35);
    for (const [dz, rr] of [[-0.11, 0.028], [-0.04, 0.035], [0.05, 0.03], [0.12, 0.022]]) B.pipe('rubber', [x0, H - 0.6 + rr, z + dz], [x1, H - 0.6 + rr, z + dz], rr, 6);
    for (let x = x0 + 0.6; x < x1 - 0.2; x += 2.4) for (const dz of [-0.2, 0.2]) B.box('steel_dark', x, H - 0.63, z + dz, 0.012, 0.63, 0.012);
  };
  tray(0.6, 9.3, -2.95); tray(29.6 + 0.02, 47.38, -2.95);
  P.pallet(B, g, 1.6, -2.4, 0.05); P.boxes(B, g, 1.6, -2.4, { n: 5, seed: 222, spread: 0.8, y: 0.13, ry: 0.05 });
  B.box('yellow_metal', 1.2, 0, -0.5, 0.6, 0.9, 0.5); g.rasterBox(0.9, -0.75, 1.5, -0.25, 0.9, { occ: false });
  P.papers(B, 7.5, -1.4, { n: 4, seed: 223, spread: 1.4 });
  P.stackShelf(B, g, 5.6, 0.08, R0, { len: 4, h: 1.9, d: 0.6, seed: 224 });

  // ---------------- middle tunnel (z -9.4 to -5.6, and its two legs) ----------------
  // the cold water main from the street, through the fire wall, round the tanks and up into the tower
  const MY = H - 0.42;
  pipeRun(B, 'pipe_blue', [[28.9, MY, -9.4], [28.9, MY, -8.8], [15.5, MY, -8.8], [15.5, MY, 1.4], [15.5, H, 1.4]], 0.11);
  pipeCollar(B, 'pipe_blue', [28.9, MY, -9.4], [28.9, MY, -8.8], 0.11); pipeCollar(B, 'pipe_blue', [15.5, H, 1.4], [15.5, MY, 1.4], 0.11);
  for (const [x, to] of [[24.4, 20], [24.6, 28]]) pipeCollar(B, 'pipe_blue', [x, MY, -8.8], [to, MY, -8.8], 0.11);
  for (const [z, to] of [[0.4, -5], [0.6, 1.4]]) pipeCollar(B, 'pipe_blue', [15.5, MY, z], [15.5, MY, to], 0.11);
  pipeHangers(B, [28.4, MY, -8.8], [15.9, MY, -8.8], 0.11, H, { step: 3.1, from: 0.9 }); pipeHangers(B, [15.5, MY, -8.3], [15.5, MY, -0.2], 0.11, H, { step: 2.7, from: 0.8 });
  pipeLabel(B, 'COLD WATER MAIN', 20.4, MY, -8.8, 0, { r: 0.11, color: '#23405e', fg: '#eee' });
  // branch down to the tanks, through their wall
  pipeRun(B, 'pipe_blue', [[21.6, MY, -8.8], [21.6, MY, -5.6]], 0.08); pipeCollar(B, 'pipe_blue', [21.6, MY, -5.6], [21.6, MY, -8.8], 0.08);
  B.sphere('pipe_blue', 21.6, MY, -8.8, 0.135);
  B.box('cardboard', 14.2, 0, -8.7, 0.7, 0.5, 0.6, 0.12); g.rasterBox(13.8, -9.05, 14.6, -8.35, 0.5, { occ: false });
  P.sawhorse(B, g, 30.6, -8.7, 0.5); P.papers(B, 19, -7, { n: 3, seed: 225, spread: 1.6 });
  P.extinguisher(B, 17.39, 0.9, -5.2, [-1, 0]);
  P.pallet(B, g, 30.4, -4.6, R90 + 0.04); B.box('wall_conc', 30.4, 0.13, -4.6, 0.9, 0.45, 0.9, 0.04); g.rasterBox(29.8, -5.2, 31.0, -4.0, 0.6, { occ: false });

  // ---------------- water tanks (x 17.6 to 29.4, z -5.4 to 0.4) ----------------
  // three upright steel tanks against the back wall, with gaps you can stand in; the pipe between them at the top
  const TX = [20.7, 24.05, 27.4], TZ = -1.3, TR = 1.2;
  TX.forEach((x, i) => {
    B.box('wall_conc', x, 0, TZ, 2.5, 0.1, 2.5);
    B.cyl('tank_steel', x, 0.1 + 1.2, TZ, TR, TR, 2.4, 28);
    for (const y of [0.16, 0.9, 1.7, 2.44]) B.cyl('steel_dark', x, y, TZ, TR + 0.02, TR + 0.02, 0.06, 28);
    B.cyl('tank_steel', x, 2.58, TZ, 0.35, TR - 0.02, 0.18, 28);
    sign(B, 'TANK ' + (i + 1), x, 1.36, TZ - TR - 0.012, Math.PI, 0.42, 0.13, { bg: '#23405e', fg: '#eee' });
    // sight glass and drain
    pipeHelpCyl(B, 'glass_int', [x + 0.55, 0.5, TZ - 1.12], [x + 0.55, 2.1, TZ - 1.12], 0.018, 8);
    for (const y of [0.5, 2.1]) pipeHelpCyl(B, 'steel', [x + 0.5, y, TZ - 0.98], [x + 0.55, y, TZ - 1.13], 0.022, 8);
    pipeRun(B, 'pipe_blue', [[x, 2.64, TZ], [x, MY, TZ]], 0.07);
    // round tanks: blocked as a cross of boxes, so you can slip between them
    g.rasterBox(x - TR, TZ - TR * 0.55, x + TR, TZ + TR * 0.55, 2.5); g.rasterBox(x - TR * 0.55, TZ - TR, x + TR * 0.55, TZ + TR, 2.5); g.rasterBox(x - TR * 0.82, TZ - TR * 0.82, x + TR * 0.82, TZ + TR * 0.82, 2.5);
  });
  pipeRun(B, 'pipe_blue', [[21.6, MY, -5.4], [21.6, MY, TZ], [TX[2], MY, TZ]], 0.08); pipeCollar(B, 'pipe_blue', [21.6, MY, -5.4], [21.6, MY, TZ], 0.08);
  pipeRun(B, 'pipe_blue', [[21.6, MY, TZ], [TX[0], MY, TZ]], 0.08);
  pipeHangers(B, [21.6, MY, -5.2], [21.6, MY, TZ], 0.08, H, { step: 2.4, from: 0.7 }); pipeHangers(B, [22.2, MY, TZ], [TX[2], MY, TZ], 0.08, H, { step: 2.6, from: 0.6 });
  P.bucket(B, g, 28.9, -4.9);

  // ---------------- pipe store (x 13.6 to 24.4, z -15.4 to -9.6) ----------------
  // two cantilever racks of long pipe, one on the wall and one standing free, fittings in crates
  const rack = (x, z, len, h, back) => {
    for (const dx of [-len / 2 + 0.3, 0, len / 2 - 0.3]) {
      B.box('yellow_metal', x + dx, 0, z + back * 0.32, 0.1, h, 0.1); B.box('yellow_metal', x + dx, 0, z, 0.1, 0.08, 0.8);
      for (let y = 0.45; y < h - 0.1; y += 0.5) B.box('yellow_metal', x + dx, y, z - back * 0.02, 0.07, 0.06, 0.62);
    }
    for (let y = 0.45, k = 0; y < h - 0.1; y += 0.5, k++) {
      const rr = [0.075, 0.055, 0.04, 0.03][k % 4], n = Math.floor(0.52 / (rr * 2.05)), m = ['rust', 'pipe_green', 'steel', 'steel_dark'][(k + (back > 0 ? 1 : 0)) % 4];
      for (let i = 0; i < n; i++) if (r() < 0.8) { const l = len * (0.72 + r() * 0.26); B.pipe(m, [x - l / 2 + (r() - 0.5) * 0.2, y + 0.06 + rr, z - back * (0.27 - rr - i * rr * 2.05)], [x + l / 2, y + 0.06 + rr, z - back * (0.27 - rr - i * rr * 2.05)], rr, 8); }
    }
    g.rasterBox(x - len / 2, z - 0.3, x + len / 2, z + 0.3, h);
  };
  rack(18.2, -14.95, 7.0, 2.3, -1); rack(17.8, -12.3, 5.6, 1.9, 1);
  P.boxes(B, g, 14.4, -10.4, { n: 4, seed: 226, spread: 0.6 });
  for (const [x, z] of [[22.2, -10.15], [23.3, -10.15]]) { B.box('plywood', x, 0, z, 0.9, 0.5, 0.8); B.box('plywood', x, 0.5, z, 0.94, 0.03, 0.84, 0.05); g.rasterBox(x - 0.47, z - 0.42, x + 0.47, z + 0.42, 0.55, { occ: false }); }
  for (let k = 0; k < 7; k++) B.cyl('rust', 22.0 + r() * 1.5, 0.555 + 0.02, -10.35 + r() * 0.4, 0.05, 0.05, 0.09, 10, r() * 3, 0, Math.PI / 2 * (k % 2));
  P.footAny(g, 22.7, -14.8, 0.1, 0.1, 0, 0.01, { occ: false });

  // ---------------- street mains (x 24.6 to 33.4, z -15.4 to -9.6) ----------------
  // the water comes in from the street through the north wall: strainer, meter, two valves, then up and south.
  // The power comes in on the other side, in a pair of locked cabinets
  const SZ = -14.7, SY = 0.95;
  pipeRun(B, 'pipe_blue', [[26.0, SY, -15.4], [26.0, SY, SZ], [31.2, SY, SZ], [31.2, MY, SZ], [28.9, MY, SZ], [28.9, MY, -9.6]], 0.14);
  pipeCollar(B, 'pipe_blue', [26.0, SY, -15.4], [26.0, SY, SZ], 0.14); pipeCollar(B, 'pipe_blue', [28.9, MY, -9.6], [28.9, MY, SZ], 0.14);
  for (const x of [26.9, 30.2]) { pipeValve(B, 'pipe_blue', [x, SY, SZ], [31.2, SY, SZ], 0.14, [0, 1, 0]); }
  for (const x of [27.6, 29.4]) pipeFlange(B, 'pipe_blue', [x, SY, SZ], [31.2, SY, SZ], 0.14);
  B.cyl('steel_dark', 28.5, SY + 0.02, SZ, 0.24, 0.24, 0.5, 18, 0, 0, Math.PI / 2); B.cyl('yellow_metal', 28.5, SY + 0.28, SZ, 0.12, 0.12, 0.1, 16); B.cyl('glass_int', 28.5, SY + 0.335, SZ, 0.1, 0.1, 0.012, 16);
  for (const x of [26.5, 28.5, 30.8]) B.box('steel_dark', x, 0, SZ, 0.1, x === 28.5 ? SY - 0.21 : SY - 0.13, 0.3);
  pipeHangers(B, [28.9, MY, -14.2], [28.9, MY, -10], 0.14, H, { step: 2.2, from: 0.6 });
  sign(B, 'CITY WATER · METER', 28.5, 1.75, -15.385, 0, 0.8, 0.12, { bg: '#23405e', fg: '#eee' });
  g.rasterBox(25.8, -15.0, 31.45, -14.4, 1.3, { occ: false });
  for (const x of [31.2, 32.55]) {
    B.box('painted_metal', x, 0, -10.05, 1.3, 2.1, 0.86); B.box('steel_dark', x, 0.12, -10.488, 1.16, 1.86, 0.012); B.box('painted_metal', x, 0.15, -10.496, 1.1, 1.8, 0.012);
    B.cyl('steel', x + 0.42, 1.05, -10.52, 0.02, 0.02, 0.05, 10, Math.PI / 2);
  }
  sign(B, 'DANGER · 13,800 VOLTS', 31.2, 1.55, -10.506, Math.PI, 0.9, 0.16, YEL);
  g.rasterBox(30.55, -10.5, 33.2, -9.6, 2.1);
  for (const x of [31.2, 32.55]) pipeRun(B, 'steel_dark', [[x, 2.1, -10.0], [x, H, -10.0]], 0.07);

  // ---------------- old storage (x 33.6 to 47.4, z -15.4 to -3.6) ----------------
  // three bays between two part walls, shelved both sides, then everything that came down here and never went back
  P.stackShelf(B, g, 38.05, -9.6, R90, { len: 5, h: 2.1, d: 0.6, seed: 231 });
  P.stackShelf(B, g, 38.95, -10.6, R90, { len: 4, h: 2.1, d: 0.6, seed: 232 });
  P.stackShelf(B, g, 42.95, -9.8, R90, { len: 5, h: 2.1, d: 0.6, seed: 233 });
  P.stackShelf(B, g, 47.05, -11.0, R90, { len: 6, h: 2.1, d: 0.6, seed: 234 });
  for (const [x, z, a] of [[36.2, -15.11, R180], [36.62, -15.11, R180], [37.04, -15.11, R180], [44.4, -15.11, R180], [44.82, -15.11, R180]]) P.filing(B, g, x, z, a, { h: 1.3 });
  P.desk(B, g, 40.6, -14.6, R180, { seed: 235, w: 1.6, clutter: false, monitor: false });
  for (const [x, z, a] of [[39.0, -14.4, 0.7], [42.3, -14.7, 2.4], [45.3, -5.2, 1.2], [46.2, -4.7, 4.0], [45.6, -6.2, 5.3]]) P.chair(B, g, x, z, a);
  P.boxes(B, g, 34.6, -5.0, { n: 7, seed: 236, spread: 1.1 }); P.boxes(B, g, 41.6, -9.0, { n: 4, seed: 237, spread: 0.7 });
  P.boxes(B, g, 44.4, -8.4, { n: 5, seed: 238, spread: 0.9 }); P.papers(B, 40.4, -6.4, { n: 6, seed: 239, spread: 2.2 });
  P.poster(B, 'smile', 47.395, 1.5, -5.6, 0.5, 0.7, -Math.PI / 2);

  // ---------------- east tunnel (z -3.4 to 0.4) ----------------
  P.pallet(B, g, 46.3, -2.3, 0.08); P.boxes(B, g, 46.3, -2.3, { n: 6, seed: 241, spread: 0.8, y: 0.13, ry: 0.08 });
  P.stackShelf(B, g, 35.0, 0.08, R0, { len: 4, h: 1.9, d: 0.6, seed: 242 });
  P.boxes(B, g, 44.6, -0.1, { n: 3, seed: 243, spread: 0.5 }); P.papers(B, 38, -1.5, { n: 4, seed: 244, spread: 1.6 });
  P.extinguisher(B, 42.0, 0.9, 0.39, [0, -1]);
  // the generator room's back way out: no handle on this side
  sign(B, 'NO ENTRY · EXIT ONLY', 40.5, 2.42, 0.385, Math.PI, 0.9, 0.12, { bg: '#5a1510', fg: '#eee' });

  // ---------------- lights ----------------
  powerTroffers(floor, B, [[14.5, 5], [5, -1.5], [12.4, -1.6, 'dying'], [15.0, -5.6], [19.5, -6.9], [28.2, -6.9, 'dying'], [31.4, -5.2], [36, -1.4], [44, -1.4, 'dying'],
    [6.5, -9.9], [4.4, -14.3], [11.7, -8.6], [23.4, -4.4], [18.5, -11.0], [29.9, -12.4], [36, -10], [40.8, -8.2], [45, -11.4, 'dying'], [40.5, -5.2]], { dist: 7, intensity: 1.0 });
  emergency(floor, B, 14.0, 2.6, -5.0, Math.PI / 2, { dist: 7, flicker: 'dying' });
  emergency(floor, B, 35.4, 2.6, -3.2, Math.PI, { dist: 7 });
  emergency(floor, B, 8.5, 2.6, -3.9, 0, { dist: 7 });
}
