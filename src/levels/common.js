// Shared dressing for the core (stair door side, elevator lobby face, restrooms) and small helpers.
import { floorDrain } from '../world/drain.js';
import { LIFT_TOP, LIFT_SIGN } from '../world/tower.js';
import { STAIRS } from '../world/mapdraw.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { defineMat, M } from '../render/materials.js';
import { sign } from '../game/things.js';
import { putSigns } from './signs.js';
import { G, floorName } from '../game/state.js';
import { mulberry32, easeInOut, lerp, clamp, angDiff } from '../util.js';
import { canvasTex } from '../render/textures.js';
import { K, SUB } from '../world/grid.js';
import { HEAD } from '../game/doors.js';
import { Builder } from '../world/builder.js';
import { hide } from '../game/hiding.js';
import { outline } from '../game/outline.js';
import { gripOn } from '../game/hidemoves.js';

defineMat('mirror', () => new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.04, metalness: 1.0 }));
defineMat('porcelain', () => new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.25 }));
defineMat('stall', () => new THREE.MeshStandardMaterial({ color: 0x5e6a70, roughness: 0.45, metalness: 0.2 }));

export function exitFixture(floor, x, y, z) {
  floor.fixture({ x, y, z, color: 0x40ff70, intensity: 1.1, dist: 3.5, on: true, flicker: 'steady' });
}

// restrooms, signage, exit sign at the stair door. Called for every floor that has the standard core.
export function coreDressing(floor, B, g, { restrooms = true, seed = 1, wall = 'wall_rest', sign2 = null } = {}) {
  const L = floor.level;
  // stair door, floor side
  for (const s of STAIRS) {
    if (g.ch(...s.doorCell) !== 'S') continue;
    P.exitSign(B, s.X(18.37), 2.3, s.Z(20.5), s.s * Math.PI / 2);
    exitFixture(floor, s.X(18.1), 2.2, s.Z(20.5));
    sign(B, s.name, s.X(18.39), 1.62, s.Z(19.72), -s.s * Math.PI / 2, 0.36, 0.1, { bg: '#1d2a22', fg: '#cfe8d8' });
  }
  // floor number + elevator signage on the core's north face
  sign(B, floorName(L), 23.2, 1.55, 13.385, Math.PI, 0.22, 0.22, { font: 'bold 44px Arial', bg: '#202224' });
  if (L <= LIFT_TOP) sign(B, LIFT_SIGN, 24.5, 2.55, 13.385, Math.PI, 0.9, 0.11, { bg: '#202224', font: 'bold 22px Arial' });
  sign(B, 'OUT OF SERVICE', 27.95, 2.33, 13.385, Math.PI, 0.6, 0.12, { bg: '#e0d8c0', fg: '#8a1a10', font: 'bold 24px Arial', grime: 0.4 });
  // fire extinguisher cabinet beside the stair door
  B.box('door_fire', 18.36, 0.9, 22.3, 0.06, 0.7, 0.36);
  B.box('glass_int', 18.33, 1.0, 22.3, 0.01, 0.5, 0.28);
  putSigns(floor, B, g); // map boards, big signs (signs.js), on the floors that have them
  if (!restrooms) return;
  unisexRestroom(floor, B, g, { seed, tile: wall });
  janitorCloset(floor, B, g, { seed });
}

// ---- the office floors' core: one all-gender restroom in the east room (x 25.6..29.4, z 17.6..23.4) and the
// janitor's closet in the west room (x 22.6..25.4), both off the corridor south of the core.
// The restroom is laid out on its centre line x 27.5 and mirrors left to right: a 1 m opening with no door,
// a tiled screen wall 1 m inside it that you walk round on either side, the basins and mirror on the screen's
// back, and two full stalls along the north wall. Square 15 cm wall tiles throughout, a blue ocean glass
// mosaic up to 1.05 m, and a course of wave tiles on top of the mosaic.
const WC = { x0: 25.6, x1: 29.4, z0: 17.6, z1: 23.4, cx: 27.5 };
const TT = 0.016; // the tile overlays' thickness on the walls
const MOS = 1.05, WAVE = 0.15; // the mosaic's height, then the wave course on top of it
const palIndex = (arr, key) => { let i = arr.indexOf(key); if (i < 0) { arr.push(key); i = arr.length - 1; } return i; };

defineMat('stall_wc', () => new THREE.MeshStandardMaterial({ color: 0x2f4b5a, roughness: 0.42 }));
defineMat('counter_wc', () => new THREE.MeshStandardMaterial({ color: 0xcdcac2, roughness: 0.3 }));
defineMat('porcelain_ds', () => new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.25, side: THREE.DoubleSide }));
defineMat('seat_wc', () => new THREE.MeshStandardMaterial({ color: 0xe2dfd8, roughness: 0.45 }));
// the restroom mirror: polished metal over a painted stand-in of the room it faces (tiles, stalls, the light),
// faint unless the lights are on, so it reads as a mirror and not as a black panel
defineMat('mirror_wc', () => {
  const m = new THREE.MeshStandardMaterial({ color: 0xb8bec2, roughness: 0.06, metalness: 1.0 });
  m.envMap = mirrorRoom(); m.envMapIntensity = 0.05;
  return m;
});
function mirrorRoom() {
  const S = 128;
  const face = (draw) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); draw(x); return c; };
  const tiles = (x, y0, y1, col, grout, n) => { x.fillStyle = col; x.fillRect(0, y0, S, y1 - y0); x.strokeStyle = grout; x.lineWidth = 1; for (let i = 0; i <= n; i++) { const p = i * S / n; x.beginPath(); x.moveTo(p, y0); x.lineTo(p, y1); x.stroke(); } for (let y = y1; y > y0; y -= S / n) { x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); } };
  const wall = (x) => { tiles(x, 0, S * 0.6, '#c8c5bb', '#8a867c', 10); tiles(x, S * 0.6, S, '#2c6a88', '#9fb4b8', 22); x.fillStyle = '#1f5878'; x.fillRect(0, S * 0.56, S, S * 0.05); };
  const stalls = (x) => { wall(x); x.fillStyle = '#2f4b5a'; x.fillRect(S * 0.08, S * 0.28, S * 0.84, S * 0.6); x.fillStyle = '#26404d'; x.fillRect(S * 0.2, S * 0.34, S * 0.2, S * 0.5); x.fillRect(S * 0.6, S * 0.34, S * 0.2, S * 0.5); };
  const ceil = (x) => { x.fillStyle = '#9d9a92'; x.fillRect(0, 0, S, S); x.fillStyle = '#f4f2ea'; x.fillRect(S * 0.4, S * 0.25, S * 0.2, S * 0.5); };
  const floor = (x) => tiles(x, 0, S, '#6f6e69', '#4d4a44', 16);
  const t = new THREE.CubeTexture([face(wall), face(wall), face(ceil), face(floor), face(wall), face(stalls)]);
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

// tile a strip of wall: blue mosaic from the floor, the wave course, plain tile above is the wall itself.
// (axis 'x': a wall face at z = p running a0..a1 in x, facing s = +1/-1 in z; axis 'z': a face at x = p)
function oceanBand(B, axis, p, a0, a1, s) {
  const c = (a0 + a1) / 2, L = a1 - a0, q = p + s * TT / 2;
  if (axis === 'x') { B.wbox('tile_ocean', c, 0, q, L, MOS, TT); B.wbox('tile_wave', c, MOS, q, L, WAVE, TT); }
  else { B.wbox('tile_ocean', q, 0, c, TT, MOS, L); B.wbox('tile_wave', q, MOS, c, TT, WAVE, L); }
}

export function unisexRestroom(floor, B, g, { seed = 1, tile = 'wall_rest' } = {}) {
  const H = g.ceil, HC = Math.min(H, 2.8); // a normal restroom ceiling, dropped below a tall floor's (the lobby's)
  const { x0, x1, z0, z1, cx } = WC;
  const X0 = x0 + TT, X1 = x1 - TT, Z0 = z0 + TT; // the faces of the tiled walls
  const pal = floor.pal;
  // walls, floor: tile inside the room
  const wi = palIndex(pal.wall, tile), fi = palIndex(pal.floor, 'fl_tile_wc'), ci = palIndex(pal.ceil, 'ce_tile_wc');
  for (let z = 18; z <= 22; z++) for (let x = 26; x <= 28; x++) { const i = g.ci(x, z); g.cellMat[i] = wi; g.floorMat[i] = fi; g.ceilMat[i] = ci; }
  // the doorway: 1 m wide (x 27..28) on the centre line, a header over it at door height
  for (const [scx, i0, i1] of [[26, 3, 4], [28, 0, 1]]) for (let i = i0; i <= i1; i++) g.setSub(scx * SUB + i, 23 * SUB + 2, K.WALL, [[0, H]]);
  for (let i = 0; i < SUB; i++) g.setSub(27 * SUB + i, 23 * SUB + 2, K.DOOR, [[HEAD, H]], { mv: 0, occ: true });
  // the room's own floor and ceiling over the grid's, whose edge strips (the 40 cm along each wall) lie in the
  // neighbouring grid cells and carry their floor and ceiling. On a tall floor (the lobby) the ceiling drops to HC
  B.flat('fl_tile_wc', X0, Z0, X1, z1, 0.003);
  B.flat('ce_tile_wc', X0, Z0, X1, z1 - 0.001, HC < H - 0.01 ? HC : HC - 0.003, false);
  sign(B, '', 28.75, 1.6, 23.62, 0, 0.3, 0.2, { bg: '#2a2c2e', fg: '#d9d4c6', lines: ['ALL GENDER', 'RESTROOM'], font: 'bold 26px Arial' });

  // plain tile over every wall above the ocean band, for the same reason (the grid gives the walls' end strips
  // the neighbouring rooms' finish), and the doorway's sill
  B.flat('fl_tile_wc', 27.0, z1, 28.0, z1 + 0.2, 0.003);
  const SY = MOS + WAVE, TH = HC - SY - 0.004;
  B.wbox(tile, (X0 + 27.0) / 2, SY, z1 - TT / 2, 27.0 - X0, TH, TT);
  B.wbox(tile, (28.0 + X1) / 2, SY, z1 - TT / 2, X1 - 28.0, TH, TT);
  B.wbox(tile, cx, HEAD, z1 - TT / 2, 1.0, HC - HEAD - 0.004, TT);
  B.wbox(tile, cx, SY, z0 + TT / 2, X1 - X0, TH, TT);
  B.wbox(tile, x0 + TT / 2, SY, (z0 + z1) / 2, TT, TH, z1 - z0);
  B.wbox(tile, x1 - TT / 2, SY, (z0 + z1) / 2, TT, TH, z1 - z0);

  // ---- the ocean band round the room
  oceanBand(B, 'z', x0, z0, z1, 1);
  oceanBand(B, 'z', x1, z0, z1, -1);
  oceanBand(B, 'x', z0, X0, X1, 1);
  oceanBand(B, 'x', z1, X0, 27.0, -1);
  oceanBand(B, 'x', z1, 28.0, X1, -1);

  // ---- the screen wall inside the opening: 11 tiles wide, full height, steel edge trims on both ends
  const SW = 1.65, SZ0 = 22.25, SZ1 = 22.4, sx0 = cx - SW / 2, sx1 = cx + SW / 2, szc = (SZ0 + SZ1) / 2;
  B.wbox(tile, cx, 0, szc, SW, HC - 0.004, SZ1 - SZ0);
  oceanBand(B, 'x', SZ1, sx0, sx1, 1);
  oceanBand(B, 'x', SZ0, sx0, sx1, -1);
  for (const x of [sx0 - 0.006, sx1 + 0.006]) B.box('steel', x, 0.002, szc, 0.012, HC - 0.01, SZ1 - SZ0 + 2 * TT + 0.004);
  g.rasterBox(sx0 - 0.02, SZ0 - 0.06, sx1 + 0.02, SZ1 + 0.06, HC);

  // ---- vanity on the screen's back: a wall-hung counter, two basins, the mirror
  const VZ = SZ0 - TT; // the tiled face it hangs on
  const CD = 0.55, CZ = VZ - CD / 2;
  B.box('counter_wc', cx, 0.84, CZ, SW, 0.04, CD);
  B.box('counter_wc', cx, 0.72, VZ - CD + 0.01, SW, 0.12, 0.02); // front apron
  for (const x of [sx0 + 0.18, sx1 - 0.18]) {
    B.box('steel', x, 0.46, VZ - 0.02, 0.04, 0.38, 0.04); // bracket: up the wall, then out under the counter
    B.box('steel', x, 0.80, VZ - 0.24, 0.04, 0.04, 0.44);
  }
  g.rasterBox(sx0, VZ - CD, sx1, VZ, 0.9, { occ: false });
  const CT = 0.88;
  for (const bx of [cx - 0.4, cx + 0.4]) {
    const bz = CZ - 0.02;
    // vessel basin, open, with a rim, a floor and a drain
    B.geo('porcelain_ds', new THREE.CylinderGeometry(0.19, 0.12, 0.13, 22, 1, true), bx, CT + 0.065, bz);
    B.geo('porcelain', new THREE.TorusGeometry(0.19, 0.01, 6, 26), bx, CT + 0.13, bz, 0, Math.PI / 2);
    B.geo('porcelain', new THREE.CircleGeometry(0.12, 20), bx, CT + 0.004, bz, 0, -Math.PI / 2);
    B.cyl('steel', bx, CT + 0.007, bz, 0.025, 0.025, 0.004, 12);
    // gooseneck faucet behind it
    const fz = VZ - 0.07;
    P.swanNeck(B, bx, CT, fz, { h: 0.31, reach: 0.15 });
    // the drain and trap under the counter, back into the wall
    B.cyl('steel', bx, 0.69, bz, 0.02, 0.02, 0.3, 10);
    B.cyl('steel', bx, 0.55, (bz + VZ) / 2, 0.02, 0.02, VZ - bz, 10, Math.PI / 2);
    B.cyl('steel', bx, 0.55, VZ - 0.012, 0.04, 0.04, 0.024, 12, Math.PI / 2); // escutcheon on the tile
  }
  // soap between the two taps
  B.cyl('steel', cx, CT + 0.06, VZ - 0.08, 0.02, 0.024, 0.12, 12);
  B.cyl('steel', cx, CT + 0.13, VZ - 0.11, 0.008, 0.008, 0.07, 8, Math.PI / 2);
  // mirror in a thin steel frame, above the wave course
  const MW = 1.4, MH = 0.8, MY = 1.68;
  B.plane('mirror_wc', cx, MY, VZ - 0.004, MW, MH, Math.PI);
  for (const s of [-1, 1]) {
    B.box('steel', cx + s * (MW / 2 + 0.01), MY - MH / 2 - 0.02, VZ - 0.01, 0.02, MH + 0.04, 0.02);
    B.box('steel', cx, MY + s * (MH / 2 + 0.01) - 0.01, VZ - 0.01, MW + 0.04, 0.02, 0.02);
  }
  floor.updaters.push(() => { M('mirror_wc').envMapIntensity = G.flag('power') ? 0.5 : 0.05; });
  // a hand dryer on each side wall, beyond the ends of the screen
  for (const s of [-1, 1]) {
    const wx = s < 0 ? X0 : X1, ry = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    B.push(wx, 0, 20.9, ry);
    B.box('steel', 0, 1.02, 0.08, 0.26, 0.3, 0.16);
    B.box('steel_dark', 0, 1.0, 0.11, 0.08, 0.025, 0.06); // nozzle
    B.pop();
    g.rasterBox(s < 0 ? x0 : x1 - 0.2, 20.75, s < 0 ? x0 + 0.2 : x1, 21.05, 1.32, { occ: false });
  }
  // floor drain in the middle
  floorDrain(B, cx, 0, 20.5);

  // ---- two stalls along the north wall, the partition on the centre line. Floor-anchored pilasters with
  // steel shoes, a headrail across the top, panels and doors 30 cm off the floor, doors resting open inward
  const SF = 19.2, PB = 0.3, PT = 2.1; // stall fronts; panel bottom and top
  B.box('stall_wc', cx, PB, (Z0 + SF) / 2, 0.025, PT - PB, SF - Z0);
  B.box('steel', cx, PB - 0.03, SF - 0.06, 0.06, 0.03, 0.04); // floor bracket under the partition end
  g.rasterBox(cx - 0.05, z0, cx + 0.05, SF, PT);
  const DW = 0.8; // door openings
  const stallC = [(X0 + cx) / 2, (cx + X1) / 2];
  const opens = stallC.map((c) => [c - DW / 2, c + DW / 2]);
  const pilasters = [[X0, opens[0][0]], [opens[0][1], opens[1][0]], [opens[1][1], X1]];
  for (const [a, b] of pilasters) {
    B.box('stall_wc', (a + b) / 2, 0.1, SF, b - a, PT - 0.1, 0.025);
    B.box('steel', (a + b) / 2, 0, SF, b - a, 0.1, 0.04);
    g.rasterBox(a, SF - 0.05, b, SF + 0.15, PT);
  }
  B.box('steel', cx, PT, SF, X1 - X0, 0.04, 0.04); // headrail
  stallC.forEach((c, k) => {
    const s = k === 0 ? -1 : 1; // hinge on the outer side of each opening, so the pair mirrors
    const hx = s < 0 ? opens[k][0] : opens[k][1];
    const a = (88 * Math.PI) / 180;
    // the leaf rests open, back into the stall, just off the pilaster's edge; it shuts (you can sit up on the pan behind it)
    const pv = new THREE.Group(), DB = new Builder(); pv.position.set(hx, PB, SF);
    DB.box('stall_wc', (DW - 0.02) / 2, 0, 0, DW - 0.02, 1.7, 0.025);
    DB.box('steel', DW - 0.06, 0.82, 0.02, 0.06, 0.03, 0.012); // latch
    DB.box('steel', 0.02, 0.12, 0.0, 0.03, 0.06, 0.035); DB.box('steel', 0.02, 1.52, 0.0, 0.03, 0.06, 0.035); // hinges
    DB.finish(pv); floor.group.add(pv);
    const all = outline([[(s < 0 ? X0 + cx : cx + X1) / 2, 0, (Z0 + SF) / 2, Math.abs(cx - X0) - 0.01, PT + 0.04, Math.abs(SF - Z0)]]); floor.group.add(all);
    hide(floor, {
      id: `wc${floor.level}${k ? 'e' : 'w'}`, kind: 'stall', mat: 'metal', front: { x: c, z: SF + 0.75 }, at: { x: c, y: 0, z: Z0 + 0.42 }, eye: 1.17, yaw: Math.PI, door: true, rest: 1, obj: all, grips: [gripOn(pv, { out: [DW - 0.05, 0.85, 0], hold: [DW - 0.028, 0.85, s < 0 ? -0.02 : 0.02], inside: s < 0 ? -1 : 1 })],
      look: { range: 0.95, up: 0.6, down: 0.85, lean: 0 }, hit: [c - DW / 2, PB, SF - 0.06, c + DW / 2, PB + 1.7, SF + 0.06],
      set(q) { const u = a * Math.min(1, q); pv.rotation.y = s < 0 ? u : Math.PI - u; }, tilt(q) { pv.rotation.z = -0.07 * q; },
    });
    g.rasterBox(s < 0 ? hx - 0.12 : hx - 0.03, SF - DW, s < 0 ? hx + 0.03 : hx + 0.12, SF - 0.03, 2.0);
    // toilet: a floor-mounted bowl with an open-front seat and a flush valve, no tank
    B.push(c, 0, Z0, 0);
    B.cyl('porcelain', 0, 0.17, 0.27, 0.11, 0.15, 0.34, 18);
    const bowl = new THREE.CylinderGeometry(0.19, 0.14, 0.12, 22); bowl.scale(1, 1, 1.32);
    B.geo('porcelain', bowl, 0, 0.36, 0.34);
    const seat = new THREE.TorusGeometry(0.155, 0.026, 8, 26, Math.PI * 1.7); seat.rotateZ(Math.PI * 0.65); seat.scale(1, 1.3, 1);
    B.geo('seat_wc', seat, 0, 0.445, 0.36, 0, -Math.PI / 2);
    B.box('porcelain', 0, 0.3, 0.06, 0.2, 0.14, 0.12); // the back of the bowl to the wall (the spud)
    B.cyl('steel', 0, 0.62, 0.07, 0.02, 0.02, 0.38, 10); // flush valve: down from the wall, into the bowl
    B.cyl('steel', 0, 0.8, 0.035, 0.035, 0.035, 0.07, 12, Math.PI / 2);
    B.cyl('steel', 0, 0.83, 0.07, 0.05, 0.05, 0.1, 14);
    B.box('steel', 0.07, 0.8, 0.07, 0.1, 0.018, 0.018); // handle
    B.pop();
    g.rasterBox(c - 0.2, z0, c + 0.2, Z0 + 0.62, 0.46, { occ: false });
    // toilet paper on the outer side wall
    const wx = s < 0 ? X0 : X1;
    B.cyl('steel', wx - s * 0.055, 0.78, 18.45, 0.13, 0.13, 0.11, 22, 0, 0, Math.PI / 2);
    g.rasterBox(s < 0 ? x0 : x1 - 0.2, 18.3, s < 0 ? x0 + 0.2 : x1, 18.6, 0.92, { occ: false });
  });

  // ---- lights: one over the stalls, one over the basins and the way in
  for (const z of [18.4, 20.6]) {
    P.troffer(B, cx, HC, z, { lit: true });
    floor.fixture({ x: cx, y: HC - 0.25, z, color: 0xe8eeff, intensity: 5.5, dist: 6.5, on: () => G.flag('power'), flicker: 'steady' });
  }
  void seed;
}

// The west room: the janitor's closet, behind an ordinary door. A mop sink in the corner, a mop bucket, steel
// shelving of supplies along the partition, cartons of paper towels, a small water heater for the restroom.
// a wall-mounted service tap over a mop sink, on the wall at z, pointing +z: a brass body across two flanged inlets, a cross handle on
// each, and a spout out and down with a pail hook on it, stayed to the wall
function wallTap(B, x, y, z) {
  for (const s of [-1, 1]) {
    B.cyl('steel', x + s * 0.1, y, z + 0.005, 0.032, 0.032, 0.01, 16, Math.PI / 2); B.pipe('brass', [x + s * 0.1, y, z], [x + s * 0.1, y, z + 0.07], 0.013, 10); B.sphere('brass', x + s * 0.1, y, z + 0.07, 0.02);
    B.pipe('brass', [x + s * 0.1, y, z + 0.07], [x + s * 0.1, y + 0.05, z + 0.07], 0.01, 8); for (const a of [0, Math.PI / 2]) B.box('steel', x + s * 0.1, y + 0.05, z + 0.07, 0.07, 0.012, 0.013, a + 0.3 * s); B.cyl('steel', x + s * 0.1, y + 0.064, z + 0.07, 0.01, 0.01, 0.008, 10);
  }
  B.pipe('brass', [x - 0.1, y, z + 0.07], [x + 0.1, y, z + 0.07], 0.015, 12); B.sphere('brass', x, y, z + 0.07, 0.024);
  B.pipe('brass', [x, y, z + 0.07], [x, y + 0.02, z + 0.26], 0.012, 10); B.sphere('brass', x, y + 0.02, z + 0.26, 0.0135); B.pipe('brass', [x, y + 0.02, z + 0.26], [x, y - 0.07, z + 0.27], 0.012, 10); B.cyl('steel', x, y - 0.075, z + 0.2705, 0.0155, 0.0155, 0.022, 12);
  B.pipe('steel', [x, y + 0.02, z + 0.235], [x, y + 0.2, z], 0.005, 6); B.cyl('steel', x, y + 0.2, z + 0.003, 0.018, 0.018, 0.006, 12, Math.PI / 2);
}

export function janitorCloset(floor, B, g, { seed = 1 } = {}) {
  const H = g.ceil, pal = floor.pal;
  const wi = palIndex(pal.wall, 'wall_core'), fi = palIndex(pal.floor, 'fl_conc');
  for (let z = 18; z <= 22; z++) for (let x = 23; x <= 24; x++) { const i = g.ci(x, z); g.cellMat[i] = wi; g.floorMat[i] = fi; }
  sign(B, 'JANITOR', 24.75, 1.6, 23.62, 0, 0.36, 0.11, { bg: '#2a2c2e', font: 'bold 30px Arial' });
  // mop sink: a low terrazzo basin in the north-west corner, a tap and a hose above it
  const mx = 22.6 + 0.33, mz = 17.6 + 0.33;
  B.box('wall_conc', mx, 0, mz, 0.66, 0.06, 0.66);
  for (const [dx, dz, w, d] of [[0, -0.3, 0.66, 0.06], [0, 0.3, 0.66, 0.06], [-0.3, 0, 0.06, 0.54], [0.3, 0, 0.06, 0.54]]) B.box('wall_conc', mx + dx, 0.06, mz + dz, w, 0.24, d);
  B.box('steel_dark', mx, 0.062, mz, 0.06, 0.004, 0.06);
  wallTap(B, mx, 0.92, 17.6);
  g.rasterBox(22.6, 17.6, 23.26, 18.26, 0.3, { occ: false, step: false });
  P.bucket(B, g, 23.75, 18.0);
  B.cyl('steel_dark', 23.9, 0.75, 18.0, 0.012, 0.012, 1.3, 6, 0, 0, 0.12); // mop handle, resting in the bucket
  bookshelfAt(B, g, 25.1, 19.6, Math.PI / 2, 2.4, seed * 3 + 1);
  P.boxes(B, g, 22.95, 20.4, { n: 3, seed: seed + 9, spread: 0.3 });
  // water heater on a stand by the partition, out of the door's way
  B.box('steel_dark', 25.05, 0, 22.95, 0.5, 0.3, 0.5);
  B.cyl('painted_metal', 25.05, 0.3 + 0.55, 22.95, 0.22, 0.22, 1.1, 18);
  B.cyl('steel_dark', 25.05, (1.4 + H) / 2, 22.85, 0.02, 0.02, H - 1.4, 8);
  B.cyl('steel_dark', 25.12, (1.4 + H) / 2, 23.02, 0.02, 0.02, H - 1.4, 8);
  g.rasterBox(24.8, 22.7, 25.3, 23.2, 1.4);
  P.troffer(B, 24.0, H, 20.4);
}

// Below ground the two core rooms that are restrooms on the office floors are service rooms instead:
// an electrical room (west, x 22.6..25.4) and a storage room (east, x 25.6..29.4), z 17.6..23.4,
// doors on the south wall. H is the floor's ceiling height.
export function serviceRooms(floor, B, g, { seed = 1 } = {}) {
  const r = mulberry32(seed * 57);
  const H = g.ceil;
  sign(B, 'ELECTRICAL', 24.75, 1.6, 23.62, 0, 0.5, 0.12, { bg: '#2a2c2e', font: 'bold 30px Arial' });
  sign(B, 'STORAGE', 28.75, 1.6, 23.62, 0, 0.4, 0.12, { bg: '#2a2c2e', font: 'bold 30px Arial' });
  // ---- electrical: plywood backboard on the west wall with two panelboards, conduit up into the slab
  B.box('plywood', 22.61, 0.3, 19.6, 0.02, 2.3, 2.6);
  for (const z of [18.9, 20.2]) {
    B.box('painted_metal', 22.67, 1.05, z, 0.1, 1.15, 0.5);
    B.box('painted_metal', 22.725, 1.1, z, 0.01, 1.05, 0.44); // door
    B.box('steel', 22.735, 1.6, z + 0.17, 0.01, 0.08, 0.025); // latch
    B.plane('paper', 22.731, 1.85, z - 0.05, 0.2, 0.26, Math.PI / 2); // circuit directory
    for (const dz of [-0.15, 0, 0.15]) B.cyl('steel_dark', 22.67, (2.2 + H) / 2, z + dz, 0.022, 0.022, H - 2.2, 8);
  }
  // dry-type transformer on a housekeeping pad against the north wall
  B.box('wall_conc', 24.3, 0, 18.25, 1.3, 0.1, 1.0);
  B.box('painted_metal', 24.3, 0.1, 18.2, 1.0, 1.15, 0.75);
  for (let k = 0; k < 6; k++) B.box('steel_dark', 23.9 + k * 0.16, 0.25, 18.575, 0.08, 0.5, 0.01);
  B.cyl('steel_dark', 24.0, (1.25 + H) / 2, 18.0, 0.035, 0.035, H - 1.25, 10);
  g.rasterBox(23.65, 17.6, 24.95, 18.75, 1.25);
  // a fused disconnect on the east wall by the door
  B.box('painted_metal', 25.34, 1.2, 22.4, 0.12, 0.5, 0.35);
  B.box('steel_dark', 25.27, 1.42, 22.4, 0.02, 0.05, 0.2);
  B.cyl('steel_dark', 25.34, (1.7 + H) / 2, 22.4, 0.02, 0.02, H - 1.7, 8);
  B.box('yellow_metal', 24.0, 0.004, 20.5, 1.4, 0.004, 0.06); // painted keep-clear line
  // ---- storage: shelving on both long walls, a mop bucket, a couple of cones
  bookshelfAt(B, g, 25.9, 19.4, -Math.PI / 2, 2.4, seed * 3 + 1);
  bookshelfAt(B, g, 29.1, 19.4, Math.PI / 2, 2.4, seed * 3 + 2);
  P.bucket(B, g, 27.5, 18.1);
  B.cyl('steel_dark', 27.65, 0.75, 18.1, 0.012, 0.012, 1.3, 6, 0, 0, 0.12); // mop handle, resting in the bucket
  for (const [x, z] of [[28.7, 22.6], [28.95, 22.9]]) { B.cyl('door_fire', x, 0.25, z, 0.03, 0.12, 0.46, 10); B.box('door_fire', x, 0, z, 0.3, 0.02, 0.3); }
  g.rasterBox(28.5, 22.4, 29.2, 23.1, 0.5, { occ: false });
  P.boxes(B, g, 26.25, 22.4, { n: 3, seed: seed + 9, spread: 0.4 }); // clear of the door's way in (x 26.9..27.9)
  void r;
}
function bookshelfAt(B, g, x, z, rot, len, seed) {
  // a steel shelving unit, back to the wall
  P.bookshelf(B, g, x, z, rot, { w: len, h: 2.1, d: 0.6, seed, mat: 'painted_metal', fill: 0.7 });
}

// a gently blinking work/emergency light fixture pair helper
export function emergency(floor, B, x, y, z, ry, { dist = 8, intensity = 1.6, flicker = 'buzz', on = () => G.flag('power'), snap = true } = {}) {
  // mount flush on the nearest wall, lamps facing the room (snap: false when x, z, ry already put it on a column)
  const m = snap ? wallMount(floor.grid, x, y, z, 0.04) : null;
  if (m) { x = m.x; z = m.z; ry = m.ry; }
  P.emergLight(B, x, y, z, ry);
  const fx = x + (m || !snap ? -Math.sin(ry) * 0.12 : 0), fz = z + (m || !snap ? -Math.cos(ry) * 0.12 : 0);
  floor.fixture({ x: fx, y: y - 0.15, z: fz, color: 0xffeccc, intensity: intensity * 5, dist, on, flicker });
}

// nearest wall within reach of (x, z) at height y: returns a point `off` in front of it and the ry that faces away
export function wallMount(g, x, y, z, off = 0.02, reach = 0.9) {
  let best = null;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const h = g.raycast(x, y, z, dx, 0, dz, reach);
    if (h && h.ny === 0 && (!best || h.t < best.t)) best = { t: h.t, dx, dz };
  }
  if (!best) return null;
  const wx = x + best.dx * best.t, wz = z + best.dz * best.t;
  // front faces away from the wall: (-sin ry, -cos ry) = (-dx, -dz)
  return { x: wx - best.dx * off, z: wz - best.dz * off, ry: Math.atan2(best.dx, best.dz) };
}

// lit troffers that only come back on emergency power
// `rows`: the ceiling's own grid of dead panels (first cell, step), where it has one. A powered panel takes the nearest place in
// it, light and all, instead of hanging a metre off the row it was meant to be part of
export function powerTroffers(floor, B, list, { intensity = 1.4, dist = 7, flicker = 'buzz', rows = null, fit = false } = {}) {
  const taken = new Set();
  const inRow = (x, z) => {
    const g = floor.grid, { x0, z0, x1, z1, s } = rows; let best = null, bd = 3.2;
    if (x < x0 || x > x1 + 1 || z < z0 || z > z1 + 1) return [x, z];
    for (let cz = z0 + 1; cz <= z1; cz += s) for (let cx = x0 + 1; cx <= x1; cx += s) {
      const d = Math.hypot(cx + 0.5 - x, cz + 0.5 - z);
      if (d < bd && !taken.has(cx + ',' + cz) && (g.ch(cx, cz) === '.' || g.ch(cx, cz) === 'p') && !g.losBlocked(x, 2.2, z, cx + 0.5, 2.2, cz + 0.5, { ignoreDyn: true })) { bd = d; best = [cx, cz]; }
    }
    if (!best) return [x, z];
    taken.add(best + ''); return [best[0] + 0.5, best[1] + 0.5];
  };
  for (let [x, z, fl] of list) {
    if (rows) [x, z] = inRow(x, z);
    P.troffer(B, x, floor.grid.ceil, z, { lit: true, fit });
    floor.fixture({ x, y: floor.grid.ceil - 0.25, z, color: 0xe8eeff, intensity: intensity * 7, dist: dist * 1.3, on: () => G.flag('power'), flicker: fl || flicker });
  }
}

// a flat screen whose canvas can be redrawn; lit by emissive
export function screen(B, w, h, x, y, z, ry, draw, { res = 256, rx = 0 } = {}) {
  const t = canvasTex(Math.round(res * w / h), res, (c, cw, ch) => { c.fillStyle = '#020303'; c.fillRect(0, 0, cw, ch); });
  const m = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0, roughness: 0.55 });
  B.plane(m, x, y, z, w, h, ry, rx);
  const scr = {
    t, m,
    draw(fn) { const c = t.userData.canvas.getContext('2d'); fn(c, t.userData.canvas.width, t.userData.canvas.height); t.needsUpdate = true; },
    on(v = 1) { m.emissiveIntensity = v; },
  };
  if (draw) scr.draw(draw);
  return scr;
}

// scripted camera move for ladders and hatches: eye positions p0 -> p1 (world), fades through black at the middle
// when the move crosses a slab. Ends with the player standing at end {x,y,z,yaw}.
export function climb({ p0, p1, yaw0, yaw1 = yaw0, pitch0 = -0.5, pitch1 = 0, dur = 2.6, fade = true, end, onDone, steps = 6 }) {
  const pl = G.player, cam = G.cam;
  let t = 0, faded = false, back = false, lastRung = -1;
  pl.lockMove = true;
  if (G.flashlight) G.flashlight.q.copy(cam.quaternion);
  pl.camAnim = (dt) => {
    t += dt;
    const k = Math.min(1, t / dur), e = easeInOut(k);
    const x = lerp(p0.x, p1.x, e), y = lerp(p0.y, p1.y, e), z = lerp(p0.z, p1.z, e);
    const rung = Math.floor(k * steps);
    if (rung !== lastRung && k < 0.98) { lastRung = rung; G.audio.play('step', { shoe: 'sneaker', surface: 'metal', v: 0.6, pos: { x, y: y - 1, z }, rev: 0.4 }); }
    const bob = Math.sin(k * Math.PI * steps) * 0.025;
    if (fade && !faded && k > 0.4) { faded = true; G.ui.fadeBlack(1, 220); }
    if (fade && faded && !back && k > 0.56) { back = true; G.ui.fadeBlack(0, 380); }
    const yw = yaw0 + angDiff(yaw0, yaw1) * smoothK(k, 0.75, 1);
    const pt = lerp(pitch0, pitch1, smoothK(k, 0.1, 0.9));
    cam.position.set(x, y + bob, z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pt, yw, Math.sin(k * Math.PI * steps * 0.5) * 0.01);
    cam.updateMatrixWorld();
    pl.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    pl.pos.set(x, y - 1.62, z);
    if (k >= 1) {
      pl.setPose(end.x, end.y, end.z, end.yaw ?? yw, pt);
      pl.zone = G.world.zoneFor(pl.pos, pl.zone);
      pl.eye = 1.62;
      pl.lockMove = false;
      if (onDone) onDone();
      return false;
    }
    return true;
  };
}
function smoothK(k, a, b) { const t = clamp((k - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// pipe run with a label band every few meters; pts are [x,y,z] in floor-local space
export function pipeRun(B, mat, pts, r = 0.06) {
  for (let i = 0; i < pts.length - 1; i++) B.pipe(mat, pts[i], pts[i + 1], r, 8);
  for (let i = 1; i < pts.length - 1; i++) B.sphere(mat, pts[i][0], pts[i][1], pts[i][2], r * 1.15);
}

// ---- pipe fittings: so a run always starts and stops at something ----
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fm = new THREE.Matrix4(), _fy = new THREE.Vector3(0, 1, 0);
// a solid (closed) cylinder from a to b; a fitting, not a pipe (the pipe audit doesn't treat it as a run)
export function pipeHelpCyl(B, mat, a, b, r, seg = 12) {
  _fa.set(...a); _fb.set(...b);
  const len = Math.max(1e-4, _fa.distanceTo(_fb));
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  _fq.setFromUnitVectors(_fy, _fb.clone().sub(_fa).normalize());
  _fm.compose(_fa.clone().add(_fb).multiplyScalar(0.5), _fq, new THREE.Vector3(1, 1, 1));
  B.add(mat, geo, _fm.clone());
}
const unitDir = (p, q) => { const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
const along = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
// a screwed cap on the end p of a run that comes from q
export function pipeCap(B, mat, p, q, r) {
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.02), along(p, d, r * 0.55), r * 1.2, 12);
  pipeHelpCyl(B, mat, along(p, d, r * 0.55), along(p, d, r * 0.75), r * 0.9, 12);
}
// an escutcheon plate where a pipe at p, running from q, goes into a wall, floor, ceiling or beam
export function pipeCollar(B, mat, p, q, r) {
  // a run's own end collar and a hand-placed one can land on the same spot: one collar only
  const seen = B._collars || (B._collars = []);
  if (seen.some((c) => Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) < 0.03 && Math.abs(c[3] - r) < 0.02)) return;
  seen.push([p[0], p[1], p[2], r]);
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.012), along(p, d, 0.004), r * 1.9, 16);
  pipeHelpCyl(B, mat, along(p, d, -0.05), along(p, d, 0.0), r * 1.15, 12);
}
// a flanged joint ring on a run at p (flanges every so often on a big pipe)
export function pipeFlange(B, mat, p, q, r) {
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.015), along(p, d, 0.015), r * 1.45, 14);
}
// a gate valve with its handwheel, on a run at p (q: a point further along the run); wheel faces 'up'
export function pipeValve(B, mat, p, q, r, up = [0, 1, 0], wheel = 'steel_dark') {
  const d = unitDir(q, p);
  pipeHelpCyl(B, mat, along(p, d, -r * 1.3), along(p, d, r * 1.3), r * 1.35, 12);
  pipeHelpCyl(B, mat, along(p, d, -r * 1.5), along(p, d, -r * 1.3), r * 1.6, 14);
  pipeHelpCyl(B, mat, along(p, d, r * 1.3), along(p, d, r * 1.5), r * 1.6, 14);
  const s0 = along(p, up, r * 1.2), s1 = along(p, up, r * 1.2 + 0.16);
  pipeHelpCyl(B, mat, s0, along(p, up, r * 1.2 + 0.08), r * 0.75, 10); // bonnet
  pipeHelpCyl(B, 'steel', along(p, up, r * 1.2 + 0.08), s1, 0.012, 6); // stem
  const geo = new THREE.TorusGeometry(Math.max(0.07, r * 1.6), 0.012, 6, 18);
  _fq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...up));
  _fm.compose(new THREE.Vector3(...s1), _fq, new THREE.Vector3(1, 1, 1));
  B.add(wheel, geo, _fm.clone());
  for (let k = 0; k < 3; k++) {
    const ang = k * Math.PI * 2 / 3, rr = Math.max(0.07, r * 1.6);
    // three spokes in the wheel's plane
    const e1 = new THREE.Vector3(1, 0, 0).applyQuaternion(_fq), e2 = new THREE.Vector3(0, 1, 0).applyQuaternion(_fq);
    const tip = new THREE.Vector3(...s1).addScaledVector(e1, Math.cos(ang) * rr).addScaledVector(e2, Math.sin(ang) * rr);
    pipeHelpCyl(B, wheel, s1, [tip.x, tip.y, tip.z], 0.007, 5);
  }
}
// clevis hangers along a straight run a -> b (horizontal), rods up to the slab at ceilY, every 'step' metres
export function pipeHangers(B, a, b, r, ceilY, { step = 3, from = 1.0, mat = 'steel_dark' } = {}) {
  const d = unitDir(b, a), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const side = Math.abs(d[0]) > 0.5 ? [0, 0, 1] : [1, 0, 0];
  for (let t = from; t < len - 0.3; t += step) {
    const p = along(a, d, t);
    const top = p[1] + r + 0.03;
    B.box(mat, p[0], top, p[2], 0.012, ceilY - top, 0.012); // threaded rod into the slab
    B.box(mat, p[0], ceilY - 0.008, p[2], 0.05, 0.008, 0.05); // its anchor plate
    // the clevis: a strap around the pipe, from the rod down under it
    const w = r + 0.012;
    B.box(mat, p[0] + side[0] * w, p[1] - r - 0.012, p[2] + side[2] * w, 0.03 * (side[0] ? 0.4 : 1) + 0.006, 2 * r + 0.045, 0.03 * (side[2] ? 0.4 : 1) + 0.006);
    B.box(mat, p[0] - side[0] * w, p[1] - r - 0.012, p[2] - side[2] * w, 0.03 * (side[0] ? 0.4 : 1) + 0.006, 2 * r + 0.045, 0.03 * (side[2] ? 0.4 : 1) + 0.006);
    B.box(mat, p[0], p[1] - r - 0.017, p[2], side[0] ? 2 * w + 0.012 : 0.03, 0.012, side[2] ? 2 * w + 0.012 : 0.03);
    B.box(mat, p[0], p[1] + r + 0.017, p[2], side[0] ? 2 * w + 0.012 : 0.03, 0.012, side[2] ? 2 * w + 0.012 : 0.03);
  }
}
// trapeze hangers for two pipes stacked one over the other along a horizontal run a -> b: two rods down
// from the slab either side, with a strut under each pipe; ys are the two pipes' heights (top first)
export function pipeTrapeze(B, a, b, r, ys, ceilY, { step = 3, from = 1.0, mat = 'steel_dark' } = {}) {
  const d = unitDir(b, a), len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const sx = Math.abs(d[0]) > 0.5 ? 0 : 1, sz = 1 - sx, o = r + 0.07;
  for (let t = from; t < len - 0.3; t += step) {
    const p = along(a, d, t), lo = Math.min(...ys) - r - 0.04;
    for (const s of [-1, 1]) {
      B.box(mat, p[0] + s * o * sx, lo, p[2] + s * o * sz, 0.012, ceilY - lo, 0.012);
      B.box(mat, p[0] + s * o * sx, ceilY - 0.008, p[2] + s * o * sz, 0.05, 0.008, 0.05);
    }
    for (const y of ys) B.box(mat, p[0], y - r - 0.04, p[2], sx ? 2 * o + 0.05 : 0.042, 0.04, sz ? 2 * o + 0.05 : 0.042);
  }
}
// an upright sprinkler head standing on a run at p (pipe radius r)
export function sprinklerHead(B, p, r, { down = false } = {}) {
  const s = down ? -1 : 1, y0 = p[1] + s * r * 0.8;
  pipeHelpCyl(B, 'brass', [p[0], y0, p[2]], [p[0], y0 + s * 0.035, p[2]], 0.011, 8);
  pipeHelpCyl(B, 'brass', [p[0], y0 + s * 0.035, p[2]], [p[0], y0 + s * 0.07, p[2]], 0.006, 6);
  pipeHelpCyl(B, 'brass', [p[0], y0 + s * 0.068, p[2]], [p[0], y0 + s * 0.076, p[2]], 0.026, 12); // deflector
}

// ---- cubicles ----
// a row of back-to-back cubicles along x: spine at zc, side partitions every w cells, depth cells each side
export function cubeRowX(m, x0, x1, zc, { w = 3, depth = 2, sides = [-1, 1] } = {}) {
  for (let x = x0; x <= x1; x++) m.set(x, zc, 'p');
  for (let x = x0; x <= x1; x += w) for (const s of sides) for (let d = 1; d <= depth; d++) m.set(x, zc + s * d, 'p');
}
export function cubeRowZ(m, z0, z1, xc, { w = 3, depth = 2, sides = [-1, 1] } = {}) {
  for (let z = z0; z <= z1; z++) m.set(xc, z, 'p');
  for (let z = z0; z <= z1; z += w) for (const s of sides) for (let d = 1; d <= depth; d++) m.set(xc + s * d, z, 'p');
}
// desks + chairs in cubicles made by cubeRowX. Desk backs onto the spine. cb(info) may return false to skip
// the default furniture, set info.desk (more options for P.desk), or decorate around it. info: {x, z (desk centre), rot, s, i, cx (cubicle centre along x)}
export function cubeDesksX(B, g, x0, x1, zc, { w = 3, sides = [-1, 1], seed = 1, cb } = {}) {
  const r = mulberry32(seed);
  let i = 0;
  for (let x = x0; x + w <= x1; x += w) for (const s of sides) {
    const cx = x + w / 2 + 0.5, dz = zc + 0.5 + s * 0.48;
    const rot = s < 0 ? 0 : Math.PI;
    i++;
    const info = { x: cx, z: dz, rot, s, i, axis: 'x' };
    if (cb && cb(info) === false) continue;
    P.desk(B, g, cx, dz, rot, { seed: seed * 31 + i, w: 1.7, d: 0.7, ...info.desk });
    if (r() < 0.86) P.chair(B, g, cx + (r() - 0.5) * 0.5, dz + s * (0.78 + r() * 0.3), (s < 0 ? Math.PI : 0) + (r() - 0.5) * 1.4, { seed: i });
    if (r() < 0.3) P.bin(B, g, cx + (r() < 0.5 ? -1.12 : 1.12), dz + s * 0.05);
    if (r() < 0.3) P.papers(B, cx, dz + s * 1.25, { n: 2 + Math.floor(r() * 4), seed: seed + i, spread: 0.7 });
  }
}
export function cubeDesksZ(B, g, z0, z1, xc, { w = 3, sides = [-1, 1], seed = 1, cb } = {}) {
  const r = mulberry32(seed);
  let i = 0;
  for (let z = z0; z + w <= z1; z += w) for (const s of sides) {
    const cz = z + w / 2 + 0.5, dx = xc + 0.5 + s * 0.48;
    const rot = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    i++;
    const info = { x: dx, z: cz, rot, s, i, axis: 'z' };
    if (cb && cb(info) === false) continue;
    P.desk(B, g, dx, cz, rot, { seed: seed * 31 + i, w: 1.7, d: 0.7 });
    if (r() < 0.86) P.chair(B, g, dx + s * (0.78 + r() * 0.3), cz + (r() - 0.5) * 0.5, (s < 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 1.4, { seed: i });
    if (r() < 0.3) P.bin(B, g, dx + s * 0.05, cz + (r() < 0.5 ? -1.12 : 1.12));
    if (r() < 0.3) P.papers(B, dx + s * 1.25, cz, { n: 2 + Math.floor(r() * 4), seed: seed + i, spread: 0.7 });
  }
}
// rect minus holes -> list of rects (grid split on the hole edges)
export function rectMinus(x0, z0, x1, z1, holes) {
  const xs = [x0, x1], zs = [z0, z1];
  for (const h of holes) { if (h[0] > x0 && h[0] < x1) xs.push(h[0]); if (h[2] > x0 && h[2] < x1) xs.push(h[2]); if (h[1] > z0 && h[1] < z1) zs.push(h[1]); if (h[3] > z0 && h[3] < z1) zs.push(h[3]); }
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const out = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let run = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], c = zs[j], d = zs[j + 1];
      if (b - a < 1e-4 || d - c < 1e-4) continue;
      const mx = (a + b) / 2, mz = (c + d) / 2;
      const inHole = holes.some((h) => mx > h[0] && mx < h[2] && mz > h[1] && mz < h[3]);
      if (inHole) { if (run) { out.push(run); run = null; } continue; }
      if (run && Math.abs(run[2] - a) < 1e-4) run[2] = b; else { if (run) out.push(run); run = [a, c, b, d]; }
    }
    if (run) out.push(run);
  }
  return out;
}
// a 2ft ceiling tile opening (x0,z0 on the 0.6m tile grid) inside one ceiling cell the floor def skips.
// Fills the rest of the cell, adds the T-bar grid around it. Returns the hole rect.
export function tileHole(floor, B, x0, z0, { mat = 'ce_tile', void: voidAbove = false, s = 0.6, cut = true } = {}) {
  const H = floor.grid.ceil, h = s / 2, L = s + 0.02; // (s: the tile's size; cut false: the ceiling already leaves the space)
  const cx = Math.floor(x0 + 0.01), cz = Math.floor(z0 + 0.01);
  const hole = [x0, z0, x0 + s, z0 + s];
  if (cut) for (const r of rectMinus(cx, cz, cx + 1, cz + 1, [hole])) B.flat(mat, r[0], r[1], r[2], r[3], H, false);
  // T-bar edges (they hang 2cm below the tile face)
  B.box('frame_light', x0 + h, H - 0.02, z0, L, 0.025, 0.024);
  B.box('frame_light', x0 + h, H - 0.02, z0 + s, L, 0.025, 0.024);
  B.box('frame_light', x0, H - 0.02, z0 + h, 0.024, 0.025, L);
  B.box('frame_light', x0 + s, H - 0.02, z0 + h, 0.024, 0.025, L);
  if (voidAbove) {
    B.box('black', x0 + h, H + 0.45, z0 + h, s, 0.02, s);
    for (const [x, z, w, d] of [[x0 + h, z0, s, 0.01], [x0 + h, z0 + s, s, 0.01], [x0, z0 + h, 0.01, s], [x0 + s, z0 + h, 0.01, s]]) B.box('black', x, H, z, w, 0.45, d);
  }
  (floor.ceilHoles ||= []).push({ x: x0 + h, z: z0 + h, hole });
  return hole;
}
// a ceiling tile as a movable mesh with world-aligned UVs (so its pattern matches the ceiling around it)
export function tileMesh(x0, z0, { top = 'ce_tile_dirty', bottom = 'ce_tile' } = {}) {
  const grp = new THREE.Group();
  const mk = (mat, up) => {
    const geo = new THREE.PlaneGeometry(0.6, 0.6);
    geo.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) { const wx = x0 + 0.3 + pos.getX(i), wz = z0 + 0.3 + pos.getZ(i); uv.setXY(i, wx, up ? -wz : wz); }
    const m = new THREE.Mesh(geo, M(mat)); m.position.y = up ? 0.012 : 0; m.receiveShadow = true; m.castShadow = true;
    grp.add(m);
  };
  mk(bottom, false); mk(top, true);
  return grp;
}
// keyframed first-person camera move. keys: [{t:0..1, x, y, z (eye, world), yaw, pitch}].
// events: [{t, fn}] fired once. end: {x, y, z, yaw, pitch, eye, forced, special}
export function camPath({ keys, dur, end, events = [], onDone, shake = 0 }) {
  const pl = G.player, cam = G.cam;
  let t = 0;
  const fired = new Set();
  pl.lockMove = true;
  if (G.flashlight) G.flashlight.q.copy(cam.quaternion);
  pl.camAnim = (dt) => {
    t += dt;
    const k = Math.min(1, t / dur);
    events.forEach((e, i) => { if (!fired.has(i) && k >= e.t) { fired.add(i); e.fn(); } });
    let i = 0;
    while (i < keys.length - 2 && k > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    const u = clamp((k - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
    const e = b.ease === 'in' ? u * u : b.ease === 'out' ? 1 - (1 - u) * (1 - u) : b.ease === 'lin' ? u : u * u * (3 - 2 * u);
    const x = lerp(a.x, b.x, e), y = lerp(a.y, b.y, e), z = lerp(a.z, b.z, e);
    const yw = a.yaw + angDiff(a.yaw, b.yaw) * e, pt = lerp(a.pitch, b.pitch, e);
    const sh = shake * (b.shake ?? 1);
    cam.position.set(x + (Math.random() - 0.5) * sh, y + (Math.random() - 0.5) * sh, z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pt, yw, lerp(a.roll || 0, b.roll || 0, e));
    cam.updateMatrixWorld();
    pl.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    pl.pos.set(x, y - 1.62, z);
    if (k >= 1) {
      if ('special' in end) G.world.special = end.special;
      pl.setPose(end.x, end.y, end.z, end.yaw ?? yw, end.pitch ?? pt);
      pl.forced = end.forced ?? null;
      pl.eye = end.eye ?? 1.62;
      pl.zone = G.world.zoneFor(pl.pos, pl.zone);
      pl.lockMove = false;
      if (onDone) onDone();
      return false;
    }
    return true;
  };
}
