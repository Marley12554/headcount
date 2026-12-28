// Places to hide in: a list of them, which one you're in, and getting in and out. (Built by each floor with the pieces in
// levels/hideouts.js, which call hide().) How the monster takes them is its own business (src/monster): this says when you
// can be seen, on the way in and out, and when you can't, shut in. It never tells anyone where you are.
//
// a place: { id, kind, level, front: {x, z} (the floor right outside: you go in and come out from here, and it stands here),
//   at: {x, y, z} (your feet), eye (height of your eyes in there), yaw (the way you look out), door (it has one that can be
//   torn open), look: { range, up, down, lean }, set(k) (its door: 0 shut .. 1 open), rest (how far open it stands on its own),
//   taken ('clyde' while he's in it), broken (torn open once: no use to anybody) }
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { emit } from './events.js';
import { keep } from './save.js';
import { clamp, lerp, damp, smooth, angDiff } from '../util.js';

export const HIDING = { spots: [], inside: null, state: 'out', t: 0, dur: 0, k: 0, release, enter, leave, update, can, swing }; // state: 'out' | 'entering' | 'in' | 'leaving'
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
  s.mid = mid;
  s.item = floor.interact({
    pos: mid, radius: s.markR || 0.35, reach: s.reach || 1.9, verb: 'Hide', spot: s, bias: s.door ? 0 : 0.25, hlObj: s.obj || null, enabled: () => can(s),
    hitTest: (e, d) => boxHit(h, floor.y, e, d),
    use: () => enter(s),
  });
  return s;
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
  if (HIDING.state !== 'out' || s.broken || s.taken || s.tearing || G.state !== 'play' || !p || p.camAnim || p.lockMove || G.atWork) return false;
  return !(mo && ['kill', 'carry', 'take'].includes(mo.state));
}

const sound = (s, what, hard) => {
  const A = G.audio; if (!A || !A.ok) return;
  const pos = { x: s.mid.x, y: s.y + 1.1, z: s.mid.z }, own = 'hide' + what;
  if (A.sounds[own]) { A.play(own, { pos, kind: s.kind, mat: s.mat || 'metal', hard, occl: 0 }); return; }
  if (!s.door) { A.play('bag', { pos, vol: 0.8 }); return; }
  A.play('door', { what: what === 'Open' ? 'open' : 'shut', kind: 'wood', pos, vol: hard ? 0.7 : 0.35, dur: 0.35, quiet: !hard });
};

export function enter(s) {
  if (!can(s)) return false;
  const p = G.player, slow = p.crouching, hurry = p.speed > 3;
  Object.assign(HIDING, { inside: s, state: 'entering', t: 0, dur: slow ? 0.9 : hurry ? 0.65 : 0.8 });
  s.uses = (s.uses || 0) + 1; HIDING.n = (HIDING.n || 0) + 1;
  p.lockMove = true; p.tucked = true; p.vel.set(0, 0); p.speed = 0;
  HIDING.light = !!(G.flashlight && G.flashlight.on); if (HIDING.light) G.flashlight.toggle(false); p.noLight = true;
  const e0 = p.eyePos(new THREE.Vector3()), y0 = p.yaw, t0 = p.pitch, D = HIDING.dur, x0 = p.pos.x, z0 = p.pos.z;
  const face = s.inYaw ?? wrap(s.yaw + Math.PI); // which way you go in
  let shut = false;
  sound(s, 'Open', hurry); G.noise(s.mid.x, s.y, s.mid.z, slow ? 3 : hurry ? 9 : 4.5, 'hide');
  emit('hide:enter', { spot: s, dur: D });
  p.camAnim = (dt) => {
    HIDING.t += dt; const u = clamp(HIDING.t / D, 0, 1), a = smooth(clamp(u / 0.4, 0, 1)), b = smooth(clamp((u - 0.3) / 0.5, 0, 1));
    if (s.set) s.set(s.k = u < 0.3 ? lerp(s.rest, 1, smooth(u / 0.3)) : u < 0.7 ? 1 : lerp(1, s.shut || 0, smooth((u - 0.7) / 0.3)));
    // up to it, then in; turning to face out as you go
    const fx = lerp(x0, s.front.x, a * 0.8), fz = lerp(z0, s.front.z, a * 0.8), x = lerp(fx, s.at.x, b), z = lerp(fz, s.at.z, b);
    const y = lerp(e0.y, s.y + s.eye, smooth(clamp((u - (s.eye < 1 ? 0.05 : 0.3)) / 0.6, 0, 1)));
    const y1 = y0 + angDiff(y0, face) * a, yaw = y1 + angDiff(face, s.yaw) * smooth(clamp((u - 0.35) / 0.6, 0, 1));
    p.pos.set(x, s.y, z); p.yaw = wrap(yaw); p.pitch = lerp(t0, 0, a) + Math.sin(u * Math.PI) * (s.eye < 1 ? -0.12 : -0.05); p.eye = y - s.y;
    aimCam(x, y, z, p.yaw, p.pitch, Math.sin(u * Math.PI * 2) * 0.02);
    if (!shut && u > 0.86) { shut = true; sound(s, 'Shut', hurry); }
    if (u < 1) return true;
    settle(s); emit('hide:in', { spot: s });
    return false;
  };
  return true;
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
  const c = G.cam; c.position.set(x, y, z); c.rotation.order = 'YXZ'; c.rotation.set(pitch, yaw, roll); c.updateMatrixWorld();
  G.player.fwd.set(0, 0, -1).applyQuaternion(c.quaternion);
}

export function leave(o = {}) {
  const s = HIDING.inside, p = G.player; if (HIDING.state !== 'in' || s.tearing) return false;
  const slow = o.slow ?? ['ControlLeft', 'ControlRight', 'KeyC'].some((c) => input.down(c)), D = slow ? 0.8 : 0.55;
  Object.assign(HIDING, { state: 'leaving', t: 0, dur: D });
  const y0 = p.yaw, t0 = p.pitch, e0 = p.eye, x0 = p.pos.x, z0 = p.pos.z, end = s.outYaw ?? (s.inYaw === undefined ? s.yaw : wrap(s.inYaw + Math.PI)), low = !!(p.zone && p.zone.crouchAt && p.zone.crouchAt(s.front, p));
  p.hiding = null; p.lookLimit = null; p.forced = null; document.body.classList.remove('hid');
  sound(s, 'Open', !slow); G.noise(s.mid.x, s.y, s.mid.z, slow ? 3 : 7, 'hide');
  emit('hide:leave', { spot: s, dur: D });
  p.camAnim = (dt) => {
    HIDING.t += dt; const u = clamp(HIDING.t / D, 0, 1), m = smooth(clamp((u - 0.2) / 0.8, 0, 1));
    if (s.set) s.set(s.k = lerp(s.shut || 0, 1, smooth(clamp(u / 0.35, 0, 1))));
    const x = lerp(x0, s.front.x, m), z = lerp(z0, s.front.z, m), y = lerp(e0, low ? 0.98 : STAND, smooth(clamp((u - 0.35) / 0.65, 0, 1)));
    p.pos.set(x, s.y, z); p.yaw = wrap(y0 + angDiff(y0, Math.abs(angDiff(y0, end)) > 1.3 ? end : y0) * m); p.pitch = lerp(t0, 0, m); p.eye = y;
    aimCam(x, s.y + y, z, p.yaw, p.pitch);
    if (u < 1) return true;
    const L = HIDING.light; free(); if (L && G.flashlight && !G.flashlight.on) G.flashlight.toggle(true);
    s.want = s.rest; emit('hide:out', { spot: s });
    return false;
  };
  return true;
}
function free() {
  const p = G.player;
  Object.assign(HIDING, { inside: null, state: 'out', t: 0 });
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

// somebody else (Clyde) opening one and shutting it: open to 1, hold, and back
export function swing(s, sec = 0.9, hard = false) { if (s.broken || s.tearing || HIDING.inside === s) return; s.swing = { t: 0, sec }; sound(s, 'Open', hard); }

let fill = null; const _r = new THREE.Vector3();
export function update(dt) {
  const p = G.player, s = HIDING.inside;
  for (const q of HIDING.spots) {
    if (q.small && p) { const near = Math.abs(p.pos.y - q.y) < 3 && Math.hypot(p.pos.x - q.mid.x, p.pos.z - q.mid.z) < 9; if (near !== q.near) { q.near = near; for (const m of q.small) m.visible = near; } }
    if (q.tearing) {
      q.tearing += dt; const u = clamp(q.tearing / 0.33, 0, 1);
      q.set(lerp(q.k0, 1.12, u * u * (3 - 2 * u)) + (u < 1 ? Math.sin(u * 50) * 0.02 : 0)); if (q.tilt) q.tilt(clamp((u - 0.4) / 0.6, 0, 1));
      if (u >= 1) wreck(q);
    } else if (q.swing) {
      q.swing.t += dt; const u = clamp(q.swing.t / q.swing.sec, 0, 1); q.set && q.set(q.k = lerp(q.rest, 1, Math.sin(u * Math.PI)));
      if (u >= 1) { q.swing = null; q.want = q.rest; sound(q, 'Shut', false); }
    } else if (q.want !== null && q.set) {
      q.k += clamp(q.want - q.k, -1.6 * dt, 1.6 * dt); q.set(q.k); if (Math.abs(q.k - q.want) < 1e-3) q.want = null;
    }
  }
  if (HIDING.state === 'in') {
    HIDING.t += dt;
    // your head moves a little with where you look, the way you'd find the gap to see through
    const off = angDiff(s.yaw, p.yaw), q = -Math.sin(clamp(off, -1.4, 1.4)) * s.look.lean;
    _r.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); p.pos.set(s.at.x + _r.x * q, s.y, s.at.z + _r.z * q);
    if (!s.tearing && G.state === 'play' && !G.ui.reading && !G.ui.invOpen) {
      G.interact.target = outItem(s); G.ui.setReticle(0, 0);
      if (HIDING.t > 0.3 && input.hit('KeyE')) leave();
    }
  }
  // your eyes get used to the dark in there
  const want = HIDING.state === 'in' ? 1 : 0;
  HIDING.k = damp(HIDING.k, want, want ? 0.9 : 4, dt); if (HIDING.k < 0.002) HIDING.k = 0;
  if (!fill && G.lights) fill = G.lights.add({ level: 0, pos: new THREE.Vector3(0, -99, 0), color: 0xa9b8c8, intensity: 0, dist: 9, on: () => HIDING.k > 0.01 && !!HIDING.last, flicker: 'steady' });
  if (s) HIDING.last = s;
  if (fill && HIDING.last) {
    const q = HIDING.last, a = q.fillYaw ?? q.yaw; fill.level = q.level; fill.intensity = 15 * HIDING.k; fill.strike = 0; // (your eyes, not a lamp: no stutter as it comes up)
    fill.pos.set(q.at.x - Math.sin(a) * 2.2, q.y + 2.3, q.at.z - Math.cos(a) * 2.2);
  }
  if (G.renderer) G.renderer.uniforms.gamma.value = (G.game.gammaBase || 1) * (1 - 0.32 * HIDING.k);
}
// (E's name shows for a moment the first few times, down out of the way; after that you know)
const _out = { verb: 'Get out', radius: 0.12, low: true, use: () => leave(), quiet: () => HIDING.n > 3 || HIDING.t < 0.6 || HIDING.t > 4 };
function outItem(s) { const a = G.player.yaw; _out.pos = _out.pos || new THREE.Vector3(); _out.pos.set(s.at.x - Math.sin(a) * 0.6, s.y + s.eye - 0.16, s.at.z - Math.cos(a) * 0.6); return _out; }

// kept: the one you're in, and the ones it has torn open
let back = null;
keep('hiding', {
  busy: () => HIDING.state === 'entering' || HIDING.state === 'leaving' || HIDING.spots.some((s) => s.tearing),
  save: () => { const b = HIDING.spots.filter((s) => s.broken).map((s) => s.id), i = HIDING.state === 'in' ? HIDING.inside.id : undefined; return b.length || i ? { b, i, l: HIDING.light ? 1 : 0 } : undefined; },
  load: (d) => { back = d; for (const s of HIDING.spots) if ((d.b || []).includes(s.id)) wreck(s); },
});
// once you're stood where you were (save.js)
HIDING.restore = () => {
  const d = back, p = G.player, s = d && d.i && HIDING.spots.find((q) => q.id === d.i); back = null; if (!d || !d.i) return;
  if (!s || s.broken) { p.forced = null; p.eye = STAND; return; }
  const y = p.yaw, t = p.pitch, r = p.stamina; settle(s); p.stamina = r; HIDING.light = !!d.l; G.flashlight.on = false;
  p.yaw = Math.abs(angDiff(s.yaw, y)) <= s.look.range ? y : s.yaw; p.pitch = clamp(t, -s.look.down, s.look.up);
};
