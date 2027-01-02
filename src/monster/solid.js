// What of the building its body meets: walls, glass, furniture (as high as each of it is), the stairs, and the leaves and frames of
// doors wherever they stand just then. hulk.js asks it for every part of it, so that what it does with its shoulders, arms, feet
// and head is done in the room it has. Where it can go at all is the grid's business (collide), and nav.js's.
import { G } from '../game/state.js';
import { stairAt, STAIRS, STAIR as S } from '../world/mapdraw.js';
import { K } from '../world/grid.js';

const RUN = S.land - S.mid, NST = 12, TR = RUN / NST; // (a flight: twelve steps, two metres up)
const SS = 0.2, FULL = new Set([K.GLASS, K.WINDOW, K.STUD]), THRU = new Set([K.PLASTIC, K.STAIR, K.SHAFT, K.OUT]), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let g = null, fy = 0, on = false, doors = [], level = null, lookT = -1, dyn = [];
// once a frame, before it's asked anything: where it is, and the doors near it
export function around(mo) {
  const B = mo && mo.brain; on = !!(B && mo.active && ['floor', 'stair', 'shaft'].includes(B.where)); if (!on) return false;
  const L = B.where === 'floor' ? mo.level : Math.round(mo.pos.y / 4), f = G.world.floors.get(L); g = f ? f.grid : null; fy = f ? f.y : L * 4;
  if (L !== level || Math.abs(G.t - lookT) > 0.15) {
    level = L; lookT = G.t; const near = (d) => Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z) < 3.2; doors = f ? f.doors.filter(near) : [];
    for (const s of STAIRS) { const d = s.door(L); if (d && near(d) && !doors.includes(d)) doors.push(d); }
    dyn = g ? g.dyn.filter((o) => o.collide && !o.tip && !o.low) : []; // (the lift's doors, a gate)
  }
  return true;
}
// how far up a flight (x, z) is, in metres from the foot of it, and how high that foot is above the floor below; null on a landing. (In the drawn stairwell's own frame)
const flight = (x, z) => (z >= S.land || z <= S.mid ? null : x >= (S.wx0 + S.wx1) / 2 ? [S.land - z, 0] : [z - S.mid, 2]);
// inside the concrete of a stairwell: the steps themselves, not the slope through them
function inStairs(st, x, y, z) {
  x = st.X(x); z = st.Z(z); const yl = y - Math.floor(y / 4) * 4; if (z >= S.land) return yl > 3.78 || yl < 0; if (z <= S.mid) return yl > 1.78 && yl < 2; if (x > S.wx0 && x < S.wx1) return false;
  const [u, b] = flight(x, z), top = b + (Math.floor(u / TR) + 1) * 2 / NST, lo = b + 2 * u / RUN - 0.2; return yl < top && yl > lo || yl + 4 < top && yl + 4 > lo || yl - 4 < top && yl - 4 > lo;
}
// how high what you'd stand on there is, nearest to y
export function treadAt(x, z, y) {
  const st = stairAt(x, z); if (!st) return Math.round(y / 4) * 4; const X = st.X(x), Z = st.Z(z), f = flight(X, Z), h = f ? f[1] + (Math.floor(f[0] / TR) + 1) * 2 / NST : Z >= S.land ? 0 : 2; return 4 * Math.round((y - h) / 4) + h;
}
// a foot that's to come down at p, pointing along yaw: where on the step it fits. Going up, the toes against the riser; going down, the heel. A fist: in the middle
export function onStep(p, yaw, foot, y) {
  const st = stairAt(p.x, p.z); if (st) { const X = st.X(p.x), Z = st.Z(p.z), f = flight(X, Z); if (f) { const east = f[1] === 0, up = Math.cos(yaw) * st.s * (east ? -1 : 1) >= 0, off = foot ? (up ? 0.30 : 0.13) : TR / 2, k = clamp(Math.round((f[0] + off) / TR), 0, NST), u = k * TR - off; if (!(k === NST && f[0] > u)) p.z = st.Z(east ? S.land - u : S.mid + u); p.x = st.X(east ? Math.max(X, S.wx1 + 0.12) : Math.min(X, S.wx0 - 0.12)); const h = f[1] + k * 2 / NST; p.y = 4 * Math.round((y - h) / 4) + h; return p; }
    // on the level, at the foot of a flight: as far off its first riser as on any other step
    if (foot) { const c = Math.cos(yaw) * st.s; if (X > S.wx1 && Z >= S.land && Math.abs(c) > 0.3) p.z = st.Z(Math.max(Z, S.land + (c < 0 ? 0.30 : 0.13))); else if (X < S.wx0 && Z <= S.mid && Math.abs(c) > 0.3) p.z = st.Z(Math.min(Z, S.mid - (c > 0 ? 0.30 : 0.13))); } }
  p.y = treadAt(p.x, p.z, y); return p;
}
// is there something at this point
export function solidAt(x, y, z) {
  const st = stairAt(x, z); if (st) return inStairs(st, x, y, z); if (!g) return false;
  const sx = Math.floor(x * 5), sz = Math.floor(z * 5); if (!g.in(sx, sz)) return true; return cell(g.si(sx, sz), y - fy, 0);
}
function cell(i, h, m) {
  const k = g.k[i]; if (!k || THRU.has(k)) return false; if (FULL.has(k) && g.mv[i]) return true;
  return h > g.lo0[i] - m && h < g.hi0[i] + m || h > g.lo1[i] - m && h < g.hi1[i] + m;
}
// the leaf of a door between a and b: how far along it is, or -1
function leaf(a, b) { let t = 2; for (const d of doors) { const u = d.segHit(a.x, a.z, b.x, b.z); if (u >= 0 && u < t) { const y = a.y + (b.y - a.y) * u - d.y; if (y > 0 && y < d.h) t = u; } } return t < 2 ? t : -1; }
// p, reached for from a (in the open): no further than m short of the first thing in the way. True if it was. (least: but this much of the way at any rate)
export function clip(a, p, m, least = 0) {
  if (!on) return false; const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 1e-3) return false; let t = leaf(a, p); const n = Math.ceil(l / 0.04);
  for (let i = 1; i <= n; i++) { const u = i / n; if (t >= 0 && u > t) break; if (solidAt(a.x + dx * u, a.y + dy * u, a.z + dz * u)) { t = u; break; } }
  if (t < 0) return false; const k = clamp((t * l - m) / l, least, 1); p.set(a.x + dx * k, a.y + dy * k, a.z + dz * k); return true;
}
// p, the middle of something r thick: out of whatever it's in. How far it had to go. flat: sideways only
export function shove(p, r, flat = false) {
  if (!on) return 0; const x0 = p.x, y0 = p.y, z0 = p.z;
  for (let n = 0; n < 3; n++) {
    let best = 1e-3, bx = 0, by = 0, bz = 0;
    if (stairAt(p.x, p.z)) { // (the stairs are only known point by point: felt for, all round)
      for (let a = 0; a < 8; a++) { const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4); for (let d = 0.03; d < r; d += 0.03) if (solidAt(p.x + c * d, p.y, p.z + s * d)) { if (r - d > best) { best = r - d; bx = -c * best; by = 0; bz = -s * best; } break; } }
      if (!flat) for (const s of [1, -1]) for (let d = 0; d < r; d += 0.03) if (solidAt(p.x, p.y - s * d, p.z)) { if (r - d > best) { best = r - d; bx = bz = 0; by = s * best; } break; }
    } else if (g) {
      const h = p.y - fy, m = flat ? 0 : r;
      for (let sz = Math.floor((p.z - r) * 5); sz <= Math.floor((p.z + r) * 5); sz++) for (let sx = Math.floor((p.x - r) * 5); sx <= Math.floor((p.x + r) * 5); sx++) {
        if (!g.in(sx, sz)) continue; const i = g.si(sx, sz); if (!cell(i, h, m)) continue; const full = FULL.has(g.k[i]), up = !full && h > g.lo1[i] - m && h < g.hi1[i] + m, lo = full ? 0 : up ? g.lo1[i] : g.lo0[i], hi = full ? 9 : up ? g.hi1[i] : g.hi0[i];
        const cx = clamp(p.x, sx * SS, sx * SS + SS), cz = clamp(p.z, sz * SS, sz * SS + SS), cy = clamp(h, lo, hi), dx = p.x - cx, dy = h - cy, dz = p.z - cz, d = Math.hypot(dx, dy, dz);
        if (d > 1e-5) { if (d < r && r - d > best) { best = r - d; bx = dx / d * best; by = dy / d * best; bz = dz / d * best; } continue; }
        // right in it: up off the top of it, if that's near, or else the shortest way out to the side
        let e = flat || hi - h > 0.25 || hi > 2 ? 9 : hi - h, ex = 0, ey = e, ez = 0; for (const [ux, uz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let q = 1; q < 6; q++) { if (!g.in(sx + ux * q, sz + uz * q) || cell(g.si(sx + ux * q, sz + uz * q), h, 0)) continue; const w = ux < 0 ? p.x - (sx - q + 1) * SS : ux > 0 ? (sx + q) * SS - p.x : uz < 0 ? p.z - (sz - q + 1) * SS : (sz + q) * SS - p.z; if (w < e) { e = w; ex = ux * (w + r); ey = 0; ez = uz * (w + r); } break; }
        if (e < 9 && e + r > best) { best = e + r; bx = ex; by = ey && ey + r; bz = ez; }
      }
    }
    for (const d of doors) { if (p.y - d.y > d.h + (flat ? 0 : r * 0.5) || p.y < d.y) continue; const q = d.collide(p.x, p.z, r); if (q && q[2] > best) { best = q[2]; bx = q[0]; by = 0; bz = q[1]; } }
    if (dyn.length && !stairAt(p.x, p.z)) { g.agent = 'monster'; for (const o of dyn) { const q = o.collide(p.x, p.z, r, p.y); if (q && q[2] > best && q[2] < 0.5) { best = q[2]; bx = q[0]; by = 0; bz = q[1]; } } g.agent = null; }
    if (best <= 1e-3) break; p.x += bx; p.y += by; p.z += bz;
  }
  return Math.hypot(p.x - x0, p.y - y0, p.z - z0);
}
