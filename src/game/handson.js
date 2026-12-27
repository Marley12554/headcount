// Work done by hand, standing at it: the generator's panel (levels/genpanel.js), a boarded-up doorway (levels/patch.js), the
// platform's controls (levels/bmuctl.js). Use steps you up to it. There are two ways to work, and the job says which:
//   o.grabs   you take hold of each control yourself, with a finger or the mouse, and it goes where you take it; any of them,
//             any time, one with each finger. Nothing says which is next, and there's no hand of yours to be seen on them (the user)
//   without   it's one button (mouse, Space, or a finger anywhere), held and let go
// The building goes on round you the whole time, behind your back. A click or a tap on the notepad there holds it up in front
// of you: no work gets done till it's back. The red X at the top right corner of the work, in the same place whatever's up,
// takes you off (the user: a button you click or tap, not a key, and walking keys do nothing). With a mouse there's a cursor
// for it, drawn by the game: the page keeps hold of the mouse, so there's nothing to win back afterwards.
import { view } from './view.js';
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { clamp, damp, lerp, angDiff } from '../util.js';

export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// how far to either side you can see, from the middle (radians)
export const halfW = () => Math.atan(Math.tan(G.cam.fov * Math.PI / 360) * G.cam.aspect);

// ---------------- standing at it ----------------
// o.stand [x, z]     where your feet are (world)
// o.off [x0, x1, z0, z1]  how far from there you can be when you step off it
// o.eye(dt, out)     where your eyes are: x, y, z, yaw, pitch
// o.dim, o.dimTo     how far your light is turned down for it, so its hot spot doesn't bleach what you're working on,
//                    and out to what distance
// o.corner [x, y, z]  the top right corner of it, for the X (world), which sits just inside it (inside: 0, astride it)
// o.high              on a touch screen that corner's in the middle of things: the X goes to the top of the view instead
// o.keep [x, y, z]   something on it the X may never cover
// o.work(dt, press, away)  press: the button's held. away: you're reading the pad (or have only just come back from a pause)
// o.grabs            the controls you take hold of. Each: { id, r, at(v), to(v), press }: r how near counts (m; never less than a
//                    thumb on a phone), at where its handle is now (world), to the other end if it's long, press: something you
//                    push and hold, let go of if your finger slides off it. It's told: held; dy, dz: how far up and to the
//                    right you've taken it since; fresh: you've just taken hold. at.letGo(c) shakes you off it
// o.face [x, y, z]   the way the panel they're on faces (level)
// o.pad              the notepad kept there (jotter.js), to look at while you work. Nothing on the screen ever says how it's
//                    done (the user: the place teaches you, not text): that's for the pad, and the thing itself, to show
// o.done()           true once it's finished and you can be let go
// o.enter(), o.close()   it's begun, it's over (for whatever reason)
// The thing it gives back: open, view, enter, leave; hand (the button) and grip (a control: [dy, dz]) drive it from a test
export function handsOn(o) {
  const base = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, pose = {}, grabs = o.grabs || null, holds = new Map();
  let anim = null, inK = 0, from = null, cuts = 0, hush = 0, grab = false, free = false, heldT = 0; const lens = new THREE.PerspectiveCamera(), corner = new THREE.Vector3(), keep = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  const at = { get open() { return !!anim; }, pad: o.pad, grabs, get reading() { return !!(o.pad && o.pad.up); }, get ready() { return !!anim && inK >= 1; }, hand: undefined, grip: {}, shake: 0, enter, leave, tick, letGo, spot: (id) => { const c = grabs.find((q) => q.id === id); px(c.at(va)); return [va.x, va.y]; }, get view() { return o.eye(0, base); } };
  let spot = null; const padAt = (x, y) => !!spot && x > spot[0] && x < spot[2] && y > spot[1] && y < spot[3] && !(grabs && ctlAt(x, y));

  // ---- taking hold of things ----
  const px = (v) => { v.project(lens); v.x = (v.x + 1) / 2 * view.w; v.y = (1 - v.y) / 2 * view.h; return v; };
  // which control is under a point on the screen: the nearest one near enough
  function ctlAt(x, y) {
    let best = null, bd = 1;
    for (const c of grabs) {
      c.at(va); const d0 = va.distanceTo(lens.position), R = Math.max(c.r * view.h / (2 * d0 * Math.tan(lens.fov * Math.PI / 360)), input.touchMode ? 31 : 13); px(va); let qx = va.x, qy = va.y;
      if (c.to) { px(c.to(vb)); const ex = vb.x - va.x, ey = vb.y - va.y, k = clamp(((x - va.x) * ex + (y - va.y) * ey) / (ex * ex + ey * ey || 1), 0, 1); qx += ex * k; qy += ey * k; }
      const d = Math.hypot(x - qx, y - qy) / R; if (d < bd) { bd = d; best = c; } c._R = R;
    }
    return best;
  }
  // where a point on the screen is on the panel, at the depth of what was taken hold of: up, and to the right
  const spotOn = (x, y, c) => { const n = o.face, d = va.set(x / view.w * 2 - 1, 1 - y / view.h * 2, 0.5).unproject(lens).sub(lens.position), e = lens.position, t = (c.p0[0] * n[0] + c.p0[2] * n[2] - e.x * n[0] - e.z * n[2]) / (d.x * n[0] + d.z * n[2]); return [e.y + d.y * t, (e.x + d.x * t) * n[2] - (e.z + d.z * t) * n[0]]; };
  function letGo(c) { for (const [k, h] of holds) if (h.c === c) holds.delete(k); c.held = false; c.fresh = false; }
  const dropAll = () => { holds.clear(); if (grabs) for (const c of grabs) { c.held = false; c.fresh = false; } };
  function hold() {
    const mouse = input.mouseDown, where = (id) => (id === 'm' ? (mouse ? [G.ui.vcx * view.w, G.ui.vcy * view.h] : null) : input.workPts.get(id)); for (const c of grabs) c.fresh = false;
    for (const [id, h] of [...holds]) if (!where(id)) letGo(h.c);
    for (const [id, x, y] of input.workDowns.splice(0)) {
      if (holds.has(id)) letGo(holds.get(id).c); const c = ctlAt(x, y); if (!c || c.held) continue; // (somewhere with nothing to hold: nothing comes of it, wherever it's dragged to)
      c.at(va); c.p0 = [va.x, va.y, va.z]; c.held = c.fresh = true; c.dy = c.dz = 0; const [u, v] = spotOn(x, y, c); holds.set(id, { c, u, v });
    }
    for (const [id, h] of [...holds]) {
      const q = where(id); if (!q) continue; // (down and up between two frames is still a touch of it: let go of on the next)
      const [u, v] = spotOn(q[0], q[1], h.c); h.c.dy = u - h.u; h.c.dz = v - h.v;
      if (h.c.press) { px(h.c.at(va)); if (Math.hypot(q[0] - va.x, q[1] - va.y) > h.c._R * 1.5) letGo(h.c); }
    }
    for (const c of grabs) { const g = at.grip[c.id]; if (g) { c.fresh = !c.held; c.held = c.byGrip = true; c.dy = g[0]; c.dz = g[1] || 0; } else if (c.byGrip) { c.byGrip = false; letGo(c); } }
  }

  function enter() {
    const p = G.player, c = G.cam;
    from = { x: c.position.x, y: c.position.y, z: c.position.z, yaw: p.yaw, pitch: p.pitch, px: p.pos.x, pz: p.pos.z }; inK = 0; at.shake = 0; dropAll();
    cuts = input.cuts; hush = 0; grab = false; if (o.pad) o.pad.hint();
    if (o.enter) o.enter(); o.eye(0, base);
    if (G.flashlight) G.flashlight.q.copy(c.quaternion);
    input.setWork(true); input.runLatch = false; input.crouchLatch = false; p.vel.set(0, 0);
    p.camAnim = anim = frame; anim.keeps = true; anim.hands = 'left'; anim.dim = o.dim ?? 0.6; anim.dimTo = o.dimTo ?? 1.4;
    G.atWork = at; G.ui.work(true); spot = null; input.onPad = padAt;
  }
  function close() { anim = null; dropAll(); if (G.atWork === at) G.atWork = null; input.setWork(false); input.onPad = null; if (o.pad) o.pad.set(false); G.ui.work(false); if (o.close) o.close(); }
  // off it at once, still facing it
  function leave() {
    const p = G.player, c = G.cam, [x0, x1, z0, z1] = o.off; if (!anim) return; if (p.camAnim === anim) p.camAnim = null;
    p.setPose(clamp(c.position.x, x0, x1), p.pos.y, clamp(c.position.z, z0, z1), pose.yaw ?? base.yaw, clamp(pose.pitch ?? 0, -1.4, 1.4)); p.eye = c.position.y - p.pos.y; p.roll = 0; close();
  }
  function frame(dt) {
    const p = G.player, c = G.cam;
    if (G.state !== 'play') { close(); return false; }
    // the red X takes you off it, at once, and nothing else you can press does: walking keys do nothing here. It sits at the
    // top right corner of the thing, where that is when you're facing the work
    o.eye(0, base); lens.fov = c.fov; lens.aspect = c.aspect; lens.updateProjectionMatrix(); lens.position.set(base.x, base.y, base.z); lens.rotation.set(base.pitch, base.yaw, 0, 'YXZ'); lens.updateMatrixWorld(); corner.set(...o.corner).project(lens);
    const onX = G.ui.workX(dt, corner.x, corner.y, o.inside ?? 1, o.keep ? keep.set(...o.keep).project(lens) : null, !!o.high && input.touchMode);
    if (input.workBack) { input.workBack = false; input.clicked = false; leave(); return false; }
    const held = !!(at.hand !== undefined ? at.hand : input.down('Space') || input.mouseDown || (input.workTouch || {}).act); let press = held;
    // let go and pressed again between two frames: that's still letting go, so there's one frame of it
    const began = input.workFresh, fresh = held && began; input.workFresh = false; if (fresh) press = false;
    // (cut off by a pause, or the window losing the keyboard: that isn't you letting go, so nothing comes of it, and the page stays up)
    if (cuts !== input.cuts) { cuts = input.cuts; hush = 0.35; free = true; dropAll(); } if (hush > 0) hush -= dt;
    // the pad: up on a click or a tap on it, back on the next, or when you let go if you held on to it
    if (input.padTap && performance.now() - input.padTap.t > 320) input.padTap = null;
    if (o.pad && inK >= 1) {
      const P = o.pad; if (fresh && !P.up) grab = false;
      if (P.up) {
        if (!held) { if (!free && heldT > 0.35) P.set(false); free = true; } else if (!free) heldT += dt; // (free: you've let go since it came up)
        if (input.clicked || input.workPad || began || (held && free)) { P.set(false); grab = true; }
      } else if (input.workPad) { P.set(true); heldT = 0; free = false; grab = true; }
      if (!held && !P.up) grab = false; if (grab || P.up) press = false; // (what brought it up, or put it back, isn't work)
    }
    input.workPad = false; input.padUp = !!(o.pad && o.pad.up);
    if (input.padTap) press = false;
    inK = Math.min(1, inK + dt / 0.42); const e = ease(inK), off = hush > 0 || !!(o.pad && (o.pad.up || o.pad.k > 0.3)), over = o.over && o.over();
    if (grabs) { if (input.padUp || over) { dropAll(); input.workDowns.length = 0; } else if (inK >= 1) hold(); }
    o.work(dt, inK >= 1 && press && !off && !over, off);
    if (o.done(dt)) { leave(); return false; }
    o.eye(dt, base);
    // stepping up to it from where you stood
    const x = lerp(from.x, base.x, e), y = lerp(from.y, base.y, e), z = lerp(from.z, base.z, e); pose.yaw = from.yaw + angDiff(from.yaw, base.yaw) * e; pose.pitch = lerp(from.pitch, base.pitch, e);
    p.pos.x = lerp(from.px, o.stand[0], e); p.pos.z = lerp(from.pz, o.stand[1], e); p.stillT += dt;
    at.shake = damp(at.shake, 0, 7, dt); const s = at.shake + (p.encShake || 0); p.flinch = damp(p.flinch || 0, 0, 5, dt);
    c.position.set(x, y, z); c.rotation.order = 'YXZ'; c.rotation.set(pose.pitch + (Math.random() - 0.5) * s + (p.flinch ** 2) * 0.035, pose.yaw + (Math.random() - 0.5) * s, 0); c.updateMatrixWorld();
    p.yaw = pose.yaw; p.pitch = pose.pitch; p.fwd.set(0, 0, -1).applyQuaternion(c.quaternion);
    // (the cursor swells over anything it can take hold of)
    const mx = G.ui.vcx * view.w, my = G.ui.vcy * view.h; let over_ = false;
    if (o.pad) { spot = inK >= 1 && !o.pad.up ? o.pad.rect(c) : null; const q = !input.touchMode && !onX && padAt(mx, my); over_ = q || o.pad.up; o.pad.draw(dt, c, q); }
    G.ui.vcOn(over_ || (!!grabs && !input.touchMode && !onX && (holds.size > 0 || !!ctlAt(mx, my))));
    return true;
  }
  // every frame, whether you're at it or not: taken off it by something else (caught, woken up in the safe room)?
  function tick(dt = 0) { if (anim && G.player.camAnim !== anim) close(); if (!anim && o.pad && o.pad.k > 0) o.pad.draw(dt, G.cam, false); return !!anim; }
  return at;
}
