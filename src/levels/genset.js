// The generator set, laid out the way a plant room's is: alternator, engine and radiator in one line on a steel frame, the
// frame on rubber feet on a concrete base, and the control cabinet (genpanel.js) stood right up against the alternator's end,
// where its cables are short. Everything that leaves it goes somewhere: fuel in at the side, exhaust up through a silencer hung
// from the slab, the radiator's hot air up its own duct, the power along the ceiling to the transfer switch.
import { sign, plate } from '../game/things.js';
import { pipeRun, pipeCollar, pipeFlange, pipeHangers, pipeValve } from './common.js';

export const GX = 36.5, X0 = 32.8, X1 = 40.35; // the middle of the engine, and the ends of its base
const Z = 5, UP = Math.PI / 2;

export function generatorSet(B, g, H) {
  const D = 'steel_dark', S = 'steel', E = 'gen_body', along = (mat, x0, x1, y, z, r, seg = 20) => B.cyl(mat, (x0 + x1) / 2, y, z, r, r, x1 - x0, seg, 0, 0, UP);
  g.rasterBox(X0, 3.95, X1, 6.5, 2.0); g.rasterBox(39.55, 4.0, X1, 6.0, H);
  const tap = B.tap();
  // ---- the base, the feet, the frame: two I-beams, and what ties them together
  B.box('curb', (X0 + X1) / 2, 0, Z, X1 - X0, 0.1, 2.5);
  for (const z of [Z - 0.8, Z + 0.8]) {
    for (const x of [33.2, 34.9, 36.5, 38.1, 39.9]) { B.box(S, x, 0.1, z, 0.34, 0.015, 0.34); B.cyl('plastic_dark', x, 0.15, z, 0.09, 0.1, 0.07, 14); for (const q of [-1, 1]) B.cyl(D, x + q * 0.13, 0.125, z, 0.013, 0.013, 0.03, 6); }
    B.box(D, (X0 + X1) / 2, 0.185, z, X1 - X0 - 0.06, 0.025, 0.2); B.box(D, (X0 + X1) / 2, 0.385, z, X1 - X0 - 0.06, 0.025, 0.2); B.box(D, (X0 + X1) / 2, 0.21, z, X1 - X0 - 0.06, 0.175, 0.03);
    for (const x of [33.2, 34.9, 36.5, 38.1, 39.9]) B.box(D, x, 0.21, z, 0.02, 0.175, 0.18); // web stiffeners, over each foot
  }
  for (const x of [X0 + 0.08, 34.75, 37.9, X1 - 0.08]) B.box(D, x, 0.2, Z, 0.12, 0.18, 1.6);

  // ---- the alternator: a drum with bands round it, cooling slots in its side covers, its feet on the frame, and the box on
  // top where the cables come off
  along(E, 33.0, 34.55, 1.08, Z, 0.6, 32); for (const x of [33.03, 33.5, 34.05, 34.52]) along(E, x - 0.035, x + 0.035, 1.08, Z, 0.635, 32); along(D, 32.93, 33.0, 1.08, Z, 0.46, 24);
  for (const z of [-1, 1]) {
    for (const x of [33.35, 34.2]) B.box(E, x, 0.41, Z + z * 0.52, 0.34, 0.42, 0.3);
    B.box(E, 33.78, 0.86, Z + z * 0.6, 0.42, 0.44, 0.1); B.box('black', 33.78, 0.9, Z + z * 0.648, 0.34, 0.36, 0.006); for (let k = 0; k < 4; k++) B.box(E, 33.78, 0.93 + k * 0.09, Z + z * 0.655, 0.34, 0.035, 0.03, 0, z * 0.6);
  }
  B.box(E, 33.8, 1.62, Z, 1.0, 0.46, 0.86); B.box(E, 33.8, 2.08, Z, 1.06, 0.03, 0.92);
  for (const z of [-1, 1]) { B.box(D, 33.8, 1.68, Z + z * 0.433, 0.84, 0.34, 0.012); for (const [x, y] of [[-0.38, 1.71], [0.38, 1.71], [-0.38, 1.98], [0.38, 1.98]]) B.cyl(S, 33.8 + x, y, Z + z * 0.443, 0.014, 0.014, 0.014, 6, UP); }
  plate(B, ['DANGER', '480 VOLTS'], 33.8, 1.85, Z + 0.443, 0, 0.34, 0.16, { bg: '#e6e0cc', fg: '#8a1a10', cap: 0.045 });
  along(E, 34.55, 34.95, 1.0, Z, 0.52, 28); along(D, 34.93, 35.0, 1.0, Z, 0.58, 28); // the bell housing, bolted up to the engine

  // ---- the engine: twelve cylinders in a V. Sump, block with a round door to each crank, heads, rocker covers, and the
  // inlet pipe down the middle between them
  B.box(D, 36.5, 0.42, Z, 2.7, 0.3, 0.62); B.box(E, 36.5, 0.7, Z, 3.0, 0.72, 0.94);
  B.box(E, 36.5, 0.7, Z, 3.04, 0.07, 1.04); B.box(E, 36.5, 1.36, Z, 3.04, 0.06, 1.12);
  for (const z of [-1, 1]) {
    for (const x of [35.2, 37.8]) B.box(D, x, 0.41, Z + z * 0.66, 0.26, 0.34, 0.34); // engine mounts
    B.box(E, 36.5, 1.42, Z + z * 0.4, 2.9, 0.26, 0.4);
    for (let k = 0; k < 6; k++) {
      const x = 35.3 + k * 0.48; B.cyl(E, x, 1.06, Z + z * 0.49, 0.15, 0.15, 0.06, 18, UP); B.cyl(D, x, 1.06, Z + z * 0.525, 0.035, 0.035, 0.02, 8, UP);
      B.box(E, x, 1.68, Z + z * 0.4, 0.4, 0.13, 0.34); B.box(D, x, 1.81, Z + z * 0.4, 0.12, 0.025, 0.12);
      B.pipe('rust', [x, 1.55, Z + z * 0.58], [x, 1.55, Z + z * 0.72], 0.045, 8); // each one's exhaust, out to the manifold
    }
    along('rust', 35.2, 38.12, 1.55, Z + z * 0.75, 0.075, 14); for (let k = 0; k < 5; k++) along('rust', 35.51 + k * 0.48, 35.57 + k * 0.48, 1.55, Z + z * 0.75, 0.095, 14);
    B.pipe('rust', [38.12, 1.55, Z + z * 0.75], [38.12, 1.86, Z + z * 0.26], 0.075, 12); B.sphere('rust', 38.12, 1.55, Z + z * 0.75, 0.085);
  }
  along(S, 35.2, 37.8, 1.62, Z, 0.11, 16); for (let k = 0; k < 6; k++) B.pipe(S, [35.3 + k * 0.48, 1.6, Z - 0.22], [35.3 + k * 0.48, 1.6, Z + 0.22], 0.045, 8);
  // starter motor and its battery; oil filters; the fuel pump, where the yellow line comes in
  along(D, 34.98, 35.42, 0.78, Z + 0.62, 0.1, 16); along(D, 35.0, 35.24, 0.92, Z + 0.68, 0.045, 12);
  B.box('plastic_dark', 35.3, 0.1, 6.18, 0.56, 0.26, 0.28); for (const [x, m] of [[35.12, 'door_fire'], [35.48, D]]) { B.cyl(m, x, 0.375, 6.18, 0.02, 0.02, 0.03, 10); pipeRun(B, 'plastic_dark', [[x, 0.39, 6.18], [x, 0.52, 6.18], [x, 0.78, 5.86], [35.2, 0.78, 5.72]], 0.013); }
  for (const x of [37.35, 37.55, 37.75]) { B.cyl('painted_metal', x, 0.86, Z + 0.66, 0.08, 0.08, 0.3, 16); B.cyl(D, x, 1.03, Z + 0.66, 0.085, 0.085, 0.05, 16); } B.box(D, 37.55, 1.05, Z + 0.58, 0.6, 0.08, 0.26);
  B.box(D, 36.6, 0.76, Z + 0.6, 0.42, 0.2, 0.22); B.box(S, 36.6, 0.96, Z + 0.6, 0.3, 0.05, 0.16);

  // ---- the radiator: the fan's cowl, then the core set back in a deep frame, header tanks top and bottom, hoses to the engine
  along(D, 38.6, 38.9, 1.16, Z, 0.74, 32); along('black', 38.592, 38.61, 1.16, Z, 0.68, 32); along(D, 38.0, 38.61, 1.16, Z, 0.06, 12); for (const r of [0.24, 0.46]) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2; B.pipe(S, [38.592, 1.16 + Math.sin(a) * r, Z + Math.cos(a) * r], [38.592, 1.16 + Math.sin(b) * r, Z + Math.cos(b) * r], 0.008, 5); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; B.pipe(S, [38.592, 1.16 + Math.sin(a) * 0.05, Z + Math.cos(a) * 0.05], [38.592, 1.16 + Math.sin(a) * 0.72, Z + Math.cos(a) * 0.72], 0.008, 5); }
  for (const z of [-1, 1]) { B.box(E, 39.18, 0.41, Z + z * 0.9, 0.56, 1.6, 0.12); B.box(E, 38.98, 0.41, Z + z * 0.8, 0.1, 1.6, 0.14); }
  B.box(E, 39.18, 0.41, Z, 0.56, 0.16, 1.7); B.box(E, 39.18, 1.87, Z, 0.56, 0.2, 1.92); B.box('black', 39.2, 0.57, Z, 0.2, 1.3, 1.68); B.cyl(S, 39.18, 2.09, Z + 0.5, 0.045, 0.045, 0.05, 14);
  pipeRun(B, 'plastic_dark', [[37.95, 1.36, Z - 0.3], [38.35, 1.36, Z - 0.3], [38.35, 1.97, Z - 0.6], [38.92, 1.97, Z - 0.6]], 0.05); pipeRun(B, 'plastic_dark', [[37.95, 0.85, Z + 0.34], [38.3, 0.85, Z + 0.5], [38.3, 0.5, Z + 0.62], [38.92, 0.5, Z + 0.62]], 0.05);
  for (const p of [[38.88, 1.97, Z - 0.6], [38.88, 0.5, Z + 0.62]]) along(S, p[0] - 0.02, p[0], p[1], p[2], 0.056, 12);
  const set = tap(); // (the machine itself, without the duct and the pipes that leave it)
  // its hot air: a canvas collar, and a sheet-metal duct up through the slab, flanged where the lengths meet
  B.box('plastic_dark', 39.52, 0.5, Z, 0.12, 1.5, 1.7); B.box(S, 39.95, 0.4, Z, 0.74, H - 0.4, 1.86); for (const y of [0.4, 1.35, 2.3, H - 0.045]) B.box(D, 39.95, y, Z, 0.8, 0.045, 1.92);
  sign(B, 'DANGER · AUTOMATIC START', 39.95, 1.7, Z + 0.937, 0, 0.66, 0.1, { bg: '#c9a227', fg: '#111', font: 'bold 26px Arial' });

  // ---- the exhaust: both sides into one, a flexible joint, up to a silencer hung from the slab, and away up at the far wall
  const EY = H - 0.44, EZ = 3.55; B.box('rust', 38.12, 1.78, Z, 0.22, 0.18, 0.6); for (let k = 0; k < 7; k++) B.cyl(S, 38.12, 1.99 + k * 0.035, Z, 0.125, 0.125, 0.018, 18); B.cyl(S, 38.12, 2.09, Z, 0.108, 0.108, 0.26, 18);
  pipeRun(B, 'rust', [[38.12, 2.2, Z], [38.12, EY, Z], [38.12, EY, EZ], [38.9, EY, EZ]], 0.1); pipeFlange(B, 'rust', [38.12, 2.24, Z], [38.12, EY, Z], 0.1);
  along('rust', 38.9, 41.1, EY, EZ, 0.25, 24); for (const x of [38.92, 41.08]) along('rust', x - 0.03, x + 0.03, EY, EZ, 0.265, 24);
  for (const x of [39.3, 40.7]) { along(D, x - 0.025, x + 0.025, EY, EZ, 0.262, 24); for (const z of [-0.26, 0.26]) B.cyl(D, x, (EY + H) / 2, EZ + z, 0.009, 0.009, H - EY, 6); B.box(D, x, H - 0.03, EZ, 0.05, 0.03, 0.62); }
  pipeRun(B, 'rust', [[41.1, EY, EZ], [46.9, EY, EZ], [46.9, H, EZ]], 0.1); pipeCollar(B, 'rust', [46.9, H, EZ], [46.9, EY, EZ], 0.1); pipeHangers(B, [41.1, EY, EZ], [46.7, EY, EZ], 0.1, H, { step: 2.2, from: 1.1 });

  // ---- the power: out of the box on the alternator, up, along under the slab and down into the transfer switch
  const PY = H - 0.2; for (const x of [33.72, 33.9]) { const z = 0.86 + (x - 33.72) * 0.9, to = 31.35 - (x - 33.72); pipeRun(B, S, [[x, 2.1, Z - 0.2], [x, PY, Z - 0.2], [x, PY, z], [to, PY, z], [to, 2.3, z]], 0.045); pipeCollar(B, D, [x, 2.11, Z - 0.2], [x, PY, Z - 0.2], 0.045); pipeCollar(B, D, [to, 2.3, z], [to, PY, z], 0.045); pipeHangers(B, [x, PY, Z - 0.2], [x, PY, z], 0.045, H, { step: 1.6, from: 0.7 }); pipeHangers(B, [x, PY, z], [to, PY, z], 0.045, H, { step: 1.4, from: 0.6 }); }
  return set;
}

// the yellow line from the day tank: along on hangers, down beside the engine, a valve, and in at the pump
export function fuelFeed(B, H) {
  const y = 2.7, r = 0.04; pipeRun(B, 'pipe_yellow', [[46.3, 1.7, 11.3], [46.3, y, 11.3], [36.6, y, 11.3], [36.6, y, 6.25], [36.6, 0.86, 6.25], [36.6, 0.86, 5.68]], r);
  pipeHangers(B, [46.3, y, 11.3], [36.6, y, 11.3], r, H, { step: 2.4, from: 1.4 }); pipeHangers(B, [36.6, y, 11.3], [36.6, y, 6.25], r, H, { step: 2, from: 1.2 });
  pipeCollar(B, 'steel_dark', [36.6, 0.86, 5.72], [36.6, 0.86, 6.25], r); pipeValve(B, 'pipe_yellow', [36.6, 1.4, 6.25], [36.6, y, 6.25], r, [0, 0, 1], 'pipe_red');
}
