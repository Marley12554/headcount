// The lobby's back wing: a one-storey block behind the tower (z 36 to 42, x 0 to 29) and the rooms that open off it.
// Service corridor along the front, kitchen and staff cafe in the middle, a back hall behind them, lockers in the
// corner by Stair B, and a cross hall at each end, so there's always a second way round.
import { FLOORS_WORD } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R90, R180 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { G } from '../game/state.js';
import { sign } from '../game/things.js';
import { exitFixture, emergency } from './common.js';
import { mulberry32 } from '../util.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2; // which way a prop's front faces
export const WING = { x0: 0.4, z0: 35.4, x1: 29.6, z1: 42.6 };
export const BACK_DOOR = 40.5; // the middle of the door out to the dock, in the wall at x 29.5

defineMat('mat_rubber', () => new THREE.MeshStandardMaterial({ color: 0x1b1c1c, roughness: 0.95 }));
defineMat('plate_white', () => new THREE.MeshStandardMaterial({ color: 0xbdb8aa, roughness: 0.35 }));
defineMat('cork_board', () => new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.95 }));
defineMat('uniform', () => new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.95 }));

// ---------- the map ----------
// walls first, every door after them: a wall drawn later would close a door already set in it
export function drawWing(m) {
  m.fill(0, 36, 47, 42, ' ');
  m.fill(5, 29, 29, 35, '.'); m.fill(1, 36, 28, 41, '.');
  m.vline(0, 35, 42); m.hline(0, 29, 42); m.vline(29, 35, 42); m.set(30, 35, '#');
  m.hline(0, 5, 35); m.vline(5, 35, 42);           // lockers
  m.rect(8, 31, 15, 38); m.rect(15, 31, 26, 38);   // kitchen, staff cafe
  m.vline(17, 28, 31); m.vline(17, 38, 42);        // the halls are split half way, front and back
  m.set(5, 39, '.');
  m.set(11, 31, 'g'); m.set(12, 38, 'm'); m.set(15, 34, 'r');
  m.set(19, 31, 't'); m.set(23, 38, 'u');
  m.set(17, 30, 'w'); m.set(17, 40, 'x');
}
export const WING_DOORS = { g: { lite: true }, m: {}, r: { lite: true }, t: { lite: true }, u: {}, w: { kind: 'fire', lite: true }, x: { kind: 'fire', lite: true } };
export const WING_REGIONS = [
  [5, 28, 29, 42, { wall: 4, floor: 2, ceil: 2 }], [0, 35, 5, 42, { wall: 4, floor: 2, ceil: 2 }], [4, 27, 5, 28, { wall: 4, floor: 2, ceil: 2 }],
  [9, 32, 14, 37, { wall: 3, floor: 3, ceil: 1 }],
  [16, 32, 25, 37, { wall: 2, floor: 1, ceil: 1 }],
];

// ---------- pieces ----------
const mug = (B, x, y, z, mat = 'plate_white') => { B.cyl(mat, x, y + 0.05, z, 0.04, 0.035, 0.1, 10); B.box(mat, x + 0.045, y + 0.03, z, 0.015, 0.05, 0.01); };
function cafeChair(B, g, x, z, ry, mat = 'plastic_dark') {
  B.push(x, 0, z, ry);
  for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B.box('steel_dark', lx, 0, lz, 0.025, 0.44, 0.025);
  B.box(mat, 0, 0.44, 0, 0.42, 0.04, 0.42);
  B.box(mat, 0, 0.48, 0.2, 0.42, 0.38, 0.03, 0, -0.08);
  B.pop();
  if (g) g.rasterBox(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 0.85, { occ: false });
}
function roundTable(B, g, x, z, r = 0.5) {
  B.cyl('laminate', x, 0.72, z, r, r, 0.035, 24); B.cyl('steel_dark', x, 0.36, z, 0.04, 0.04, 0.7, 8); B.cyl('steel_dark', x, 0.015, z, 0.26, 0.26, 0.03, 14);
  g.rasterBox(x - r * 0.8, z - r * 0.8, x + r * 0.8, z + r * 0.8, 0.75, { occ: false });
}
const plates = (B, x, y, z, n, r = 0.12) => { for (let i = 0; i < n; i++) B.cyl('plate_white', x + ((i * 7) % 3 - 1) * 0.003, y + 0.007 + i * 0.013, z, r, r * 0.72, 0.011, 18); };
// a pan: straight sides, open top, a long handle
function pan(B, x, y, z, r, h, ry, mat = 'steel_dark') {
  B.push(x, y, z, ry);
  B.add(mat, new THREE.LatheGeometry([[0, 0.002], [r * 0.96, 0.002], [r, h], [r - 0.006, h], [r * 0.94, 0.008], [0, 0.008]].map(([a, b]) => new THREE.Vector2(a, b)), 20));
  B.box('steel', r + 0.09, h - 0.022, 0, 0.19, 0.012, 0.022);
  B.pop();
}

// ---------- the kitchen ----------
function kitchen(floor, B, g) {
  const r = mulberry32(3231);
  // the cook line down the west wall (its face is at x 8.6): fryer, range, griddle, a steel counter at each end
  const X = 8.6 + 0.42, line = (z, w, fn) => { B.push(X, 0, z, FE); fn(w); B.pop(); g.rasterBox(8.6, z - w / 2, 8.6 + 0.84, z + w / 2, 0.95); };
  P.wallReg(B.push(X, 0, 34.55, FE), 'cook line', 5.0, 0.8, 0.92); B.pop();
  const body = (w) => { B.box('steel', 0, 0.12, 0, w - 0.01, 0.76, 0.78); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('steel_dark', sx * (w / 2 - 0.07), 0.06, sz * 0.32, 0.022, 0.022, 0.12, 8); };
  const knobs = (w, n) => { B.box('steel_dark', 0, 0.76, -0.394, w - 0.05, 0.09, 0.012); for (let i = 0; i < n; i++) B.cyl('plastic_dark', -w / 2 + (i + 0.5) * w / n, 0.805, -0.412, 0.022, 0.026, 0.03, 12, Math.PI / 2); };
  const oven = (w, x = 0) => { B.box('steel', x, 0.17, -0.396, w, 0.54, 0.02); B.box('screen_off', x, 0.3, -0.4085, w * 0.62, 0.24, 0.006); B.cyl('steel', x, 0.665, -0.44, 0.012, 0.012, w * 0.84, 8, 0, 0, Math.PI / 2); for (const s of [-1, 1]) B.box('steel', x + s * w * 0.38, 0.655, -0.423, 0.016, 0.02, 0.036); };
  line(36.55, 1.0, (w) => { body(w); B.box('steel', 0, 0.88, 0, w, 0.03, 0.8); });
  line(35.6, 0.9, (w) => { // two fryer wells, the baskets hung up over them
    body(w); knobs(w, 2); B.box('steel', 0, 0.17, -0.396, w - 0.08, 0.54, 0.02);
    for (const s of [-1, 1]) { B.box('steel', s * 0.21, 0.88, 0.02, 0.38, 0.03, 0.6); B.box('black', s * 0.21, 0.911, -0.03, 0.31, 0.002, 0.42); B.box('steel_dark', s * 0.21, 0.908, 0.24, 0.24, 0.13, 0.1); B.box('steel', s * 0.21, 1.01, 0.08, 0.02, 0.014, 0.3, 0, 0.15); }
  });
  line(34.4, 1.5, (w) => { // six burners over two ovens
    body(w); knobs(w, 6); oven(0.68, -0.37); oven(0.68, 0.37);
    B.box('steel', 0, 0.88, 0, w, 0.02, 0.8);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const bx = (i - 1) * 0.49, bz = s * 0.19 - 0.01;
      B.cyl('black', bx, 0.91, bz, 0.055, 0.06, 0.02, 14);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.box('black', bx + Math.cos(a) * 0.12, 0.925, bz + Math.sin(a) * 0.12, 0.15, 0.014, 0.014, -a); }
      for (const [dx, dz, lw, ld] of [[0, -0.17, 0.44, 0.014], [0, 0.17, 0.44, 0.014], [-0.215, 0, 0.014, 0.34], [0.215, 0, 0.014, 0.34]]) B.box('black', bx + dx, 0.9, bz + dz, lw, 0.039, ld);
    }
    pan(B, -0.49, 0.94, 0.18, 0.14, 0.13, 2.2, 'steel'); pan(B, 0.49, 0.94, -0.2, 0.15, 0.05, -2.4);
  });
  line(33.2, 0.9, (w) => { body(w); knobs(w, 3); oven(0.8); B.box('steel_dark', 0, 0.88, 0, w, 0.03, 0.8); B.box('steel', 0, 0.91, 0.37, w, 0.1, 0.02); for (const s of [-1, 1]) B.box('steel', s * (w / 2 - 0.01), 0.91, 0, 0.02, 0.08, 0.76); });
  line(32.35, 0.8, (w) => { body(w); B.box('steel', 0, 0.88, 0, w, 0.03, 0.8); });
  plates(B, 8.95, 0.91, 32.25, 11); plates(B, 8.92, 0.91, 36.75, 6, 0.1); B.box('plastic_gray', 9.05, 0.91, 36.35, 0.42, 0.05, 0.3, 0.1);
  // splashback, and the hood over the line with its filters and grease tray
  B.box('steel', 8.612, 0.91, 34.45, 0.016, 1.09, 5.2);
  B.box('steel', 9.12, 2.0, 34.55, 1.04, 0.42, 3.6); B.box('steel', 8.95, 2.42, 34.55, 0.5, 1.47, 0.9);
  B.box('black', 9.12, 1.992, 34.55, 0.9, 0.006, 3.44);
  for (let i = 0; i < 6; i++) { B.box('steel_dark', 9.12, 1.984, 33.05 + i * 0.6, 0.62, 0.01, 0.52); for (let k = 0; k < 5; k++) B.box('steel', 9.12, 1.978, 32.87 + i * 0.6 + k * 0.09, 0.58, 0.008, 0.02); }
  // the table down the middle, a shelf under it, and a rack of pans over it
  B.box('steel', 12.2, 0.86, 34.7, 0.9, 0.035, 2.4); B.box('steel', 12.2, 0.22, 34.7, 0.78, 0.02, 2.26);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('steel', 12.2 + sx * 0.39, 0.43, 34.7 + sz * 1.12, 0.02, 0.02, 0.86, 10);
  g.rasterBox(11.75, 33.5, 12.65, 35.9, 0.9, { occ: false });
  B.box('plywood', 12.12, 0.896, 34.1, 0.34, 0.022, 0.48, 0.12); B.box('plastic_beige', 12.35, 0.896, 35.3, 0.3, 0.012, 0.42, -0.2);
  pan(B, 12.1, 0.241, 34.0, 0.2, 0.24, 0.6, 'steel'); pan(B, 12.25, 0.241, 34.7, 0.17, 0.2, 2.1, 'steel'); B.box('plastic_gray', 12.2, 0.241, 35.45, 0.5, 0.16, 0.38, 0.05);
  for (const sx of [-1, 1]) B.cyl('steel', 12.2 + sx * 0.28, 2.12, 34.7, 0.014, 0.014, 2.0, 8, Math.PI / 2);
  for (const sz of [-1, 1]) { B.cyl('steel', 12.2, 2.12, 34.7 + sz * 0.98, 0.014, 0.014, 0.56, 8, 0, 0, Math.PI / 2); for (const sx of [-1, 1]) B.cyl('steel_dark', 12.2 + sx * 0.28, 3.01, 34.7 + sz * 0.98, 0.004, 0.004, 1.78, 6); }
  for (const [sx, dz, pr] of [[-1, -0.75, 0.13], [-1, -0.3, 0.11], [1, -0.55, 0.14], [1, 0.1, 0.1], [-1, 0.45, 0.12], [1, 0.7, 0.13]]) {
    // hung by the handle: the pan's face to the side
    const px = 12.2 + sx * 0.28; B.box('steel_dark', px, 2.02, 34.7 + dz, 0.01, 0.11, 0.012); B.box('steel_dark', px, 1.84, 34.7 + dz, 0.012, 0.2, 0.024); B.cyl('steel_dark', px, 1.84 - pr, 34.7 + dz, pr, pr * 0.9, 0.045, 20, 0, 0, Math.PI / 2);
  }
  // the sinks on the south wall, west of the door: three bowls, a tap, a drying board, a sprayer
  B.push(10.2, 0, 38.08, FN); P.wallReg(B, 'kitchen sinks', 2.0, 0.6, 0.92);
  for (const x of [-0.96, 0.96]) for (const z of [-0.26, 0.26]) B.cyl('steel', x, 0.44, z, 0.02, 0.02, 0.88, 8);
  B.box('steel', 0, 0.3, 0, 1.94, 0.02, 0.54);
  for (let i = 0; i < 3; i++) { const x = -0.63 + i * 0.63; for (const s of [-1, 1]) { B.box('steel', x + s * 0.285, 0.6, 0, 0.015, 0.29, 0.5); B.box('steel', x, 0.6, s * 0.25, 0.57, 0.29, 0.015); } B.box('steel_dark', x, 0.59, 0, 0.57, 0.015, 0.5); B.cyl('black', x, 0.6095, 0, 0.03, 0.03, 0.004, 12); }
  for (const s of [-1, 1]) B.box('steel', 0, 0.88, s * 0.275, 2.0, 0.025, 0.05); for (let i = 0; i < 4; i++) B.box('steel', -0.95 + i * 0.633, 0.88, 0, 0.09, 0.025, 0.5);
  B.box('steel', 0, 0.905, 0.295, 2.0, 0.2, 0.012);
  for (const x of [-0.32, 0.32]) { B.cyl('steel', x, 1.03, 0.25, 0.014, 0.014, 0.26, 8); B.cyl('steel', x, 1.16, 0.12, 0.012, 0.012, 0.28, 8, Math.PI / 2); B.cyl('steel', x, 1.12, -0.02, 0.012, 0.012, 0.08, 8); }
  B.pop(); g.rasterBox(9.2, 37.75, 11.2, 38.4, 0.92, { occ: false });
  // the tall fridges by the cafe door, a wire shelf of stores in the corner past it
  B.push(15.0, 0, 32.7, FW); P.wallReg(B, 'kitchen fridge', 1.4, 0.78, 2.0);
  B.box('steel', 0, 0.1, 0, 1.4, 1.9, 0.76); B.box('steel_dark', 0, 0, 0.02, 1.34, 0.1, 0.66); B.box('steel_dark', 0, 1.86, -0.384, 1.36, 0.11, 0.012);
  for (const s of [-1, 1]) { B.box('steel', s * 0.35, 0.13, -0.39, 0.68, 1.7, 0.03); B.box('steel_dark', s * 0.07, 0.8, -0.425, 0.025, 0.4, 0.03); }
  B.pop(); g.rasterBox(14.6, 32.0, 15.4, 33.4, 2.0);
  B.push(15.13, 0, 36.3, FW); P.wallReg(B, 'store shelf', 1.7, 0.5, 1.9);
  for (const x of [-0.83, 0.83]) for (const z of [-0.22, 0.22]) B.cyl('steel', x, 0.95, z, 0.012, 0.012, 1.9, 8);
  for (const y of [0.15, 0.62, 1.1, 1.58]) { B.box('steel', 0, y, 0.22, 1.66, 0.02, 0.012); B.box('steel', 0, y, -0.22, 1.66, 0.02, 0.012); for (let i = 0; i < 17; i++) B.box('steel', -0.8 + i * 0.1, y + 0.008, 0, 0.006, 0.006, 0.44); }
  for (const [y, list] of [[0.17, [[-0.5, 'cardboard', 0.42, 0.28], [0.12, 'plastic_beige', 0.4, 0.3], [0.58, 'plastic_beige', 0.36, 0.3]]], [0.64, [[-0.55, 'cardboard', 0.34, 0.24], [-0.1, 'cardboard', 0.38, 0.3]]], [1.12, [[0.4, 'cardboard', 0.5, 0.22]]]])
    for (const [x, mt, w, h] of list) B.box(mt, x, y, 0, w, h, 0.34, (r() - 0.5) * 0.12);
  for (let i = 0; i < 9; i++) B.cyl(i % 3 ? 'steel' : 'painted_metal', -0.7 + (i % 5) * 0.16, 1.12 + 0.06, -0.1 + Math.floor(i / 5) * 0.17, 0.05, 0.05, 0.12, 12);
  for (let i = 0; i < 4; i++) B.cyl('plastic_beige', 0.2 + i * 0.16, 0.64 + 0.09, 0.02 * (i % 2), 0.06, 0.06, 0.18, 12);
  B.pop(); g.rasterBox(14.85, 35.45, 15.4, 37.15, 1.9);
  // rubber mats along the line, a drain, a tray and its plates where they were dropped
  for (const z of [33.6, 35.2]) { B.box('mat_rubber', 10.0, 0.001, z, 0.8, 0.012, 1.45); }
  B.box('steel_dark', 10.75, 0.001, 35.0, 0.24, 0.004, 0.24); for (let i = 0; i < 5; i++) B.box('black', 10.67 + i * 0.04, 0.0065, 35.0, 0.012, 0.001, 0.18);
  B.box('plastic_gray', 13.65, 0.003, 35.2, 0.42, 0.018, 0.32, 0.7);
  for (const [x, z, a] of [[13.45, 35.75, 0.2], [13.90, 35.72, 1.4], [13.68, 35.95, 2.6]]) B.add('plate_white', new THREE.CylinderGeometry(0.11, 0.08, 0.012, 12, 1, false, a, 3.6), new THREE.Matrix4().makeTranslation(x, 0.008, z));
  sign(B, 'NOW WASH YOUR HANDS', 10.2, 1.55, 38.398, R180, 0.5, 0.12, { bg: '#e6e2d4', fg: '#27517a', font: 'bold 24px Arial' });
  B.cyl('door_fire', 13.2, 1.1, 31.72, 0.075, 0.075, 0.46, 12); B.cyl('plastic_dark', 13.2, 1.36, 31.72, 0.03, 0.05, 0.08, 8); B.box('steel_dark', 13.2, 1.08, 31.625, 0.1, 0.06, 0.05);
}

// ---------- the staff cafe ----------
function cafe(floor, B, g) {
  const r = mulberry32(77);
  // the counter on the north wall east of the door, cupboards over it, the coffee things on it
  P.counter(B, g, 24.25, 31.92, FS, { w: 4.2 });
  B.box('laminate', 24.25, 1.45, 31.78, 4.2, 0.7, 0.34); for (let i = 1; i < 7; i++) B.box('steel_dark', 22.15 + i * 0.6, 1.45, 31.952, 0.008, 0.7, 0.004);
  B.box('plastic_dark', 22.65, 0.92, 31.95, 0.3, 0.42, 0.34); B.cyl('glass_int', 22.65, 1.02, 32.02, 0.07, 0.07, 0.14, 14);
  for (const [x, z] of [[23.0, 31.9], [23.12, 32.02], [23.15, 31.86]]) mug(B, x, 0.92, z);
  B.box('laminate', 24.15, 0.92, 31.9, 0.2, 0.26, 0.14);
  // the menu board over the counter's end by the door
  const menu = canvasTex(640, 400, (c, w, h) => {
    c.fillStyle = '#1d2320'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d8d2bf'; c.font = 'bold 40px Georgia'; c.textAlign = 'center'; c.fillText('THIS WEEK', w / 2, 58);
    c.fillRect(w / 2 - 110, 74, 220, 2); c.textAlign = 'left'; c.font = '26px Georgia';
    for (const [i, [d, t]] of [['Mon', 'Tomato soup, grilled cheese'], ['Tue', 'Chicken and rice'], ['Wed', 'Chili, cornbread'], ['Thu', 'Pasta bake'], ['Fri', 'Fish']].entries()) { c.fillStyle = '#a49c86'; c.fillText(d, 56, 128 + i * 50); c.fillStyle = '#d8d2bf'; c.fillText(t, 140, 128 + i * 50); }
    const q = mulberry32(5); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${q() < 0.5 ? '200,196,180' : '10,12,10'},${q() * 0.07})`; c.fillRect(q() * w, q() * h, q() * 90, 1 + q() * 3); }
  });
  B.box('desk_dark', 17.6, 1.35, 31.62, 1.36, 0.88, 0.03); B.plane(new THREE.MeshStandardMaterial({ map: menu, roughness: 0.85 }), 17.6, 1.79, 31.637, 1.28, 0.8, 0);
  // three tables, chairs pushed about, one on its back
  for (const [tx, tz, n, s] of [[17.7, 36.0, 3, 5], [20.9, 35.8, 4, 8], [24.0, 34.6, 3, 12]]) {
    roundTable(B, g, tx, tz);
    P.tableChairs(B, g, tx, tz, { n, dist: 0.76, seed: s, start: s * 0.7, mess: 0.6, chair: (B2, g2, x, z, ry) => cafeChair(B2, g2, x, z, ry) });
  }
  B.push(19.1, 0.2115, 33.6, 0.9, -Math.PI / 2); B.box('plastic_dark', 0, -0.03, 0, 0.42, 0.04, 0.42); B.box('plastic_dark', 0, 0.01, 0.2, 0.42, 0.38, 0.03); for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B.box('steel_dark', lx, -0.47, lz, 0.025, 0.44, 0.025); B.pop();
  mug(B, 17.55, 0.7375, 35.85); mug(B, 24.15, 0.7375, 34.4); plates(B, 21.05, 0.7375, 36.0, 2); B.box('plastic_gray', 20.8, 0.7375, 35.6, 0.42, 0.018, 0.3, 0.5); B.box('paper', 23.8, 0.738, 34.75, 0.21, 0.002, 0.297, 0.5);
  // where the trays go back, by the kitchen door
  B.push(16.0, 0, 36.75, FE); P.wallReg(B, 'tray return', 1.1, 0.7, 1.0);
  B.box('laminate', 0, 0, 0, 1.1, 0.98, 0.7); B.box('desk', 0, 0.98, 0, 1.14, 0.03, 0.74); for (const s of [-1, 1]) { B.box('black', s * 0.27, 0.66, -0.352, 0.34, 0.18, 0.006); B.box('steel_dark', s * 0.27, 0.05, -0.352, 0.44, 0.54, 0.008); }
  for (let i = 0; i < 6; i++) B.box('plastic_gray', -0.25 + (i % 2) * 0.006, 1.01 + i * 0.018, 0, 0.42, 0.016, 0.32, (i % 3 - 1) * 0.03);
  plates(B, 0.25, 1.01, 0.05, 5); B.pop(); g.rasterBox(15.6, 36.2, 16.36, 37.3, 1.0);
  P.vending(B, g, 25.98, 37.1, FW);
  floor.fixture({ x: 25.1, y: 1.25, z: 37.0, color: 0xbcd2ff, intensity: 3.0, dist: 5, on: () => G.flag('power'), flicker: 'buzz' });
  P.poster(B, 'smile', 26.398, 1.6, 35.2, 0.5, 0.7, -Math.PI / 2);
  B.box('cork_board', 20.4, 1.05, 38.385, 1.5, 0.9, 0.02); for (let i = 0; i < 6; i++) B.plane('paper', 19.9 + (i % 4) * 0.34, 1.28 + Math.floor(i / 4) * 0.4 + r() * 0.04, 38.373, 0.2, 0.27, Math.PI, 0, (r() - 0.5) * 0.2);
  P.papers(B, 21.8, 37.4, { n: 5, seed: 41, spread: 1.1 }); P.bin(B, g, 26.1, 32.6);
  P.lobbyPot(B, g, 16.0, 32.1, { r0: 0.22, h: 0.42, seed: 61, kind: 'w' });
}

// ---------- the lockers ----------
function lockers(floor, B, g) {
  P.lockers(B, g, 2.3, 35.88, R180, { n: 8 }); P.lockers(B, g, 2.3, 42.12, 0, { n: 8 });
  P.slatBench(B, g, 2.5, 38.9, 0, { w: 2.4, d: 0.4 });
  // pegs on the west wall with two overalls still on them, boots under
  B.box('desk', 0.625, 1.7, 38.5, 0.03, 0.12, 2.2); for (let i = 0; i < 7; i++) B.box('steel', 0.675, 1.74, 37.6 + i * 0.3, 0.08, 0.015, 0.015);
  // work coats hung by the collar: one outline, body and sleeves, a little thickness
  const coat = new THREE.Shape();
  for (const [i, [u, v]] of [[-0.05, 0], [-0.1, -0.05], [-0.2, -0.1], [-0.25, -0.2], [-0.29, -0.66], [-0.21, -0.68], [-0.175, -0.32], [-0.2, -0.98], [-0.02, -1.0], [0, -0.96], [0.02, -1.0], [0.21, -0.97], [0.175, -0.32], [0.215, -0.69], [0.295, -0.66], [0.25, -0.2], [0.2, -0.1], [0.1, -0.05], [0.05, 0]].entries()) i ? coat.lineTo(u, v) : coat.moveTo(u, v);
  const coatG = new THREE.ExtrudeGeometry(coat, { depth: 0.05, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 1 });
  for (const [z, k] of [[37.9, 1], [38.8, 0.94]]) { B.push(0.672, 1.735, z, R90); B.add('uniform', coatG, new THREE.Matrix4().makeScale(k, k, 1)); for (let i = 0; i < 4; i++) B.box('black', 0.012, -0.3 - i * 0.16, 0.077, 0.014, 0.014, 0.004); B.box('steel_dark', 0.1, -0.24, 0.0765, 0.09, 0.006, 0.004); B.pop(); }
  for (const [z, a] of [[37.85, 0.2], [38.02, -0.1]]) { B.box('rubber', 0.86, 0.0, z, 0.28, 0.08, 0.1, a); B.box('rubber', 0.78, 0.08, z, 0.11, 0.16, 0.1, a); }
  B.box('uniform', 3.2, 0.448, 38.92, 0.44, 0.05, 0.3, 0.2);
  P.papers(B, 3.0, 39.4, { n: 3, seed: 12, spread: 0.7 }); P.bin(B, g, 5.1, 38.2);
  P.poster(B, 'safety', 4.98 + 0.418, 1.55, 36.9, 0.45, 0.6, -Math.PI / 2);
}

// ---------- the halls ----------
function halls(floor, B, g) {
  // the fire alarm's panel, across from the kitchen door
  P.wallPanel(B, 12.5, 1.1, 28.72, Math.PI, { w: 0.8, h: 1.0, mat: 'door_fire' });
  sign(B, 'FIRE ALARM CONTROL', 12.5, 2.25, 28.62, 0, 0.6, 0.1, { bg: '#5a1510', fg: '#eee' });
  for (let i = 0; i < 6; i++) B.box(i === 2 ? 'led_amber' : 'plastic_dark', 12.2 + i * 0.12, 1.7, 28.726, 0.04, 0.04, 0.01);
  // the time clock and its rack of cards, by the lockers
  B.box('plastic_gray', 5.66, 1.25, 37.0, 0.12, 0.32, 0.26); B.box('screen_off', 5.722, 1.43, 37.0, 0.006, 0.08, 0.18); B.box('black', 5.722, 1.3, 37.0, 0.006, 0.012, 0.14);
  B.box('painted_metal', 5.62, 1.05, 37.7, 0.03, 0.8, 0.56); for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { B.box('steel_dark', 5.645, 1.09 + j * 0.125, 37.505 + i * 0.13, 0.02, 0.05, 0.11); if ((i * 5 + j * 3) % 7 > 2) B.box('plastic_beige', 5.65, 1.1 + j * 0.125, 37.505 + i * 0.13, 0.004, 0.09, 0.085); }
  // stores along the halls, out of the way of the doors
  const cart = (x, z, ry) => { B.push(x, 0, z, ry); B.box('plastic_gray', 0, 0.12, 0, 0.62, 0.82, 0.58); B.box('plastic_dark', 0, 0.94, 0, 0.66, 0.05, 0.64); for (const s of [-1, 1]) B.cyl('rubber', s * 0.27, 0.1, 0.27, 0.1, 0.1, 0.06, 14, 0, 0, Math.PI / 2); for (const s of [-1, 1]) B.box('plastic_gray', s * 0.27, 0, -0.24, 0.05, 0.12, 0.05); B.cyl('plastic_dark', 0, 0.93, 0.35, 0.016, 0.016, 0.5, 8, 0, 0, Math.PI / 2); B.pop(); g.rasterBox(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 1.0); };
  cart(20.2, 42.0, 0.04); cart(21.05, 42.0, -0.03); cart(6.05, 41.95, 0.02);
  P.boxes(B, g, 26.2, 41.95, { n: 5, seed: 22, spread: 0.9 });
  P.boxes(B, g, 14.4, 41.95, { n: 4, seed: 27, spread: 0.8 });
  P.boxes(B, g, 29.75, 34.7, { n: 4, seed: 24, spread: 0.4 });
  // a stack of cafe chairs, a mop and bucket by the kitchen's back door
  B.push(9.4, 0, 42.05, 0.06); for (let k = 0; k < 5; k++) { const y = k * 0.075; B.box('plastic_dark', 0, 0.44 + y, 0, 0.42, 0.03, 0.42); B.box('plastic_dark', 0, 0.47 + y, 0.2, 0.42, 0.36, 0.022, 0, -0.08); } for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) B.box('steel_dark', lx, 0, lz, 0.03, 0.78, 0.025); B.pop(); g.rasterBox(9.15, 41.8, 9.65, 42.3, 1.1);
  P.bucket(B, g, 10.6, 38.95); B.push(10.72, 0.05, 38.86, 0, -0.13); B.cyl('desk', 0, 0.75, 0, 0.012, 0.012, 1.4, 8); B.cyl('plastic_beige', 0, 0.06, 0, 0.05, 0.07, 0.12, 10); B.pop();
  P.papers(B, 8.4, 40.2, { n: 4, seed: 55, spread: 1.2 }); P.papers(B, 21.5, 29.9, { n: 4, seed: 56, spread: 1.4 });
  P.extinguisher(B, 26.71, 0.95, 33.4, [-1, 0]);
  // pipes and a cable tray along the back hall's ceiling
  B.pipe('painted_metal', [5.5, 3.6, 42.2], [29.5, 3.6, 42.2], 0.06, 10); B.pipe('steel_dark', [5.5, 3.66, 42.0], [29.5, 3.66, 42.0], 0.035, 8);
  for (let x = 8; x < 28.5; x += 3) { B.box('steel_dark', x, 3.52, 42.1, 0.03, 0.02, 0.36); for (const s of [-1, 1]) B.box('steel_dark', x, 3.53, 42.1 + s * 0.165, 0.02, 0.37, 0.012); }
}

// ---------- the way out to the dock ----------
// A steel exit door in the end wall of the back hall. It opens outward for deliveries leaving, never from outside,
// and it's one of the building's openings, so the lockdown's shutter covers it like the rest (add, in buildShutters)
function backDoor(floor, B, g) {
  const x = 29.4, z = BACK_DOOR;
  for (const s of [-1, 1]) B.box('steel_dark', x - 0.03, 0, z + s * 0.56, 0.06, 2.18, 0.08);
  B.box('steel_dark', x - 0.03, 2.1, z, 0.06, 0.08, 1.2);
  B.box('door_steel', x - 0.015, 0, z, 0.03, 2.1, 1.04);
  B.box('steel', x - 0.07, 0.98, z, 0.04, 0.05, 0.8); for (const s of [-1, 1]) B.box('steel', x - 0.045, 0.97, z + s * 0.38, 0.03, 0.07, 0.04);
  for (const s of [-1, 1]) B.box('steel_dark', x - 0.11, 0, z + s * 0.65, 0.06, 2.3, 0.05);
  B.box('steel_dark', x - 0.11, 2.3, z, 0.2, 0.2, 1.36); // the shutter's housing
  P.exitSign(B, x - 0.025, 2.72, z, Math.PI / 2); exitFixture(floor, x - 0.4, 2.6, z);
  const at = { x: x - 0.12, y: 1.05, z };
  floor.interact({ pos: new THREE.Vector3(at.x, at.y, at.z), radius: 0.4, reach: 1.6, use() { G.audio.play('rattle', { pos: at, vol: 0.7 }); G.noise(at.x, 0, at.z, 8, 'rattle'); } });
}

// ---------- the front of the lobby: two walls across the long view ----------
function displays(floor, B) {
  // west, facing the front doors: the building, drawn floor by floor. Its other side: prints over the couches
  const el = canvasTex(1024, 640, (c, w, h) => {
    c.fillStyle = '#d8d1be'; c.fillRect(0, 0, w, h);
    const q = mulberry32(44); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(90,74,48,${q() * 0.05})`; c.fillRect(q() * w, q() * h, 20 + q() * 160, 1 + q() * 4); }
    c.strokeStyle = '#2f3a40'; c.fillStyle = '#2f3a40'; c.lineWidth = 2;
    const bx = 610, bw = 250, by = 70, bh = 480, n = 20; c.strokeRect(bx, by, bw, bh);
    c.lineWidth = 1; for (let k = 1; k < n; k++) { c.beginPath(); c.moveTo(bx, by + k * bh / n); c.lineTo(bx + bw, by + k * bh / n); c.stroke(); }
    for (let k = 1; k < 8; k++) { c.beginPath(); c.moveTo(bx + k * bw / 8, by); c.lineTo(bx + k * bw / 8, by + bh); c.stroke(); }
    c.lineWidth = 3; c.beginPath(); c.moveTo(540, by + bh); c.lineTo(960, by + bh); c.stroke(); c.lineWidth = 1.5;
    for (const [tx, tr] of [[565, 22], [905, 28], [940, 18]]) { c.beginPath(); c.moveTo(tx, by + bh); c.lineTo(tx, by + bh - tr * 2); c.stroke(); c.beginPath(); c.arc(tx, by + bh - tr * 2.6, tr, 0, 7); c.stroke(); }
    c.font = '300 74px Helvetica Neue, Arial'; c.fillText('4400', 64, 150); c.fillText('CAPSTAN', 64, 226); c.fillRect(66, 252, 120, 3);
    c.font = '24px Helvetica Neue, Arial'; ['Home of Haverly Mutual.', FLOORS_WORD + ' floors, one family.'].forEach((s, i) => c.fillText(s, 66, 304 + i * 36));
  });
  B.box('desk_dark', 9.62, 1.02, 5.5, 0.04, 1.76, 2.8); B.plane(new THREE.MeshStandardMaterial({ map: el, color: 0x7d7a72, roughness: 0.9 }), 9.642, 1.9, 5.5, 2.72, 1.68, R90);
  for (const [z, k] of [[4.3, 'art1'], [5.5, 'art2'], [6.7, 'art3']]) P.frame(B, 9.385, 1.75, z, R90, 0.62, 0.86, k);
  // east, facing the front doors: what the company says it stands for. Its other side, over the couch: prints
  const val = canvasTex(1024, 640, (c, w, h) => {
    c.fillStyle = '#27333a'; c.fillRect(0, 0, w, h);
    const q = mulberry32(45); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${q() < 0.5 ? '255,255,255' : '0,0,0'},${q() * 0.03})`; c.fillRect(q() * w, q() * h, 20 + q() * 200, 1 + q() * 4); }
    c.fillStyle = '#e0d9c6'; c.textAlign = 'center'; c.font = '300 88px Helvetica Neue, Arial'; ['WE CARE.', 'WE LISTEN.', 'WE COVER YOU.'].forEach((s, i) => c.fillText(s, w / 2, 190 + i * 130));
    c.fillStyle = '#a49c86'; c.fillRect(w / 2 - 70, 520, 140, 3); c.font = '26px Helvetica Neue, Arial'; c.fillText('HAVERLY MUTUAL', w / 2, 572);
  });
  B.box('desk_dark', 37.38, 1.02, 4.0, 0.04, 1.76, 2.8); B.plane(new THREE.MeshStandardMaterial({ map: val, roughness: 0.7 }), 37.358, 1.9, 4.0, 2.72, 1.68, -R90);
  for (const [z, k] of [[3.1, 'art2'], [4.0, 'art1'], [4.9, 'art3']]) P.frame(B, 37.615, 1.75, z, -R90, 0.5, 0.7, k);
}

export function dressWing(floor, B, g) {
  // the tower's back wall stands over the middle of the wing: a deep concrete beam carries it, wall to wall, in place of
  // the columns it has on the other floors
  for (const [x0, x1] of [[4.6, 8.4], [8.6, 15.4], [15.6, 26.4], [26.6, 29.4]]) B.box('wall_conc', (x0 + x1) / 2, g.ceil - 0.42, 35.5, x1 - x0 + 0.02, 0.43, 0.5);
  floor.beamOver = [5, 29]; // (the structure check: no columns wanted at z 35 between these)
  kitchen(floor, B, g); cafe(floor, B, g); lockers(floor, B, g); halls(floor, B, g); backDoor(floor, B, g); displays(floor, B);
  // ceiling lights over the wing: dead ones (the ones with power are in the lobby's own list)
  for (const [x, z] of [[9.5, 30.0], [15.5, 30.0], [25.5, 30.0], [7.0, 37.5], [27.95, 36.5], [2.5, 38.5], [13.5, 40.5], [19.5, 40.5], [25.5, 40.5], [18.5, 34.6], [10.4, 36.3], [13.0, 33.0]]) P.troffer(B, x, g.ceil, z);
  emergency(floor, B, 8.2, 2.5, 34.0, FW, { dist: 7, intensity: 1.2 });
}
export const WING_LIGHTS = [[21.5, 30.0], [12.6, 34.9], [22.4, 34.6], [22.5, 40.5], [8.5, 40.5], [7.0, 33.0]];
