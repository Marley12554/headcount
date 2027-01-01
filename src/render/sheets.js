// The base sheets the building's surfaces are drawn from. Each is one square that repeats, so it only holds the fine
// grain of the material (sand, pores, fibres, stipple), spread evenly, with nothing in it big or odd enough to be
// recognised when it comes round again. Everything you could recognise (dirt, damp, stains, streaks, which veins a
// slab has, how each tile or board differs from the next) is laid over it by place in the shader: see antitile.js.
// Sheets are neutral grey and shared; the material's own colour tints them. Written straight into data textures, so the
// alpha channel can carry a second mask (the veins of the stone, the marks on the drywall).
import * as THREE from 'three';
import { mulberry32, clamp } from '../util.js';
import { getAniso } from './textures.js';

// ---------- noise ----------
// tileable gradient noise, cx by cy cells over the sheet, about -0.7..0.7. (Gradient noise, not the value noise the
// old textures used: that one shows its square lattice as blocky, axis-aligned blobs once it's enlarged)
export function perlin(w, h, cx, cy, seed) {
  const r = mulberry32(seed), n = cx * cy, gx = new Float32Array(n), gy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const X0 = new Int32Array(w), X1 = new Int32Array(w), TX = new Float32Array(w), SX = new Float32Array(w);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let x = 0; x < w; x++) { const f = x / w * cx, i = Math.floor(f); X0[x] = i % cx; X1[x] = (i + 1) % cx; TX[x] = f - i; SX[x] = fade(f - i); }
  const out = new Float32Array(w * h);
  for (let y = 0, k = 0; y < h; y++) {
    const f = y / h * cy, i = Math.floor(f), ty = f - i, sy = fade(ty), r0 = (i % cy) * cx, r1 = ((i + 1) % cy) * cx;
    for (let x = 0; x < w; x++, k++) {
      const a = r0 + X0[x], b = r0 + X1[x], c = r1 + X0[x], d = r1 + X1[x], tx = TX[x], sx = SX[x];
      const na = gx[a] * tx + gy[a] * ty, nb = gx[b] * (tx - 1) + gy[b] * ty, nc = gx[c] * tx + gy[c] * (ty - 1), nd = gx[d] * (tx - 1) + gy[d] * (ty - 1);
      const p = na + (nb - na) * sx, q = nc + (nd - nc) * sx;
      out[k] = p + (q - p) * sy;
    }
  }
  return out;
}
// octaves of it, evened out to mean 0 and spread 1 (so every use can say how strong it wants it)
export function noise(w, h, cx, cy, oct, seed, gain = 0.5) {
  const out = new Float32Array(w * h);
  let amp = 1;
  for (let o = 0; o < oct; o++) {
    const n = perlin(w, h, cx, cy, seed + o * 131);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    amp *= gain; cx *= 2; cy *= 2;
  }
  let m = 0, s = 0;
  for (let i = 0; i < out.length; i++) m += out[i];
  m /= out.length;
  for (let i = 0; i < out.length; i++) s += (out[i] - m) ** 2;
  s = Math.sqrt(s / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - m) / s;
  return out;
}
function white(n, seed) { const r = mulberry32(seed), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; }
// even, directionless grain about r texels across: white noise blurred (twice, so it's round), spread 1
function grain(w, h, r, seed) {
  let a = white(w * h, seed); const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) for (const [st, len, cross, cs] of [[1, w, h, w], [w, h, w, 1]]) {
    const o = new Float32Array(w * h);
    for (let j = 0; j < cross; j++) { const b = j * cs; let s = 0; for (let i = -r; i <= r; i++) s += a[b + ((i + len) % len) * st]; for (let i = 0; i < len; i++) { o[b + i * st] = s / n; s += a[b + ((i + r + 1) % len) * st] - a[b + ((i - r + len) % len) * st]; } }
    a = o;
  }
  let v = 0; for (let i = 0; i < a.length; i++) v += a[i] * a[i]; v = Math.sqrt(v / a.length);
  for (let i = 0; i < a.length; i++) a[i] /= v;
  return a;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- writing textures ----------
function dataTex(d, w, h, srgb) {
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = getAniso();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// grey (or [r, g, b] tints of it) with a mask in alpha
function colorTex(k, w, h, { a = null, warm = null } = {}) {
  const d = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = k[i] * 255, t = warm ? warm[i] : 0;
    d[i * 4] = clamp(v * (1 + t * 0.5), 0, 255); d[i * 4 + 1] = clamp(v, 0, 255); d[i * 4 + 2] = clamp(v * (1 - t), 0, 255);
    d[i * 4 + 3] = a ? clamp(a[i] * 255, 0, 255) : 255;
  }
  return dataTex(d, w, h, true);
}
// height in texels: slopes come out as they'd be if the sheet were carved
function normalTex(H, w, h) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0, i = 0; y < h; y++) {
    const yu = ((y + 1) % h) * w, yd = ((y - 1 + h) % h) * w;
    for (let x = 0; x < w; x++, i++) {
      const dx = (H[y * w + (x + 1) % w] - H[y * w + (x - 1 + w) % w]) * 0.5, dy = (H[yu + x] - H[yd + x]) * 0.5;
      const l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      d[i * 4] = 127.5 - dx * l; d[i * 4 + 1] = 127.5 - dy * l; d[i * 4 + 2] = 127.5 + l; d[i * 4 + 3] = 255;
    }
  }
  return dataTex(d, w, h, false);
}
// a soft round dab added into an array, wrapping at the edges
function dab(A, w, h, x, y, r, amt) {
  const R = Math.ceil(r + 1), cx = Math.floor(x), cy = Math.floor(y);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const d = Math.hypot(cx + i - x, cy + j - y); if (d > r + 0.7) continue;
    A[((cy + j) % h + h) % h * w + ((cx + i) % w + w) % w] += amt * (1 - smooth(r * 0.35, r + 0.7, d));
  }
}
const cache = {};
// a sheet that takes long to draw is written as a generator: each bare "yield" is a place where the loading screen may
// stop for a moment to answer the phone (see warmSheets). Asked for directly, it's drawn straight through
let listing = null;
const once = (k, f) => {
  if (listing) { listing.push([k, f]); return null; }
  if (cache[k]) return cache[k];
  let v = f();
  if (v && v.next) { let s; do s = v.next(); while (!s.done); v = s.value; }
  return (cache[k] = v);
};
// while loading: every sheet the building uses, a piece at a time, with a breath (see game/inpieces.js) between pieces
export async function warmSheets(breathe) {
  const list = listing = [];
  try { for (const f of [noiseSheet, paintSheet, concreteSheet, asphaltSheet, paverSheet, stoneSheet, ceilingSheet, woodSheet, drywallSheet, carpetSheet, plainSheet, twillSheet, tickSheet, leatherSheet]) f(); } finally { listing = null; }
  for (const [k, f] of list) {
    if (cache[k]) continue;
    let v = f();
    if (v && v.next) { let s; while (!(s = v.next()).done) await breathe(); v = s.value; }
    if (!cache[k]) cache[k] = v; // (unless something asked for it meanwhile and drew its own)
    await breathe();
  }
}

// four noises for the shader, one to a channel, mean 0.5: two broad ones with everything from blots to specks in them,
// one that starts finer, one finer still
export function noiseSheet() {
  return once('noise', function* () {
    const w = 512, h = 512, C = [];
    for (const [c, oct, seed] of [[4, 6, 9173], [4, 6, 4421], [16, 4, 777], [48, 3, 313]]) { C.push(noise(w, h, c, c, oct, seed)); yield; }
    const d = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = clamp(127.5 + C[c][i] * 0.17 * 255, 0, 255);
    return dataTex(d, w, h, false);
  });
}

// ---------- the sheets. size: metres one sheet covers; base: what grey stands for the plain colour ----------
// rolled wall paint: a fine stipple, almost no tone of its own
export const paintSheet = () => once('paint', () => {
  const w = 512, h = 512, a = noise(w, h, 20, 20, 4, 11), st = grain(w, h, 1, 12), g = white(w * h, 13);
  const k = new Float32Array(w * h), H = new Float32Array(w * h);
  for (let i = 0; i < k.length; i++) { k[i] = 0.8 + a[i] * 0.006 + st[i] * 0.006 + g[i] * 0.008; H[i] = st[i] * 0.16 + a[i] * 0.05; }
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 1.6, base: 0.8 };
});

// cast concrete: sand, a little cloudiness, and air holes of all sizes scattered unevenly
export const concreteSheet = () => once('conc', function* () {
  const w = 1024, h = 1024, a = noise(w, h, 26, 26, 5, 21, 0.55); yield;
  const f = grain(w, h, 2, 22), g = white(w * h, 23); yield;
  const pits = new Float32Array(w * h), r = mulberry32(24);
  for (let i = 0; i < 3400; i++) {
    const x = r() * w, y = r() * h; if (a[Math.floor(y) * w + Math.floor(x)] + r() * 2.4 < 0.6) continue;
    const s = 0.5 + Math.pow(r(), 7) * 3.4; dab(pits, w, h, x, y, s, 0.35 + r() * 0.5);
  }
  const k = new Float32Array(w * h), H = new Float32Array(w * h);
  for (let i = 0; i < k.length; i++) { const p = Math.min(1, pits[i]); k[i] = (0.76 + a[i] * 0.022 + f[i] * 0.02 + g[i] * 0.045) * (1 - p * 0.3); H[i] = a[i] * 0.22 + f[i] * 0.2 + g[i] * 0.06 - p * 1.1; }
  yield;
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 3, base: 0.76 };
});

// cloth, a sheet of it 20 to 30 cm across, woven thread by thread. plain: over one, under one (canvas, cotton); twill: over two,
// each row one further along, and brushed up (wool); tick: a mattress's close twill, in stripes
function* cloth(w, seed, { thread, twill = 0, fuzz = 0.1, slub = 0.1, stripe = null, size }) {
  const k = new Float32Array(w * w), H = new Float32Array(w * w), g = white(w * w, seed), f = grain(w, w, 2, seed + 1), r = mulberry32(seed + 2), N = Math.round(w / thread), warp = [], weft = [];
  for (let i = 0; i < N; i++) { warp.push((r() - 0.5) * slub); weft.push((r() - 0.5) * slub); } yield;
  const warm = stripe ? new Float32Array(w * w) : null;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = x / w * N, b = y / w * N, m = Math.floor(a), n = Math.floor(b), up = twill ? ((m + n) % 4 + 4) % 4 < 2 : (m + n) % 2 === 0;
    const e = up ? a - m - 0.5 : b - n - 0.5, l = up ? b - n - 0.5 : a - m - 0.5, hi = (1 - e * e * 3.2) * (1 - l * l * (twill ? 0.5 : 1.3)) * (1 + (up ? warp[m] : weft[n]) * 2);
    H[i] = hi * 0.9 * (1 - fuzz) + f[i] * fuzz * 1.5; k[i] = (0.62 + 0.13 * hi + (up ? warp[m] : weft[n]) * 0.5 + f[i] * 0.1 * fuzz + g[i] * (0.05 + 0.1 * fuzz));
    if (stripe) { const q = stripe(y / w); if (q) { k[i] *= 1 - 0.52 * q; warm[i] = -0.2 * q; } }
  }
  yield; return { map: colorTex(k, w, w, { warm }), normal: normalTex(H, w, w), size, base: 0.69 };
}
export const plainSheet = () => once('cplain', () => cloth(512, 71, { thread: 4, size: 0.24 }));
export const twillSheet = () => once('ctwill', () => cloth(512, 75, { thread: 6.4, twill: 1, fuzz: 0.55, slub: 0.16, size: 0.26 }));
export const tickSheet = () => once('ctick', () => cloth(512, 79, { thread: 4, twill: 1, fuzz: 0.05, size: 0.24, stripe: (x) => { const q = (x * 6) % 1; return (q > 0.36 && q < 0.54) || (q > 0.62 && q < 0.66) || (q > 0.24 && q < 0.28) ? 1 : 0; } }));

// leather: a fine pebbled grain, and the creases it has taken
export const leatherSheet = () => once('leather', function* () {
  const w = 512, a = noise(w, w, 74, 74, 2, 83), b = noise(w, w, 9, 9, 4, 84); yield;
  const g = white(w * w, 85), k = new Float32Array(w * w), H = new Float32Array(w * w);
  for (let i = 0; i < k.length; i++) { const p = Math.min(1, Math.abs(a[i]) * 1.5), c = Math.max(0, 1 - Math.abs(b[i]) * 9); H[i] = p * 1.3 - c * 1.1; k[i] = 0.7 + p * 0.07 - c * 0.07 + g[i] * 0.02; }
  return { map: colorTex(k, w, w), normal: normalTex(H, w, w), size: 0.24, base: 0.73 };
});

// asphalt: stones of many sizes and greys packed in dark binder
export const asphaltSheet = () => once('asph', function* () {
  const w = 1024, h = 1024, a = noise(w, h, 24, 24, 4, 31), g = white(w * h, 32), r = mulberry32(33);
  const k = new Float32Array(w * h).fill(0.42), H = new Float32Array(w * h);
  // each stone covers what's under it (later ones lie on top), a shade of its own, rounded at the rim
  for (let n = 0; n < 62000; n++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h), s = 0.8 + Math.pow(r(), 3) * 3.4, sh = 0.44 + r() * 0.24 + (r() < 0.03 ? 0.14 : 0), sq = 0.65 + r() * 0.7, R = Math.ceil(s * 1.3);
    if (n % 12000 === 0) yield;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i * sq, j / sq); if (d > s) continue;
      const q = ((y + j) & 1023) * w + ((x + i) & 1023), e = 1 - (d / s) ** 2; k[q] += (sh - k[q]) * Math.min(1, e * 2.2); H[q] += (s * 0.22 * e - H[q]) * Math.min(1, e * 2.2);
    }
  }
  for (let i = 0; i < k.length; i++) k[i] = clamp(k[i] * (1 + a[i] * 0.04) + g[i] * 0.03, 0, 1);
  yield;
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 2.4, base: 0.53 };
});

// pavers in running bond, 4 by 8 to a 2 m sheet (50 by 25 cm): each block with rounded, slightly ragged edges, its own
// sandy face, sand in the joints. The shader gives every block on the ground the face of a random one of these
export const paverSheet = () => once('pav', function* () {
  const w = 1024, h = 1024, bw = 256, bh = 128, a = noise(w, h, 40, 40, 4, 41); yield;
  const e = noise(w, h, 24, 24, 5, 42, 0.6); yield;
  const g = white(w * h, 43), sp = grain(w, h, 1, 45), r = mulberry32(44); yield;
  const pits = new Float32Array(w * h);
  for (let i = 0; i < 3800; i++) dab(pits, w, h, r() * w, r() * h, 0.6 + Math.pow(r(), 4) * 3, 0.3 + r() * 0.5);
  const k = new Float32Array(w * h), H = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const row = y / bh | 0, xo = (x + (row & 1) * bw / 2) % bw, yo = y % bh;
    const d = Math.min(xo, bw - 1 - xo, yo, bh - 1 - yo) + 0.5 + e[i] * 0.45;
    const joint = 1 - smooth(1.2, 3.2, d), rim = 1 - smooth(2.5, 9, d), p = Math.min(1, pits[i]);
    k[i] = (0.74 + a[i] * 0.022 + sp[i] * 0.035 + g[i] * 0.05) * (1 - p * 0.3) * (1 - rim * 0.12) * (1 - joint) + (0.3 + g[i] * 0.06) * joint;
    H[i] = -rim * rim * 2.2 - joint * 2.5 + a[i] * 0.22 + g[i] * 0.1 - p * 0.9;
  }
  yield;
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 2, base: 0.76 };
});

// polished limestone, one big slab with no joints: soft clouds at every scale, a fine crystal grain, and (in alpha) thin
// veins that wander, branch, swell, thin out and stop. Each slab of the floor is cut from a random part of it
export const stoneSheet = () => once('stone', function* () {
  const w = 1024, h = 1024, r = mulberry32(52);
  const c = noise(w, h, 5, 5, 7, 51, 0.62); yield;
  const c2 = noise(w, h, 3, 7, 6, 57, 0.6); yield;
  const fine = grain(w, h, 1, 53), g = white(w * h, 54); yield;
  const V = new Float32Array(w * h), wob = noise(w, h, 9, 9, 4, 55), brk = noise(w, h, 7, 7, 4, 56); yield;
  // a vein: a crack that filled with calcite. It runs mostly straight, kinks a little every few centimetres and jitters
  // at the scale of the crystals; its width comes and goes, it stops and starts, and it has bled faintly into the stone
  const put = (x, y, q, a) => { const R = Math.ceil(q + 1), fx = Math.floor(x), fy = Math.floor(y); for (let jj = -R; jj <= R; jj++) for (let ii = -R; ii <= R; ii++) { const d = Math.hypot(fx + ii + 0.5 - x, fy + jj + 0.5 - y), o = ((fy + jj) & 1023) * w + ((fx + ii) & 1023); V[o] = Math.max(V[o], a * (1 - smooth(q * 0.2, q + 0.9, d))); } };
  const vein = (x, y, ang, len, wid, str, depth) => {
    let hd = ang, kink = 0, next = 0, off = 0; const ph = r() * 9;
    for (let s = 0; s < len; s += 0.6) {
      const i = (Math.floor(y) & 1023) * w + (Math.floor(x) & 1023), u = s / len;
      if (s > next) { next = s + 8 + r() * 60; kink = (r() - 0.5) * 0.7; }
      hd += (ang + kink + wob[i] * 0.12 - hd) * 0.12; off = off * 0.8 + (r() - 0.5) * 0.55;
      x += Math.cos(hd) * 0.6; y += Math.sin(hd) * 0.6;
      const taper = Math.min(1, u * 5, (1 - u) * 4), gate = smooth(-1.3, 0.9, brk[i] * 0.8 + Math.sin(s * 0.007 + ph) * 0.6), q = wid * (0.35 + 0.65 * gate) * taper;
      const X = x - Math.sin(hd) * off, Y = y + Math.cos(hd) * off;
      if (q > 0.1) { put(X, Y, q, str * (0.3 + 0.7 * gate) * Math.min(1, taper * 1.5)); if (wid > 1 && r() < 0.12) put(X, Y, q * 4 + 3, str * 0.13 * gate * taper); }
      if (depth > 0 && r() < 0.0013) vein(x, y, hd + (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.7), len * (0.12 + r() * 0.3), wid * 0.5, str * 0.75, depth - 1);
    }
  };
  for (let n = 0; n < 6; n++) vein(r() * w, r() * h, 0.65 + (r() - 0.5) * 0.6, 800 + r() * 1100, 1.2 + r() * 1.5, 0.7 + r() * 0.3, 2);
  for (let n = 0; n < 9; n++) vein(r() * w, r() * h, 0.65 + (r() - 0.5) * 1.4, 400 + r() * 700, 0.4 + r() * 0.4, 0.16 + r() * 0.22, 1);
  yield;
  const k = new Float32Array(w * h), warm = new Float32Array(w * h);
  for (let i = 0; i < k.length; i++) { k[i] = 0.62 + c[i] * 0.03 + c2[i] * 0.016 + fine[i] * 0.024 + g[i] * 0.045; warm[i] = clamp(c2[i] * 0.012, -0.03, 0.05); }
  return { map: colorTex(k, w, h, { a: V, warm }), size: 2.6, base: 0.62 };
});

// mineral-fibre ceiling tiles, 2 by 2 to a 1.2 m sheet (60 cm): pinholes and short wormy fissures pressed into a chalky
// face, each tile in a steel T-bar a shade lighter with a thin shadow line along it
export const ceilingSheet = (fissures = true) => once('ceil' + fissures, function* () {
  const w = 1024, h = 1024, t = 512, a = noise(w, h, 40, 40, 4, 61), g = white(w * h, 62), r = mulberry32(63), P = new Float32Array(w * h); yield;
  for (let i = 0; i < (fissures ? 15000 : 9000); i++) dab(P, w, h, r() * w, r() * h, 0.45 + r() * r() * 0.9, 0.35 + r() * 0.4);
  if (fissures) for (let i = 0; i < 2300; i++) {
    let x = r() * w, y = r() * h, hd = r() * 7; const len = 3 + Math.pow(r(), 2) * 16, wd = 0.5 + r() * 0.8, st = 0.16 + r() * 0.22;
    for (let s = 0; s < len; s += 0.8) { hd += (r() - 0.5) * 1.1; x += Math.cos(hd) * 0.8; y += Math.sin(hd) * 0.8; dab(P, w, h, x, y, wd * (0.6 + 0.4 * Math.sin(Math.PI * s / len)), st); }
  }
  yield;
  const k = new Float32Array(w * h), H = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const d = Math.min(x % t, t - 1 - x % t, y % t, t - 1 - y % t) + 0.5, bar = 1 - smooth(9.2, 10.4, d), line = smooth(9.4, 10.6, d) * (1 - smooth(11, 16, d)), p = Math.min(1, P[i]) * (1 - bar);
    k[i] = (0.8 + a[i] * 0.01 + g[i] * 0.022 * (1 - bar)) * (1 - p * 0.42) * (1 - line * 0.4) * (1 + bar * 0.05);
    H[i] = bar * 3 - p * 1.3 + (1 - bar) * (a[i] * 0.12 + g[i] * 0.12);
  }
  yield;
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 1.2, base: 0.8 };
});

// flat-cut wood, grain running up the sheet (1.2 m across, 3.2 m along): growth rings of uneven width and darkness
// that run straight at the sides and arch over in the middle of each cut, fibres, and short dark pores
export const woodSheet = () => once('wood', function* () {
  const w = 1024, h = 1024, r = mulberry32(72), P = 48, L = new Float32Array(P * 8);
  // how dark each ring is: uneven steps, not a wave
  for (let n = 0; n < P; n++) { const at = (n + r() * 0.7) * 8, wd = 1.5 + r() * 5, dk = 0.35 + r() * 0.65; for (let j = -12; j <= 4; j++) { const u = j / wd; const v = dk * (j <= 0 ? Math.exp(u * 1.1) : Math.exp(-u * u * 6)); const q = ((Math.floor(at) + j) % L.length + L.length) % L.length; L[q] = Math.max(L[q], v); } }
  const lut = (v) => { v = ((v % P) + P) % P * 8; const i = Math.floor(v), f = v - i; return L[i] + (L[(i + 1) % L.length] - L[i]) * f; };
  const lo = noise(w, h, 3, 2, 3, 71, 0.45), wav = noise(w, h, 8, 5, 3, 73); yield;
  const fib = noise(w, h, 200, 5, 3, 74, 0.7), tone = noise(w, h, 7, 1, 3, 75), g = white(w * h, 76); yield;
  const pore = new Float32Array(w * h);
  for (let i = 0; i < 9000; i++) { const x = r() * w | 0, y = r() * h | 0, len = 3 + r() * 12, s = 0.15 + r() * 0.35; for (let j = 0; j < len; j++) pore[((y + j) % h) * w + x] += s * Math.sin(Math.PI * (j + 0.5) / len); }
  const k = new Float32Array(w * h), H = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    // three cuts across the sheet, each its own distance from the middle of the log
    const u = x / w, q = Math.sin(Math.PI * 3 * u + 0.35 * Math.sin(2 * Math.PI * u));
    const v = lut(24 * Math.sqrt(q * q + 0.012) + lo[i] * 2.6 + wav[i] * 0.22 + 8 * Math.sin(2 * Math.PI * (y / h + 0.3 * Math.sin(2 * Math.PI * u))));
    k[i] = (0.8 - v * 0.17 + tone[i] * 0.02 + fib[i] * 0.022 + g[i] * 0.012) * (1 - Math.min(1, pore[i]) * 0.3); H[i] = -Math.min(1, pore[i]) * 0.35 + fib[i] * 0.05 - v * 0.08;
  }
  yield;
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: [1.2, 3.2], base: 0.74 };
});

// bare drywall boards (1.22 m wide): paper face, screw heads down both edges and the middle, taped and mudded joints;
// the marker scrawl is in alpha and only a few boards show it
export const drywallSheet = () => once('dry', () => {
  const w = 512, h = 1024, m = 1.22 / w, a = noise(w, h, 14, 28, 4, 81), e = noise(w, h, 10, 24, 4, 82), g = white(w * h, 83), r = mulberry32(84);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x2 = c.getContext('2d');
  x2.translate(0, h); x2.scale(1, -1); x2.fillStyle = '#fff'; x2.font = 'bold 34px "Segoe Print", "Marker Felt", sans-serif'; x2.fillText('\u2193 11-E', 170, 560);
  const mk = x2.getImageData(0, 0, w, h).data, A = new Float32Array(w * h), k = new Float32Array(w * h), D = new Float32Array(w * h);
  for (const sx of [14, w / 2, w - 14]) for (let y = 20; y < h; y += 1024 / 7) dab(D, w, h, sx + (r() - 0.5) * 6, y + (r() - 0.5) * 16, 2.2, 0.8);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const d = Math.min(x, w - 1 - x) * m, mud = 1 - smooth(0.04, 0.11, d + e[i] * 0.012);
    k[i] = (0.76 + a[i] * 0.01 + g[i] * 0.012) * (1 - mud) + (0.81 + a[i] * 0.014) * mud - Math.min(1, D[i]) * 0.3 * (1 - mud * 0.7); A[i] = 1 - mk[i * 4 + 3] / 255;
  }
  return { map: colorTex(k, w, h, { a: A }), size: [1.22, 2.44], base: 0.8 };
});

// office carpet tiles, 2 by 2 to a metre, the pile running the other way on every second tile. No stains in it
export const carpetSheet = (tile = true) => once('carpet' + tile, () => {
  const w = 512, h = 512, g = white(w * h, 91), f = grain(w, h, 2, 92), k = new Float32Array(w * h), H = new Float32Array(w * h);
  // yarn loops: the noise dragged a few texels along the way the pile lies
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const alt = tile ? ((x >> 8) + (y >> 8)) & 1 : 0; let s = 0;
    for (let j = 0; j < 4; j++) s += alt ? g[((y + j) % h) * w + x] : g[y * w + (x + j) % w];
    s *= 0.5; const seam = tile ? Math.min(x & 255, 255 - (x & 255), y & 255, 255 - (y & 255)) : 9;
    k[i] = (0.72 + s * 0.13 + f[i] * 0.03) * (tile ? (alt ? 1.05 : 0.95) : 1) * (seam < 1 ? 0.72 : 1); H[i] = s * 0.8 + f[i] * 0.3;
  }
  return { map: colorTex(k, w, h), normal: normalTex(H, w, h), size: 1, base: 0.72 };
});

// still water's skin: broad, faint swells only (for the puddles' reflections)
export const rippleSheet = () => once('ripple', () => {
  const w = 256, h = 256, H = noise(w, h, 5, 5, 4, 95, 0.55); for (let i = 0; i < H.length; i++) H[i] *= 2.2;
  return { normal: normalTex(H, w, h) };
});
