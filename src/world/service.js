// The service entrance, at the tower's north-east corner: the way in for deliveries and maintenance, and yours. The service drive
// widens here into a yard, straight off the front drive, so a van can pull in and roll on down the ramp to the shutter
// in the basement wall (vans only: trucks go on round to the dock at the back). It's the best lit thing on the site: a frame over the ramp's mouth with a lit sign and the
// headroom bar hanging from it, floodlights on the frame, a street light at the corner where you turn in.
// People come along the plaza and cross at the painted walk, which goes on down the ramp's tower side.
import * as THREE from 'three';
import { defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { RAMP } from './ramp.js';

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
  const zf = Z0 - 0.45, H = 3.55;
  for (const x of [48.72, 53.42]) {
    const gy = x < 49 ? 0 : TOP;
    B.box('steel_dark', x, gy, zf, 0.2, H - gy, 0.2); B.box('steel_dark', x, gy, zf, 0.36, 0.03, 0.36);
    B.box('hazard', x, gy + 0.05, zf, 0.215, 1.0, 0.215);
    ext.box(x - 0.13, zf - 0.13, x + 0.13, zf + 0.13, H).see = true;
  }
  const mx = (48.72 + 53.42) / 2;
  B.box('steel_dark', mx, H - 0.2, zf, 4.9, 0.2, 0.2);
  // the lit sign on top of the beam, facing the way you come
  B.box('steel_dark', mx, H, zf, 4.1, 0.8, 0.2); B.plane('em_service', mx, H + 0.4, zf - 0.1, 4.0, 0.75, Math.PI);
  // the headroom bar on two chains
  for (const s of [-1.6, 1.6]) B.pipe('steel', [mx + s, H - 0.2, zf], [mx + s, 3.02, zf], 0.008, 5);
  B.box('hazard', mx, 2.86, zf, 3.6, 0.16, 0.05);
  B.plane(new THREE.MeshStandardMaterial({ map: label('CLEARANCE  9 FT 10 IN', { w: 512, h: 64, bg: '#d9d3bd', fg: '#14130f', font: 'bold 38px Arial', grime: 0.2 }), roughness: 0.6 }), mx, 2.94, zf - 0.026, 1.3, 0.15, Math.PI);
  // two floodlights under the beam, tipped at the ground in front and down the ramp. One light each way does for the pair
  for (const x of [49.4, 52.7]) {
    B.box('lamp_pole', x, H - 0.3, zf - 0.16, 0.06, 0.12, 0.14);
    B.push(x, H - 0.34, zf - 0.28, 0, 0.75); B.box('lamp_pole', 0, -0.07, 0, 0.34, 0.16, 0.12); B.box('em_flood', 0, -0.05, -0.062, 0.29, 0.12, 0.006); B.pop();
  }
  ext.fx({ x: mx, y: 3.7, z: zf - 2.3, color: 0xffedcf, intensity: 62, dist: 21, flicker: 'steady', on: true });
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
