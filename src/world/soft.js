// Soft things: cushions, mattresses, pillows, blankets, hung clothes. Made of rounded, sagging, creased shapes in place of boxes,
// for anything you can walk right up to. Every shape here is an ordinary geometry handed to the Builder, so it's merged with the
// rest of its material and costs no more draws than the box it replaces.
//
// A piece's uv is in metres of its own cloth, so a weave is the same size on everything, and every piece starts at its own place
// in the cloth (at), so no two are stained alike.
import * as THREE from 'three';
import { clamp, mulberry32 } from '../util.js';

const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
// smooth noise, -1 to 1
export function wob(x, y = 0) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return ((hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v) * 2 - 1;
}
// creases: sharp along the top, wide between
const ridge = (x, y) => { const q = 1 - Math.abs(wob(x, y)); return q * q * q; };

function geo(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // smooth all over, across the edges of its uv too: points in the same place share a normal
  const N = new Map(), key = (i) => `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`, K = []; for (let i = 0; i < pos.length / 3; i++) K.push(key(i));
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], P = (i, k) => pos[i * 3 + k];
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2);
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) { let m = N.get(K[i]); if (!m) N.set(K[i], m = [0, 0, 0]); m[0] += n[0]; m[1] += n[1]; m[2] += n[2]; }
  }
  const out = []; for (let i = 0; i < K.length; i++) { const m = N.get(K[i]) || [0, 1, 0], l = Math.hypot(...m) || 1; out.push(m[0] / l, m[1] / l, m[2] / l); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); return g;
}

// a box w by h by d round the origin with its edges rounded to r, cut into n = [x, y, z] spans between them (rs: spans round each edge,
// or [x, y, z] of them; skip: faces nobody sees, like '-y'), then pushed about by fn(p): p is moved in place, and the same place always has to move the same way
export function cushion(w, h, d, { r = 0.03, n = [6, 1, 6], rs = 2, at = 0, fn = null, skip = '' } = {}) {
  const RS = Array.isArray(rs) ? rs : [rs, rs, rs];
  const H = [w / 2, h / 2, d / 2], R = Math.min(r, ...H), pos = [], uv = [], idx = [];
  const line = (q, k) => { const a = H[q] - R, o = [], rs = RS[q]; for (let i = rs; i > 0; i--) o.push(-a - R * Math.tan(i / rs * Math.PI / 4)); for (let i = 0; i <= k; i++) o.push(a > 1e-6 ? -a + 2 * a * i / k : 0); for (let i = 1; i <= rs; i++) o.push(a + R * Math.tan(i / rs * Math.PI / 4)); return o.filter((v, i) => !i || v - o[i - 1] > 1e-7); };
  const L = [line(0, n[0]), line(1, n[1]), line(2, n[2])], p = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [a, b, q, s] of [[0, 2, 1, 1], [0, 2, 1, -1], [0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1]]) {
    if (skip.includes((s < 0 ? '-' : '+') + 'xyz'[q])) continue;
    const base = pos.length / 3, A = L[a], C = L[b];
    for (const v of C) for (const u of A) {
      const e = [0, 0, 0]; e[a] = u; e[b] = v; e[q] = s * H[q]; p.set(...e);
      c.set(clamp(p.x, -H[0] + R, H[0] - R), clamp(p.y, -H[1] + R, H[1] - R), clamp(p.z, -H[2] + R, H[2] - R)); p.sub(c); if (p.lengthSq() > 1e-12) p.setLength(R); p.add(c);
      // (the sides carry on from the top's cloth over the edge)
      const y = H[1] - p.y; uv.push(...(q === 1 ? [p.x + (s < 0 ? 3 : 0), p.z] : q === 2 ? [p.x, s * (H[2] + y)] : [s * (H[0] + y), p.z]).map((z) => z + at));
      if (fn) fn(p); pos.push(p.x, p.y, p.z);
    }
    const flip = q === 2 ? s < 0 : s > 0, W = A.length;
    for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < W - 1; i++) { const k = base + j * W + i; if (flip) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); else idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
  }
  return geo(pos, uv, idx);
}

// a sheet: f(u, v) gives the point, u and v 0 to 1; lu, lv: how much cloth that is, in metres
export function sheet(nu, nv, f, { lu = 1, lv = 1, at = 0, u0 = 0, u1 = 1, flip = false } = {}) {
  const pos = [], uv = [], idx = [], nor = [], E = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = u0 + (u1 - u0) * i / nu, v = j / nv, P = f(u, v); pos.push(...P); uv.push(u * lu + at, v * lv + at);
    const ua = f(Math.max(0, u - E), v), ub = f(Math.min(1, u + E), v), va = f(u, Math.max(0, v - E)), vb = f(u, Math.min(1, v + E));
    a.set(ub[0] - ua[0], ub[1] - ua[1], ub[2] - ua[2]).cross(b.set(vb[0] - va[0], vb[1] - va[1], vb[2] - va[2])).normalize(); if (flip) a.negate(); nor.push(a.x, a.y, a.z);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, W = nu + 1; if (flip) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); else idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// a cord, a piped seam, a bent tube: round a list of points
export function cord(pts, r, { closed = false, n = 0, sides = 5 } = {}) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.5), n || pts.length * 2, r, sides, closed);
}

// a pillow lying flat in the x, z plane, w by d, h thick, middle at the origin's height: pinched at its corners, slept on (dent: [x, z, how
// deep, how wide]), in a case that's open along one side and hangs over there (case: how far). lie(x, z): what it lies on, taken from under it
export function pillow(B, mat, w, d, h, { dent = [0, 0, 0.04, 0.11], tail = 0.05, at = 0, seed = 1, lie = null } = {}) {
  const thick = (u, v) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.6) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 2.6)), 0.6);
  const P = (u, v, s) => {
    const x = u * w / 2 * (1 - 0.07 * (1 - v * v)), z = v * d / 2 * (1 - 0.05 * (1 - u * u)), T = thick(u, v), q = lie ? lie(x, z) : 0;
    const e = Math.hypot(x - dent[0], (z - dent[1]) * 0.8) / dent[3], a = Math.atan2(z - dent[1], x - dent[0]);
    let y = s > 0 ? T * h * 0.72 : -T * h * 0.28;
    if (s > 0) {
      y -= dent[2] * Math.exp(-e * e) * T; y += 0.012 * Math.exp(-((e - 1.45) ** 2) * 5) * T; // pressed down in the middle, heaped up round it
      y += 0.007 * ridge(a * 2.6 + seed, e * 0.45) * Math.min(1, e) * T + 0.008 * ridge(x * 9 + z * 5 + seed * 3, z * 7 - x * 3) * T; // and creased, out from there
    }
    y += 0.004 * wob(x * 17 + seed, z * 17) * (0.3 + T);
    return [x, q + h * 0.28 + y, z];
  };
  for (const s of [1, -1]) B.geo(mat, sheet(22, 26, (u, v) => { const k = (t) => Math.sin((t - 0.5) * Math.PI); return P(k(u), k(v), s); }, { lu: w, lv: d, at: at + (s < 0 ? 2 : 0), flip: s > 0 }));
  // its seam, and the open end of the case: an empty hem, flattened and bent over
  const rim = []; for (const [u0, v0, u1, v1] of [[-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) for (let i = 0; i < 10; i++) rim.push(P(u0 + (u1 - u0) * i / 10, v0 + (v1 - v0) * i / 10, 1)); rim.push(P(1, 1, 1));
  B.geo(mat, cord(rim, 0.0028, { n: 60, sides: 4 }));
  if (tail) for (const s of [1, -1]) B.geo(mat, sheet(22, 3, (u, v) => { const p = P(u * 2 - 1, 1, 1), k = u * 2 - 1, q = v * tail; return [p[0] * (1 + v * 0.02), p[1] + s * 0.005 * Math.sin(v * 3) * (1 - k * k) - q * 0.35 * v + 0.006 * wob(k * 4 + seed, s) * v, p[2] + q]; }, { lu: w, lv: tail, at: at + 1, flip: s > 0 }));
}

// A folding cot with a thin mattress, a pillow and a blanket half pushed back, 1.9 by 0.7 m, its head toward +x, the open side toward -z.
export function cot(B, { seed = 1 } = {}) {
  const sag = (x, z) => 0.036 * Math.max(0, 1 - (z / 0.35) ** 2) * (0.5 + 0.5 * Math.exp(-(((x - 0.02) / 0.42) ** 2)) + 0.16 * Math.exp(-(((x - 0.62) / 0.2) ** 2))) * (1 - Math.min(1, Math.abs(x) / 0.97) ** 8);
  // ---- the frame: two tubes along the sides, three pairs of crossed legs on a pin, and a tube each side for feet
  const F = 'painted_metal', RY = 0.325, RZ = 0.335;
  for (const s of [-1, 1]) {
    B.geo(F, cord([[-0.95, RY, s * RZ], [-0.4, RY - 0.004, s * RZ], [0, RY - 0.006, s * RZ], [0.4, RY - 0.004, s * RZ], [0.95, RY, s * RZ]], 0.0135, { n: 12, sides: 10 }));
    B.pipe(F, [-0.8, 0.0135, s * 0.3], [0.8, 0.0135, s * 0.3], 0.012, 10);
    for (const x of [-0.8, 0.8]) { B.cyl('rubber', x, 0.0145, s * 0.3, 0.0155, 0.0155, 0.045, 10, 0, 0, Math.PI / 2); }
    for (const x of [-0.72, 0, 0.72]) {
      B.pipe(F, [x + s * 0.013, RY - 0.008, s * RZ], [x + s * 0.013, 0.02, -s * 0.3], 0.0095, 8);
      B.cyl('steel_dark', x + s * 0.013, RY - 0.004, s * RZ, 0.0185, 0.0185, 0.026, 10, 0, 0, Math.PI / 2); // the sleeve it swings on
    }
  }
  for (const x of [-0.72, 0, 0.72]) B.cyl('steel', x, 0.175, 0, 0.007, 0.007, 0.056, 8, 0, 0, Math.PI / 2);
  const bow = (x, y) => { const s = Math.sign(x), o = [[x - s * 0.02, RY, -RZ], [x, RY + 0.02, -RZ], [x + s * 0.004, (RY + y) / 2 - 0.03, -RZ]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; o.push([x + s * 0.006, y - 0.075 * (1 - Math.sin(a)), -RZ + 0.075 * (1 - Math.cos(a))]); } return o; }; // (bent round a former at the corners)
  for (const [x, y] of [[0.945, 0.56], [-0.945, 0.43]]) { const a = bow(x, y); B.geo(F, cord([...a, ...a.slice().reverse().map(([p, q, z]) => [p, q, -z])], 0.0115, { n: 76, sides: 10 })); }
  // ---- canvas laced over the side tubes, slack with years of use
  B.geo('canvas_cot', sheet(20, 10, (u, v) => { const x = -0.9 + 1.8 * u, z = (v - 0.5) * 0.66; return [x, RY + 0.012 - sag(x, z), z]; }, { lu: 1.8, lv: 0.68, flip: true, at: seed }));
  for (const s of [-1, 1]) for (const [a, b] of [[-0.9, -0.76], [-0.68, -0.04], [0.04, 0.68], [0.76, 0.9]]) { B.pipe('canvas_cot', [a, RY - 0.002, s * RZ], [b, RY - 0.002, s * RZ], 0.0175, 10); }
  // ---- the mattress: thin, tufted, corded round its edges, lying in the canvas's sag
  const MH = 0.082, MY = RY + 0.014 + MH / 2, TX = [-0.72, -0.36, 0, 0.36, 0.72], TZ = [-0.17, 0.17];
  const tuft = (x, z) => { let t = 0; for (const a of TX) for (const b of TZ) { const e = ((x - a) ** 2 + (z - b) ** 2) / 0.0024; if (e < 9) t += Math.exp(-e); } return t; };
  const bed = (x, z) => MY + MH / 2 - sag(x, z) + 0.008 * (1 - (z / 0.335) ** 4) * (1 - (x / 0.92) ** 8) - 0.022 * tuft(x, z) + 0.0035 * wob(x * 7 + seed, z * 9) + 0.003 * ridge(x * 5, z * 6 + 4);
  const side = (x) => 0.006 * wob(x * 6 + seed, 2);
  B.geo('ticking', cushion(1.84, MH, 0.66, { r: 0.026, rs: [1, 2, 1], n: [38, 1, 16], at: seed * 0.37, skip: '-y', fn: (p) => { const top = p.y / MH + 0.5, y = bed(p.x, p.z), lo = MY - MH / 2 - sag(p.x, p.z); const x = p.x, z = p.z; p.z += Math.sign(z) * side(x) * ss(0.2, 0.33, Math.abs(z)) + Math.sign(z) * 0.006 * Math.sin(Math.PI * top) * ss(0.28, 0.33, Math.abs(z)); p.y = lo + (y - lo) * top; } }));
  for (const top of [0.86, 0.1]) { const pts = [], a = 0.908, b = 0.322, c = 0.03; // corded seams, top and bottom
    for (let i = 0; i <= 24; i++) pts.push([-a + c + (2 * a - 2 * c) * i / 24, -b - 0.008]); for (let i = 1; i < 10; i++) pts.push([a + 0.008, -b + c + (2 * b - 2 * c) * i / 10]); for (let i = 0; i <= 24; i++) pts.push([a - c - (2 * a - 2 * c) * i / 24, b + 0.008]); for (let i = 1; i < 10; i++) pts.push([-a - 0.008, b - c - (2 * b - 2 * c) * i / 10]);
    B.geo('ticking_cord', cord(pts.map(([x, z]) => { const lo = MY - MH / 2 - sag(x, z); return [x, lo + (bed(x, clamp(z, -0.32, 0.32)) - lo) * top, z + (Math.abs(z) > 0.3 ? Math.sign(z) * side(x) : 0)]; }), 0.0042, { closed: true, n: 96, sides: 4 })); }
  for (const a of TX) for (const b of TZ) B.sphere('ticking_cord', a, bed(a, b) + 0.001, b, 0.008, 1, 0.5, 1, 8);
  // ---- the pillow, slept on, a little askew
  const px = 0.67, pz = 0.015, pr = 0.1, C = Math.cos(pr), S = Math.sin(pr);
  B.push(px, 0, pz, pr); pillow(B, 'pillowcase', 0.36, 0.54, 0.15, { dent: [-0.02, -0.03, 0.055, 0.125], at: 5 + seed, seed, lie: (x, z) => { const X = px + x * C + z * S, Z = pz - x * S + z * C; return bed(X, clamp(Z, -0.33, 0.33)) - 0.004; } }); B.pop();
  // ---- a wool blanket, thrown back toward the foot by whoever got up: bunched where it was pushed, its edge turned over, hanging down in front
  const RB = 0.02, FB = 0.032, Z0 = 0.33, Z1 = -0.33, flat = Z0 - Z1, arc = FB * Math.PI / 2;
  const LEN = 1.36, WID = flat + arc + 0.2;
  const cloth = (u, v) => {
    const x1 = 0.02 + 0.2 * v + 0.08 * wob(v * 2.9 + seed, 7), top = x1 + 0.93, d = u * LEN * (1 + 0.06 * wob(v * 2.3, seed + 3) + 0.1 * v), q = v * (WID + 0.05 * wob(u * 5 + seed, 1) + 0.05 * u);
    let X, h; if (d < top) { X = -0.93 + d; h = 0; } else if (d < top + Math.PI * RB) { const a = (d - top) / RB; X = x1 + RB * Math.sin(a); h = RB * (1 - Math.cos(a)); } else { X = x1 - (d - top - Math.PI * RB); h = 2 * RB + 0.01 * wob(v * 6, u * 9); }
    const near = ss(-0.62, x1 - 0.03, X), bunch = near * near * 0.075, wave = Math.pow(0.5 + 0.5 * Math.sin((X - x1) * 41 + 2.2 * wob(v * 2.6 + seed, 4) + 1.2 * wob(v * 7, 9)), 1.7);
    h += bunch * wave * (0.55 + 0.45 * wob(v * 3.7, X * 5 + seed)) + 0.03 * ridge(X * 2.3 + v * 3.1, v * 2.2 - X * 1.4 + seed) * ss(-0.95, -0.6, X) + 0.011 * ridge(X * 5 + v * 2, v * 4.2 + seed) + 0.0035 * wob(X * 19, v * 15);
    const Zt = clamp(Z0 - q, Z1, Z0), y = bed(clamp(X, -0.91, 0.9), Zt * 0.97); let P, N;
    if (q < flat) { P = [X, y - 0.03 * (1 - ss(0, 0.05, q)), Zt]; N = [0, 1, 0]; } else if (q < flat + arc) { const a = (q - flat) / FB; P = [X, y - FB * (1 - Math.cos(a)), Z1 - FB * Math.sin(a)]; N = [0, Math.cos(a), -Math.sin(a)]; }
    else { const e = q - flat - arc; P = [X + 0.03 * e * wob(u * 4, 2), y - FB - e, Z1 - FB - 0.06 * e]; N = [0, 0, -1]; h = h * 0.75 + e * 0.1 * (0.5 + 0.5 * Math.sin(X * 23 + seed * 2 + 1.5 * wob(X * 4, 3))); }
    // (the foot end is tucked down)
    const ft = 1 - ss(-0.93, -0.86, X); P[1] -= ft * 0.03; h += 0.011; return [P[0] + N[0] * h, P[1] + N[1] * h, P[2] + N[2] * h];
  };
  const wool = (a, b, n, mat) => B.geo(mat, sheet(n, 28, cloth, { lu: LEN, lv: WID, u0: a, u1: b, at: seed * 0.61, flip: true }));
  wool(0, 0.875, 60, 'wool'); wool(0.875, 0.915, 3, 'wool_band'); wool(0.915, 1, 6, 'wool');
  const edge = (f, n) => { const p = []; for (let i = 0; i <= n; i++) p.push(f(i / n)); return p; };
  B.geo('wool_band', cord(edge((t) => cloth(t, 1), 44), 0.0042, { n: 70, sides: 4 })); B.geo('wool_band', cord(edge((t) => cloth(1, t), 30), 0.0042, { n: 40, sides: 4 }));
}

// ---- shapes used over and over are worked out once and handed to the Builder as copies
const kept = new Map(), keep = (k, f) => { let g = kept.get(k); if (!g) kept.set(k, g = f()); return g; };

// an office chair's seat and back, in its own axes (you sit facing -z): a foam pad worn hollow with a soft front edge, and a back that
// wraps round you, in a plastic shell. big: a director's one, higher, in leather, stitched across
export function chairPads(B, mat, { big = false, y = 0.43, shell = 'plastic_dark' } = {}) {
  const w = big ? 0.57 : 0.49, d = big ? 0.55 : 0.47, h = big ? 0.12 : 0.085, bh = big ? 0.74 : 0.5, bw = big ? 0.54 : 0.45, bt = big ? 0.1 : 0.062;
  const plan = (p) => { const X = p.x, Z = p.z; p.x *= 1 - 0.075 * (Z / (d / 2)) ** 4; p.z *= 1 - 0.06 * (X / (w / 2)) ** 4; };
  B.geo(mat, keep('seat' + big, () => cushion(w, h, d, { r: h * 0.42, rs: [2, 1, 2], n: big ? [3, 1, 3] : [2, 1, 2], skip: '-y', fn: (p) => {
    const t = clamp(p.y / h + 0.5, 0, 1), x = p.x / (w / 2), z = p.z / (d / 2);
    p.y += t * (0.014 * (1 - x ** 4) * (1 - z ** 4) - 0.017 * Math.exp(-((x / 0.55) ** 2) - ((z - 0.12) / 0.5) ** 2)) - 0.026 * ss(0.4, 1, -z); plan(p);
  } })), 0, y + h / 2, 0);
  const bend = (x, y2) => { const u = x / (bw / 2), v = y2 / (bh / 2); return (big ? -0.03 : -0.042) * u * u - (big ? 0.028 : 0.02) * Math.exp(-(((v + 0.42) / 0.36) ** 2)) + 0.02 * ss(0.5, 1, v); };
  const out = (p) => { const v = p.y / (bh / 2), u = p.x / (bw / 2); p.x *= 1 - 0.1 * ss(0.2, 1, v) - 0.06 * ss(0.5, 1, -v); p.y *= 1 - 0.07 * u ** 4; };
  const by = y + (big ? 0.12 : 0.07) + bh / 2, bz = big ? 0.26 : 0.235;
  B.geo(mat, keep('back' + big, () => cushion(bw, bh, bt, { r: bt * 0.45, rs: [2, 2, 1], n: big ? [1, 18, 1] : [2, 3, 1], skip: big ? '' : '+z', fn: (p) => {
    const x = p.x, y2 = p.y, f = ss(0, -bt / 2, p.z); p.z += bend(x, y2); if (big) p.z -= f * 0.011 * (Math.abs(Math.sin(y2 * Math.PI / 0.118)) ** 0.6 - 0.6) * (1 - (x / (bw / 2)) ** 6); out(p);
  } })), 0, by, bz, 0, -0.1);
  if (!big) B.geo(shell, keep('shell', () => cushion(bw * 0.94, bh * 0.94, 0.02, { r: 0.009, rs: 1, n: [2, 3, 1], skip: '-z', fn: (p) => { p.z += bend(p.x, p.y); out(p); } })), 0, by - 0.003, bz + 0.036, 0, -0.1);
}
// a padded armrest, l long, its middle at x, y, z
export const armPad = (B, mat, x, y, z, w = 0.05, h = 0.03, l = 0.26) => B.geo(mat, keep(`arm${w},${h},${l}`, () => cushion(w, h, l, { r: h * 0.45, rs: 1, n: [1, 1, 1], skip: '-y', fn: (p) => { p.y -= 0.35 * h * (p.z / (l / 2)) ** 4; } })), x, y, z);
// one foot of a five-star base: a castor
export const castor = (B, x, z, a) => { const c = Math.cos(a), s = Math.sin(a); B.cyl('rubber', x + c * 0.004, 0.026, z - s * 0.004, 0.026, 0.026, 0.042, 9, 0, a, Math.PI / 2); };

// A couch or an armchair: w wide, d deep, its back along +z and open toward -z. A frame, two padded arms, a back, and loose cushions
// (seats across) that have been sat on for years, each in its own way
export function lounger(B, mat, w, { d = 0.8, h = 0.8, arm = 0.18, armH = 0.6, seat = 0.43, seats = 0, legs = 'steel_dark', legH = 0.1, seed = 1, loose = true } = {}) {
  const iw = w - 2 * arm, n = seats || Math.max(1, Math.round(iw / 0.72)), sw = iw / n, ct = 0.15, top = seat - ct, r = mulberry32(seed * 77 + 5), at = () => r() * 3;
  B.geo(mat, cushion(iw + 0.03, top - legH, d - 0.1, { r: 0.018, rs: 1, n: [1, 1, 1], at: at(), skip: '+y+z' }), 0, (legH + top) / 2, 0.02);
  for (const s of [-1, 1]) {
    B.geo(mat, cushion(arm, armH - legH, d - 0.02, { r: Math.min(0.06, arm * 0.42), rs: [2, 2, 1], n: [1, 1, 3], at: at(), skip: '-y', fn: (p) => {
      const v = clamp(p.y / (armH - legH) + 0.5, 0, 1); p.x *= 1 + 0.05 * Math.sin(v * Math.PI) ; p.y -= 0.014 * ss(0.6, 1, v) * Math.exp(-(((p.z + 0.08) / 0.16) ** 2)); // (an elbow's hollow)
    } }), s * (w / 2 - arm / 2), (legH + armH) / 2, -0.01);
    for (const t of [-1, 1]) B.cyl(legs, s * (w / 2 - arm / 2 - 0.01), legH / 2, t * (d / 2 - 0.07), 0.022, 0.015, legH + 0.01, 10);
  }
  B.geo(mat, cushion(iw + 0.04, h - legH, 0.17, { r: 0.06, rs: [1, 2, 2], n: [n * 2, 1, 1], at: at(), skip: '-y', fn: (p) => { const v = p.y / (h - legH) + 0.5; p.z += 0.045 * (v - 0.5); p.y -= 0.008 * ss(0.8, 1, v) * (1 + wob(p.x * 4, seed)); } }), 0, (legH + h) / 2, d / 2 - 0.115);
  const sd = d - 0.25, sag = [];
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + sw * (i + 0.5), k = 0.012 + r() * 0.02, ox = (r() - 0.5) * 0.1, W = sw - 0.006, puff = (X, Z) => 0.02 * (1 - (X / (W / 2)) ** 4) * (1 - (Z / (sd / 2)) ** 4) - k * 1.6 * Math.exp(-(((X - ox) / 0.17) ** 2) - ((Z - 0.02) / 0.17) ** 2) + 0.004 * ridge(X * 6 + seed + i * 3, Z * 5); sag.push(k);
    const turn = (r() - 0.5) * 0.02;
    B.push(x, top + ct / 2, -d / 2 + sd / 2 - 0.005, turn);
    B.geo(mat, cushion(W, ct, sd, { r: 0.04, rs: [2, 2, 2], n: [4, 1, 4], at: at(), skip: '-y+z', fn: (p) => { const t = clamp(p.y / ct + 0.5, 0, 1), X = p.x, Z = p.z; p.y += t * puff(X, Z); const b = Math.sin(t * Math.PI); p.z += (Z < 0 ? -1 : 0) * 0.014 * b * ss(0.2, 0.3, -Z); } }));
    const a = W / 2 - 0.016, b = sd / 2 - 0.006, C = []; for (const [x0, z0, x1, z1] of [[-a, b, -a, -b], [-a, -b, a, -b], [a, -b, a, b]]) for (let j = 0; j < 5; j++) C.push([x0 + (x1 - x0) * (j + 0.35) / 5.0, ct / 2 - 0.012, z0 + (z1 - z0) * (j + 0.35) / 5.0]);
    B.geo(mat, cord(C, 0.0055, { n: 16, sides: 3 })); B.pop(); // piped along its top edge
    if (!loose) continue;
    const ch = h - seat + 0.01, cw = sw - 0.02; // the one behind your back, slumped a little
    B.push(x + (r() - 0.5) * 0.01, seat + ch / 2 - 0.02, d / 2 - 0.25, (r() - 0.5) * 0.05, 0.17 + r() * 0.05, (r() - 0.5) * 0.03);
    B.geo(mat, cushion(cw, ch, 0.15, { r: 0.05, rs: 2, n: [3, 3, 1], at: at(), skip: '+z-y', fn: (p) => { const X = p.x / (cw / 2), Y = p.y / (ch / 2), f = p.z < 0 ? 1 : 0.4; p.z += Math.sign(p.z) * f * (0.03 * (1 - X ** 4) * (1 - Y ** 4) - 0.02 * Math.exp(-((X / 0.5) ** 2) - ((Y - 0.1) / 0.5) ** 2)) + 0.004 * ridge(X * 3 + i, Y * 3 + seed); p.x *= 1 - 0.05 * Y * Y * Y * Y; p.y *= 1 - 0.06 * X ** 4; } }));
    B.pop();
  }
}

// a sleeve, hanging: from its shoulder a to its cuff b
function sleeve(B, mat, a, b, r0, r1, seed) {
  B.geo(mat, sheet(8, 5, (u, v) => {
    const t = u * Math.PI * 2, q = (r0 + (r1 - r0) * v) * (0.25 + 0.75 * ss(0, 0.13, v)) * (1 + 0.16 * wob(v * 5 + seed, 2) + 0.1 * Math.sin(t * 3 + v * 7 + seed)), k = Math.sin(v * Math.PI);
    return [a[0] + (b[0] - a[0]) * v + Math.cos(t) * q, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v + Math.sin(t) * q * 0.72 - 0.02 * k];
  }, { lu: 0.34, lv: 0.6, at: seed * 0.7 }));
}
// A coat on a hook or a hanger: its loop is at the origin, it hangs down l, its back to +z. flat: pressed against a wall there
export function hungCoat(B, mat, { l = 0.95, w = 0.44, d = 0.15, sleeves = true, seed = 1, flat = true, hanger = false } = {}) {
  const sy = 0.1, half = (v) => hanger ? 0.05 + (w / 2 - 0.05) * ss(0, 0.11, v) : 0.05 + (w / 2 - 0.12) * ss(-0.05, 0.26, v) + 0.055 * v, deep = (v) => 0.035 + (d / 2 - 0.035) * ss(0, 0.3, v) + 0.02 * v;
  const P = (u, v) => {
    const t = u * Math.PI * 2, f = ss(0.12, 1, v), k = 1 + f * (0.15 * Math.sin(t * 6 + seed * 2 + wob(v * 2, seed)) + 0.05 * Math.sin(t * 9 + seed));
    let z = Math.sin(t) * deep(v) * k; if (flat) z = Math.min(z, 0.03); const x = Math.cos(t) * half(v) * (1 + (k - 1) * 0.35) + 0.015 * f * wob(v * 2.2 + seed, 5);
    return [x, -0.02 - v * l - (hanger ? 0.1 : 0.05) * ss(0, 1, Math.abs(Math.cos(t))) * ss(0, 0.1, v) * (1 - v) + 0.012 * v * wob(u * 9, seed), z - (flat ? 0.03 : 0)];
  };
  B.geo(mat, sheet(30, 8, P, { lu: 2 * w, lv: l, at: seed * 1.3 }));
  const ring = []; for (let i = 0; i < 12; i++) { const p = P(i / 12, 0.03); ring.push([p[0] * 1.12, p[1] + 0.012, p[2]]); } B.geo(mat, cord(ring, 0.014, { closed: true, n: 14, sides: 4 })); // collar
  const edge = []; for (let i = 1; i <= 8; i++) { const p = P(0.752, i / 8); edge.push([p[0], p[1], p[2] - 0.003]); } B.geo(mat, cord(edge, 0.005, { n: 8, sides: 3 })); // where it buttons
  if (sleeves) for (const s of [-1, 1]) sleeve(B, mat, [s * (w / 2 - 0.115), -0.02 - sy * 0.6, flat ? -0.035 : -0.01], [s * (w / 2 - 0.045 + 0.02 * wob(seed, s)), -0.02 - sy - Math.min(0.58, l * 0.64), flat ? -0.075 : -0.05], 0.06, 0.044, seed + s);
}

// Something thrown over the top of a panel, a chair's back or an arm: its ridge runs along x at the origin's height, over a top 2 * t
// thick, and hangs front (-z) and back by that much
export function thrownOver(B, mat, { w = 0.44, t = 0.03, front = 0.34, back = 0.26, sleeves = false, seed = 1 } = {}) {
  const L = front + back + 2 * t, P = (u, v) => {
    const x0 = (u - 0.5) * w, f0 = front * (1 + 0.14 * wob(u * 2.3 + seed, 1)), b0 = back * (1 + 0.16 * wob(u * 2.1 + seed, 6)), q = v * (f0 + b0 + 2 * t) - f0;
    let y, z, n, e; if (q < 0) { e = -q; y = -e; z = -t; n = -1; } else if (q > 2 * t) { e = q - 2 * t; y = -e; z = t; n = 1; } else { const a = q / (2 * t) * Math.PI; e = 0; y = 0.008 * Math.sin(a); z = -Math.cos(a) * t; n = 0; }
    const fo = 0.006 + ss(0, 0.2, e) * (0.022 + 0.02 * Math.sin(u * 21 + seed * 2 + 2 * wob(y * 4, seed))) + 0.012 * ridge(u * 4 + seed, y * 5);
    return [x0 * (1 + 0.1 * ss(0, 0.3, e)) + 0.012 * wob(y * 7, seed), y + (n ? 0 : 0.01 + 0.008 * ridge(u * 5, seed)) , z + n * fo];
  };
  B.geo(mat, sheet(22, 20, P, { lu: w, lv: L, at: seed * 0.9 }));
  for (const v of [0, 1]) { const p = []; for (let i = 0; i <= 14; i++) p.push(P(i / 14, v)); B.geo(mat, cord(p, 0.005, { n: 28, sides: 4 })); }
  if (sleeves) for (const s of [-1, 1]) sleeve(B, mat, [s * (w / 2 - 0.07), -0.02, -t - 0.045], [s * (w / 2 - 0.03), -Math.min(front + 0.1, 0.5), -t - 0.06], 0.055, 0.045, seed + s);
}

// a blanket dropped in a heap, about w by d, h high, on the plane y = 0
export function heap(B, mat, w, d, { h = 0.09, seed = 1 } = {}) {
  const P = (u, v) => {
    const a = u * 2 - 1, b = v * 2 - 1, m = Math.max(Math.abs(a), Math.abs(b)), k = Math.hypot(a, b) || 1e-6, q = m / k, sq = 0.45 * q + 0.55, an = Math.atan2(b, a); // (a square sheet, its corners pulled in)
    const out = 1 + 0.13 * Math.sin(an * 3 + seed) + 0.09 * wob(Math.cos(an) * 2 + seed, Math.sin(an) * 2), x = a * sq * out * w / 2, z = b * sq * out * d / 2, f = 1 - ss(0.55, 1, m);
    return [x, 0.005 + (0.2 + 0.8 * f) * h * (0.5 * ridge(x * 4.3 + seed, z * 5 - x * 2) + 0.35 * ridge(x * 8 - z * 3, z * 7 + seed) + 0.25 * f * (1 + wob(x * 3, z * 3 + seed))) + 0.012 * Math.max(0, wob(an * 3, seed)) * (1 - f), z];
  };
  B.geo(mat, sheet(34, 30, P, { lu: w * 1.5, lv: d * 1.5, at: seed * 0.77, flip: true }));
  const rim = []; for (let i = 0; i < 48; i++) { const t = i / 48 * 4, s = Math.floor(t), f = t - s, [u, v] = [[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][s]; rim.push(P(u, v)); } B.geo(mat, cord(rim, 0.0045, { closed: true, n: 64, sides: 3 }));
}

// a mattress with nothing under it, l along x by w, flat on the floor and flattened by years of somebody
export function floorMattress(B, l, w, { h = 0.1, seed = 1 } = {}) {
  const TX = [-0.36, -0.18, 0, 0.18, 0.36].map((q) => q * l), TZ = [-0.24, 0.24].map((q) => q * w);
  const top = (x, z) => { let y = 0.009 * (1 - (z / (w / 2)) ** 4) * (1 - (x / (l / 2)) ** 8) - 0.022 * Math.exp(-((x / (l * 0.3)) ** 2) - (z / (w * 0.27)) ** 2) + 0.004 * wob(x * 7 + seed, z * 8); for (const a of TX) for (const b of TZ) y -= 0.018 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 0.0024); return y; };
  B.geo('ticking', cushion(l, h, w, { r: 0.03, n: [30, 1, 12], rs: [1, 2, 1], at: seed * 0.37, skip: '-y', fn: (p) => { const t = clamp(p.y / h + 0.5, 0, 1); p.y += t * top(p.x, p.z); } }), 0, h / 2, 0);
  const a = l / 2 - 0.01, b = w / 2 - 0.01; for (const [y, e] of [[h - 0.014, 0], [0.014, 0]]) { const C = []; for (const [x0, z0, x1, z1, n] of [[-a, -b, a, -b, 20], [a, -b, a, b, 8], [a, b, -a, b, 20], [-a, b, -a, -b, 8]]) for (let i = 0; i < n; i++) { const q = (i + 0.5) / n; C.push([x0 + (x1 - x0) * q, y + e, z0 + (z1 - z0) * q]); } B.geo('ticking_cord', cord(C, 0.0045, { closed: true, n: 70, sides: 3 })); }
  for (const x of TX) for (const z of TZ) B.sphere('ticking_cord', x, h + top(x, z), z, 0.009, 1, 0.5, 1, 8);
}

// a stacking chair: a thin moulded seat and back on four splayed tube legs (at the origin, its sitter facing -z)
export function stackChair(B, mat, { legs = 'steel_dark', pad = 0 } = {}) {
  const t = pad || 0.016;
  B.geo(mat, keep('shellseat' + t, () => cushion(0.43, t, 0.42, { r: t * 0.45, rs: 1, n: [3, 1, 3], fn: (p) => { const x = p.x / 0.215, z = p.z / 0.21; p.y += 0.014 * x * x - 0.01 * (1 - z * z) - 0.022 * ss(0.5, 1, -z); p.x *= 1 - 0.08 * z ** 4; p.z *= 1 - 0.06 * x ** 4; } })), 0, 0.455, 0);
  B.geo(mat, keep('shellback' + t, () => cushion(0.42, 0.3, t, { r: t * 0.45, rs: 1, n: [3, 2, 1], fn: (p) => { const x = p.x / 0.21, y = p.y / 0.15; p.z += -0.035 * x * x - 0.012 * (1 - y * y); p.x *= 1 - 0.07 * y ** 4; p.y *= 1 - 0.1 * x ** 4; } })), 0, 0.71, 0.225, 0, -0.14);
  for (const s of [-1, 1]) {
    B.pipe(legs, [s * 0.215, 0.006, -0.215], [s * 0.18, 0.447, -0.16], 0.0105, 6); B.pipe(legs, [s * 0.215, 0.006, 0.225], [s * 0.18, 0.447, 0.16], 0.0105, 6);
    B.geo(legs, keep('upright' + s, () => cord([[s * 0.18, 0.44, 0.14], [s * 0.183, 0.452, 0.195], [s * 0.18, 0.52, 0.222], [s * 0.17, 0.66, 0.238], [s * 0.168, 0.8, 0.256]], 0.0095, { n: 7, sides: 5 })));
    for (const z of [-0.216, 0.226]) B.cyl('rubber', s * 0.216, 0.01, z, 0.014, 0.014, 0.02, 6);
  }
  for (const z of [-0.165, 0.165]) B.pipe(legs, [-0.18, 0.44, z], [0.18, 0.44, z], 0.009, 6);
}
// a recliner: a padded frame, a long back leant away, a rest swung up in front for your legs
export function recliner(B, mat, { seed = 1 } = {}) {
  const at = seed * 0.9;
  B.geo(mat, cushion(0.66, 0.24, 0.8, { r: 0.03, n: [2, 1, 2], at }), 0, 0.2, 0);
  for (const s of [-1, 1]) B.geo(mat, cushion(0.17, 0.52, 0.86, { r: 0.07, rs: 2, n: [1, 1, 3], at: at + s, skip: '-y', fn: (p) => { if (p.y > 0) p.y -= 0.016 * Math.exp(-(((p.z + 0.1) / 0.18) ** 2)); } }), s * 0.41, 0.33, -0.01);
  B.geo(mat, cushion(0.64, 0.17, 0.66, { r: 0.05, rs: 2, n: [4, 1, 4], at: at + 2, skip: '-y', fn: (p) => { if (p.y > 0) p.y += 0.02 * (1 - (p.x / 0.32) ** 4) * (1 - (p.z / 0.33) ** 4) - 0.035 * Math.exp(-((p.x / 0.17) ** 2) - ((p.z - 0.05) / 0.18) ** 2); } }), 0, 0.41, -0.08);
  B.push(0, 0.46, 0.3, 0, 0.36); B.geo(mat, cushion(0.66, 0.84, 0.19, { r: 0.07, rs: 2, n: [2, 12, 1], at: at + 3, fn: (p) => { const y = p.y / 0.42, f = ss(0, -0.09, p.z); p.z -= f * (0.02 * (1 - (p.x / 0.33) ** 4) * Math.abs(Math.sin((y + 1) * Math.PI * 1.5)) ** 0.5 + 0.02 * ss(0.45, 0.75, y)); p.x *= 1 - 0.08 * ss(0.5, 1, y); } }), 0, 0.36, 0.02); B.pop();
  B.push(0, 0.36, -0.45, 0, 0.1); B.geo(mat, cushion(0.6, 0.1, 0.44, { r: 0.045, rs: 2, n: [2, 1, 2], at: at + 4, fn: (p) => { if (p.y > 0) p.y += 0.012 * (1 - (p.x / 0.3) ** 4); } }), 0, 0, -0.22); B.pop();
  for (const s of [-1, 1]) { B.pipe('steel_dark', [s * 0.24, 0.2, -0.34], [s * 0.24, 0.3, -0.62], 0.01, 6); B.pipe('steel_dark', [s * 0.24, 0.3, -0.34], [s * 0.24, 0.33, -0.8], 0.01, 6); B.box('steel_dark', s * 0.28, 0, 0, 0.05, 0.08, 0.72); }
}
