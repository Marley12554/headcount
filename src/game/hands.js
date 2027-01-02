// Your hands: gloved, each grip modelled as one continuous skin over a set of finger bones. The bones are round cones
// joined with a smooth union (so palm, knuckles, fingers, thumb and wrist flow into each other, and two fingers side by
// side still have a crease between them), and the surface is meshed once at load (surface nets on a 2 mm grid, only
// near the skin). A grip's fingers are laid round the thing it holds, so they close on it whatever its size.
// Right hand; the left is its mirror image. Metres, in the hand's own frame: -z ahead, +x the back of the hand.
import * as THREE from 'three';

const V = (x, y, z) => [x, y, z];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// a cone with round ends, a (radius r1) to b (radius r2): set up once, then asked many times
function cone(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], yy = px * bx + py * by + pz * bz, zz = yy - l2;
    const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}
const ball = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;

// how thick each finger is at its four joints, glove and all (index, middle, ring, little), and the thumb
const GIRTH = [[0.0122, 0.0112, 0.0103, 0.0092], [0.0124, 0.0114, 0.0105, 0.0094], [0.0119, 0.0109, 0.0100, 0.0090], [0.0107, 0.0097, 0.0089, 0.0081]];
const THUMB = [0.0165, 0.0140, 0.0122, 0.0104];

// bones: { fingers: [[mcp, pip, dip, tip] x 4], thumb: [cmc, mcp, ip, tip], wrist, elbow, back: which way the back of the hand faces }
function skin(b) {
  const { fingers, thumb, wrist: W, elbow: E, back } = b, parts = [];
  const fd = V(E[0] - W[0], E[1] - W[1], E[2] - W[2]), fl = Math.hypot(...fd), along = (t) => V(W[0] + fd[0] / fl * t, W[1] + fd[1] / fl * t, W[2] + fd[2] / fl * t);
  // the palm: a bone from the wrist to each knuckle, run together
  const palm = fingers.map((f, i) => cone(W, f[0], 0.0205, GIRTH[i][0] * 1.12));
  const web = [0, 1, 2].map((i) => cone(fingers[i][0], fingers[i + 1][0], GIRTH[i][0] * 0.98, GIRTH[i + 1][0] * 0.98));
  const cuff = cone(W, along(0.075), 0.0245, 0.0285);
  const heel = cone(thumb[0], thumb[1], THUMB[0] * 1.12, THUMB[1] * 1.05); // the ball of the thumb
  const knob = fingers.map((f, i) => ball(V(f[0][0] + back[0] * 0.0045, f[0][1] + back[1] * 0.0045, f[0][2] + back[2] * 0.0045), GIRTH[i][0] * 1.0));
  const palmD = (x, y, z) => {
    let d = 1; for (const f of palm) d = smin(d, f(x, y, z), 0.016);
    for (const f of web) d = smin(d, f(x, y, z), 0.010);
    d = smin(d, heel(x, y, z), 0.020);
    for (const f of knob) d = smin(d, f(x, y, z), 0.007);
    return smin(d, cuff(x, y, z), 0.018);
  };
  const chain = (J, R) => {
    const s = [0, 1, 2].map((i) => cone(J[i], J[i + 1], R[i], R[i + 1]));
    const joints = [1, 2].map((i) => ball(J[i], R[i] * 1.035));
    return { root: s[0], all: (x, y, z) => { let d = s[0](x, y, z); d = smin(d, s[1](x, y, z), 0.0045); d = smin(d, s[2](x, y, z), 0.004); for (const j of joints) d = smin(d, j(x, y, z), 0.003); return d; } };
  };
  const reach = (J) => { const c = J[0].map((_, k) => (J[0][k] + J[1][k] + J[2][k] + J[3][k]) / 4); return [...c, Math.max(...J.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]))) + 0.028]; };
  const F = fingers.map((f, i) => ({ ...chain(f, GIRTH[i]), b: reach(f) })), T = { ...chain(thumb, THUMB), b: reach(thumb) };
  const off = (b, x, y, z, d) => { const h = Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3]; return h > d && h > 0; };
  const dist = (x, y, z) => {
    const p = palmD(x, y, z); let d = p;
    // each finger melts into the palm at its root only: a fingertip folded on to the palm keeps its own edge
    for (const f of F) if (!off(f.b, x, y, z, d)) d = Math.min(d, smin(p, f.root(x, y, z), 0.009), f.all(x, y, z));
    return off(T.b, x, y, z, d) ? d : Math.min(d, smin(p, T.root(x, y, z), 0.014), T.all(x, y, z));
  };
  parts.push(...fingers.flat(), ...thumb, W, along(0.075));
  // where on the hand a bit of skin is: u = how much it faces the way the back of the hand does (1) or the palm (-1), joint = how near a finger joint, s > 0 past the root of a finger or thumb
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((q) => q / l); };
  const segs = [...fingers, thumb].flatMap((J, fi) => { const side = cross(sub(J[1], J[0]), sub(J[3], J[1])); return [0, 1, 2].map((k) => { const d = unit(sub(J[k + 1], J[k])); const up = unit(cross(d, side)); return { a: J[k], d, len: Math.hypot(...sub(J[k + 1], J[k])), up, k, fi, r: (fi < 4 ? GIRTH[fi] : THUMB)[k] }; }); });
  const face = (p, n) => {
    let best = null, bd = 1e9; for (const s of segs) { const q = sub(p, s.a), t = Math.max(0, Math.min(s.len, dot(q, s.d))), e = Math.hypot(q[0] - s.d[0] * t, q[1] - s.d[1] * t, q[2] - s.d[2] * t) - s.r; if (e < bd) { bd = e; best = s; s.t = t / s.len; } }
    if (bd > 0.0035) return { u: dot(n, back), joint: 0, finger: 0, s: 0 };
    return { u: dot(n, best.up), finger: 1, s: best.k + best.t - (best.fi === 4 ? 0.95 : 0.5), joint: best.k > 0 ? Math.max(0, 1 - best.t * best.len / 0.007) : Math.max(0, 1 - (1 - best.t) * best.len / 0.007) };
  };
  return { dist, pts: parts, along, face };
}

// the glove's colours: grey leather fingers and thumb, worn darker in places, sewn to a dark canvas hand, a dark strap at the wrist
const rgb = (h) => new THREE.Color(h).toArray(), LEATHER = rgb(0x7a7c80), WORN = rgb(0x4a4c50), CLOTH = rgb(0x46423c), CLOTHW = rgb(0x302d29), STRAP = rgb(0x17181a);
// surface nets: one vertex per cell the skin passes through, pulled on to it, a quad per crossed edge
// (a generator: it stops for breath often, so the loading page never stands still)
function* mesh(s, H = 0.0026) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of s.pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - 0.034); hi[k] = Math.max(hi[k], p[k] + 0.034); }
  const B = 4, n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / H / B) * B + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const D = new Float32Array(n[0] * n[1] * n[2]).fill(9), reach = (B / 2 + 1) * H * Math.sqrt(3) + 0.006;
  for (let k = 0; k < n[2] - 1; k += B, yield) for (let j = 0; j < n[1] - 1; j += B) for (let i = 0; i < n[0] - 1; i += B) {
    const c = s.dist(lo[0] + (i + B / 2) * H, lo[1] + (j + B / 2) * H, lo[2] + (k + B / 2) * H), far = Math.abs(c) > reach;
    for (let c2 = k; c2 <= k + B; c2++) for (let b2 = j; b2 <= j + B; b2++) for (let a = i; a <= i + B; a++) { const q = at(a, b2, c2); if (D[q] !== 9) { if (!far && Math.abs(D[q]) >= 5) D[q] = s.dist(lo[0] + a * H, lo[1] + b2 * H, lo[2] + c2 * H); continue; } D[q] = far ? Math.sign(c) * 5 : s.dist(lo[0] + a * H, lo[1] + b2 * H, lo[2] + c2 * H); }
  }
  const id = new Int32Array(D.length).fill(-1), P = [], N = [], C = [], I = [], e = 0.0008, dir = s.along(1).map((v, k) => v - s.along(0)[k]);
  for (let k = 0; k < n[2] - 1; k++, yield) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let neg = 0, m = 0, x = 0, y = 0, z = 0; const q = at(i, j, k);
    const v = [D[q], D[q + 1], D[q + n[0]], D[q + n[0] + 1], D[q + n[0] * n[1]], D[q + n[0] * n[1] + 1], D[q + n[0] * n[1] + n[0]], D[q + n[0] * n[1] + n[0] + 1]];
    for (let t = 0; t < 8; t++) if (v[t] < 0) neg++;
    if (!neg || neg === 8) continue;
    for (const [a, b2] of EDGES) { if ((v[a] < 0) === (v[b2] < 0)) continue; const t = v[a] / (v[a] - v[b2]); x += (a & 1) + ((b2 & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b2 >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b2 >> 2) - (a >> 2)) * t; m++; }
    x /= m; y /= m; z /= m;
    let X = lo[0] + (i + x) * H, Y = lo[1] + (j + y) * H, Z = lo[2] + (k + z) * H; const d = s.dist, o = d(X, Y, Z);
    let gx = v[1] + v[3] + v[5] + v[7] - v[0] - v[2] - v[4] - v[6], gy = v[2] + v[3] + v[6] + v[7] - v[0] - v[1] - v[4] - v[5], gz = v[4] + v[5] + v[6] + v[7] - v[0] - v[1] - v[2] - v[3], l = Math.hypot(gx, gy, gz) || 1;
    X -= gx / l * o; Y -= gy / l * o; Z -= gz / l * o;
    const o2 = d(X, Y, Z); gx = d(X + e, Y, Z) - o2; gy = d(X, Y + e, Z) - o2; gz = d(X, Y, Z + e) - o2; l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    // how shut in this bit of skin is (between fingers, under a knuckle): darker there, as leather in a crease is
    const open = Math.min(1, Math.max(0, d(X + gx * 0.007, Y + gy * 0.007, Z + gz * 0.007) / 0.007)), near = Math.min(1, Math.max(0, d(X + gx * 0.0025, Y + gy * 0.0025, Z + gz * 0.0025) / 0.0025));
    const w = (X - s.along(0)[0]) * dir[0] + (Y - s.along(0)[1]) * dir[1] + (Z - s.along(0)[2]) * dir[2];
    let shade = 0.25 + 0.75 * open * (0.45 + 0.55 * near);
    const F = s.face([X, Y, Z], [gx, gy, gz]), ss = (a, b2, q2) => { const t = Math.min(1, Math.max(0, (q2 - a) / (b2 - a))); return t * t * (3 - 2 * t); };
    const strap = ss(0.022, 0.025, w) * (1 - ss(0.040, 0.043, w));
    shade *= 1 - 0.55 * F.finger * Math.exp(-((F.u / 0.08) ** 2)); // the seam down each side of a finger
    shade *= 1 - 0.42 * F.joint * ss(0.2, 0.7, F.u); // folds over a bent joint
    const lea = F.finger * ss(-0.03, 0.03, F.s); shade *= 1 - 0.6 * F.finger * Math.exp(-((F.s / 0.05) ** 2)); // the leather, and the seam where it starts
    const wear = 0.5 + 0.5 * Math.sin(X * 91 + Math.sin(Z * 67) * 2) * Math.sin(Y * 83 + Z * 41); // handled darker in places
    const col = [0, 1, 2].map((c) => { const wk = 0.55 * wear + 0.25 * ss(-0.2, 0.5, F.u), l1 = LEATHER[c] + (WORN[c] - LEATHER[c]) * wk, c1 = CLOTH[c] + (CLOTHW[c] - CLOTH[c]) * wk, q2 = c1 + (l1 - c1) * lea; return (q2 + (STRAP[c] - q2) * strap) * shade; });
    id[q] = P.length / 3; P.push(X, Y, Z); N.push(gx, gy, gz); C.push(...col);
  }
  const nx = n[0], nxy = n[0] * n[1];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const q = at(i, j, k), s0 = D[q] < 0;
    for (const [st, u, v] of [[1, nx, nxy], [nx, nxy, 1], [nxy, 1, nx]]) {
      if (s0 === (D[q + st] < 0)) continue;
      const a = id[q - u - v], b = id[q - v], c = id[q], d = id[q - u]; if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (s0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// the jacket sleeve: a tube of heavy cloth down the forearm, bunched into folds towards the hand, with a hem
function sleeve(W, E) {
  const a = new THREE.Vector3(...W), d = new THREE.Vector3(...E).sub(a), L = d.length(); d.normalize();
  const u = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), v = new THREE.Vector3().crossVectors(d, u), R = 36, S = 60, P = [], C = [], I = [];
  for (let i = 0; i <= S; i++) {
    const k = i / S, t = i === 0 ? 0.052 : 0.046 + (k ** 1.15) * (L - 0.046), base = i === 0 ? 0.027 : 0.0335 + k * 0.019, bunch = Math.exp(-k * 3.2);
    for (let j = 0; j <= R; j++) {
      const q = j / R * Math.PI * 2, x = t * 100;
      // folds run across the sleeve, each fading out part of the way round
      let f = (Math.sin(x * 2.35 + Math.sin(q + 0.6) * 1.7) * 0.6 + Math.sin(x * 1.3 - Math.sin(q * 2 + 1) * 1.2) * 0.5) * (0.55 + 0.45 * Math.sin(q * 1 + x * 0.35));
      const hem = i > 0 && t < 0.058 ? 1 : 0; if (hem) f = 0.25;
      const r = base + (i === 0 ? 0 : f * (0.0012 + 0.0026 * bunch)) + hem * 0.0012, sh = i === 0 ? 0.15 : 0.6 + 0.4 * Math.max(-1, Math.min(1, f));
      const c = Math.cos(q) * r, s = Math.sin(q) * r * 0.94;
      P.push(a.x + d.x * t + u.x * c + v.x * s, a.y + d.y * t + u.y * c + v.y * s, a.z + d.z * t + u.z * c + v.z * s); C.push(sh, sh, sh);
    }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const p = i * (R + 1) + j, q = p + R + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ---- the grips ----
// closed round a bar lying along z, r its radius: the fingers go under it and come up its near side, the thumb lies along the top
function gripBones(r) {
  const LEN = [[0.043, 0.026, 0.021], [0.046, 0.029, 0.022], [0.043, 0.027, 0.021], [0.034, 0.021, 0.019]];
  const Z = [-0.040, -0.0185, 0.003, 0.0225], A0 = [0.50, 0.20, -0.12, -0.42], fingers = LEN.map((l, i) => {
    let a = A0[i]; const out = [], g = GIRTH[i];
    for (let k = 0; k < 4; k++) {
      const q = r + g[k] * (k ? 0.96 : 1.12); out.push(V(Math.cos(a) * q, Math.sin(a) * q, Z[i] - k * 0.0012));
      if (k < 3) a -= 2 * Math.asin(Math.min(0.98, l[k] / 2 / (r + g[k])));
    }
    return out;
  });
  const y = r + THUMB[3] * 0.95;
  const thumb = [V(0.030, 0.002, 0.052), V(0.016, y + 0.003, 0.022), V(0.003, y + 0.003, -0.008), V(-0.005, y - 0.0005, -0.034)];
  return { fingers, thumb, wrist: V(0.040, -0.022, 0.068), elbow: V(0.125, -0.255, 0.40), back: V(0.9, 0.42, 0) };
}
// a small flat thing held up to look at: the thumb on its near face, the first two fingers behind it, the others folded
const PINCH = {
  fingers: [
    [V(0.056, -0.020, -0.030), V(0.040, 0.014, -0.050), V(0.016, 0.018, -0.046), V(-0.003, 0.024, -0.0335)],
    [V(0.060, -0.041, -0.027), V(0.036, -0.012, -0.054), V(0.010, -0.007, -0.047), V(-0.006, 0.005, -0.034)],
    [V(0.060, -0.061, -0.018), V(0.030, -0.043, -0.041), V(0.009, -0.040, -0.027), V(0.014, -0.044, -0.008)],
    [V(0.055, -0.079, -0.006), V(0.028, -0.066, -0.026), V(0.011, -0.062, -0.013), V(0.017, -0.064, 0.004)],
  ],
  thumb: [V(0.043, -0.080, 0.034), V(0.034, -0.045, 0.026), V(0.016, -0.014, 0.008), V(0.000, 0.012, -0.0085)],
  wrist: V(0.056, -0.108, 0.036), elbow: V(0.150, -0.370, 0.26), back: V(0.8, 0, -0.6),
};

// closed round an upright handle or an edge, the arm coming straight at it: as above, with the wrist round behind the knuckles
const HOOK = () => { const b = gripBones(0.0115); return { fingers: b.fingers, thumb: [V(0.034, 0.050, -0.036), V(0.012, 0.040, -0.046), V(-0.012, 0.026, -0.040), V(-0.024, 0.006, -0.030)], wrist: V(0.046, 0.078, -0.002), elbow: V(0.150, 0.560, 0.150), back: V(1, 0.1, 0) }; };
// open and flat, put down on something to lean on or shove: fingers ahead (-z), the back of the hand up (+y)
const FLAT = {
  fingers: [
    [V(-0.031, 0.002, -0.004), V(-0.037, 0.005, -0.046), V(-0.041, -0.001, -0.071), V(-0.044, -0.009, -0.090)],
    [V(-0.010, 0.004, -0.008), V(-0.012, 0.007, -0.053), V(-0.013, 0.000, -0.081), V(-0.014, -0.009, -0.101)],
    [V(0.011, 0.003, -0.004), V(0.014, 0.006, -0.046), V(0.017, 0.000, -0.072), V(0.019, -0.009, -0.092)],
    [V(0.030, 0.000, 0.006), V(0.037, 0.003, -0.026), V(0.042, -0.002, -0.046), V(0.045, -0.009, -0.063)],
  ],
  thumb: [V(-0.026, -0.004, 0.054), V(-0.052, -0.004, 0.028), V(-0.069, -0.005, 0.002), V(-0.078, -0.010, -0.020)],
  wrist: V(0.000, 0.006, 0.082), elbow: V(0.050, 0.390, 0.600), back: V(0, 1, 0.1),
};

// a fine grain in the surface, worked out from where on the hand a pixel is: leather and cloth, not plastic
const grain = (f, k) => (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGr = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGr;
float grH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float grN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(grH(i), grH(i + vec3(1,0,0)), f.x), mix(grH(i + vec3(0,1,0)), grH(i + vec3(1,1,0)), f.x), f.y), mix(mix(grH(i + vec3(0,0,1)), grH(i + vec3(1,0,1)), f.x), mix(grH(i + vec3(0,1,1)), grH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 grP = vGr * ${f.toFixed(1)}; float gr0 = grN(grP);
normal = normalize(normal + ${k.toFixed(2)} * (vec3(grN(grP + vec3(0.6,0,0)), grN(grP + vec3(0,0.6,0)), grN(grP + vec3(0,0,0.6))) - gr0));
diffuseColor.rgb *= 0.82 + 0.36 * gr0;`);
};
let glove, cloth; const made = new Map();
function mats() {
  if (glove) return;
  glove = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.56, metalness: 0, vertexColors: true, side: THREE.DoubleSide }); // (coloured by the skin itself). DoubleSide: the mirrored left hand
  glove.onBeforeCompile = grain(620, 0.34)
  cloth = new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  cloth.onBeforeCompile = grain(900, 0.3); cloth.customProgramCacheKey = () => 'cloth'; glove.customProgramCacheKey = () => 'glove';
}
function* shape(how) { const b = how === 'pinch' ? PINCH : how === 'hook' ? HOOK() : how === 'flat' ? FLAT : gripBones(how), g = yield* mesh(skin(b)); made.set(how, [g, sleeve(b.wrist, b.elbow)]); }
// make the shapes ahead of time, a few milliseconds at a go
export async function warmHands(breathe) { for (const how of [GRIP.torch, GRIP.bar, GRIP.pinch, GRIP.hook, GRIP.flat]) for (const _ of shape(how)) await breathe(); }
// where a hand's wrist is, and which way its cuff leads off it (arms.js)
export const WRIST = Object.fromEntries([['hook', HOOK()], ['flat', FLAT]].map(([k, b]) => [k, { at: new THREE.Vector3(...b.wrist), dir: new THREE.Vector3(...b.elbow).sub(new THREE.Vector3(...b.wrist)).normalize() }]));
export const GRIP = { torch: 0.016, bar: 0.0125, pinch: 'pinch', hook: 'hook', flat: 'flat' };
// a hand, by what it's doing: 'pinch', or a bar's radius to close round
export function buildHand(how) {
  mats();
  if (!made.has(how)) { const w = shape(how); while (!w.next().done); }
  const g = new THREE.Group(), [h, s] = made.get(how);
  for (const [geo, m] of [[h, glove], [s, cloth]]) { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; g.add(o); }
  return g;
}
