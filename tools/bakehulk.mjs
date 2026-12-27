// Grows the monster's body round its bones (src/monster/hulkrig.js) and writes it as a mesh: src/monster/hulk.bin.
// Everything is a shape made of blended blobs with folds, ribs, a spine and torn clothes worked into its surface, then
// turned into triangles. Run it after changing the rig or anything here:  node tools/bakehulk.mjs
import fs from 'fs';
import { J, K, BONES, IX, FING, THUMB, EYES, EYE_R, grinY, grinZ, GRIN_W } from '../src/monster/hulkrig.js';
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

// ================= the body =================
const B = [];
B.push(ell('hips', s3(0, 1.0, -0.05), [0.205, 0.15, 0.165]), cap('spine', s3(0, 1.08, -0.05), s3(0.01, 1.34, -0.05), 0.175, 0.205, 0.09));
B.push(ell('chest', s3(0, 1.55, -0.03), [0.29, 0.31, 0.235], 0.08), ell('chest', s3(0.03, 1.80, -0.19), [0.33, 0.25, 0.25], 0.10), ell('chest', s3(-0.16, 1.80, -0.27), [0.19, 0.22, 0.18], 0.07));
for (const s of [1, -1]) {
  const n = s > 0 ? 'L' : 'R', w = s > 0 ? 1 : 1.12; // (its right side the heavier)
  B.push(ell('chest', s3(s * 0.12, 1.66, 0.115), [0.12, 0.09, 0.075], 0.07));
  B.push(cap('chest', s3(s * 0.26, 1.87, -0.06), s3(s * 0.05, 1.95, 0.10), 0.10 * w, 0.085, 0.07));
  B.push(cap('chest', s3(s * 0.05, 1.70, 0.17), s3(s * 0.28, 1.80, 0.08), 0.022, 0.02, 0.03)); // the collar bone
  B.push(ell('up' + n, s3(s * 0.34, 1.77, -0.02), [0.135 * w, 0.15 * w, 0.14 * w], 0.07));
  B.push(cap('up' + n, J['sh' + n], J['el' + n], 0.115 * w, 0.078 * w, 0.05), ell('up' + n, s3(s * 0.43, 1.50, 0.02), [0.075 * w, 0.17, 0.085 * w], 0.05), ell('up' + n, s3(s * 0.445, 1.44, -0.085), [0.07 * w, 0.17, 0.07 * w], 0.05));
  B.push(cap('fo' + n, J['el' + n], s3(s * 0.555, 0.95, 0.0), 0.082 * w, 0.108 * w, 0.05), cap('fo' + n, s3(s * 0.555, 0.98, 0.0), J['wr' + n], 0.105 * w, 0.058 * w, 0.05), ell('fo' + n, s3(s * 0.505, 1.215, -0.085), [0.045, 0.05, 0.045], 0.04));
  B.push(ell('ha' + n, s3(s * 0.588, 0.51, 0.085), [0.044, 0.115, 0.098], 0.04), ell('ha' + n, s3(s * 0.578, 0.52, 0.145), [0.04, 0.07, 0.05], 0.04));
  FING.forEach((f, i) => { const [a, b, c] = f.map((p) => mir(p, s)); B.push(ell('ha' + n, a, [0.032, 0.032, 0.029], 0.02)); B.push(cap(`f${i}a${n}`, a, b, 0.0265, 0.0225, 0.012), cap(`f${i}b${n}`, b, [lerp(b[0], c[0], 0.8), lerp(b[1], c[1], 0.8), lerp(b[2], c[2], 0.8)], 0.024, 0.0175, 0.012), cap(`f${i}b${n}`, [lerp(b[0], c[0], 0.72), lerp(b[1], c[1], 0.72), lerp(b[2], c[2], 0.72)], c, 0.0155, 0.006, 0.008)); });
  { const [a, b, c] = THUMB.map((p) => mir(p, s)); B.push(cap('ta' + n, a, b, 0.036, 0.027, 0.03), cap('tb' + n, b, [lerp(b[0], c[0], 0.8), lerp(b[1], c[1], 0.8), lerp(b[2], c[2], 0.8)], 0.027, 0.02, 0.012), cap('tb' + n, [lerp(b[0], c[0], 0.7), lerp(b[1], c[1], 0.7), lerp(b[2], c[2], 0.7)], c, 0.017, 0.007, 0.008)); }
  B.push(cap('th' + n, J['hip' + n], J['knee' + n], 0.125, 0.08, 0.06), ell('th' + n, s3(s * 0.175, 0.80, 0.03), [0.10, 0.17, 0.10], 0.06), ell('si' + n, s3(s * 0.20, 0.54, 0.09), [0.066, 0.07, 0.06], 0.04));
  B.push(cap('si' + n, J['knee' + n], J['ank' + n], 0.072, 0.045, 0.04), ell('si' + n, s3(s * 0.20, 0.38, -0.04), [0.062, 0.13, 0.062], 0.05));
  B.push(cap('ft' + n, s3(s * 0.20, 0.055, -0.085), s3(s * 0.21, 0.05, 0.10), 0.05, 0.048, 0.04), ell('ft' + n, s3(s * 0.212, 0.052, 0.10), [0.066, 0.042, 0.085], 0.03));
  for (let t = 0; t < 4; t++) B.push(cap('ft' + n, s3(s * (0.168 + t * 0.03), 0.042, 0.15), s3(s * (0.166 + t * 0.033), 0.026, 0.215 - Math.abs(t - 0.8) * 0.012), 0.021, 0.013, 0.012));
}
B.push(cap('neck', J.neck, J.neck2, 0.095, 0.078, 0.07), cap('neck2', J.neck2, s3(0, 1.855, 0.53), 0.078, 0.07, 0.05));
for (const s of [1, -1]) B.push(cap('neck', s3(s * 0.075, 1.86, 0.12), s3(s * 0.058, 1.89, 0.33), 0.02, 0.018, 0.025), cap('neck2', s3(s * 0.058, 1.89, 0.33), s3(s * 0.05, 1.80, 0.50), 0.018, 0.016, 0.025)); // cords
// the spine, standing out of its back
{ const C = [[1.03, -0.205], [1.18, -0.20], [1.33, -0.225], [1.50, -0.30], [1.66, -0.41], [1.82, -0.465], [1.97, -0.40], [2.05, -0.21], [2.045, -0.04], [2.035, 0.10], [2.025, 0.24], [1.99, 0.38]], at = (t) => { const i = Math.min(C.length - 2, Math.floor(t)), u = t - i; return [lerp(C[i][0], C[i + 1][0], u), lerp(C[i][1], C[i + 1][1], u)]; };
  for (let k = 0; k < 24; k++) { const [y, z] = at(k / 23 * (C.length - 1.001)), bone = z > 0.3 ? 'neck2' : z > 0.05 ? 'neck' : y > 1.42 ? 'chest' : y > 1.15 ? 'spine' : 'hips'; B.push(ell(bone, s3((y > 1.5 && z < 0 ? 0.02 : 0), y, z), z > 0.05 ? [0.018, 0.018, 0.018] : [0.03, 0.026, 0.03], 0.025)); } }
const minD = new Float64Array(B.length);
const rawBody = (x, y, z) => { let d = 1e9; for (let i = 0; i < B.length; i++) { const q = B[i].d(x, y, z); d = d > 1e8 ? q : smin(d, q, B[i].k); } return d; };
// what's left of the clothes: 1 inside the shirt, 2 inside the trousers
const X = (x) => x / K;
function shirt(x, y, z) {
  x = X(x); y = X(y); z = X(z); const n = fbm(x * 7, y * 7, z * 7, 4) - 0.5, ax = Math.abs(x);
  // torso, open down the back where the hump burst it, hanging in strips at the bottom; one sleeve to the elbow, the other gone at the shoulder
  let m = Math.min(ss(1.0, 1.08, y + n * 0.34), 1);
  if (z > 0.03) m = Math.min(m, 1 - ss(1.83, 1.90, y + n * 0.05 + z * 0.3)); // the neck
  const split = 0.045 + 0.16 * ss(1.35, 1.75, y) + n * 0.12; if (z < -0.02) m = Math.min(m, ss(split, split + 0.02, ax) );
  if (z < 0.12) m = Math.min(m, 1 - ss(1.84, 1.88, y + n * 0.1)); // (over the hump there's nothing left of it)
  const open = 0.012 + n * 0.05 + 0.05 * ss(1.35, 1.1, y); if (z > 0.05) m = Math.min(m, ss(open, open + 0.012, ax)); // unbuttoned
  const arm = ax > 0.36 ? 1 : 0; if (arm) m = Math.min(m, x > 0 ? ss(1.24, 1.30, y + n * 0.3) : ss(1.60, 1.66, y + n * 0.3));
  const hole = fbm(x * 5 + 9, y * 5, z * 5 + 4, 3); m = Math.min(m, 1 - ss(0.70, 0.72, hole));
  return m;
}
function slacks(x, y, z) { x = X(x); y = X(y); z = X(z); const n = fbm(x * 8 + 3, y * 8, z * 8, 4) - 0.5; if (Math.abs(x) > 0.36) return 0; return Math.min(1 - ss(1.09, 1.12, y + n * 0.03), ss(0.30, 0.36, y + n * 0.34 + (x > 0 ? 0.0 : -0.17))) * (1 - ss(0.66, 0.68, fbm(x * 6, y * 6 + 5, z * 6, 3))); }
function body(x, y, z, only = false) {
  let d = rawBody(x, y, z); if (d > 0.09 || only) return d;
  const u = X(x), v = X(y), w = X(z);
  // ribs, down its sides and front
  { const m = ss(1.22, 1.32, v) * (1 - ss(1.5, 1.6, v)) * ss(0.02, 0.08, Math.abs(u)) * (Math.abs(u) < 0.36 ? 1 : 0) * ss(-0.22, -0.12, w); d += -m * 0.011 * K * Math.pow(0.5 + 0.5 * Math.sin((v + Math.abs(u) * 0.5 - w * 0.25) * 92), 1.5) + m * 0.006; }
  // folds and strings of muscle on the limbs, wrinkled at the joints
  { const l = fbm(u * 26, v * 6, w * 26, 3) - 0.5; d += l * 0.016 * K * (Math.abs(u) > 0.3 && v > 0.65 ? 1 : 0.5); }
  d += (fbm(u * 14, v * 14, w * 14, 3) - 0.5) * 0.012 * K;
  // veins
  { const q = Math.abs(fbm(u * 9 + 40, v * 5, w * 9, 3) - 0.5); d -= (1 - ss(0, 0.028, q)) * 0.0045 * K * (Math.abs(u) > 0.3 || w > 0.05 ? 1 : 0.3); }
  const sh = shirt(x, y, z), sl = slacks(x, y, z); if (sh > 0) d -= ss(0, 0.5, sh) * (0.012 + 0.012 * (fbm(u * 5, v * 11, w * 5, 3) - 0.35)) * K; if (sl > 0) d -= ss(0, 0.5, sl) * (0.013 + 0.02 * (fbm(u * 6, v * 9, w * 6, 3) - 0.4)) * K;
  return d;
}
// ================= the head =================
const H = J.head, h3 = (x, y, z) => [H[0] + x * K, H[1] + y * K, H[2] + z * K], F = [];
F.push(ell('head', h3(0.004, 0.082, 0.065), [0.112, 0.128, 0.142], 0.03), ell('head', h3(0, 0.03, 0.10), [0.092, 0.095, 0.098], 0.04), cap('neck2', s3(0, 1.88, 0.44), h3(0, -0.015, 0.03), 0.074, 0.07, 0.05));
F.push(cap('head', h3(-0.066, 0.086, 0.180), h3(-0.012, 0.079, 0.190), 0.019, 0.017, 0.022), cap('head', h3(0.012, 0.081, 0.190), h3(0.066, 0.091, 0.180), 0.017, 0.019, 0.022), cap('head', h3(0, 0.075, 0.19), h3(0, 0.0, 0.222), 0.010, 0.017, 0.025), ell('head', h3(0, -0.05, 0.145), [0.072, 0.05, 0.068], 0.035));
for (const s of [1, -1]) F.push(ell('head', h3(s * 0.074, 0.008, 0.155), [0.034, 0.026, 0.04], 0.03), cap('jaw', h3(s * 0.093, -0.005, 0.065), h3(s * 0.074, -0.105, 0.105), 0.026, 0.024, 0.03), cap('jaw', h3(s * 0.074, -0.105, 0.105), h3(s * 0.012, -0.150, 0.178), 0.024, 0.026, 0.03), ell('head', h3(s * 0.112, s > 0 ? 0.03 : 0.028, 0.045), s > 0 ? [0.010, 0.036, 0.024] : [0.012, 0.018, 0.014], 0.012), cap('head', h3(s * 0.082, 0.03, 0.14), h3(s * 0.088, -0.05, 0.115), 0.014, 0.012, 0.03));
F.push(ell('jaw', h3(0, -0.148, 0.18), [0.032, 0.026, 0.026], 0.025));
const head = (x, y, z) => {
  let d = 1e9; for (const p of F) { const q = p.d(x, y, z); d = d > 1e8 ? q : smin(d, q, p.k); } if (d > 0.06) return d;
  const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K, au = Math.abs(u);
  d += (fbm(u * 60, v * 30, w * 60, 3) - 0.5) * 0.004 * K;
  // the eyes, held wide open: no lids to speak of
  for (const [ex, ey, ez] of EYES) { const q = Math.hypot((x - H[0] - ex), (y - H[1] - ey) * 1.02, (z - H[2] - ez)); d = smax(d, (EYE_R * 1.12 - q), 0.006 * K); { const o = Math.hypot((x - H[0] - ex) / 1.3, (y - H[1] - ey + 0.001) / 0.86); if (w > 0.14) d = smax(d, (0.0215 * K - o), 0.012 * K); } }
  // the grin, cheek to cheek, and the skin round it drawn back into lines by what's holding it
  if (w > 0.03) {
    const cl = clamp(au, 0, GRIN_W), gy = grinY(cl), half = 0.0165 * (1 - 0.55 * Math.pow(cl / GRIN_W, 2)), q = Math.hypot(Math.max(0, au - GRIN_W), Math.max(0, Math.abs(v - gy) - half * 0.6)) - half * 0.4, deep = grinZ(cl) - 0.075 - w;
    d = smax(d, Math.min(1, 1) * -Math.max(q, deep) * K, 0.006 * K);
    d = Math.min(d, 1e9);
    for (const o of [0.014, 0.026, 0.037]) { const l = Math.abs(Math.hypot((au - GRIN_W * 0.62) * 1.0, (v - gy * 0.4 + 0.02) * 0.9) - (0.044 + o)); if (au > 0.05) d += (1 - ss(0, 0.004, l)) * 0.0035 * K * ss(0.05, 0.07, au); }
  }
  // the inside of its mouth
  d = smax(d, -(ell('head', h3(0, -0.066, 0.115), [0.062, 0.03, 0.07]).d(x, y, z)), 0.008 * K);
  // nostrils; skin stretched back off the nose
  for (const s of [1, -1]) d = smax(d, 0.0058 * K - Math.hypot(x - H[0] - s * 0.0085 * K, y - H[1] + 0.014 * K, z - H[2] - 0.226 * K), 0.004 * K);
  return d;
};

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
const norm = (f, x, y, z, e = 0.004) => { const nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l]; };
const all = { pos: [], nor: [], idx: [], col: [], si: [], sw: [] };
const par = BONES.map((b) => (b[3] ? IX[b[3]] : -1)), near = (a, b) => a === b || par[a] === b || par[b] === a || (par[a] >= 0 && par[a] === par[b] && a < 6 && b < 6);
function add(f, M, prims, tint, weigh) {
  const off = all.pos.length / 3, n = M.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const x = M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2], N = norm(f, x, y, z);
    // how shut in it is: what a few steps out along its normal come near
    let ao = 0; for (const h of [0.02, 0.05, 0.1, 0.17]) ao += Math.max(0, h - f(x + N[0] * h, y + N[1] * h, z + N[2] * h)) / h; ao = clamp(1 - ao / 4 * 0.95, 0.12, 1);
    all.pos.push(x, y, z); all.nor.push(...N); all.col.push(...tint(x, y, z, N, ao));
    let W; if (weigh) W = weigh(x, y, z); else {
      const D = new Map(); prims.forEach((p) => { const d = Math.max(0.004, p.d(x, y, z) + 0.012), b = IX[p.bone]; if (!D.has(b) || d < D.get(b)) D.set(b, d); });
      const best = [...D].sort((a, b) => a[1] - b[1])[0][0]; W = [...D].filter(([b]) => near(b, best)).map(([b, d]) => [b, 1 / d ** 3]);
      // (the arms hang against its sides: only the shoulder itself goes with both)
      { const isA = (b) => /^up/.test(BONES[b][0]), sh = ss(1.50, 1.70, X(y)); if (best < 3) W = W.map(([b, w]) => [b, isA(b) ? w * sh : w]); else if (isA(best)) W = W.map(([b, w]) => [b, b < 3 ? w * sh : w]); }
    }
    W.sort((a, b) => b[1] - a[1]); W = W.slice(0, 4); const s = W.reduce((a, b) => a + b[1], 0); while (W.length < 4) W.push([0, 0]); let r = 255; W.forEach((w, k) => { const q = k === 3 ? 0 : Math.round(w[1] / s * 255); W[k][2] = q; r -= q; }); W[0][2] += r;
    all.si.push(...W.map((w) => w[0])); all.sw.push(...W.map((w) => w[2]));
  }
  for (const q of M.idx) all.idx.push(q + off);
}
// ---- colour: skin drained and bruised, dark in the folds; dirty shirt; black trousers. The fourth number is how it shines
const mix = (a, b, t) => a.map((q, i) => lerp(q, b[i], t));
const SKIN = [0.50, 0.455, 0.42], BRUISE = [0.27, 0.185, 0.215], RAW = [0.42, 0.16, 0.14], DARK = [0.10, 0.075, 0.075], CLOTH = [0.19, 0.205, 0.22], STAIN = [0.06, 0.036, 0.03], SLACK = [0.055, 0.055, 0.062];
const skin = (x, y, z, ao) => { const a = fbm(x * 5, y * 5, z * 5, 4), b = fbm(x * 13 + 5, y * 13, z * 13, 3), q = Math.abs(fbm(X(x) * 9 + 40, X(y) * 5, X(z) * 9, 3) - 0.5); let c = mix(SKIN, BRUISE, ss(0.42, 0.66, a) * 0.9); c = mix(c, RAW, ss(0.6, 0.78, b) * 0.45 + (1 - ao) * 0.35); return mix(c, [0.27, 0.23, 0.31], (1 - ss(0, 0.03, q)) * 0.4); };
const tintBody = (x, y, z, N, ao) => {
  const sh = shirt(x, y, z), sl = slacks(x, y, z), v = X(y), au = Math.abs(X(x)); let c = skin(x, y, z, ao), g = 0.45;
  // hands and feet blackened to the wrist
  { const k = Math.max(1 - ss(0.46, 0.80, v + (fbm(x * 9, y * 9, z * 9) - 0.5) * 0.3), 0) * (au > 0.42 ? 1 : v < 0.2 ? 0.8 : 0); c = mix(c, [0.13, 0.085, 0.08], k * 0.85); g = lerp(g, 0.36, k); }
  if (sl > 0.4) { c = mix(SLACK, [0.1, 0.09, 0.08], fbm(x * 12, y * 12, z * 12)); g = 0.92; }
  if (sh > 0.4) { const s1 = ss(0.46, 0.62, fbm(x * 4 + 2, y * 3.4, z * 4, 4)), low = 1 - ss(1.1, 1.5, v); c = mix(CLOTH, STAIN, clamp(s1 * 0.6 + low * 0.35 + ss(0.10, 0.25, X(z)) * ss(1.6, 1.85, v) * 0.7, 0, 0.95)); g = 0.88; }
  else if (sh > 0.05 || sl > 0.05) { c = mix(c, DARK, 0.6); }
  return [...c.map((q) => q * lerp(0.3, 1, ao)), g];
};
const tintHead = (x, y, z, N, ao) => {
  const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K, au = Math.abs(u); let c = mix(skin(x, y, z, ao), [0.70, 0.645, 0.60], 0.5), g = 0.4; // the palest part of it
  const cl = clamp(au, 0, GRIN_W), gy = grinY(cl), out = Math.hypot(Math.max(0, au - GRIN_W), v - gy) , in_ = w < grinZ(cl) - 0.010 && Math.abs(v + 0.066) < 0.055 && au < 0.096 && w > 0.025 && N[0] * -u + N[1] * (-0.066 - v) + N[2] * (0.125 - w) > 0;
  if (w > 0.05) c = mix(c, RAW, 0.75 * (1 - ss(0.012, 0.026, out)));        // the lips, split
  for (const [ex, ey, ez] of EYES) { const q = Math.hypot(x - H[0] - ex, y - H[1] - ey, z - H[2] - ez) / K; c = mix(c, [0.24, 0.07, 0.07], 0.9 * (1 - ss(0.023, 0.031, q))); c = mix(c, [0.13, 0.085, 0.105], 0.8 * (1 - ss(0.026, 0.058, q))); } // raw round the eyes, sunk
  if (in_) { c = mix([0.13, 0.022, 0.022], [0.03, 0.006, 0.006], ss(0.17, 0.09, w)); g = 0.5; }
  return [...c.map((q) => q * lerp(0.28, 1, ao)), g];
};
// what goes with the jaw: everything under the grin, the cheeks stretching between
const weighHead = (x, y, z) => {
  const u = (x - H[0]) / K, v = (y - H[1]) / K, w = (z - H[2]) / K, au = Math.abs(u), gy = grinY(clamp(au, 0, GRIN_W)), back = ss(0.03, 0.10, w);
  const edge = au < GRIN_W ? lerp(0.004, 0.03, ss(0.6, 1, au / GRIN_W)) : 0.05, jaw = ss(edge, -edge, v - gy + (au >= GRIN_W ? 0.03 : 0)) * back, nk = ss(0.02, -0.05, w) * ss(0.05, -0.02, v);
  return [[IX.head, Math.max(0.0001, (1 - jaw) * (1 - nk))], [IX.jaw, jaw * (1 - nk) + 1e-5], [IX.neck2, nk + 1e-5]];
};
const t0 = Date.now(), CB = +(process.argv[2] || 0.0245), CH = +(process.argv[3] || 0.0084);
const Mb = mesh(body, s3(-0.80, 0.0, -0.52), s3(0.80, 2.14, 0.60), CB); add(body, Mb, B, tintBody);
const Mh = mesh(head, h3(-0.15, -0.21, -0.10), h3(0.15, 0.235, 0.27), CH); add(head, Mh, F, tintHead, weighHead);
const nv = all.pos.length / 3; console.log('body', Mb.pos.length / 3, 'head', Mh.pos.length / 3, 'triangles', all.idx.length / 3, (Date.now() - t0) / 1000 + ' s');
if (nv > 65535) throw new Error('too many corners');
// ---- file: counts, then positions (16 bit, 0.1 mm), normals (8 bit), colours + shine, bones, weights, triangles
const buf = Buffer.alloc(8 + nv * (6 + 3 + 4 + 4 + 4) + all.idx.length * 2 + 64); let o = 0; buf.writeUInt32LE(nv, 0); buf.writeUInt32LE(all.idx.length, 4); o = 8;
for (const p of all.pos) { buf.writeInt16LE(Math.round(p * 10000), o); o += 2; } for (const i of all.idx) { buf.writeUInt16LE(i, o); o += 2; }
for (const q of all.nor) buf.writeInt8(Math.round(q * 127), o++); for (const c of all.col) buf.writeUInt8(Math.round(clamp(c, 0, 1) * 255), o++); for (const c of all.si) buf.writeUInt8(c, o++); for (const c of all.sw) buf.writeUInt8(c, o++);
fs.writeFileSync('src/monster/hulk.bin', buf.subarray(0, o)); console.log('hulk.bin', (o / 1024).toFixed(0) + ' KB');
