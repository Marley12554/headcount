// How sound gets from one place in the building to another: straight there, round the corners, through a wall, through a
// shut door, down through a floor or up the stairwell, and what's left of it when it arrives. The monster's sounds are heard
// through this (mosound.js), and Clyde listens through it too, so nobody hears what they couldn't.
//
// It works out two ways at once and takes whichever comes out louder: along the open floor, round corners and through the
// doorways (then it seems to come from the doorway, not from behind the wall), or straight through what's between.
import { STAIRS, stairAt, nearestStair } from '../world/mapdraw.js';
import { G } from './state.js';

const DB = (x) => Math.pow(10, x / 20);
export function placeOf(pos, zone) {
  const k = zone ? zone.kind : 'outside';
  if (k === 'floor' || k === 'plenum') return { k: 'floor', L: zone.level, floor: zone.floor || G.world.floors.get(zone.level) };
  if (k === 'stair') return { k: 'stair', L: Math.round(pos.y / 4), st: zone.stair || nearestStair(pos.x, pos.z) };
  if (k === 'elev') return { k: 'elev', L: Math.round(pos.y / 4), floor: G.world.floors.get(Math.round(pos.y / 4)) };
  return { k: 'outside', L: Math.round(pos.y / 4) };
}
// for something with no zone of its own: the storey it's on, or the stairwell it's in
export const placeAt = (pos, where, level) => (where === 'stair' ? { k: 'stair', L: Math.round(pos.y / 4), st: stairAt(pos.x, pos.z, 1) || nearestStair(pos.x, pos.z) } : { k: 'floor', L: level ?? Math.round(pos.y / 4), floor: G.world.floors.get(level ?? Math.round(pos.y / 4)) });

// ---------- a floor, as sound finds it: each cell of the map, and how hard it is to get through ----------
const SOLID = '#XWGv E';
function airOf(f) {
  if (f._air) return f._air;
  const g = f.grid, W = g.rows[0].length, H = g.rows.length, a = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = g.rows[j][i]; a[j * W + i] = SOLID.includes(c) ? 0 : c === 's' ? 0 : c === 'k' || c === 'q' ? 2 : c === 'L' ? 3 : 1; }
  const doors = []; for (const dc of g.doorCells) { const d = f.doorAt(dc.cx, dc.cz); if (d) doors.push([(dc.cz - g.Z0) * W + dc.cx - g.X0, d]); }
  return (f._air = { W, H, X0: g.X0, Z0: g.Z0, a, doors, shut: new Uint8Array(W * H), dist: new Float32Array(W * H), via: new Int32Array(W * H), door: new Uint8Array(W * H) });
}
const heapK = new Float32Array(16384), heapV = new Int32Array(16384);
// everywhere on the floor, how far round it is to (x, z)
export function field(f, x, z, far = 70) {
  const A = airOf(f), { W, H, a, dist, via, door, shut } = A; dist.fill(1e9); shut.fill(0);
  for (const [i, d] of A.doors) if (d.openAmt < 0.25) shut[i] = 1;
  let i0 = (Math.floor(z) - A.Z0) * W + Math.floor(x) - A.X0; const ix = Math.floor(x) - A.X0, iz = Math.floor(z) - A.Z0;
  if (ix < 0 || iz < 0 || ix >= W || iz >= H) return null;
  if (!a[i0]) { let b = 9; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = ix + dx, Z = iz + dz; if (X < 0 || Z < 0 || X >= W || Z >= H || !a[Z * W + X]) continue; const q = Math.hypot(X + 0.5 + A.X0 - x, Z + 0.5 + A.Z0 - z); if (q < b) { b = q; i0 = Z * W + X; } } if (b > 8) return null; }
  let n = 0; const push = (k, v) => { if (n >= 16383) return; let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; };
  const pop = () => { const v = heapV[0], k = heapK[--n], w = heapV[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= k) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = k; heapV[i] = w; return v; };
  dist[i0] = 0; via[i0] = -1; door[i0] = 0; push(0, i0);
  while (n) {
    const kd = heapK[0], i = pop(); if (kd > dist[i] + 1e-4) continue; if (kd > far) break;
    const cx = i % W, cz = (i / W) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
      const j = Z * W + X, t = a[j]; if (!t) continue;
      if (dx && dz && (!a[cz * W + X] || !a[Z * W + cx])) continue; // (not through the crack between two walls)
      const c = (dx && dz ? 1.414 : 1) + (shut[j] ? 7 : 0) + (t === 2 ? 2 : t === 3 ? 4 : 0), q = kd + c;
      if (q < dist[j] - 1e-4) { dist[j] = q; via[j] = i; door[j] = door[i] + (shut[j] ? 1 : 0); push(q, j); }
    }
  }
  return A;
}
const cellOf = (A, x, z) => { const i = Math.floor(x) - A.X0, j = Math.floor(z) - A.Z0; if (i < 0 || j < 0 || i >= A.W || j >= A.H) return -1; if (A.a[j * A.W + i]) return j * A.W + i; let b = 1e9, r = -1; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = i + dx, Z = j + dz; if (X < 0 || Z < 0 || X >= A.W || Z >= A.H) continue; const k = Z * A.W + X; if (A.a[k] && A.dist[k] < b) { b = A.dist[k]; r = k; } } return r; };
// how many walls are in a straight line between the two
function walls(A, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4); let c = 0, last = -1;
  for (let k = 1; k < n; k++) { const u = k / n, X = Math.floor(ax + (bx - ax) * u) - A.X0, Z = Math.floor(az + (bz - az) * u) - A.Z0; if (X < 0 || Z < 0 || X >= A.W || Z >= A.H) continue; const i = Z * A.W + X; if (i === last) continue; const solid = !A.a[i] || A.shut[i]; if (solid && (last < 0 || A.a[last])) c++; last = i; }
  return c;
}

const NONE = { g: 0, d: 99, fc: 300, x: 0, y: 0, z: 0, echo: 0, how: 'none', voice: { g: 0, fc: 300 } };
// What of a sound made at `src` (its place S) gets to `ear` (E).
// g: what's lost on the way besides the distance (1: nothing), d: how far it has come, fc: what's left of the top (Hz),
// x y z: where it seems to come from, how: 'clear' | 'round' | 'door' | 'wall' | 'above' | 'below' | 'stair' | 'none', echo 0..1.
// voice: g and fc for something in the air rather than something landing on the floor (a slab passes a thud, hardly a breath)
export function carry(ear, E, src, S, A = null) {
  const dx = src.x - ear.x, dz = src.z - ear.z, dy = src.y - ear.y, D = Math.hypot(dx, dz, dy);
  const from = (x, y, z, d) => { const h = Math.hypot(x - ear.x, y - ear.y, z - ear.z) || 1, k = d / h; return { x: ear.x + (x - ear.x) * k, y: ear.y + (y - ear.y) * k, z: ear.z + (z - ear.z) * k }; };
  if (E.k === 'stair' && S.k === 'stair') {
    if (E.st === S.st) { const n = Math.abs(src.y - ear.y + 1.6); const d = Math.hypot(dx, dz, dy * 1.15); return { g: DB(-n * 0.6), d, fc: n < 1.5 ? 20000 : Math.max(1600, 9000 - n * 700), ...from(src.x, src.y, src.z, d), echo: Math.min(1, 0.4 + n / 8), how: n < 1.5 ? 'clear' : 'stair', voice: { g: DB(-n * 0.8), fc: n < 1.5 ? 20000 : Math.max(1200, 7000 - n * 600) } }; }
    return { ...NONE, d: D, g: DB(-26), fc: 300, x: src.x, y: src.y, z: src.z, how: 'wall', voice: { g: DB(-38), fc: 300 } };
  }
  if (E.k === 'outside' || S.k === 'outside') {
    if (E.k === S.k) return { g: 1, d: D, fc: 20000, x: src.x, y: src.y, z: src.z, echo: 0, how: 'clear', voice: { g: 1, fc: 20000 } };
    const w = G.world.ext && G.world.ext.way; let best = { g: DB(-20), d: D, fc: 420, x: src.x, y: src.y, z: src.z, echo: 0, how: 'wall', voice: { g: DB(-24), fc: 500 } };
    if (w && w.open && (E.k === 'outside' ? S : E).L === w.level) { const d = Math.hypot(ear.x - w.x, ear.z - w.z) + Math.hypot(src.x - w.x, src.z - w.z), q = { g: DB(-3), d, fc: 7000, ...from(w.x, src.y, w.z, d), echo: 0.2, how: 'round', voice: { g: DB(-3), fc: 6000 } }; if (q.g / q.d > best.g / best.d) best = q; }
    return best;
  }
  const cands = [];
  const eF = E.floor || G.world.floors.get(E.L), sF = S.floor || G.world.floors.get(S.L), lift = E.k === 'elev' ? DB(-9) : 1; // (in the lift car: a steel box)
  if (E.k !== 'stair') A = A || (eF && eF.grid ? field(eF, ear.x, ear.z) : null);
  if (E.k !== 'stair' && S.k !== 'stair' && E.L === S.L && A) {
    // the same floor
    const n = walls(A, ear.x, ear.z, src.x, src.z), low = n === 0;
    if (low) cands.push({ g: 1, d: D, fc: 20000, x: src.x, y: src.y, z: src.z, echo: 0, how: 'clear', voice: { g: 1, fc: 20000 } });
    else {
      cands.push({ g: DB(-7 - 5 * (n - 1)), d: D, fc: Math.max(230, 620 / Math.sqrt(n)), x: src.x, y: src.y, z: src.z, echo: 0, how: 'wall', voice: { g: DB(-13 - 7 * (n - 1)), fc: Math.max(260, 800 / Math.sqrt(n)) } });
      let i = cellOf(A, src.x, src.z); const d = i >= 0 ? A.dist[i] : 1e9;
      if (d < 1e8) {
        const doors = A.door[i], g = eF.grid, y = ear.y - eF.y; let k = i, seen = -1;
        // back along the way it came, to the last corner you could see
        for (let c = 0; k >= 0 && c < 120; c++, k = A.via[k]) { const X = k % A.W + A.X0 + 0.5, Z = ((k / A.W) | 0) + A.Z0 + 0.5; if ((c & 1) && A.via[k] >= 0) continue; if (!walls(A, ear.x, ear.z, X, Z)) { seen = k; break; } }
        void g; void y;
        const X = seen >= 0 ? seen % A.W + A.X0 + 0.5 : src.x, Z = seen >= 0 ? ((seen / A.W) | 0) + A.Z0 + 0.5 : src.z, bend = Math.max(0, d - D), walk = Math.max(D, d - doors * 7);
        cands.push({ g: DB(-Math.min(9, bend * 0.45) - doors * 9), d: walk, fc: doors ? 900 / doors : Math.max(2200, 11000 - bend * 700), ...from(X, src.y, Z, walk), echo: Math.min(0.5, walk / 60), how: doors ? 'door' : 'round', voice: { g: DB(-Math.min(10, bend * 0.5) - doors * 12), fc: doors ? 800 / doors : Math.max(1800, 9000 - bend * 600) } });
      }
    }
  } else if (E.k !== 'stair' && S.k !== 'stair') {
    // another floor. The slab carries a footfall well and a voice badly
    if (E.L === S.L) return { ...NONE, d: D, g: DB(-14), fc: 400, x: src.x, y: src.y, z: src.z, how: 'wall', voice: { g: DB(-20), fc: 500, d: D, x: src.x, y: src.y, z: src.z } }; // (off the edge of the plan)
    const n = Math.abs(E.L - S.L);
    cands.push({ g: DB(-8 - 11 * (n - 1)), d: D, fc: n > 1 ? 170 : 330, x: src.x, y: src.y, z: src.z, echo: 0, how: S.L > E.L ? 'above' : 'below', voice: { g: DB(-22 - 14 * (n - 1)), fc: 380 } });
    for (const st of STAIRS) {
      if (!st.has(E.L) || !st.has(S.L) || !A) continue;
      const i = cellOf(A, st.floorPt[0], st.floorPt[1]); if (i < 0 || A.dist[i] > 1e8) continue;
      const op = (L) => { const q = st.door(L); return !q || q.openAmt > 0.25 ? 0 : 1; }, shut = op(E.L) + op(S.L), d = A.dist[i] + n * 5 + Math.hypot(src.x - st.floorPt[0], src.z - st.floorPt[1]) * 1.2 + 3;
      cands.push({ g: DB(-5 - shut * 11), d, fc: shut ? 800 / shut : 3200, ...from(st.doorX, ear.y - 0.6, st.doorZ, d), echo: 0.9, how: 'stair', voice: { g: DB(-6 - shut * 13), fc: shut ? 700 / shut : 2600 } });
    }
  } else {
    // one of you in the stairwell, the other out on a floor
    const inS = E.k === 'stair' ? E : S, inP = E.k === 'stair' ? ear : src, F = E.k === 'stair' ? S : E, fP = E.k === 'stair' ? src : ear, st = inS.st, q = st.door(F.L), shut = q && q.openAmt <= 0.25 ? 1 : 0;
    const up = Math.abs(inP.y - F.L * 4 - (E.k === 'stair' ? 1.6 : 0)), len = Math.hypot(fP.x - st.floorPt[0], fP.z - st.floorPt[1]) * 1.15 + Math.hypot(inP.x - st.landPt[0], inP.z - st.landPt[1], up) + 1;
    let extra = 0; if (E.k !== 'stair' && A) { const i = cellOf(A, st.floorPt[0], st.floorPt[1]); if (i >= 0 && A.dist[i] < 1e8) extra = Math.max(0, A.dist[i] - Math.hypot(ear.x - st.floorPt[0], ear.z - st.floorPt[1])); }
    const d = len + extra, up2 = up > 2.5;
    cands.push({ g: DB(-2 - shut * 11 - Math.min(6, extra * 0.4)), d, fc: shut ? 850 : up2 ? 3500 : 9000, ...from(st.doorX, E.k === 'stair' ? F.L * 4 + 1.2 : ear.y - 0.4, st.doorZ, d), echo: up2 ? 0.9 : 0.5, how: shut ? 'door' : 'stair', voice: { g: DB(-3 - shut * 14 - Math.min(7, extra * 0.45)), fc: shut ? 750 : up2 ? 3000 : 8000 } });
    cands.push({ g: DB(-12), d: D, fc: 380, x: src.x, y: src.y, z: src.z, echo: 0, how: up > 2.5 ? (dy > 0 ? 'above' : 'below') : 'wall', voice: { g: DB(-20), fc: 500 } });
  }
  let b = null, v = null; const w = (q, k) => k.g / Math.max(1, q.d) ** 0.85 * (0.4 + 0.6 * Math.min(1, k.fc / 1500));
  for (const q of cands) { if (!b || w(q, q) > w(b, b)) b = q; if (!v || w(q, q.voice) > w(v, v.voice)) v = q; }
  if (!b) return { ...NONE, d: D, x: src.x, y: src.y, z: src.z };
  const o = { ...b }; o.voice = { ...v.voice, d: v.d, x: v.x, y: v.y, z: v.z, how: v.how, echo: v.echo };
  if (lift !== 1) { o.g *= lift; o.fc = Math.min(o.fc, 900); o.voice.g *= lift * 0.7; o.voice.fc = Math.min(o.voice.fc, 700); }
  return o;
}
// how well somebody there hears a sound that carries r metres in the open: 0 not at all .. 1 right beside it
export function hears(ear, E, src, S, r, airborne = false, A = null) {
  if (Math.hypot(src.x - ear.x, src.y - ear.y, src.z - ear.z) > r * 1.3) return 0;
  const c = carry(ear, E, src, S, A), q = airborne ? c.voice : c; if (!q.g) return 0;
  const eff = (q.d ?? c.d) / Math.max(0.02, q.g ** 0.75); return Math.max(0, 1 - eff / r);
}
