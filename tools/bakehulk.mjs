// Grows the monster's body round its bones (src/monster/hulkrig.js) and writes it as a mesh: src/monster/hulk.bin.
// It's bone, as heavy as the man it was: every bone is a shape of its own that goes with its own joint, and what's left of the meat, dried
// on or still wet, is caught between them. Each is turned into triangles. After changing the rig or anything here:  node tools/bakehulk.mjs
import fs from 'fs';
import { J, K, BONES, IX, FING, THUMB, EYES, grinZ, GRIN_W } from '../src/monster/hulkrig.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const s3 = (x, y, z) => [x * K, y * K, z * K];
// ---- noise
const P = new Uint8Array(512); { let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const vn = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => P[P[P[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 255; return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
const fbm = (x, y, z, o = 4) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y, z); n += a; x = x * 2.03 + 7; y = y * 2.03 + 3; z = z * 2.03 + 11; a *= 0.5; } return s / n; };
// ---- shapes
const cap = (bone, a, b, ra, rb = ra, k = 0.05) => ({ bone, a, b, ra: ra * K, rb: rb * K, k: k * K, d(x, y, z) { const [ax, ay, az] = this.a, bx = this.b[0] - ax, by = this.b[1] - ay, bz = this.b[2] - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(this.ra, this.rb, t); } });
const ell = (bone, c, r, k = 0.05) => ({ bone, c, r: r.map((q) => q * K), k: k * K, d(x, y, z) { const px = (x - this.c[0]) / this.r[0], py = (y - this.c[1]) / this.r[1], pz = (z - this.c[2]) / this.r[2], k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / this.r[0], py / this.r[1], pz / this.r[2]); return k0 < 1e-6 ? -Math.min(...this.r) : k0 * (k0 - 1) / k1; } });
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const mir = (p, s) => [p[0] * s, p[1], p[2]];


// ================= how big he was =================
// (the outline of him in the flesh: nothing of this is drawn, but the ribs, the plates and the scraps all lie along it)
const M = [], Tm = [];
{ const t = (p) => { M.push(p); Tm.push(p); };
  t(ell('hips', s3(0, 1.0, -0.05), [0.205, 0.15, 0.165])); t(cap('spine', s3(0, 1.08, -0.05), s3(0.01, 1.34, -0.05), 0.175, 0.205, 0.09));
  t(ell('chest', s3(0, 1.55, -0.03), [0.29, 0.31, 0.235], 0.08)); t(ell('chest', s3(0.03, 1.80, -0.19), [0.33, 0.25, 0.25], 0.10)); t(ell('chest', s3(-0.16, 1.80, -0.27), [0.19, 0.22, 0.18], 0.07)); }
const blend = (L) => (x, y, z) => { let d = 1e9; for (const p of L) { const q = p.d(x, y, z); d = d > 1e8 ? q : smin(d, q, p.k); } return d; };
const torso = blend(Tm), X = (x) => x / K;
// from outside, straight in towards the middle of him at that height: where the flesh was (less `inn`)
const onto = (y, a, inn) => { const cz = -0.05 - 0.10 * ss(1.5, 1.9, y), dx = Math.sin(a), dz = Math.cos(a); for (let r = 0.60; r > 0.02; r -= 0.004) { const p = s3(dx * r, y, cz + dz * r); if (torso(...p) < -inn * K) return p; } return s3(0, y, cz); };

// ================= the parts: each a mesh of its own =================
// { bones: what it's made of (blended), carve: taken out of it, m: what it is (0 bone, 1 meat, 2 cloth, 3 deep inside), c: how fine, rough }
const PARTS = [], part = (o) => { PARTS.push({ m: 0, c: 0.017, rough: 1, ...o }); return o; };
// a long bone: the shaft, and a knuckle at each end
const long = (b, p, q, r, e0, e1 = e0, k = 0.05) => [cap(b, p, q, r, r, k), ell(b, p, [e0, e0 * 0.92, e0], k), ell(b, q, [e1, e1 * 0.92, e1], k)];
const mid = (a, b, t) => a.map((q, i) => lerp(q, b[i], t)), off = (p, x, y, z) => [p[0] + x * K, p[1] + y * K, p[2] + z * K];

// ---- ribs: eleven a side off the spine, round and down to the breastbone, thick as a wrist. Two of them were broken and never set
const RIBS = [];
for (const s of [1, -1]) for (let i = 0; i < 11; i++) {
  const y0 = 1.92 - i * 0.067, fl = i > 8, drop = 0.10 + i * 0.012, chain = [], last = fl ? (i === 9 ? 0.62 : 0.46) : 1, n = 13, snap = (s < 0 && i === 4) ? 0.60 : (s > 0 && i === 7) ? 0.72 : 1;
  for (let j = 0; j <= n; j++) { const t = j / n; if (t > Math.min(last, snap) + 1e-6) break; const a = s * lerp(Math.PI - 0.10, 0.20, t), y = y0 - drop * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2) + (t > 0.72 ? (t - 0.72) * (0.10 + i * 0.045) : 0), p = onto(y, a, 0.026); if (snap < 1 && t > snap - 0.16) { p[0] += s * (t - snap + 0.16) * 0.42 * K; p[1] -= (t - snap + 0.16) * 0.15 * K; } chain.push(p); }
  const L = []; for (let j = 1; j < chain.length; j++) { const t = j / n, r = (0.0245 - i * 0.0006) * lerp(1, 0.86, t) * (snap < 1 && j === chain.length - 1 ? 0.55 : 1); L.push(cap('chest', chain[j - 1], chain[j], (j === 1 ? 0.030 : r), r, 0.012)); } RIBS.push(L);
}
// (by height, in threes: neighbours never come near enough to run together)
for (const s of [0, 1]) for (let g = 0; g < 11; g++) part({ n: 'rib', bones: RIBS[s * 11 + g], c: 0.0150, rough: 0.8 });
part({ n: 'breastbone', bones: [cap('chest', onto(1.77, 0, 0.012), onto(1.60, 0, 0.018), 0.046, 0.034, 0.03), cap('chest', onto(1.60, 0, 0.018), onto(1.40, 0, 0.03), 0.036, 0.026, 0.03), ell('chest', onto(1.37, 0, 0.03), [0.022, 0.045, 0.016], 0.03)], c: 0.016 });
// what's behind them: what it had in there, gone to black
part({ n: 'inside', m: 3, bones: [{ bone: 'chest', k: 0.02 * K, d: (x, y, z) => smax(torso(x, y, z) + (0.094 + 0.05 * (fbm(x * 9, y * 9, z * 9, 3) - 0.5)) * K, (1.26 - X(y) + 0.10 * (fbm(x * 14, y * 3, z * 14, 3) - 0.5)) * K, 0.03) }], c: 0.030, box: [s3(-0.34, 1.16, -0.46), s3(0.34, 2.02, 0.20)] });

// ---- the spine: big blunt knuckles of it, and the spikes along its back
{ const C = [[1.00, -0.10], [1.10, -0.10], [1.20, -0.11], [1.31, -0.14], [1.43, -0.20], [1.55, -0.28], [1.67, -0.345], [1.79, -0.365], [1.90, -0.31], [1.965, -0.19], [1.965, -0.06]];
  const L = { hips: [], spine: [], chest: [] }; C.forEach(([y, z], i) => { const b = y > 1.42 ? 'chest' : y > 1.15 ? 'spine' : 'hips', nx = C[Math.min(C.length - 1, i + 1)], pv = C[Math.max(0, i - 1)], ty = nx[0] - pv[0], tz = nx[1] - pv[1], l = Math.hypot(ty, tz), ny = -tz / l, nz = ty / l, big = 1 + 0.2 * ss(1.3, 1.7, y);
    L[b].push(ell(b, s3(0, y, z), [0.062 * big, 0.045, 0.056 * big], 0.02)); const ux = i > 7 ? 1 : -1, oy = i > 8 ? 1 : ny * ux * -1, oz = i > 8 ? 0 : -Math.abs(nz);
    const len = (0.085 + 0.055 * ss(1.35, 1.75, y)), q = s3((i % 2 ? 0.012 : -0.01), y + (i > 8 ? len * 0.42 : i > 6 ? len * 0.75 : -0.012 + len * 0.2), z + (i > 8 ? -0.03 : i > 6 ? -len * 0.75 : -len)); L[b].push(cap(b, s3(0, y, z), q, 0.026, 0.013, 0.02), ell(b, q, [0.017, 0.022, 0.02], 0.02));
    for (const s of [1, -1]) L[b].push(cap(b, s3(0, y, z), s3(s * 0.105 * big, y + 0.015, z - 0.02), 0.022, 0.015, 0.02)); });
  for (const b in L) part({ n: 'spine', bones: L[b], c: 0.0165 }); }
// the neck: the same, only longer than it ought to be
{ const at = (t) => { const P = [[1.93, 0.07], [1.975, 0.16], [1.975, 0.25], [1.95, 0.335], [1.905, 0.42], [1.87, 0.485]], i = Math.min(4, Math.floor(t * 5)), u = t * 5 - i; return [lerp(P[i][0], P[i + 1][0], u), lerp(P[i][1], P[i + 1][1], u)]; }, L = { neck: [], neck2: [] };
  for (let i = 0; i < 7; i++) { const [y, z] = at(i / 6), b = z < 0.31 ? 'neck' : 'neck2'; L[b].push(ell(b, s3(0, y - 0.035, z), [0.052, 0.050, 0.036], 0.012), cap(b, s3(0, y - 0.03, z), s3((i % 2 - 0.5) * 0.014, y + 0.052, z - 0.03), 0.021, 0.011, 0.015)); for (const s of [1, -1]) L[b].push(cap(b, s3(0, y - 0.03, z), s3(s * 0.076, y - 0.045, z - 0.01), 0.019, 0.013, 0.015)); }
  for (const b in L) part({ n: 'neck', bones: L[b], c: 0.0125 }); }

// ---- hips
{ const L = [ell('hips', s3(0, 1.0, -0.155), [0.085, 0.11, 0.05], 0.04)];
  for (const s of [1, -1]) L.push(ell('hips', s3(s * 0.155, 1.075, -0.06), [0.055, 0.095, 0.135], 0.03), cap('hips', s3(s * 0.20, 1.14, 0.05), s3(s * 0.11, 1.13, -0.17), 0.032, 0.036, 0.03), cap('hips', s3(s * 0.15, 0.99, -0.02), s3(s * 0.02, 0.93, 0.065), 0.038, 0.030, 0.03), ell('hips', s3(s * 0.15, 0.98, -0.035), [0.072, 0.07, 0.07], 0.03), cap('hips', s3(s * 0.14, 0.95, -0.05), s3(s * 0.085, 0.865, -0.06), 0.036, 0.034, 0.03), cap('hips', s3(s * 0.085, 0.865, -0.06), s3(s * 0.03, 0.91, 0.05), 0.026, 0.024, 0.03));
  part({ n: 'hips', bones: L, c: 0.0185 }); }

for (const s of [1, -1]) {
  const n = s > 0 ? 'L' : 'R', w = s > 0 ? 1 : 1.12; // (its right side the heavier)
  const S = J['sh' + n], E = J['el' + n], W = J['wr' + n], up = 'up' + n, fo = 'fo' + n, ha = 'ha' + n, th = 'th' + n, si = 'si' + n, ft = 'ft' + n;
  // collar bone, shoulder blade: the blade lies over the hump, its ridge standing up off it
  part({ n: 'collar', bones: [cap('chest', s3(s * 0.045, 1.735, 0.165), s3(s * 0.17, 1.765, 0.160), 0.030, 0.026, 0.03), cap('chest', s3(s * 0.17, 1.765, 0.160), s3(s * 0.335, 1.845, 0.045), 0.026, 0.036, 0.03)], c: 0.016 });
  { const a = onto(1.93, s * 2.55, -0.012), b = onto(1.60, s * 2.62, -0.004), c = onto(1.88, s * 2.0, -0.012), o = s3(s * 0.345, 1.90, -0.05), pl = (x, y, z) => { // (a plate: a triangle of bone, thicker at its edges)
      const U = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], V2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], P2 = [x - a[0], y - a[1], z - a[2]], dt = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], uu = dt(U, U), uv = dt(U, V2), vv = dt(V2, V2), pu = dt(P2, U), pv = dt(P2, V2), D = uu * vv - uv * uv; let g = clamp((vv * pu - uv * pv) / D, 0, 1), h = clamp((uu * pv - uv * pu) / D, 0, 1); if (g + h > 1) { const q = g + h; g /= q; h /= q; }
      const e = Math.min(g, h, 1 - g - h); return Math.hypot(P2[0] - U[0] * g - V2[0] * h, P2[1] - U[1] * g - V2[1] * h, P2[2] - U[2] * g - V2[2] * h) - (0.019 + 0.010 * (1 - ss(0, 0.13, e))) * K * w; };
    part({ n: 'blade', bones: [{ bone: 'chest', k: 0.02 * K, d: pl }, cap('chest', mid(a, b, 0.32), mid(mid(a, b, 0.25), c, 0.72), 0.020, 0.028, 0.03), cap('chest', mid(mid(a, b, 0.25), c, 0.72), o, 0.030, 0.046, 0.04), ell('chest', o, [0.062, 0.036, 0.058], 0.03)], c: 0.017, box: [[Math.min(a[0], b[0], c[0], o[0]) - 0.1, b[1] - 0.1, Math.min(a[2], b[2], c[2]) - 0.1], [Math.max(a[0], b[0], c[0], o[0]) + 0.1, a[1] + 0.12, Math.max(a[2], c[2], o[2]) + 0.1]] }); }
  // upper arm: as thick as a thigh bone, the ball of it as big as a fist
  part({ n: 'upper arm', bones: [ell(up, off(S, 0, -0.005, 0), [0.096 * w, 0.088 * w, 0.092 * w], 0.05), cap(up, off(S, s * 0.012, -0.05, 0), mid(S, E, 0.5), 0.066 * w, 0.050 * w, 0.06), cap(up, mid(S, E, 0.5), mid(S, E, 0.96), 0.050 * w, 0.056 * w, 0.05), ell(up, mid(S, E, 0.30), [0.064 * w, 0.10, 0.060 * w], 0.05), ell(up, off(E, s * 0.036, 0.012, 0.0), [0.046 * w, 0.046, 0.050 * w], 0.03), ell(up, off(E, -s * 0.040, 0.012, 0.0), [0.050 * w, 0.046, 0.052 * w], 0.03)], c: 0.018 });
  // forearm: two of them, bowed apart, with light between
  { const p0 = off(E, s * 0.030, -0.035, 0.030), p1 = off(mid(E, W, 0.45), s * 0.020, 0, 0.062), p2 = off(W, s * 0.0, 0.035, 0.040), q0 = off(E, -s * 0.014, 0.045, -0.040), q1 = off(mid(E, W, 0.45), -s * 0.010, 0, -0.058), q2_ = off(W, s * 0.006, 0.035, -0.034);
    part({ n: 'radius', bones: [ell(fo, p0, [0.042, 0.034, 0.042], 0.03), cap(fo, p0, p1, 0.030 * w, 0.037 * w, 0.03), cap(fo, p1, p2, 0.037 * w, 0.040 * w, 0.03), ell(fo, p2, [0.040, 0.040, 0.046], 0.03)], c: 0.0158 });
    part({ n: 'ulna', bones: [ell(fo, q0, [0.050, 0.060, 0.044], 0.03), cap(fo, off(E, -s * 0.01, -0.03, -0.03), q1, 0.046 * w, 0.036 * w, 0.03), cap(fo, q1, q2_, 0.036 * w, 0.027, 0.03), ell(fo, q2_, [0.032, 0.036, 0.034], 0.03)], c: 0.0158 }); }
  // the hand: a heap of small bones at the wrist, four long ones, and fingers that come to a point
  { const L = []; for (const [x, y, z, r] of [[0, -0.006, 0.034, 0.028], [0.002, -0.006, -0.006, 0.028], [0.004, -0.010, -0.040, 0.023], [0, -0.040, 0.046, 0.025], [0.003, -0.042, 0.012, 0.026], [0.005, -0.040, -0.024, 0.024]]) L.push(ell(ha, off(W, s * x, y, z + 0.012), [r, r, r], 0.008));
    FING.forEach((f, i) => { const a = mir(f[0], s); L.push(cap(ha, off(W, s * 0.006, -0.06, 0.046 - i * 0.027), off(a, 0, 0.012, 0), 0.0195, 0.0165, 0.006), ell(ha, a, [0.0255, 0.027, 0.0245], 0.012)); }); const t0 = mir(THUMB[0], s); L.push(cap(ha, off(W, 0, -0.035, 0.055), t0, 0.022, 0.021, 0.01)); part({ n: 'hand', bones: L, c: 0.0112 });
    FING.forEach((f, i) => { const [a, b, c] = f.map((p) => mir(p, s)), m2 = mid(b, c, 0.50); part({ n: 'finger', bones: [ell(`f${i}a${n}`, mid(a, b, 0.07), [0.022, 0.022, 0.021], 0.012), cap(`f${i}a${n}`, a, b, 0.0155, 0.0140, 0.01), ell(`f${i}a${n}`, b, [0.0205, 0.020, 0.0195], 0.012)], c: 0.0105 });
      part({ n: 'finger', bones: [cap(`f${i}b${n}`, mid(b, c, 0.06), m2, 0.0155, 0.0130, 0.008), ell(`f${i}b${n}`, m2, [0.0175, 0.016, 0.0165], 0.01), cap(`f${i}b${n}`, m2, off(c, 0, -0.012, 0.004), 0.0135, 0.0040, 0.006)], c: 0.0100 }); });
    { const [a, b, c] = THUMB.map((p) => mir(p, s)); part({ n: 'thumb', bones: [cap('ta' + n, a, b, 0.019, 0.017, 0.01), ell('ta' + n, b, [0.0235, 0.022, 0.023], 0.012)], c: 0.0108 }); part({ n: 'thumb', bones: [cap('tb' + n, b, mid(b, c, 0.5), 0.0185, 0.016, 0.01), cap('tb' + n, mid(b, c, 0.45), off(c, 0, -0.01, 0), 0.016, 0.0045, 0.008)], c: 0.0105 }); } }
  // legs
  const Hp = J['hip' + n], Kn = J['knee' + n], An = J['ank' + n];
  part({ n: 'thigh', bones: [ell(th, off(Hp, 0, 0, 0), [0.066, 0.064, 0.066], 0.03), cap(th, Hp, off(Hp, s * 0.085, -0.05, 0.01), 0.044, 0.056, 0.03), cap(th, off(Hp, s * 0.080, -0.06, 0.012), off(Kn, s * 0.004, 0.05, -0.02), 0.054, 0.050, 0.05), ell(th, off(Kn, s * 0.032, 0.026, -0.022), [0.044, 0.048, 0.054], 0.03), ell(th, off(Kn, -s * 0.032, 0.026, -0.022), [0.046, 0.048, 0.056], 0.03)], c: 0.018 });
  part({ n: 'shin', bones: [ell(si, off(Kn, 0, 0.012, 0.050), [0.040, 0.046, 0.026], 0.008), ell(si, off(Kn, 0, -0.050, -0.012), [0.075, 0.036, 0.056], 0.03), cap(si, off(Kn, 0, -0.06, 0.0), off(An, -s * 0.008, 0.03, 0.006), 0.050, 0.034, 0.04), ell(si, off(An, -s * 0.022, 0.012, 0.004), [0.034, 0.04, 0.036], 0.03)], c: 0.0175 });
  part({ n: 'shin', bones: [cap(si, off(Kn, s * 0.066, -0.065, -0.035), off(An, s * 0.040, 0.02, -0.005), 0.0215, 0.0205, 0.02), ell(si, off(An, s * 0.040, 0.0, -0.002), [0.024, 0.036, 0.026], 0.02)], c: 0.0158 });
  { const L = [ell(ft, off(An, 0, -0.035, 0.0), [0.040, 0.036, 0.046], 0.02), cap(ft, off(An, 0, -0.045, 0.0), s3(s * 0.20, 0.050, -0.115), 0.036, 0.044, 0.03), ell(ft, s3(s * 0.205, 0.062, 0.02), [0.046, 0.034, 0.042], 0.02)]; for (let t = 0; t < 5; t++) { const x0 = 0.176 + t * 0.014, x1 = 0.160 + t * 0.0255, z1 = 0.155 - Math.abs(t - 0.8) * 0.012; L.push(cap(ft, s3(s * x0, 0.058, 0.03), s3(s * x1, 0.034, z1), 0.0165, 0.0155, 0.006), ell(ft, s3(s * x1, 0.034, z1), [0.0185, 0.0185, 0.0185], 0.008), cap(ft, s3(s * x1, 0.032, z1), s3(s * (x1 + 0.004), 0.016, z1 + (t ? 0.060 : 0.072)), t ? 0.0140 : 0.019, 0.0045, 0.006)); } part({ n: 'foot', bones: L, c: 0.0130 }); }

  // ---- what's left of the meat: strings of it, torn off short, drawn tight from bone to bone
  const meat = (bones, seed, keep, o = {}) => part({ n: 'meat', m: 1, seed, c: 0.0165, rough: 0.5, bones: bones.map((b) => ({ ...b, d: ((f) => function (x, y, z) { const q = f.call(b, x, y, z); if (q > 0.05) return q; const a = fbm(x * 34 + seed, y * 2.2 + seed * 2, z * 34, 2), str = a * 0.68 + fbm(x * 9 + seed, y * 4.5, z * 9 + seed, 2) * 0.32, e = b.c ? ss(0.30, 1.0, Math.abs(y - b.c[1]) / (b.r[1] * K)) : 0; return smax(q + (a - 0.45) * 0.075, (keep + e * 0.17 - str) * 0.16, 0.008); })(b.d) })), ...o });
  meat([ell(up, s3(s * 0.385, 1.68, 0.0), [0.126 * w, 0.24, 0.126 * w], 0.05)], s > 0 ? 3 : 17, s > 0 ? 0.49 : 0.44); meat([ell(up, s3(s * 0.45, 1.44, 0.03), [0.074 * w, 0.25, 0.082 * w], 0.04)], s > 0 ? 13 : 27, s > 0 ? 0.49 : 0.45);
  meat([cap('chest', s3(s * 0.28, 1.87, -0.06), s3(s * 0.06, 1.95, 0.12), 0.098 * w, 0.070, 0.05)], s > 0 ? 120 : 131, 0.47);
  meat([ell(fo, s3(s * 0.535, 1.03, 0.0), [0.084 * w, 0.27, 0.104 * w], 0.04)], s > 0 ? 8 : 29, s > 0 ? 0.47 : 0.50);
  meat([ell(th, s3(s * 0.185, 0.80, 0.0), [0.106, 0.28, 0.108], 0.05)], s > 0 ? 41 : 52, 0.47);
  meat([ell(si, s3(s * 0.20, 0.38, -0.035), [0.066, 0.22, 0.066], 0.04)], s > 0 ? 61 : 72, 0.47);
  // across the joints, and between the ribs
  const cord = (p, q, r, b0, b1) => part({ n: 'cord', m: 1, seed: 5, c: 0.0125, rough: 0.5, bones: [cap(b0, p, mid(p, q, 0.5), r, r * 0.62, 0.01), cap(b1, mid(p, q, 0.5), q, r * 0.62, r, 0.01)], soft: [b0, b1, p, q] });
  cord(s3(s * 0.20, 1.72, 0.14), s3(s * 0.40, 1.60, 0.045), 0.020, 'chest', up); cord(s3(s * 0.15, 1.64, 0.16), s3(s * 0.405, 1.565, 0.05), 0.016, 'chest', up); cord(s3(s * 0.27, 1.60, -0.16), s3(s * 0.41, 1.58, -0.06), 0.020, 'chest', up);
  cord(s3(s * 0.50, 1.33, 0.045), s3(s * 0.545, 1.10, 0.055), 0.014, up, fo); cord(s3(s * 0.49, 1.34, -0.075), s3(s * 0.52, 1.22, -0.10), 0.018, up, fo);
  for (let i = 0; i < 3; i++) cord(s3(s * (0.575 + i * 0.003), 0.76, 0.085 - i * 0.045), s3(s * 0.605, 0.50, 0.135 - i * 0.055), 0.0095, fo, ha);
  cord(s3(s * 0.185, 0.64, 0.085), s3(s * 0.20, 0.44, 0.105), 0.019, th, si); cord(s3(s * 0.17, 0.62, -0.03), s3(s * 0.19, 0.44, -0.04), 0.015, th, si); cord(s3(s * 0.20, 0.30, -0.055), s3(s * 0.20, 0.07, -0.115), 0.015, si, ft);
  cord(s3(s * 0.09, 1.84, 0.13), s3(s * 0.060, 1.895, 0.34), 0.017, 'chest', 'neck'); cord(s3(s * 0.060, 1.895, 0.33), s3(s * 0.062, 1.83, 0.53), 0.014, 'neck', 'neck2');
  cord(s3(s * 0.10, 1.36, -0.02), s3(s * 0.15, 1.12, 0.0), 0.026, 'spine', 'hips'); cord(s3(s * 0.15, 1.45, 0.06), s3(s * 0.17, 1.12, 0.06), 0.017, 'chest', 'hips');
}
// over the ribs, in rags: his right side more than his left
for (const [seed, keep, sgn] of [[90, 0.60, 1], [104, 0.555, -1]]) part({ n: 'hide', m: 1, seed, c: 0.019, rough: 0.5, box: [s3(sgn > 0 ? 0.03 : -0.42, 1.18, -0.50), s3(sgn > 0 ? 0.42 : -0.03, 2.06, 0.26)], bones: [{ bone: 'chest', k: 0.02 * K, d: (x, y, z) => { const q = torso(x, y, z); if (Math.abs(q) > 0.08) return Math.abs(q) - 0.03; const a = Math.atan2(x, z), str = fbm(x * 8 + seed, y * 8, z * 8 + seed, 3) * 0.7 + fbm(a * 3 + seed, y * 34, 0.5, 2) * 0.3; return smax(Math.abs(q + 0.018 * K) - 0.017 * K, (keep - str) * 0.25, 0.012); } }] });
// what's left of his trousers, hung on the hips, and a strip of shirt
const rag = (x, y, z) => { x = X(x); y = X(y); z = X(z); const n = fbm(x * 15 + 3, y * 1.6, z * 15, 3) - 0.5; return Math.min(1 - ss(1.07, 1.10, y + n * 0.10), ss(0.74, 0.77, y + n * 1.25 + (x > 0 ? 0.06 : -0.10))) * (1 - ss(0.56, 0.58, fbm(x * 9, y * 4 + 5, z * 9, 3))); };
{ const L = [ell('hips', s3(0, 1.0, -0.05), [0.222, 0.155, 0.185])]; for (const s of [1, -1]) L.push(cap('th' + (s > 0 ? 'L' : 'R'), s3(s * 0.165, 0.95, -0.03), s3(s * 0.20, 0.50, 0.05), 0.135, 0.108, 0.05)); const f = blend(L);
  part({ n: 'rags', m: 2, c: 0.019, rough: 0.4, by: L, box: [s3(-0.36, 0.42, -0.28), s3(0.36, 1.16, 0.20)], bones: [{ bone: 'hips', k: 0.02 * K, d: (x, y, z) => { const q = f(x, y, z); if (Math.abs(q) > 0.09) return Math.abs(q) - 0.04; const fold = (fbm(X(x) * 6, X(y) * 3, X(z) * 6, 3) - 0.5) * 0.06 + Math.sin(Math.atan2(x, z) * 9 + X(y) * 5) * 0.008; return smax(Math.abs(q + fold) - 0.0125 * K, (0.5 - rag(x, y, z)) * 0.05, 0.008); } }] }); }

// ================= the head =================
const H = J.head, h3 = (x, y, z) => [H[0] + x * K, H[1] + y * K, H[2] + z * K], arch = (x) => grinZ(x) - 0.013, TY = -0.050;
// A man's skull and nothing else, half as big again as it should be. What keeps it a man's (left alone, all of these drift toward an ape's):
// the forehead goes straight up off the eyes and is round, with no shelf of bone over them; from the forehead to the teeth it's one flat
// wall, the mouth no further out than the brow; the nose is a narrow hole with a point at the top; the cheekbones are thin and stand well clear of the temples; and it ends in a chin
const SK = [ell('head', h3(0, 0.094, 0.040), [0.0985, 0.098, 0.124], 0.03), ell('head', h3(0, 0.034, -0.008), [0.066, 0.052, 0.060], 0.05), ell('head', h3(0, 0.100, 0.104), [0.0790, 0.0800, 0.0905], 0.05), ell('head', h3(0, 0.000, 0.060), [0.056, 0.050, 0.080], 0.04), ell('head', h3(0, -0.018, 0.140), [0.040, 0.050, 0.046], 0.03), cap('head', h3(0, 0.050, 0.180), h3(0, 0.016, 0.199), 0.0090, 0.0068, 0.014), ell('head', h3(0, -0.036, 0.192), [0.0050, 0.0045, 0.0110], 0.006)];
for (const s of [1, -1]) SK.push(
  cap('head', h3(s * 0.070, 0.056, 0.160), h3(s * 0.044, 0.063, 0.177), 0.0085, 0.0090, 0.014), cap('head', h3(s * 0.044, 0.063, 0.177), h3(s * 0.012, 0.052, 0.184), 0.0090, 0.0095, 0.014), // (over the eye: an edge, no more)
  cap('head', h3(s * 0.0745, 0.056, 0.155), h3(s * 0.0745, 0.006, 0.152), 0.0078, 0.0088, 0.012), // (the outside of it)
  cap('head', h3(s * 0.0715, 0.000, 0.157), h3(s * 0.044, -0.0035, 0.172), 0.0095, 0.0080, 0.012), cap('head', h3(s * 0.044, -0.0035, 0.172), h3(s * 0.0195, 0.014, 0.181), 0.0080, 0.0075, 0.012), // (under it)
  cap('head', h3(s * 0.0165, 0.030, 0.180), h3(s * 0.0235, -0.022, 0.1845), 0.0070, 0.0085, 0.012), // (down beside the nose)
  ell('head', h3(s * 0.0680, -0.006, 0.156), [0.0185, 0.0135, 0.0165], 0.012), cap('head', h3(s * 0.0780, -0.004, 0.145), h3(s * 0.1010, 0.003, 0.085), 0.0095, 0.0086, 0.010), ell('head', h3(s * 0.0660, 0.030, 0.126), [0.0110, 0.0400, 0.0330], 0.014), cap('head', h3(s * 0.1010, 0.003, 0.085), h3(s * 0.0900, 0.010, 0.026), 0.0086, 0.0120, 0.014), // (the cheekbone, and the thin bar back from it)
  cap('head', h3(s * 0.0580, -0.012, 0.156), h3(s * 0.0410, TY + 0.010, 0.153), 0.0095, 0.0085, 0.014), ell('head', h3(s * 0.083, -0.022, 0.018), [0.014, 0.026, 0.016], 0.012));
for (let i = -5; i < 5; i++) { const a = i / 5 * GRIN_W, b = (i + 1) / 5 * GRIN_W; SK.push(cap('head', h3(a, TY + 0.001, arch(a) - 0.004), h3(b, TY + 0.001, arch(b) - 0.004), 0.0098, 0.0098, 0.014)); }
const skullB = blend(SK), rot = (c, r, az, ax = 0) => { const e = ell('head', [0, 0, 0], r, 0), ca = Math.cos(az), sa = Math.sin(az), cx = Math.cos(ax), sx = Math.sin(ax); return (x, y, z) => { let u = x - c[0], v = y - c[1], w = z - c[2]; const u1 = ca * u + sa * v, v1 = -sa * u + ca * v; const v2 = cx * v1 + sx * w, w2 = -sx * v1 + cx * w; return e.d(u1, v2, w2); }; };
// (the sockets: big, a little square, hanging down at the outside, and nothing in them: they go in a hand's breadth and come to a point)
// (and cut off along the top, a bit lower toward the nose: that's all the frown it has)
const lid = (f) => (x, y, z) => smax(f(x, y, z), (y - H[1]) - (0.0455 + 0.26 * (Math.abs(x) / K - 0.016)) * K, 0.006), HOLES = [], hole = (f, k) => { HOLES.push(f); return [f, k]; };
const CUT = []; for (const s of [1, -1]) CUT.push(hole(lid(rot(h3(s * 0.0420, 0.0330, 0.180), [0.0285, 0.0285, 0.066], -s * 0.10)), 0.004), hole(lid(rot(h3(s * 0.0500, 0.0235, 0.178), [0.0225, 0.0235, 0.046], -s * 0.5)), 0.005), hole(rot(h3(s * 0.0340, 0.0290, 0.140), [0.0200, 0.0200, 0.060], 0), 0.006), hole(rot(h3(s * 0.0095, -0.0215, 0.206), [0.0088, 0.0125, 0.060], s * 0.35), 0.003),
  [rot(h3(s * 0.118, 0.046, 0.112), [0.0320, 0.054, 0.046], 0), 0.014], [rot(h3(s * 0.079, -0.047, 0.126), [0.0265, 0.0335, 0.042], 0), 0.010]);
CUT.push(hole(rot(h3(0, -0.0080, 0.206), [0.0088, 0.0215, 0.056], 0), 0.005), [rot(h3(0, -0.086, 0.100), [0.040, 0.046, 0.078], 0), 0.008]);
// (stove in above the left eye, a long time ago, and the crack that ran from it)
CUT.push([(x, y, z) => rot(h3(0.050, 0.140, 0.140), [0.024, 0.019, 0.040], 0.5)(x, y, z) + (fbm(x * 55, y * 55, z * 55, 2) - 0.5) * 0.022, 0.003]);
const CRACK = [[0.034, 0.128], [0.024, 0.116], [0.027, 0.104], [0.013, 0.092], [0.016, 0.079], [0.006, 0.068]], crack = (x, y, z) => { const u = (x - H[0]) / K, v = (y - H[1]) / K; if ((z - H[2]) / K < 0.10) return 1; let d = 9; for (let i = 1; i < CRACK.length; i++) { const [a, b] = CRACK[i - 1], [c, e] = CRACK[i], t = clamp(((u - a) * (c - a) + (v - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2), 0, 1); d = Math.min(d, Math.hypot(u - lerp(a, c, t), v - lerp(b, e, t)) - 0.0024 * (1 - 0.6 * (i - 1 + t) / 5)); } return d; };
const gnaw = (x, y, z) => (fbm(x * 42, y * 42, z * 42, 3) - 0.5) * 0.0042;
const skull = (x, y, z) => { let d = skullB(x, y, z); if (d > 0.06) return d; d += gnaw(x, y, z); for (const [f, k] of CUT) d = smax(d, -f(x, y, z), k * K); { const c = crack(x, y, z) * K; if (c < 0.01) d = smax(d, Math.min(-c, d + 0.008), 0.002); }
  // the roots of its teeth, showing through the bone over them
  const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K; if (w > 0.11 && v < -0.024 && v > -0.07) d -= 0.0026 * K * Math.cos(u / 0.0105 * 2 * Math.PI + Math.PI) * ss(-0.026, -0.042, v); return d; };
part({ n: 'skull', f: skull, head: true, bones: SK, c: 0.0074, box: [h3(-0.13, -0.10, -0.13), h3(0.13, 0.215, 0.225)] });
// the jaw: a man's, narrow and a bit too long, down to a chin, and not quite on straight
const JW = []; for (const s of [1, -1]) JW.push(ell('jaw', h3(s * 0.086, -0.003, 0.052), [0.013, 0.010, 0.0095], 0.010), cap('jaw', h3(s * 0.086, -0.006, 0.052), h3(s * 0.0775, -0.086, 0.066), 0.0090, 0.0115, 0.014), cap('jaw', h3(s * 0.080, 0.006, 0.090), h3(s * 0.0765, -0.066, 0.086), 0.0060, 0.0120, 0.018), cap('jaw', h3(s * 0.0775, -0.090, 0.068), h3(s * 0.051, -0.1230, 0.136), 0.0125, 0.0135, 0.016), cap('jaw', h3(s * 0.051, -0.1230, 0.136), h3(s * 0.018, -0.1420, 0.175), 0.0135, 0.0145, 0.018), ell('jaw', h3(s * 0.0135, -0.1530, 0.1830), [0.0150, 0.0115, 0.0110], 0.012));
for (let i = -4; i < 4; i++) { const g = GRIN_W * 0.94, a = i / 4 * g, b = (i + 1) / 4 * g; JW.push(cap('jaw', h3(a * 0.55, -0.1330, arch(a * 0.55) - 0.013), h3(b * 0.55, -0.1330, arch(b * 0.55) - 0.013), 0.0125, 0.0125, 0.016), cap('jaw', h3(a, -0.1120, arch(a) - 0.008), h3(b, -0.1120, arch(b) - 0.008), 0.0092, 0.0092, 0.016)); }
const jawB = blend(JW), jawF = (x, y, z) => { const d = jawB(x, y, z); if (d > 0.06) return d; const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K; return d + gnaw(x, y, z) - (w > 0.12 ? 0.0014 * K * Math.cos(u / 0.0098 * 2 * Math.PI) * ss(-0.124, -0.114, v) : 0); };
part({ n: 'jaw', f: jawF, head: true, bones: JW, c: 0.0074, box: [h3(-0.115, -0.185, 0.015), h3(0.115, 0.03, 0.225)] });
// what holds it on: meat at the corners, stretched, and some of his scalp
const scrap = (bones, seed, keep, o) => part({ n: 'scrap', m: 1, seed, head: true, c: 0.0085, rough: 0.35, bones: bones.map((b) => ({ ...b, d: ((f) => function (x, y, z) { const q = f.call(this, x, y, z); if (q > 0.03) return q; const str = fbm(x * 60 + seed, y * 14, z * 60, 3); return smax(q, (keep - str) * 0.07, 0.005); })(b.d) })), ...o });
for (const s of [1, -1]) { const p = h3(s * 0.083, 0.004, 0.100), q = h3(s * 0.070, -0.098, 0.100); scrap([cap('head', p, mid(p, q, 0.5), 0.0125, 0.0100, 0.01), cap('jaw', mid(p, q, 0.5), q, 0.0100, 0.0150, 0.01)], s > 0 ? 11 : 23, 0.40, { soft: ['head', 'jaw', p, q] }); }
part({ n: 'scalp', m: 1, seed: 33, head: true, c: 0.0105, rough: 0.35, box: [h3(-0.14, 0.0, -0.14), h3(0.14, 0.24, 0.12)], bones: [{ bone: 'head', k: 0.01, d: (x, y, z) => { const q = skullB(x, y, z); if (Math.abs(q) > 0.05) return Math.abs(q); const str = fbm(x * 15 + 33, y * 15, z * 15, 4) - ss(0.03, 0.12, (z - H[2]) / K) * 0.3; return smax(Math.abs(q - 0.002) - 0.0085, (0.545 - str) * 0.16, 0.005); } }] });

// ================= surface nets =================
function mesh(f, lo, hi, c) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / c) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  // (coarse first, so the empty parts aren't worked out)
  const S = 4; for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const q = f(lo[0] + (i + 1.5) * c, lo[1] + (j + 1.5) * c, lo[2] + (k + 1.5) * c), far = Math.abs(q) > c * S * 1.5 + 0.05;
    for (let a = 0; a < S && k + a < nz; a++) for (let b = 0; b < S && j + b < ny; b++) for (let e = 0; e < S && i + e < nx; e++) V[id(i + e, j + b, k + a)] = far ? q : f(lo[0] + (i + e) * c, lo[1] + (j + b) * c, lo[2] + (k + a) * c);
  }
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, sx = 0, sy = 0, sz = 0, cnt = 0; const g = []; for (let q = 0; q < 8; q++) { const val = V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; g.push(val); if (val < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a) continue; if ((g[a] < 0) === (g[b] < 0)) continue; const t = g[a] / (g[a] - g[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); cnt++; }
    vi[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / cnt) * c, lo[1] + (j + sy / cnt) * c, lo[2] + (k + sz / cnt) * c);
  }
  const quad = (a, b, e, d, flip) => { if (a < 0 || b < 0 || e < 0 || d < 0) return; flip ? idx.push(a, e, b, a, d, e) : idx.push(a, b, e, a, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[id(i, j, k)] < 0;
    if (a !== V[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !a);
    if (a !== V[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !a);
    if (a !== V[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !a);
  }
  return { pos, idx };
}
// ---- fewer triangles where it's flat: edges folded up, the one that changes the shape least first, down to `keep` of them
function thin(M, keep) {
  const n = M.pos.length / 3, P = Float64Array.from(M.pos), Q = new Float64Array(n * 10), T = []; for (let i = 0; i < M.idx.length; i += 3) T.push([M.idx[i], M.idx[i + 1], M.idx[i + 2]]);
  const of = [...Array(n)].map(() => new Set()), nrm = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  T.forEach((t, k) => { const m = nrm(...t), l = Math.hypot(...m) || 1e-12, a = m[0] / l, b = m[1] / l, c = m[2] / l, d = -(a * P[t[0] * 3] + b * P[t[0] * 3 + 1] + c * P[t[0] * 3 + 2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (const v of t) { of[v].add(k); for (let i = 0; i < 10; i++) Q[v * 10 + i] += q[i] * l; } });
  const err = (a, b, x, y, z) => { const q = (i) => Q[a * 10 + i] + Q[b * 10 + i]; return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9); };
  const ver = new Int32Array(n), dead = new Uint8Array(n), gone = new Uint8Array(T.length), H = [], up = (i) => { while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const t = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return t; };
  const push = (a, b) => { let best = null; for (const t of [0.5, 0, 1]) { const x = lerp(P[a * 3], P[b * 3], t), y = lerp(P[a * 3 + 1], P[b * 3 + 1], t), z = lerp(P[a * 3 + 2], P[b * 3 + 2], t), e = err(a, b, x, y, z); if (!best || e < best[0] - 1e-15) best = [e, a, b, ver[a], ver[b], x, y, z]; } const L = (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2; best[0] += L * 1.5e-7; H.push(best); up(H.length - 1); };
  const ring = (v) => { const r = new Set(); for (const k of of[v]) for (const q of T[k]) if (q !== v) r.add(q); return r; };
  const seen = new Set(); for (const t of T) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) { const k = a < b ? a * n + b : b * n + a; if (!seen.has(k)) { seen.add(k); push(a, b); } }
  let left = T.length; const want = T.length * keep;
  while (left > want && H.length) {
    const [, a, b, va, vb, x, y, z] = pop(); if (dead[a] || dead[b] || ver[a] !== va || ver[b] !== vb) continue; const ra = ring(a), rb = ring(b); let com = 0; for (const q of ra) if (rb.has(q)) com++; if (com !== 2) continue;
    let bad = false; const old = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], K2 = []; for (const v of [a, b]) for (const k of of[v]) if (!(T[k].includes(a) && T[k].includes(b))) K2.push([k, nrm(...T[k])]);
    for (const v of [a, b]) { P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; } for (const [k, m] of K2) { const q = nrm(...T[k]), d = q[0] * m[0] + q[1] * m[1] + q[2] * m[2]; if (d < 0.35 * Math.hypot(...q) * Math.hypot(...m)) { bad = true; break; } }
    if (bad) { [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]] = old; continue; }
    dead[b] = 1; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i]; for (const k of [...of[b]]) { if (T[k].includes(a)) { gone[k] = 1; left--; for (const q of T[k]) of[q].delete(k); } else { T[k] = T[k].map((q) => (q === b ? a : q)); of[a].add(k); } } of[b].clear(); ver[a]++; for (const q of ring(a)) push(a, q);
  }
  const id = new Int32Array(n).fill(-1), pos = [], idx = []; T.forEach((t, k) => { if (gone[k]) return; for (const v of t) { if (id[v] < 0) { id[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } idx.push(id[v]); } }); return { pos, idx };
}
const norm = (f, x, y, z, e = 0.004) => { const nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l]; };

const all = { pos: [], nor: [], idx: [], col: [], si: [], sw: [] };
// ---- colour: old bone, stained and filthy in every hollow; blood dried black-brown, and some that isn't dry. The fourth number is how it shines
const mix = (a, b, t) => a.map((q, i) => lerp(q, b[i], clamp(t, 0, 1)));
const BONE = [0.40, 0.335, 0.235], OLD = [0.185, 0.130, 0.078], GRIME = [0.055, 0.040, 0.030], DRY = [0.070, 0.020, 0.014], WET = [0.105, 0.0055, 0.0045], MEAT = [0.135, 0.040, 0.030], JERK = [0.085, 0.034, 0.024], SLACK = [0.050, 0.050, 0.058], DEEP = [0.040, 0.010, 0.010];
const tint = (P, x, y, z, N, ao) => {
  const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K, b = fbm(x * 7, y * 7, z * 7, 4), f = fbm(x * 24 + 5, y * 24, z * 24, 3), run = fbm(x * 21 + 3, y * 3.2 + 1, z * 21, 3), up = N[1]; let c, g, VOID = 0;
  if (P.m === 3) { c = mix(DEEP, GRIME, b); g = 0.34; return [...c.map((q) => q * lerp(0.35, 1, ao)), g]; }
  if (P.m === 2) { c = mix(SLACK, [0.085, 0.075, 0.062], f); c = mix(c, DRY, ss(0.48, 0.60, b) * 0.8); return [...c.map((q) => q * lerp(0.3, 1, ao)), 0.92]; }
  if (P.m === 1) { const wet = ss(0.50, 0.60, fbm(x * 11 + P.seed, y * 5, z * 11, 3)); c = mix(mix(JERK, MEAT, f), WET, wet * 0.7); c = mix(c, [0.24, 0.165, 0.11], ss(0.62, 0.74, run) * 0.5); g = lerp(0.62, 0.16, wet); return [...c.map((q) => q * lerp(0.35, 1, ao)), g]; }
  c = mix(BONE, OLD, ss(0.40, 0.66, b) * 0.85 + (f - 0.5) * 0.5); g = 0.80; c = mix(c, GRIME, (1 - ss(0.35, 0.85, ao)) * 0.85); c = mix(c, GRIME, ss(0.60, 0.72, f) * 0.45);
  // blood: where it ran, where it lay, where it put its hands
  let bl = ss(0.545, 0.60, run) * 0.9, wt = ss(0.62, 0.66, run);
  const ext = Math.max(Math.abs(X(x)) > 0.42 ? 1 - ss(0.55, 0.95, X(y)) : 0, X(y) < 0.25 ? 0.6 * (1 - ss(0.1, 0.25, X(y))) : 0); bl = Math.max(bl, ss(0.30, 0.80, ext * 0.9 + (b - 0.5) * 1.7 + (f - 0.5) * 0.6)); wt = Math.max(wt, ss(0.72, 1.0, ext * 0.8 + (fbm(x * 15, y * 6, z * 15, 3) - 0.5) * 1.6) * 0.9);
  if (P.n === 'collar') { bl = Math.max(bl, 0.45 + 0.9 * (f - 0.3)); c = mix(c, GRIME, 0.35); }
  if (P.n === 'rib' || P.n === 'breastbone') bl = Math.max(bl, ss(0.50, 0.60, fbm(x * 6 + 50, y * 4, z * 6, 3)) * 0.85);
  if (P.head) { // round the mouth and down the chin; out of its eyes; the crown cleaner, so that it catches the light
    const drip = fbm(u * 95 + 7, v * 5, 0.5, 2), m = ss(0.0, 0.06, -v - 0.055) * ss(0.03, 0.12, w) * 0.55, tr = EYES.map((q) => ss(0.012, 0.004, Math.abs(u - q[0] / K * 1.12 - Math.sin(v * 90) * 0.003)) * ss(0.03, 0.005, v) * ss(-0.075, -0.03, v) * ss(0.08, 0.12, w)).reduce((a, q) => Math.max(a, q), 0);
    bl = Math.max(bl * 0.75, ss(0.36, 0.56, m + (drip - 0.5) * 1.1), tr * 0.95 * ss(0.30, 0.45, drip + 0.1)); wt = Math.max(ss(0.66, 0.70, run), ss(0.64, 0.80, m + (drip - 0.5) * 1.1), tr * 0.35); const q = P.n === 'skull' ? Math.min(...HOLES.map((f) => Math.abs(f(x, y, z)))) / K : 9, deep = -skullB(x, y, z) / K, inn = ss(0.008, 0.004, q); c = mix(c, GRIME, 0.9 * ss(0.016, 0.002, q)); c = mix(c, OLD, 0.75 * ss(0.44, 0.60, fbm(u * 26, v * 26, w * 26 + 3, 4))); c = mix(c, GRIME, 0.55 * ss(0.54, 0.66, fbm(u * 60 + 9, v * 44, w * 60, 3))); { const W = 0.018 + 0.30 * Math.max(0, 0.140 - v) * 0.5, o = ss(W, W * 0.35, Math.abs(u - 0.044 - 0.010 * Math.sin(v * 40))) * ss(0.160, 0.145, v) * ss(0.07, 0.11, w), d2 = fbm(u * 120 + 31, v * 6 + 4, 0.5, 3); bl = Math.max(bl, ss(0.40, 0.56, o * 0.40 + d2 * 0.50)); wt = Math.max(wt, ss(0.56, 0.64, o * 0.40 + d2 * 0.50) * 0.8); }
    // (inside its eyes and its nose: black, nothing. A dead zero, which the shader in hulk.js keeps from shining whatever light is on it)
    { const rim = 0.187 - 5.5 * u * u, k = ss(0, 0.7, Math.max(inn * Math.max(ss(0.0025, 0.009, deep), ss(rim - 0.003, rim - 0.013, w)), ss(0.016, 0.009, q) * ss(rim - 0.010, rim - 0.018, w)) * ss(0.02, 0.05, w)); bl *= 1 - k; wt *= 1 - ss(0.1, 0.5, k); VOID = k; }
    if (v < -0.045 && w < arch(Math.abs(u)) - 0.022 && Math.abs(u) < GRIN_W && P.n === 'skull') { c = DEEP; g = 0.45; }
    if (crack(x, y, z) < 0.0012) { c = mix(c, DEEP, 0.9); } if (Math.hypot(u - 0.050, v - 0.140, w - 0.150) < 0.029 + (f - 0.5) * 0.01) { c = mix(c, DEEP, 0.9); g = 0.4; }
  }
  c = mix(c, DRY, bl); g = lerp(g, 0.50, bl); c = mix(c, WET, wt); g = lerp(g, 0.07, wt);
  return [...c.map((q) => q * lerp(0.30, 1, ao) * (1 - VOID)), lerp(g, 1, VOID)];
};
// everything together, for how shut in a place is
for (const P of PARTS) { if (!P.f) { const L = P.bones, g = blend(L), r = P.rough * (P.m ? 0 : 1); P.f = (x, y, z) => { const d = g(x, y, z); if (d > 0.05 || !r) return d; return d + ((fbm(x * 26, y * 26, z * 26, 3) - 0.5) * 0.0105 + (fbm(x * 60, y * 9, z * 60, 2) - 0.5) * 0.004) * r; }; }
  if (!P.box) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of P.bones) { const pts = q.a ? [[q.a, q.ra], [q.b, q.rb]] : [[q.c, Math.max(...q.r)]]; for (const [p, r] of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r - 0.02); hi[i] = Math.max(hi[i], p[i] + r + 0.02); } } P.box = [lo, hi]; } }
const near1 = (P, x, y, z, m) => x > P.box[0][0] - m && x < P.box[1][0] + m && y > P.box[0][1] - m && y < P.box[1][1] + m && z > P.box[0][2] - m && z < P.box[1][2] + m;
const scene = (x, y, z, m) => { let d = m + 0.05; for (const P of PARTS) if (near1(P, x, y, z, m)) d = Math.min(d, P.f(x, y, z)); return d; };
const KEEP = { skull: 0.58, jaw: 0.54, scrap: 0.4, scalp: 0.34, meat: 0.235, cord: 0.20, hide: 0.22, inside: 0.25, rags: 0.30, finger: 0.36, thumb: 0.3, rib: 0.235, spine: 0.28, neck: 0.34, blade: 0.22, collar: 0.25 };
const t0 = Date.now(), FINE = +(process.argv[2] || 1), tot = {};
for (const P of PARTS) {
  const c = P.c * FINE, pad = c * 2, Ms = thin(mesh(P.f, P.box[0].map((q) => q - pad), P.box[1].map((q) => q + pad), c), P.keep || KEEP[P.n] || 0.26), n = Ms.pos.length / 3, o0 = all.pos.length / 3, name = P.n; tot[name] = (tot[name] || 0) + n;
  for (let i = 0; i < n; i++) {
    const x = Ms.pos[i * 3], y = Ms.pos[i * 3 + 1], z = Ms.pos[i * 3 + 2], N = norm(P.f, x, y, z, P.head ? 0.003 : 0.005); let ao = 0; for (const h of P.head ? [0.012, 0.03, 0.06, 0.1] : [0.02, 0.05, 0.1, 0.16]) ao += Math.max(0, h - scene(x + N[0] * h, y + N[1] * h, z + N[2] * h, h)) / h; ao = clamp(1 - ao / 4, 0.08, 1);
    all.pos.push(x, y, z); all.nor.push(...N); all.col.push(...tint(P, x, y, z, N, ao));
    let W; if (P.soft) { const [b0, b1, p, q] = P.soft, e = q.map((v, k) => v - p[k]), t = clamp(((x - p[0]) * e[0] + (y - p[1]) * e[1] + (z - p[2]) * e[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2), 0, 1), g = ss(0.12, 0.88, t); W = [[IX[b0], 1 - g], [IX[b1], g]]; }
    else if (P.by) { const D = new Map(); for (const q of P.by) D.set(IX[q.bone], Math.max(0.004, q.d(x, y, z) + 0.02)); W = [...D].map(([b, d]) => [b, 1 / d ** 2]); if (Math.abs(x) > 0.05) W = W.map(([b, w]) => [b, (x > 0 && BONES[b][0] === 'thR') || (x < 0 && BONES[b][0] === 'thL') ? 0 : w]); }
    else W = [[IX[P.bones[0].bone], 1]];
    W.sort((a, b) => b[1] - a[1]); W = W.slice(0, 4); const s = W.reduce((a, b) => a + b[1], 0); while (W.length < 4) W.push([0, 0]); let r = 255; W.forEach((w, k) => { const q = k === 3 ? 0 : Math.round(w[1] / s * 255); W[k][2] = q; r -= q; }); W[0][2] += r; all.si.push(...W.map((w) => w[0])); all.sw.push(...W.map((w) => w[2]));
  }
  for (const q of Ms.idx) all.idx.push(q + o0);
}
const nv = all.pos.length / 3; console.log(Object.entries(tot).map(([a, b]) => `${a} ${b}`).join(', ')); console.log('corners', nv, 'triangles', all.idx.length / 3, (Date.now() - t0) / 1000 + ' s');
if (nv > 65535) throw new Error('too many corners');
// ---- file: counts, then positions (16 bit, 0.1 mm), normals (8 bit), colours + shine, bones, weights, triangles
const buf = Buffer.alloc(8 + nv * (6 + 3 + 4 + 4 + 4) + all.idx.length * 2 + 64); let o = 0; buf.writeUInt32LE(nv, 0); buf.writeUInt32LE(all.idx.length, 4); o = 8;
for (const p of all.pos) { buf.writeInt16LE(Math.round(p * 10000), o); o += 2; } for (const i of all.idx) { buf.writeUInt16LE(i, o); o += 2; }
for (const q of all.nor) buf.writeInt8(Math.round(q * 127), o++); for (const c of all.col) buf.writeUInt8(Math.round(clamp(c, 0, 1) * 255), o++); for (const c of all.si) buf.writeUInt8(c, o++); for (const c of all.sw) buf.writeUInt8(c, o++);
fs.writeFileSync('src/monster/hulk.bin', buf.subarray(0, o)); console.log('hulk.bin', (o / 1024).toFixed(0) + ' KB');
