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
const DEPTH = 0.058;                    // how far the middle of the face stands out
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
const SOCKET_DEPTH = 0.024, MOUTH_DEPTH = 0.03;

// how far a point of the picture stands forward
// (lower: how far down the lower face it is, 0 at the cheekbones to 1 at the tip of the chin)
const dome = (r, dx, lower = (r - 270) / 304) => {
  // 0 in the middle to 1 on the outline, all the way round it (the crown and the chin are rounded ends)
  const left = dx < 0, end = r < 170 ? ((170 - r) / 146) ** 2.05 : r > 495 ? ((r - 495) / 76) ** 2.6 : 0;
  const a = r < 170 ? out(170, left) : r > 495 ? out(495, left) - 0.27 * (r - 495) : out(r, left);
  const e = Math.min(1, (dx / a) ** 2 + end), v = r < 270 ? (270 - r) / 246 : Math.min(1, lower);
  return DEPTH * Math.sqrt(1 - 0.85 * e) * Math.sqrt(1 - (r < 270 ? 0.25 : 0.45) * v * v);
};
function depth(r, dx, hollow = 1) {
  let z = dome(r, dx);
  for (const [sx, sy, rx, ry] of SOCKETS) {
    const q = Math.hypot((CX + dx - sx) / rx, (r - sy) / ry);
    if (q < 1) z = mix(z, dome(sy, sx - CX) - SOCKET_DEPTH, 1 - ss(0.72, 0.96, q));
  }
  const t = topTeeth(dx) + 4, b = botTeeth(dx) - 4, ax = Math.abs(dx);
  if (hollow && r > t && r < b) z -= hollow * MOUTH_DEPTH * ss(t, t + 22, r) * (1 - ss(b - 22, b, r)) * (1 - ss(mouthW(r) - 26, mouthW(r) - 8, ax));
  return z;
}
export const socketFloor = (px) => { const s = SOCKETS[px < CX ? 0 : 1]; return dome(s[1], s[0] - CX) - SOCKET_DEPTH; };

// where a point of the picture is in each of the three shapes, in metres on the face
const at = (px, py, z) => [(px / W - 0.5) * FW, (0.5 - py / H) * FH, z];
export const SHAPES = [
  (r, dx) => at(CX + dx, r, depth(r, dx)),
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
    return at(CX + nx, y, y < 270 ? depth(r, dx, 0) : dome(Math.max(270, r), dx, (y - 270) / (304 - RISE)));
  },
  // as wide open as it goes: the jaw down (and a little back) whole, the mouth and cheeks drawn long
  (r, dx) => {
    const T = topTeeth(dx), B = botTeeth(dx), m = mouthW(r), w = r > 543 ? 1 : ss(m - 12, m, Math.abs(dx));
    const k = mix(clamp01((r - T) / (B - T)), ss(270, 569, r), w);
    return at(CX + dx * (1 - 0.06 * k), r + FALL * k, depth(r, dx) - 0.012 * k);
  },
];

function morphed(g, n, point) {
  // point(i) -> [r, dx, place]: place(shape point) -> xyz (the cranium's rings are drawn back from the outline)
  const sets = SHAPES.map((f, k) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(point(i, f, k), i * 3); return a; });
  const norm = sets.map((a) => { g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('normal'); g.computeVertexNormals(); return g.attributes.normal; });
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
const ROWS = [24, 25, 27, 30, 35, 42, 50, 60, 72, 84, 96, 108, 120, 128, 136, 144, 154, 166, 180, 194, 208, 222, 236, 248, 258, 266, 274, 282, 290, 300, 310, 320, 330, 340, 350, 360, 367, 371, 377, 385, 395, 410, 425, 440, 455, 470, 482, 490, 497, 501, 504, 512, 520, 528, 536, 543, 549, 554, 559, 563, 566, 568.5, 570, 571];
function maskGeometry() {
  const g = new THREE.BufferGeometry(), n = NC * ROWS.length, src = [];
  const uv = new Float32Array(n * 2);
  ROWS.forEach((r0, j) => {
    for (let i = 0; i < NC; i++) {
      const t = (i / (NC - 1)) * 2 - 1, dx = t * out(r0, t < 0) * 1.07;
      // the row's bend: none up at the cheeks or down at the chin, the teeth's own in between
      const bt = topTeeth(dx) - 367, bb = botTeeth(dx) - 504;
      const r = r0 + (r0 <= 367 ? bt * ss(290, 367, r0) : r0 <= 504 ? mix(bt, bb, (r0 - 367) / 137) : bb * (1 - ss(504, 569, r0)));
      src.push([r, dx]); uv.set([(CX + dx) / W, 1 - r / H], (j * NC + i) * 2);
    }
  });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(indexed(NC, ROWS.length, false));
  return morphed(g, n, (i, f) => f(src[i][0], src[i][1]));
}
// the cranium: it starts under the mask, close behind it, comes out to the mask's outline, and is drawn back and in
// from there to a point behind the head
const RINGS = [-1, 0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1];
function skullGeometry() {
  const rows = [24.3, 25, 27, 30, 35, 43, 56, 68, 82, 98, 116, 136, 160, 190, 220, 250, 280, 300, 320, 340, 360, 380, 400, 420, 440, 460, 480, 498, 512, 524, 534, 543, 551, 558, 563, 567, 569.5, 570.7];
  const loop = [...rows.map((r) => [r, -1]), ...rows.slice().reverse().map((r) => [r, 1])], NL = loop.length;
  const g = new THREE.BufferGeometry();
  g.setIndex(indexed(NL, RINGS.length, true));
  const cy = (0.5 - 215 / H) * FH, cx = (CX / W - 0.5) * FW;
  return morphed(g, NL * RINGS.length, (i, f) => {
    const [r, side] = loop[i % NL], ring = RINGS[Math.floor(i / NL)], inset = ring < 0 ? 0.86 : 0.984;
    const p = f(300 + (r - 300) * inset, side * out(r, side < 0) * inset), a = Math.max(0, ring) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    return [mix(cx, p[0], c), mix(cy, p[1], c), mix(p[2] - 0.003, -0.165, s)];
  });
}
export function buildJaw(S) {
  const face = S.face;
  face.geometry.dispose(); face.geometry = maskGeometry(); face.updateMorphTargets();
  // the monster's own jaw-drop used to stretch the face's lower half; it moves the jaw instead now
  S.updateJaw = function (dt) { const want = this.jawDrop || 0; this.jawNow += (want - this.jawNow) * (1 - Math.exp(-6 * dt)); };
  // the picture's own eyes, down in the sockets (they still look about on their own: sprawler.updateEyes)
  for (const e of S.eyes) { e.home.z = socketFloor((e.home.x / FW + 0.5) * W) + 0.002; e.w.position.z = e.home.z; }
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
