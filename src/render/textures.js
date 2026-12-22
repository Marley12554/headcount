import * as THREE from 'three';
import { mulberry32, clamp } from '../util.js';

export function cnv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

let ANISO = 4;
export function setAniso(a) { ANISO = a; }

export function tex(c, { srgb = true, rep = [1, 1], wrap = true, mip = true, nearest = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.repeat.set(rep[0], rep[1]);
  t.anisotropy = ANISO;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  if (nearest) { t.magFilter = THREE.NearestFilter; }
  t.needsUpdate = true;
  return t;
}

// ---------- noise ----------
function lattice(cx, cy, seed) {
  const r = mulberry32(seed);
  const a = new Float32Array(cx * cy);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return a;
}
// tileable value noise, returns array w*h in 0..1
export function vnoise(w, h, cx, cy, seed) {
  const lat = lattice(cx, cy, seed);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = (y / h) * cy, iy = Math.floor(fy), ty = fy - iy;
    const sy = ty * ty * (3 - 2 * ty);
    const y0 = iy % cy, y1 = (iy + 1) % cy;
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cx, ix = Math.floor(fx), tx = fx - ix;
      const sx = tx * tx * (3 - 2 * tx);
      const x0 = ix % cx, x1 = (ix + 1) % cx;
      const a = lat[y0 * cx + x0], b = lat[y0 * cx + x1], c = lat[y1 * cx + x0], d = lat[y1 * cx + x1];
      out[y * w + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}
export function fbm(w, h, c, oct, seed, gain = 0.5, cy) {
  cy = cy || Math.max(1, Math.round(c * h / w));
  const out = new Float32Array(w * h);
  let amp = 1, tot = 0, cx = c, cyy = cy;
  for (let o = 0; o < oct; o++) {
    const n = vnoise(w, h, cx, cyy, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= gain; cx *= 2; cyy *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
export function whiteNoise(w, h, seed) {
  const r = mulberry32(seed), a = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return a;
}

// write a function of (x,y,i) -> [r,g,b] (0..255) to canvas
export function paint(c, fn) {
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(c.width, c.height);
  const d = img.data;
  const w = c.width, h = c.height;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const p = fn(x, y, i);
    d[i * 4] = clamp(p[0], 0, 255); d[i * 4 + 1] = clamp(p[1], 0, 255); d[i * 4 + 2] = clamp(p[2], 0, 255);
    d[i * 4 + 3] = p.length > 3 ? clamp(p[3], 0, 255) : 255;
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

export function normalFromHeight(hgt, w, h, strength = 2) {
  const c = cnv(w, h);
  paint(c, (x, y) => {
    const xl = (x - 1 + w) % w, xr = (x + 1) % w, yu = (y - 1 + h) % h, yd = (y + 1) % h;
    const dx = (hgt[y * w + xr] - hgt[y * w + xl]) * strength;
    const dy = (hgt[yd * w + x] - hgt[yu * w + x]) * strength;
    let nx = -dx, ny = dy, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    return [(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255];
  });
  return c;
}

// height from canvas luminance
export function heightFromCanvas(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const a = new Float32Array(c.width * c.height);
  for (let i = 0; i < a.length; i++) a[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765;
  return a;
}

const hex = (s) => { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------- material texture generators. Each returns {map, normal, rough?} ----------
const cache = {};
function cached(key, fn) { return cache[key] || (cache[key] = fn()); }

// painted wall: one tile = 2m wide x 2.8m tall (v covers full wall height)
export function wallPaint(key, color, { grime = 1, seed = 1, scuff = 1 } = {}) {
  return cached('wall' + key, () => {
    const w = 256, h = 360;
    const base = hex(color);
    const n = fbm(w, h, 4, 5, seed);
    const n2 = fbm(w, h, 16, 3, seed + 7);
    const wn = whiteNoise(w, h, seed + 3);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    paint(c, (x, y, i) => {
      const v = 1 - y / h; // 0 bottom .. 1 top
      let k = 0.86 + n[i] * 0.22 + (wn[i] - 0.5) * 0.04;
      const bottomGrime = Math.max(0, 1 - v / 0.25) * grime * (0.25 + n2[i] * 0.4);
      const topStain = Math.max(0, (v - 0.82) / 0.18) * grime * Math.max(0, n2[i] - 0.45) * 1.4;
      k *= 1 - bottomGrime * 0.5 - topStain * 0.35;
      hgt[i] = n2[i] * 0.6 + wn[i] * 0.4;
      const col = mix3(base, [base[0] * 0.75, base[1] * 0.7, base[2] * 0.55], topStain + bottomGrime * 0.5);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    const ctx = c.getContext('2d');
    const r = mulberry32(seed + 99);
    // scuffs
    for (let s = 0; s < 18 * scuff; s++) {
      const x = r() * w, y = h * (0.62 + r() * 0.34);
      ctx.strokeStyle = `rgba(30,26,22,${0.05 + r() * 0.12})`;
      ctx.lineWidth = 1 + r() * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 4); ctx.stroke();
    }
    // drips from top
    for (let s = 0; s < 6 * grime; s++) {
      const x = r() * w, len = 20 + r() * 120;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(80,60,30,${0.1 + r() * 0.15})`); g.addColorStop(1, 'rgba(80,60,30,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 1 + r() * 2.5, len);
    }
    return {
      map: tex(c),
      normal: tex(normalFromHeight(hgt, w, h, 1.2), { srgb: false }),
      scale: [2, 2.8],
    };
  });
}

export function concrete(key, color = '#7d7a73', { seed = 5, formwork = true, stains = 1 } = {}) {
  return cached('conc' + key, () => {
    const w = 512, h = 512;
    const base = hex(color);
    const n = fbm(w, h, 6, 6, seed);
    const n2 = fbm(w, h, 2, 3, seed + 11);
    const wn = whiteNoise(w, h, seed + 2);
    const hgt = new Float32Array(w * h);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      let k = 0.7 + n[i] * 0.4 + (wn[i] - 0.5) * 0.1;
      const pit = wn[i] > 0.995 ? 0.5 : 1;
      k *= pit;
      const st = Math.max(0, n2[i] - 0.55) * 2 * stains * 0.6;
      k *= 1 - st * 0.4;
      if (formwork && (y % 256 < 2)) k *= 0.8;
      hgt[i] = n[i] * 0.7 + wn[i] * 0.3 - (pit < 1 ? 0.5 : 0);
      return [base[0] * k, base[1] * k * (1 - st * 0.03), base[2] * k * (1 - st * 0.08)];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 2.5), { srgb: false }), scale: [3, 3] };
  });
}

export function carpet(key, color = '#3c434a', { seed = 9, stains = 1, tile = true } = {}) {
  return cached('carpet' + key, () => {
    const w = 256, h = 256;
    const base = hex(color);
    const wn = whiteNoise(w, h, seed);
    const n = fbm(w, h, 4, 4, seed + 1);
    const ns = fbm(w, h, 3, 3, seed + 5);
    const hgt = new Float32Array(w * h);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      // 2x2 carpet tiles per texture, alternating direction shade
      const tx = Math.floor(x / 128), ty = Math.floor(y / 128);
      const dir = tile ? ((tx + ty) % 2 ? 1.06 : 0.94) : 1;
      const fib = tile ? ((tx + ty) % 2 ? Math.sin(x * 1.7) : Math.sin(y * 1.7)) * 0.04 : 0;
      let k = (0.8 + wn[i] * 0.3 + n[i] * 0.15 + fib) * dir;
      const seam = tile && (x % 128 < 1 || y % 128 < 1) ? 0.75 : 1;
      k *= seam;
      const st = Math.max(0, ns[i] - 0.62) * 2.5 * stains * 0.6;
      hgt[i] = wn[i];
      return [base[0] * k * (1 - st * 0.3), base[1] * k * (1 - st * 0.35), base[2] * k * (1 - st * 0.45)];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 0.8), { srgb: false }), scale: [1, 1] };
  });
}

export function stoneTiles(key, color = '#2a2a2c', { seed = 3, size = 1 } = {}) {
  return cached('stone' + key, () => {
    const w = 512, h = 512;
    const base = hex(color);
    const n = fbm(w, h, 3, 6, seed);
    const v = fbm(w, h, 2, 4, seed + 1);
    const wn = whiteNoise(w, h, seed + 4);
    const hgt = new Float32Array(w * h);
    const rough = cnv(w, h);
    const c = cnv(w, h);
    const tileVar = mulberry32(seed + 77);
    const tv = [0, 0, 0, 0].map(() => 0.85 + tileVar() * 0.3);
    paint(c, (x, y, i) => {
      const tix = Math.floor(x / 256) + Math.floor(y / 256) * 2;
      const grout = (x % 256 < 2 || y % 256 < 2);
      const vein = Math.pow(1 - Math.abs(Math.sin((v[i] * 8 + x * 0.004) * Math.PI)), 18);
      const fleck = wn[i] > 0.985 ? 1.8 : 1;
      let k = (0.7 + n[i] * 0.5) * tv[tix] * fleck;
      k += vein * 0.6;
      if (grout) k = 0.35;
      hgt[i] = grout ? 0 : 1;
      return [base[0] * k, base[1] * k, base[2] * k * 1.03];
    });
    paint(rough, (x, y, i) => {
      const grout = (x % 256 < 2 || y % 256 < 2);
      const g = grout ? 230 : 40 + n[i] * 90;
      return [g, g, g];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1), { srgb: false }), rough: tex(rough, { srgb: false }), scale: [2 * size, 2 * size] };
  });
}

export function ceilingTile(key, { seed = 21, stains = 1, color = '#bdb8ad', fissures = true } = {}) {
  return cached('ceil' + key, () => {
    const w = 256, h = 256;
    const base = hex(color);
    const wn = whiteNoise(w, h, seed);
    const n = fbm(w, h, 8, 3, seed + 3);
    const st = fbm(w, h, 2, 4, seed + 8);
    const hgt = new Float32Array(w * h);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      const gx = x % 128, gy = y % 128;
      const grid = gx < 3 || gy < 3;
      const fissure = fissures && n[i] < 0.38 ? 0.8 : 1;
      let k = (0.88 + wn[i] * 0.12) * fissure;
      const s = Math.max(0, st[i] - 0.6) * 3 * stains;
      if (grid) { k = 0.95; hgt[i] = 1; } else hgt[i] = 0.6 + wn[i] * 0.2 - (fissure < 1 ? 0.3 : 0);
      const col = mix3(base, [120, 90, 50], s * 0.6);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    // stain rings
    const ctx = c.getContext('2d');
    const r = mulberry32(seed + 30);
    for (let s = 0; s < 2 * stains; s++) {
      const x = r() * w, y = r() * h, rad = 10 + r() * 30;
      ctx.strokeStyle = `rgba(110,80,40,${0.15 + r() * 0.2})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 7); ctx.stroke();
      ctx.fillStyle = `rgba(110,80,40,0.08)`; ctx.fill();
    }
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1), { srgb: false }), scale: [1.2, 1.2] };
  });
}

export function woodVeneer(key, color = '#5a3a24', { seed = 31, planks = 4, vertical = false } = {}) {
  return cached('wood' + key, () => {
    const w = 256, h = 512;
    const base = hex(color);
    const n = fbm(w, h, 2, 4, seed, 0.5, 8);
    const wn = whiteNoise(w, h, seed + 1);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    const pv = mulberry32(seed + 3);
    const pk = Array.from({ length: planks }, () => 0.85 + pv() * 0.3);
    paint(c, (x, y, i) => {
      const p = Math.floor((x / w) * planks);
      const grain = Math.sin((x * 0.6 + n[i] * 40) * 0.9) * 0.5 + 0.5;
      let k = (0.75 + grain * 0.2 + n[i] * 0.15 + wn[i] * 0.04) * pk[p];
      const seam = (x % (w / planks)) < 1.2 ? 0.6 : 1;
      k *= seam;
      hgt[i] = grain * 0.3 + (seam < 1 ? -1 : 0);
      return [base[0] * k, base[1] * k, base[2] * k];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 0.6), { srgb: false }), scale: [1.5, 3] };
  });
}

export function tiles(key, color = '#d8d6cf', { seed = 41, n = 8, grout = '#6b665c', dirt = 1, res = 256, gw = 2 } = {}) {
  return cached('tiles' + key, () => {
    const w = res, h = res;
    const base = hex(color), g = hex(grout);
    const nn = fbm(w, h, 4, 4, seed);
    const wn = whiteNoise(w, h, seed + 2);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    const s = w / n;
    paint(c, (x, y, i) => {
      const gr = (x % s < gw || y % s < gw);
      hgt[i] = gr ? 0 : 1;
      if (gr) { const k = 0.8 + nn[i] * 0.4 * dirt; return [g[0] * k, g[1] * k, g[2] * k]; }
      const k = 0.88 + wn[i] * 0.06 + nn[i] * 0.1 - Math.max(0, nn[i] - 0.6) * dirt * 0.45;
      return [base[0] * k, base[1] * k, base[2] * k];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1.5), { srgb: false }), scale: [1.2, 1.2] };
  });
}

// Pool-style glass mosaic in ocean blues: n x n square chips with light grout. The colour drifts in slow
// swells across the sheet (whole periods, so it tiles), each chip a little different, like real mosaic.
export function oceanMosaic(key, { seed = 81, n = 12, res = 288 } = {}) {
  return cached('ocean' + key, () => {
    const w = res, h = res, s = w / n;
    const deep = hex('#1d4a66'), mid = hex('#2f7090'), light = hex('#6aaec2'), foam = hex('#a9d3da');
    const g = hex('#c4c2b8');
    const r = mulberry32(seed);
    const chip = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / n;
      const swell = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u + 0.18 * Math.sin(2 * Math.PI * v) + v));
      let t = swell * 0.75 + (r() - 0.5) * 0.5;
      t = clamp(t, 0, 1);
      let col = t < 0.5 ? mix3(deep, mid, t / 0.5) : mix3(mid, light, (t - 0.5) / 0.5);
      if (r() < 0.05) col = foam;
      chip.push(col);
    }
    const wn = whiteNoise(w, h, seed + 3);
    const nn = fbm(w, h, 4, 4, seed + 5);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    paint(c, (x, y, i) => {
      const gr = (x % s < 1.5 || y % s < 1.5);
      hgt[i] = gr ? 0 : 1;
      if (gr) { const k = 0.85 + nn[i] * 0.2; return [g[0] * k, g[1] * k, g[2] * k]; }
      const col = chip[Math.floor(y / s) * n + Math.floor(x / s)];
      // glass chips: a faint sheen toward one corner of each chip
      const fx = (x % s) / s, fy = (y % s) / s;
      const k = 0.93 + wn[i] * 0.05 + (1 - fx - fy) * 0.05;
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1.2), { srgb: false }), scale: [1, 1] };
  });
}

// A border course of square glazed tiles with a running-wave scroll across them in deep blue, one tile
// high and n tiles long, to sit between the mosaic and the plain tiles above. Tiles on the long axis.
export function waveBorder(key, color = '#cfccc2', { seed = 83, n = 4, res = 128 } = {}) {
  return cached('wave' + key, () => {
    const s = res, w = s * n, h = s;
    const c = cnv(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    // one scroll per tile: a curl that rolls over and runs on into the next, then a thin line under it
    const blue = '#1f5878', aqua = '#4f97b0';
    ctx.fillStyle = blue;
    ctx.beginPath();
    const base = h * 0.78, crest = h * 0.22;
    ctx.moveTo(0, h); ctx.lineTo(0, base);
    for (let k = 0; k < n; k++) {
      const x0 = k * s;
      ctx.bezierCurveTo(x0 + s * 0.35, base, x0 + s * 0.45, crest, x0 + s * 0.72, crest);
      ctx.bezierCurveTo(x0 + s * 0.95, crest, x0 + s * 0.98, h * 0.5, x0 + s * 0.8, h * 0.56);
      ctx.bezierCurveTo(x0 + s * 0.66, h * 0.6, x0 + s * 0.64, h * 0.42, x0 + s * 0.76, h * 0.42);
      ctx.bezierCurveTo(x0 + s * 0.62, h * 0.36, x0 + s * 0.56, h * 0.62, x0 + s * 0.74, h * 0.7);
      ctx.bezierCurveTo(x0 + s * 0.86, h * 0.76, x0 + s * 0.96, base, x0 + s, base);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = aqua; ctx.fillRect(0, h * 0.86, w, h * 0.05);
    ctx.fillStyle = blue; ctx.fillRect(0, h * 0.06, w, h * 0.04);
    // glaze variation, then the grout joints
    const wn = whiteNoise(w, h, seed), nn = fbm(w, h, 4 * n, 3, seed + 2, 0.5, 4);
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    const hgt = new Float32Array(w * h);
    const g = hex('#6b665c');
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const gr = x % s < 2 || y % s < 2;
      hgt[i] = gr ? 0 : 1;
      if (gr) { d[i * 4] = g[0]; d[i * 4 + 1] = g[1]; d[i * 4 + 2] = g[2]; continue; }
      const k = 0.9 + wn[i] * 0.05 + nn[i] * 0.08;
      d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k;
    }
    ctx.putImageData(img, 0, 0);
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1.5), { srgb: false }), scale: [1, 1] };
  });
}

export function metal(key, color = '#6c7074', { seed = 51, brushed = true, rust = 0 } = {}) {
  return cached('metal' + key, () => {
    const w = 256, h = 256;
    const base = hex(color);
    const n = fbm(w, h, 4, 4, seed);
    const wn = whiteNoise(w, h, seed + 1);
    const rs = fbm(w, h, 3, 5, seed + 6);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    let row = 0;
    paint(c, (x, y, i) => {
      if (x === 0) row = wn[i];
      const br = brushed ? (wn[(y * w + ((x * 7) % w))] * 0.05 + row * 0.05) : 0;
      let k = 0.85 + n[i] * 0.15 + br;
      const r = Math.max(0, rs[i] - (1 - rust * 0.5)) * 3;
      hgt[i] = r;
      const col = mix3(base, [110, 60, 30], Math.min(1, r));
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1), { srgb: false }), scale: [1, 1] };
  });
}

export function fabric(key, color = '#4d5560', { seed = 61 } = {}) {
  return cached('fab' + key, () => {
    const w = 128, h = 128;
    const base = hex(color);
    const wn = whiteNoise(w, h, seed);
    const n = fbm(w, h, 4, 3, seed + 1);
    const c = cnv(w, h);
    const hgt = new Float32Array(w * h);
    paint(c, (x, y, i) => {
      const weave = ((x + y) % 4 < 2 ? 0.95 : 1.05) * (x % 2 ? 0.97 : 1.03);
      const k = (0.82 + wn[i] * 0.16 + n[i] * 0.12) * weave;
      hgt[i] = weave - 1 + wn[i] * 0.3;
      return [base[0] * k, base[1] * k, base[2] * k];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1), { srgb: false }), scale: [0.6, 0.6] };
  });
}

export function drywall(key, { seed = 71, finished = false } = {}) {
  return cached('dry' + key, () => {
    const w = 256, h = 360;
    const n = fbm(w, h, 4, 4, seed);
    const wn = whiteNoise(w, h, seed + 1);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      let k = 0.78 + n[i] * 0.1 + wn[i] * 0.05;
      // tape seam at x ~ 0 and x ~ w/2 (1.2m sheets in 2m tile ≈ close enough)
      const sx = Math.min(x % 154, 154 - (x % 154));
      if (!finished && sx < 9) k = 0.9 - (n[i] - 0.5) * 0.1;
      return [212 * k, 208 * k, 198 * k];
    });
    const ctx = c.getContext('2d');
    if (!finished) {
      const r = mulberry32(seed + 5);
      ctx.fillStyle = 'rgba(70,70,70,0.6)';
      for (let x = 0; x < w; x += 154) for (let y = 10; y < h; y += 24) {
        ctx.fillRect(x + 20 + r() * 2, y, 2, 2); ctx.fillRect(x + 134 + r() * 2, y, 2, 2);
      }
      ctx.fillStyle = 'rgba(90,60,40,0.7)';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('↓ 11-E', 60, 200);
    }
    return { map: tex(c), normal: null, scale: [2, 2.8] };
  });
}

export function plywood(key = 'a', { seed = 81 } = {}) {
  return cached('ply' + key, () => {
    const w = 256, h = 256;
    const n = fbm(w, h, 2, 4, seed, 0.55, 10);
    const wn = whiteNoise(w, h, seed + 1);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      const grain = Math.sin(y * 0.15 + n[i] * 30) * 0.5 + 0.5;
      const k = 0.75 + grain * 0.15 + wn[i] * 0.06;
      return [196 * k, 160 * k, 110 * k];
    });
    return { map: tex(c), normal: null, scale: [1.2, 1.2] };
  });
}

export function asphalt(key = 'a', { seed = 91 } = {}) {
  return cached('asph' + key, () => {
    const w = 512, h = 512;
    const wn = whiteNoise(w, h, seed);
    const n = fbm(w, h, 3, 5, seed + 1);
    const pud = fbm(w, h, 2, 4, seed + 7);
    const c = cnv(w, h), rough = cnv(w, h);
    const hgt = new Float32Array(w * h);
    paint(c, (x, y, i) => {
      const puddle = pud[i] > 0.58;
      let k = 0.55 + wn[i] * 0.35 + n[i] * 0.2;
      if (puddle) k *= 0.55;
      hgt[i] = puddle ? 0.3 : wn[i];
      return [52 * k, 52 * k, 54 * k];
    });
    paint(rough, (x, y, i) => {
      const p = pud[i];
      // standing water stays glossy but never mirror-sharp: a mirror-flat texel turns every light into a
      // blown-out white spot, and per-texel roughness noise into glitter
      const g = p > 0.58 ? 70 : p > 0.52 ? 110 : 170 + n[i] * 50;
      return [g, g, g];
    });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 0.6), { srgb: false }), rough: tex(rough, { srgb: false }), scale: [6, 6] };
  });
}

export function pavers(key = 'a', color = '#5d5a55', { seed = 101 } = {}) {
  return cached('pav' + key, () => {
    const w = 256, h = 256;
    const base = hex(color);
    const wn = whiteNoise(w, h, seed);
    const n = fbm(w, h, 4, 4, seed + 1);
    const pud = fbm(w, h, 2, 4, seed + 4);
    const c = cnv(w, h), rough = cnv(w, h);
    const hgt = new Float32Array(w * h);
    paint(c, (x, y, i) => {
      const row = Math.floor(y / 32);
      const xo = (x + (row % 2) * 32) % 64;
      const gr = xo < 2 || y % 32 < 2;
      hgt[i] = gr ? 0 : 1;
      let k = gr ? 0.4 : 0.75 + wn[i] * 0.15 + n[i] * 0.2;
      if (pud[i] > 0.6) k *= 0.6;
      return [base[0] * k, base[1] * k, base[2] * k];
    });
    paint(rough, (x, y, i) => { const g = pud[i] > 0.6 ? 15 : 120 + wn[i] * 60; return [g, g, g]; });
    return { map: tex(c), normal: tex(normalFromHeight(hgt, w, h, 1.5), { srgb: false }), rough: tex(rough, { srgb: false }), scale: [2, 2] };
  });
}

export function plastic(key = 'a', { seed = 111 } = {}) {
  return cached('plas' + key, () => {
    const w = 256, h = 256;
    const n = fbm(w, h, 3, 5, seed, 0.6, 1);
    const c = cnv(w, h);
    paint(c, (x, y, i) => {
      const wr = Math.abs(Math.sin(x * 0.05 + n[i] * 12));
      const k = 0.75 + wr * 0.2 + n[i] * 0.1;
      const a = 110 + wr * 50 + n[i] * 40;
      return [205 * k, 212 * k, 215 * k, a];
    });
    return { map: tex(c), normal: null, scale: [2, 3] };
  });
}

// rain on glass, as two maps used together: an alpha map (how much of the pane's light it takes) and a
// colour map. Water on a window is clear, so a drop is not a pale blob: it is a small lens that shows a
// darker rim where it bends the light away, a thin bright highlight where it catches it, and a clearer
// middle; runs are thin dark lines with a bright edge, ending in a drop.
function rainGlassMaps() {
  return cached('rainglass2', () => {
    const w = 1024, h = 1024;
    const A = cnv(w, h), C = cnv(w, h);
    const a = A.getContext('2d'), c = C.getContext('2d');
    a.fillStyle = 'rgb(102,102,102)'; a.fillRect(0, 0, w, h); // the bare pane: 40% of the glass's opacity
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    const r = mulberry32(777);
    const drop = (x, y, s) => {
      // rim: a darker ring that takes more of the light
      a.lineWidth = Math.max(1, s * 0.35); a.strokeStyle = 'rgb(255,255,255)';
      a.beginPath(); a.ellipse(x, y, s, s * 1.2, 0, 0, 7); a.stroke();
      c.lineWidth = a.lineWidth; c.strokeStyle = 'rgb(70,78,84)';
      c.beginPath(); c.ellipse(x, y, s, s * 1.2, 0, 0, 7); c.stroke();
      // middle: clearer than the pane around it
      a.fillStyle = 'rgb(60,60,60)'; a.beginPath(); a.ellipse(x, y + s * 0.1, s * 0.7, s * 0.85, 0, 0, 7); a.fill();
      // the highlight: a small bright crescent up and to one side
      a.fillStyle = 'rgb(255,255,255)'; c.fillStyle = '#ffffff';
      for (const g of [a, c]) { g.beginPath(); g.ellipse(x - s * 0.35, y - s * 0.45, Math.max(0.8, s * 0.22), Math.max(0.8, s * 0.14), -0.6, 0, 7); g.fill(); }
    };
    for (let i = 0; i < 1100; i++) drop(r() * w, r() * h, 1.2 + r() * r() * 6);
    for (let i = 0; i < 60; i++) {
      const x = r() * w, y = r() * h, len = 40 + r() * 260;
      let xx = x;
      const pts = [];
      for (let k = 0; k < len; k += 8) { xx += (r() - 0.5) * 2.5; pts.push([xx, y + k]); }
      const lw = 1.2 + r() * 1.8;
      for (const [g, col, wdt, off] of [[a, 'rgb(230,230,230)', lw, 0], [c, 'rgb(80,88,94)', lw, 0], [c, 'rgb(255,255,255)', lw * 0.35, -lw * 0.35]]) {
        g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round';
        g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + off, py) : g.moveTo(px + off, py))); g.stroke();
      }
      drop(xx, y + len, 3 + r() * 3);
    }
    return { alpha: tex(A, { srgb: false, rep: [1, 1] }), color: tex(C, { rep: [1, 1] }) };
  });
}
export function rainGlass() { return rainGlassMaps().alpha; }
export function rainGlassColor() { return rainGlassMaps().color; }

// spotlight cookie: realistic flashlight beam with hotspot, ring, and spill
export function flashlightCookie() {
  return cached('cookie', () => {
    const s = 256;
    const c = cnv(s, s);
    const n = fbm(s, s, 6, 3, 999);
    paint(c, (x, y, i) => {
      const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // hotspot
      let v = Math.exp(-Math.pow(r / 0.2, 2)) * 1.0;
      // reflector ring
      v += Math.exp(-Math.pow((r - 0.3) / 0.05, 2)) * 0.22;
      v += Math.exp(-Math.pow((r - 0.42) / 0.09, 2)) * 0.08;
      // corona / spill
      v += Math.exp(-Math.pow(r / 0.62, 2)) * 0.2;
      v += Math.max(0, 1 - r) * 0.04;
      // imperfections in the reflector
      v *= 0.92 + n[i] * 0.12 + Math.sin(ang * 7 + r * 9) * 0.015 * (r < 0.5 ? 1 : 0);
      v *= r > 0.98 ? 0 : 1;
      const k = clamp(v, 0, 1) * 255;
      // very slightly warm center, cooler spill
      return [k, k * (0.97 + 0.03 * (1 - r)), k * (0.9 + 0.06 * r)];
    });
    const t = tex(c, { wrap: false, srgb: false });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

// generic text label / signage
export function label(text, {
  w = 256, h = 64, bg = '#1a1a1a', fg = '#e8e4d8', font = 'bold 34px Arial, sans-serif',
  align = 'center', pad = 10, lines = null, border = null, srgb = true, grime = 0.15, seed = 3,
} = {}) {
  const c = cnv(w, h);
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); } else ctx.clearRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 3; ctx.strokeRect(3, 3, w - 6, h - 6); }
  ctx.fillStyle = fg; ctx.font = font; ctx.textBaseline = 'middle'; ctx.textAlign = align;
  const ls = lines || [text];
  const lh = h / (ls.length + 0.0);
  ls.forEach((l, k) => {
    const x = align === 'center' ? w / 2 : align === 'left' ? pad : w - pad;
    ctx.fillText(l, x, lh * (k + 0.5));
  });
  if (grime > 0) {
    const r = mulberry32(seed);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * grime})`;
      ctx.beginPath(); ctx.arc(r() * w, r() * h, r() * w * 0.08, 0, 7); ctx.fill();
    }
  }
  return tex(c, { srgb, wrap: false });
}

export function canvasTex(w, h, draw, opts = {}) {
  const c = cnv(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  draw(ctx, w, h);
  const t = tex(c, { wrap: false, ...opts });
  t.userData.canvas = c;
  return t;
}

// city windows texture for distant buildings
export function cityWindows(seed = 5, litChance = 0.08) {
  return cached('city' + seed + litChance, () => {
    const w = 128, h = 256;
    const c = cnv(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0b0c0e'; ctx.fillRect(0, 0, w, h);
    const r = mulberry32(seed);
    const cols = 8, rows = 32;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const lit = r() < litChance;
      const warm = r() < 0.7;
      ctx.fillStyle = lit ? (warm ? `rgba(255,${190 + r() * 40},${110 + r() * 50},${0.5 + r() * 0.5})` : `rgba(170,200,255,${0.4 + r() * 0.4})`) : `rgba(${20 + r() * 12},${22 + r() * 12},${26 + r() * 12},1)`;
      ctx.fillRect(x * 16 + 3, y * 8 + 2, 10, 5);
    }
    return tex(c);
  });
}
