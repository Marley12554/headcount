// Soft things: cushions, mattresses, pillows, blankets, hung clothes. Made of rounded, sagging, creased shapes in place of boxes,
// for anything you can walk right up to. Every shape here is an ordinary geometry handed to the Builder, so it's merged with the
// rest of its material and costs no more draws than the box it replaces.
//
// A piece's uv is in metres of its own cloth, so a weave is the same size on everything, and every piece starts at its own place
// in the cloth (at), so no two are stained alike.
import * as THREE from 'three';
import { clamp } from '../util.js';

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

// a box w by h by d round the origin with its edges rounded to r, cut into n = [x, y, z] spans between them (rs: spans round each edge),
// then pushed about by fn(p): p is moved in place, and the same place always has to move the same way
export function cushion(w, h, d, { r = 0.03, n = [6, 1, 6], rs = 2, at = 0, fn = null, bottom = true } = {}) {
  const H = [w / 2, h / 2, d / 2], R = Math.min(r, ...H), pos = [], uv = [], idx = [];
  const line = (q, k) => { const a = H[q] - R, o = []; for (let i = rs; i > 0; i--) o.push(-a - R * Math.tan(i / rs * Math.PI / 4)); for (let i = 0; i <= k; i++) o.push(a > 1e-6 ? -a + 2 * a * i / k : 0); for (let i = 1; i <= rs; i++) o.push(a + R * Math.tan(i / rs * Math.PI / 4)); return o.filter((v, i) => !i || v - o[i - 1] > 1e-7); };
  const L = [line(0, n[0]), line(1, n[1]), line(2, n[2])], p = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [a, b, q, s] of [[0, 2, 1, 1], [0, 2, 1, -1], [0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1]]) {
    if (q === 1 && s < 0 && !bottom) continue;
    const base = pos.length / 3, A = L[a], C = L[b];
    for (const v of C) for (const u of A) {
      const e = [0, 0, 0]; e[a] = u; e[b] = v; e[q] = s * H[q]; p.set(...e);
      c.set(clamp(p.x, -H[0] + R, H[0] - R), clamp(p.y, -H[1] + R, H[1] - R), clamp(p.z, -H[2] + R, H[2] - R)); p.sub(c); if (p.lengthSq() > 1e-12) p.setLength(R); p.add(c);
      // (the sides carry on from the top's cloth over the edge)
      const y = H[1] - p.y; uv.push(...(q === 1 ? [p.x + (s < 0 ? 3 : 0), p.z] : q === 2 ? [p.x, s * (H[2] + y)] : [s * (H[0] + y), p.z]).map((z) => z + at));
      if (fn) fn(p); pos.push(p.x, p.y, p.z);
    }
    const flip = (q === 1) === (s > 0) ? q === 1 : q === 2 ? s < 0 : s > 0, W = A.length;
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
  for (const s of [1, -1]) B.geo(mat, sheet(26, 32, (u, v) => { const k = (t) => Math.sin((t - 0.5) * Math.PI); return P(k(u), k(v), s); }, { lu: w, lv: d, at: at + (s < 0 ? 2 : 0), flip: s > 0 }));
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
  B.geo('ticking', cushion(1.84, MH, 0.66, { r: 0.026, rs: 2, n: [46, 1, 18], at: seed * 0.37, bottom: false, fn: (p) => { const top = p.y / MH + 0.5, y = bed(p.x, p.z), lo = MY - MH / 2 - sag(p.x, p.z); const x = p.x, z = p.z; p.z += Math.sign(z) * side(x) * ss(0.2, 0.33, Math.abs(z)) + Math.sign(z) * 0.006 * Math.sin(Math.PI * top) * ss(0.28, 0.33, Math.abs(z)); p.y = lo + (y - lo) * top; } }));
  for (const top of [0.86, 0.1]) { const pts = [], a = 0.908, b = 0.322, c = 0.03; // corded seams, top and bottom
    for (let i = 0; i <= 24; i++) pts.push([-a + c + (2 * a - 2 * c) * i / 24, -b - 0.008]); for (let i = 1; i < 10; i++) pts.push([a + 0.008, -b + c + (2 * b - 2 * c) * i / 10]); for (let i = 0; i <= 24; i++) pts.push([a - c - (2 * a - 2 * c) * i / 24, b + 0.008]); for (let i = 1; i < 10; i++) pts.push([-a - 0.008, b - c - (2 * b - 2 * c) * i / 10]);
    B.geo('ticking_cord', cord(pts.map(([x, z]) => { const lo = MY - MH / 2 - sag(x, z); return [x, lo + (bed(x, clamp(z, -0.32, 0.32)) - lo) * top, z + (Math.abs(z) > 0.3 ? Math.sign(z) * side(x) : 0)]; }), 0.0042, { closed: true, n: 130, sides: 5 })); }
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
  const wool = (a, b, n, mat) => B.geo(mat, sheet(n, 34, cloth, { lu: LEN, lv: WID, u0: a, u1: b, at: seed * 0.61, flip: true }));
  wool(0, 0.875, 72, 'wool'); wool(0.875, 0.915, 4, 'wool_band'); wool(0.915, 1, 8, 'wool');
  const edge = (f, n) => { const p = []; for (let i = 0; i <= n; i++) p.push(f(i / n)); return p; };
  B.geo('wool_band', cord(edge((t) => cloth(t, 1), 44), 0.0042, { n: 100, sides: 5 })); B.geo('wool_band', cord(edge((t) => cloth(1, t), 30), 0.0042, { n: 64, sides: 5 }));
}
