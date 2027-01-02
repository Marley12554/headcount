// Its body: the mesh grown by tools/bakehulk.mjs (hulk.bin) round the bones in hulkrig.js, and how it holds itself and moves.
// Nothing here is a recorded animation. Every hand and foot it puts down stays exactly where it came down until it lifts it
// again, the rest of it hangs off those, and each landing is told to whoever listens (mon:step), so sound and body agree.
// The monster says where it is, which way it faces, how fast it's going and what it's at; brain.js and monster.js set those.
import * as THREE from 'three';
import DATA from './hulk.bin';
import { J, K, BONES, IX, grinZ, GRIN_W } from './hulkrig.js';
import { G } from '../game/state.js';
import { emit } from '../game/events.js';
import { stairSolid } from './nav.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, angDiff } from '../util.js';
import { nearLow } from '../world/shutter.js';
import { around, clip, shove, solidAt, treadAt, onStep } from './solid.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A3 = (a) => V(a[0], a[1], a[2]);
const X1 = V(1, 0, 0), Y1 = V(0, 1, 0), Z1 = V(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), tv = V(), tv2 = V(), tv3 = V();
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const D = (a, b) => A3(J[b]).sub(A3(J[a]));
const L_UP = D('shL', 'elL').length(), L_FO = D('elL', 'wrL').length(), L_TH = D('hipL', 'kneeL').length(), L_SI = D('kneeL', 'ankL').length();
const FACE = V(0, -0.012 * K, 0.205 * K); // the middle of its face, from the head's joint
export const FACE_H = J.head[1] + FACE.y;  // how high it carries it, standing
const NECK = 0.47 * K, SOLE = 0.111, HEEL = 0.115, BALL = 0.235; // (its foot, from the ankle: down to the sole, back to the heel, ahead to the toes)
const FIST = 0.27 * K;       // from its wrist down to its knuckles, shut

// the stairwell, for what a ray through it meets: there's no floor grid there, so it's marched through the concrete
const STAIR_GRID = { raycast(ox, oy, oz, dx, dy, dz, maxT = 3) { for (let t = 0.06; t < maxT; t += 0.06) if (stairSolid(ox + dx * t, oy + dy * t, oz + dz * t)) return { t, nx: -dx, ny: -dy, nz: -dz }; return null; } };

// ---------------- what it's made of ----------------
function skinTexture() {
  // pores, creases and grime, tiling: used from three sides at once (it has no seams to hide)
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, N, N);
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const wrap = (f, px, py, R) => { for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) if (px + a > -R && px + a < N + R && py + b > -R && py + b < N + R) f(px + a, py + b); };
  for (let i = 0; i < 260; i++) { const R = 6 + r() * 26, dk = r() < 0.5, al = 0.05 + r() * 0.09; wrap((a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, R); g.addColorStop(0, `rgba(${dk ? '20,20,20' : '235,235,235'},${al})`); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(a - R, b - R, R * 2, R * 2); }, r() * N, r() * N, R); }
  for (let i = 0; i < 420; i++) { let px = r() * N, py = r() * N, a = r() * 6.28; const n = 4 + r() * 9; x.strokeStyle = r() < 0.75 ? `rgba(16,16,16,${0.10 + r() * 0.22})` : `rgba(240,240,240,${0.06 + r() * 0.12})`; x.lineWidth = 0.6 + r() * 1.1; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 5; py += Math.sin(a) * 5; x.lineTo(px, py); } x.stroke(); }
  for (let i = 0; i < 4200; i++) { x.fillStyle = `rgba(${r() < 0.7 ? '10,10,10' : '250,250,250'},${0.05 + r() * 0.12})`; const R = 0.4 + r() * 0.8; x.beginPath(); x.arc(r() * N, r() * N, R, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function skinMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0 }), tex = skinTexture();
  m.onBeforeCompile = (s) => {
    s.uniforms.uSkin = { value: tex }; s.uniforms.uHead = { value: new THREE.Vector3(...J.head) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uSkin; uniform vec3 uHead; varying vec3 vBP; varying vec3 vBN; float skinH; float skinB;
      float triSkin(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); w /= max(w.x + w.y + w.z, 1e-5); return texture2D(uSkin, p.zy).r * w.x + texture2D(uSkin, p.xz).r * w.y + texture2D(uSkin, p.xy).r * w.z; }`)
      .replace('#include <color_fragment>', `float hA = triSkin(vBP * 3.1, vBN); skinB = hA; skinH = hA * 0.6 + triSkin(vBP * 9.7 + 0.37, vBN) * 0.4;
        diffuseColor.rgb *= vColor.rgb * mix(0.62, 1.38, skinH);
        diffuseColor.rgb *= mix(0.46, 1.0, smoothstep(0.42, 0.20, distance(vBP, uHead)));  // (the face is what catches the light: the rest of it is years of dirt)`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vColor.a + (0.5 - skinH) * 0.35 * smoothstep(0.1, 0.6, vColor.a), 0.09, 1.0);')
      // (where two thin edges meet back to back a normal can come to nothing, and one broken dot is a black square once it's been through the glow)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (!(dot(vNormal, vNormal) > 1e-6)) { normal = vec3(0.0, 0.0, 1.0); }')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = min(max(gl_FragColor.rgb, vec3(0.0)), vec3(14.0)) * smoothstep(0.006, 0.020, max(vColor.r, max(vColor.g, vColor.b)));') // (painted dead black: the sockets and the nose. No shine in there either)
      .replace('#include <normal_fragment_maps>', `{ vec3 sX = dFdx(vViewPosition), sY = dFdy(vViewPosition); vec3 R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1) * faceDirection;
        vec2 dH = vec2(dFdx(skinB), dFdy(skinB)) * (0.0008 + 0.0042 * smoothstep(0.12, 0.6, vColor.a)); vec3 gr = sign(det) * (dH.x * R1 + dH.y * R2); vec3 nn = abs(det) * normal + gr; float nl = dot(nn, nn); if (nl > 1e-20) normal = nn * inversesqrt(nl); }`);
  };
  return m;
}
function meshData() {
  const u8 = DATA, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), nv = dv.getUint32(0, true), ni = dv.getUint32(4, true); let o = 8;
  const pos = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++, o += 2) pos[i] = dv.getInt16(o, true) / 10000;
  const idx = new Uint16Array(ni); for (let i = 0; i < ni; i++, o += 2) idx[i] = dv.getUint16(o, true);
  const take = (n, C) => { const a = new C(u8.buffer.slice(u8.byteOffset + o, u8.byteOffset + o + n)); o += n; return a; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('normal', new THREE.BufferAttribute(take(nv * 3, Int8Array), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(take(nv * 4, Uint8Array), 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(take(nv * 4, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(nv * 4, Uint8Array), 4, true));
  return g;
}
const FACES = [['A. KOWALCZYK', '#6b5a4a'], ['C. BRANDT', '#8a7564'], ['D. FERREIRA', '#5a4636'], ['H. IMBERT', '#7d6a5c'], ['J. OYELARAN', '#3f2f26'], ['L. MARSH', '#94806f'], ['M. SZABO', '#86705f'], ['T. GILL', '#6f5949']];
function badgeTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384; const x = c.getContext('2d');
  FACES.forEach(([n, f], i) => { const X = (i % 4) * 128, Y = (i >> 2) * 192; x.fillStyle = '#aaa79c'; x.fillRect(X, Y, 128, 192); x.fillStyle = '#3d5a66'; x.fillRect(X, Y, 128, 26); x.fillStyle = '#d8d6cc'; x.font = 'bold 13px Arial'; x.textAlign = 'center'; x.fillText('HAVERLY', X + 64, Y + 18);
    x.fillStyle = '#7f8a8c'; x.fillRect(X + 29, Y + 36, 70, 86); x.fillStyle = f; x.beginPath(); x.ellipse(X + 64, Y + 76, 17, 22, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(X + 64, Y + 122, 30, 24, 0, Math.PI, 0); x.fill(); x.fillStyle = '#26211c'; x.beginPath(); x.ellipse(X + 64, Y + 62, 19, 14, 0, Math.PI, 0); x.fill();
    x.strokeStyle = '#1a1512'; x.lineWidth = 2; x.beginPath(); x.arc(X + 64, Y + 82, 9, 0.2, Math.PI - 0.2); x.stroke(); // (every one of them smiling)
    x.fillStyle = '#25231f'; x.font = 'bold 14px Arial'; x.fillText(n, X + 64, Y + 146); x.font = '11px Arial'; x.fillText('EMPLOYEE', X + 64, Y + 164);
    x.fillStyle = 'rgba(70,20,12,.45)'; for (let k = 0; k < 7; k++) { x.beginPath(); x.ellipse(X + (i * 37 + k * 53) % 128, Y + (i * 61 + k * 71) % 192, 4 + (k * 7) % 14, 3 + (k * 5) % 9, k, 0, 7); x.fill(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// An arm in through a low opening after somebody, part by part. It sits back on its haunches and the other hand, throws the shoulder in,
// and the elbow, the wrist and the fingers each come after the one before; the palm slaps down, feels about, digs in, and it's dragged back out.
// [when, value]: u goes 0 to 1 over the whole of it. s: out to its own side; z: from the wall's middle (wz2 is a part of how far it may go)
const CLAW = {
  x: [[0, 0.616], [0.14, 0.45], [0.25, 0.37], [0.36, 0.27], [0.42, 0.22], [0.50, 0.19], [0.64, 0.23], [0.80, 0.25], [0.90, 0.42], [1, 0.616]],
  y: [[0, 0.30], [0.13, 0.43], [0.25, 0.37], [0.33, 0.33], [0.385, 0.12], [0.50, 0.14], [0.60, 0.20], [0.78, 0.19], [0.89, 0.34], [1, 0.30]],
  z: [[0, -0.30], [0.14, -0.50], [0.25, -0.46], [0.365, 0], [0.50, 0], [0.56, -0.02], [0.80, -0.16], [0.90, -0.28], [1, -0.30]], zf: [[0, 0], [0.25, 0], [0.365, 1], [0.49, 1], [0.58, 0.93], [0.66, 0.72], [0.70, 0.68], [0.80, 0.18], [0.90, 0], [1, 0]],
  hy: [[0, -0.75], [0.15, -1], [0.27, -0.95], [0.35, -0.5], [0.395, -0.10], [0.50, -0.22], [0.60, -0.80], [0.80, -0.85], [0.91, -1], [1, -0.75]], hz: [[0, 0.65], [0.15, -0.15], [0.27, 0.0], [0.35, 0.55], [0.395, 1], [0.50, 1], [0.60, 0.72], [0.80, 0.62], [0.91, 0.15], [1, 0.65]], hx: [[0, 0.1], [0.3, 0.1], [0.41, -0.12], [0.5, 0.16], [0.6, 0.02], [1, 0.1]],
  cl: [[0, 0.12], [0.15, 0.55], [0.27, 0.5], [0.355, 0.0], [0.42, 0.02], [0.47, 0.16], [0.51, 0.05], [0.60, 0.62], [0.78, 0.72], [0.90, 0.5], [1, 0.12]],
  sz: [[0, 0], [0.13, -0.07], [0.21, -0.05], [0.32, 0.13], [0.48, 0.15], [0.58, 0.05], [0.78, -0.02], [1, 0]], sy: [[0, 0], [0.13, 0.06], [0.33, -0.07], [0.50, -0.08], [0.66, 0.0], [0.85, 0.03], [1, 0]],
  tw: [[0, 0], [0.16, -0.16], [0.33, 0.30], [0.48, 0.32], [0.62, 0.08], [0.80, -0.06], [1, 0]], back: [[0, 0], [0.18, 0.34], [0.34, 0.26], [0.50, 0.24], [0.70, 0.34], [0.86, 0.16], [1, 0]],
  px: [[0, 0.9], [0.2, 0.55], [0.36, 0.7], [0.7, 0.8], [1, 0.9]], py: [[0, 0.5], [0.2, 0.95], [0.36, 0.5], [0.7, 0.75], [1, 0.5]],
};
function kf(K, u) { // through each of them, without stopping at any it's only on its way past
  let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], h = t1 - t0, m = (b - a) / h, x = clamp((u - t0) / h, 0, 1);
  const tan = (j) => { if (j <= 0 || j >= K.length - 1) return 0; const p = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), q = (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return p * q <= 0 ? 0 : 2 * p * q / (p + q); }, d0 = tan(i), d1 = tan(i + 1);
  return a + h * x * (d0 + x * ((3 * m - 2 * d0 - d1) + x * (d0 + d1 - 2 * m)));
}
// two posts, o + e·s and a + f·t: how near they come (d), where along the first (s), and which way is off the second (n)
function nearest(o, e, a, f) {
  const r = V().subVectors(o, a), E = e.dot(e) || 1e-9, F = f.dot(f) || 1e-9, b = e.dot(f), c = e.dot(r), g = f.dot(r), D = E * F - b * b; let s = D > 1e-9 ? clamp((b * g - c * F) / D, 0, 1) : 0.5, t = clamp((b * s + g) / F, 0, 1); s = clamp((b * t - c) / E, 0, 1);
  const n = V().copy(o).addScaledVector(e, s).sub(a).addScaledVector(f, -t), d = n.length(); return { s, t, d, n: d > 1e-4 ? n.multiplyScalar(1 / d) : n.set(1, 0, 0) };
}
const LIMB = { footL: { s: 1, foot: true }, footR: { s: -1, foot: true }, fistL: { s: 1 }, fistR: { s: -1 } };
// when each comes down, as a part of the whole stride, and how long it stays. Walking, it leans on its good leg: the two aren't even
const WALK = { footR: 0, footL: 0.54, duty: 0.6 }, RUN = { fistR: 0, fistL: 0.13, footR: 0.5, footL: 0.62, duty: 0.27 };

export class Hulk {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.name = 'monsterRoot'; scene.add(this.root); this.root.visible = false;
    const geo = meshData(), mat = this.mat = skinMaterial(), mesh = this.mesh = new THREE.SkinnedMesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    // (every bone on its own, not in a chain: each is put where the pose has it)
    this.bones = BONES.map(([n, a]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(a); mesh.add(b); return b; });
    const inv = BONES.map(([, a]) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2])); mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.root.add(mesh);
    this.dirs = BONES.map(([, a, b]) => A3(b).sub(A3(a)).normalize());
    this.buildHead(); this.buildBadges();
    this.speed = 0; this.gait = 'walk'; this.mode = 'patrol'; this.t = Math.random() * 50; this.cyc = 0;
    this.crouch = 0; this.stoop = 0; this.duck = 0; this.tilt = 0; this.jaw = 0; this.bite = 0; this.roar = 0; this.lunge = 0; this.rip = 0; this.sniff = 0; this.push = 0; this.voice = 0; this.breath = -1; this.variant = 'grin';
    // down at a low opening, its head through it (brain.js, doDen). den: how far down; w: how far ahead the wall is; in: how far past the middle of it
    // its head is; hx, hy: where in the opening; claw: which arm's through (0 none), u how much of that's done (0 to 1), arm how far in it may go; scream
    this.den = 0; this.low = { w: 0.95, in: -0.5, hx: 0, hy: 0.64, scream: 0, claw: 0, u: 0, arm: 0, side: 1 };
    this.headGoal = null; this.look = V(); this.lookW = 0; this.pitchMax = 1.0; this.yawMax = 1.25; this._yaw = 0; this._pitch = 0; this.headTurnRate = 0;
    this.arms = [{ sx: 1, n: 'R', s: -1, mode: 'hang', grip: 0, target: V(), pole: V(), elbow: null }, { sx: -1, n: 'L', s: 1, mode: 'hang', grip: 0, target: V(), pole: V(), elbow: null }];
    for (const a of this.arms) { a.wr = A3(J['wr' + a.n]); a.hd = V(0, -1, 0); a.cl = 0.35; }
    this.limbs = {}; for (const k in LIMB) this.limbs[k] = { ...LIMB[k], name: k, at: V(), from: V(), down: true, u: 0, step: 0 };
    this.k = { run: 0, lean: 0.1, hy: J.hips[1], roll: 0, sq: 0, shift: 0, roar: 0, sniff: 0, dip: 0, dipV: 0, jaw: 0, reach: 0, rip: 0, push: 0, den: 0, din: -0.5, dhx: 0, cback: 0, ctw: 0, ctl: 0, walk: 0, drop: 0 };
    this.head = V(); this.faceP = V(); this.fresh = true; this.twitch = { t: 3, y: 0, r: 0 }; this.prev = V();
    this.s = { face: { position: this.faceP } }; // (where its face is, for whoever looks for it there)
  }
  buildHead() {
    const hb = this.bones[IX.head], jb = this.bones[IX.jaw], hj = A3(J.head), jj = A3(BONES[IX.jaw][1]);
    // (no eyes: there's nothing in its sockets, and whatever it's looking at, its whole head turns to)
    // teeth: a man's. Broad and square in front, the corner ones hardly longer, flat ones behind; the gums gone, so you see where they go in; worn, chipped, snapped off, leaning on each other, and two missing
    const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 }), row = (up, off) => {
      const g = [], W = up ? [0.0122, 0.0098, 0.0106, 0.0098, 0.0100, 0.0135] : [0.0084, 0.0088, 0.0098, 0.0100, 0.0104, 0.0140], HT = up ? [0.0285, 0.0255, 0.0295, 0.0250, 0.0225, 0.0205] : [0.0235, 0.0245, 0.0270, 0.0235, 0.0210, 0.0195]; let sd = up ? 5 : 9; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, Z = (x) => grinZ(x) - (up ? 0.0105 : 0.0145), lim = GRIN_W * (up ? 1 : 0.95);
      for (const s of [1, -1]) { let x = 0; for (let i = 0; i < 6; i++) {
        const w0 = W[i], sl = Math.hypot(1, 30 * (x + w0 * 0.3)), cx = x + w0 / 2 / sl; x += w0 / sl; const A = r(), B = r(), C = r(), E = r(), F = r(), M = r(); if (cx > lim || (up ? s < 0 && i === 3 : s > 0 && i === 1)) continue;
        const snap = up ? s > 0 && i === 1 : s < 0 && i === 2, h = HT[i] * (0.86 + A * 0.26) * (snap ? 0.55 : 1) * K, w = w0 / 2 * (0.93 + B * 0.08) * K, th = (i < 3 ? 0.0042 : 0.0062) * K, t = 0.28 + C * 0.36, a0 = E * 6, jag = snap ? 0.30 : 0.05 + 0.07 * F;
        const c = new THREE.SphereGeometry(1, 10, 8), p = c.attributes.position, col = new Float32Array(p.count * 3);
        for (let m = 0; m < p.count; m++) { const px = p.getX(m), py = p.getY(m), pz = p.getZ(m), rr = Math.hypot(px, pz), ax = rr > 1e-5 ? px / rr : 0, az = rr > 1e-5 ? pz / rr : 0, q = rr > 1e-5 ? Math.pow(Math.pow(Math.abs(ax), 4) + Math.pow(Math.abs(az), 4), -0.25) : 0, end = clamp((1 - py) / 2, 0, 1), f = rr > 1e-5 ? Math.min(1, rr * 1.9) : 0; // (end 0: the root; 1: the edge it bites with)
          const wd = lerp(0.60, 1, ss(0.18, 0.55, end)) * (i === 2 ? 1 - 0.45 * ss(0.72, 1, end) : 1 - 0.06 * ss(0.8, 1, end)), dp = lerp(1, i < 3 ? 0.55 : 0.9, ss(0.5, 1, end)), X = ax * q * f * w * wd, Zz = az * q * f * th * dp, yy = -end * h * (1 + jag * Math.sin(ax * q * f * 2.6 + a0) * ss(0.55, 1, end));
          p.setXYZ(m, up ? X : -X, up ? yy : -yy, Zz); const crown = ss(0.30, 0.46, end), b = lerp(0.20, 1, crown) * t * (1 - 0.30 * ss(0.92, 1, end)); col[m * 3] = 0.60 * b; col[m * 3 + 1] = lerp(0.34, 0.49, crown) * b; col[m * 3 + 2] = lerp(0.18, 0.285, crown) * b; }
        c.rotateZ((E - 0.5) * 0.24); c.rotateY(Math.atan(30 * cx) * s * 0.95 + (F - 0.5) * 0.42); c.rotateX((up ? -1 : 1) * (M - 0.4) * 0.12); c.translate(cx * s * K, (up ? -0.0500 : -0.1100) * K, (Z(cx) - M * 0.003) * K); c.setAttribute('color', new THREE.BufferAttribute(col, 3)); c.computeVertexNormals(); c.translate(off.x, off.y, off.z); g.push(c);
      } }
      const m = new THREE.Mesh(mergeGeometries(g), tm); m.frustumCulled = false; return m;
    };
    hb.add(row(true, V())); jb.add(row(false, V().subVectors(hj, jj)));
  }
  // the badges of the ones who are missing, on their lanyards, in three bunches that swing
  buildBadges() {
    const nb = this.bones[IX.neck], nj = A3(J.neck), mat = new THREE.MeshStandardMaterial({ map: badgeTexture(), color: 0x8c887c, roughness: 0.45, side: THREE.DoubleSide }), cord = new THREE.MeshStandardMaterial({ color: 0x1d2c36, roughness: 0.9 });
    const loops = []; for (let i = 0; i < 4; i++) { const r = (0.098 + i * 0.004) * K, C = new THREE.CatmullRomCurve3([...Array(12).keys()].map((k) => { const a = k / 12 * Math.PI * 2; return V(Math.sin(a) * r * 1.02, Math.cos(a) * r - 0.012 * K, (0.045 + i * 0.022 + (Math.cos(a) < 0 ? 0.05 : -0.02) * -Math.cos(a)) * K); }), true); loops.push(new THREE.TubeGeometry(C, 40, 0.0035 * K, 4, true).toNonIndexed()); }
    const lm = new THREE.Mesh(mergeGeometries(loops), cord); lm.frustumCulled = false; nb.add(lm);
    this.bunch = [[-0.045, 0.30, 4], [0.03, 0.36, 5], [0.07, 0.24, 4]].map(([x, len, n], b) => {
      const g = new THREE.Group(); g.position.set(x * K, -0.105 * K, (0.09 + b * 0.012) * K); nb.add(g); const cs = [], bs = [];
      for (let i = 0; i < n; i++) {
        const l = (len + (i - n / 2) * 0.03) * K, sx = (i - (n - 1) / 2) * 0.022 * K, w = 0.052 * K, h = 0.078 * K; cs.push(new THREE.CylinderGeometry(0.0035 * K, 0.0035 * K, l, 4).translate(sx * 0.5, -l / 2, i * 0.004 * K).toNonIndexed());
        const p = new THREE.PlaneGeometry(w, h).toNonIndexed(), f = (b * 4 + i) % 8, u = p.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, ((f % 4) + u.getX(k)) / 4, 1 - ((f >> 2) + 1 - u.getY(k)) / 2); p.rotateY((i * 1.7 + b) % 1.3 - 0.6); p.rotateZ((i * 2.3 % 1 - 0.5) * 0.5); p.translate(sx, -l - h / 2, i * 0.011 * K); bs.push(p);
      }
      const a = new THREE.Mesh(mergeGeometries(cs), cord), c = new THREE.Mesh(mergeGeometries(bs), mat); a.frustumCulled = c.frustumCulled = false; g.add(a, c); return { g, z0: g.position.z, len: len * K, x: 0, z: 0, vx: 0, vz: 0, p: V(), v: V(), ok: false };
    });
  }

  // ---------------- what the rest of the game asks of it ----------------
  place(x, y, z, yaw) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.fresh = true; }
  show(on) { this.root.visible = !!on; }
  setVariant(v) { this.variant = v; }
  headWorld(v = V()) { return v.copy(this.head); }
  faceWorld(v = V()) { return v.copy(this.faceP); }
  handWorld(i, v = V()) { const b = this.bones[IX['ha' + this.arms[i].n]]; return v.set(0, 0, 0).add(tv.fromArray(J['kn' + this.arms[i].n]).sub(tv2.fromArray(J['wr' + this.arms[i].n]))).applyQuaternion(b.quaternion).add(b.position).applyMatrix4(this.root.matrixWorld); }
  surfaces() { const mo = G.monster, B = mo && mo.brain; if (B && B.where === 'stair') return { grid: STAIR_GRID, fy: 0 }; const f = mo && mo.floor; return f && B.where === 'floor' ? { grid: f.grid, fy: f.y } : null; }
  // the points that give the body away (for the sight tests)
  points(out = []) { out.length = 0; for (const n of ['upL', 'upR', 'chest', 'hips']) { const p = tv.copy(this.bones[IX[n]].position).applyMatrix4(this.root.matrixWorld); out.push([p.x, p.y, p.z]); } return out; }

  // ---------------- how it moves ----------------
  put(n, pos, dir, side = null) { // a bone where it goes, pointing along dir; side: which way its own x axis leans to (or the least turn there is)
    const b = this.bones[IX[n]], d0 = this.dirs[IX[n]]; b.position.copy(pos);
    if (!side) { b.quaternion.setFromUnitVectors(d0, dir); return b; }
    const basis = (d, s, q) => { const y = tv.copy(d), x = tv2.copy(s).addScaledVector(y, -s.dot(y)).normalize(), z = tv3.crossVectors(x, y); return q.setFromRotationMatrix(m4.makeBasis(x, y, z)); };
    basis(d0, X1, q1); basis(dir, side, q2); b.quaternion.copy(q2).multiply(q1.invert()); return b;
  }
  // two bones from a to t, bent towards pole: the joint between, and where the end gets to
  ik(a, t, l1, l2, pole, mid, end) {
    const u = tv.subVectors(t, a), d0 = u.length() || 1e-4; u.multiplyScalar(1 / d0); const d = clamp(d0, Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.995), c = clamp((d * d + l1 * l1 - l2 * l2) / (2 * d * l1), -1, 1), s = Math.sqrt(1 - c * c);
    const w = tv2.copy(pole).addScaledVector(u, -pole.dot(u)).normalize(); mid.copy(a).addScaledVector(u, l1 * c).addScaledVector(w, l1 * s); end.copy(a).addScaledVector(u, d); return mid;
  }
  ground(x, y, z) { // how high the floor is under there (the stairs: the step nearest where it's going)
    const mo = G.monster; if (mo && mo.brain && mo.brain.where === 'floor' && mo.floor) return mo.pos.y + mo.floor.grid.topAt(x, z, 0.1);
    if (!mo || !mo.brain || mo.brain.where !== 'stair') return this.root.position.y;
    return treadAt(x, z, y);
  }
  // a limb has come down: it's there until it's lifted, and the weight goes in on it
  land(L, gait, sp, force) { L.down = true; L.at.copy(L.pos); this.k.dipV -= (L.foot ? (gait === 'run' ? 0.5 : 0.95) : 0.35) * force; if (!L.told) this.tell(L, L.at, 0, gait, sp, force); }
  // the sound of it: told a moment before it lands (when: in how many seconds), as long as it takes to get from here to your ears (lead), so that
  // it's heard on the frame it's seen to land
  tell(L, at, when, gait, sp, force) {
    L.told = true; const y = at.y, mo = G.monster, B = mo && mo.brain; if (!mo || !mo.active || this.fresh || this.quiet || !L.foot && this.k.run < 0.45) return;
    emit('mon:step', { x: at.x, y, z: at.z, in: when, n: { x: 0, y: 1, z: 0 }, limb: L.foot ? 'foot' : 'fist', side: -L.s, drag: gait === 'walk' && L.name === 'footL' ? 1 : 0, gait: this.lunge > 0.5 ? 'lunge' : gait === 'run' ? 'run' : this.mode === 'patrol' ? 'walk' : 'stalk', speed: sp, force, where: (B && B.where) || 'floor', level: mo.level ?? Math.round(y / 4), surface: B && B.where !== 'floor' ? (B.where === 'shaft' ? 'metal' : 'conc') : (mo.floor && ((mo.floor.def.surface && mo.floor.def.surface(at.x, at.z)) || mo.floor.surfaceAt(at.x, at.z))) || 'conc' });
  }
  update(dt, still = false) {
    const R = this.root, k = this.k, mo = G.monster, fresh = this.fresh, sp = this.speed, yaw = R.rotation.y; this.t += dt; const t = this.t;
    R.updateMatrixWorld(true); const cy = Math.cos(yaw), sy = Math.sin(yaw), toL = (w, o) => { const dx = w.x - R.position.x, dz = w.z - R.position.z; return o.set(cy * dx - sy * dz, w.y - R.position.y, sy * dx + cy * dz); }, toW = (l, o) => { const x = l.x, z = l.z; return o.set(R.position.x + cy * x + sy * z, R.position.y + l.y, R.position.z - sy * x + cy * z); };
    const D1 = (n, to, r) => { k[n] = fresh ? to : damp(k[n], to, r, dt); return k[n]; };
    const caught = mo && (mo.state === 'kill' || mo.state === 'take'), running = this.gait === 'run' && sp > 1.2;
    const run = D1('run', running ? ss(1.2, 3.6, sp) : 0, 7), roar = D1('roar', this.roar, 18), sn = D1('sniff', this.sniff, 4), reach = D1('reach', this.lunge, 16), rip = D1('rip', this.rip, 16); this.push = Math.max(0, this.push - dt / 0.45); const push = D1('push', this.push > 0.35 ? 1 : 0, 18);
    // a shutter jammed part way down, or a door: down and in, to fit
    { const B = mo && mo.brain, f = mo && mo.floor, d = B && B.where === 'floor' && f && f.lows ? nearLow(f, R.position.x, R.position.z) : 9; this.duck = damp(this.duck, clamp((1.3 + sp * 0.16 - d) / 0.6, 0, 1), 12, dt); }
    const low = Math.max(this.duck, this.crouch * 0.6), S = this.surfaces();
    const dn = D1('den', this.den, this.den > k.den ? 7 : 11), O = this.low, din = D1('din', O.in, 9), dhx = D1('dhx', O.hx, O.claw ? 11 : 5); // (all the way down on its hands: its trunk level, its head out ahead)
    // how much room there is either side of it: it turns a shoulder into a narrow place, and keeps off the wall
    this.roomT = (this.roomT || 0) - dt; if (this.roomT <= 0) {
      this.roomT = 0.08; this.roomL = this.roomR = 1.2; if (S) for (const [n, s] of [['roomL', 1], ['roomR', -1]]) for (const f of [-0.2, 0.2, 0.6 + sp * 0.08]) { const h = S.grid.raycast(R.position.x + sy * f, R.position.y + 1.3 - S.fy, R.position.z + cy * f, cy * s, 0, -sy * s, 1.2); if (h) this[n] = Math.min(this[n], h.t); }
    }
    const wide = this.roomL + this.roomR, sq = D1('sq', caught ? 0 : clamp((1.55 - wide) / 0.6, 0, 1) * (1 - roar * 0.7), 9), shift = D1('shift', caught ? 0 : clamp((Math.min(this.roomL, 0.75) - Math.min(this.roomR, 0.75)) * 0.5, -0.16, 0.16), 7);

    // ---- the stride. A foot swings from where it was to where it'll be under it half way through its next stand, and comes down on the floor
    // there, neither before nor after: the lowest of it touches as the swing ends, which is what the sound goes by
    const near = dn < 0.02 && !caught && !(mo && mo.finale) && around(mo);
    const goX = dt > 0 && !fresh ? (R.position.x - this.prev.x) / dt : 0, goZ = dt > 0 && !fresh ? (R.position.z - this.prev.z) / dt : 0; this.prev.copy(R.position);
    const gv = this.gv || (this.gv = V()), okv = Math.hypot(goX, goZ) < 14; if (fresh) gv.set(0, 0, 0); else if (okv) { gv.x = damp(gv.x, goX, 16, dt); gv.z = damp(gv.z, goZ, 16, dt); }
    const vx = gv.x, vz = gv.z, gait = running ? 'run' : 'walk', P = running ? RUN : WALK, len = running ? lerp(2.1, 3.5, ss(2.5, 6.7, sp)) : lerp(1.15, 1.85, ss(0.5, 1.9, sp)), moving = sp > 0.12, aloft = () => Object.values(this.limbs).some((L) => (L.foot || running) && !L.down && !L.step);
    if (this.gaitWas !== gait) { this.gaitWas = gait; if (running) { this.cyc = 0.5; // (off both feet, and down onto its hands)
      for (const n of ['fistL', 'fistR']) { const L = this.limbs[n], a = this.arms.find((q) => q.s === L.s); toW(a.wr, L.at); L.at.y = this.ground(L.at.x, R.position.y, L.at.z); L.from.copy(L.at); L.from.y += 0.3; L.down = false; L.u = 0; L.u0 = 0.31; L.told = false; L.yaw0 = L.yaw = yaw; L.over = 0; } } else this.cyc = 0; }
    else if (moving && !this.going && !running && !aloft()) this.cyc = P.duty - P.footR; // (off on its good foot)
    this.going = moving; const anyUp = aloft(), rate = Math.max(moving ? sp : 0, anyUp ? 0.9 : 0) / len, rt = Math.max(rate, 0.3); this.cyc += rate * dt;
    const walk = D1('walk', moving && !running ? ss(0.15, 1.2, sp) : 0, 6); let sup = 0;
    for (const n in this.limbs) {
      const L = this.limbs[n], off = P[n], bad = n === 'footL' && !running; if (!L.pos) { L.pos = V(); L.to = V(); L.p = 0; } if (off === undefined) { L.down = true; continue; }
      const nar = 1 - sq * 0.45, hx = (L.foot ? lerp(lerp(0.17, 0.22, run), 0.33, dn) : 0.36) * L.s * K * nar + shift, hz = (L.foot ? lerp(running ? -0.35 : 0.02, -0.42, dn) : 0.27) * K, home = toW(tv.set(hx, 0, hz), V()), out = yaw + L.s * (L.foot ? (bad ? 0.2 : 0.08) : 0);
      if (fresh) { L.at.copy(home); L.at.y = this.ground(home.x, R.position.y, home.z); L.pos.copy(L.at); L.down = true; L.step = 0; L.yaw = out; L.p = 0; L.told = true; }
      const f = (((this.cyc + off) % 1) + 1) % 1, stance = f < P.duty, u = stance ? 1 : (f - P.duty) / (1 - P.duty), left = (1 - u) * (1 - P.duty) / rt, force = running ? clamp(0.55 + sp * 0.075, 0.5, 1.15) : clamp(0.32 + sp * 0.16, 0.3, 0.7) * (this.mode === 'patrol' ? 1 : 0.75);
      // where it's going: clear of whatever's standing there
      const aim = (lead) => { L.left = lead - P.duty * 0.5 / rt; const T = L.to.set(home.x + vx * lead, 0, home.z + vz * lead); if (near) { T.y = R.position.y + 0.14; clip(tv.set(R.position.x, T.y, R.position.z), T, 0.14); shove(T, 0.14, true); } if (near && mo.brain.where === 'stair') return onStep(T, out, L.foot, R.position.y); T.y = this.ground(T.x, R.position.y, T.z); return T; };
      const lift = (u0) => { L.down = false; L.from.copy(L.at); L.u = 0; L.u0 = u0; L.p0 = L.p; L.yaw0 = L.yaw; L.told = false; const T = aim(left + P.duty * 0.5 / rt), y = Math.max(L.at.y, T.y); L.over = 0; for (const q of [0.2, 0.4, 0.6, 0.8]) L.over = Math.max(L.over, this.ground(lerp(L.at.x, T.x, q), R.position.y, lerp(L.at.z, T.z, q)) - y); };
      // u: how much of the swing is done. Up easily, along, and down hard at the end of it. (Its bad one comes up late, toes hanging: they scrape as it goes)
      const swing = (T, u, hgt) => { const e = u * u * (3 - 2 * u), rise = T.y - L.from.y; L.pos.set(lerp(L.from.x, T.x, e), L.from.y + rise * (rise > 0.04 ? ss(0, 0.45, u) : rise < -0.04 ? ss(0.5, 1, u) : e) + (Math.max(hgt, rise ? 0.06 : 0) + Math.max(0, L.over)) * 5.376 * Math.pow(u, 1.5) * (1 - u), lerp(L.from.z, T.z, e)); L.u = u; L.yaw = L.yaw0 + angDiff(L.yaw0, out) * e; if (near) { const c = tv.copy(L.pos); c.y += 0.12; if (shove(c, 0.14, true) > 0) { L.pos.x = c.x; L.pos.z = c.z; } } };
      if (moving || !L.down && !L.step) {
        L.step = 0; if (!stance && L.down) { lift(u); if (bad && !this.fresh && mo && mo.active && !this.quiet) emit('mon:scuff', { x: L.at.x, y: L.at.y, z: L.at.z, dur: left * 0.55, speed: sp }); }
        if (!L.down) {
          // (caught half way by a change of pace, it's put down quickly, not dropped)
          const w = Math.min(L.u + dt / 0.12, stance ? 1 : Math.max(L.u, clamp((u - L.u0) / Math.max(0.01, 1 - L.u0), 0, 1))), T = aim((stance ? 0 : left) + P.duty * 0.5 / rt); swing(T, w, running ? 0.28 : bad ? 0.07 : 0.15);
          if (!stance && !L.told && left <= (this.lead || 0) + dt * 1.01) this.tell(L, T, left, gait, sp, force); if (w >= 1 || stance && w > 0.85) { L.pos.copy(T); this.land(L, gait, sp, force); }
        } else L.pos.copy(L.at);
      } else {
        // stood still: a foot that's been left somewhere awkward, or pointing another way, is brought in, one at a time
        if (!L.step && (Math.hypot(L.at.x - home.x, L.at.z - home.z) > 0.24 || Math.abs(angDiff(L.yaw, out)) > 0.6) && !Object.values(this.limbs).some((q) => q !== L && q.step)) { lift(0); L.step = 1e-3; }
        if (L.step) { L.step = Math.min(1, L.step + dt / 0.46); const T = aim(0), w = (1 - L.step) * 0.46; swing(T, L.step, 0.08); if (!L.told && w <= (this.lead || 0) + dt * 1.01) this.tell(L, T, w, 'walk', 0.6, 0.3); if (L.step >= 1) { L.step = 0; L.pos.copy(T); this.land(L, 'walk', 0.6, 0.3); } } else L.pos.copy(L.at);
      }
      // how the foot's held: down on its heel, over flat, and up off its toes. (toes up: more than 0)
      if (L.foot) { const go = moving || !L.down ? 1 : 0, hit = running ? -0.25 : (bad ? 0.04 : 0.24 * ss(0.5, 1.4, sp)) * (L.step ? 0 : 1), q = f / P.duty; L.p = damp(L.p, L.down ? (go ? (running ? lerp(hit, -0.75, ss(0.3, 1, q)) : hit * (1 - ss(0, 0.16, q)) - (bad ? 0.38 : 0.55) * walk * ss(0.6, 1, q)) : 0) : L.u < 0.5 ? lerp(L.p0, bad ? -0.3 : 0, ss(0, 0.5, L.u)) : lerp(bad ? -0.3 : 0, hit, ss(0.5, 0.92, L.u)), 40, dt); }
      if (L.foot && L.down) sup += L.s;
    }
    // (a foot, from the point on the floor it stands on: its ankle, in its own frame)
    const ankle = (L, at, p, o) => { const q = Math.abs(p), c = Math.cos(q), n = Math.sin(q), y = SOLE * c + (p > 0 ? HEEL : BALL) * n, z = p > 0 ? HEEL * (c - 1) - SOLE * n : BALL * (1 - c) + SOLE * n, a = L.yaw - yaw; toL(at, o); o.x += Math.sin(a) * z; o.z += Math.cos(a) * z; o.y += y; return o; };

    // ---- the trunk, hung off that. Every footfall goes up through it
    k.dipV += (-k.dip * 160 - k.dipV * 16) * dt; k.dip = clamp(k.dip + k.dipV * dt, -0.16, 0.08); const ph = this.cyc * Math.PI * 2, gal = run * ss(2, 5, sp);
    const br = Math.sin(t * (run > 0.4 ? 7 : 1.55)) * (0.5 + 0.5 * (this.voice || 0)), roll = D1('roll', moving && !running ? sup * 0.085 : 0, 6), sw = Math.cos(ph) * walk;
    let lean = lerp(0.36, 1.02, run) - roar * 0.55 + sn * 0.30 + (this.stoop * 0.30 + low * 0.75) * (1 - run * 0.7) + reach * 0.25 + rip * 0.2 + (caught ? 0.04 - (this.closeIn || 0) * 0.5 : 0); lean = lerp(D1('lean', lean, roar > 0.1 ? 16 : 8) + gal * 0.13 * Math.sin(ph + 0.6), 1.36 + (O.scream > 0 ? Math.sin(t * 37) * 0.012 * O.scream : 0), dn);
    let hy = D1('hy', J.hips[1] * lerp(0.94, 0.80, run) + roar * 0.05 - sn * 0.10 - low * 0.42 - this.stoop * 0.10 * (1 - run), 9) + gal * 0.07 * Math.sin(ph + 2.2) + br * 0.006; const hz0 = lerp(lerp(-0.02, -0.42, run) - sn * 0.12 - roar * 0.04, -0.22 + O.scream * 0.05 - k.cback, dn);
    // (no higher than its legs will let it: it sinks as they part and comes up over the one it's stood on)
    { let need = 0; for (const s of [1, -1]) { const L = this.limbs[s > 0 ? 'footL' : 'footR'], sw = L.down ? 1 : ss(0.4, 1, L.u), a = ankle(L, L.down ? L.at : L.to, L.down ? L.p : 0.1, tv3), go = L.down ? 0 : Math.max(0, L.left), x = a.x - (cy * vx - sy * vz) * go - (shift + s * 0.165), z = a.z - (sy * vx + cy * vz) * go - hz0, back = L.down && z < 0, d = Math.max(0, Math.hypot(x, z) - (back ? 0.08 : 0)), r = (L_TH + L_SI) * 0.985; need = Math.max(need, sw * (hy - (a.y + (back ? 0.07 : 0) + Math.sqrt(r * r - Math.min(d, r * 0.9) ** 2) + 0.044))); } hy -= D1('drop', clamp(need, 0, 0.34), need > k.drop ? 26 : 9) * (1 - dn); } hy += k.dip; hy = lerp(hy, 0.47 + br * 0.008, dn);
    const cs = dn > 0.5 ? O.claw : 0, cu = O.u, CL = (n, u = cu) => kf(CLAW[n], clamp(u, 0, 1)); D1('cback', cs ? CL('back') : 0, 24); D1('ctw', cs ? -cs * CL('tw') : 0, 24); D1('ctl', cs ? cs * ss(0.05, 0.3, cu) * (1 - ss(0.75, 1, cu)) : 0, 9);
    const tw = k.ctw * dn + sq * 0.95 - sw * 0.10 + gal * 0.10 * Math.sin(ph), // (its hips go round with the leg that's ahead, its shoulders against them)
       Qh = this.Qh || (this.Qh = q1.clone()), Qc = this.Qc || (this.Qc = q1.clone()), Qs = this.Qs || (this.Qs = q1.clone());
    const Q = (o, y, x, z) => o.setFromAxisAngle(Y1, y).multiply(q1.setFromAxisAngle(X1, x)).multiply(q1.setFromAxisAngle(Z1, z));
    Q(Qh, tw * 0.5 + sw * 0.17, lean * 0.45, -roll * 0.8); Q(Qs, tw * 0.75 + sw * 0.06, lean * 0.75, roll * 0.3); Q(Qc, tw, lean, roll);
    const at = (Qx, from, to, o) => o.copy(tv.fromArray(J[to]).sub(tv2.fromArray(J[from]))).applyQuaternion(Qx), pt = this.pt || (this.pt = {}), g = (n) => pt[n] || (pt[n] = V());
    g('hips').set(shift + roll * 0.5 - k.ctl * 0.06, hy, hz0);
    at(Qh, 'hips', 'spine', g('spine')).add(pt.hips); at(Qs, 'spine', 'chest', g('chest')).add(pt.spine); at(Qc, 'chest', 'neck', g('neck')).add(pt.chest);
    // all of it leans away from a wall its shoulder or its back would be in
    // (its hips by themselves, so it can be over a desk with the one and off the wall with the other)
    { const C = (x, y, z, r) => [toW(V(x, y, z).applyQuaternion(Qc).add(pt.chest), V()), r], H = (x, y, z, r) => [toW(V(x, y, z).applyQuaternion(Qh).add(pt.hips), V()), r], w = fresh ? 1 : 1 - Math.exp(-(16 + run * 18) * dt);
      const off = (B, o) => { for (let n = 0; n < 4; n++) for (const [p, r] of B) { const q = V().copy(p).add(o); if (shove(q, r, true) > 0) o.add(q.sub(p).sub(o).multiplyScalar(0.7)); } o.y = 0; return o.clampLength(0, 0.34); };
      const a = V(), b = V(); if (near) { off([C(0.345, 0.30, 0, 0.24), C(-0.345, 0.30, 0, 0.24), C(0, 0.28, -0.24, 0.24)], a); off([H(0, 0, 0, 0.2), H(0.17, -0.16, 0.03, 0.18), H(-0.17, -0.16, 0.03, 0.18)], b); a.addScaledVector(b, a.lengthSq() ? 0 : 0.6); b.sub(a).clampLength(0, 0.2).add(a); }
      const A = this.leanC || (this.leanC = V()), E = this.leanH || (this.leanH = V()); A.lerp(a, w); E.lerp(b, w); for (const [n, k] of [['hips', 0], ['spine', 0.4], ['chest', 0.9], ['neck', 1]]) { const x = lerp(E.x, A.x, k), z = lerp(E.z, A.z, k); pt[n].x += cy * x - sy * z; pt[n].z += sy * x + cy * z; } }
    for (const [n, q, p] of [['hips', Qh, pt.hips], ['spine', Qs, pt.spine], ['chest', Qc, pt.chest]]) { const b = this.bones[IX[n]]; b.position.copy(p); b.quaternion.copy(q); b.scale.setScalar(1); } this.bones[IX.chest].scale.set(1 + br * 0.018, 1, 1 + br * 0.03 + (this.voice || 0) * 0.03);

    // ---- the head. It turns to what it's after before the rest of it does, and it's never quite still
    { const tz = this.twitch; tz.t -= dt; if (tz.t <= 0) { tz.t = this.mode === 'patrol' ? 2.5 + Math.random() * 6 : 1 + Math.random() * 3; tz.y = (Math.random() - 0.5) * 0.5; tz.r = (Math.random() - 0.5) * 0.9; } tz.y = damp(tz.y, 0, 7, dt); tz.r = damp(tz.r, 0, 5, dt); }
    const slack = this.variant === 'slack', def = tv3.set(Math.sin(t * 0.41) * 0.05 * (1 - run), lerp(-0.17, 0.08, run) + roar * 0.24 - sn * 0.22 - this.stoop * 0.05 - low * 0.12 - (slack ? 0.10 : 0), lerp(0.36, 0.40, run) + roar * 0.08).multiplyScalar(K).add(pt.neck), hp = g('head');
    let ly = 0, lp = 0; if (this.lookW > 0) { const l = toL(this.look, V()), hx = fresh ? def : hp; ly = Math.atan2(l.x - hx.x, l.z - hx.z); lp = Math.atan2(l.y - hx.y - 0.05, Math.hypot(l.x - hx.x, l.z - hx.z)); ly = clamp(ly, -this.yawMax, this.yawMax) * this.lookW; lp = clamp(lp, -this.pitchMax, this.pitchMax) * this.lookW; } else if (!still) { ly = Math.sin(t * 0.37) * 0.35 + Math.sin(t * 0.23 + 2) * 0.25; lp = -0.12 + Math.sin(t * 0.31) * 0.08; }
    if (slack) lp = -0.7; const kh = caught || roar > 0.2 ? 18 : this.mode === 'patrol' ? 4.5 : 9, dyw = ly - this._yaw; this._yaw += fresh ? dyw : dyw * (1 - Math.exp(-kh * dt)); this._pitch += (lp - this._pitch) * (fresh ? 1 : 1 - Math.exp(-kh * dt)); this.headTurnRate = Math.abs(dyw) * kh;
    const shk = roar * 0.05 + O.scream * dn * 0.055 + (this.bite < 0 ? 0.03 : 0), Qf = this.Qf || (this.Qf = q1.clone()); Q(Qf, this._yaw + (caught ? 0 : this.twitch.y) + (Math.random() - 0.5) * shk, -this._pitch - roar * 0.15 + (Math.random() - 0.5) * shk, (this.tilt || 0) * 0.6 + (caught ? 0 : this.twitch.r) + Math.sin(t * 0.53) * 0.10 * (1 - dn * 0.6) + k.ctl * 0.20 + (sn > 0.3 ? Math.sin(t * 5) * 0.05 : 0));
    if (dn > 0.02) def.lerp(tv.set(dhx, O.hy + Math.sin(t * 1.3) * 0.012, O.w + din), ss(0, 0.75, dn)); // (down first, and only then in under it)
    if (this.headGoal) def.copy(this.headGoal).sub(tv.copy(FACE).applyQuaternion(Qf)); if (fresh || this.headGoal && caught) hp.copy(def); else { const w = 1 - Math.exp(-(this.headGoal ? 12 : run > 0.3 || dn > 0.5 ? 20 : 9) * dt); hp.lerp(def, w); }
    // (not in a wall, unless it's been told to put it there)
    if (near && !this.headGoal) { const a = toW(pt.neck, V()), b = toW(hp, V()), c = V(0, -0.03, 0.10).applyQuaternion(Qf), d = V(cy * c.x + sy * c.z, c.y, -sy * c.x + cy * c.z); let m = clip(a, b, 0.2); b.add(d); m = shove(b, 0.19) > 0 || m; if (m) toL(b.sub(d), hp); } else if (S && !this.headGoal) this.keep(S, pt.chest, hp, 0.2, toW);
    // the neck, however far it has to go: it stretches a bit, and hangs between
    { const n2 = g('neck2'), d = tv.subVectors(hp, pt.neck), l = d.length() || 1e-3; n2.copy(pt.neck).addScaledVector(d, 0.52); const sag = Math.max(0, NECK * 0.98 - l) * 0.75; n2.y += sag * (roar > 0.3 ? -0.2 : 0.8) + 0.02; const s1 = V().subVectors(n2, pt.neck), s2 = V().subVectors(hp, n2), l1 = s1.length(), l2 = s2.length(); const side = tv.copy(X1).applyQuaternion(Qc).clone();
      this.put('neck', pt.neck, s1.normalize(), side).scale.set(1, 1, 1); this.put('neck2', n2, s2.normalize(), side); this.stretch('neck', l1 / (0.2418 * K)); this.stretch('neck2', l2 / (0.2283 * K)); }
    { const b = this.bones[IX.head]; b.position.copy(hp); b.quaternion.copy(Qf); // its jaw: a hand's breadth when it breathes, right down on its chest when it screams
      let want = this.bite < 0 ? 1.15 : this.bite > 0 ? 0.05 : Math.max(roar * 1.1, reach * 0.8, rip * 0.7, O.scream * dn * 1.2, this.jaw * 0.8, (this.voice || 0) * 0.55, this.mode === 'chase' ? 0.34 + 0.12 * Math.sin(ph) : 0.20 + br * 0.05); const jw = k.jaw = fresh ? want : damp(k.jaw, want, want > k.jaw ? 26 : 9, dt);
      const jb = this.bones[IX.jaw]; jb.quaternion.copy(Qf).multiply(q1.setFromAxisAngle(X1, jw * 0.80)).multiply(q1.setFromAxisAngle(Z1, 0.045 + jw * 0.13)).multiply(q1.setFromAxisAngle(Y1, -0.03 - jw * 0.09)); // (one side of it's out of its socket: it never comes down straight)
      jb.position.copy(tv.fromArray(BONES[IX.jaw][1]).sub(tv2.fromArray(J.head)).add(tv3.set((0.003 + jw * 0.012) * K, -jw * 0.030 * K, jw * 0.010 * K))).applyQuaternion(Qf).add(hp); }
    toW(hp, this.head); toW(tv.copy(FACE).applyQuaternion(Qf).add(hp), this.faceP);

    // ---- legs
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', L = this.limbs['foot' + n], hip = at(Qh, 'hips', 'hip' + n, g('hip' + n)).add(pt.hips), mx = (L_TH + L_SI) * 0.99, an = V(); let p = L.p; ankle(L, L.pos, p, an);
      if (L.down) for (let i = 0; i < 9 && an.distanceTo(hip) > mx && p > -1.0; i++) ankle(L, L.pos, p -= 0.1, an); // (further back than it reaches flat: up on its toes)
      const kn = g('kn' + n), en = g('an' + n), ya = L.yaw - yaw; this.ik(hip, an, L_TH, L_SI, V(lerp(s * 0.28 + Math.sin(ya) * 0.5, s * 0.95, dn), lerp(0.1, 0.3, dn), lerp(1, 0.45, dn)), kn, en); const side = V(1, 0, -s * 0.25);
      if (near) { const a = toW(kn, V()), c = toW(en, V()).add(a).multiplyScalar(0.5), m = V().copy(c), h = toW(hip, V()).add(a).multiplyScalar(0.5), q = V().copy(h); let w = shove(c, 0.1, true); if (w) a.add(c.sub(m).multiplyScalar(1.6)); if (shove(h, 0.13, true) > 0) { a.add(h.sub(q).multiplyScalar(1.6)); w = 1; } if (shove(a, 0.12, true) + w > 0.003) toL(a, kn); }
      this.put('th' + n, hip, V().subVectors(kn, hip).normalize(), side); this.put('si' + n, kn, V().subVectors(en, kn).normalize(), side); this.stretch('th' + n, kn.distanceTo(hip) / L_TH); this.stretch('si' + n, en.distanceTo(kn) / L_SI);
      { const b = this.bones[IX['ft' + n]]; b.position.copy(en); b.quaternion.setFromAxisAngle(Y1, ya).multiply(q1.setFromAxisAngle(X1, -p)); }
    }
    // ---- arms
    for (const a of this.arms) {
      const n = a.n, s = a.s, L = this.limbs['fist' + n], mine = cs === s, shr = tv3.set(s * roar * 0.02, roar * 0.05 - rip * 0.02, (reach + rip) * 0.07 + push * (s < 0 ? 0.1 : 0)).add(a.give || (a.give = V())).clone(), sh = at(Qc, 'chest', 'sh' + n, g('sh' + n)).add(pt.chest).add(shr); let w = a.want || (a.want = V()), hd = V(0, -1, 0.1), cl = 0.45, snap = 9, pole = V(s * 0.75, 0.05, -0.8);
      const two = (v) => (s > 0 ? v : Math.pow(v, 2.2)); // (one of them always gets there first)
      if (a.mode === 'ik') {
        // hands on somebody, or flat to something: exactly there
        toL(a.target, w); hd.subVectors(w, a.elbow ? toL(a.elbow, V()) : sh).normalize(); w.addScaledVector(hd, -0.17 * K); cl = lerp(0.1, 0.75, a.grip); snap = 30; if (a.elbow) pole.subVectors(toL(a.elbow, V()), sh); else pole.set(s, -0.2, -0.1);
      } else {
        const sw = Math.cos(ph - 0.45) * s * walk * 0.17; // (against the legs, and a little behind them: they're heavy)
        w.set(sh.x * 0.55 + s * 0.40 * (1 - sq * 0.6), sh.y - 1.17 * K + Math.sin(t * 0.8 + s) * 0.012, sh.z + 0.10 + sw + sn * 0.12); w.y = Math.max(w.y, 0.36); if (mo && mo.brain && mo.brain.where === 'stair') { const q = toW(w, V()); w.y = Math.max(w.y, this.ground(q.x, R.position.y, q.z) - R.position.y + 0.48); } // (and up off the steps)
        if (sn > 0.02 && s < 0) { w.lerp(tv.set(s * 0.34, 0.40, 0.62), sn); hd.set(0, -1, 0.05); cl = lerp(cl, 0.95, sn); }             // leant on a fist, its face down
        if (run > 0.02 && running && L.pos) { const f = toL(L.pos, tv2).clone(), air = L.down ? 0 : Math.sin(Math.PI * L.u); f.addScaledVector(a.hd, -FIST); f.y += air * 0.10; f.z -= air * 0.05; w.copy(f); hd.set(0, -1, L.down ? 0.12 : -0.35 * air); cl = 1; snap = lerp(24, 600, run * run); pole.set(s * 0.9, 0.25, -0.55); }
        if (roar > 0.02) { w.lerp(tv.set(s * lerp(0.98, 0.62, sq), sh.y - 0.42 + (Math.random() - 0.5) * 0.03, 0.52 + (s > 0 ? 0.05 : -0.04)), two(roar)); hd.lerp(tv.set(s * 0.35, 0.55, 0.65), two(roar)); cl = lerp(cl, 0.12, two(roar)); snap = 16; pole.set(s * 0.6, -0.6, -0.5); }
        if (push > 0.02 && s < 0) { w.lerp(tv.set(s * 0.44, 1.35, 0.78), push); hd.lerp(tv.set(0, 0.9, 0.5), push); cl = lerp(cl, 0.05, push); snap = 26; }
        if (rip > 0.02) { const p = ss(0.75, 1, rip); w.lerp(tv.set(s * lerp(0.20, 0.55, p), lerp(1.45, 1.3, p) + (s > 0 ? 0.07 : -0.08), lerp(0.72, 0.60, p)), two(rip)); hd.lerp(tv.set(0, 0.35, 0.9), rip); cl = lerp(0.2, 0.7, rip); snap = 24; }
        if (dn > 0.02) { // one hand flat on the floor by the opening, taking its weight; the other the same, or in through it
          w.lerp(tv.set(s * 0.56 * K, 0.30, Math.min(O.w, 1) - 0.30), dn); hd.lerp(tv.set(s * 0.1, -0.75, 0.65), dn); cl = lerp(cl, 0.12, dn); pole.set(s * 0.9, 0.5, -0.35);
          w.z = lerp(w.z, O.w - 0.30, dn * dn); // (it stays where it was put, however the rest of it leans)
          if (mine) { // (each part a little behind the one above it)
            const sd = O.side || 1; w.set(s * CL('x') - s * (1 - sd) * 0.03 * CL('zf'), CL('y'), O.w + CL('z') + CL('zf') * O.arm); hd.set(s * CL('hx') * sd, CL('hy'), CL('hz')); cl = CL('cl'); snap = 60; pole.set(s * CL('px'), CL('py'), -0.15);
            // (dragged over concrete it catches, and lets go)
            if (cu > 0.55 && cu < 0.82) { const f = Math.sin(cu * 62) * ss(0.55, 0.6, cu) * (1 - ss(0.78, 0.82, cu)); w.z += f * 0.012; w.y += Math.abs(f) * 0.008; }
          }
        }
        if (reach > 0.02) { const e = two(reach); w.lerp(tv.set(s * 0.30, s > 0 ? 1.34 : 1.22, s > 0 ? 1.0 : 0.90), e); hd.lerp(tv.set(-s * 0.1, 0.15, 1), e * e); cl = lerp(cl, 0.1, e * e * e); snap = 26; pole.set(s * 0.9, -0.1, -0.2); }
      }
      // nothing of an arm moves all at once: the shoulder goes with where the hand's being sent, and ahead of it; the hand trails behind its wrist
      { const wv = a.wv || (a.wv = V()), pw = a.pw || (a.pw = V().copy(a.wr)); if (fresh || dt <= 0) { wv.set(0, 0, 0); } else wv.lerp(tv.subVectors(a.wr, pw).multiplyScalar(1 / dt).clampLength(0, 9), 1 - Math.exp(-22 * dt)); pw.copy(a.wr);
        if (a.mode === 'ik') a.give.multiplyScalar(Math.exp(-14 * dt)); else { const gv = mine ? tv.set(0, CL('sy', cu + 0.03), CL('sz', cu + 0.03)) : tv.subVectors(w, a.wr).multiplyScalar(0.22 * (1 - run)).clampLength(0, 0.09); a.give.lerp(gv, fresh ? 1 : 1 - Math.exp(-(mine ? 40 : 16) * dt)); if (!running) hd.normalize().addScaledVector(wv, mine ? -0.035 : -0.085); } }
      if (fresh) a.wr.copy(w); else a.wr.lerp(w, 1 - Math.exp(-snap * dt)); a.hd.lerp(hd.normalize(), fresh ? 1 : 1 - Math.exp(-(mine ? 34 : Math.min(snap, 18)) * dt)).normalize(); a.cl = fresh ? cl : damp(a.cl, cl, 14, dt);
      if (S && !near && a.mode !== 'ik') this.keep(S, pt.chest, a.wr, 0.12, toW);
      if (dn > 0.5) { const m = 0.34 + Math.max(0, O.w - 0.18 - a.wr.z) * 1.6; a.wr.x = clamp(a.wr.x, -m, m); } // (through the opening, not through its frame)
      const el = g('el' + n), wr = g('wr' + n); this.ik(sh, a.wr, L_UP, L_FO, pole.normalize(), el, wr); let hdn = a.hd; if (near && a.mode !== 'ik') { hdn = this.fit(sh, el, wr, a, toW, toL); a.wr.copy(wr); } else if (S && a.mode !== 'ik') { const e0 = V().copy(el); this.keep(S, pt.chest, el, 0.1, toW); if (e0.distanceTo(el) > 0.01) { wr.copy(a.wr); } }
      if (mine && el.z > O.w - 0.28) { const m = lerp(0.62, 0.41, ss(O.w - 0.28, O.w - 0.12, el.z)); if (el.x * s > m) { el.x = s * m; wr.copy(a.wr); } el.y = Math.min(el.y, 0.98); }
      // (never through its own head: out past it, on that arm's own side)
      if (a.mode !== 'ik' && !caught) { const hb = this.bones[IX.head], hq = hb.quaternion, h0 = V(0, -0.03 * K, -0.02 * K).applyQuaternion(hq).add(hp), h1 = V(0, -0.07 * K, 0.11 * K).applyQuaternion(hq); for (let n = 0; n < 2; n++) { const q = nearest(el, V().subVectors(wr, el), h0, h1), m = 0.205 * K; if (q.d >= m) break; const k = (m - q.d) + 0.004; q.n.x = Math.abs(q.n.x) * s + s * 0.5; q.n.normalize(); el.addScaledVector(q.n, k * lerp(1, 0.4, q.s)); wr.addScaledVector(q.n, k * lerp(0.4, 1, q.s)); a.wr.copy(wr); } }
      const ud = V().subVectors(el, sh), fd = V().subVectors(wr, el), lu = ud.length(), lf = fd.length(); ud.normalize(); fd.normalize(); const side = V().crossVectors(ud, fd); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); if (side.x < 0) side.negate();
      this.put('up' + n, sh, ud, side); this.put('fo' + n, el, fd, side); this.stretch('up' + n, lu / L_UP); this.stretch('fo' + n, lf / L_FO);
      // the palm faces in, or to whatever it's holding
      const hs = a.mode === 'ik' || reach > 0.4 || push > 0.4 ? V(s * 0.45, 0.15, -0.9) : roar > 0.4 ? V(s * 0.2, 0.3, -1) : X1.clone(); const hb = this.put('ha' + n, wr, hdn, hs);
      const C = a.cl, ax = V(0, 0, s);
      const fc = a.fc || (a.fc = [a.cl, a.cl, a.cl, a.cl]);
      for (let i = 0; i < 4; i++) { fc[i] = fresh ? a.cl : damp(fc[i], a.cl, mine ? 30 - i * 5 : 22 - i * 3, dt); const C = fc[i], A = this.bones[IX[`f${i}a${n}`]], Bn = this.bones[IX[`f${i}b${n}`]], j = BONES[IX[`f${i}a${n}`]][1], j2 = BONES[IX[`f${i}b${n}`]][1], fan = (1.5 - i) * 0.13 * (1 - C); A.position.copy(tv.fromArray(j).sub(tv2.fromArray(J['wr' + n]))).applyQuaternion(hb.quaternion).add(wr); A.quaternion.copy(hb.quaternion).multiply(q1.setFromAxisAngle(ax, -C * 1.55 + 0.12)).multiply(q2.setFromAxisAngle(X1, -fan)); Bn.position.copy(tv.fromArray(j2).sub(tv2.fromArray(j))).applyQuaternion(A.quaternion).add(A.position); Bn.quaternion.copy(A.quaternion).multiply(q1.setFromAxisAngle(ax, -C * 1.6 - 0.12)); }
      { const A = this.bones[IX['ta' + n]], Bn = this.bones[IX['tb' + n]], j = BONES[IX['ta' + n]][1], j2 = BONES[IX['tb' + n]][1]; A.position.copy(tv.fromArray(j).sub(tv2.fromArray(J['wr' + n]))).applyQuaternion(hb.quaternion).add(wr); A.quaternion.copy(hb.quaternion).multiply(q1.setFromAxisAngle(ax, -C * 0.7)).multiply(q2.setFromAxisAngle(X1, C * 0.5)); Bn.position.copy(tv.fromArray(j2).sub(tv2.fromArray(j))).applyQuaternion(A.quaternion).add(A.position); Bn.quaternion.copy(A.quaternion).multiply(q1.setFromAxisAngle(ax, -C * 0.8)); }
    }
    this.swing(dt, fresh); this.mesh.updateMatrixWorld(true); this.fresh = false;
  }
  stretch(n, k) { // a bone a little longer or shorter than it is, along itself (the neck, or an elbow drawn in from a wall)
    const b = this.bones[IX[n]], d = this.dirs[IX[n]], s = clamp(k, 0.6, 1.5); b.scale.set(lerp(1, s, d.x * d.x), lerp(1, s, d.y * d.y), lerp(1, s, d.z * d.z));
  }
  // p (in its own frame) where a hand or an elbow wants to be, from inside it at c: brought back to this side of a wall
  keep(S, c, p, m, toW) {
    const a = toW(c, V()), b = toW(p, V()), d = V().subVectors(b, a), l = d.length(); if (l < 1e-3) return; d.multiplyScalar(1 / l);
    const h = S.grid.raycast(a.x, a.y - S.fy, a.z, d.x, d.y, d.z, l + m); if (h && h.t < l + m) p.lerpVectors(c, p, clamp((h.t - m) / l, 0.05, 1));
  }
  // an arm in the room there is for it: shoulder, elbow, wrist and fingertips, each out of whatever it would be in, and all of it as long as it
  // was. Which way the hand ends up pointing
  fit(sh, el, wr, a, toW, toL) {
    const A = toW(sh, V()); if (solidAt(A.x, A.y, A.z)) return a.hd; const lt = lerp(0.40, 0.25, a.cl), B = toW(el, V()), C = toW(wr, V()), T = toW(V().copy(a.hd).multiplyScalar(lt).add(wr), V()), M = V(), d = V(); let any = false;
    const len = (p, q, l) => { d.subVectors(q, p); const n = d.length(); if (n > 1e-4) q.copy(p).addScaledVector(d, l / n); }, mid = (p, q, r, k) => { M.addVectors(p, q).multiplyScalar(0.5); d.copy(M); const m = shove(M, r); if (m > 0) { M.sub(d); q.addScaledVector(M, 1.5); if (k) p.addScaledVector(M, k); } return m; };
    for (let n = 0; n < 5; n++) {
      let m = clip(A, B, 0.10) ? 1 : 0; m += shove(B, 0.11) + mid(A, B, 0.10, 0); len(A, B, L_UP); m += clip(B, C, 0.09) ? 1 : 0; m += shove(C, 0.125) + mid(B, C, 0.10, 0.5); len(B, C, L_FO); m += clip(C, T, 0.07) ? 1 : 0; m += shove(T, 0.13) + mid(C, T, 0.13, 0.3); len(C, T, lt); if (m < 0.003) break; any = true;
    }
    if (!any) return a.hd; clip(A, B, 0.06, 0.4); clip(B, C, 0.06, 0.4); toL(B, el); toL(C, wr); const o = a.hn || (a.hn = V()); toL(T, o).sub(wr).normalize(); return o;
  }
  // what the badges hang against: its arms, its jaw and the front of it, as posts between its bones (in its own frame)
  solids() {
    const B = this.bones, o = this.sol || (this.sol = []), add = (i, a, b, r) => { const q = o[i] || (o[i] = { a: V(), b: V(), r: 0 }); q.a.copy(a); q.b.copy(b); q.r = r; }; let i = 0;
    for (const n of ['L', 'R']) { const u = B[IX['up' + n]].position, f = B[IX['fo' + n]].position, h = B[IX['ha' + n]].position; add(i++, u, f, 0.085 * K); add(i++, f, h, 0.065 * K); add(i++, h, tv3.copy(B[IX['f1a' + n]].position), 0.055 * K); }
    const q = B[IX.head].quaternion, c = B[IX.head].position, j = B[IX.jaw]; add(i++, V(0, 0.02 * K, 0).applyQuaternion(q).add(c), V(0, -0.02 * K, 0.10 * K).applyQuaternion(q).add(c), 0.125 * K); add(i++, V(0, -0.04 * K, 0).applyQuaternion(j.quaternion).add(j.position), V(0, -0.125 * K, 0.085 * K).applyQuaternion(j.quaternion).add(j.position), 0.06 * K);
    return o;
  }
  // the badges: each bunch a weight on a cord, dragged about by the neck it hangs from
  swing(dt, fresh) {
    const h = Math.min(dt, 0.033), nq = this.bones[IX.neck].quaternion, sol = this.solids(); q2.copy(nq).invert(); let knock = 0; this.root.updateMatrixWorld();
    for (const b of this.bunch) {
      b.g.position.z = b.z0 - this.k.den * 0.18 * K; // (down on its hands they've slid back along its neck, out from under its jaw)
      const p = V().copy(b.g.position).applyQuaternion(nq).add(this.bones[IX.neck].position).applyMatrix4(this.root.matrixWorld); if (fresh || !b.ok || p.distanceTo(b.p) > 1) { b.p.copy(p); b.v.set(0, 0, 0); b.x = b.z = b.vx = b.vz = 0; b.ok = true; }
      if (h > 0) { const v = V().subVectors(p, b.p).multiplyScalar(1 / h), ac = V().subVectors(v, b.v).multiplyScalar(1 / h).clampLength(0, 60); b.v.lerp(v, 0.5); b.p.copy(p); const w = 9.8 / b.len; const was = b.vx * b.vx + b.vz * b.vz; b.vx += (-w * Math.sin(b.x) - ac.x / b.len * 0.35 - b.vx * 1.9) * h; b.vz += (-w * Math.sin(b.z) - ac.z / b.len * 0.35 - b.vz * 1.9) * h; b.x = clamp(b.x + b.vx * h, -1.1, 1.1); b.z = clamp(b.z + b.vz * h, -1.1, 1.1); knock = Math.max(knock, Math.abs(b.vx * b.vx + b.vz * b.vz - was)); }
      const yaw = this.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), dx = Math.sin(b.x), dz = Math.sin(b.z), d = V(c * dx - s * dz, -1, s * dx + c * dz); d.z = Math.max(d.z, -0.35); d.normalize();
      // pushed aside by whatever of it comes through there, and hanging against that until it's gone
      const o = V().copy(b.g.position).applyQuaternion(nq).add(this.bones[IX.neck].position), x0 = d.x, z0 = d.z, L = b.len + 0.08 * K;
      for (let n = 0; n < 3; n++) for (const q of sol) { const e = V().copy(d).multiplyScalar(L), h = nearest(o, e, q.a, V().subVectors(q.b, q.a)), m = q.r + 0.03, l = h.d; if (l >= m || h.s < 0.3) continue; const k = (m - l) / (h.s * L); h.n.y = 0; if (h.n.lengthSq() < 1e-4) h.n.set(d.x < 0 ? -1 : 1, 0, 0); h.n.normalize(); d.addScaledVector(h.n, k); const f = Math.hypot(d.x, d.z), mx = -d.y * 1.1; if (f > mx) { d.x *= mx / f; d.z *= mx / f; } d.normalize(); }
      if (Math.abs(d.x - x0) + Math.abs(d.z - z0) > 1e-3) { const ex = d.x / -d.y, ez = d.z / -d.y, X = clamp(c * ex + s * ez, -0.95, 0.95), Z = clamp(-s * ex + c * ez, -0.95, 0.95), nx = Math.asin(X), nz = Math.asin(Z); if (h > 0) { b.vx = clamp((nx - b.x) * 0.25 / h, -5, 5); b.vz = clamp((nz - b.z) * 0.25 / h, -5, 5); } b.x = nx; b.z = nz; knock = Math.max(knock, 0.3); }
      if (!b.d) b.d = V().copy(d); b.d.copy(d); b.o = o; d.applyQuaternion(q2); b.g.quaternion.setFromUnitVectors(tv2.set(0, -1, 0), d);
    }
    this.badT = (this.badT || 0) - dt; if (knock > 0.25 && this.badT <= 0 && !fresh && !this.quiet) { const mo = G.monster; if (mo && mo.active) { this.badT = 0.11; const p = this.bunch[1].p; emit('mon:badges', { x: p.x, y: p.y - 0.3, z: p.z, k: clamp(knock / 5, 0.08, 1) }); } }
  }
}
