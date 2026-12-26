// Work done by hand, standing at it: the generator's panel (levels/genpanel.js), a boarded-up doorway (levels/patch.js), the
// platform's controls (levels/roof.js). Use steps you up to it; from there it's one button (mouse, Space, or a thumb on the
// middle of the screen), held and let go. The building goes on round you the whole time. Q and E (or a thumb on either side
// of the screen) look back over that shoulder for as long as they're held: your hand can't work while you look, but looking
// never costs you the job. A click or a tap on the notepad there holds it up in front of you, and that's the same: no work
// gets done till it's back. The red X at the top right corner of the work, in the same place whatever's up, takes you off, facing whichever way you were looking (the user:
// a button you click or tap, not a key, and walking keys do nothing). With a mouse there's a cursor for it, drawn by the game:
// the page keeps hold of the mouse, so there's nothing to win back afterwards.
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { clamp, damp, lerp, angDiff } from '../util.js';

export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------- looking over your shoulder ----------------
// one number, -1 (left) to 1 (right), that goes after where it's asked to be like a weight on a damped spring, worked out
// exactly for any length of frame: it starts and stops softly, turns back half way without a jolt, and moves the same at
// 20 frames a second as at 120
export class Peek {
  constructor() { this.x = 0; this.v = 0; }
  to(target, dt, w = 6.2) { const a = this.x - target, b = this.v + w * a, e = Math.exp(-w * dt); this.x = target + (a + b * dt) * e; this.v = (b - w * (a + b * dt)) * e; if (!target && Math.abs(this.x) < 5e-4 && Math.abs(this.v) < 5e-3) this.x = this.v = 0; return this.x; }
}
// where the eyes are for that much of a turn: the head goes round furthest, the shoulders part of the way after it, and your
// weight comes back off the work and over to that side, so the eye travels round and back in an arc.
// base: where they are when you're not looking round. left, right: how far round each look goes, from `front` (the way your
// feet point; base.yaw if it isn't given). most: the furthest the head goes round from the work itself
export function peekPose(k, base, out, { left = 1.45, right = 1.8, front = base.yaw, most = 2.6 } = {}) {
  const s = Math.abs(k), end = k > 0 ? front - right : front + left, a = -clamp(end - base.yaw, -most, most) * s, body = a * 0.42, side = Math.sign(k) * ease(s);
  const yaw = base.yaw - a, y0 = base.yaw;
  const fx = -Math.sin(y0), fz = -Math.cos(y0), rx = Math.cos(y0), rz = -Math.sin(y0); // ahead (the work) and right
  // spine to neck, neck to eyes: 0.07 and 0.09 m
  const bx = -Math.sin(y0 - body), bz = -Math.cos(y0 - body), hx = -Math.sin(yaw), hz = -Math.cos(yaw);
  const nx = base.x - fx * 0.16, nz = base.z - fz * 0.16;
  out.x = nx + bx * 0.07 + hx * 0.09 - fx * 0.12 * ease(s) + rx * 0.05 * side; out.z = nz + bz * 0.07 + hz * 0.09 - fz * 0.12 * ease(s) + rz * 0.05 * side;
  out.y = base.y + (base.rise ?? 0.22) * ease(s) - 0.018 * Math.sin(Math.PI * Math.min(1, s)); // straightening up from the work as you turn
  out.yaw = yaw; out.pitch = lerp(base.pitch, -0.05, ease(s * 1.15)); out.roll = -0.045 * Math.sin(Math.PI * Math.min(1, s)) * Math.sign(k) - 0.02 * side;
  return out;
}

// how far to either side you can see, from the middle (radians)
export const halfW = () => Math.atan(Math.tan(G.cam.fov * Math.PI / 360) * G.cam.aspect);

// ---------------- standing at it ----------------
// o.stand [x, z]     where your feet are (world)
// o.off [x0, x1, z0, z1]  how far from there you can be when you step off it
// o.eye(dt, out)     where your eyes are, not looking round: x, y, z, yaw, pitch (and front, rise: see peekPose)
// o.dim, o.dimTo     how far your light is turned down for it, so its hot spot doesn't bleach what you're working on,
//                    and out to what distance
// o.corner [x, y, z]  the top right corner of it, for the X (world), which sits just inside it (inside: 0, astride it)
// o.high              on a touch screen that corner's in the middle of things: the X goes to the top of the view instead
// o.keep [x, y, z]   something on it the X may never cover
// o.look             { left, right, w }: how far round each look goes, and how briskly (6.2; less is slower)
// o.work(dt, press, away)  press: the button's held. away: you're looking round
// o.pad              the notepad kept there (jotter.js), to look at while you work. Nothing on the screen ever says how it's
//                    done (the user: the place teaches you, not text): that's for the pad, and the thing itself, to show
// o.done()           true once it's finished and you can be let go
// o.enter(), o.close()   it's begun, it's over (for whatever reason)
// The thing it gives back: open, peek, look, view; hand and side drive it from a test; enter, leave
export function handsOn(o) {
  const look = new Peek(), base = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, pose = {};
  let anim = null, inK = 0, from = null, eHeld = false, cuts = 0, hush = 0, grab = false, free = false, edged = false, heldT = 0; const lens = new THREE.PerspectiveCamera(), corner = new THREE.Vector3(), keep = new THREE.Vector3();
  const at = { get open() { return !!anim; }, look, pad: o.pad, get reading() { return !!(o.pad && o.pad.up); }, hand: undefined, side: undefined, shake: 0, enter, leave, tick, get peek() { return look.x; }, get view() { return o.eye(0, base); } };
  let spot = null; const padAt = (x, y) => !!spot && x > spot[0] && x < spot[2] && y > spot[1] && y < spot[3];
  function enter() {
    const p = G.player, c = G.cam;
    from = { x: c.position.x, y: c.position.y, z: c.position.z, yaw: p.yaw, pitch: p.pitch, px: p.pos.x, pz: p.pos.z }; inK = 0; look.x = look.v = 0; eHeld = true; at.shake = 0;
    cuts = input.cuts; hush = 0; grab = false; if (o.pad) o.pad.hint();
    if (o.enter) o.enter(); o.eye(0, base);
    if (G.flashlight) G.flashlight.q.copy(c.quaternion);
    input.setWork(true); input.runLatch = false; input.crouchLatch = false; p.vel.set(0, 0);
    p.camAnim = anim = frame; anim.keeps = true; anim.hands = 'left'; anim.dim = o.dim ?? 0.6; anim.dimTo = o.dimTo ?? 1.4;
    G.atWork = at; G.ui.work(true); spot = null; input.onPad = padAt;
  }
  function close() { anim = null; if (G.atWork === at) G.atWork = null; input.setWork(false); input.onPad = null; if (o.pad) o.pad.set(false); G.ui.work(false); if (o.close) o.close(); }
  // off it at once, facing the way you were looking
  function leave() {
    const p = G.player, c = G.cam, [x0, x1, z0, z1] = o.off; if (!anim) return; if (p.camAnim === anim) p.camAnim = null;
    p.setPose(clamp(c.position.x, x0, x1), p.pos.y, clamp(c.position.z, z0, z1), pose.yaw ?? base.yaw, clamp(pose.pitch ?? 0, -1.4, 1.4)); p.eye = c.position.y - p.pos.y; p.roll = pose.roll || 0; close();
  }
  function frame(dt) {
    const p = G.player, c = G.cam;
    if (G.state !== 'play') { close(); return false; }
    // the red X takes you off it, at once, and nothing else you can press does: walking keys do nothing here. It sits at the
    // top right corner of the thing, where that is when you're facing the work, and stays there while you look round
    o.eye(0, base); lens.fov = c.fov; lens.aspect = c.aspect; lens.updateProjectionMatrix(); lens.position.set(base.x, base.y, base.z); lens.rotation.set(base.pitch, base.yaw, 0, 'YXZ'); lens.updateMatrixWorld(); corner.set(...o.corner).project(lens);
    const onX = G.ui.workX(dt, corner.x, corner.y, o.inside ?? 1, o.keep ? keep.set(...o.keep).project(lens) : null, !!o.high && input.touchMode); if (onX && input.clicked) input.workBack = true;
    if (input.workBack) { input.workBack = false; input.clicked = false; leave(); return false; }
    if (!input.down('KeyE')) eHeld = false;
    const I = input.workTouch || {}, L = input.down('KeyQ') || I.L, R = (input.down('KeyE') && !eHeld) || I.R;
    const side = at.side !== undefined ? at.side : (R ? 1 : 0) - (L ? 1 : 0), held = !!(at.hand !== undefined ? at.hand : input.down('Space') || input.mouseDown || I.act); let press = held;
    // let go and pressed again between two frames: that's still letting go, so there's one frame of it
    const edge = !!(input.clicked || input.hit('Space') || input.workFresh), fresh = held && edge && !edged; edged = edge; input.workFresh = false; if (fresh) press = false;
    // the pad: up on a click or a tap on it, back on the next, or when you let go if you held on to it, or if you look round
    if (input.padTap && performance.now() - input.padTap.t > 320) input.padTap = null;
    if (o.pad && inK >= 1) {
      const P = o.pad; if (fresh && !P.up) grab = false;
      if (P.up) {
        if (!held) { if (!free && heldT > 0.35) P.set(false); free = true; } else if (!free) heldT += dt; // (free: you've let go since it came up)
        if (input.clicked || input.workPad || side || (held && free)) { P.set(false); grab = true; }
      } else if (input.workPad || (input.clicked && !onX && padAt(G.ui.vcx * innerWidth, G.ui.vcy * innerHeight))) { P.set(true); heldT = 0; free = false; grab = true; }
      if (!held && !P.up) grab = false; if (grab || P.up) press = false; // (what brought it up, or put it back, isn't work)
    }
    input.workPad = false; input.padUp = !!(o.pad && o.pad.up);
    if (input.padTap) press = false;
    inK = Math.min(1, inK + dt / 0.42); const e = ease(inK), k = look.to(inK < 1 ? 0 : side, dt, o.look.w), away = Math.abs(k) > 0.06 || side !== 0 || !!(o.pad && (o.pad.up || o.pad.k > 0.3));
    if (side) G.ui.peeked();
    // (cut off by a pause, or the window losing the keyboard: that isn't you letting go, so nothing comes of it)
    if (cuts !== input.cuts) { cuts = input.cuts; hush = 0.35; } if (hush > 0) hush -= dt; const off = away || hush > 0;
    const over = o.over && o.over(); o.work(dt, inK >= 1 && press && !off && !over, off);
    if (o.done(dt) && Math.abs(k) < 0.01) { leave(); return false; }
    peekPose(k, o.eye(dt, base), pose, { ...o.look, front: base.front });
    // stepping up to it from where you stood
    const x = lerp(from.x, pose.x, e), y = lerp(from.y, pose.y, e), z = lerp(from.z, pose.z, e); pose.yaw = from.yaw + angDiff(from.yaw, pose.yaw) * e; pose.pitch = lerp(from.pitch, pose.pitch, e); pose.roll *= e;
    p.pos.x = lerp(from.px, o.stand[0], e); p.pos.z = lerp(from.pz, o.stand[1], e); p.stillT += dt;
    at.shake = damp(at.shake, 0, 7, dt); const s = at.shake + (p.encShake || 0); p.flinch = damp(p.flinch || 0, 0, 5, dt);
    c.position.set(x, y, z); c.rotation.order = 'YXZ'; c.rotation.set(pose.pitch + (Math.random() - 0.5) * s + (p.flinch ** 2) * 0.035, pose.yaw + (Math.random() - 0.5) * s, pose.roll); c.updateMatrixWorld();
    p.yaw = pose.yaw; p.pitch = pose.pitch; p.fwd.set(0, 0, -1).applyQuaternion(c.quaternion);
    G.ui.workKeys(Math.abs(k) < 0.12 && !at.reading);
    if (o.pad) { spot = Math.abs(k) < 0.1 && inK >= 1 && !o.pad.up ? o.pad.rect(c) : null; const over = !input.touchMode && !onX && padAt(G.ui.vcx * innerWidth, G.ui.vcy * innerHeight); G.ui.vcOn(over || o.pad.up); o.pad.draw(dt, c, over); }
    return true;
  }
  // every frame, whether you're at it or not: taken off it by something else (caught, woken up in the safe room)?
  function tick(dt = 0) { if (anim && G.player.camAnim !== anim) close(); if (!anim && o.pad && o.pad.k > 0) o.pad.draw(dt, G.cam, false); return !!anim; }
  return at;
}
