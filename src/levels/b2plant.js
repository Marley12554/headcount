// The boilers and the air handlers, stood the way a building engineer would stand them.
//
// Boiler room (x 0.6 to 11.4, z 12.6 to 26.4): you come in by the east wall and the way through to Stair B runs down that side, so the
// machines have the west. Two fire-tube boilers side by side on one concrete pad, their backs to the wall, where the flues go up, and
// their fronts (burner, door, controls) to the aisle, where whoever ran them stood. Every pipe is over the machine it belongs to: none
// crosses the floor. The headers run over both of them to the north wall, along it, and out into the corridor.
// The air handlers (x 29.6 to 40.4, z 12.6 to 24.4): a pair, mirrored, on one pad along the core's wall, their pipes and the shafts for
// their ducts in that wall's slab, their doors to the open side. The rest of the hall is the way to fuel storage and the riser room.
import * as P from '../world/props.js';
import { R90, R270 } from '../world/props.js';
import { sign, pipeLabel } from '../game/things.js';
import { pipeRun, pipeCap, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeTrapeze, pipeHelpCyl } from './common.js';
import { boxHide, cupboardHide } from './hideouts.js';

const E = Math.PI / 2, UP = Math.PI / 2, CARD = { bg: '#e6e0cc', fg: '#111' }, D = 'steel_dark';
export const BOILERS = [17.3, 21.7]; // where each stands along the room

export function boilerRoom(floor, B, g, H, HWS, HWR) {
  const X0 = 1.35, X1 = 5.15, R = 1.05, CY = 1.27, XS = 4.55, XR = 3.75, N = 13.2; // the drum's two ends, its size, its height; the two headers; the north wall's run
  const mid = (BOILERS[0] + BOILERS[1]) / 2;
  B.box('wall_conc', 3.5, 0, mid, 5.3, 0.1, BOILERS[1] - BOILERS[0] + 3.3);
  for (const e of [-1, 1]) B.box('paint_yellow', 6.55, 0.001, mid + e * (BOILERS[1] - BOILERS[0] + 3.3) / 2, 0.8, 0.003, 0.08); B.box('paint_yellow', 6.95, 0.001, mid, 0.08, 0.003, BOILERS[1] - BOILERS[0] + 3.38); // keep clear in front of the burners
  BOILERS.forEach((z, i) => {
    const along = (mat, a, b, y, zz, r, seg = 28) => B.cyl(mat, (a + b) / 2, y, zz, r, r, b - a, seg, 0, 0, UP);
    // the drum in its jacket, strapped, on two saddles
    along('painted_metal', X0, X1, CY, z, R, 36); for (const x of [X0 + 0.3, (X0 + X1) / 2, X1 - 0.3]) along(D, x - 0.03, x + 0.03, CY, z, R + 0.012, 36);
    for (const x of [X0 + 0.6, X1 - 0.6]) { B.box(D, x, 0.1, z, 0.16, 0.42, 1.7); B.box(D, x, 0.1, z, 0.34, 0.02, 1.9); }
    // the back: the smoke box, and the flue up off the top of it into the breeching along the wall
    along(D, X0 - 0.16, X0, CY, z, R - 0.03, 36);
    // the front: a round door on a hinge with its dogs, the burner through the middle of it low down, and the blower on the burner
    along(D, X1, X1 + 0.1, CY, z, R + 0.02, 36); along('painted_metal', X1 + 0.1, X1 + 0.13, CY, z, R - 0.1, 36);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + 0.3; along('steel', X1 + 0.1, X1 + 0.135, CY + Math.sin(a) * (R - 0.045), z + Math.cos(a) * (R - 0.045), 0.022, 8); }
    for (const y of [CY - 0.45, CY + 0.45]) B.box(D, X1 + 0.137, y - 0.05, z - R * 0.86, 0.06, 0.1, 0.3);
    along(D, X1 + 0.13, X1 + 0.2, 0.95, z, 0.34, 24); along('door_fire', X1 + 0.2, X1 + 0.62, 0.95, z, 0.24, 24); along(D, X1 + 0.62, X1 + 0.66, 0.95, z, 0.25, 24);
    B.cyl('door_fire', X1 + 0.42, 0.95, z + 0.33, 0.17, 0.17, 0.2, 20, UP); B.cyl(D, X1 + 0.42, 0.95, z + 0.495, 0.11, 0.11, 0.14, 18, UP); // its fan, and the motor
    B.box(D, X1 + 0.42, 0.1, z, 0.1, 0.62, 0.14); // what the burner stands on
    along(D, X1 + 0.13, X1 + 0.155, 1.7, z, 0.075, 16); along('glass_int', X1 + 0.155, X1 + 0.16, 1.7, z, 0.055, 16); // the peephole
    // the water column and its glass, two pressure gauges
    for (const y of [1.25, 1.95]) B.pipe('steel', [X1 + 0.1, y, z + 0.62], [X1 + 0.24, y, z + 0.62], 0.016, 8); pipeHelpCyl(B, 'glass_int', [X1 + 0.24, 1.27, z + 0.62], [X1 + 0.24, 1.93, z + 0.62], 0.014, 8);
    for (const y of [1.25, 1.95]) pipeHelpCyl(B, 'brass', [X1 + 0.24, y - 0.03, z + 0.62], [X1 + 0.24, y + 0.03, z + 0.62], 0.024, 10);
    for (const q of [-0.4, -0.16]) { along(D, X1 + 0.13, X1 + 0.17, 2.0, z + q, 0.07, 18); along('plastic_beige', X1 + 0.17, X1 + 0.174, 2.0, z + q, 0.058, 18); B.box('black', X1 + 0.176, 2.0, z + q, 0.002, 0.045, 0.006, 0, q * 2); }
    sign(B, 'BOILER ' + (i + 1), X1 + 0.137, 1.44, z - 0.45, E, 0.46, 0.13, CARD);
    // its control panel, on posts at the corner of the pad, wired to the burner
    { const px = 5.75, pz = z + 1.42; for (const e of [-0.2, 0.2]) B.box(D, px - 0.06, 0.1, pz + e, 0.04, 1.0, 0.04); B.box('painted_metal', px, 1.05, pz, 0.2, 0.75, 0.56); B.box(D, px + 0.101, 1.08, pz, 0.004, 0.69, 0.5);
      for (const [k, m] of [['lamp_off_green', -0.14], ['lamp_off_amber', 0], ['lamp_off_red', 0.14]]) B.cyl(k, px + 0.108, 1.66, pz + m, 0.022, 0.022, 0.014, 12, 0, 0, UP);
      B.cyl('plastic_dark', px + 0.112, 1.4, pz, 0.045, 0.045, 0.03, 14, 0, 0, UP); B.box('steel', px + 0.13, 1.38, pz, 0.008, 0.04, 0.012); pipeRun(B, D, [[px - 0.05, 1.05, pz - 0.1], [px - 0.05, 0.16, pz - 0.1], [X1 + 0.42, 0.16, pz - 0.1], [X1 + 0.42, 0.16, z + 0.07]], 0.016);
      g.rasterBox(5.6, pz - 0.28, 5.88, pz + 0.28, 1.8); }
    g.rasterBox(X0 - 0.16, z - R, X1 + 0.13, z + R, 2.3); g.rasterBox(X1 + 0.13, z - 0.3, X1 + 0.66, z + 0.6, 1.2);
    // flue
    const F = X0 + 0.2; pipeHelpCyl(B, 'rust', [F, 2.2, z], [F, 2.4, z], 0.2, 18); pipeRun(B, 'rust', [[F, 2.3, z], [F, H - 0.5, z]], 0.15);
    // supply: straight up out of the top, through a stop valve, into its header
    pipeHelpCyl(B, D, [XS, 2.27, z], [XS, 2.35, z], 0.12, 16); pipeRun(B, D, [[XS, 2.28, z], [XS, HWS, z]], 0.07); pipeValve(B, D, [XS, 2.58, z], [XS, HWS, z], 0.07, [0, 0, 1]);
    // return: down off its header on the near side, through a valve and the circulator, into the drum low down
    const zr = z - R - 0.3; pipeRun(B, 'rust', [[XR, HWR, zr], [XR, 0.72, zr], [XR, 0.72, z - 0.86]], 0.07); pipeHelpCyl(B, 'rust', [XR, 0.72, z - 0.93], [XR, 0.72, z - 0.99], 0.11, 14);
    pipeValve(B, 'rust', [XR, 2.0, zr], [XR, 0.72, zr], 0.07, [0, 0, -1]); pipeHelpCyl(B, 'rust', [XR, 1.15, zr], [XR, 1.5, zr], 0.11, 16); for (const y of [1.15, 1.5]) pipeFlange(B, 'rust', [XR, y, zr], [XR, 0.72, zr], 0.07);
    pipeHelpCyl(B, 'pipe_green', [XR, 1.33, zr - 0.08], [XR, 1.33, zr - 0.36], 0.085, 16); pipeHelpCyl(B, D, [XR, 1.33, zr - 0.36], [XR, 1.33, zr - 0.4], 0.07, 14);
    B.box(D, XR, 0.1, zr, 0.06, 0.56, 0.06); B.box(D, XR, 0.1, zr, 0.2, 0.02, 0.2); g.rasterBox(XR - 0.15, zr - 0.4, XR + 0.15, z - R, 2.5);
  });
  // the breeching along the back wall, over both smoke boxes, and the chimney up through the slab between them
  const F = X0 + 0.2, BY = H - 0.5, za = BOILERS[0] - 0.45, zb = BOILERS[1] + 0.45;
  pipeRun(B, 'rust', [[F, BY, za], [F, BY, zb]], 0.2); pipeCap(B, 'rust', [F, BY, za], [F, BY, zb], 0.2); pipeCap(B, 'rust', [F, BY, zb], [F, BY, za], 0.2);
  pipeRun(B, 'rust', [[F, BY, mid], [F, H, mid]], 0.22); B.sphere('rust', F, BY, mid, 0.24); pipeCollar(B, 'rust', [F, H, mid], [F, BY, mid], 0.22); pipeHangers(B, [F, BY, za], [F, BY, zb], 0.2, H, { step: 2.1, from: 1.3 });
  // the headers: over the boilers to the north wall, then along it one above the other and out into the corridor (b2.js takes them on from x 8)
  for (const [mat, x, y] of [[D, XS, HWS], ['rust', XR, HWR]]) {
    const end = [x, y, BOILERS[1] + (x === XS ? 0.35 : -1.0)]; pipeRun(B, mat, [end, [x, y, N], [8.6, y, N]], 0.07); pipeCap(B, mat, end, [x, y, N], 0.07);
    pipeHangers(B, end, [x, y, N], 0.07, H, { step: 2.3, from: x === XS ? 1.5 : 1.2 }); pipeLabel(B, x === XS ? 'HW SUPPLY' : 'HW RETURN', x, y, 15.0, E, { r: 0.07, color: x === XS ? '#3a3d40' : '#5a3a20', fg: '#eee', axis: 'z' });
  }
  pipeTrapeze(B, [5.0, 0, N], [11.4, 0, N], 0.07, [HWS, HWR], H, { step: 2.5, from: 0.6 });
  // the gas: in through the south wall, over the burners, a drop to each with its cock at hand height
  { const x = X1 + 0.42, y = H - 0.22; pipeRun(B, 'steel', [[x, y, 26.4], [x, y, BOILERS[0]]], 0.045); pipeCap(B, 'steel', [x, y, BOILERS[0]], [x, y, 26.4], 0.045); pipeCollar(B, 'steel', [x, y, 26.4], [x, y, 20], 0.045); pipeHangers(B, [x, y, 26.4], [x, y, BOILERS[0]], 0.045, H, { step: 2.6, from: 1.1 });
    for (const z of BOILERS) { pipeRun(B, 'steel', [[x, y, z], [x, 1.17, z]], 0.035); pipeValve(B, 'steel', [x, 1.5, z], [x, y, z], 0.035, [1, 0, 0], 'pipe_red'); pipeHelpCyl(B, 'steel', [x, 1.16, z], [x, 1.22, z], 0.06, 12); }
    pipeLabel(B, 'NATURAL GAS', x, y, 24.3, E, { r: 0.045, color: '#c9a227', fg: '#111', axis: 'z' }); }
  // the expansion tank: upright in the corner on its own feet, teed into the return's run along the wall
  { const x = 1.35, z = 13.35; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; B.box(D, x + Math.cos(a) * 0.3, 0, z + Math.sin(a) * 0.3, 0.05, 0.34, 0.05); }
    B.cyl('pipe_red', x, 1.15, z, 0.42, 0.42, 1.6, 28); B.sphere('pipe_red', x, 1.95, z, 0.42, 1, 0.45, 1, 20); B.sphere('pipe_red', x, 0.35, z, 0.42, 1, 0.3, 1, 20);
    pipeRun(B, 'rust', [[x, 2.1, z], [x, HWR, z], [x, HWR, N], [XR, HWR, N]], 0.035); pipeValve(B, 'rust', [x, 2.38, z], [x, HWR, z], 0.035, [1, 0, 0]); pipeHangers(B, [x, HWR, N], [XR, HWR, N], 0.035, H, { step: 2, from: 1.1 });
    sign(B, 'EXPANSION TANK', x + 0.424, 1.25, z, E, 0.3, 0.07, CARD); g.rasterBox(x - 0.42, z - 0.42, x + 0.42, z + 0.42, 2.0); }
  // by the door, where you'd start: the water treatment cupboard
  cupboardHide(floor, B, g, { id: 'b-boiler', x: 11.1, z: 14.6, rot: R90 });
}

// one handler, 3 m long and as deep as the pad, from z0 to z1 along the wall. Three sections bolted together: filters at the far end (the
// old air comes down a duct into the top of it), the fan, and the coil at the end where the pair's pipes come down, its new air going
// straight up into the slab. Every section has a door with two latches
function handler(floor, B, g, H, zc, dir, name, hideId) {
  const X0 = 29.95, X1 = 31.45, xc = (X0 + X1) / 2, y0 = 0.1, T = 1.95, S = 1.0, at = (k) => zc + dir * (k - 1) * S; // k: 0 the coil, 1 the fan, 2 the filters
  for (let k = 0; k < 3; k++) {
    const z = at(k); if (k === 2 && hideId) continue;
    B.box('painted_metal', xc, y0, z, X1 - X0, T - y0, S);
    B.box(D, X1 + 0.004, 0.24, z, 0.01, 1.5, S - 0.22); B.box('painted_metal', X1 + 0.01, 0.255, z, 0.014, 1.47, S - 0.25);
    for (const y of [0.55, 1.3]) B.box('steel', X1 + 0.028, y, z + dir * 0.3, 0.03, 0.12, 0.025);
    if (k === 1) { B.cyl(D, X1 + 0.022, 1.15, z, 0.13, 0.13, 0.014, 20, 0, 0, UP); B.cyl('glass_int', X1 + 0.031, 1.15, z, 0.1, 0.1, 0.006, 20, 0, 0, UP); } // a port to see the fan turn
  }
  if (hideId) boxHide(floor, B, g, { id: hideId, kind: 'cabinet', reg: 'air handler', x: xc, z: at(2), rot: R270, w: S, d: X1 - X0, h: T, base: 0.1, stand: 0.8, swing: 1.7, az: -0.62, eye: 1.56, handle: D,
    vent: { type: 'h', u0: 0.16, u1: S - 0.18, y0: 1.36, y1: 1.72, n: 8, b: 0.02, d: 0.02, tilt: 0.6 }, look: { range: 0.85, lean: 0.12 },
    extra: (b) => { for (const k of [-S / 2 + 0.06, S / 2 - 0.06]) b.box('steel', k, 0.1, -0.05, 0.03, 1.75, 0.04); b.box('steel', 0, 1.0, -0.05, S - 0.1, 0.03, 0.04); } });
  for (const k of [0.5, 1.5]) { const z = zc + dir * (k - 1) * S; B.box(D, X1 + 0.006, y0, z, 0.02, T - y0, 0.05); B.box(D, xc, T, z, X1 - X0, 0.012, 0.05); } // where the sections bolt together
  g.rasterBox(X0, zc - 1.5, X1, zc + 1.5, T);
  // the two ducts, flanged where each length meets the next, and a canvas joint where they meet the machine
  for (const k of [0, 2]) { const z = at(k); B.box('plastic_dark', xc - 0.1, T, z, 0.86, 0.14, 0.66); B.box('steel', xc - 0.1, T + 0.14, z, 0.9, H - T - 0.14, 0.7); for (const y of [T + 0.14, 2.75, H - 0.05]) B.box(D, xc - 0.1, y, z, 0.96, 0.05, 0.76); }
  sign(B, name, X1 + 0.02, 1.8, at(1), E, 0.6, 0.1, CARD);
}
export function airHandlers(floor, B, g, H) {
  const ZA = 14.45, ZB = 18.15, mid = (ZA + ZB) / 2; // 0.7 m between the two, where their pipes come down
  B.box('wall_conc', 30.7, 0, mid, 1.9, 0.1, ZB - ZA + 3.3);
  handler(floor, B, g, H, ZA, -1, 'AIR HANDLER 1', 'b-airhandler'); handler(floor, B, g, H, ZB, 1, 'AIR HANDLER 2', null);
  // chilled water, there and back: down out of the slab between the two, a valve on each at hand height, and a tee into each coil
  for (const [x, y] of [[30.35, 0.75], [30.95, 1.25]]) {
    pipeRun(B, 'pipe_green', [[x, H, mid], [x, y, mid]], 0.08); pipeCollar(B, 'pipe_green', [x, H, mid], [x, y, mid], 0.08); B.sphere('pipe_green', x, y, mid, 0.1);
    pipeRun(B, 'pipe_green', [[x, y, ZA + 1.48], [x, y, ZB - 1.48]], 0.06); for (const [z, q] of [[ZA + 1.5, 1], [ZB - 1.5, -1]]) pipeHelpCyl(B, D, [x, y, z - q * 0.01], [x, y, z + q * 0.03], 0.1, 16);
    pipeValve(B, 'pipe_green', [x, 1.75, mid], [x, H, mid], 0.08, [1, 0, 0]);
    B.box(D, x, 0.1, mid, 0.05, y - 0.16, 0.05);
  }
  g.rasterBox(30.2, mid - 0.35, 31.1, mid + 0.35, 2.4);
  // the filters that go in them, by the case, across the hall
  P.stackShelf(B, g, 40.08, 18.0, R90, { len: 3, h: 1.9, d: 0.6, seed: 84 });
}
