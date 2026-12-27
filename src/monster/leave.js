// How it goes when you've seen it. Two things, for every plan it has:
// frontToYou: while you can see it, it never shows you its back. It goes backwards or sideways, its body and its face still
//   turned to you, for as long as you've a view of it, and only turns to run on once you haven't. So at the next corner, if
//   you've followed, it's still looking at you as it goes round. (Not on its way to you: then it faces you anyway.)
// drawBack: before it goes. It stops where it is with its eyes on you, then its body goes back first and its head last,
//   slowly, round the edge of whatever it was looking round, still staring. Then it's off, fast: that's the plan's to do.
// It only ever walks, whatever its head is doing.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { clamp, damp, dampAngle } from '../util.js';

const lq = new THREE.Vector3(), lh = new THREE.Vector3();
const REACH = 0.95; // how far its neck lets the head lag behind the rest of it (m)
const rand = (a, b) => a + Math.random() * (b - a);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// after the plan has moved it this frame: yaw0, x0, z0 are how it was before
export function frontToYou(mo, s, yaw0, x0, z0, dt) {
  const B = mo.brain, p = G.player, b = mo.body; mo.backing = false;
  if (!s || !p || B.plan === 'hunt' || B.plan === 'dormant' || mo.state === 'kill' || mo.state === 'well') return;
  if (s.glimpsed && s.d < 34) mo.watchedT = G.t; // (a moment more after you lose it, so it doesn't spin as it goes behind a post)
  if (G.t - (mo.watchedT ?? -9) > 0.3) return;
  const dx = mo.pos.x - x0, dz = mo.pos.z - z0, l = Math.hypot(dx, dz), px = p.pos.x - mo.pos.x, pz = p.pos.z - mo.pos.z, pl = Math.hypot(px, pz) || 1;
  if (l <= 1e-4 && G.t - (mo.backT ?? -9) > 1) return; // standing: its head's on you as it is
  if (l > 1e-4 && (dx * px + dz * pz) / (l * pl) > 0.75) return; // coming your way: that's its front already
  mo.backing = true; mo.backT = G.t;
  mo.yaw = dampAngle(yaw0, Math.atan2(px, pz), 11, dt);
  b.lookW = 1; p.eyePos(b.look);
}

// a point in the world, in its own frame (+z ahead of it)
function toRoot(mo, w, out) { const c = Math.cos(mo.yaw), s = Math.sin(mo.yaw), dx = w.x - mo.pos.x, dz = w.z - mo.pos.z; return out.set(dx * c - dz * s, w.y - mo.pos.y, dx * s + dz * c); }
const ease = (k) => k * k * (3 - 2 * k);

// lean: its head held out at a spot in the world while the rest of it stays put (looking round an edge)
export function leanTo(B, at, dt) {
  const mo = B.mo, b = mo.body; b.headGoal = b.headGoal || toRoot(mo, b.head, b.look.clone()); const q = toRoot(mo, at, lq), k = 1 - Math.exp(-2.2 * dt); b.headGoal.lerp(q, k);
}
// is this someone who's seen it, and hasn't had it draw back from them just now?
export const fresh = (B) => G.t - (B.k.drewT ?? -99) > 7;
// true while it's still at it. w is the plan's to keep; its way out has to be set already (B.go). quick: how fast after.
// wait: you're only now turning round, so it holds there up to this long to be found, staring
export function drawBack(B, dt, w, { stare = [0.55, 1.1], slow = 0.6, quick = 5.4, max = 2.6, wait = 0, calm = false } = {}) {
  if (w.done) return false;
  const mo = B.mo, b = mo.body, p = G.player, s = mo._s || {}, d = flat(p.pos, mo.pos);
  if (w.t === undefined) { w.t = 0; w.d = 0; w.hid = 0; w.stare = rand(...stare); w.at = { x: b.head.x, y: b.head.y, z: b.head.z }; B.k.drewT = G.t; }
  const end = () => { w.done = true; b.headGoal = null; if (B.goOpts) B.goOpts.speed = Math.max(B.goOpts.speed, quick); return false; };
  if (B.where !== 'floor' || !B.legs || B.arrived()) return end();
  w.t += dt; b.lookW = 1; p.eyePos(b.look);
  // you're coming at it, or right there: no time for that
  // (calm: it has stood its ground and is going in its own time)
  if (!calm && (d < 3 || (d < 11 && (B.pApproach || 0) > 1.3))) w.rush = true;
  if (wait && !w.saw && !w.rush) { if (B.noticed) w.saw = true; else if (w.t < wait) { b.speed = damp(b.speed, 0, 12, dt); return true; } else w.saw = true; w.stare += w.t; }
  if (w.t < w.stare && !w.rush) { b.speed = damp(b.speed, 0, 12, dt); return true; }
  w.d += dt; w.hid = s.faceVis ? 0 : w.hid + dt;
  if ((w.d > 0.4 && w.hid > 0.15) || w.d > (w.rush ? 0.1 : max)) return end();
  // the body first, the head after it, as far behind as the neck lets it be
  const q = toRoot(mo, w.at, lq), home = lh.set(0, 1.95, 0.12), h = Math.hypot(q.x, q.z);
  if (h > REACH) { q.x *= REACH / h; q.z *= REACH / h; }
  q.lerp(home, ease(clamp((w.d - 0.3) / 1.5, 0, 1))); (b.headGoal = b.headGoal || q.clone()).copy(q);
  B.goOpts.speed = w.rush ? 2 : slow; if (!B.walk(dt) && !B.legs) return end();
  return true;
}
export { toRoot };
