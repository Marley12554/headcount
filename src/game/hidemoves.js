// Getting into a hiding place and out of it, the way a body does it: what your head does and what your hands are on, second by
// second. hiding.js says when, and what it means; this only moves. Everything is worked out from the place itself (where you stand,
// where you end up, where its door's handle is), so it fits one wherever it stands.
// You have two hands, and one of them has the flashlight (viewmodel.js) and keeps it: the other (side) does the work, one thing at a time.
// A move: { dur, last (your hand's down again), at(t) -> { x, y, z, yaw, pitch, roll, bend, k (its door) }, lean(t, pose) (nearer, if that's
// what it takes to reach: after the door's been put where it is), hands(t, pose), sounds: [[t, what]] }
import * as THREE from 'three';
import { lean, show, hideArm, stow } from './arms.js';
import { clamp, lerp, smooth, angDiff } from '../util.js';
export { stow };

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
// a value through its keys [[t, v], ...]: smooth, and never past a key that isn't there (Fritsch and Carlson)
function track(K, v = 0) { // (v: how fast it's already going)
  K = K.filter((k, i) => !i || k[0] > K[i - 1][0] + 1e-4); const n = K.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 3 * (K[i + 1][0] - K[i - 1][0]) / ((2 * K[i + 1][0] - K[i][0] - K[i - 1][0]) / d[i - 1] + (K[i + 1][0] + K[i][0] - 2 * K[i - 1][0]) / d[i]));
  if (v * d[0] > 0) m[0] = Math.sign(v) * Math.min(Math.abs(v), 2.6 * Math.abs(d[0]));
  return (t) => {
    if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (t > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, a = u * u, b = a * u; return (2 * b - 3 * a + 1) * K[i][1] + (b - 2 * a + u) * h * m[i] + (3 * a - 2 * b) * K[i + 1][1] + (b - a) * h * m[i + 1];
  };
}
// and the corners taken off it: what's just before and after t has a say as well. (Turned over at either end, so it starts and ends where it should)
const SOFT = [[0.012, 0.15], [0.034, 0.135], [0.057, 0.105], [0.08, 0.07], [0.104, 0.04]];
function soften(f, end) { const f0 = f(0), f1 = f(end), g = (t) => (t < 0 ? 2 * f0 - f(-t) : t > end ? 2 * f1 - f(2 * end - t) : f(t)); return (t) => { if (t >= end) return f1; let v = 0; for (const [d, w] of SOFT) v += w * (g(t - d) + g(t + d)); return v; }; }
// a knock: your head jerks and rings for a moment. [t, how hard]
const knocks = (L) => (t) => { let q = 0; for (const [t0, a] of L) if (t > t0) q += 0.75 * a * Math.exp(-(t - t0) * 13) * Math.sin((t - t0) * 36); return q; };
const jig = (a) => 1 + (Math.random() - 0.5) * 2 * a;

// ---------------- the way in, and out ----------------
// a place's own line: from where you stand (0) to where you end up (D), and to the right of it
function lineOf(s) {
  const fx = s.at.x - s.front.x, fz = s.at.z - s.front.z, D = Math.hypot(fx, fz) || 1, ux = fx / D, uz = fz / D, yaw = Math.atan2(-ux, -uz), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return { D, yaw, ux, uz, rx, rz, of: (x, z) => [(x - s.front.x) * ux + (z - s.front.z) * uz, (x - s.front.x) * rx + (z - s.front.z) * rz], to: (a, b) => [s.front.x + ux * a + rx * b, s.front.z + uz * a + rz * b] };
}
const near = (a, b) => b + Math.round((a - b) / (2 * Math.PI)) * 2 * Math.PI; // b, by whole turns nearest a

// which of its doors you take, with that hand: the one hinged on the far side of its handle from you, so it opens away from your arm
// and not across it, outside and in. What it does on the way: where the handle (out), the edge inside (in) and where you'd shove it
// (push) are for a door at k, [ahead, to the right, height]
function doorOf(s, W, side) {
  const g = s.grips || []; if (!g.length) return null;
  const pair = g.length > 1, was = s.solo; let best = null;
  g.forEach((c, i) => {
    const at = (k, what) => { const sv = s.k, so = s.solo; s.solo = pair ? { i, w: 1 } : null; s.set(k); const v = c.world(what), [a, b] = W.of(v.x, v.z), r = [a, b, v.y - s.y]; s.solo = so; s.set(sv); return r; };
    const b0 = at(0, 'edge')[1], b1 = at(1, 'edge')[1], h = Math.sign(b1 - b0) || 1, d = { c, i, at, h, hinge: b1, easy: h !== side }; if (!best || (d.easy && !best.easy)) best = d;
  });
  s.solo = pair ? { i: best.i, w: 1 } : was || null; return best;
}
const dist = (v, r) => Math.sqrt(Math.max(0, r * r - v * v));

// pace: 0.84 in a hurry, 1 walking, 1.12 crouched. side: your free hand, 1 right, -1 left. vel: how fast you're going, { x, y (z) }
export function wayIn(s, p, pace, side = -1, vel = null) {
  const W = lineOf(s), D = W.D, low = s.kind === 'desk', slip = s.kind === 'boards', [a0, b0] = W.of(p.pos.x, p.pos.z), h0 = p.eye; pace *= clamp(D / 1.3, 1, 1.25); // (further in takes longer)
  const y0 = near(0, angDiff(W.yaw, p.yaw)), t0 = p.pitch;
  const q = () => jig(0.12), T = {}, e = s.eye, grabs = [], door = low || slip ? null : doorOf(s, W, side), V = vel ? [vel.x * W.ux + vel.y * W.uz, vel.x * W.rx + vel.y * W.rz] : [0, 0];
  // (however far off you are when you start: a quick step or two)
  const step = (a, b, least) => clamp(Math.hypot(a - a0, b - b0) / (2.05 / pace), least * pace, 0.66);
  if (low) {
    // up to the edge, a hand on the top, down and in under it; round on that hand, and back against the panel
    const edge = D - s.open, aS = edge - 0.36, dir = -side; let E = angDiff(W.yaw, s.yaw); if (Math.abs(E) > 1.6 && Math.sign(E) !== dir) E += dir * 2 * Math.PI;
    const A = step(aS, 0, 0.32), S = (t) => A + t * pace, end = S(1.16), topY = s.y + s.top, e0 = Math.min(h0, 1.1);
    T.a = [[0, a0], [A, aS], [S(0.14), aS + 0.01], [S(0.3), edge - 0.16], [S(0.46), edge + 0.1], [S(0.7), D - 0.1], [S(0.88), D + 0.03], [end, D]];
    T.b = [[0, b0], [A, -side * 0.04], [S(0.34), -side * 0.05 * q()], [S(0.6), side * 0.04], [end, 0]];
    T.y = [[0, h0], [A, e0], [S(0.15), 0.8], [S(0.3), 0.52], [S(0.44), 0.44], [S(0.6), 0.46], [S(0.84), e - 0.04], [S(0.96), e + 0.01], [end, e]];
    T.bend = [[0, 0], [A, 0.35], [S(0.28), 1], [S(0.58), 0.9], [S(0.88), 0.1], [end, 0]];
    T.yaw = [[0, y0], [A, -side * 0.1], [S(0.3), 0.06 * dir], [S(0.46), 0.2 * E], [S(0.7), 0.8 * E], [S(0.86), 1.03 * E], [end, E]];
    T.pitch = [[0, t0], [A, -0.55], [S(0.2), -0.48], [S(0.42), -0.42 * q()], [S(0.64), -0.34], [S(0.88), 0.02], [end, 0]];
    T.roll = [[0, 0], [A, 0.02 * dir], [S(0.26), 0.07 * dir * q()], [S(0.5), -0.11 * dir * q()], [S(0.72), -0.04 * dir], [S(0.88), 0.025 * dir], [end, 0]];
    const kn = knocks([[S(0.2), 0.011], [S(0.4), 0.014], [S(0.56), 0.011], [S(0.82), 0.022]]), ahead = new V3(W.ux + W.rx * side * -0.25, 0, W.uz + W.rz * side * -0.25).normalize(), turned = new V3(W.ux * 0.5 + W.rx * side * 0.85, 0, W.uz * 0.5 + W.rz * side * 0.85).normalize();
    const [ex, ez] = W.to(edge + 0.07, side * 0.2), [gx, gz] = W.to(edge + 0.2, side * 0.2);
    grabs.push({ from: Math.max(side > 0 ? 0.11 : 0, A - 0.26 * pace), on: A + 0.02, off: S(0.22), to: S(0.43), hold: { how: 'flat', p: new V3(ex, topY, ez), n: UP, ahead } }, { from: S(0.43), on: S(0.64), off: S(0.74), to: S(0.98), hold: { how: 'flat', p: new V3(gx, s.y, gz), n: UP, ahead: turned } });
    return done(s, W, T, V, kn, grabs, side, end, [[A + 0.03, 'Open'], [S(0.74), 'Shut']]);
  }
  if (slip) {
    // in behind something leaning: down, and in along the wall, a hand on the wall (or on the back of the boards) as you go
    const A = step(Math.min(a0, 0.05), 0, 0.2), S = (t) => A + t * pace, end = S(1.02), dir = -side; let E = angDiff(W.yaw, s.yaw); if (Math.abs(E) > 1.6 && Math.sign(E) !== dir) E += dir * 2 * Math.PI;
    T.a = [[0, a0], [A, Math.min(a0, 0.05)], [S(0.36), 0.36 * D], [S(0.44), 0.52 * D], [S(0.6), 0.95 * D], [S(0.72), D + 0.02], [end, D]];
    T.b = [[0, b0], [A, 0], [S(0.24), -0.2], [S(0.5), -0.17], [end, 0]]; T.y = [[0, h0], [A, Math.min(h0, 1.3)], [S(0.16), 0.98], [S(0.28), 0.8], [S(0.45), 0.72], [S(0.6), 0.77], [S(0.8), e - 0.03], [end, e]];
    T.bend = [[0, 0], [A, 0.3], [S(0.3), 0.6], [S(0.55), 0.5], [S(0.8), 0.1], [end, 0]];
    T.yaw = [[0, y0], [A, 0.1], [S(0.4), 0.04 * dir], [S(0.52), 0.24 * E], [S(0.7), 0.8 * E], [S(0.84), 1.04 * E], [end, E]]; T.pitch = [[0, t0], [A, -0.25], [S(0.36), -0.14], [S(0.54), -0.24 * q()], [S(0.76), -0.2], [end, 0]];
    T.roll = [[0, 0], [S(0.34), 0.02 * dir], [S(0.54), -0.07 * dir * q()], [S(0.84), 0.022 * dir], [end, 0]];
    const wall = side < 0, [px, pz] = W.to(wall ? 0.42 : 0.5, wall ? W.of(s.at.x, s.at.z)[1] - 0.44 : 0.3), n = new V3(W.rx * -side, 0, W.rz * -side), ah = new V3(W.ux, 0.5, W.uz).normalize();
    grabs.push({ from: Math.max(side > 0 ? 0.11 : 0, A - 0.16), on: S(0.22), off: S(0.34), to: S(0.55), hold: { how: 'flat', p: new V3(px, s.y + (wall ? 0.95 : 1.15), pz), n, ahead: ah } });
    return done(s, W, T, V, knocks([[S(0.3), 0.011], [S(0.47), 0.013], [S(0.7), 0.02]]), grabs, side, end, [[A, 'Open']]);
  }
  // a door. pull: it's shut, or near it, and opens towards you; otherwise it stands open, back into the place, and only wants shutting
  const pull = s.rest < 0.6, sit = e < 1.35, h = door.h, easy = door.easy, wide = pull ? clamp((Math.abs(door.hinge - door.at(s.shut || 0, 'edge')[1]) - 0.55) / 0.4, 0, 1) : 0, kg = pull ? lerp(0.74, 0.62, wide) : s.rest, km = lerp(0.86, 0.76, wide), H0 = door.at(s.rest, 'out'), Hr = door.at(0.5, 'out'), Eg = door.at(kg, 'in'), Es = door.at(s.shut || 0, 'in'), Ed = door.at(s.shut || 0, 'edge'), face = Es[0];
  const half = Math.max(0, Math.abs(door.hinge - Ed[1]) / 2 - 0.2), mid = (door.hinge + Ed[1]) / 2, bX = clamp(0, mid - half, mid + half); // (through what's open of it, and not through the other door)
  const aS = pull ? Math.min(H0[0] - 0.46, face - 0.4) : Math.min(a0, 0.1), bS = pull ? H0[1] - h * (easy ? 0.03 : 0.17) : lerp(b0, bX, 0.5), aR = pull ? Math.min(aS - 0.12, Hr[0] - 0.4) : aS, bR = H0[1] - h * (easy ? 0.14 : 0.25);
  const A = step(aS, bS, pull ? 0.3 : 0.1), S = (t) => A + t * pace, o = pull ? 0 : -0.06, dir = -h; let E = angDiff(W.yaw, s.yaw); if (Math.abs(E) > 1.6 && Math.sign(E) !== dir) E += dir * 2 * Math.PI;
  const hs = Math.min(1.56, h0 + 0.25), e1 = sit ? 1.42 : e, bG = lerp(bX, 0, 0.6), aG = Math.min(D, Math.max(face - 0.3, Eg[0] + dist(Eg[1] - bG, 0.55))), aC = Math.min(D, face + dist(Es[1] - bG, 0.56)), xt = pull ? 0.14 * wide : 0.1, shutAt = S(1.16 + o + xt), end = S((sit ? 1.5 : 1.28) + o + xt);
  const look = (d, a, b) => -Math.atan2(d[1] - b, d[0] - a), eg = near(E, look(Eg, aG, bG));
  T.a = [[0, a0], [A, aS], ...(pull ? [[S(0.06), aS - 0.01], [S(0.25), aR], [S(0.31), aR + 0.02]] : []), [S(0.55 + o), Math.min(face - 0.05, aG - 0.12)], [S(0.76 + o), aG - 0.02], [S(0.93 + o), aG], [shutAt, aC === D ? D - 0.015 : aC], ...(aC === D ? [] : [[shutAt + 0.04, aC]]), [end, D]];
  T.b = [[0, b0], [A, bS], ...(pull ? [[S(0.25), bR]] : []), [S(0.53 + o), bX], [S(0.76 + o), bG], [end, 0]];
  T.y = [[0, h0], [A, hs], ...(pull ? [[S(0.12), hs - 0.035], [S(0.27), hs - 0.005]] : []), [S(0.43 + o), Math.min(hs, 1.53)], [S(0.58 + o), Math.min(e1, 1.55)], [S(0.72 + o), e1 - 0.01], [S(0.92 + o), e1 - 0.05], [shutAt, e1 - 0.015], [end, e]];
  T.bend = [[0, 0], [A, 0.12], [S(0.3), 0], [S(0.8 + o), 0.08], [S(0.94 + o), 0.12], [shutAt, 0], [end, 0]];
  T.yaw = [[0, y0], ...(pull ? [[A, 0.55 * look(H0, aS, bS)], [S(0.25), 0.55 * look(Hr, aR, bR)]] : [[Math.max(A, 0.04), 0]]), [S(0.44 + o), 0.03 * dir], [S(0.54 + o), 0.16 * E], [S(0.74 + o), 0.66 * E], [S(0.92 + o), lerp(E, eg, easy ? 0.55 : 0.9)], [end - 0.03, E * 1.004], [end, E]];
  T.pitch = [[0, t0], ...(pull ? [[A, -0.5], [S(0.2), -0.42]] : []), [S(0.42 + o), -0.14], [S(0.6 + o), -0.2 * q()], [S(0.9 + o), -0.36], [S(1.06 + o), -0.28], [end, 0]];
  T.roll = [[0, 0], ...(pull ? [[S(0.16), 0.022 * h]] : []), [S(0.36 + o), 0.01 * dir], [S(0.56 + o), -0.045 * dir * q()], [S(0.78 + o), -0.02 * dir], [S(1.0 + o), 0.018 * dir], [end, 0]];
  T.k = pull ? [[A + 0.015, s.rest], [S(0.07), s.rest + 0.07], [S(0.25), 0.5], [S(0.42), km], [S(0.56), km - 0.04], [S(0.9), kg], [shutAt, s.shut || 0], [end, s.shut || 0]] : [[S(0.92 + o), s.rest], [shutAt, s.shut || 0], [end, s.shut || 0]];
  if (pull) grabs.push({ from: Math.max(side > 0 ? 0.11 : 0, A - 0.28 * pace), on: A, off: S(0.24), to: S(0.44), grip: door.c, what: 'out', hold: { how: 'hook', p: new V3() } });
  grabs.push({ from: S(0.6 + o), on: S(0.9 + o), off: shutAt + 0.02, to: shutAt + 0.36, grip: door.c, what: 'in', hold: { how: 'hook', p: new V3() } });
  const kn = knocks([[A + 0.02, pull ? 0.006 : 0], [S(0.34 + o), 0.009], [S(0.56 + o), 0.011], [S(0.74 + o), 0.014], [shutAt, 0.015]]);
  return done(s, W, T, V, kn, grabs, side, end, pull ? [[A + 0.02, 'Open'], [shutAt - 0.015, 'Shut']] : [[shutAt - 0.015, 'Shut']], shutAt - 0.03);
}

// (back: where you end up, if something keeps you off the spot in front of it)
export function wayOut(s, p, pace, to, yawTo, side = -1, back = s.front) {
  const W = lineOf(s), D = W.D; pace *= clamp(D / 1.7, 1, 1.2);
  const low = s.kind === 'desk', slip = s.kind === 'boards', [a0, b0] = W.of(p.pos.x, p.pos.z), h0 = p.eye, y0 = angDiff(W.yaw, p.yaw), t0 = p.pitch, S = (t) => t * pace, q = () => jig(0.14), dir = Math.random() < 0.5 ? 1 : -1;
  const [aE, bE] = W.of(back.x, back.z), E = y0 + angDiff(p.yaw, yawTo), O = y0 + angDiff(p.yaw, W.yaw + Math.PI), T = {}, door = low || slip ? null : doorOf(s, W, side), none = [0, 0];
  if (low) {
    // a hand out on the floor, out after it, and up
    const end = S(1.0), edge = D - s.open, [gx, gz] = W.to(edge - 0.06, -side * 0.2), ahead = new V3(-W.ux, 0, -W.uz);
    T.a = [[0, a0], [S(0.14), a0 - 0.08], [S(0.26), a0 - 0.2], [S(0.42), edge + 0.04], [S(0.52), edge - 0.16], [S(0.74), 0.12 * D], [end, aE]];
    T.b = [[0, b0], [S(0.25), b0 + side * 0.04], [S(0.5), side * 0.03], [end, bE]];
    T.y = [[0, h0], [S(0.14), Math.min(h0, 0.47)], [S(0.38), 0.45], [S(0.5), 0.54], [S(0.62), 0.84], [S(0.78), Math.min(to, 1.38)], [S(0.9), to - 0.03], [end, to]];
    T.bend = [[0, 0], [S(0.2), 0.8], [S(0.45), 1], [S(0.7), 0.5], [end, 0]];
    T.yaw = [[0, y0], [S(0.16), O + side * 0.12], [S(0.42), O - side * 0.1 * q()], [S(0.7), E - 0.14 * dir * q()], [end, E]];
    T.pitch = [[0, t0], [S(0.16), -0.42], [S(0.36), -0.34 * q()], [S(0.52), -0.1], [S(0.7), -0.16], [end, 0]];
    T.roll = [[0, 0], [S(0.18), side * 0.06], [S(0.4), -side * 0.06 * q()], [S(0.62), 0.03 * dir], [end, 0]];
    return done(s, W, T, none, knocks([[S(0.2), 0.012], [S(0.4), 0.013], [S(0.58), 0.011], [S(0.82), 0.01]]), [{ from: 0, on: S(0.25), off: S(0.46), to: S(0.66), hold: { how: 'flat', p: new V3(gx, s.y, gz), n: UP, ahead } }], side, end, [[0.01, 'Open']]);
  }
  if (slip) {
    const end = S(0.8); T.a = [[0, a0], [S(0.08), a0 + 0.02], [S(0.22), a0 - 0.08], [S(0.38), 0.55 * D], [S(0.47), 0.4 * D], [S(0.64), 0.06 * D], [end, aE]];
    T.b = [[0, b0], [S(0.22), -0.17], [S(0.44), -0.18], [end, bE]]; T.y = [[0, h0], [S(0.16), 0.74], [S(0.4), 0.8], [S(0.48), 0.95], [S(0.62), Math.min(to, 1.4)], [end, to]]; T.bend = [[0, 0], [S(0.25), 0.6], [S(0.45), 0.5], [end, 0]];
    T.yaw = [[0, y0], [S(0.16), lerp(y0, O, 0.8)], [S(0.38), O + 0.1 * dir], [S(0.6), E - 0.1 * dir], [end, E]]; T.pitch = [[0, t0], [S(0.16), -0.2], [S(0.5), -0.1], [end, 0]]; T.roll = [[0, 0], [S(0.38), -0.04 * dir], [S(0.6), 0.02 * dir], [end, 0]];
    return done(s, W, T, none, knocks([[S(0.24), 0.012], [S(0.42), 0.012], [S(0.6), 0.012]]), [], side, end, [[0.02, 'Open']]);
  }
  const pull = s.rest < 0.6, h = door.h, Es = door.at(s.shut || 0, 'in'), Ed = door.at(s.shut || 0, 'edge'), face = Es[0], half = Math.max(0, Math.abs(door.hinge - Ed[1]) / 2 - 0.2), mid = (door.hinge + Ed[1]) / 2, bX = clamp(0, mid - half, mid + half);
  const look = (d, a, b) => near(O, -Math.atan2(d[1] - b, d[0] - a));
  if (pull) {
    // your palm on it, and it swings out ahead of you as you come
    const end = S(0.92), P0 = door.at(s.shut || 0, 'push'), a1 = Math.min(a0, face + 0.44);
    T.a = [[0, a0], [S(0.16), a1], [S(0.3), Math.min(a1, face + 0.2)], [S(0.46), face - 0.12], [S(0.62), 0.45 * face], [S(0.8), 0.04], [end, aE]];
    T.b = [[0, b0], [S(0.18), lerp(b0, bX, 0.4)], [S(0.42), bX], [S(0.62), bX * 0.5], [end, bE]];
    T.y = [[0, h0], [S(0.14), h0 - 0.03], [S(0.34), lerp(h0, to, 0.5) - 0.03], [S(0.48), to - 0.045], [S(0.62), to - 0.01], [S(0.76), to - 0.03], [end, to]];
    T.bend = [[0, 0], [S(0.26), 0.12], [S(0.5), 0], [end, 0]];
    T.yaw = [[0, y0], [S(0.16), lerp(O, look(P0, a1, 0), 0.35)], [S(0.44), O - 0.04 * h], [S(0.68), E - 0.06 * dir], [end, E]];
    T.pitch = [[0, t0], [S(0.15), -0.24], [S(0.34), -0.18], [S(0.56), -0.1], [end, 0]];
    T.roll = [[0, 0], [S(0.2), 0.02 * dir], [S(0.46), -0.03 * dir * q()], [S(0.66), 0.015 * dir], [end, 0]];
    const x = 0.1 * clamp((Math.abs(door.hinge - Ed[1]) - 0.55) / 0.4, 0, 1); // (a big one takes more of a shove)
    T.k = [[S(0.15), s.shut || 0], [S(0.22 + x * 0.3), 0.14], [S(0.38 + x), 0.68], [S(0.54 + x), 1], [S(0.68 + x), 0.96], [end, 0.98]];
    return done(s, W, T, none, knocks([[S(0.16), 0.008], [S(0.34), 0.01], [S(0.5), 0.011], [S(0.7), 0.012]]), [{ from: 0, on: S(0.15), off: S(0.27), to: S(0.5), grip: door.c, what: 'push', hold: { how: 'flat', p: new V3(), n: new V3(), ahead: UP } }], side, end, [[S(0.14), 'Open']]);
  }
  // one that opens in on you: up, hold of its edge, and round it as it comes
  const end = S(1.32), a1 = Math.min(a0, face + 0.5), w = Math.abs(door.hinge - Ed[1]), aB = Math.min(a0, face + w + 0.02), bB = clamp(-h * 0.17, -0.2, 0.2), E1 = door.at(0.6, 'in');
  T.a = [[0, a0], [S(0.28), a1], [S(0.36), a1 + 0.01], [S(0.6), aB], [S(0.66), aB - 0.02], [S(0.98), face - 0.08], [S(1.16), 0.12], [end, aE]];
  T.b = [[0, b0], [S(0.28), bB * 0.4], [S(0.54), bB], [S(0.94), bX], [end, bE]];
  T.y = [[0, h0], [S(0.1), h0 + 0.02], [S(0.28), Math.min(to, 1.44)], [S(0.42), to - 0.05], [S(0.6), to - 0.02], [S(0.9), to - 0.045], [S(1.08), to - 0.01], [end, to]];
  T.bend = [[0, 0], [S(0.16), 0.35], [S(0.34), 0.1], [S(0.6), 0], [end, 0]];
  T.yaw = [[0, y0], [S(0.26), lerp(O, look(Es, a1, 0), 0.5)], [S(0.52), lerp(O, look(E1, aB, bB), 0.5)], [S(0.76), O], [S(1.08), E - 0.05 * dir], [end, E]];
  T.pitch = [[0, t0], [S(0.26), -0.36], [S(0.5), -0.28], [S(0.72), -0.08], [end, 0]]; T.roll = [[0, 0], [S(0.4), -0.02 * h], [S(0.7), 0.025 * dir], [end, 0]];
  T.k = [[S(0.37), s.shut || 0], [S(0.5), 0.3], [S(0.72), 1], [end, 1]];
  return done(s, W, T, none, knocks([[S(0.3), 0.006], [S(0.72), 0.011], [S(0.9), 0.011]]), [{ from: S(0.08), on: S(0.36), off: S(0.56), to: S(0.76), grip: door.c, what: 'in', hold: { how: 'hook', p: new V3() } }], side, end, [[S(0.36), 'Open']]);
}
// (dark: when your light's covered by, so it isn't thrown back at you off a door that's just been shut)
function done(s, W, T, V, kn, grabs, side, end, sounds, dark = end) {
  const F = {}; for (const k in T) if (T[k]) { const f = track(T[k], k === 'a' ? V[0] : k === 'b' ? V[1] : 0); F[k] = k === 'k' ? f : soften(f, end); } const o = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, bend: 0, k: null };
  // what your hand's doing at t, and how far it has got with it
  const doing = (t) => {
    const g = grabs.find((q) => t >= q.from && t < q.to); if (!g) return null;
    if (g.grip) { g.hold.p.copy(g.grip.world(g.what)); if (g.hold.n) g.hold.n.copy(g.grip.normal()); }
    g.k = t < g.on ? smooth(clamp((t - g.from) / (g.on - g.from), 0, 1)) : t > g.off ? 1 - smooth(clamp((t - g.off) / (g.to - g.off), 0, 1)) : 1; return g;
  };
  return {
    dur: end, sounds, dark, last: Math.max(end, ...grabs.map((g) => g.to)), side, touching: (t) => grabs.some((g) => t >= g.on && t <= g.off),
    at(t) { const [x, z] = W.to(F.a(t), F.b(t)), j = kn(t) * clamp((end - t) / 0.08, 0, 1); o.x = x; o.z = z; o.y = s.y + F.y(t) - j * 0.9; o.yaw = W.yaw + F.yaw(t) + j * 0.35; o.pitch = F.pitch(t) - j * 0.9; o.roll = F.roll(t) + j * 0.7; o.bend = F.bend(t); o.k = F.k ? F.k(t) : null; return o; },
    // (let go of, it isn't followed any more: you straighten up again from where you were)
    lean(t, pose) {
      const g = doing(t), fade = smooth(clamp((end - t) / 0.14, 0, 1)); pose.leant = 0; if (!g) return pose; const { x, y, z } = pose, v = g.by || (g.by = [0, 0, 0]), w = g.go || (g.go = [0, 0, 0]);
      if (t <= g.off) { lean(pose, side, g.hold, g.k ** 3 * fade); const d = t - (g.at ?? t); [pose.x - x, pose.y - y, pose.z - z].forEach((q, i) => { if (d > 1e-4) w[i] = (q - v[i]) / d; v[i] = q; }); g.at = t; } else { const u = (1 - smooth(clamp((t - g.off) / Math.min(0.26, g.to - g.off), 0, 1))) * fade, d = t - g.at, c = d * Math.exp(-d / 0.045); pose.x += (v[0] + w[0] * c) * u; pose.y += (v[1] + w[1] * c) * u; pose.z += (v[2] + w[2] * c) * u; }
      pose.leant = Math.hypot(pose.x - x, pose.y - y, pose.z - z); return pose;
    },
    hands(t, pose) { const g = doing(t); hideArm(-side); if (g) show(side, g.hold, g.k, pose, s.floor); else hideArm(side); },
  };
}
// where to take hold of a door that turns on pv: points on the leaf in its own axes, the handle outside, the edge inside and where you'd
// shove it. inside: which way (local z) the inside is. (in: where you'd pull it to from inside. That's the edge, but on a wide one it's the
// stiffener across its back, no further out than your arm goes)
export const WIDE = 0.57;
export function gripOn(pv, { out, hold, push, inside = 1 }) {
  const P = { out: new V3(...out), edge: new V3(...hold), in: new V3(...hold), push: new V3(...(push || hold)) }, w = new V3(), n = new V3();
  if (Math.abs(hold[0]) > WIDE + 0.25) { P.in.x = Math.sign(hold[0]) * WIDE; P.in.z += inside * 0.022; }
  return { world: (k) => { pv.updateWorldMatrix(true, false); return pv.localToWorld(w.copy(P[k])); }, normal: () => n.set(0, 0, inside).transformDirection(pv.matrixWorld) };
}
