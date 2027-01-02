// How sound gets from one place in the building to another: straight there, round the corners, through a wall, through a
// shut door, down through a floor or up the stairwell, and what's left of it when it arrives. The monster's sounds are heard
// through this (mosound.js), and Clyde listens through it too, so nobody hears what they couldn't.
//
// It works out two ways at once and takes whichever comes out louder: along the open floor, round corners and through the
// doorways (then it seems to come from the doorway, not from behind the wall), or straight through what's between.
import { STAIRS, stairAt, nearestStair } from '../world/mapdraw.js';
import { G } from './state.js';

const DB = (x) => Math.pow(10, x / 20);
// What each thing in the way takes off, in dB (and what's left of the top, Hz), for the thump of something landing and for a voice in the
// air. EAR is what you hear, taken from what real ones do: a plasterboard partition stops a voice almost dead and lets a dull thump
// by; a shut door leaks a little round its edges; a slab passes a heavy footfall down better than up, and hardly a voice; each
// corner turned costs some, the top most of all. (It used to be a third of that: a wall took 7 dB off, so the thing in the next
// room sounded as if it was in yours.) WITS is how well a listener that isn't you makes something out: Clyde, who has better ears than you
const EAR = {
  // (hard: the basement's blockwork and concrete, against plasterboard on studs upstairs)
  wall: (n, hard) => (hard ? [-25 - 12 * (n - 1), Math.max(120, 260 / Math.sqrt(n)), -38 - 16 * (n - 1), 300] : [-17 - 10 * (n - 1), Math.max(170, 540 / Math.sqrt(n)), -26 - 14 * (n - 1), Math.max(200, 500 / Math.sqrt(n))]),
  door: [-14, -19, 620, 560], turn: [-6.5, -8, 0.42], open: [12000, 10000, 900],
  slab: (n, over) => [(over ? -14 : -20) - 16 * (n - 1), n > 1 ? 130 : 240, -44 - 20 * (n - 1), 220], twice: 6,
  out: [-30, 250, -50, 300], well: [1.1, 1.4], wells: [-40, -55], edge: [-24, -34], side: [-27, -40], far: 1.15,
};
// STEPS is the same for something this heavy coming down on the floor. A thud isn't stopped by a slab as a slammed door is: the slab IS what
// it hits, and a steel stair door on its frame is shaken by it. So more of it comes through both, and more of its middle, which is what a
// phone can play. Still a good deal less than in the open, still nothing on top, and it dies away with distance like everything else
export const STEPS = { ...EAR, slab: (n, over) => { const q = EAR.slab(n, over); return n > 1 ? q : [over ? -7 : -11, 700, q[2], q[3]]; }, stairDoor: [-5.5, 1300] };
const WITS = {
  wall: (n) => [-7 - 5 * (n - 1), Math.max(230, 620 / Math.sqrt(n)), -13 - 7 * (n - 1), Math.max(260, 800 / Math.sqrt(n))],
  door: [-9, -12, 900, 800], turn: null, open: [11000, 9000, 2200],
  slab: (n) => [-8 - 11 * (n - 1), n > 1 ? 170 : 330, -22 - 14 * (n - 1), 380], twice: 2,
  out: [-20, 420, -24, 500], well: [0.6, 0.8], wells: [-26, -38], edge: [-14, -20], side: [-12, -20], far: 0.85,
};
export function placeOf(pos, zone) {
  const k = zone ? zone.kind : 'outside';
  if (k === 'floor' || k === 'plenum') return { k: 'floor', L: zone.level, floor: zone.floor || G.world.floors.get(zone.level) };
  if (k === 'stair') return { k: 'stair', L: Math.round(pos.y / 4), st: zone.stair || nearestStair(pos.x, pos.z) };
  if (k === 'elev') return { k: 'elev', L: Math.round(pos.y / 4), floor: G.world.floors.get(Math.round(pos.y / 4)) };
  return { k: 'outside', L: Math.round(pos.y / 4), air: k !== 'outside' }; // (air: up against the building in the cradle, not down on the ground)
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

// the way sound came along the floor from cell i, pulled tight: the last corner of it you can see, and how much it turned on the way
// (1: about a right angle). Two turned corners are a lot quieter than one
const WAY = [];
function bends(A, ex, ez, i, sx, sz) {
  WAY.length = 0; for (let k = i, c = 0; k >= 0 && c < 160; c++, k = A.via[k]) WAY.push(k); // from it to you
  const X = (k) => k % A.W + A.X0 + 0.5, Z = (k) => ((k / A.W) | 0) + A.Z0 + 0.5;
  let ax = ex, az = ez, end = WAY.length - 1, px = 0, pz = 0, turn = 0, x = sx, z = sz, first = true;
  for (let n = 0; n < 6; n++) {
    let j = -1; if (!walls(A, ax, az, sx, sz)) j = -2; else for (let c = 0; c < end; c += c < 8 ? 1 : 2) if (!walls(A, ax, az, X(WAY[c]), Z(WAY[c]))) { j = c; break; }
    if (j === -1) j = Math.max(0, end - 2); // (a shut door in the way: on through it)
    const nx = j === -2 ? sx : X(WAY[j]), nz = j === -2 ? sz : Z(WAY[j]), l = Math.hypot(nx - ax, nz - az) || 1, vx = (nx - ax) / l, vz = (nz - az) / l;
    if (first) { x = nx; z = nz; first = false; } else turn += Math.min(1, Math.acos(Math.max(-1, Math.min(1, vx * px + vz * pz))) / 1.1);
    if (j === -2 || j === 0) break; ax = nx; az = nz; px = vx; pz = vz; end = j;
  }
  return { x, z, turn };
}

// how far it is along the floor to just outside a stairwell's door, round the corners (straight: only whether you could see it from there)
export function wayToStair(p, L, st, straight = false) {
  const f = G.world.floors.get(L); if (!f || !f.grid) return 1e3; const [x, z] = st.floorPt, d = Math.hypot(p.x - x, p.z - z), A = airOf(f); if (d < 1) return st.toDoor(p.x, p.z); if (d > 40) return 1e3;
  A.shut.fill(0); for (const [i, q] of A.doors) if (q.openAmt < 0.25) A.shut[i] = 1;
  if (!walls(A, p.x, p.z, x, z)) return st.toDoor(p.x, p.z); if (straight || !field(f, p.x, p.z, 45)) return 1e3;
  const i = cellOf(A, x, z); return i >= 0 && A.dist[i] < 1e8 ? A.dist[i] + 1 : 1e3;
}

const NONE = { g: 0, d: 99, fc: 300, x: 0, y: 0, z: 0, echo: 0, how: 'none', voice: { g: 0, fc: 300 } };
// What of a sound made at `src` (its place S) gets to `ear` (E).
// g: what's lost on the way besides the distance (1: nothing), d: how far it has come, fc: what's left of the top (Hz),
// x y z: where it seems to come from, how: 'clear' | 'round' | 'door' | 'wall' | 'above' | 'below' | 'stair' | 'none', echo 0..1.
// voice: g and fc for something in the air rather than something landing on the floor (a slab passes a thud, hardly a breath)
export function carry(ear, E, src, S, A = null, T = EAR) {
  const SD = T.stairDoor || [T.door[0], T.door[2]];
  const dx = src.x - ear.x, dz = src.z - ear.z, dy = src.y - ear.y, D = Math.hypot(dx, dz, dy);
  const from = (x, y, z, d) => { const h = Math.hypot(x - ear.x, y - ear.y, z - ear.z) || 1, k = d / h; return { x: ear.x + (x - ear.x) * k, y: ear.y + (y - ear.y) * k, z: ear.z + (z - ear.z) * k }; };
  if (E.k === 'stair' && S.k === 'stair') {
    if (E.st === S.st) { const n = Math.abs(src.y - ear.y + 1.6); const d = Math.hypot(dx, dz, dy * 1.15); return { g: DB(-n * T.well[0]), d, fc: n < 1.5 ? 20000 : Math.max(1600, 9000 - n * 700), ...from(src.x, src.y, src.z, d), echo: Math.min(1, 0.4 + n / 8), well: true, how: n < 1.5 ? 'clear' : 'stair', voice: { g: DB(-n * T.well[1]), fc: n < 1.5 ? 20000 : Math.max(1200, 7000 - n * 600) } }; }
    return { ...NONE, d: D, g: DB(T.wells[0]), fc: 300, x: src.x, y: src.y, z: src.z, how: 'wall', voice: { g: DB(T.wells[1]), fc: 300 } };
  }
  if (E.k === 'outside' || S.k === 'outside') {
    if (E.k === S.k) return { g: 1, d: D, fc: 20000, x: src.x, y: src.y, z: src.z, echo: 0, how: 'clear', voice: { g: 1, fc: 20000 } };
    const w = G.world.ext && G.world.ext.way; const out = (E.air || S.air ? WITS : T).out; let best = { g: DB(out[0]), d: D, fc: out[1], x: src.x, y: src.y, z: src.z, echo: 0, how: 'wall', voice: { g: DB(out[2]), fc: out[3] } };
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
      const q = T.wall(n, E.L < 0); cands.push({ g: DB(q[0]), d: D, fc: q[1], x: src.x, y: src.y, z: src.z, echo: 0, how: 'wall', voice: { g: DB(q[2]), fc: q[3] } });
      let i = cellOf(A, src.x, src.z); const d = i >= 0 ? A.dist[i] : 1e9;
      if (d < 1e8) {
        // it comes to you from the last corner of the way it came that you can see
        const doors = A.door[i], b = bends(A, ear.x, ear.z, i, src.x, src.z), bend = Math.max(0, d - D), walk = Math.max(D, d - doors * 7), [o0, o1, o2] = T.open, t = b.turn;
        const g = T.turn ? [t * T.turn[0], t * T.turn[1]] : [-Math.min(9, bend * 0.45), -Math.min(10, bend * 0.5)], f = T.turn ? [o0 * T.turn[2] ** t, o1 * T.turn[2] ** t] : [o0 - bend * 700, o1 - bend * 600];
        cands.push({ g: DB(Math.max(-26, g[0]) + doors * T.door[0]), d: walk, fc: doors ? T.door[2] / doors : Math.max(o2, f[0]), ...from(b.x, src.y, b.z, walk), echo: Math.min(0.5, walk / 60), how: doors ? 'door' : 'round', turn: t, voice: { g: DB(Math.max(-30, g[1]) + doors * T.door[1]), fc: doors ? T.door[3] / doors : Math.max(o2 * 0.82, f[1]) } });
      }
    }
  } else if (E.k !== 'stair' && S.k !== 'stair') {
    // another floor. The slab carries a footfall well and a voice badly
    if (E.L === S.L) return { ...NONE, d: D, g: DB(T.edge[0]), fc: 400, x: src.x, y: src.y, z: src.z, how: 'wall', voice: { g: DB(T.edge[1]), fc: 500, d: D, x: src.x, y: src.y, z: src.z } }; // (off the edge of the plan)
    const n = Math.abs(E.L - S.L);
    const q = T.slab(n, S.L > E.L); cands.push({ g: DB(q[0]), d: D, fc: q[1], x: src.x, y: src.y, z: src.z, echo: 0, slab: S.L > E.L ? 1 : -1, how: S.L > E.L ? 'above' : 'below', voice: { g: DB(q[2]), fc: q[3] } });
    for (const st of STAIRS) {
      if (!st.has(E.L) || !st.has(S.L) || !A) continue;
      const i = cellOf(A, st.floorPt[0], st.floorPt[1]); if (i < 0 || A.dist[i] > 1e8) continue;
      const op = (L) => { const q = st.door(L); return !q || q.openAmt > 0.25 ? 0 : 1; }, shut = op(E.L) + op(S.L), d = A.dist[i] + n * 5 + Math.hypot(src.x - st.floorPt[0], src.z - st.floorPt[1]) * 1.2 + 3;
      cands.push({ g: DB(-5 + shut * (T.door[0] - T.twice)), shaft: st, d, fc: shut ? T.door[3] / shut : 3200, ...from(st.doorX, ear.y - 0.6, st.doorZ, d), echo: 0.9, how: 'stair', voice: { g: DB(-6 + shut * (T.door[1] - 1)), fc: shut ? 700 / shut : 2600 } });
    }
  } else {
    // one of you in the stairwell, the other out on a floor
    const inS = E.k === 'stair' ? E : S, inP = E.k === 'stair' ? ear : src, F = E.k === 'stair' ? S : E, fP = E.k === 'stair' ? src : ear, st = inS.st, q = st.door(F.L), shut = q && q.openAmt <= 0.25 ? 1 : 0;
    const up = Math.abs(inP.y - F.L * 4 - (E.k === 'stair' ? 1.6 : 0)), len = Math.hypot(fP.x - st.floorPt[0], fP.z - st.floorPt[1]) * 1.15 + Math.hypot(inP.x - st.landPt[0], inP.z - st.landPt[1], up) + 1;
    let extra = 0; if (E.k !== 'stair' && A) { const i = cellOf(A, st.floorPt[0], st.floorPt[1]); if (i >= 0 && A.dist[i] < 1e8) extra = Math.max(0, A.dist[i] - Math.hypot(ear.x - st.floorPt[0], ear.z - st.floorPt[1])); }
    const d = len + extra, up2 = up > 2.5;
    // (with either of you in the open doorway it's hardly been through anything yet: what the door does to it comes on over the next couple of paces)
    const by = (p) => Math.hypot(st.X(p.x) - 18.5, Math.max(0, Math.abs(st.Z(p.z) - 20.5) - 0.45)), thru = shut || T === WITS ? 1 : Math.min(1, Math.min(by(ear), up2 && E.k !== 'stair' ? 9 : by(src)) / 1.5), fy = E.k === 'stair' ? F.L * 4 + 1.2 : ear.y - 0.4, see = thru < 1 && by(ear) < 1.5 ? thru : 1, mix = (a, b) => a + (b - a) * see;
    cands.push({ shaft: E.k === 'stair' ? null : st, g: DB(-2 * thru + shut * (SD[0] - 2) - Math.min(T !== WITS ? 12 : 6, extra * 0.4)), d, fc: shut ? SD[1] - 50 : (up2 ? 3500 : 9000) * 2.2 ** (1 - thru), ...from(mix(src.x, st.doorX), mix(src.y, fy), mix(src.z, st.doorZ), d), echo: up2 ? 0.9 : 0.5, how: shut ? 'door' : 'stair', voice: { g: DB(-3 * thru + shut * (T.door[1] - 2) - Math.min(T !== WITS ? 14 : 7, extra * 0.45)), fc: shut ? T.door[3] - 50 : (up2 ? 3000 : 8000) * 2.2 ** (1 - thru) } });
    cands.push({ g: DB(T.side[0]), d: D, fc: 380, x: src.x, y: src.y, z: src.z, echo: 0, how: up > 2.5 ? (dy > 0 ? 'above' : 'below') : 'wall', voice: { g: DB(T.side[1]), fc: 500 } });
  }
  let b = null, v = null; const w = (q, k) => k.g / Math.max(1, q.d) ** T.far * (0.4 + 0.6 * Math.min(1, k.fc / 1500));
  for (const q of cands) { if (!b || w(q, q) > w(b, b)) b = q; if (!v || w(q, q.voice) > w(v, v.voice)) v = q; }
  if (!b) return { ...NONE, d: D, x: src.x, y: src.y, z: src.z };
  const o = { ...b }; o.voice = { ...v.voice, d: v.d, x: v.x, y: v.y, z: v.z, how: v.how, echo: v.echo, slab: v.slab, shaft: v.shaft, well: v.well };
  if (lift !== 1) { o.g *= lift; o.fc = Math.min(o.fc, 900); o.voice.g *= lift * 0.7; o.voice.fc = Math.min(o.voice.fc, 700); }
  return o;
}
// how well somebody there hears a sound that carries r metres in the open: 0 not at all .. 1 right beside it
export function hears(ear, E, src, S, r, airborne = false, A = null) {
  if (Math.hypot(src.x - ear.x, src.y - ear.y, src.z - ear.z) > r * 1.3) return 0;
  const c = carry(ear, E, src, S, A, WITS), q = airborne ? c.voice : c; if (!q.g) return 0;
  const eff = (q.d ?? c.d) / Math.max(0.02, q.g ** 0.75); return Math.max(0, 1 - eff / r);
}
// a one-off sound somewhere in the world, as it reaches you: where it seems to come from, what's lost on the way and what's left of the top.
// null when nothing worth hearing gets to you. wall: [nx, nz], for something set in a wall
export function toYou(pos, wall = null) {
  const p = G.player, cam = G.cam; if (!p || !p.zone || !G.world) return { ...pos, g: 1, fc: 20000, d: 0 };
  const ear = cam ? cam.position : p.pos, E = placeOf(p.pos, p.zone), on = (q) => { const z = G.world.zoneFor({ x: q.x, y: Math.round((q.y - 0.9) / 4) * 4 + 0.05, z: q.z }, null); return z ? placeOf(q, z) : null; };
  const S = wall ? null : on(pos), c = wall ? carryWall(ear, E, pos, wall[0], wall[1], on) : S && carry(ear, E, pos, S); if (!c || !(c.g > 0)) return null;
  return c.g * Math.min(1, 2 / Math.max(1, c.d)) < 0.003 ? null : { x: c.x, y: c.y, z: c.z, slab: c.slab, shaft: c.shaft, well: c.well, g: c.g, fc: Math.max(140, Math.min(c.fc, 18000 / (1 + (c.d / 8) ** 1.35))), d: c.d };
}
// where something fixed in a wall is heard from (a door): it sounds on both sides of the wall, so whichever side reaches you best.
// nx nz: across the wall
export function carryWall(ear, E, at, nx, nz, placeOn) {
  let b = null, w = -1; for (const s of [-0.75, 0.75]) { const src = { x: at.x + nx * s, y: at.y, z: at.z + nz * s }, S = placeOn(src); if (!S) continue; const c = carry(ear, E, src, S), q = c.g / Math.max(1, c.d) ** 1.15; if (q > w) { w = q; b = c; } }
  return b;
}
