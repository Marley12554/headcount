import * as THREE from 'three';
import { G } from './state.js';
import { shaftNear } from './space.js';
import { input } from './input.js';
import { clamp, damp, lerp, angDiff } from '../util.js';

const UP = new THREE.Vector3(0, 1, 0);
// m/s. a walk you can keep up forever, a sprint that's an actual flat-out run
const OWN_WELL = 2.6; // (how much a stairwell answers your own feet)
const WALK = 1.95, RUN = 6.0, CROUCH = 1.05;
const WINDED = 1; // s: run dry, and it's this long before you can run again, whatever you do meanwhile
const FRESH = 2;  // s: asked for this lately, sprint outlasts running dry
const runAmt = (speed) => clamp((speed - WALK) / (RUN - WALK), 0, 1);

export class Player {
  constructor(cam) {
    this.cam = cam;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector2();
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.eye = 1.62; this.crouchT = 0; this.crouching = false;
    this.stamina = 1; this.exhausted = false;
    this.phase = 0; this.lastStepPhase = 0;
    this.lockMove = false; this.lockLook = false;
    this.lookLimit = null;
    this.camAnim = null; // function(dt) -> true while overriding camera
    this.zone = null;
    this.fear = 0; this.shake = 0; this.encShake = 0;
    this.r = 0.3;
    this.speed = 0;
    this.headOff = new THREE.Vector3();
    this.forced = null; // forced eye height (e.g. plenum crawl)
    this.breathT = 0;
    this.stillT = 0;
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.camPos = new THREE.Vector3();
    this.mode = 'walk';
    this.baseFov = cam.fov; this.fovKick = 0; this.kick = 0;
    this.sensitivity = 1;
  }
  setPose(x, y, z, yaw, pitch = 0) {
    this.pos.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.vel.set(0, 0);
  }
  look() {
    const sens = 0.0022 * (input.sens || 1) * (this.lookBack > 0 ? 0 : 1);
    if (!this.lockLook && !this.invLook && !this.wheelLook && !this.camAnim) {
      const turn = input.mdx * sens; this.yaw -= this.lookLimit ? clamp(turn, -1.5, 1.5) : turn; // (held to a side, a flick mustn't come out on the other)
      this.pitch -= input.mdy * sens * (input.invert ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.42);
      if (this.lookLimit) {
        const L = this.lookLimit;
        const d = angDiff(L.yaw, this.yaw);
        if (Math.abs(d) > L.range) this.yaw = L.yaw + Math.sign(d) * L.range;
        this.pitch = clamp(this.pitch, L.pmin, L.pmax);
      }
    }
  }
  update(dt) {
    this.look(); if (this.lookBack > 0) this.lookBack -= dt;
    // movement: read the controls, then the shared body step (the AI partner moves with the same one)
    let mx = 0, mz = 0;
    if (!this.lockMove && !this.camAnim) {
      if (input.down('KeyW') || input.down('ArrowUp')) mz -= 1;
      if (input.down('KeyS') || input.down('ArrowDown')) mz += 1;
      if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
      if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
      if (input.joyX || input.joyY) { mx += input.joyX; mz += input.joyY; }
    }
    // crouch: held by default; with Toggle crouch on, each press of the key flips it (the touch button is
    // always a toggle)
    const crouchKeys = ['ControlLeft', 'ControlRight', 'KeyC'];
    if (input.crouchToggle) { if (crouchKeys.some((c) => input.hit(c))) this.crouchKeyLatch = !this.crouchKeyLatch; }
    else this.crouchKeyLatch = false;
    const keyCrouch = input.crouchToggle ? this.crouchKeyLatch : crouchKeys.some((c) => input.down(c));
    const wantCrouch = !this.lockMove && (keyCrouch || input.crouchLatch);
    // shift is held; the touch button is a toggle
    // run dry and sprint turns itself off, and stays off until you turn it back on: the touch toggle goes off,
    // and a held Shift does nothing until you let go and press it again. Every press counts, always the same way: you
    // run, or if you're winded, you run the moment the breather's over. (Two used to be lost. One let go of and pressed
    // again between two frames never looked let go of. And one made on your last breath ran out with it a moment later: sprint
    // was off again under a key you'd only just pressed, and stayed off, full bar or not, till you thought to let go)
    const shift = input.down('ShiftLeft') || input.down('ShiftRight');
    const again = input.hit('ShiftLeft') || input.hit('ShiftRight');
    if (!shift || again) this.shiftSpent = false;
    this.runAsked = again || input.hit('run') || !(shift || input.runLatch) ? 0 : (this.runAsked || 0) + dt;
    const runHeld = (shift && !this.shiftSpent) || input.runLatch;
    const wasOut = this.exhausted;
    stepBody(this, dt, { mx, mz, crouch: wantCrouch, run: runHeld });
    if (G.partner && !this.tucked) G.partner.keepOff(this, dt); // (Clyde's as solid as you are)
    if (this.exhausted && !wasOut && this.runAsked > FRESH) {
      if (shift) this.shiftSpent = true;
      if (input.runLatch) { input.runLatch = false; const rb = document.getElementById('tbRun'); if (rb) rb.classList.remove('on'); }
    }
    // running yourself dry: a stumble, the head pitching down and to the side, and a moment of slowing
    if (this.exhausted && !wasOut) { this.stumble = 1; this.stumbleSide = Math.random() < 0.5 ? -1 : 1; }
    this.stumble = Math.max(0, (this.stumble || 0) - dt / 0.75);
    // eye height
    const baseEye = this.forced ?? lerp(1.62, 0.98, this.crouchT);
    this.eye = damp(this.eye, baseEye, 12, dt);
    this.updateCamera(dt);
    // winded: shown, not heard (the user had the breathing sound taken out; every version of it is kept,
    // unused, in breath*.js). The edges of the view go soft and grey (never darker), the view heaves with
    // each (silent) breath and sways, slowly, and the hands with it; all of it fades as you recover
    const wantW = Math.min(1, Math.max(0, (0.6 - this.stamina) / 0.6)) * (this.exhausted ? 1 : 0.85);
    this.windK = damp(this.windK || 0, wantW, wantW > (this.windK || 0) ? 2.5 : 1.2, dt);
    if (G.renderer && G.renderer.uniforms.winded) G.renderer.uniforms.winded.value = this.windK;
    this.breathT -= dt;
    if (this.stamina < 0.8 && this.breathT <= 0) {
      const v = Math.min(1, Math.max(0, (0.8 - this.stamina) / 0.8)) * (0.9 + Math.random() * 0.2);
      const j = () => 0.92 + Math.random() * 0.16;
      const inDur = (0.6 - v * 0.18) * j(), exDur = (0.74 - v * 0.2) * j(), gap = 0.03 + Math.random() * 0.05;
      void gap;
      this.heaveIn = inDur; this.heaveOut = exDur; this.heaveT = 0; this.heaveA = 0.3 + v * 0.7;
      this.breathT = (3.0 - v * 1.85) * (0.88 + Math.random() * 0.24);
    }
    if (this.heaveT !== undefined) {
      this.heaveT += dt;
      const a = this.heaveT < this.heaveIn ? Math.sin(0.5 * Math.PI * this.heaveT / this.heaveIn) : Math.max(0, Math.cos(0.5 * Math.PI * Math.min(1, (this.heaveT - this.heaveIn) / this.heaveOut)));
      this.heave = a * this.heaveA;
    }
  }
  footstep() {
    const z = this.zone;
    const surf = z && z.surface ? z.surface(this.pos.x, this.pos.z, this.pos.y) : 'conc';
    const run = this.speed > 3;
    const runT = this.crouching ? 0 : runAmt(this.speed);
    // crouched, the foot is put down rather than dropped: a soft step (see renderStep's soft), and quiet. The
    // ears are half as far from the feet crouched, which on its own makes a step about 2.5 dB louder, so the
    // level here is set by what reaches the ears: a crouched step is about 18 dB under a walking one
    const v = this.crouching ? 0.29 : lerp(0.8, 1.15, runT), soft = this.crouching ? 1 : 0;
    // (sneakers. You hear your own feet, not the building answering them, except in the stairwells: bare concrete, five storeys of it)
    const sh = shaftNear(this.pos, z);
    // left foot, right foot: a hand's width either side, so the steps sit under you rather than in your head
    const foot = this.footN = (this.footN || 0) ^ 1, side = foot ? 0.11 : -0.11;
    const fx = this.pos.x + Math.cos(this.yaw) * side, fz = this.pos.z - Math.sin(this.yaw) * side;
    if (G.audio) G.audio.play('step', { surface: surf, v, run: runT, soft, foot, shoe: 'sneaker', vol: 2.9, pos: { x: fx, y: this.pos.y + 0.05, z: fz }, rev: sh.in ? OWN_WELL : 0.13, spill: sh.in ? 0 : sh.k, st: sh.st, delay: Math.random() * 0.008 });
    // the weight coming down through the body on a hard stride
    if (runT > 0.15) this.kick = Math.max(this.kick, runT);
    // how far the monster hears it, dropping with the sound: a crouched step is about 16 dB under a walking one
    // by the inverse-distance law (5 m against 0.8 m), close to what the ears get
    let r = this.crouching ? 0.8 : run ? 15 : 5;
    if (surf === 'water' || surf === 'puddle') r *= 2.2;
    if (surf === 'metal' || surf === 'raised') r *= 1.3;
    if (surf === 'glass') r *= 2.4;
    if (z && z.noiseMul !== undefined) r *= z.noiseMul;
    G.noise(this.pos.x, this.pos.y, this.pos.z, r, 'step');
  }
  updateCamera(dt) {
    const cam = this.cam;
    // the view widens a little at a flat-out run
    const runT = this.camAnim ? 0 : runAmt(this.speed) * (1 - this.crouchT);
    this.fovKick = damp(this.fovKick, runT * 6, 3.5, dt);
    const fov = this.baseFov + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (this.camAnim) { if (this.camAnim(dt)) return; this.camAnim = null; }
    const sp = Math.min(1, this.speed / 2);
    const amp = lerp(lerp(0.03, 0.068, runT), 0.018, this.crouchT) * sp * (1 + (this.windK || 0) * 0.55);
    this.kick = damp(this.kick, 0, 9, dt);
    const kk = this.kick * this.kick;
    const bobY = (Math.abs(Math.sin(this.phase)) - 0.6) * amp - kk * 0.016;
    const bobX = Math.sin(this.phase) * amp * lerp(0.6, 0.45, runT);
    const strafe = this.vel.x * Math.cos(this.yaw) - this.vel.y * Math.sin(this.yaw);
    this.roll = damp(this.roll, -strafe * 0.006 + Math.sin(this.phase) * (0.003 + runT * 0.004) * sp, 6, dt);
    // fear shake
    // shake comes from what's happening (being seen, chased, caught), not from how near it is
    this.shake = damp(this.shake, this.encShake || 0, 3, dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    // a flinch: the head jerks back a touch and settles
    this.flinch = damp(this.flinch || 0, 0, 5, dt);
    const fl = this.flinch * this.flinch;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const hv = this.heave || 0, sw = Math.max(0, ((this.windK || 0) - 0.35) / 0.65), tt = G.t || 0;
    // the stumble: down and to one side, quickly, then back up
    const st = this.stumble || 0, stK = Math.sin(Math.PI * Math.min(1, (1 - st) * 1.6)) * (st > 0 ? 1 : 0), ss = this.stumbleSide || 1;
    cam.position.set(this.pos.x + bobX * cos, this.pos.y + this.eye + bobY + hv * 0.016 - stK * 0.07, this.pos.z - bobX * sin);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + sy + Math.abs(Math.sin(this.phase)) * amp * 0.15 - kk * 0.006 + fl * 0.035 + hv * 0.009 + Math.sin(tt * 1.3) * 0.005 * sw - stK * 0.09, this.yaw + sx - fl * 0.012 + Math.sin(tt * 0.9 + 1.7) * 0.005 * sw, this.roll + fl * 0.01 + Math.sin(tt * 1.1) * 0.009 * sw + stK * 0.05 * ss);
    if (this.huddle) { const h = this.huddle; cam.position.x += h.x * cos; cam.position.z -= h.x * sin; cam.position.y += h.y; cam.rotation.x += h.pitch; cam.rotation.y += h.yaw; cam.rotation.z += h.roll; } // (shut in somewhere: hiding.js)
    if (fl > 0.01) cam.position.addScaledVector(this.fwd, -fl * 0.05);
    cam.updateMatrixWorld();
    this.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
  }
  eyePos(v = new THREE.Vector3()) { return v.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
}

const winded = (b, dt) => { if (b.exhausted && (b.outT = (b.outT || 0) - dt) <= 0) b.exhausted = false; };

// one step of a body on its feet: crouch, walk, sprint and stamina, momentum, collision, ground, stride
// and footsteps. The player drives it from the controls, the AI partner from its own wants; same numbers.
// intent: { mx, mz } (local: -z forward, +x right, each -1..1), crouch, run
export function stepBody(b, dt, { mx = 0, mz = 0, crouch = false, run = false } = {}) {
  if (b.tucked) { // in a hiding place (hiding.js): still, and getting your breath back
    b.vel.set(0, 0); b.speed = 0; b.sprinting = false; b.stillT += dt; b.crouchT = damp(b.crouchT, b.crouching ? 1 : 0, 10, dt);
    b.stamina = Math.min(1, b.stamina + dt / 3); winded(b, dt); return;
  }
  const zone = b.zone;
  const forceCrouch = zone && (zone.forceCrouch || (zone.crouchAt && zone.crouchAt(b.pos, b)));
  b.crouching = crouch || forceCrouch;
  b.crouchT = damp(b.crouchT, b.crouching ? 1 : 0, 10, dt);
  const ml = Math.hypot(mx, mz);
  const analog = Math.min(1, ml); // stick: partial push walks slower; keys are always 1
  if (ml > 0) { mx /= ml; mz /= ml; }
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
  // shift is held; the touch button is a toggle. only roughly forwards
  const wantRun = run && ml > 0 && mz < -0.3 && !b.crouching && !b.exhausted && !(zone && zone.noRun);
  // on the stick, sprint comes in over the outer part of the push: a light push still creeps along
  const walkT = WALK * Math.max(0.35, analog);
  let target = b.crouching ? CROUCH * Math.max(0.35, analog)
    : wantRun ? lerp(walkT, RUN, (() => { const u = clamp((analog - 0.45) / 0.3, 0, 1); return u * u * (3 - 2 * u); })())
    : walkT;
  if (zone && zone.speedMul) target *= zone.speedMul;
  if (b.stumble) target *= 1 - 0.5 * b.stumble;
  // stamina drains only while actually sprinting and starts coming back the moment you stop. run it dry
  // and there's a breather before you can run again
  b.sprinting = wantRun && target > 2.4;
  if (b.sprinting) { b.stamina -= dt / 9.5; if (b.stamina <= 0) { b.stamina = 0; b.exhausted = true; b.outT = WINDED; } }
  else {
    // your breath comes back quicker standing still or crouched in hiding than walking on
    const T = G.tune || {}, rec = T.regen === 'old' ? 6 : (b.crouching || target < 0.3 ? 3 : 4);
    b.stamina = Math.min(1, b.stamina + dt / rec); winded(b, dt);
  }
  // momentum. speed changes are limited along the direction of travel: walking pace comes and goes
  // quickly, getting up to a sprint and back down from one takes a moment. turning stays responsive.
  const tvx = ml > 0 ? wx * target : 0, tvz = ml > 0 ? wz * target : 0;
  const cur = Math.hypot(b.vel.x, b.vel.y);
  const e = 1 - Math.exp(-10 * dt);
  let dvx = (tvx - b.vel.x) * e, dvz = (tvz - b.vel.y) * e;
  let ux, uz;
  if (cur > 0.05) { ux = b.vel.x / cur; uz = b.vel.y / cur; } else { const l = Math.hypot(tvx, tvz) || 1; ux = tvx / l; uz = tvz / l; }
  const along = dvx * ux + dvz * uz;
  // pushing off hard out of a walk, easing into top speed; pulling up from a sprint takes a few strides
  const aLim = (along > 0 ? (cur < 2.0 ? 9 : cur < 4.5 ? 7 : 4.5) : (cur > 2.2 ? 8 : 12)) * dt;
  const al = Math.max(-aLim, Math.min(aLim, along));
  let px = dvx - along * ux, pz = dvz - along * uz;
  const pl = Math.hypot(px, pz), pLim = 18 * dt;
  if (pl > pLim) { px *= pLim / pl; pz *= pLim / pl; }
  b.vel.x += al * ux + px; b.vel.y += al * uz + pz;
  let nx = b.pos.x + b.vel.x * dt, nz = b.pos.z + b.vel.y * dt;
  if (zone) {
    G.collAgent = b; // which body this is, for things that move with whoever pushes them (the turnstiles)
    let c = zone.collide(nx, nz, b.r, b.pos.y);
    if (zone.stuck && zone.stuck()) {
      // that step lands in a gap narrower than you: slide along whichever axis is clear, or don't
      // take the step, rather than wedge yourself into the gap and through whatever's either side
      const px = b.pos.x, pz = b.pos.z;
      let ok = null;
      for (const [tx, tz] of [[nx, pz], [px, nz], [px, pz]]) {
        const t = zone.collide(tx, tz, b.r, b.pos.y);
        if (!zone.stuck()) { ok = t; break; }
      }
      if (ok) c = ok;
    }
    nx = c[0]; nz = c[1];
    G.collAgent = null;
  }
  const moved = Math.hypot(nx - b.pos.x, nz - b.pos.z), onX = dt > 0 ? (nx - b.pos.x) / dt : 0, onZ = dt > 0 ? (nz - b.pos.z) / dt : 0;
  b.speed = dt > 0 ? moved / dt : 0;
  b.pos.x = nx; b.pos.z = nz;
  if (zone) {
    let gy = zone.ground(nx, nz, b.pos.y);
    // (your foot's going up before you're there)
    if (zone.kind === 'floor') { const g = zone.floor.grid; gy += Math.max(0, g.topAt(nx + onX * 0.14, nz + onZ * 0.14) - g.topAt(nx, nz)); }
    // (up onto a pallet is a step, not a jolt: no quicker than a leg does it, a bit quicker the faster you're going)
    const lim = zone.kind === 'floor' ? (1.1 + b.speed * 0.4) * dt : 9;
    b.pos.y = zone.snap || Math.abs(gy - b.pos.y) > 1.5 ? gy : b.pos.y + clamp(damp(b.pos.y, gy, 16, dt) - b.pos.y, -lim, lim);
  }
  // steps & bob
  // stride lengthens with speed so the steps stay in time with how fast you're actually going
  // a sprint is mostly longer strides, only a little quicker ones: about 2.7 steps a second walking,
  // 3.3 flat out
  const runT = runAmt(b.speed);
  const stride = lerp(lerp(0.72, 1.82, runT), 0.55, b.crouchT);
  if (b.speed > 0.15) {
    b.phase += (b.speed / stride) * Math.PI * dt;
    b.stillT = 0;
  } else {
    // settle phase to nearest step
    const target = Math.round(b.phase / Math.PI) * Math.PI;
    b.phase = damp(b.phase, target, 6, dt);
    b.stillT += dt;
  }
  const stepIdx = Math.floor(b.phase / Math.PI);
  if (stepIdx !== b.lastStep && b.speed > 0.3) {
    b.lastStep = stepIdx;
    b.footstep();
  }
  b.lastStep = stepIdx;
}
