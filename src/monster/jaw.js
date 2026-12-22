// The head: the user's face design as a real, closed shape. The picture is laid over a rounded mask (it curves away
// at the temples and jaw, the eye holes are sunken sockets, the mouth is a hollow), and a black cranium grows
// straight out of the mask's own outline and closes behind it, so there is no edge where the face stops and the
// head starts, from any side.
// The jaw is not a separate piece. The whole head has three shapes: as drawn, shut, and wide open. Every point of it,
// face and cranium alike, slides in a straight line between them, so any position on the way is as whole as the three.
// Shutting, the lower face comes up until the bottom teeth meet the top ones, and it broadens as it comes (a face
// drawn long is narrow; let go, it isn't), so the cheeks always run on into the jaw. At rest it is exactly the picture.
// sprawler.bite: 0 as drawn, 1 shut, -1 open wider; sprawler.jawDrop (staring, hunting) lets it hang open further.
import * as THREE from 'three';

const W = 480, H = 620, FW = 0.29, FH = 0.375, PX = FW / W, PY = FH / H;
const CX = 247;                         // the face's middle in the picture
const RISE = 138, FALL = 149;           // how far the chin goes (picture px): up to shut, down to as wide as it opens
const GAPE = 0.45;                      // how much of FALL is the bite's own gape; the rest is jawDrop's
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ss = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
// a smooth line through a list of points
const curve = (pts) => {
  const n = pts.length, slope = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return (v) => {
    if (v <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < n; i++) if (v <= pts[i][0]) {
      const [a, p] = pts[i - 1], [b, q] = pts[i], h = b - a, t = (v - a) / h, u = 1 - t;
      return p * u * u * (1 + 2 * t) + q * t * t * (1 + 2 * u) + h * t * u * (slope[i - 1] * u - slope[i] * t);
    }
    return pts[n - 1][1];
  };
};
// the face's outline in the picture: half-widths left and right of the middle, by row
export const OUTL = curve([[24, 0], [25, 18], [27, 30], [30, 43], [35, 57], [42, 72], [50, 86], [60, 99], [72, 111], [86, 122], [100, 131], [120, 140], [140, 146], [160, 148], [180, 150], [200, 152], [220, 152], [240, 150], [260, 147], [280, 145], [300, 141], [320, 137], [340, 132], [360, 127], [380, 123], [400, 118], [420, 112], [440, 107], [460, 102], [480, 96], [500, 90], [515, 85], [527, 78], [538, 70], [548, 60], [556, 50], [562, 39], [567, 26], [570, 13], [571, 0]]);
export const OUTR = curve([[24, 0], [25, 18], [27, 32], [30, 45], [35, 60], [42, 75], [50, 89], [60, 103], [72, 116], [86, 128], [100, 137], [120, 146], [140, 152], [160, 154], [180, 156], [200, 158], [220, 158], [240, 157], [260, 155], [280, 153], [300, 151], [320, 147], [340, 144], [360, 140], [380, 136], [400, 132], [420, 128], [440, 123], [460, 118], [480, 112], [500, 106], [515, 100], [527, 93], [538, 84], [548, 73], [556, 60], [562, 47], [567, 32], [570, 16], [571, 0]]);
// and when it is shut: the same, by the row each part has come up to
const SHUTL = curve([[290, 144], [315, 141], [340, 136.5], [360, 130], [375, 122], [390, 110], [402, 97], [413, 79], [422, 58], [429, 34], [432, 22], [436, 8]]);
const out = (r, left) => (left ? OUTL : OUTR)(r);
// the mouth: its half-width by row, the line under the top teeth and the line over the bottom ones
const mouthW = (r) => 102 - 0.239 * (Math.max(310, Math.min(540, r)) - 310);
const topTeeth = (dx) => 367 - 0.0033 * Math.min(90, Math.abs(dx)) ** 2;
const botTeeth = (dx) => 504 - 0.0030 * Math.min(90, Math.abs(dx)) ** 2;
// the two eye holes: centre and half-size (picture px); a flat black floor for the eyes to move over
const SOCKETS = [[174, 208, 62, 76], [321, 206, 60, 76]];

// how far a point of the picture stands forward. The face is built from its profile (the line down its middle, seen
// from the side) and from how each row curves away from there to the outline, where the cranium takes over.
// the profile above the mouth, by row: the forehead sloping up and back, the brow, the bridge set back between the
// eyes, and out again over the upper jaw to the lip
const PROFILE = curve([[24, 0.054], [90, 0.057], [130, 0.0585], [165, 0.056], [200, 0.053], [230, 0.0555], [262, 0.0595], [300, 0.0590]]);
// and below it, by how far down the lower face it is (0 at the cheekbones, 1 at the tip of the chin), hanging open as
// it's drawn and shut: a jaw swings back as it drops, and the chin stands out at the end of it
const LOW_OPEN = curve([[0, 0.0598], [0.1, 0.0592], [0.22, 0.0565], [0.4, 0.0515], [0.6, 0.0462], [0.76, 0.0432], [0.88, 0.0440], [1, 0.0430]]);
const LOW_SHUT = curve([[0, 0.0598], [0.18, 0.0596], [0.4, 0.0575], [0.62, 0.0555], [0.82, 0.0565], [1, 0.0545]]);
// how far back the outline is: right back at the crown and the temples, forward along the cheekbone and the jaw
const EDGE = curve([[24, -0.050], [70, -0.047], [130, -0.040], [190, -0.031], [240, -0.022], [285, -0.013], [340, -0.009], [430, -0.012], [510, -0.014], [571, -0.018]]);
// how far out toward the outline a point is, 0 in the middle to 1 on it, all the way round (the crown and the chin are
// rounded ends)
const toEdge = (r, dx) => {
  const left = dx < 0, end = r < 170 ? ((170 - r) / 146) ** 2.05 : r > 495 ? ((r - 495) / 76) ** 2.6 : 0;
  const a = r < 170 ? out(170, left) : r > 495 ? out(495, left) - 0.27 * (r - 495) : out(r, left);
  return Math.min(1, Math.sqrt(((dx / a) ** 2 + end) / ((out(r, left) / a) ** 2 + end)));
};
function surface(r, dx, low, lower) {
  const t = toEdge(r, dx), edge = EDGE(r), z = r < 270 ? PROFILE(r) : low(clamp01(lower));
  // round the mouth the lips stand level with its middle, so seen from the side the line of the face runs on past the
  // open mouth to the chin; above it, and with the mouth shut,
  // it curves away from the middle
  const flat = (low === LOW_SHUT ? 0.75 : 1) * ss(268, 374, r) * (Math.min(1, mouthW(r) / out(Math.min(495, r), dx < 0)) - 0.02) * (r > 495 ? 1 - 0.5 * ss(500, 571, r) : 1);
  const q = Math.max(0, t - flat) / (1 - flat), k = Math.sqrt(1 - q ** mix(2.7, 2.2, ss(268, 374, r)));
  let h = edge + (z - edge) * k;
  // the rims of the eye holes: a brow over them, a cheekbone under their outer half
  for (const [sx, sy, rx, ry] of SOCKETS) {
    const ux = (CX + dx - sx) / rx, uy = (r - sy) / ry, d = Math.hypot(ux, uy), o = dx < 0 ? -ux : ux;
    h += Math.exp(-(((d - 1.1) / 0.2) ** 2)) * (0.003 * ss(0.1, 0.9, -uy / (d || 1)) + 0.0055 * ss(0.15, 0.9, uy / (d || 1)) * ss(-0.35, 0.5, o)) * Math.sqrt(k);
  }
  return h;
}
const SOCKET_FLOOR = 0.026, MOUTH_DEPTH = 0.03;
function depth(r, dx, low = LOW_OPEN, lower = (r - 270) / 304, hollow = 1) {
  let z = surface(r, dx, low, lower);
  for (const [sx, sy, rx, ry] of SOCKETS) {
    const q = Math.hypot((CX + dx - sx) / rx, (r - sy) / ry);
    if (q < 1) z = mix(z, Math.min(SOCKET_FLOOR, z - 0.006), 1 - ss(0.72, 0.96, q));
  }
  const t = topTeeth(dx) + 4, b = botTeeth(dx) - 4, ax = Math.abs(dx);
  if (hollow && r > t && r < b) z -= hollow * MOUTH_DEPTH * ss(t, t + 22, r) * (1 - ss(b - 22, b, r)) * (1 - ss(mouthW(r) - 26, mouthW(r) - 8, ax));
  return z;
}

// where a point of the picture is in each of the three shapes, in metres on the face. The picture is what you see from
// in front, about VIEW away: a part that stands back is spread a little to match, so the depth never shows from there
const VIEW = 0.8;
const at = (px, py, z, r, dx) => {
  const k = (VIEW - surface(r, dx, LOW_OPEN, (r - 270) / 304)) / (VIEW - 0.058 * Math.sqrt(1 - 0.85 * toEdge(r, dx) ** 2));
  return [(px / W - 0.5) * FW * k, (0.5 - py / H) * FH * k, z];
};
export const SHAPES = [
  (r, dx) => at(CX + dx, r, depth(r, dx), r, dx),
  // shut: the skin all round the mouth (the cheeks, the lips, the chin) shares the move smoothly, and inside the
  // mouth the bottom teeth come up to the top ones
  (r, dx) => {
    const ax = Math.abs(dx), T = topTeeth(dx), B = botTeeth(dx), m = mouthW(r);
    const w = r > 543 ? 1 : ss(m - 12, m, ax);          // 0 in the mouth, 1 on the skin
    const yo = r - RISE * ss(270, 569, r);
    const so = r < 290 ? 1 : mix(1, (SHUTL(yo) * (dx < 0 ? 1 : 1.07)) / Math.max(8, out(r, dx < 0)), ss(290, 330, r));
    const si = r <= T ? 1 : r <= B ? 1 + 0.36 * ss(T, B, r) : 1.36;
    const nx = dx * mix(si, so, w);
    const yi = r <= T ? r : r <= B ? topTeeth(nx) : mix(topTeeth(nx), 543 - RISE * ss(270, 569, 543), (r - B) / (543 - B));
    const y = mix(yi, yo, w);
    return at(CX + nx, y, depth(r, dx, LOW_SHUT, (y - 270) / (304 - RISE), 0), r, dx);
  },
  // as wide open as it goes: the jaw down and back whole, the mouth and cheeks drawn long
  (r, dx) => {
    const T = topTeeth(dx), B = botTeeth(dx), m = mouthW(r), w = r > 543 ? 1 : ss(m - 12, m, Math.abs(dx));
    const k = mix(clamp01((r - T) / (B - T)), ss(270, 569, r), w);
    return at(CX + dx * (1 - 0.06 * k), r + FALL * k, depth(r, dx) - 0.022 * k, r, dx);
  },
];

function morphed(g, n, point, soft = 1) {
  // point(i) -> [r, dx, place]: place(shape point) -> xyz (the cranium's rings are drawn back from the outline)
  const sets = SHAPES.map((f, k) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(point(i, f, k), i * 3); return a; });
  const norm = sets.map((a) => { g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('normal'); g.computeVertexNormals(); const N = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(N, i); v.x *= soft; v.y *= soft; if (v.length() < 0.01) v.set(0, 0, -1); v.normalize(); N.setXYZ(i, v.x, v.y, v.z); } return N; });
  const less = (a, b) => { const d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i]; return new THREE.BufferAttribute(d, 3); };
  g.setAttribute('position', new THREE.BufferAttribute(sets[0], 3)); g.setAttribute('normal', norm[0]);
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [less(sets[1], sets[0]), less(sets[2], sets[0])];
  g.morphAttributes.normal = [less(norm[1].array, norm[0].array), less(norm[2].array, norm[0].array)];
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
const indexed = (cols, rows, wrap) => {
  const ix = [], n = wrap ? cols : cols - 1;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) { const a = j * cols + i, b = j * cols + (i + 1) % cols, c = a + cols, d = b + cols; ix.push(a, c, b, b, c, d); }
  return ix;
};

// the mask: a grid that follows the picture. Its columns run down between the outline's two sides; across the mouth
// its rows bend with the teeth, with a row exactly on each line where the jaw parts, so no tooth is ever bent
const NC = 61;
const ROWS = [24, 24.3, 25, 26.2, 28, 30.5, 33.5, 37, 41, 46, 52, 59, 67, 76, 86, 96, 106, 116, 126, 134, 142, 151, 161, 172, 184, 196, 208, 220, 232, 243, 253, 262, 270, 278, 286, 295, 305, 315, 325, 335, 345, 355, 362, 367, 371, 377, 385, 395, 410, 425, 440, 455, 470, 482, 490, 497, 501, 504, 510, 516, 523, 530, 537, 543, 548, 552.5, 556.5, 560, 563, 565.5, 567.5, 569, 570.2, 570.8, 571];
// every point of the mask, as a point of the picture [row, across]
const GRID = [];
function maskGeometry() {
  const g = new THREE.BufferGeometry(), n = NC * ROWS.length, src = GRID; src.length = 0;
  const uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  ROWS.forEach((r0, j) => {
    for (let i = 0; i < NC; i++) {
      // closer together toward the outline, where it curves away
      const u = (i / (NC - 1)) * 2 - 1, t = mix(u, Math.sin(u * Math.PI / 2), 0.8), dx0 = t * out(r0, t < 0);
      // the row's bend: none up at the cheeks or down at the chin, the teeth's own in between
      const bt = topTeeth(dx0) - 367, bb = botTeeth(dx0) - 504;
      const r = r0 + (r0 <= 367 ? bt * ss(290, 367, r0) : r0 <= 504 ? mix(bt, bb, (r0 - 367) / 137) : bb * (1 - ss(504, 569, r0))), dx = t * out(r, t < 0);
      // (and at the very edge it goes into the black of the cranium)
      col.fill(1 - ss(0.9, 1, toEdge(r, dx)), (j * NC + i) * 3, (j * NC + i) * 3 + 3);
      src.push([r, dx]); uv.set([(CX + dx) / W, 1 - r / H], (j * NC + i) * 2);
    }
  });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(indexed(NC, ROWS.length, false));
  // (lit a little flatter than it is: the picture has its own shading, and this keeps it as drawn from in front)
  return morphed(g, n, (i, f) => f(src[i][0], src[i][1]), 0.3);
}
// the cranium: it starts under the mask, close behind it, comes out to the mask's outline, and goes on straight back from
// there, rounding in to the back of the head. Under the jaw it is cut away, up to where the neck comes in, so the jaw
// hangs from the skull instead of the skull filling out behind it
const RINGS = [-2, -1, 0, 0.03, 0.06, 0.09, 0.125, 0.16, 0.19, 0.22, 0.25, 0.28, 0.34, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.94, 1];
const UNDER = [0.86, 0.95], BACK = -0.158;
function skullGeometry() {
  // round the mask's own edge, point for point, so the two meet with no gap: down its left side, up its right
  const N = ROWS.length, loop = [...ROWS.map((_, j) => GRID[j * NC]), ...ROWS.slice(1, -1).map((_, j) => GRID[(N - 2 - j) * NC + NC - 1])], NL = loop.length;
  const g = new THREE.BufferGeometry();
  g.setIndex(indexed(NL, RINGS.length, true));
  const cy = (0.5 - 205 / H) * FH, cx = (CX / W - 0.5) * FW;
  return morphed(g, NL * RINGS.length, (i, f) => {
    const [r, dx] = loop[i % NL], j = Math.floor(i / NL), ring = RINGS[j], inset = j < 2 ? UNDER[j] : 1;
    const p = f(300 + (r - 300) * inset, dx * inset), a = Math.max(0, ring) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    const on = s * (1 - s) ** 2, w = r < 205 ? c + 0.16 * on : c * (1 - 0.72 * s * s * (1 - s ** 4)) + 0.1 * on, wx = c * (1 - 0.12 * s * s) + 0.1 * on;
    return [mix(cx, p[0], wx), mix(cy, p[1], w), mix(p[2] - (ring < 0 ? 0.005 : 0), BACK, s)];
  });
}
export function buildJaw(S) {
  const face = S.face;
  face.geometry.dispose(); face.geometry = maskGeometry(); face.updateMorphTargets();
  face.material.vertexColors = true; face.material.alphaTest = 0; // (cut out by its own shape now, not by the picture)
  face.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  // the monster's own jaw-drop used to stretch the face's lower half; it moves the jaw instead now
  S.updateJaw = function (dt) { const want = this.jawDrop || 0; this.jawNow += (want - this.jawNow) * (1 - Math.exp(-6 * dt)); };
  // the picture's own eyes, down in the sockets (they still look about on their own: sprawler.updateEyes)
  for (const e of S.eyes) { e.home.z = SOCKET_FLOOR + 0.002; e.w.position.z = e.home.z; }
  S.jawFx = { ready: true };
}
// the skull is made after the face (sprawler.js)
export function buildSkull(S) { S.skull.geometry.dispose(); S.skull.geometry = skullGeometry(); S.skull.scale.set(1, 1, 1); S.skull.updateMorphTargets(); }

// each frame, after the sprawler has placed the face: the cranium on it, and both where the jaw is
export function updateJaw(S) {
  if (!S.jawFx) return;
  const face = S.face, skull = S.skull, b = Math.max(-1, Math.min(1, S.bite || 0)), drop = (S.jawNow || 0) * (1 - GAPE);
  // -1 as wide as it goes, 0 as drawn, 1 shut: a bite shuts it from however far it was hanging
  const j = b >= 0 ? mix(-drop, 1, b) : b * GAPE - drop;
  for (const m of [face, skull]) if (m && m.morphTargetInfluences) { m.morphTargetInfluences[0] = Math.max(0, j); m.morphTargetInfluences[1] = Math.max(0, -j); }
  if (skull) { skull.position.copy(face.position); skull.quaternion.copy(face.quaternion); skull.scale.copy(face.scale); }
}
