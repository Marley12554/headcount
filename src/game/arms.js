// Your own two arms, out in the world: a shoulder that goes where your body goes, an upper arm, an elbow, a forearm and a hand. They have
// a length, and it never changes: what's further than that is reached by leaning or stepping nearer (lean(), below), or not at all.
// (The hand with the flashlight in it is viewmodel.js's. Whoever uses these shows the other one, so there are never more than two.)
import * as THREE from 'three';
import { buildHand, GRIP, WRIST } from './hands.js';
import { G } from './state.js';
import { ready } from './ready.js';
import { clamp, lerp } from '../util.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), SC = 1.06;
export const UPPER = 0.3, FORE = 0.265, REACH = (UPPER + FORE) * 0.975; // shoulder to elbow, elbow to wrist, and both of them all but straight

// ---------------- the sleeve: one tube from the cuff over the elbow to the shoulder, laid along the arm afresh every frame ----------------
const RINGS = 58, ROUND = 26, N = (RINGS + 1) * (ROUND + 1);
function sleeveGeo() {
  const g = new THREE.BufferGeometry(), I = [], C = new Float32Array(N * 3);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) { const p = i * (ROUND + 1) + j, q = p + ROUND + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= ROUND; j++) { const c = i === 0 ? 0.15 : 0.6 + 0.4 * clamp(fold(i, j), -1, 1); C.fill(c, (i * (ROUND + 1) + j) * 3, (i * (ROUND + 1) + j) * 3 + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); return g;
}
// folds run across the sleeve, each fading out part of the way round: more of them by the hand and at the elbow
function fold(i, j) { const q = j / ROUND * Math.PI * 2, x = i * 0.95; if (i === 1) return 0.25; return (Math.sin(x * 2.35 + Math.sin(q + 0.6) * 1.7) * 0.6 + Math.sin(x * 1.3 - Math.sin(q * 2 + 1) * 1.2) * 0.5) * (0.55 + 0.45 * Math.sin(q + x * 0.35)); }
const P0 = new V3(), P1 = new V3(), P2 = new V3(), P3 = new V3(), _a = new V3(), _b = new V3(), _c = new V3(), _t = new V3(), _u = new V3(), _v = new V3(), _q = new THREE.Quaternion(), _w = new V3(), _w2 = new V3();
const line = Array.from({ length: RINGS + 1 }, () => new V3()), ELB0 = 32, ELB1 = 42;
function bez(a, b, c, d, t, out) { const u = 1 - t; return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t); }
function laySleeve(geo, wrist, cuff, elbow, shoulder) {
  // wrist to just short of the elbow, leaving the hand the way the hand points; round the elbow; and up to the shoulder
  const fl = wrist.distanceTo(elbow), ul = elbow.distanceTo(shoulder), r = 0.075;
  P0.copy(wrist).addScaledVector(cuff, 0.046 * SC); P1.copy(wrist).addScaledVector(cuff, 0.125); _a.lerpVectors(elbow, wrist, r / fl); _b.lerpVectors(elbow, shoulder, r / ul); P2.lerpVectors(elbow, wrist, (r + 0.07) / fl);
  for (let i = 0; i <= ELB0; i++) bez(P0, P1, P2, _a, Math.pow(i / ELB0, 1.1), line[i]);
  for (let i = ELB0 + 1; i < ELB1; i++) { const t = (i - ELB0) / (ELB1 - ELB0), u = 1 - t; line[i].set(0, 0, 0).addScaledVector(_a, u * u).addScaledVector(elbow, 2 * u * t).addScaledVector(_b, t * t); }
  for (let i = ELB1; i <= RINGS; i++) line[i].lerpVectors(_b, shoulder, (i - ELB1) / (RINGS - ELB1) * 1.12);
  const P = geo.attributes.position.array; let o = 0; _t.subVectors(line[1], line[0]).normalize(); _u.set(0, 1, 0).addScaledVector(_t, -_t.y); if (_u.lengthSq() < 0.01) _u.set(1, 0, 0).addScaledVector(_t, -_t.x); _u.normalize();
  for (let i = 0; i <= RINGS; i++) {
    _c.subVectors(line[Math.min(RINGS, i + 1)], line[Math.max(0, i - 1)]).normalize(); _q.setFromUnitVectors(_t, _c); _u.applyQuaternion(_q).addScaledVector(_c, -_u.dot(_c)).normalize(); _t.copy(_c); _v.crossVectors(_t, _u);
    const k = i / RINGS, base = i === 0 ? 0.0275 : i < ELB1 ? lerp(0.0335, 0.05, clamp(i / ELB0, 0, 1) ** 0.8) : lerp(0.05, 0.062, (i - ELB1) / (RINGS - ELB1)), full = 0.0014 + 0.0024 * Math.max(Math.exp(-k * 7), Math.exp(-(((i - 37) / 5) ** 2)));
    for (let j = 0; j <= ROUND; j++) { const q = j / ROUND * Math.PI * 2, R = base * SC + (i === 0 ? 0 : fold(i, j) * full) + (i === 1 || i === 2 ? 0.0012 : 0), c = Math.cos(q) * R, s = Math.sin(q) * R * 0.95; P[o++] = line[i].x + _u.x * c + _v.x * s; P[o++] = line[i].y + _u.y * c + _v.y * s; P[o++] = line[i].z + _u.z * c + _v.z * s; }
  }
  geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
}

// ---------------- an arm ----------------
// side: 1 right, -1 left. what: how the hand is: 'hook' (closed round a bar or an edge) or 'flat'
function make(side) {
  const g = new THREE.Group(), hand = new THREE.Group(), o = { g, hand, side, k: 0, elbow: new V3(), shoulder: new V3(), wrist: new V3(), miss: 0 }; g.add(hand); let cloth = null;
  for (const how of ['hook', 'flat']) { const h = buildHand(GRIP[how]), [skin, sleeve] = h.children; h.remove(sleeve); cloth = sleeve.material; h.scale.set(side * SC, SC, SC); hand.add(h); o[how] = h; void skin; }
  o.sleeve = new THREE.Mesh(sleeveGeo(), cloth); o.sleeve.frustumCulled = false; g.add(o.sleeve); g.visible = false;
  g.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.material = own(m.material); } }); return o;
}
// (their own copies of the glove's and the jacket's stuff: right beside the lamp the beam would bleach them white, so they take less of it the
// brighter it is, as your eyes would have it)
const mine = new Map(); function own(m) { if (!mine.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData.base = m.color.clone(); mine.set(m, c); } return mine.get(m); }
function lit() { const F = G.flashlight, k = lerp(1, 0.3, clamp((F && F.level) || 0, 0, 1)); for (const c of mine.values()) c.color.copy(c.userData.base).multiplyScalar(k); }

let A = null; export const arms = () => A || (A = { '1': make(1), '-1': make(-1) });
ready(() => { const a = arms(); for (const k in a) { a[k].hook.visible = a[k].flat.visible = true; laySleeve(a[k].sleeve.geometry, new V3(0, 0, 0), new V3(0, 0, 1), new V3(0, 0, 0.26), new V3(0, 0.1, 0.5)); } return [a[1].g, a[-1].g]; });
export function stow() { if (A) for (const k in A) A[k].g.visible = false; }

// where your shoulder is, for where your head is: pose { x, y, z, yaw, bend (0 upright, 1 bent right over, on your way under something) }
export function shoulderOf(pose, side, out) {
  const b = pose.bend || 0, c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), r = side * 0.19, f = -0.02 - 0.2 * b;
  return out.set(pose.x + c * r - s * f, pose.y - 0.24 + 0.13 * b, pose.z - s * r - c * f);
}
// two lengths of arm between a shoulder and a wrist: where the elbow is, hanging down and a little out
function bendElbow(S, W, pose, side, out) {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw); _w.subVectors(W, S); const d = clamp(_w.length(), 0.04, UPPER + FORE - 1e-3); _w.normalize();
  const x = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UPPER * UPPER - x * x));
  _w2.set(c * side * 0.55 + s * 0.3, -1, -s * side * 0.55 + c * 0.3).addScaledVector(_w, -_w2.dot(_w)).normalize(); // (out to the side, down, and a bit behind)
  return out.copy(S).addScaledVector(_w, x).addScaledVector(_w2, h);
}
const _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3(), _l = new V3();
const basis = (q) => q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
// the wrist, for a hand put at p, turned q
const wristOf = (how, side, p, q, out) => out.copy(WRIST[how].at).multiplyScalar(SC).setX(WRIST[how].at.x * SC * side).applyQuaternion(q).add(p);
const cuffOf = (how, side, q, out) => out.copy(WRIST[how].dir).setX(WRIST[how].dir.x * side).applyQuaternion(q);

// a hold { how, p (where), n (flat: out of the face), ahead (flat: the way the fingers point) } for an arm from S: how the hand sits on it, and its wrist
const _e = new V3(), _wr = new V3();
function settle(hold, side, S, pose, P, Q) {
  P.copy(hold.p);
  if (hold.how === 'flat') { _y.copy(hold.n); _z.copy(hold.ahead).negate(); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z); P.addScaledVector(hold.n, 0.022); basis(Q); return wristOf('flat', side, P, Q, _wr); }
  // closed round something upright, the wrist in line with the forearm as near as it can be
  _e.copy(S); for (let i = 0; i < 3; i++) { _y.subVectors(_e, P).normalize(); _y.y = clamp(_y.y, -0.45, 0.45); _y.normalize(); _z.copy(UP).negate(); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z); basis(Q); wristOf('hook', side, P, Q, _wr); bendElbow(S, _wr, pose, side, _e); }
  return _wr;
}
const _S = new V3(), _hp = new V3(), _hq = new THREE.Quaternion(), _rp = new V3(), _rq = new THREE.Quaternion(), _cu = new V3();
// how far you have to lean to get a hand on something, k of the way there: added to pose. (soft where it starts, so nothing jerks)
export function lean(pose, side, hold, k) {
  let went = 0;
  for (let i = 0; i < 3; i++) {
    shoulderOf(pose, side, _S); const w = settle(hold, side, _S, pose, _hp, _hq); _l.subVectors(w, _S); const d = _l.length(), q = d - REACH + 0.02, x = (q + Math.sqrt(q * q + 0.0009)) / 2 * k; if (x < 1e-4) break;
    const go = Math.min(x, 0.5 - went); went += go; _l.divideScalar(d); pose.x += _l.x * go; pose.z += _l.z * go; pose.y += _l.y * go * 0.8;
  }
  return went;
}
// draw the arm with its hand k of the way from hanging by your side to the hold
export function show(side, hold, k, pose, floor) {
  const o = arms()[side], c = Math.cos(pose.yaw), s = Math.sin(pose.yaw); o.g.visible = true; if (o.g.parent !== floor.group) floor.group.add(o.g); o.g.position.y = -floor.y; lit();
  o.hook.visible = hold.how === 'hook'; o.flat.visible = hold.how === 'flat';
  shoulderOf(pose, side, _S); settle(hold, side, _S, pose, _hp, _hq);
  // hanging, a bit bent, out of the picture
  const b = pose.bend || 0, f = 0.14, r = side * 0.25; _rp.set(pose.x + c * r - s * f, pose.y - 0.66 + 0.25 * b, pose.z - s * r - c * f);
  _x.set(c, 0, -s); if (hold.how === 'flat') { _z.set(s * 0.45, 0.9, c * 0.45).normalize(); _y.crossVectors(_z, _x); } else { _y.set(s * 0.45, 0.9, c * 0.45).normalize(); _z.crossVectors(_x, _y); } basis(_rq);
  // (it comes up and over, not along a ruler)
  const P = o.hand.position.lerpVectors(_rp, _hp, k).addScaledVector(UP, Math.sin(k * Math.PI) * 0.05), Q = o.hand.quaternion.slerpQuaternions(_rq, _hq, k); wristOf(hold.how, side, P, Q, o.wrist);
  // (never longer than it is: the hand comes short instead)
  const d = o.wrist.distanceTo(_S), most = (UPPER + FORE) * 0.995; o.miss = Math.max(0, d - most); if (o.miss) { _l.subVectors(_S, o.wrist).multiplyScalar(o.miss / d); P.add(_l); o.wrist.add(_l); }
  bendElbow(_S, o.wrist, pose, side, o.elbow); o.shoulder.copy(_S); o.k = k; cuffOf(hold.how, side, Q, _cu);
  // (a wrist only bends so far: past that the sleeve leads off it the way the arm goes)
  laySleeve(o.sleeve.geometry, o.wrist, _cu, o.elbow, _S); o.g.updateMatrixWorld(true);
}
export function hideArm(side) { if (A) A[side].g.visible = false; }
