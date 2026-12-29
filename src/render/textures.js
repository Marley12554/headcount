import * as THREE from 'three';
import { mulberry32, clamp } from '../util.js';

export function cnv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

let ANISO = 4;
export function setAniso(a) { ANISO = a; }
export function getAniso() { return ANISO; }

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
  // never wider than what it's printed on, with a margin: a long one is set smaller (one too long just ran off both edges, "DIESEL
  // FILL . TANK" with its 1 gone). tools/signfit.mjs reads every sign there is
  const wide = Math.max(...ls.map((l) => ctx.measureText(l).width)), room = w - 2 * Math.max(border ? 12 : 0, Math.min(pad, w * 0.035));
  if (wide > room) ctx.font = font.replace(/([\d.]+)px/, (_, n) => (n * room / wide).toFixed(2) + 'px');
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
