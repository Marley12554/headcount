// Can a delivery van get down the service ramp, turn in under the shutter, and get back out? Its swept
// path, by its real turning circle, against every wall and post at the bottom. The search drives it (forward and back, full
// lock either way or straight) and finds the way with the fewest changes of direction.
//   node tools/vanturn.mjs            the ramp as built
//   node tools/vanturn.mjs old        as it was, with the two posts
//   node tools/vanturn.mjs N E S      try the apron's north, east and south walls somewhere else
import { APRON } from '../src/world/ramp.js';
const VAN = { len: 5.98, wide: 2.05, base: 3.7, front: 0.98, kerb: 6.7 }; // a long cargo van: overall, wheelbase, nose past the front axle, kerb-to-kerb radius
const SPARE = 0.15, old = process.argv[2] === 'old', n = process.argv.slice(2).map(Number);
const A = old ? { n: 28.22, e: 53, s: 34, posts: [[49.5, 29.4, 0.18], [49.5, 32.6, 0.18]] } : { ...APRON, ...(n.length === 3 ? { n: n[0], e: n[1], s: n[2] } : {}) };
const rects = [
  ...(old ? [] : [[52.84, 9.9, 53, 25.6], [52.915, 26, 53, 34], [47.6, 33.915, 53, 34]]), // the ramp's curb, and the guard rails round the apron (service.js)
  [46, -20, 49.02, A.n], [53, -20, 58, 40], [A.e, 0, 58, 40], [40, A.s, 58, 40], // the ramp's walls and the apron's
  [47.4, 20, 47.72, 28.955], [47.4, 33.045, 47.72, 40], [38, 27, 47.4, 28.6], [42, 28.6, 46, 29.28], [38, 35.3, 47.4, 40], // the wall and the shutter's rails; the bay and its shelves
];
const posts = [[46.9, 28.86, 0.08], [46.9, 33.24, 0.08], ...A.posts];
const R = Math.sqrt(VAN.kerb ** 2 - VAN.base ** 2) - VAN.wide / 2 + 0.1; // the back axle's own radius (the kerb line is the outer front wheel's)
const back = VAN.len - VAN.base - VAN.front, nose = VAN.base + VAN.front, body = [];
for (let k = 0; k <= 24; k++) for (const s of [-1, 1]) body.push([-back + VAN.len * k / 24, s * VAN.wide / 2]);
for (let k = 0; k <= 8; k++) for (const a of [-back, nose]) body.push([a, (k / 4 - 1) * VAN.wide / 2]);
const hit = (x, z) => { for (const [a, b, c, e] of rects) if (x > a - SPARE && x < c + SPARE && z > b - SPARE && z < e + SPARE) return true; for (const [a, b, q] of posts) if (Math.hypot(x - a, z - b) < q + SPARE) return true; return false; };
const ok = (x, z, h) => { const fx = -Math.sin(h), fz = Math.cos(h); for (const [a, s] of body) if (hit(x + fx * a - fz * s, z + fz * a + fx * s)) return false; for (const [px, pz, q] of posts) { const a = (px - x) * fx + (pz - z) * fz, s = (pz - z) * fx - (px - x) * fz; if (a > -back && a < nose && Math.abs(s) < VAN.wide / 2) return false; } return true; };
// heading 0 is down the ramp (+z), 90 degrees is into the bay (-x)
function drive(goal) {
  const key = (x, z, h, d) => `${Math.round(x / 0.1)},${Math.round(z / 0.1)},${Math.round(h / 0.05)},${d}`;
  const buckets = [], seen = new Set(), put = (c, s) => { (buckets[c] ||= []).push(s); };
  for (let x = 50.2; x <= 51.85; x += 0.1) if (ok(x, 21, 0)) put(0, [x, 21, 0, 1, 0, null]);
  const L = 0.2;
  for (let c = 0; c < 400; c++) for (const s of buckets[c] || []) {
    const [x, z, h, d, turns] = s, k = key(x, z, h, d);
    if (seen.has(k)) continue; seen.add(k);
    if (goal(x, z, h)) return s;
    for (const dir of [1, -1]) for (const lock of [0, 1, -1]) {
      const nh = h + dir * lock * L / R, mh = (h + nh) / 2, nx = x - Math.sin(mh) * L * dir, nz = z + Math.cos(mh) * L * dir;
      if (nz < 18 || nh < -1.2 || nh > 2.2 || !ok(nx, nz, nh)) continue;
      const t = turns + (dir !== d ? 1 : 0); if (t > 6) continue;
      if (!seen.has(key(nx, nz, nh, dir))) put(c + 1 + (dir !== d ? 30 : 0), [nx, nz, nh, dir, t, s]);
    }
  }
  return null;
}
const got = drive((x, z, h) => x < 44.6 && Math.abs(h - Math.PI / 2) < 0.06);
// (out is the same way driven backwards, so if it can get in it can get out)
console.log(got ? `  ok  a ${VAN.len} x ${VAN.wide} m van gets into the bay, and out, with ${got[4]} change(s) of direction and never closer than ${SPARE * 100} cm` : `FAIL  a ${VAN.len} x ${VAN.wide} m van can't get in at the bottom of the ramp`);
if (process.argv.includes('path')) for (let s = got, k = 0; s; s = s[5], k++) if (k % 5 === 0) console.log(s.slice(0, 5).map((v) => +v.toFixed(2)).join(' '));
process.exit(got ? 0 : 1);
