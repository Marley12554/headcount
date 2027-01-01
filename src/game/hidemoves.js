// Getting into a hiding place and out of it, the way a body does it: what your head does and what your hands are on, second by
// second. hiding.js says when, and what it means; this only moves. Everything is worked out from the place itself (where you stand,
// where you end up, where its door's handle is), so it fits one wherever it stands.
// A move: { dur, at(t) -> { x, y, z, yaw, pitch, roll, k (its door) }, hands(t, cam), sounds: [[t, what]], dark (when your light goes out) }
import * as THREE from 'three';
import { G } from './state.js';
import { buildHand, GRIP } from './hands.js';
import { ready } from './ready.js';
import { clamp, lerp, smooth, angDiff } from '../util.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
// a value through its keys [[t, v], ...]: smooth, and never past a key that isn't there (Fritsch and Carlson)
function track(K) {
  K = K.filter((k, i) => !i || k[0] > K[i - 1][0] + 1e-4); const n = K.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 3 * (K[i + 1][0] - K[i - 1][0]) / ((2 * K[i + 1][0] - K[i][0] - K[i - 1][0]) / d[i - 1] + (K[i + 1][0] + K[i][0] - 2 * K[i - 1][0]) / d[i]));
  return (t) => {
    if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (t > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, a = u * u, b = a * u; return (2 * b - 3 * a + 1) * K[i][1] + (b - 2 * a + u) * h * m[i] + (3 * a - 2 * b) * K[i + 1][1] + (b - a) * h * m[i + 1];
  };
}
// a knock: your head jerks and rings for a moment. [t, how hard]
const knocks = (L) => (t) => { let q = 0; for (const [t0, a] of L) if (t > t0) q += a * Math.exp(-(t - t0) * 15) * Math.sin((t - t0) * 46); return q; };
const jig = (a) => 1 + (Math.random() - 0.5) * 2 * a;

// ---------------- your hands, out in the world ----------------
let R = null, L = null; const _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3(), _p = new V3(), _s = new V3(), _q = new THREE.Quaternion();
function make(side) {
  const g = new THREE.Group(), o = { g, side, hook: buildHand(GRIP.hook), flat: buildHand(GRIP.flat) }; for (const k of ['hook', 'flat']) { o[k].scale.set(side * 1.1, 1.1, 1.1); g.add(o[k]); }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }); g.visible = false; g.matrixAutoUpdate = true; return o;
}
export function stow() { for (const h of [R, L]) if (h) h.g.visible = false; }
export function warmMoves() { if (!R) { R = make(1); L = make(-1); } return [R.g, L.g]; }
ready(warmMoves);
// shoulder: under and beside your eyes
const shoulder = (cam, side, out) => out.set(side * 0.19, -0.3, 0.06).applyQuaternion(cam.quaternion).add(cam.position);
// closed round an upright bar at p, the arm coming from the shoulder
function holdAt(p, cam, side, pos, q) {
  shoulder(cam, side, _s).sub(p).normalize(); _y.copy(_s); _y.y *= 0.55; _y.normalize(); _z.copy(UP).negate(); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
  pos.copy(p); q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
// flat on a face at p: n is out of the face, ahead the way the fingers point
function layAt(p, n, ahead, pos, q) { _y.copy(n); _z.copy(ahead).negate(); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z); pos.copy(p).addScaledVector(n, 0.024); q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
// what one hand does: grabs { from, on, off, to, how: 'hook' | 'flat', side, put(t, cam, pos, q) }: it reaches between from and on, stays with
// the thing until off, and is back down out of sight by to
const _hp = new V3(), _hq = new THREE.Quaternion(), _rp = new V3(), _rq = new THREE.Quaternion(), _e = new THREE.Euler();
function showHands(grabs, t, cam, floor) {
  warmMoves();
  for (const h of [R, L]) {
    const a = grabs.find((g) => g.side === h.side && t >= g.from && t < g.to); h.g.visible = !!a; if (!a) continue;
    if (h.g.parent !== floor.group) floor.group.add(h.g);
    h.hook.visible = a.how === 'hook'; h.flat.visible = a.how === 'flat';
    a.put(clamp(t, a.on, a.off), cam, _hp, _hq);
    // down by your side, just out of the picture
    _rp.set(a.side * 0.2, -0.46, -0.24).applyQuaternion(cam.quaternion).add(cam.position); _rq.copy(cam.quaternion).multiply(_q.setFromEuler(_e.set(a.how === 'flat' ? -0.5 : -1.1, 0, 0)));
    const k = t < a.on ? smooth(clamp((t - a.from) / (a.on - a.from), 0, 1)) : t > a.off ? 1 - smooth(clamp((t - a.off) / (a.to - a.off), 0, 1)) : 1;
    // (it comes up and over, not along a ruler)
    h.g.position.lerpVectors(_rp, _hp, k).addScaledVector(UP, Math.sin(k * Math.PI) * 0.035); h.g.position.y -= floor.y; h.g.quaternion.slerpQuaternions(_rq, _hq, k); h.g.updateMatrixWorld();
  }
}

// ---------------- the way in, and out ----------------
// a place's own line: from where you stand (0) to where you end up (D), and to the right of it
function lineOf(s) {
  const fx = s.at.x - s.front.x, fz = s.at.z - s.front.z, D = Math.hypot(fx, fz) || 1, ux = fx / D, uz = fz / D, yaw = Math.atan2(-ux, -uz), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return { D, yaw, ux, uz, rx, rz, of: (x, z) => [(x - s.front.x) * ux + (z - s.front.z) * uz, (x - s.front.x) * rx + (z - s.front.z) * rz], to: (a, b) => [s.front.x + ux * a + rx * b, s.front.z + uz * a + rz * b] };
}
const near = (a, b) => b + Math.round((a - b) / (2 * Math.PI)) * 2 * Math.PI; // b, by whole turns nearest a

// pace: 0.82 in a hurry, 1 walking, 1.12 crouched
export function wayIn(s, p, pace) {
  const W = lineOf(s), D = W.D, low = s.kind === 'desk', slip = s.kind === 'boards', [a0, b0] = W.of(p.pos.x, p.pos.z), h0 = p.eye, y0 = near(0, angDiff(W.yaw, p.yaw)), t0 = p.pitch, far = Math.hypot(a0, b0);
  const A = clamp(far / (4.2 / pace), 0.1, 0.42), S = (t) => A + t * pace * jig(0.05), g = s.grips || [], h = g[0];
  // which way you turn round in there: the open hand's way, so your shoulder isn't in the door's
  const hb = h ? W.of(...h.world('out', s.rest).toArray().filter((_, i) => i !== 1))[1] : 0, dir = s.turn || (hb ? -Math.sign(hb) : Math.random() < 0.5 ? 1 : -1);
  let E = angDiff(W.yaw, s.yaw); if (Math.abs(E) > 1.6 && Math.sign(E) !== dir) E += dir * 2 * Math.PI;
  const q = () => jig(0.12), T = {}, end = S(low || slip ? 1.0 : 1.08), e = s.eye;
  if (low) {
    T.a = [[0, a0], [A, Math.max(-0.04, Math.min(a0, 0.05))], [S(0.2), 0.24 * D], [S(0.33), 0.46 * D], [S(0.42), 0.55 * D], [S(0.58), 0.93 * D], [S(0.72), D + 0.035], [end, D]];
    T.b = [[0, b0], [A, 0], [S(0.3), -0.04 * dir * q()], [S(0.55), 0.05 * dir], [end, 0]];
    T.y = [[0, h0], [A * 0.6, Math.min(h0, 1.42)], [A + 0.02, Math.min(h0, 1.12)], [S(0.15), 0.7], [S(0.27), 0.49], [S(0.4), 0.42], [S(0.55), 0.46], [S(0.72), e - 0.045], [S(0.86), e + 0.012], [end, e]];
    T.yaw = [[0, y0], [A, 0.06 * dir], [S(0.28), -0.08 * dir], [S(0.42), 0.2 * E], [S(0.62), 0.78 * E], [S(0.76), 1.035 * E], [end, E]];
    T.pitch = [[0, t0], [A, -0.72], [S(0.2), -0.5], [S(0.4), -0.42 * q()], [S(0.6), -0.3], [S(0.78), 0.03], [end, 0]];
    T.roll = [[0, 0], [A, 0.02 * dir], [S(0.24), 0.1 * dir * q()], [S(0.46), -0.14 * dir * q()], [S(0.66), -0.05 * dir], [S(0.8), 0.03 * dir], [end, 0]];
    T.k = null;
    const kn = knocks([[S(0.18), 0.012], [S(0.36), 0.016], [S(0.5), 0.012], [S(0.7), 0.026]]);
    // your free hand: on the edge of the top as you go down, then on the floor to turn on
    const topY = s.y + s.top, edge = D - s.open, [ex, ez] = W.to(edge + 0.09, 0.27), [gx, gz] = W.to(edge + 0.12, 0.2), ahead = new V3(W.ux, 0, W.uz), side = new V3(W.ux * 0.9 - W.rx * 0.35, 0, W.uz * 0.9 - W.rz * 0.35);
    const grabs = [
      { side: 1, how: 'flat', from: A * 0.35, on: A + 0.03, off: S(0.2), to: S(0.32), put: (t, cam, P, Q) => layAt(_p.set(ex, topY, ez), UP, ahead, P, Q) },
      { side: 1, how: 'flat', from: S(0.32), on: S(0.4), off: S(0.58), to: S(0.76), put: (t, cam, P, Q) => layAt(_p.set(gx, s.y, gz), UP, side, P, Q) },
    ];
    return done(s, W, T, kn, grabs, end, [[A + 0.02, 'Open'], [S(0.66), 'Shut']], S(0.6));
  }
  const pull = s.rest < 0.6, lookH = h ? -Math.atan2(hb, 0.8) * 0.7 : 0, sit = e < 1.35;
  T.a = [[0, a0], [A, Math.min(a0, 0.02)], ...(pull ? [[S(0.13), -0.09 * q()], [S(0.24), 0.02]] : []), [S(0.36), 0.36 * D], [S(0.44), 0.52 * D], [S(0.58), 0.96 * D], [S(0.68), D + 0.03], [end, D]];
  T.b = [[0, b0], [A, 0.05 * Math.sign(hb || 1)], [S(0.18), 0.09 * Math.sign(hb || 1) * (pull ? 1 : 0)], [S(0.42), 0], [S(0.6), -0.02 * dir], [end, 0]];
  T.y = [[0, h0], [A, Math.min(1.57, h0 + 0.25)], [S(0.16), 1.55], [S(0.32), 1.5], [S(0.4), 1.54], [S(0.5), 1.49], [S(0.6), sit ? 1.44 : 1.55], [S(0.78), e - 0.035], [S(0.92), e + 0.008], [end, e]];
  // (in behind something leaning: down and in against the wall before you're under it)
  if (slip) { T.b = [[0, b0], [A, 0], [S(0.24), -0.2], [S(0.5), -0.17], [end, 0]]; T.y = [[0, h0], [A, Math.min(h0, 1.3)], [S(0.16), 0.98], [S(0.28), 0.8], [S(0.45), 0.72], [S(0.6), 0.77], [S(0.8), e - 0.03], [end, e]]; }
  T.yaw = [[0, y0], [A * 0.85, lookH], [S(0.2), lookH * 0.7], [S(0.36), 0.03 * dir], [S(0.5), 0.24 * E], [S(0.66), 0.8 * E], [S(0.8), 1.04 * E], [end, E]];
  T.pitch = [[0, t0], [A, pull ? -0.4 : -0.1], [S(0.18), -0.3 * (pull ? 1 : 0.4)], [S(0.36), -0.13], [S(0.52), -0.24 * q()], [S(0.74), -0.24], [S(0.96), -0.05], [end, 0]];
  T.roll = [[0, 0], [S(0.1), -0.025 * Math.sign(hb || 1)], [S(0.34), 0.02 * dir], [S(0.52), -0.07 * dir * q()], [S(0.7), -0.03 * dir], [S(0.84), 0.022 * dir], [end, 0]];
  const shutAt = S(0.95), grabIn = S(0.74);
  T.k = slip ? null : pull ? [[A + 0.01, s.rest], [S(0.08), 0.22], [S(0.24), 1.02], [S(0.34), 0.97], [grabIn, 0.97], [S(0.85), 0.55], [shutAt, s.shut || 0], [end, s.shut || 0]] : [[S(0.5), s.rest], [S(0.6), s.rest], [S(0.78), 0.6], [shutAt, s.shut || 0], [end, s.shut || 0]];
  const kn = knocks([[A + 0.02, pull ? 0.008 : 0], [S(0.3), 0.011], [S(0.47), 0.013], [S(0.66), 0.022], [shutAt, slip ? 0 : 0.016]]), grabs = [];
  g.forEach((c, i) => {
    const side = g.length > 1 ? (W.of(...c.world('out', s.rest).toArray().filter((_, j) => j !== 1))[1] >= 0 ? 1 : -1) : 1;
    if (pull) grabs.push({ side, how: 'hook', from: A * 0.3, on: A, off: S(0.25), to: S(0.4), put: (t, cam, P, Q) => holdAt(c.world('out'), cam, side, P, Q) });
    grabs.push({ side: g.length > 1 ? -side : side, how: 'hook', from: S(pull ? 0.6 : 0.54), on: S(pull ? 0.73 : 0.62), off: end + 0.02, to: end + 0.3, put: (t, cam, P, Q) => holdAt(c.world('in'), cam, side, P, Q) });
  });
  if (slip) { const [px, pz] = W.to(0.5 * D, 0.32), n = new V3(-W.rx, 0, -W.rz), ah = new V3(W.ux, 0.5, W.uz).normalize(); grabs.push({ side: 1, how: 'flat', from: A * 0.4, on: S(0.1), off: S(0.4), to: S(0.56), put: (t, cam, P, Q) => layAt(_p.set(px, s.y + 1.25, pz), n, ah, P, Q) }); }
  return done(s, W, T, kn, grabs, end, slip ? [[A, 'Open']] : pull ? [[A + 0.01, 'Open'], [shutAt - 0.015, 'Shut']] : [[shutAt - 0.015, 'Shut']], S(0.8));
}

export function wayOut(s, p, pace, to, yawTo) {
  const W = lineOf(s), D = W.D, low = s.kind === 'desk', slip = s.kind === 'boards', [a0, b0] = W.of(p.pos.x, p.pos.z), h0 = p.eye, y0 = angDiff(W.yaw, p.yaw), t0 = p.pitch, S = (t) => t * pace * jig(0.05), q = () => jig(0.14), dir = Math.random() < 0.5 ? 1 : -1;
  const E = y0 + angDiff(p.yaw, yawTo), O = y0 + angDiff(p.yaw, W.yaw + Math.PI), T = {}, g = s.grips || [];
  if (low) {
    const end = S(0.86), open = D - s.open, [gx, gz] = W.to(open - 0.12, -0.24), side = new V3(-W.ux, 0, -W.uz);
    T.a = [[0, a0], [S(0.1), a0 - 0.05], [S(0.2), a0 - 0.16], [S(0.34), open + 0.02], [S(0.42), open - 0.16], [S(0.62), 0.1 * D], [end, 0]];
    T.b = [[0, b0], [S(0.25), b0 + 0.05 * dir], [S(0.5), -0.03 * dir], [end, 0]];
    T.y = [[0, h0], [S(0.12), Math.min(h0, 0.44)], [S(0.32), 0.45], [S(0.42), 0.56], [S(0.52), 0.86], [S(0.66), Math.min(to, 1.4)], [S(0.78), to - 0.03], [end, to]];
    T.yaw = [[0, y0], [S(0.14), O - 0.05 * dir], [S(0.36), O + 0.18 * dir * q()], [S(0.6), E - 0.22 * dir * q()], [end, E]];
    T.pitch = [[0, t0], [S(0.14), -0.3], [S(0.3), -0.2 * q()], [S(0.44), 0.05], [S(0.6), -0.14], [end, 0]];
    T.roll = [[0, 0], [S(0.16), -0.08 * dir], [S(0.34), 0.09 * dir * q()], [S(0.52), -0.05 * dir], [end, 0]];
    return done(s, W, T, knocks([[S(0.16), 0.014], [S(0.32), 0.014], [S(0.5), 0.012], [S(0.72), 0.01]]), [{ side: 1, how: 'flat', from: 0, on: S(0.12), off: S(0.34), to: S(0.5), put: (t, cam, P, Q) => layAt(_p.set(gx, s.y, gz), UP, side, P, Q) }], end, [[0.01, 'Open']], 0);
  }
  const end = S(0.72), pull = s.rest < 0.6;
  T.a = pull || slip ? [[0, a0], [S(0.08), a0 + 0.03], [S(0.2), a0 - 0.08], [S(0.34), 0.55 * D], [S(0.42), 0.4 * D], [S(0.58), 0.06 * D], [end, 0]] : [[0, a0], [S(0.2), a0 + 0.02], [S(0.36), 0.6 * D], [S(0.44), 0.45 * D], [S(0.62), 0.05 * D], [end, 0]];
  T.b = [[0, b0], [S(0.3), 0.03 * dir], [end, 0]];
  T.y = [[0, h0], [S(0.1), h0 - 0.03], [S(0.26), lerp(h0, to, 0.4) - 0.04], [S(0.36), lerp(h0, to, 0.8) - 0.05], [S(0.46), to - 0.03], [S(0.56), to - 0.055], [end, to]];
  if (slip) { T.b = [[0, b0], [S(0.2), -0.17], [S(0.4), -0.18], [end, 0]]; T.y = [[0, h0], [S(0.14), 0.74], [S(0.36), 0.8], [S(0.44), 0.95], [S(0.56), Math.min(to, 1.4)], [end, to]]; }
  T.yaw = [[0, y0], [S(0.14), lerp(y0, O, 0.8)], [S(0.34), O + 0.2 * dir * q()], [S(0.54), E - 0.16 * dir * q()], [end, E]];
  T.pitch = [[0, t0], [S(0.12), -0.12], [S(0.3), -0.06], [S(0.5), -0.09], [end, 0]];
  T.roll = [[0, 0], [S(0.16), 0.025 * dir], [S(0.38), -0.045 * dir * q()], [S(0.56), 0.02 * dir], [end, 0]];
  T.k = slip ? null : pull ? [[S(0.07), s.shut || 0], [S(0.15), 0.45], [S(0.25), 1.05], [S(0.36), 0.96], [end, 1]] : [[S(0.05), s.shut || 0], [S(0.2), 0.7], [S(0.3), 1], [end, 1]];
  const grabs = g.map((c) => { const side = g.length > 1 ? (W.of(...c.world('in', 0).toArray().filter((_, j) => j !== 1))[1] <= 0 ? 1 : -1) : 1; return pull ? { side, how: 'flat', from: -0.1, on: S(0.07), off: S(0.27), to: S(0.42), put: (t, cam, P, Q) => { const n = c.normal(); layAt(c.world('push'), n, UP, P, Q); } } : { side, how: 'hook', from: -0.1, on: S(0.06), off: S(0.28), to: S(0.42), put: (t, cam, P, Q) => holdAt(c.world('in'), cam, side, P, Q) }; });
  return done(s, W, T, knocks([[S(0.07), 0.012], [S(0.24), 0.012], [S(0.4), 0.012], [S(0.56), 0.014]]), grabs, end, [[S(0.05), 'Open']], 0);
}
function done(s, W, T, kn, grabs, end, sounds, dark) {
  const F = {}; for (const k in T) if (T[k]) F[k] = track(T[k]); const o = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, k: null };
  return {
    dur: end, sounds, dark,
    at(t) { const [x, z] = W.to(F.a(t), F.b(t)), j = kn(t) * clamp((end - t) / 0.08, 0, 1); o.x = x; o.z = z; o.y = s.y + F.y(t) - Math.abs(j) * 0.9; o.yaw = W.yaw + F.yaw(t) + j * 0.35; o.pitch = F.pitch(t) - j * 0.9; o.roll = F.roll(t) + j * 0.7; o.k = F.k ? F.k(t) : null; return o; },
    hands: (t, cam) => showHands(grabs, t, cam, s.floor), last: Math.max(end, ...grabs.map((g) => g.to)),
  };
}
// where to take hold of a door that turns on pv: points on the leaf in its own axes, the handle outside, the edge inside and where you'd shove it. in: which way (local z) the inside is
export function gripOn(pv, { out, hold, push, inside = 1 }) {
  const P = { out: new V3(...out), in: new V3(...hold), push: new V3(...(push || hold)) }, w = new V3(), n = new V3();
  return { world: (k) => { pv.updateWorldMatrix(true, false); return pv.localToWorld(w.copy(P[k])); }, normal: () => n.set(0, 0, inside).transformDirection(pv.matrixWorld) };
}
