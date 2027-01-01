// The service entrance, at the tower's north-east corner: the way in for deliveries and maintenance, and yours. The service drive
// widens here into a yard, straight off the front drive, so a van can pull in and roll on down the ramp to the shutter
// in the basement wall (vans only: trucks go on round to the dock at the back). It's the best lit thing on the site: a frame over the ramp's mouth with a lit sign and the
// headroom bar hanging from it, floodlights on the frame, a street light at the corner where you turn in.
// People come along the plaza and cross at the painted walk, which goes on down the ramp's tower side.
import * as THREE from 'three';
import { defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { RAMP } from './ramp.js';
import { mulberry32 } from '../util.js';

export const YARD_W = 48.9;                       // the yard's edge against the plaza and the side door's walk
const { x0: X0, x1: X1, z0: Z0, z1: Z1, top: TOP, bot: BOT } = RAMP;

defineMat('em_service', () => {
  const t = canvasTex(1024, 192, (c, w, h) => {
    c.fillStyle = '#e9e2c8'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b2a3a'; c.fillRect(10, 10, w - 20, h - 20); c.fillStyle = '#f1ecd8'; c.textAlign = 'center';
    c.font = 'bold 84px Arial'; c.fillText('SERVICE ENTRANCE', w / 2, 98); c.font = 'bold 40px Arial'; c.fillText('VANS ONLY  ·  TRUCKS USE REAR DOCK', w / 2, 156);
  });
  return new THREE.MeshStandardMaterial({ map: t, color: 0x555555, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.1, roughness: 0.5 });
});
defineMat('em_flood', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff0d2, emissiveIntensity: 2.2, roughness: 0.3 }));
defineMat('hazard', () => { const t = canvasTex(128, 32, (c, w, h) => { c.fillStyle = '#b8901c'; c.fillRect(0, 0, w, h); c.fillStyle = '#15130f'; for (let k = -1; k < 5; k++) { c.beginPath(); c.moveTo(k * 32, h); c.lineTo(k * 32 + 16, h); c.lineTo(k * 32 + 48, 0); c.lineTo(k * 32 + 32, 0); c.fill(); } }, { wrap: true }); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); });

// painted steel that's stood out in the weather: the paint chalked and streaked, rust coming through at the edges
defineMat('glass_dusty', () => new THREE.MeshStandardMaterial({ color: 0x4a4c46, roughness: 0.45, metalness: 0 })); // a lamp's jar gone grey with dust
defineMat('steel_weathered', () => {
  const t = canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(77); c.fillStyle = '#4b504e'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '20,22,20' : '150,152,140'},${0.02 + r() * 0.05})`; c.beginPath(); c.ellipse(r() * w, r() * h, 6 + r() * 30, 4 + r() * 16, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 90, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(92,52,26,${0.1 + r() * 0.3})`); g.addColorStop(1, 'rgba(92,52,26,0)'); c.fillStyle = g; c.fillRect(x, y, 1 + r() * 4, l); }
    // rust: creeping in from the edges, and a few spots of bubbled paint in clusters
    for (let i = 0; i < 260; i++) { const a = Math.pow(r(), 2.5) * 9, k = r() * 4 | 0, q = r() * 256; c.fillStyle = `rgba(${70 + r() * 30 | 0},${40 + r() * 14 | 0},24,${0.2 + r() * 0.35})`; c.beginPath(); c.ellipse(k < 2 ? q : k < 3 ? a : w - a, k < 1 ? a : k < 2 ? h - a : q, 1 + r() * 4, 1 + r() * 3, r() * 3, 0, 7); c.fill(); }
    for (let n = 0; n < 5; n++) { const x = r() * w, y = r() * h; for (let i = 0; i < 30; i++) { const d = Math.pow(r(), 2) * 26, t = r() * 7; c.fillStyle = `rgba(74,46,28,${0.06 + r() * 0.16})`; c.beginPath(); c.ellipse(x + Math.cos(t) * d, y + Math.sin(t) * d, 0.5 + r() * 3.5, 0.5 + r() * 2, r() * 3, 0, 7); c.fill(); } }
  }, { wrap: true });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.78, metalness: 0.25 });
});

// A small steel canopy over a door, on the wall at (x, z) facing ry, w wide and d deep, its back edge at height y: an angle bolted to
// the wall, two arms and a front rail, ribbed sheet laid on them with a fall to a gutter, flashing where it meets the wall, two tie rods
// back up to it, and the light under it, dead for years
export function canopy(B, x, y, z, ry, { w = 1.7, d = 1.25, rod = 0.72 } = {}) {
  const S = 'steel_weathered', tilt = 0.055, e = d - 0.03, drop = Math.sin(tilt) * d;
  B.push(x, y, z, ry);
  B.box(S, 0, -0.13, 0.025, w + 0.02, 0.13, 0.05);                                  // the angle on the wall
  for (const s of [-0.42, -0.14, 0.14, 0.42]) B.cyl('steel', s * w, -0.07, 0.056, 0.014, 0.014, 0.014, 6, Math.PI / 2);
  B.push(0, 0, 0.0, 0, tilt);
  for (const s of [-1, 1]) B.box(S, s * (w / 2 - 0.02), -0.11, d / 2 + 0.02, 0.04, 0.11, d - 0.04);          // arms
  B.box(S, 0, -0.11, e, w - 0.082, 0.11, 0.04); B.box(S, 0, -0.07, d * 0.5, w - 0.082, 0.05, 0.03);          // front rail, and a purlin half way
  B.box(S, 0, 0.001, d / 2 + 0.03, w + 0.04, 0.008, d + 0.02);                                               // the sheet
  for (let i = 0, n = Math.round(w / 0.19); i <= n; i++) B.box(S, -w / 2 + (i * w) / n, 0.009, d / 2 + 0.05, 0.022, 0.022, d - 0.04); // its ribs
  // the gutter along the front, a spout out of one end
  B.box(S, 0, -0.085, d + 0.075, w + 0.06, 0.006, 0.09); B.box(S, 0, -0.085, d + 0.12, w + 0.06, 0.082, 0.006); B.box(S, 0, -0.085, d + 0.03, w + 0.06, 0.07, 0.006);
  for (const s of [-1, 1]) B.box(S, s * (w / 2 + 0.028), -0.085, d + 0.075, 0.005, 0.08, 0.09);
  B.cyl('rust', w / 2 - 0.1, -0.13, d + 0.075, 0.022, 0.02, 0.1, 10);
  // the light: a round base on the purlin, a glass jar in a wire guard
  B.cyl(S, 0, -0.085, d * 0.5, 0.075, 0.075, 0.03, 16); B.cyl('steel_dark', 0, -0.115, d * 0.5, 0.05, 0.06, 0.03, 16);
  B.cyl('glass_dusty', 0, -0.175, d * 0.5, 0.045, 0.036, 0.09, 14);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5, cx = Math.cos(a), cz = Math.sin(a); B.pipe('rust', [cx * 0.06, -0.12, d * 0.5 + cz * 0.06], [cx * 0.05, -0.225, d * 0.5 + cz * 0.05], 0.0028, 5); B.pipe('rust', [cx * 0.05, -0.225, d * 0.5 + cz * 0.05], [0, -0.238, d * 0.5], 0.0028, 5); }
  B.pop();
  // flashing: a strip on the wall, and one lying out over the sheet
  B.box(S, 0, 0.0, 0.006, w + 0.08, 0.13, 0.012); B.box(S, 0, 0.028, 0.06, w + 0.08, 0.006, 0.13, 0, 0.32); B.box('black', 0, 0.13, 0.005, w + 0.08, 0.008, 0.01);
  // tie rods: a plate on the wall, a lug on the front corner, the rod between with its turnbuckle
  for (const s of [-1, 1]) {
    const sx = s * (w / 2 - 0.1), a = [sx, rod, 0.035], b = [sx, -drop + 0.04, d - 0.08], at = (t) => a.map((v, i) => v + (b[i] - v) * t);
    B.box(S, sx, rod - 0.08, 0.006, 0.11, 0.16, 0.012); for (const q of [-0.055, 0.055]) B.cyl('steel', sx, rod + q, 0.016, 0.011, 0.011, 0.012, 6, Math.PI / 2);
    B.box(S, sx, rod - 0.03, 0.03, 0.012, 0.06, 0.05); B.box(S, sx, -drop + 0.005, d - 0.08, 0.012, 0.06, 0.07);
    B.pipe('steel', a, b, 0.008, 8); B.pipe('steel_dark', at(0.62), at(0.74), 0.016, 8);
  }
  B.pop();
}

export function buildService(ext, B) {
  const Y = -0.149, cx = (X0 + X1) / 2;
  // -------- the ramp: from the yard, level with it, down to the apron --------
  const run = Z1 - Z0, ang = Math.atan2(TOP - BOT, run);
  B.box('fl_conc_wet', 51, (TOP + BOT) / 2 - 0.12, (Z0 + Z1) / 2, 4, 0.12, Math.hypot(run, TOP - BOT), 0, ang);
  // painted on it and laid along its slope: the walk down the tower side, and stripes across at the top
  B.push(0, (TOP + BOT) / 2 + 0.0015, (Z0 + Z1) / 2, 0, ang);
  B.box('paint_yellow', 50.15, 0, 0.1, 0.1, 0.002, run - 0.5);
  for (let k = 0; k < 4; k++) B.box('paint_yellow', 51.55, 0.002, -run / 2 + 0.5 + k * 0.55, 2.6, 0.002, 0.22);
  B.pop();
  // -------- the yard's paint --------
  // where people cross to the ramp from the end of the side door's walk: kept clear, hatched, with an edge line
  const w0 = 48.96, w1 = 50.2;
  B.box('paint_yellow', w1 - 0.05, Y, Z0 / 2, 0.1, 0.002, Z0);
  for (let z = 0.6; z < Z0 - 0.6; z += 1.2) B.box('paint_yellow', (w0 + w1) / 2, Y, z, 1.5, 0.002, 0.1, 0.7);
  for (const [z, d] of [[-7.4, 17.2]]) B.box('paint_line', 53.96, Y, z, 0.1, 0.002, d); // the lane into the ramp, off the drive
  for (let z = -15; z < 10; z += 3) B.box('paint_line', 53.96, Y, z + 11.5 > 12 ? 11 : z + 1.5, 0.1, 0.002, 1.5);
  // an arrow down the lane, pointing at the ramp
  for (const z of [-10, 3]) { B.box('paint_line', 52.05, Y, z, 0.18, 0.002, 2.2); for (const s of [-1, 1]) B.box('paint_line', 52.05 + s * 0.32, Y, z + 1.0, 0.18, 0.002, 1.0, -s * 0.7); }
  // -------- the frame over the ramp's mouth --------
  // its legs stand on the ramp's own two walls, just in from their ends: out of the walk, clear of the side door's canopy
  const zf = Z0 + 0.5, H = 3.55, FX = [48.9, 53.15], WT = 1.0;
  for (const x of FX) {
    const w = x < 50 ? 0.25 : 0.3;
    B.box('steel_dark', x, WT + 0.012, zf, 0.18, H - WT - 0.212, 0.18); B.box('steel_dark', x, WT, zf, w - 0.01, 0.02, 0.44);
    for (const s of [-1, 1]) { B.cyl('steel', x, WT + 0.03, zf + s * 0.17, 0.016, 0.016, 0.03, 6); B.box('steel_dark', x, WT + 0.02, zf + s * 0.13, 0.014, 0.16, 0.09); } // bolts, and a stiffener each side
    B.box('hazard', x, WT + 0.25, zf, 0.19, 0.7, 0.19);
    // the end of the wall, where a van that's cut it too fine would hit: a steel guard, striped
    B.box('hazard', x, TOP, Z0 - 0.008, w + 0.02, WT - TOP + 0.004, 0.02); ext.box(x - 0.1, zf - 0.1, x + 0.1, zf + 0.1, H).see = true;
  }
  const mx = (FX[0] + FX[1]) / 2;
  B.box('steel_dark', mx, H - 0.2, zf, FX[1] - FX[0] + 0.3, 0.2, 0.2);
  for (const s of [-1, 1]) B.box('steel_dark', mx + s * 1.88, H - 0.36, zf, 0.34, 0.03, 0.1, 0, 0, s * 0.72); // a brace in each corner
  // the lit sign on top of the beam, facing the way you come
  B.box('steel_dark', mx, H, zf, 4.1, 0.8, 0.2); B.plane('em_service', mx, H + 0.4, zf - 0.1, 4.0, 0.75, Math.PI);
  // the headroom bar on two chains
  for (const s of [-1.6, 1.6]) B.pipe('steel', [mx + s, H - 0.2, zf], [mx + s, 3.02, zf], 0.008, 5);
  B.box('hazard', mx, 2.86, zf, 3.6, 0.2, 0.05);
  // (yellow on black: it hangs right under the floodlights, and on a pale ground the words went out in the glare)
  B.box('steel_dark', mx, 2.85, zf - 0.03, 2.1, 0.22, 0.012);
  B.plane(new THREE.MeshStandardMaterial({ map: label('CLEARANCE  9 FT 10 IN', { w: 1024, h: 100, bg: '#0c0c0a', fg: '#f2b91c', font: 'bold 82px Arial', grime: 0.05 }), color: 0xa8a8a8, roughness: 1 }), mx, 2.96, zf - 0.037, 2.06, 0.2, Math.PI);
  // two floodlights under the beam, tipped at the ground in front and down the ramp. One light each way does for the pair
  for (const x of [49.4, 52.7]) {
    B.box('lamp_pole', x, H - 0.3, zf - 0.16, 0.06, 0.12, 0.14);
    B.push(x, H - 0.34, zf - 0.28, 0, 0.75); B.box('lamp_pole', 0, -0.07, 0, 0.34, 0.16, 0.12); B.box('em_flood', 0, -0.05, -0.062, 0.29, 0.12, 0.006); B.pop();
  }
  ext.fx({ x: mx, y: 3.7, z: Z0 - 2.75, color: 0xffedcf, intensity: 62, dist: 21, flicker: 'steady', on: true });
  // half way down, on the ramp's outer wall: a bulkhead light, so the bottom isn't a black hole
  B.box('lamp_pole', 52.95, -0.35, 22, 0.1, 0.2, 0.3); B.box('em_flood', 52.89, -0.32, 22, 0.03, 0.14, 0.24);
  ext.fx({ x: 52.6, y: -0.3, z: 22, color: 0xffedcf, intensity: 16, dist: 10, flicker: 'buzz', on: true });
  // -------- signs on posts --------
  const post = (x, z, ry, mat, w, h, y, gy = 0) => { B.push(x, gy, z, ry); for (const s of w > 1 ? [-w * 0.36, w * 0.36] : [0]) B.box('lamp_pole', s, -0.05, -0.045, 0.06, y + h / 2 + 0.05, 0.06); B.box('plastic_gray', 0, y - h / 2, 0, w, h, 0.014); B.plane(mat, 0, y, 0.0072, w - 0.014, h - 0.014, 0); B.pop(); ext.circles.push({ x, z, r: w > 1 ? 0.55 : 0.08 }); };
  const board = (o) => new THREE.MeshStandardMaterial({ map: label('', { grime: 0.2, ...o }), roughness: 0.55 });
  // at the corner where you turn in, lit from inside: the building hides the ramp from the gate, so this is what shows the way
  // from there. (Seen coming in, the yard is to the left)
  {
    const x = 47.1, z = -15.9, w = 2.7, h = 0.95, y = 1.55;
    const t = canvasTex(1024, 360, (c, W, H) => { c.fillStyle = '#efe7cc'; c.fillRect(0, 0, W, H); c.fillStyle = '#1b2a3a'; c.fillRect(12, 12, W - 24, H - 24); c.fillStyle = '#f4eeda'; c.beginPath(); c.moveTo(48, 180); c.lineTo(168, 86); c.lineTo(168, 148); c.lineTo(236, 148); c.lineTo(236, 212); c.lineTo(168, 212); c.lineTo(168, 274); c.fill(); c.textAlign = 'left'; c.font = 'bold 108px Arial'; c.fillText('SERVICE', 276, 138); c.fillText('ENTRANCE', 276, 248); c.font = 'bold 44px Arial'; c.fillText('ALL DELIVERIES', 280, 312); });
    B.push(x, 0, z, Math.PI);
    for (const s of [-0.9, 0.9]) B.box('lamp_pole', s, -0.05, -0.02, 0.1, y - h / 2 + 0.1, 0.1);
    B.box('steel_dark', 0, y - h / 2 - 0.03, 0, w + 0.06, h + 0.06, 0.18); B.plane(new THREE.MeshBasicMaterial({ map: t, color: 0xdadada }), 0, y, 0.09, w, h, 0);
    B.pop(); ext.box(x - 1.4, z - 0.12, x + 1.4, z + 0.12, 2.05);
    ext.fx({ x, y: 1.3, z: z - 0.9, color: 0xdfe6f2, intensity: 7, dist: 8, flicker: 'steady', on: true });
  }
  // and where the way in from the road meets the front drive, the site's direction sign: deliveries one way, visitors the
  // other. It's lit from inside (so the flashlight doesn't wash it out: the face takes no light), and it's the first thing in front of you when you get out of the car
  {
    const x = 30.55, z = -32.4, w = 1.9, h = 0.86, y = 1.42;
    const t = canvasTex(1024, 464, (c, W, H) => {
      c.fillStyle = '#efe7cc'; c.fillRect(0, 0, W, H); c.fillStyle = '#1b2a3a'; c.fillRect(12, 12, W - 24, H - 24); c.fillStyle = '#efe7cc'; c.fillRect(40, 268, W - 80, 6);
      const arrow = (ax, ay, d) => { c.beginPath(); c.moveTo(ax - 80 * d, ay); c.lineTo(ax, ay - 62); c.lineTo(ax, ay - 22); c.lineTo(ax + 70 * d, ay - 22); c.lineTo(ax + 70 * d, ay + 22); c.lineTo(ax, ay + 22); c.lineTo(ax, ay + 62); c.fill(); };
      c.fillStyle = '#f4eeda'; c.textAlign = 'left'; c.font = 'bold 92px Arial'; c.fillText('SERVICE', 236, 124); c.fillText('ENTRANCE', 236, 224); arrow(132, 144, 1);
      c.font = 'bold 72px Arial'; c.fillText('VISITOR PARKING', 56, 384); arrow(870, 360, -1);
    });
    const gy = ext.ground(x, z);
    B.push(x, gy, z, Math.PI + 0.3);
    for (const s of [-0.72, 0.72]) B.box('lamp_pole', s, -0.1, -0.02, 0.08, y - h / 2 + 0.15, 0.08);
    B.box('steel_dark', 0, y - h / 2 - 0.03, 0, w + 0.06, h + 0.06, 0.16); B.plane(new THREE.MeshBasicMaterial({ map: t, color: 0xb4b4b4 }), 0, y, 0.082, w, h, 0);
    B.pop(); for (const s of [-0.72, 0, 0.72]) ext.circles.push({ x: x - Math.cos(0.3) * s, z: z + Math.sin(0.3) * s, r: 0.2 });
  }
  post(48.4, 1.0, Math.PI, board({ w: 256, h: 320, bg: '#d9d3bd', fg: '#7e1712', lines: ['NO', 'PARKING', 'KEEP RAMP', 'CLEAR'], font: 'bold 44px Arial', border: '#7e1712' }), 0.44, 0.55, 1.6);
}
