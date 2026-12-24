// The woods around the campus. Every tree is grown from a skeleton (a tapered trunk that flares at the
// root, whorls or limbs, twigs) dressed in bark and in cards of leaves or needle sprays, the way game trees
// are made. Four kinds: spruce, white pine, broadleaf (maple / oak) and birch, plus a few dead snags.
// Three bands of detail by distance from the clearing, all instanced: full trees along the fence, lighter
// ones behind them, simple ones out to where the fog takes them. Undergrowth (ferns, shrubs, saplings)
// just past the fence, and the forest floor rolling away under it all.
import * as THREE from 'three';
import { canvasTex } from '../render/textures.js';
import { mulberry32, clamp, smooth } from '../util.js';

// ---------- noise ----------
function hash2(i, j, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, s) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, z, s, oct = 3) {
  let t = 0, a = 1, n = 0;
  for (let k = 0; k < oct; k++) { t += vnoise(x, z, s + k * 17) * a; n += a; a *= 0.5; x *= 2.03; z *= 2.03; }
  return t / n;
}

// ---------- textures (all drawn up front, so nothing is made the first time it comes into view) ----------
const TAU = Math.PI * 2;
// draw f at x and at x +/- w, y +/- h, so a texture tiles
const wrapDraw = (w, h, f) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) f(ox, oy); };

function barkTex() {
  return canvasTex(256, 512, (c, w, h) => {
    const r = mulberry32(611);
    c.fillStyle = '#5e5246'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { const v = 55 + r() * 60; c.fillStyle = `rgba(${v + 10},${v},${v - 8},${0.25 + r() * 0.3})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 2 + r() * 8); }
    // furrows: wavy vertical cracks that wrap top to bottom, with lighter ridges between
    for (let k = 0; k < 34; k++) {
      const x0 = r() * w, amp = 3 + r() * 9, per = 1 + Math.floor(r() * 3), ph = r() * TAU, lw = 1.5 + r() * 4.5;
      wrapDraw(w, 0, (ox) => {
        c.strokeStyle = `rgba(12,9,7,${0.55 + r() * 0.35})`; c.lineWidth = lw;
        c.beginPath();
        for (let y = 0; y <= h; y += 8) { const x = x0 + ox + Math.sin(y / h * TAU * per + ph) * amp + Math.sin(y * 0.11 + k) * 1.5; if (y === 0) c.moveTo(x, y); else c.lineTo(x, y); }
        c.stroke();
        c.strokeStyle = `rgba(150,134,116,${0.14 + r() * 0.16})`; c.lineWidth = 1;
        c.beginPath();
        for (let y = 0; y <= h; y += 8) { const x = x0 + ox + lw + 2 + Math.sin(y / h * TAU * per + ph) * amp; if (y === 0) c.moveTo(x, y); else c.lineTo(x, y); }
        c.stroke();
      });
    }
    // cross cracks between the furrows, lichen
    for (let i = 0; i < 140; i++) { c.fillStyle = 'rgba(10,8,6,.55)'; c.fillRect(r() * w, r() * h, 4 + r() * 10, 1.5); }
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, rr = 3 + r() * 10; wrapDraw(w, h, (ox, oy) => { c.fillStyle = `rgba(${70 + r() * 20},${82 + r() * 20},${60},${0.12 + r() * 0.12})`; c.beginPath(); c.arc(x + ox, y + oy, rr, 0, TAU); c.fill(); }); }
  }, { wrap: true });
}
function birchTex() {
  return canvasTex(256, 512, (c, w, h) => {
    const r = mulberry32(612);
    c.fillStyle = '#c8c2b6'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 170 + r() * 50; c.fillStyle = `rgba(${v},${v - 4},${v - 12},0.35)`; c.fillRect(r() * w, r() * h, 3 + r() * 20, 1 + r() * 2); }
    // lenticels: short dark horizontal dashes
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, lw = 8 + r() * 34; wrapDraw(w, h, (ox, oy) => { c.fillStyle = `rgba(28,24,20,${0.55 + r() * 0.4})`; c.fillRect(x + ox, y + oy, lw, 1.5 + r() * 2.5); }); }
    // dark patches where branches were, peeling grey streaks
    for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h; wrapDraw(w, h, (ox, oy) => { c.fillStyle = 'rgba(25,22,19,.8)'; c.beginPath(); c.ellipse(x + ox, y + oy, 10 + r() * 22, 4 + r() * 8, 0, 0, TAU); c.fill(); }); }
    for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(120,112,100,.25)'; c.fillRect(r() * w, r() * h, 1, 20 + r() * 60); }
  }, { wrap: true });
}
// a twig of broad leaves on a clear background (the card's v runs from the twig's base, bottom, to its tip)
function leafTex(seed, { n = 26, len = [30, 46], hue = [86, 116], sat = [32, 50], lit = [26, 40], round = 0.45 } = {}) {
  return canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(seed);
    c.clearRect(0, 0, w, h);
    const twig = (t) => [w * 0.5 + Math.sin(t * 2.2) * 14, h * (0.98 - t * 0.9)];
    c.strokeStyle = '#3a2c20'; c.lineWidth = 3; c.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) { const [x, y] = twig(t); if (t === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
    const leaves = [];
    for (let k = 0; k < n; k++) leaves.push(0.1 + r() * 0.9);
    leaves.sort((a, b) => a - b);
    for (const t of leaves) {
      const [bx, by] = twig(t), side = r() < 0.5 ? -1 : 1;
      const ang = -Math.PI / 2 + side * (0.35 + r() * 0.9) * (1 - t * 0.4);
      const L = (len[0] + r() * (len[1] - len[0])) * (1 - t * 0.35), W = L * round * (0.85 + r() * 0.3);
      const px = bx + Math.cos(ang) * 6, py = by + Math.sin(ang) * 6;
      c.strokeStyle = '#3a2c20'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(bx, by); c.lineTo(px, py); c.stroke();
      c.save(); c.translate(px, py); c.rotate(ang + (r() - 0.5) * 0.4);
      const hh = hue[0] + r() * (hue[1] - hue[0]), ss = sat[0] + r() * (sat[1] - sat[0]), ll = lit[0] + r() * (lit[1] - lit[0]);
      const g = c.createLinearGradient(0, -W, 0, W);
      g.addColorStop(0, `hsl(${hh},${ss}%,${ll + 5}%)`); g.addColorStop(1, `hsl(${hh + 4},${ss - 6}%,${ll - 4}%)`);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(L * 0.25, -W * 1.05, L * 0.75, -W * 0.7, L, 0);
      c.bezierCurveTo(L * 0.75, W * 0.7, L * 0.25, W * 1.05, 0, 0);
      c.fill();
      c.strokeStyle = `hsla(${hh},${ss}%,${ll + 12}%,.6)`; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.92, 0); c.stroke();
      for (let v = 0.2; v < 0.85; v += 0.16) { c.beginPath(); c.moveTo(L * v, 0); c.lineTo(L * (v + 0.12), -W * 0.55); c.moveTo(L * v, 0); c.lineTo(L * (v + 0.12), W * 0.55); c.stroke(); }
      c.restore();
    }
  }, { wrap: false });
}
// a spruce spray: a twig with side twigs, every one furred with short needles
function needleTex(seed) {
  return canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(seed);
    c.clearRect(0, 0, w, h);
    const fur = (x0, y0, x1, y1, nl) => {
      const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      for (let s = 0; s < L; s += 1.6) {
        const k = s / L, x = x0 + ux * s, y = y0 + uy * s, len = nl * (1 - k * 0.45);
        for (const side of [-1, 1]) {
          const a = Math.atan2(uy, ux) + side * (0.85 + r() * 0.5) - 0.25 * side;
          const v = 34 + r() * 26;
          c.strokeStyle = `rgb(${v - 8},${v + 24 + r() * 14},${v - 4})`; c.lineWidth = 1.3 + r() * 0.6;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
        }
      }
      c.strokeStyle = '#2b2418'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    };
    const mx = w * 0.5;
    for (let t = 0.12; t < 0.86; t += 0.09) {
      const y = h * (0.95 - t * 0.9), side = (Math.round(t / 0.09) & 1) ? 1 : -1, L = (1 - t) * 92 + 14;
      fur(mx, y, mx + side * L * 0.92, y - L * 0.45, 9 + (1 - t) * 4);
    }
    fur(mx, h * 0.98, mx + 4, h * 0.03, 12);
  }, { wrap: false });
}
// white pine: long soft needles in fans at the twig ends
function pineTex(seed) {
  return canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(seed);
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#2f2619'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(w * 0.5, h); c.lineTo(w * 0.52, h * 0.35); c.stroke();
    const tuft = (x, y, dir, n, L) => {
      for (let i = 0; i < n; i++) {
        const a = dir + (r() - 0.5) * 1.5, l = L * (0.6 + r() * 0.5), v = 36 + r() * 26;
        c.strokeStyle = `rgb(${v - 4},${v + 22},${v + 6})`; c.lineWidth = 0.9 + r() * 0.6;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - 4, x + Math.cos(a) * l, y + Math.sin(a) * l + 6); c.stroke();
      }
    };
    for (let k = 0; k < 6; k++) {
      const t = 0.3 + k * 0.12, y = h * (1 - t), x = w * 0.5 + (k & 1 ? 18 : -18);
      c.strokeStyle = '#2f2619'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(w * 0.51, y + 10); c.lineTo(x, y); c.stroke();
      tuft(x, y, -Math.PI / 2 + (k & 1 ? 0.6 : -0.6), 70, 70);
    }
    tuft(w * 0.52, h * 0.33, -Math.PI / 2, 110, 90);
  }, { wrap: false });
}
function fernTex() {
  return canvasTex(128, 256, (c, w, h) => {
    const r = mulberry32(77);
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#33401f'; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, h); c.quadraticCurveTo(w / 2 + 6, h / 2, w / 2, 4); c.stroke();
    for (let t = 0.06; t < 0.97; t += 0.035) {
      const y = h * (1 - t), env = Math.sin(Math.min(1, t * 1.25) * Math.PI) * (1 - t * 0.25), L = 6 + env * 50;
      for (const side of [-1, 1]) {
        c.save(); c.translate(w / 2 + Math.sin(t * 3) * 3, y);
        const v = 40 + r() * 22;
        c.fillStyle = `rgb(${v - 6},${v + 30},${v - 10})`;
        c.beginPath(); c.moveTo(0, 0);
        const dx = side * L * Math.cos(0.35), dy = -L * Math.sin(0.35);
        c.quadraticCurveTo(dx * 0.5, dy * 0.5 - 4, dx, dy); c.quadraticCurveTo(dx * 0.5, dy * 0.5 + 4, 0, 0);
        c.fill(); c.restore();
      }
    }
  }, { wrap: false });
}
export function floorTex() {
  return canvasTex(512, 512, (c, w, h) => {
    const r = mulberry32(613);
    c.fillStyle = '#3a3026'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { const v = 30 + r() * 34; c.fillStyle = `rgba(${v + 6},${v},${v - 6},.5)`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    // moss patches
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, rr = 12 + r() * 40; wrapDraw(w, h, (ox, oy) => { c.fillStyle = `rgba(34,48,22,${0.18 + r() * 0.2})`; c.beginPath(); c.ellipse(x + ox, y + oy, rr, rr * (0.5 + r() * 0.5), r() * 3, 0, TAU); c.fill(); }); }
    // leaf litter and needles
    const cols = ['92,68,42', '112,82,48', '74,58,36', '96,88,48', '66,50,32', '126,94,52'];
    for (let i = 0; i < 2400; i++) {
      const x = r() * w, y = r() * h, L = 3 + r() * 6, a = r() * Math.PI, col = cols[Math.floor(r() * cols.length)];
      wrapDraw(w, h, (ox, oy) => { c.fillStyle = `rgba(${col},${0.55 + r() * 0.4})`; c.beginPath(); c.ellipse(x + ox, y + oy, L, L * 0.45, a, 0, TAU); c.fill(); });
    }
    for (let i = 0; i < 1600; i++) { const x = r() * w, y = r() * h, a = r() * TAU, L = 4 + r() * 8; c.strokeStyle = `rgba(${70 + r() * 30},${50 + r() * 20},${28},.6)`; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, a = r() * TAU, L = 20 + r() * 50; c.strokeStyle = 'rgba(48,36,24,.8)'; c.lineWidth = 1.5 + r() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
  }, { wrap: true });
}

// the treetops seen from far off: crowns packed together, darker gaps between them
function canopyTex() {
  return canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(614);
    c.fillStyle = '#0e140c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h, rr = 10 + r() * 16, g = 40 + r() * 30;
      wrapDraw(w, h, (ox, oy) => {
        const gr = c.createRadialGradient(x + ox - rr * 0.3, y + oy - rr * 0.3, rr * 0.1, x + ox, y + oy, rr);
        gr.addColorStop(0, `rgb(${g * 0.6 | 0},${g | 0},${g * 0.45 | 0})`); gr.addColorStop(0.7, `rgb(${g * 0.4 | 0},${g * 0.7 | 0},${g * 0.3 | 0})`); gr.addColorStop(1, 'rgba(10,16,9,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(x + ox, y + oy, rr, 0, TAU); c.fill();
      });
    }
  }, { wrap: true });
}
// foliage cards carry normals that point out of the crown (so a tree is lit like a mass of leaves, not a
// set of flat cards); the stock double-sided shader would flip them on the card's back face
function foliageMat(map, color, alphaTest = 0.42) {
  const m = new THREE.MeshStandardMaterial({ map, color, alphaTest, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('normal *= faceDirection;', ''); };
  m.customProgramCacheKey = () => 'foliage-nrm';
  return m;
}

// ---------- geometry ----------
class Acc {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  get vn() { return this.p.length / 3; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
// a tapered tube along pts with radii, `sides` around; bark u wraps uRep times, v runs in metres / 1.3
function tube(acc, pts, rad, sides, uRep = 1) {
  const base = acc.vn;
  let N = null, v = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const T = b.clone().sub(a).normalize();
    if (!N) { N = Math.abs(T.y) < 0.9 ? UP.clone().cross(T).normalize() : V(1, 0, 0).cross(T).normalize(); }
    else { N.sub(T.clone().multiplyScalar(N.dot(T))).normalize(); }
    const Bv = T.clone().cross(N);
    for (let j = 0; j <= sides; j++) {
      const ang = j / sides * TAU, d = N.clone().multiplyScalar(Math.cos(ang)).add(Bv.clone().multiplyScalar(Math.sin(ang)));
      const p = pts[i].clone().addScaledVector(d, rad[i]);
      acc.p.push(p.x, p.y, p.z); acc.n.push(d.x, d.y, d.z); acc.u.push(j / sides * uRep, v / 1.3);
    }
    if (i < pts.length - 1) v += pts[i + 1].distanceTo(pts[i]);
  }
  const row = sides + 1;
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * row + j, b = a + 1, c = a + row, d = c + 1;
    acc.i.push(a, c, b, b, c, d);
  }
}
// a leaf card: from p along l (length L), w across (width W); normal nrm for all four corners
function card(acc, p, l, w, L, W, nrm) {
  const base = acc.vn;
  const c0 = p.clone().addScaledVector(w, -W / 2), c1 = p.clone().addScaledVector(w, W / 2);
  const c2 = c1.clone().addScaledVector(l, L), c3 = c0.clone().addScaledVector(l, L);
  for (const [q, u, vv] of [[c0, 0, 0], [c1, 1, 0], [c2, 1, 1], [c3, 0, 1]]) { acc.p.push(q.x, q.y, q.z); acc.n.push(nrm.x, nrm.y, nrm.z); acc.u.push(u, vv); }
  acc.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
// point and direction along a polyline at fraction f of its length
function along(pts, f) {
  let tot = 0; const seg = [];
  for (let i = 0; i < pts.length - 1; i++) { const d = pts[i].distanceTo(pts[i + 1]); seg.push(d); tot += d; }
  let want = f * tot;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, want / seg[i]) : 0;
      return { p: pts[i].clone().lerp(pts[i + 1], k), d: pts[i + 1].clone().sub(pts[i]).normalize() };
    }
    want -= seg[i];
  }
  return { p: pts[pts.length - 1].clone(), d: UP.clone() };
}
const rotAbout = (v, axis, a) => v.clone().applyAxisAngle(axis, a);
const perp = (d) => (Math.abs(d.y) < 0.95 ? UP.clone().cross(d).normalize() : V(1, 0, 0).cross(d).normalize());

// ---------- skeletons ----------
// a skeleton: tubes {pts, r, level} and cards {p, l, w, L, W}, plus what it is
function conifer(seed, o) {
  const r = mulberry32(seed), S = { kind: o.kind, bark: 'bark', leaf: o.leaf, tubes: [], cards: [], H: o.H };
  const H = o.H, n = Math.ceil(H / 1.3), tp = [], tr = [], ph = r() * TAU;
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -0.3 + t * (H + 0.3);
    tp.push(V(Math.sin(t * 2.6 + ph) * 0.07 * t, y, Math.cos(t * 2.1 + ph) * 0.07 * t));
    tr.push(Math.max(0.012, o.R * Math.pow(1 - t, 0.85) * (1 + 0.5 * Math.exp(-Math.max(0, y) * 2.4))));
  }
  S.tubes.push({ pts: tp, r: tr, level: 0 });
  const axisAt = (y) => { const k = clamp((y + 0.3) / (H + 0.3), 0, 1) * n, i = Math.min(n - 1, Math.floor(k)); return { p: tp[i].clone().lerp(tp[i + 1], k - i), r: tr[i] + (tr[i + 1] - tr[i]) * (k - i) }; };
  // dead twigs low on the trunk, below the living crown
  for (let y = 0.7; y < o.crownBase - 0.2; y += 0.45 + r() * 0.3) {
    if (r() < 0.35) continue;
    const a = r() * TAU, d = V(Math.cos(a), -0.15 - r() * 0.2, Math.sin(a)).normalize(), ax = axisAt(y), L = 0.35 + r() * 0.7;
    const p0 = ax.p.clone().addScaledVector(d, ax.r * 0.8);
    S.tubes.push({ pts: [p0, p0.clone().addScaledVector(d, L)], r: [0.012, 0.003], level: 2 });
  }
  let y = o.crownBase, rot = r() * TAU;
  S.whorls = []; S.crownBase = o.crownBase;
  while (y < H - 0.45) {
    const t = (y - o.crownBase) / (H - o.crownBase);
    const nb = Math.max(2, o.perWhorl + (r() < 0.5 ? 1 : 0) - (t > 0.8 ? 1 : 0));
    for (let k = 0; k < nb; k++) {
      const a = rot + k * TAU / nb + (r() - 0.5) * 0.7;
      const L = o.maxL * Math.pow(1 - t, o.shape) * (0.78 + r() * 0.4) + 0.25;
      const hd = V(Math.cos(a), 0, Math.sin(a)), ax = axisAt(y);
      const p0 = ax.p.clone().addScaledVector(hd, ax.r * 0.7);
      const pitch0 = o.pitchLow + (o.pitchHigh - o.pitchLow) * t + (r() - 0.5) * 0.15;
      const pitch1 = pitch0 + (o.tipTurn ?? -0.35) * (1 - t * 0.6);
      const d0 = hd.clone().multiplyScalar(Math.cos(pitch0)).addScaledVector(UP, Math.sin(pitch0));
      const d1 = hd.clone().multiplyScalar(Math.cos(pitch1)).addScaledVector(UP, Math.sin(pitch1));
      const p1 = p0.clone().addScaledVector(d0, L * 0.5), p2 = p1.clone().addScaledVector(d1, L * 0.5);
      const pts = [p0, p1, p2];
      S.whorls.push({ y, x: p2.x, z: p2.z, L, drop: p2.y - y });
      S.tubes.push({ pts, r: [0.016 + 0.011 * L, 0.009 + 0.005 * L, 0.003], level: 1 });
      // sprays along it, shingled, lying roughly flat with the branch
      const nCards = o.cardsPerBranch;
      for (let c = 0; c < nCards; c++) {
        const f = (c + 0.35 + r() * 0.3) / nCards, q = along(pts, Math.min(0.97, f));
        let l = q.d.clone(); l = rotAbout(l, UP, (r() - 0.5) * 0.7); l.y += (r() - 0.5) * 0.25; l.normalize();
        let w = perp(l); w = rotAbout(w, l, (r() - 0.5) * 0.7);
        const sz = o.cardL * (0.7 + 0.45 * r()) * (0.55 + 0.45 * Math.min(1, L / o.maxL));
        S.cards.push({ p: q.p.clone().addScaledVector(l, -sz * 0.2), l, w, L: sz, W: sz * o.cardAspect });
        if (o.cross && r() < o.cross) { const w2 = rotAbout(w, l, 1.2 + r() * 0.5); S.cards.push({ p: q.p.clone().addScaledVector(l, -sz * 0.15), l, w: w2, L: sz * 0.8, W: sz * o.cardAspect * 0.8 }); }
      }
    }
    y += o.step * (0.8 + r() * 0.4); rot += 2.4;
  }
  // the leader at the top: crossed upright sprays
  const top = tp[n];
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + r(); S.cards.push({ p: top.clone().add(V(0, -1.5, 0)), l: UP.clone(), w: V(Math.cos(a), 0, Math.sin(a)), L: 1.8, W: 0.7 }); }
  return S;
}
function broadleaf(seed, o) {
  const r = mulberry32(seed), S = { kind: o.kind, bark: o.bark, leaf: o.leaf, tubes: [], cards: [], H: o.H };
  const la = r() * TAU, lean = V(Math.cos(la), 0, Math.sin(la)).multiplyScalar(o.lean);
  const topY = o.forkH + (o.H - o.forkH) * o.leader;
  const n = Math.ceil((topY + 0.3) / 1.1), tp = [], tr = [], ph = r() * TAU;
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -0.3 + t * (topY + 0.3);
    const p = V(lean.x * y + Math.sin(t * 3.1 + ph) * 0.12 * t, y, lean.z * y + Math.cos(t * 2.7 + ph) * 0.12 * t);
    tp.push(p); tr.push(Math.max(0.02, o.R * (1 - t * 0.72) * (1 + 0.55 * Math.exp(-Math.max(0, y) * 2.0))));
  }
  S.tubes.push({ pts: tp, r: tr, level: 0 });
  const axisAt = (y) => { const k = clamp((y + 0.3) / (topY + 0.3), 0, 1) * n, i = Math.min(n - 1, Math.floor(k)); return { p: tp[i].clone().lerp(tp[i + 1], k - i), r: tr[i] + (tr[i + 1] - tr[i]) * (k - i) }; };
  const twigsOf = [];
  // limbs climbing off the trunk, curving up toward the light
  for (let k = 0; k < o.nLimbs; k++) {
    const y0 = o.forkH * 0.8 + (topY - o.forkH * 0.8) * (k / Math.max(1, o.nLimbs - 1)) * 0.92 + (r() - 0.5) * 0.4;
    const a = k * 2.39996 + r() * 0.5, hd = V(Math.cos(a), 0, Math.sin(a));
    const ax = axisAt(y0), pitch = o.limbPitch + (r() - 0.5) * 0.3;
    let d = hd.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch)).normalize();
    const L = (o.H - y0) * o.limbLen * (0.8 + r() * 0.35) + 0.8;
    const pts = [ax.p.clone().addScaledVector(hd, ax.r * 0.5)], rad = [];
    const segs = 5;
    for (let s = 1; s <= segs; s++) {
      d = d.clone().addScaledVector(UP, 0.08).add(V((r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25)).normalize();
      pts.push(pts[s - 1].clone().addScaledVector(d, L / segs));
    }
    const r0 = Math.min(ax.r * 0.75, o.R * 0.5 * (1 - k / o.nLimbs * 0.45));
    for (let s = 0; s <= segs; s++) rad.push(Math.max(0.012, r0 * (1 - s / segs * 0.85)));
    S.tubes.push({ pts, r: rad, level: 1 });
    twigsOf.push(pts);
  }
  twigsOf.push(tp.slice(Math.floor(n * 0.6)));
  if (!o.leaf) return S;
  for (const lp of twigsOf) {
    for (let t = 0; t < o.twigs; t++) {
      const f = 0.35 + (t / Math.max(1, o.twigs - 1)) * 0.6, q = along(lp, f);
      const side = rotAbout(perp(q.d), q.d, r() * TAU);
      let d = q.d.clone().addScaledVector(side, 0.8 + r() * 0.5).addScaledVector(UP, 0.25).normalize();
      const L = 1.2 + r() * 1.2 * o.twigLen;
      const p1 = q.p.clone().addScaledVector(d, L * 0.5);
      d = d.clone().addScaledVector(UP, 0.2).normalize();
      const pts = [q.p.clone(), p1, p1.clone().addScaledVector(d, L * 0.5)];
      S.tubes.push({ pts, r: [0.035, 0.018, 0.006], level: 2 });
      for (let c = 0; c < o.cardsPer; c++) {
        const qq = along(pts, 0.25 + 0.75 * (c / Math.max(1, o.cardsPer - 1)));
        let l = qq.d.clone().add(V((r() - 0.5) * 1.6, (r() - 0.5) * 1.0 + 0.2, (r() - 0.5) * 1.6)).normalize();
        const w = rotAbout(perp(l), l, (r() - 0.5) * 1.2), sz = o.cardL * (0.75 + r() * 0.5);
        S.cards.push({ p: qq.p.clone().addScaledVector(l, -sz * 0.1), l, w, L: sz, W: sz * 0.92 });
      }
    }
  }
  return S;
}
// ferns, shrubs
function fern(seed) {
  const r = mulberry32(seed), S = { kind: 'fern', leaf: 'fern', tubes: [], cards: [], H: 0.8, bent: [] };
  const n = 8 + Math.floor(r() * 4);
  for (let k = 0; k < n; k++) {
    const a = k * TAU / n + r() * 0.4, hd = V(Math.cos(a), 0, Math.sin(a)), L = 0.55 + r() * 0.4;
    S.bent.push({ hd, L, rise: 0.75 + r() * 0.3, fall: -0.15 - r() * 0.35, W: 0.24 + r() * 0.06 });
  }
  return S;
}
function shrub(seed, leaf) {
  const r = mulberry32(seed), S = { kind: 'shrub', leaf, tubes: [], cards: [], H: 1.1 };
  for (let k = 0; k < 4; k++) {
    const a = r() * TAU, d = V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize();
    S.tubes.push({ pts: [V(0, -0.05, 0), d.clone().multiplyScalar(0.5), d.clone().multiplyScalar(0.9).add(V(0, 0.1, 0))], r: [0.018, 0.012, 0.004], level: 2 });
  }
  for (let k = 0; k < 30; k++) {
    const u = r(), a = r() * TAU, rr = 0.15 + Math.sqrt(u) * 0.55, y = 0.15 + r() * 0.75 * (1 - rr * 0.6);
    const p = V(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const l = V(Math.cos(a), 0.6 + r() * 0.6, Math.sin(a)).normalize(), w = rotAbout(perp(l), l, (r() - 0.5) * 1.4), sz = 0.42 + r() * 0.25;
    S.cards.push({ p: p.addScaledVector(l, -sz * 0.4), l, w, L: sz, W: sz * 0.92 });
  }
  return S;
}

// ---------- skeleton -> geometry at a level of detail ----------
// lvl 0: everything; 1: trunk and limbs, a third of the cards, larger; 2: a stub of trunk and a few big cards
function build(S, lvl) {
  const bark = new Acc(), leaf = new Acc();
  const cy = S.H * (S.kind === 'spruce' || S.kind === 'pine' ? 0.55 : 0.68);
  for (const t of S.tubes) {
    let pts = t.pts, r = t.r, sides;
    const con = S.kind === 'spruce' || S.kind === 'pine';
    if (lvl === 0) {
      sides = t.level === 0 ? 8 : t.level === 1 ? (con ? 3 : 5) : 3;
      if (con && t.level === 1) { pts = [t.pts[0], t.pts[t.pts.length - 1]]; r = [t.r[0], t.r[t.r.length - 1]]; }
    }
    else if (lvl === 1) {
      if (t.level >= 2 || (t.level === 1 && (S.kind === 'spruce' || S.kind === 'pine'))) continue;
      sides = t.level === 0 ? 6 : 4;
      if (pts.length > 3) { const keep = pts.map((_, i) => i).filter((i) => i % 2 === 0 || i === pts.length - 1); pts = keep.map((i) => t.pts[i]); r = keep.map((i) => t.r[i]); }
    } else {
      if (t.level > 0) continue;
      sides = 4; const m = Math.floor(pts.length * 0.55); pts = [t.pts[0], t.pts[m], t.pts[pts.length - 1]]; r = [t.r[0], t.r[m], t.r[t.r.length - 1]];
    }
    const uRep = t.level === 0 ? Math.max(1, Math.round(TAU * t.r[0] / 0.8)) : 1;
    tube(bark, pts, r, sides, uRep);
  }
  // far conifers: tiers of drooping sprays around the stem, each as wide as the crown is there
  if (lvl === 2 && S.whorls) {
    const r = mulberry32(S.H * 100 | 0), tiers = 5;
    for (let k = 0; k < tiers; k++) {
      const y0 = S.crownBase + (S.H - S.crownBase) * (k / tiers), y1 = S.crownBase + (S.H - S.crownBase) * ((k + 1) / tiers);
      const ws = S.whorls.filter((w) => w.y >= y0 && w.y < y1);
      if (!ws.length) continue;
      const reach = Math.max(...ws.map((w) => Math.hypot(w.x, w.z))) * 1.12, drop = ws.reduce((a, w) => a + w.drop, 0) / ws.length;
      const n = 4, rot = r() * TAU;
      for (let i = 0; i < n; i++) {
        const a = rot + i * TAU / n, hd = V(Math.cos(a), 0, Math.sin(a));
        const l = hd.clone().multiplyScalar(reach).add(V(0, drop - 0.25, 0)).normalize(), L = Math.hypot(reach, drop - 0.25), w = V(-Math.sin(a), 0, Math.cos(a));
        const nrm = hd.clone().addScaledVector(UP, 0.8).normalize();
        card(leaf, V(0, (y0 + y1) / 2 + 0.3, 0).addScaledVector(l, -0.15), l, w, L * 1.05, L * 0.95, nrm);
      }
    }
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + 0.4; card(leaf, V(0, S.H - 2.2, 0), UP, V(Math.cos(a), 0, Math.sin(a)), 2.6, 1.1, UP); }
    return { bark: bark.p.length ? bark.geo() : null, leaf: leaf.geo() };
  }
  const cards = S.cards;
  const every = lvl === 0 ? 1 : lvl === 1 ? 3 : Math.max(1, Math.round(cards.length / 16));
  const grow = lvl === 0 ? 1 : lvl === 1 ? 1.55 : Math.sqrt(every) * 1.05;
  for (let i = 0; i < cards.length; i += every) {
    const c = cards[i], mid = c.p.clone().addScaledVector(c.l, c.L * 0.5 * grow);
    const out = V(mid.x, (mid.y - cy) * 0.45, mid.z);
    if (out.lengthSq() < 1e-6) out.set(0, 1, 0);
    const face = c.l.clone().cross(c.w).normalize(); if (face.dot(out) < 0) face.negate();
    const nrm = out.normalize().multiplyScalar(0.8).addScaledVector(face, 0.2).addScaledVector(UP, 0.25).normalize();
    card(leaf, c.p.clone().addScaledVector(c.l, -c.L * (grow - 1) * 0.3), c.l, c.w, c.L * grow, c.W * grow, nrm);
  }
  // ferns: fronds of two panels, rising then arching over
  for (const b of S.bent || []) {
    const base = leaf.vn, w = perp(b.hd);
    const d0 = b.hd.clone().multiplyScalar(Math.cos(b.rise)).addScaledVector(UP, Math.sin(b.rise));
    const d1 = b.hd.clone().multiplyScalar(Math.cos(b.fall)).addScaledVector(UP, Math.sin(b.fall));
    const p0 = V(0, 0.02, 0), p1 = p0.clone().addScaledVector(d0, b.L * 0.5), p2 = p1.clone().addScaledVector(d1, b.L * 0.5);
    const nrm = b.hd.clone().multiplyScalar(0.35).addScaledVector(UP, 1).normalize();
    for (const [p, v, ww] of [[p0, 0, 0.35], [p1, 0.5, 1], [p2, 1, 0.5]]) {
      for (const s of [-1, 1]) { const q = p.clone().addScaledVector(w, s * b.W * 0.5 * ww); leaf.p.push(q.x, q.y, q.z); leaf.n.push(nrm.x, nrm.y, nrm.z); leaf.u.push(s < 0 ? 0 : 1, v); }
    }
    leaf.i.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 5, base + 2, base + 5, base + 4);
  }
  return { bark: bark.p.length ? bark.geo() : null, leaf: leaf.p.length ? leaf.geo() : null };
}
// every point of a skeleton's geometry (for clearance and clipping): [x, y, z]
function pointsOf(geos) {
  const out = [];
  for (const g of [geos.bark, geos.leaf]) {
    if (!g) continue;
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) out.push([a[i], a[i + 1], a[i + 2]]);
  }
  return out;
}

// ---------- the forest ----------
// site: { dist(x, z): metres outside the clearing (<0 inside), roadDist(x, z): metres from the road out,
//         center: [x, z], radius }
export class Forest {
  constructor(group, site) {
    this.group = group; this.site = site;
    this.instances = []; // {x, y, z, s, ry, kind, lvl, tpl} for the audits
    this.meshes = [];
    const T = {
      bark: barkTex(), birch: birchTex(),
      broad: leafTex(901), birchLeaf: leafTex(902, { n: 34, len: [18, 30], hue: [70, 98], sat: [34, 52], lit: [30, 44], round: 0.55 }),
      bush: leafTex(903, { n: 30, len: [20, 32], hue: [95, 125], sat: [24, 42], lit: [22, 34], round: 0.5 }),
      needle: needleTex(904), pine: pineTex(905), fern: fernTex(), floor: floorTex(),
    };
    T.bark.repeat.set(1, 1); T.birch.repeat.set(1, 1); T.floor.repeat.set(1 / 6, 1 / 6);
    this.mats = {
      bark: new THREE.MeshStandardMaterial({ map: T.bark, color: 0xd8d2ca, roughness: 0.9 }),
      birch: new THREE.MeshStandardMaterial({ map: T.birch, color: 0xb8b6b2, roughness: 0.8 }),
      broad: foliageMat(T.broad, 0xe8f0e0),
      birchLeaf: foliageMat(T.birchLeaf, 0xeef4e0),
      bush: foliageMat(T.bush, 0xdde5d5),
      needle: foliageMat(T.needle, 0xe0e8dc, 0.4),
      pine: foliageMat(T.pine, 0xe4ece0, 0.35),
      fern: foliageMat(T.fern, 0xdde8d4, 0.4),
      floor: new THREE.MeshStandardMaterial({ map: T.floor, color: 0xd8d0c8, roughness: 0.95 }),
      canopy: new THREE.MeshStandardMaterial({ map: canopyTex(), color: 0xd0d8c8, roughness: 0.9 }),
    };
    this.floorTex = T.floor;
    this.makeTemplates();
    this.place();
    this.buildMeshes();
  }
  makeTemplates() {
    const K = {
      spruce: (s) => conifer(s, { kind: 'spruce', leaf: 'needle', H: 19, R: 0.3, crownBase: 1.4, maxL: 3.0, shape: 0.9, step: 0.75, perWhorl: 4, pitchLow: -0.05, pitchHigh: 0.35, tipTurn: -0.4, cardsPerBranch: 3, cardL: 1.0, cardAspect: 0.75, cross: 0.35 }),
      pine: (s) => conifer(s, { kind: 'pine', leaf: 'pine', H: 22, R: 0.34, crownBase: 8.5, maxL: 4.6, shape: 0.6, step: 1.5, perWhorl: 4, pitchLow: 0.08, pitchHigh: 0.45, tipTurn: 0.3, cardsPerBranch: 3, cardL: 1.35, cardAspect: 0.9, cross: 0.8 }),
      broad: (s) => broadleaf(s, { kind: 'broad', bark: 'bark', leaf: 'broad', H: 16, R: 0.3, forkH: 4.2, leader: 0.6, nLimbs: 6, limbPitch: 0.75, limbLen: 0.62, twigs: 4, twigLen: 1, cardsPer: 6, cardL: 1.3, lean: 0.05 }),
      birch: (s) => broadleaf(s, { kind: 'birch', bark: 'birch', leaf: 'birchLeaf', H: 13, R: 0.14, forkH: 4.5, leader: 0.88, nLimbs: 8, limbPitch: 0.95, limbLen: 0.42, twigs: 3, twigLen: 0.7, cardsPer: 6, cardL: 0.85, lean: 0.12 }),
      snag: (s) => broadleaf(s, { kind: 'snag', bark: 'bark', leaf: null, H: 11, R: 0.26, forkH: 5, leader: 0.35, nLimbs: 4, limbPitch: 0.5, limbLen: 0.45, twigs: 0, twigLen: 0, cardsPer: 0, cardL: 0, lean: 0.08 }),
    };
    this.tpl = [];
    const add = (name, sk, kinds) => {
      const L = [build(sk, 0), build(sk, 1), build(sk, 2)];
      const t = { name, kind: sk.kind, bark: sk.bark, leaf: sk.leaf, H: sk.H, L, pts: L.map(pointsOf), kinds };
      this.tpl.push(t); return t;
    };
    this.T = {
      spruce: [add('spruce1', K.spruce(11)), add('spruce2', K.spruce(12))],
      pine: [add('pine1', K.pine(21)), add('pine2', K.pine(22))],
      broad: [add('broad1', K.broad(31)), add('broad2', K.broad(32))],
      birch: [add('birch1', K.birch(41)), add('birch2', K.birch(42))],
      snag: [add('snag1', K.snag(51))],
      fern: [add('fern1', fern(61)), add('fern2', fern(62))],
      shrub: [add('shrub1', shrub(71, 'bush')), add('shrub2', shrub(72, 'bush'))],
      sapling: [add('sapling1', conifer(81, { kind: 'spruce', leaf: 'needle', H: 2.6, R: 0.045, crownBase: 0.25, maxL: 0.85, shape: 0.9, step: 0.32, perWhorl: 4, pitchLow: 0.0, pitchHigh: 0.4, tipTurn: -0.25, cardsPerBranch: 2, cardL: 0.42, cardAspect: 0.75, cross: 0 }))],
    };
    // how far out a template reaches below a height, at a scale (for clearance from the fence)
    for (const t of this.tpl) {
      const ys = t.pts[0].map((q) => [q[1], Math.hypot(q[0], q[2])]).sort((a, b) => a[0] - b[0]);
      const pre = []; let m = 0; for (const [, h] of ys) { m = Math.max(m, h); pre.push(m); }
      t.reach = (s, below) => {
        const lim = below / s; let lo = 0, hi = ys.length; // count of points with y < lim
        while (lo < hi) { const mid = (lo + hi) >> 1; if (ys[mid][0] < lim) lo = mid + 1; else hi = mid; }
        return lo ? pre[lo - 1] * s : 0;
      };
    }
  }
  height(x, z) { return this.site.height(x, z); }
  place() {
    const site = this.site, [cx, cz] = site.center, R = site.radius;
    const rng = mulberry32(4242);
    const pickKind = (x, z, near) => {
      const c = fbm2(x / 55, z / 55, 21), u = rng();
      if (u < (near ? 0.05 : 0.03)) return 'snag';
      const con = smooth(clamp((c - 0.35) / 0.3, 0, 1)) * 0.75 + 0.15;
      if (rng() < con) return fbm2(x / 30, z / 30, 33) > 0.52 ? 'pine' : 'spruce';
      return fbm2(x / 25, z / 25, 44) > 0.58 ? 'birch' : 'broad';
    };
    const scaleOf = (kind) => ({ spruce: [0.6, 1.25], pine: [0.75, 1.2], broad: [0.7, 1.2], birch: [0.75, 1.15], snag: [0.7, 1.1] }[kind]);
    const bands = [
      { lvl: 0, d0: 0.6, d1: 13, step: 3.7 },
      { lvl: 1, d0: 13, d1: 46, step: 4.7 },
      { lvl: 2, d0: 46, d1: 1e9, step: 7.2 },
    ];
    for (const b of bands) {
      for (let gx = cx - R; gx < cx + R; gx += b.step) for (let gz = cz - R; gz < cz + R; gz += b.step) {
        const x = gx + rng() * b.step, z = gz + rng() * b.step;
        if (Math.hypot(x - cx, z - cz) > R) continue;
        const d = site.dist(x, z);
        if (d < b.d0 || d >= b.d1) continue;
        // stands and gaps in the canopy
        if (fbm2(x / 22, z / 22, 7) < 0.3 && rng() < 0.75) continue;
        const kind = pickKind(x, z, b.lvl === 0), list = this.T[kind], tpl = b.lvl === 0 ? list[Math.floor(rng() * list.length)] : list[0];
        const [s0, s1] = scaleOf(kind); let s = s0 + rng() * (s1 - s0);
        // a tree's low branches stay on its own side of the fence and off the road out
        const rd = site.roadDist(x, z);
        let ok = false;
        for (let tries = 0; tries < 3 && !ok; tries++) {
          const low = tpl.reach(s, 2.6);
          if (d >= low + 0.55 && rd >= low + 4.6) ok = true; else s *= 0.8;
        }
        if (!ok || s < 0.45) continue;
        this.instances.push({ x, z, y: site.height(x, z), s, ry: rng() * TAU, lean: [(rng() - 0.5) * 0.05, (rng() - 0.5) * 0.05], kind, lvl: b.lvl, tpl, tint: rng() });
      }
    }
    // undergrowth: just past the fence and along the road out
    const ug = [
      { kind: 'fern', d1: 11, step: 1.55, keep: 0.55, s: [0.8, 1.3] },
      { kind: 'shrub', d1: 14, step: 3.2, keep: 0.5, s: [0.7, 1.35] },
      { kind: 'sapling', d1: 16, step: 5.5, keep: 0.35, s: [0.55, 1.1] },
    ];
    const ax0 = -60, ax1 = 100, az0 = -140, az1 = 80;
    for (const u of ug) {
      for (let gx = ax0; gx < ax1; gx += u.step) for (let gz = az0; gz < az1; gz += u.step) {
        const x = gx + rng() * u.step, z = gz + rng() * u.step, d = site.dist(x, z), rd = site.roadDist(x, z);
        const nearRoad = rd > 4.2 && rd < 12 && z < -50;
        if (!((d > 0.2 && d < u.d1) || nearRoad)) continue;
        if (rng() > u.keep) continue;
        const list = this.T[u.kind], tpl = list[Math.floor(rng() * list.length)];
        const s = u.s[0] + rng() * (u.s[1] - u.s[0]);
        const reach = tpl.reach(s, 99);
        if (d < reach + 0.3 || rd < reach + 4.0) continue;
        this.instances.push({ x, z, y: site.height(x, z), s, ry: rng() * TAU, lean: [0, 0], kind: u.kind, lvl: u.kind === 'sapling' ? 1 : 0, tpl, tint: rng() });
      }
    }
  }
  buildMeshes() {
    const site = this.site, [cx, cz] = site.center;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(), col = new THREE.Color();
    // near and mid trees in one set each per template; far ones by sector, so the half behind you is culled
    const sets = new Map();
    for (const it of this.instances) {
      const ns = it.lvl === 2 ? 8 : 4, sector = Math.floor(((Math.atan2(it.z - cz, it.x - cx) + Math.PI) / TAU) * ns) % ns;
      const key = it.tpl.name + '|' + it.lvl + '|' + sector;
      let s = sets.get(key); if (!s) sets.set(key, s = { tpl: it.tpl, lvl: it.lvl, list: [] });
      s.list.push(it);
    }
    for (const s of sets.values()) {
      const g = s.tpl.L[s.lvl];
      for (const [part, geo] of [['bark', g.bark], ['leaf', g.leaf]]) {
        if (!geo) continue;
        const matName = part === 'bark' ? s.tpl.bark || 'bark' : s.tpl.leaf;
        const mat = this.mats[matName];
        const mesh = new THREE.InstancedMesh(geo, mat, s.list.length);
        s.list.forEach((it, i) => {
          e.set(it.lean[0], it.ry, it.lean[1]); q.setFromEuler(e); p.set(it.x, it.y, it.z); sv.set(it.s, it.s, it.s);
          m4.compose(p, q, sv); mesh.setMatrixAt(i, m4);
          const k = part === 'bark' ? 0.85 + it.tint * 0.3 : 0.8 + it.tint * 0.4;
          if (part === 'bark') col.setRGB(k, k, k); else col.setRGB(k * (0.95 + it.tint * 0.1), k, k * (1.05 - it.tint * 0.1));
          mesh.setColorAt(i, col);
        });
        mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere(); mesh.computeBoundingBox();
        mesh.castShadow = false; mesh.receiveShadow = false;
        mesh.name = 'forest:' + s.tpl.name + ':' + s.lvl;
        mesh.userData.forest = { tpl: s.tpl, lvl: s.lvl, list: s.list };
        this.group.add(mesh); this.meshes.push(mesh);
      }
    }
  }
  // the forest floor: one rolling grid out to the fog, sunk out of sight under the clearing and the road
  buildFloor() {
    const site = this.site, [cx, cz] = site.center, R = site.radius + 20, step = 3.5;
    const nx = Math.ceil(2 * R / step) + 1, x0 = cx - R, z0 = cz - R;
    const pos = new Float32Array(nx * nx * 3), uv = new Float32Array(nx * nx * 2), idx = [];
    for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * nx + i;
      pos[k * 3] = x; pos[k * 3 + 1] = site.floorY(x, z); pos[k * 3 + 2] = z;
      uv[k * 2] = x; uv[k * 2 + 1] = -z; // metres, like the strips by the fence
    }
    for (let j = 0; j < nx - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.mats.floor);
    mesh.name = 'forest:floor'; mesh.receiveShadow = false; mesh.castShadow = false;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.group.add(mesh);
    this.buildCanopy();
    return mesh;
  }
  // past the last real trees the woods go on as one roof of treetops out to the horizon, so from the top of
  // the tower there is forest in every direction until the fog swallows it
  buildCanopy() {
    const site = this.site, [cx, cz] = site.center, r0 = site.radius - 25, r1 = 1100, nr = 26, na = 256;
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nr; j++) {
      const t = j / nr, rad = r0 + (r1 - r0) * t * t;
      for (let i = 0; i <= na; i++) {
        const a = i / na * TAU, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
        // treetop height: the trees' own, on the rolling ground, sinking a little at the inner edge so it
        // tucks under the last real crowns
        const y = (fbm2(x / 80, z / 80, 3) - 0.45) * 9 + 13 + fbm2(x / 35, z / 35, 51) * 7 - (1 - smooth(clamp(t * 6, 0, 1))) * 5;
        pos.push(x, y, z); uv.push(x / 22, -z / 22);
      }
    }
    const row = na + 1;
    for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, c, b, d, c); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.mats.canopy);
    mesh.name = 'forest:canopy'; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.group.add(mesh);
  }
}
