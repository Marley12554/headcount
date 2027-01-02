// Places to hide in: a list of them, which one you're in, and getting in and out. (Built by each floor with the pieces in
// levels/hideouts.js, which call hide().) How the monster takes them is its own business (src/monster): this says when you
// can be seen, on the way in and out, and when you can't, shut in. It never tells anyone where you are.
//
// a place: { id, kind, level, front: {x, z} (the floor right outside: you go in and come out from here, and it stands here),
//   at: {x, y, z} (your feet), eye (height of your eyes in there), yaw (the way you look out), door (it has one that can be
//   torn open), look: { range, up, down, lean }, set(k) (its door: 0 shut .. 1 open), rest (how far open it stands on its own),
//   taken ('clyde' while he's in it, or on his way in or out: clydehide.js), broken (torn open once: no use to anybody) }
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { emit } from './events.js';
import { outline } from './outline.js';
import { keep } from './save.js';
import { wayIn, wayOut, stow } from './hidemoves.js';
import { arms } from './arms.js';
import { giveUp } from './clydehide.js';
import { clamp, lerp, damp, smooth, angDiff } from '../util.js';

export const HIDING = { spots: [], inside: null, state: 'out', t: 0, dur: 0, k: 0, release, enter, leave, update, can, arms, now: null }; // state: 'out' | 'entering' | 'in' | 'leaving'
G.hiding = HIDING;
export const spotsOn = (level) => HIDING.spots.filter((s) => s.level === level);
// out of sight altogether: shut in, and not on the way in or out
export const hidden = () => (HIDING.state === 'in' ? HIDING.inside : null);

const LOOK = { range: 0.7, up: 0.42, down: 0.42, lean: 0.05 };
const STAND = 1.62;
const wrap = (a) => angDiff(0, a);

// a floor puts one up. hit: the box you aim at, [x0, y0, z0, x1, y1, z1] in the floor's own coordinates
export function hide(floor, s) {
  s.level = floor.level; s.floor = floor; s.y = floor.y; s.look = { ...LOOK, ...(s.look || {}) }; s.rest = s.rest ?? 0; s.k = s.rest; s.want = null; s.taken = null; s.broken = false;
  s.at.y = floor.y; s.front.y = floor.y;
  if (HIDING.spots.some((q) => q.id === s.id)) throw new Error('two hiding places called ' + s.id);
  HIDING.spots.push(s); if (s.set) s.set(s.k);
  if (!s.burst) s.burst = () => burst(s);
  const h = s.hit, mid = new THREE.Vector3((h[0] + h[3]) / 2, floor.y + (h[1] + h[4]) / 2, (h[2] + h[5]) / 2);
  s.mid = mid; if (!s.obj) floor.group.add(s.obj = outline([[mid.x, h[1], mid.z, h[3] - h[0], h[4] - h[1], h[5] - h[2]]]));
  s.item = floor.interact({
    pos: mid, radius: s.markR || 0.35, reach: s.reach || 1.9, verb: 'Hide', spot: s, bias: s.bias ?? (s.door ? 0 : 0.25), hlObj: s.obj, enabled: () => can(s) && near(s),
    hitTest: (e, d) => boxHit(h, floor.y, e, d),
    use: () => enter(s),
  });
  return s;
}
// near enough, and on the side you get in from, with nothing between you and there (a partition you can see over is still in the way)
function near(s) {
  const p = G.player, fx = s.front.x - s.at.x, fz = s.front.z - s.at.z, l = Math.hypot(fx, fz) || 1, dx = s.front.x - p.pos.x, dz = s.front.z - p.pos.z, d = Math.hypot(dx, dz);
  if (((p.pos.x - s.at.x) * fx + (p.pos.z - s.at.z) * fz) / l < -0.1 || Math.abs(p.pos.y - s.y) > 1) return false;
  if (d < 0.25) return true;
  const hit = s.floor.grid.raycast(p.pos.x, 1.15, p.pos.z, dx / d, 0, dz / d, d); return !hit || hit.t > d - 0.05;
}
function boxHit(h, y, e, d) {
  let t0 = 0, t1 = 1e9; const o = [e.x, e.y - y, e.z], v = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(v[i]) < 1e-9) { if (o[i] < h[i] || o[i] > h[i + 3]) return -1; continue; }
    let a = (h[i] - o[i]) / v[i], b = (h[i + 3] - o[i]) / v[i]; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1;
  }
  return t0;
}

// could you get in, right now?
export function can(s) {
  const p = G.player, mo = G.monster;
  if (HIDING.state !== 'out' || s.broken || s.tearing || G.state !== 'play' || !p || p.camAnim || p.lockMove || G.atWork) return false;
  return !(mo && ['kill', 'carry', 'take'].includes(mo.state));
}

const sound = (s, what, hard) => {
  const A = G.audio; if (!A || !A.ok) return;
  const pos = { x: s.mid.x, y: s.y + 1.1, z: s.mid.z }, own = 'hide' + what;
  if (A.sounds[own]) { A.play(own, { pos, kind: s.kind, mat: s.mat || 'metal', hard, occl: 0 }); return; }
  if (!s.door) { A.play('bag', { pos, vol: 0.8 }); return; }
  A.play('door', { what: what === 'Open' ? 'open' : 'shut', kind: 'wood', pos, vol: hard ? 0.7 : 0.35, dur: 0.35, quiet: !hard });
};

// the flashlight stays in the hand it's in: the right, or the left when there's something in the right (that goes away while you're at it).
// The other one sees to the door
const HANDS = { hands: 'keep', dim: 0.6, dimTo: 1.4 }, freeHand = () => (G.held && G.held !== '_flashlight' ? 1 : -1);
export function enter(s) {
  if (!can(s)) return false;
  // (Clyde's in it: he gets out of it for you, and in you go)
  if (s.taken) { if (G.partner && G.partner.nook && G.partner.nook.s === s) { giveUp(G.partner, s); HIDING.next = { s, t: 0 }; return true; } s.taken = null; }
  HIDING.next = null;
  const p = G.player, slow = p.crouching, hurry = p.speed > 3;
  Object.assign(HIDING, { inside: s, state: 'entering', t: 0 });
  s.uses = (s.uses || 0) + 1; HIDING.n = (HIDING.n || 0) + 1;
  const vel = p.vel.clone(); p.lockMove = true; p.tucked = true; p.vel.set(0, 0); p.speed = 0; HIDING.light = !!(G.flashlight && G.flashlight.on);
  const mv = wayIn(s, p, slow ? 1.12 : hurry ? 0.84 : 1, freeHand(), vel), snd = [...mv.sounds]; HIDING.dur = mv.dur; HIDING.move = null;
  G.noise(s.mid.x, s.y, s.mid.z, slow ? 3 : hurry ? (s.door ? 16 : 7) : 4.5, 'hide');
  emit('hide:enter', { spot: s, dur: mv.dur });
  p.camAnim = (dt) => {
    const t = HIDING.t += dt; play(s, mv, t, snd, hurry);
    if (t < mv.dur) return true;
    settle(s); dousing(s, 1); HIDING.move = mv; HIDING.moveT = t; emit('hide:in', { spot: s });
    return false;
  };
  Object.assign(p.camAnim, HANDS);
  return true;
}
// light to dark and back, in step with you getting in (u: how far along that is) or out, never all at once: your own light goes under
// your hand as the edges close in and your eyes take up what's outside. inn: 1 all the way in, 0 out
function dousing(s, inn) {
  const F = G.flashlight, p = G.player; HIDING.k = inn; HIDING.eyes = inn; if (!F) return;
  F.hush = HIDING.light ? inn : 0; if (inn >= 1) { F.on = false; p.noLight = true; } else if (HIDING.light && !F.on) { F.on = true; p.noLight = false; if (G.audio) G.audio.play('flash', { on: true, vol: 0.5, rev: 0.1 }); }
  if (!HIDING.light && inn < 0.5) p.noLight = false;
}
// a moment of a move: where your head is, the door, your hands, what it sounds like
function play(s, mv, t, snd, hard) {
  const p = G.player, q = mv.at(t), u = t / mv.dur; dousing(s, HIDING.state === 'entering' ? 0.999 * smooth(clamp((t / mv.dark - 0.45) / 0.55, 0, 1)) : 1 - smooth(clamp((u - 0.06) / 0.94, 0, 1))); while (snd.length && t >= snd[0][0]) sound(s, snd.shift()[1], hard);
  if (q.k !== null && s.set) s.set(s.k = q.k);
  mv.lean(t, q); HIDING.now = { mv, q }; p.pos.set(q.x, s.y, q.z); p.yaw = wrap(q.yaw); p.pitch = q.pitch; p.eye = q.y - s.y; aimCam(q.x, q.y, q.z, p.yaw, q.pitch, q.roll); mv.hands(t, q);
}
// shut in, and still
function settle(s) {
  const p = G.player;
  HIDING.inside = s; HIDING.state = 'in'; HIDING.t = 0; p.camAnim = null; p.lockMove = true; p.tucked = true; p.noLight = true;
  p.setPose(s.at.x, s.y, s.at.z, s.yaw, 0); p.forced = p.eye = s.eye; p.speed = 0; p.crouching = s.eye < 1;
  p.lookLimit = { yaw: s.yaw, range: s.look.range, pmin: -s.look.down, pmax: s.look.up };
  p.hiding = { kind: s.kind, muffle: s.door ? 0.75 : 0.3, spot: s }; document.body.classList.add('hid');
  if (s.set) s.set(s.k = s.shut || 0);
}
function aimCam(x, y, z, yaw, pitch, roll = 0) {
  const c = G.cam, h = G.player.huddle; if (h) { x += h.x * Math.cos(yaw); z -= h.x * Math.sin(yaw); y += h.y; pitch += h.pitch; yaw += h.yaw; roll += h.roll; }
  c.position.set(x, y, z); c.rotation.order = 'YXZ'; c.rotation.set(pitch, yaw, roll); c.updateMatrixWorld();
  G.player.fwd.set(0, 0, -1).applyQuaternion(c.quaternion);
}

export function leave(o = {}) {
  const s = HIDING.inside, p = G.player; if (HIDING.state !== 'in' || s.tearing) return false;
  const slow = o.slow ?? ['ControlLeft', 'ControlRight', 'KeyC'].some((c) => input.down(c));
  Object.assign(HIDING, { state: 'leaving', t: 0 });
  const end = s.outYaw ?? (s.inYaw === undefined ? s.yaw : wrap(s.inYaw + Math.PI)), low = !!(p.zone && p.zone.crouchAt && p.zone.crouchAt(s.front, p));
  p.hiding = null; p.lookLimit = null; p.forced = null; document.body.classList.remove('hid');
  G.noise(s.mid.x, s.y, s.mid.z, slow ? 3 : 7, 'hide');
  // (a chair or a wall can keep you a little off it)
  const c = p.zone && p.zone.collide ? p.zone.collide(s.front.x, s.front.z, p.r, s.y) : null, back = c ? { x: c[0], z: c[1] } : s.front;
  const mv = wayOut(s, p, slow ? 1.3 : 1, low ? 0.98 : STAND, Math.abs(angDiff(p.yaw, end)) > 1.3 ? end : p.yaw, freeHand(), back), snd = [...mv.sounds]; HIDING.dur = mv.dur; HIDING.move = null;
  emit('hide:leave', { spot: s, dur: mv.dur });
  p.camAnim = (dt) => {
    const t = HIDING.t += dt; play(s, mv, t, snd, !slow);
    if (t < mv.dur) return true;
    free(); p.crouching = low; p.crouchT = low ? 1 : 0;
    s.want = s.rest; emit('hide:out', { spot: s });
    return false;
  };
  Object.assign(p.camAnim, HANDS);
  return true;
}
function free() {
  const p = G.player;
  Object.assign(HIDING, { inside: null, state: 'out', t: 0, move: null }); stow();
  p.camAnim = null; p.lockMove = false; p.tucked = false; p.lookLimit = null; p.forced = null; p.noLight = false; p.hiding = null; document.body.classList.remove('hid');
}
// out of it at once, with nothing shown: it has hold of you, or you're starting again
export function release() {
  if (HIDING.state === 'out') return;
  const s = HIDING.inside; free(); if (!s.broken && !s.tearing) s.want = s.rest;
}

// it tears it open: the door goes, all at once, and for good
function burst(s) {
  if (s.set && !s.broken) { s.tearing = 0.0001; s.k0 = s.k; }
  const p = G.player; if (HIDING.inside === s) { p.flinch = 1.3; p.kick = 1; }
}
function wreck(s) { s.broken = true; s.tearing = 0; s.want = null; if (s.set) s.set(s.k = 1.12); if (s.tilt) s.tilt(1); }

// the sound of somebody else (Clyde) at it
export const latch = (s, what, hard = false) => sound(s, what, hard);

let fill = null; const _r = new THREE.Vector3();
export function update(dt) {
  const p = G.player, s = HIDING.inside, N = HIDING.next;
  // (waiting for Clyde to be out of the one you want. You've walked off, or something else has happened: never mind)
  if (N) { if ((N.t += dt) > 2.5 || !p || Math.hypot(p.pos.x - N.s.front.x, p.pos.z - N.s.front.z) > 1.9 || !can(N.s)) HIDING.next = null; else if (!N.s.taken) enter(N.s); }
  for (const q of HIDING.spots) {
    // (you only ever open one of a pair: torn open, or opened by somebody else, they both go)
    if (q.solo && HIDING.inside !== q && q.k <= q.rest + 1e-3) q.solo = null; else if (q.solo && (q.tearing || q.taken)) q.solo.w = Math.max(0, q.solo.w - 6 * dt);
    if (q.small && p) { const near = Math.abs(p.pos.y - q.y) < 3 && Math.hypot(p.pos.x - q.mid.x, p.pos.z - q.mid.z) < 9; if (near !== q.near) { q.near = near; for (const m of q.small) m.visible = near; } }
    if (q.tearing) {
      q.tearing += dt; const u = clamp(q.tearing / 0.33, 0, 1);
      q.set(lerp(q.k0, 1.12, u * u * (3 - 2 * u)) + (u < 1 ? Math.sin(u * 50) * 0.02 : 0)); if (q.tilt) q.tilt(clamp((u - 0.4) / 0.6, 0, 1));
      if (u >= 1) wreck(q);
    } else if (q.want !== null && q.set) {
      q.k += clamp(q.want - q.k, -(q.rate || 1.6) * dt, (q.rate || 1.6) * dt); q.set(q.k); if (Math.abs(q.k - q.want) < 1e-3) q.want = null;
    }
  }
  if (HIDING.state === 'in') {
    HIDING.t += dt;
    if (HIDING.move) { HIDING.moveT += dt; HIDING.move.hands(HIDING.moveT, { x: G.cam.position.x, y: G.cam.position.y, z: G.cam.position.z, yaw: p.yaw, bend: 0 }); if (HIDING.moveT > HIDING.move.last) { HIDING.move = null; stow(); } } // (your hand coming down off the door)
    // your head moves a little with where you look, the way you'd find the gap to see through
    const off = angDiff(s.yaw, p.yaw), q = -Math.sin(clamp(off, -1.4, 1.4)) * s.look.lean;
    _r.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); p.pos.set(s.at.x + _r.x * q, s.y, s.at.z + _r.z * q);
    // round to the back of a desk: down on your elbows, to see out under its panel
    if (s.low) { const b = smooth(clamp((Math.abs(off) - 1.25) / 0.9, 0, 1)); p.forced = lerp(s.eye, s.low.eye, b); p.pos.x += Math.sin(s.yaw) * -s.low.fwd * b; p.pos.z += Math.cos(s.yaw) * -s.low.fwd * b; }
    if (!s.tearing && G.state === 'play' && !G.ui.reading && !G.ui.invOpen) {
      G.interact.target = outItem(s); G.ui.setReticle(0, 0);
      if (HIDING.t > OUT_AT && input.hit('KeyE')) leave();
    }
  }
  // dark in there, and the more so for your own light being out: the picture closes in round the gap you see through
  // (on the way in and out, by how far along that is: play(), above. Here, what's left over if you were hauled out of it)
  if (HIDING.state === 'out') { const F = G.flashlight; HIDING.k = damp(HIDING.k, 0, 6, dt); HIDING.eyes = damp(HIDING.eyes || 0, 0, 6, dt); if (HIDING.k < 0.004) HIDING.k = HIDING.eyes = 0; if (F && F.hush) F.hush = HIDING.k; }
  if (G.renderer) G.renderer.uniforms.huddle.value = HIDING.k;
  // and with your own light out, your eyes make out what's outside about as well as it showed you, never better: it isn't the room that
  // gets darker, only the edges of what you see
  if (!fill && G.lights) fill = G.lights.add({ level: 0, pos: new THREE.Vector3(0, -99, 0), color: 0xa9b8c8, intensity: 0, dist: 9, on: () => HIDING.eyes > 0.01 && !!HIDING.last, flicker: 'steady' });
  if (s) HIDING.last = s;
  if (fill && HIDING.last) {
    const q = HIDING.last, a = q.low && s ? p.yaw : q.yaw; fill.level = q.level; fill.intensity = (G.hideLight ?? 28) * HIDING.eyes; fill.strike = 0;
    fill.pos.set(q.at.x - Math.sin(a) * 2.4, q.y + 2.3, q.at.z - Math.cos(a) * 2.4);
  }
  shiver(dt, p);
}
// how you sit there: breathing hard and trying not to, no two breaths the same, and a shiver that comes and goes. Worse at first if
// you ran in. (What's outside has no say in it: it would tell you where the thing is)
const S = { t: 0, len: 1, from: 0, to: 0, calm: 1, v: 0, burst: 0, wait: 1, n: [0, 0, 0], w: [0, 0, 0] };
function shiver(dt, p) {
  if (!p) return; const k = HIDING.k; if (!k) { p.huddle = null; S.calm = 1; return; }
  const h = p.huddle || (p.huddle = { x: 0, y: 0, pitch: 0, yaw: 0, roll: 0 }), R = Math.random;
  S.calm = damp(S.calm, 0.55, 0.12, dt);
  if ((S.t += dt) >= S.len) { S.t = 0; S.from = S.to; const up = S.to < 0.5; S.to = up ? 0.65 + R() * 0.45 : R() * 0.16; S.len = (up ? 0.42 + R() * 0.3 : 0.55 + R() * 0.6) * (1.55 - 0.55 * S.calm) + (R() < 0.12 ? 0.6 : 0); }
  const b = lerp(S.from, S.to, smooth(S.t / S.len));
  if ((S.wait -= dt) <= 0) { S.burst = 0.5 + R() * 0.7; S.wait = 0.9 + R() * 3.2; }
  S.burst = damp(S.burst, 0, 1.9, dt);
  // the shiver: a small push somewhere new each time, pulled back to still
  for (let i = 0; i < 3; i++) { S.w[i] += ((R() - 0.5) * 900 * (0.25 + S.burst) - S.n[i] * 1500 - S.w[i] * 26) * Math.min(dt, 0.02); S.n[i] += S.w[i] * Math.min(dt, 0.02); }
  if (G.renderer) G.renderer.uniforms.gasp.value = b;
  const c = k * S.calm, [a, e, f] = S.n;
  h.y = c * (b * 0.011 + e * 0.004); h.x = c * a * 0.005; h.pitch = c * (b * 0.010 + e * 0.006); h.yaw = c * a * 0.006; h.roll = c * ((b - 0.4) * 0.007 + f * 0.006);
}
// (what E does in there, for as long as it would do it, down out of the way of what you see through)
const OUT_AT = 0.3, _out = { verb: 'Exit', radius: 0.12, low: true, by: 'tbUse', use: () => leave(), quiet: () => HIDING.t <= OUT_AT };
function outItem(s) { const a = G.player.yaw; _out.pos = _out.pos || new THREE.Vector3(); _out.pos.set(s.at.x - Math.sin(a) * 0.6, s.y + s.eye - 0.16, s.at.z - Math.cos(a) * 0.6); return _out; }

// kept: the one you're in, and the ones it has torn open
let back = null;
keep('hiding', {
  busy: () => HIDING.state === 'entering' || HIDING.state === 'leaving' || HIDING.spots.some((s) => s.tearing),
  save: () => { const b = HIDING.spots.filter((s) => s.broken).map((s) => s.id), i = HIDING.state === 'in' ? HIDING.inside.id : undefined; const f = i && HIDING.inside.front; return b.length || i ? { b, i, f: f ? [+f.x.toFixed(2), +f.z.toFixed(2)] : undefined, l: HIDING.light ? 1 : 0 } : undefined; },
  load: (d) => { back = d; for (const s of HIDING.spots) if ((d.b || []).includes(s.id)) wreck(s); },
});
// once you're stood where you were (save.js)
HIDING.restore = () => {
  const d = back, p = G.player, s = d && d.i && HIDING.spots.find((q) => q.id === d.i); back = null; if (!d || !d.i) return;
  // (that one's gone, or stands somewhere else now: out on the floor by it)
  if (!s || s.broken) { p.forced = null; p.eye = STAND; const g = p.zone && p.zone.floor && p.zone.floor.grid, at = d.f || [p.pos.x, p.pos.z], w = g && g.nearestWalkable(at[0], at[1], 3); if (w) { p.pos.x = (w[0] + 0.5) / 5; p.pos.z = (w[1] + 0.5) / 5; } return; }
  const y = p.yaw, t = p.pitch, r = p.stamina; settle(s); p.stamina = r; HIDING.light = !!d.l; G.flashlight.on = false;
  p.yaw = Math.abs(angDiff(s.yaw, y)) <= s.look.range ? y : s.yaw; p.pitch = clamp(t, -s.look.down, s.look.up);
};
