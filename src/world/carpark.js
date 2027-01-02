// The parking lot, west of the tower: the building's only parking, so it's laid out like a working one. You turn left
// off the front drive into either of two lanes; the lanes run the length of the lot between rows of spaces and join
// across the back, so a car can go up one and down the other. Four rows, A nearest the building to D by the fence, with a
// planted island down the middle that carries the lights. The four accessible spaces are in row A, straight across from the
// plaza, two to a hatched aisle with a ramp up through the curb; the walk from the far rows crosses to one of those ramps.
// Spaces are 2.7 m by 5.5 m and the lanes 7.3 m, the usual sizes. Asphalt is at -0.15, everything raised at 0.
import * as THREE from 'three';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import * as P from './props.js';

export const LOT_W = -44, LOT_E = -4;           // the lot, curb to curb
const Z0 = -14, N = 17, PITCH = 2.7, Z1 = Z0 + N * PITCH, DEEP = 5.5; // the rows' spaces, from the front to the back
const FRONT = -17, BACK = 34.9;                 // the islands that close off the rows' ends run out to here
const A = [-9.5, -4], B_ = [-22.3, -16.8], MID = [-25.7, -22.3], C = [-31.2, -25.7], D = [-44, -38.5];
const ACC = [[-14, -11.3], [-8.9, -6.2], [-6.2, -3.5], [-1.1, 1.6]]; // the accessible spaces, along z
const AISLES = [[-11.3, -8.9], [-3.5, -1.1]];   // the hatched aisles between them
const A1 = 1.6, NA = 11, A2 = A1 + NA * PITCH;  // the rest of row A
const WALK = [-3.2, -0.5];                      // the way across for people: rows B and C leave one space out for it
// the ramps up to the plaza, each in the middle of a hatched aisle
export const RAMP_X = [-4, -2.2];
export const RAMPS = AISLES.map(([a, b]) => [(a + b) / 2 - 0.75, (a + b) / 2 + 0.75]);
// raised ground in the lot: grass and dirt behind a curb
export const ISLANDS = [
  [A[0], FRONT, A[1], Z0], [A[0], A2, A[1], BACK],
  [B_[0], FRONT, B_[1], Z0], [B_[0], Z1, B_[1], BACK], [C[0], FRONT, C[1], Z0], [C[0], Z1, C[1], BACK],
  [MID[0], FRONT, MID[1], WALK[0]], [MID[0], WALK[1], MID[1], BACK],
  [D[0], FRONT, D[1], Z0], [D[0], Z1, D[1], BACK],
];
const inR = (R, x, z) => x >= R[0] && x <= R[2] && z >= R[1] && z <= R[3];
export const onIsland = (x, z) => x < LOT_E && ISLANDS.some((R) => inR(R, x, z));
export const onRampUp = (x, z) => x > RAMP_X[0] && x < RAMP_X[1] && RAMPS.some(([a, b]) => z > a && z < b);
export const rampY = (x) => -0.15 * (RAMP_X[1] - x) / (RAMP_X[1] - RAMP_X[0]);

defineMat('paint_blue', () => new THREE.MeshStandardMaterial({ color: 0x1c3f78, roughness: 0.75 }));
defineMat('tactile', () => {
  const t = canvasTex(64, 64, (c, w) => { c.fillStyle = '#8f7420'; c.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 16 + 8, y = j * 16 + 8; c.fillStyle = 'rgba(40,30,6,.55)'; c.beginPath(); c.arc(x + 1, y + 1.5, 5, 0, 7); c.fill(); c.fillStyle = '#a88a2c'; c.beginPath(); c.arc(x, y, 4.4, 0, 7); c.fill(); } }, { wrap: true });
  t.repeat.set(2, 6); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
});
// the wheelchair symbol, white on blue
const access = (c, x, y, s, bg) => {
  if (bg) { c.fillStyle = bg; c.fillRect(x, y, s, s); }
  const X = (v) => x + v * s, Y = (v) => y + v * s;
  c.strokeStyle = c.fillStyle = '#d8dad6'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = s * 0.075;
  c.beginPath(); c.arc(X(0.42), Y(0.17), s * 0.065, 0, 7); c.fill();
  c.beginPath(); c.moveTo(X(0.42), Y(0.3)); c.lineTo(X(0.44), Y(0.55)); c.lineTo(X(0.65), Y(0.55)); c.lineTo(X(0.75), Y(0.82)); c.lineTo(X(0.83), Y(0.79)); c.stroke();
  c.beginPath(); c.moveTo(X(0.43), Y(0.41)); c.lineTo(X(0.62), Y(0.41)); c.stroke();
  c.beginPath(); c.arc(X(0.44), Y(0.64), s * 0.225, -2.2, 0.9, true); c.stroke();
};

// a steel post with a board on it, facing ry (0: toward +z)
function post(ext, B, x, z, ry, mat, w, h, y = 1.55, gy = 0) {
  B.push(x, gy, z, ry);
  B.box('lamp_pole', 0, -0.05, -0.035, 0.05, y + h / 2 + 0.05, 0.05);
  B.box('plastic_gray', 0, y - h / 2, 0, w, h, 0.012); B.plane(mat, 0, y, 0.0062, w - 0.012, h - 0.012, 0);
  B.pop();
  ext.circles.push({ x, z, r: 0.07 });
}

export function buildLot(ext, B) {
  const Y = -0.149, lines = ext.stallLines = []; // ([x0, z0, x1, z1]: the parking check reads these)
  const line = (x0, x1, z) => { B.box('paint_line', (x0 + x1) / 2, Y, z, x1 - x0, 0.002, 0.1); lines.push([x0, z - 0.05, x1, z + 0.05]); };
  // -------- paint --------
  for (const [x0, x1] of [B_, C, D]) for (let i = 0; i <= N; i++) line(x0, x1, Z0 + i * PITCH);
  for (const z of new Set([...ACC.flat()])) line(A[0], A[1], z);
  for (let i = 1; i <= NA; i++) line(A[0], A[1], A1 + i * PITCH);
  // hatching: diagonal bars across a strip, cut off at its edges
  const hatch = (x0, x1, z0, z1, mat = 'paint_line', step = 0.9) => {
    const w = z1 - z0;
    for (let x = x0 - w + step; x < x1; x += step) {
      const a = Math.max(x, x0), b = Math.min(x + w, x1); if (b - a < 0.25) continue; // the bar runs from (a, z0 + a - x) to (b, z0 + b - x)
      B.box(mat, (a + b) / 2, Y, z0 + (a + b) / 2 - x, (b - a - 0.08) * Math.SQRT2, 0.002, 0.1, -Math.PI / 4);
    }
  };
  for (const [a, b] of AISLES) hatch(A[0], A[1], a + 0.05, b - 0.05);
  hatch(C[0], C[1], WALK[0] + 0.05, WALK[1] - 0.05); hatch(B_[0], B_[1], WALK[0] + 0.05, WALK[1] - 0.05);
  // the crossings over both lanes: bars along the way the cars go
  for (const [x0, x1] of [[D[1], C[0]], [B_[1], A[0]]]) for (let x = x0 + 0.55; x < x1 - 0.2; x += 1.03) B.box('paint_line', x, Y, -2.1, 0.5, 0.002, 2.1);
  // each lane: a line down the middle, a stop bar where it meets the drive
  for (const [x0, x1] of [[D[1], C[0]], [B_[1], A[0]]]) {
    const c = (x0 + x1) / 2;
    for (const [a, b] of [[-15.5, -4.4], [0.4, BACK]]) B.box('paint_yellow', c, Y, (a + b) / 2, 0.1, 0.002, b - a);
    B.box('paint_line', (x0 + c) / 2, Y, -16.6, (x1 - x0) / 2 - 0.5, 0.002, 0.4); // (leaving, you keep to the right: the west half, facing the drive)
  }
  // the symbol on the ground in each accessible space, right way up from the lane
  const sym = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w) => access(c, 0, 0, w, '#1c3f78')), roughness: 0.75 });
  for (const [a, b] of ACC) { B.push(-7.4, Y + 0.0005, (a + b) / 2, -Math.PI / 2); B.plane(sym, 0, 0, 0, 1.3, 1.3, 0, -Math.PI / 2); B.pop(); }
  // -------- the islands --------
  const curb = (x0, z0, x1, z1) => B.box('curb', (x0 + x1) / 2, -0.17, (z0 + z1) / 2, x1 - x0, 0.176, z1 - z0);
  const T = 0.14; // the curb's own width, inside the island's edge
  // the middle one and the ends of rows B and C are one shape, in two halves either side of the way across
  for (const [z0, z1, s] of [[FRONT, WALK[0], 1], [WALK[1], BACK, -1]]) {
    const cap0 = s > 0 ? FRONT : Z1, cap1 = s > 0 ? Z0 : BACK;
    curb(MID[0], s > 0 ? Z0 : z0, MID[0] + T, s > 0 ? z1 : Z1); curb(MID[1] - T, s > 0 ? Z0 : z0, MID[1], s > 0 ? z1 : Z1); // along the spaces' heads
    curb(MID[0] + T, s > 0 ? z1 - T : z0, MID[1] - T, s > 0 ? z1 : z0 + T); // beside the way across
    curb(C[0], cap0, C[0] + T, cap1); curb(B_[1] - T, cap0, B_[1], cap1);
    const o = s > 0 ? FRONT : BACK - T; curb(C[0] + T, o, B_[1] - T, o + T);
    const i = s > 0 ? Z0 - T : Z1; curb(C[0] + T, i, MID[0], i + T); curb(MID[1], i, B_[1] - T, i + T);
  }
  for (const [[x0, x1], z0, z1] of [[A, FRONT, Z0], [A, A2, BACK], [D, FRONT, Z0], [D, Z1, BACK]]) {
    curb(x0, z0, x1, z0 + T); curb(x0, z1 - T, x1, z1);
    if (x0 === A[0]) curb(x0, z0 + T, x0 + T, z1 - T); else curb(x1 - T, z0 + T, x1, z1 - T); // (their other side is the lot's own curb)
  }

  // -------- the ramps up to the plaza --------
  const run = RAMP_X[1] - RAMP_X[0], ang = Math.atan2(0.15, run);
  for (const [a, b] of RAMPS) {
    B.push((RAMP_X[0] + RAMP_X[1]) / 2, -0.075, (a + b) / 2, 0, 0, ang);
    B.box('sidewalk', 0, -0.1, 0, Math.hypot(run, 0.15), 0.1015, b - a - 0.02);
    B.box('tactile', -run / 2 + 0.42, 0.001, 0, 0.6, 0.004, b - a - 0.1);
    B.pop();
    for (const z of [a - 0.05, b + 0.05]) curb(RAMP_X[0], z - 0.05, RAMP_X[1], z + 0.05); // the curb turned back up either side
  }
  // -------- signs --------
  const board = (lines2, w, h, o = {}) => new THREE.MeshStandardMaterial({ map: label('', { w, h, bg: '#1f2a33', fg: '#d9dad2', lines: lines2, font: 'bold 44px Arial', grime: 0.25, ...o }), roughness: 0.6 });
  // from the drive: where to go in
  {
    const x = -6.75, z = -15.7, m = board(['HAVERLY MUTUAL', 'PARKING', 'STAFF  ·  VISITORS'], 640, 320, { font: 'bold 52px Arial', border: '#8f8a72' });
    B.push(x, 0, z, Math.PI * 0.78);
    for (const s of [-1, 1]) B.box('lamp_pole', s * 0.8, -0.05, -0.06, 0.08, 2.0, 0.08);
    B.box('plastic_gray', 0, 0.95, 0, 2.0, 1.0, 0.04); B.plane(m, 0, 1.45, 0.021, 1.96, 0.96, 0); B.pop();
    ext.box(x - 0.85, z - 0.7, x + 0.85, z + 0.7, 1.95).see = true;
  }
  const accSign = new THREE.MeshStandardMaterial({ map: canvasTex(256, 384, (c, w, h) => { c.fillStyle = '#1c3f78'; c.fillRect(0, 0, w, h); access(c, 28, 78, 200); c.fillStyle = '#d8dad6'; c.font = 'bold 34px Arial'; c.textAlign = 'center'; c.fillText('RESERVED', w / 2, 52); c.fillText('PARKING', w / 2, 336); }), roughness: 0.6 });
  for (const [a, b] of ACC) post(ext, B, -3.55, (a + b) / 2, -Math.PI / 2, accSign, 0.32, 0.48, 1.6);
  const vis = board(['VISITOR', 'PARKING'], 256, 192);
  for (let i = 0; i < 3; i++) post(ext, B, -3.55, A1 + (i + 0.5) * PITCH, -Math.PI / 2, vis, 0.4, 0.3, 1.5);
  const stop = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w) => { c.fillStyle = '#7e1712'; c.fillRect(0, 0, w, w); c.strokeStyle = '#d8d4c8'; c.lineWidth = 9; c.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; c.lineTo(w / 2 + Math.cos(a) * 122, w / 2 + Math.sin(a) * 122); } c.closePath(); c.stroke(); c.fillStyle = '#d8d4c8'; c.font = 'bold 84px Arial'; c.textAlign = 'center'; c.fillText('STOP', w / 2, 158); }), roughness: 0.55 });
  for (const x of [D[1] - 0.6, B_[1] - 0.6]) { // on the end of the row to the right of the lane, facing the cars leaving
    B.push(x, 0, -16.2, 0);
    B.box('lamp_pole', 0, -0.05, -0.04, 0.05, 2.4, 0.05);
    B.geo(stop, new THREE.CircleGeometry(0.33, 8, Math.PI / 8), 0, 2.05, 0.006); B.geo('steel', new THREE.CircleGeometry(0.33, 8, Math.PI / 8), 0, 2.05, -0.002, Math.PI);
    B.pop(); ext.circles.push({ x, z: -16.2, r: 0.07 });
  }
  // -------- lights: three twin-headed poles down the middle island, with the rows' letters on them --------
  const row = board(['C      B'], 256, 96, { font: 'bold 64px Arial' });
  for (const [z, lit] of [[-9, [1, 'buzz']], [9, [-1, 'steady']], [25, [1, 'slowpulse']]]) {
    const x = (MID[0] + MID[1]) / 2;
    B.cyl('ce_conc', x, 0.22, z, 0.24, 0.24, 0.5, 16); B.cyl('lamp_pole', x, 3.95, z, 0.07, 0.11, 7, 8);
    B.box('lamp_pole', x, 7.3, z, 3.0, 0.12, 0.12);
    for (const s of [-1, 1]) {
      const on = lit[0] === s;
      B.box('lamp_pole', x + s * 1.55, 7.2, z, 0.6, 0.12, 0.35); B.box(on ? M('em_sodium') : M('plastic_gray'), x + s * 1.55, 7.19, z, 0.5, 0.01, 0.3);
      if (on) ext.lampHeads.push([x + s * 1.55, 7.19, z]);
      if (on) ext.fx({ x: x + s * 1.55, y: 6.7, z, color: 0xffbe85, intensity: 52, dist: 17, flicker: lit[1], on: true });
    }
    for (const ry of [0, Math.PI]) { B.push(x, 2.3, z, ry); B.box('plastic_gray', 0, -0.1, 0.105, 0.52, 0.2, 0.012); B.plane(ry ? board(['B      C'], 256, 96, { font: 'bold 64px Arial' }) : row, 0, 0, 0.112, 0.5, 0.185, 0); B.pop(); }
    ext.circles.push({ x, z, r: 0.26 });
  }
  // -------- the cars still here --------
  const E = -Math.PI / 2, W = Math.PI / 2;
  B.push(0, -0.15, 0);
  for (const [r, z, yaw, o] of [
    [A, A1 + 3.5 * PITCH, E, { paint: 'car_paint3' }], [A, A1 + 4.5 * PITCH, W + 0.02, {}],
    [B_, Z0 + 9.5 * PITCH, W, { paint: 'car_paint2', kind: 'suv' }], [C, Z0 + 13.5 * PITCH, E - 0.03, { paint: 'car_paint3', kind: 'suv' }], [D, Z0 + 6.5 * PITCH, W, { paint: 'car_paint2' }],
  ]) { const x = (r[0] + r[1]) / 2 + 0.05; P.car(B, null, x, z, yaw, o); ext.box(x - 2.35, z - 0.95, x + 2.35, z + 0.95, 1.4); }
  B.pop();
}

// weeds and grass on the islands, thin: nobody waters them
export const islandRects = () => ISLANDS.map(([x0, z0, x1, z1]) => [x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.2]);
