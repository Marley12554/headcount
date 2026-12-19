import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { clamp, damp, lerp, angDiff } from '../util.js';

const UP = new THREE.Vector3(0, 1, 0);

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
    this.fear = 0; this.shake = 0;
    this.r = 0.3;
    this.speed = 0;
    this.headOff = new THREE.Vector3();
    this.forced = null; // forced eye height (e.g. plenum crawl)
    this.breathT = 0;
    this.stillT = 0;
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.camPos = new THREE.Vector3();
    this.mode = 'walk';
    this.sensitivity = 1;
  }
  setPose(x, y, z, yaw, pitch = 0) {
    this.pos.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.vel.set(0, 0);
  }
  update(dt) {
    const sens = 0.0022 * (input.sens || 1);
    if (!this.lockLook && !this.camAnim) {
      this.yaw -= input.mdx * sens;
      this.pitch -= input.mdy * sens * (input.invert ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.42);
      if (this.lookLimit) {
        const L = this.lookLimit;
        const d = angDiff(L.yaw, this.yaw);
        if (Math.abs(d) > L.range) this.yaw = L.yaw + Math.sign(d) * L.range;
        this.pitch = clamp(this.pitch, L.pmin, L.pmax);
      }
    }
    // movement
    let mx = 0, mz = 0;
    if (!this.lockMove && !this.camAnim) {
      if (input.down('KeyW') || input.down('ArrowUp')) mz -= 1;
      if (input.down('KeyS') || input.down('ArrowDown')) mz += 1;
      if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
      if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
      if (input.joyX || input.joyY) { mx += input.joyX; mz += input.joyY; }
    }
    const wantCrouch = !this.lockMove && (input.down('ControlLeft') || input.down('KeyC') || input.down('ControlRight') || input.crouchLatch);
    const zone = this.zone;
    const forceCrouch = zone && zone.forceCrouch;
    this.crouching = wantCrouch || forceCrouch;
    this.crouchT = damp(this.crouchT, this.crouching ? 1 : 0, 10, dt);
    const ml = Math.hypot(mx, mz);
    const analog = Math.min(1, ml); // stick: partial push walks slower; keys are always 1
    if (ml > 0) { mx /= ml; mz /= ml; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
    // shift is held; the touch button is a toggle. only roughly forwards
    const runHeld = input.down('ShiftLeft') || input.down('ShiftRight') || input.runLatch;
    const wantRun = runHeld && ml > 0 && mz < -0.3 && !this.crouching && !this.exhausted && !(zone && zone.noRun);
    let target = (this.crouching ? 1.05 : wantRun ? 4.1 : 1.95) * Math.max(0.35, analog);
    if (zone && zone.speedMul) target *= zone.speedMul;
    // stamina drains only while actually sprinting and starts coming back the moment you stop. run it dry
    // and it has to come back a quarter of the way before you can run again
    this.sprinting = wantRun && target > 2.4;
    if (this.sprinting) { this.stamina -= dt / 7.5; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.stamina = Math.min(1, this.stamina + dt / 6); if (this.exhausted && this.stamina >= 0.25) this.exhausted = false; }
    // momentum. speed changes are limited along the direction of travel: walking pace comes and goes
    // quickly, getting up to a sprint and back down from one takes a moment. turning stays responsive.
    const tvx = ml > 0 ? wx * target : 0, tvz = ml > 0 ? wz * target : 0;
    const cur = Math.hypot(this.vel.x, this.vel.y);
    const e = 1 - Math.exp(-10 * dt);
    let dvx = (tvx - this.vel.x) * e, dvz = (tvz - this.vel.y) * e;
    let ux, uz;
    if (cur > 0.05) { ux = this.vel.x / cur; uz = this.vel.y / cur; } else { const l = Math.hypot(tvx, tvz) || 1; ux = tvx / l; uz = tvz / l; }
    const along = dvx * ux + dvz * uz;
    const aLim = (along > 0 ? (cur > 2.0 ? 3.2 : 9) : (cur > 2.2 ? 5.5 : 12)) * dt;
    const al = Math.max(-aLim, Math.min(aLim, along));
    let px = dvx - along * ux, pz = dvz - along * uz;
    const pl = Math.hypot(px, pz), pLim = 16 * dt;
    if (pl > pLim) { px *= pLim / pl; pz *= pLim / pl; }
    this.vel.x += al * ux + px; this.vel.y += al * uz + pz;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.y * dt;
    if (zone) {
      const c = zone.collide(nx, nz, this.r, this.pos.y);
      nx = c[0]; nz = c[1];
    }
    const moved = Math.hypot(nx - this.pos.x, nz - this.pos.z);
    this.speed = dt > 0 ? moved / dt : 0;
    this.pos.x = nx; this.pos.z = nz;
    if (zone) {
      const gy = zone.ground(nx, nz, this.pos.y);
      this.pos.y = zone.snap || Math.abs(gy - this.pos.y) > 1.5 ? gy : damp(this.pos.y, gy, 16, dt);
    }
    // steps & bob
    // stride lengthens with speed so the steps stay in time with how fast you're actually going
    const runT = clamp((this.speed - 1.95) / (4.1 - 1.95), 0, 1);
    const stride = lerp(lerp(0.72, 0.95, runT), 0.55, this.crouchT);
    if (this.speed > 0.15) {
      this.phase += (this.speed / stride) * Math.PI * dt;
      this.stillT = 0;
    } else {
      // settle phase to nearest step
      const target = Math.round(this.phase / Math.PI) * Math.PI;
      this.phase = damp(this.phase, target, 6, dt);
      this.stillT += dt;
    }
    const stepIdx = Math.floor(this.phase / Math.PI);
    if (stepIdx !== this.lastStep && this.speed > 0.3) {
      this.lastStep = stepIdx;
      this.footstep();
    }
    this.lastStep = stepIdx;
    // eye height
    const baseEye = this.forced ?? lerp(1.62, 0.98, this.crouchT);
    this.eye = damp(this.eye, baseEye, 12, dt);
    this.updateCamera(dt);
    // breathing when exhausted
    this.breathT -= dt;
    if (this.stamina < 0.5 && this.breathT <= 0 && G.audio) {
      const v = (0.5 - this.stamina) * 2;
      G.audio.play('breathOut', { vol: 0.5 + v, rev: 0.2 });
      G.audio.play('breathIn', { vol: 0.5 + v, rev: 0.2, delay: 0.55 });
      this.breathT = 1.1 - v * 0.35;
    }
  }
  footstep() {
    const z = this.zone;
    const surf = z && z.surface ? z.surface(this.pos.x, this.pos.z, this.pos.y) : 'conc';
    const run = this.speed > 3;
    const v = this.crouching ? 0.35 : lerp(0.8, 1.25, clamp((this.speed - 1.95) / (4.1 - 1.95), 0, 1));
    if (G.audio) G.audio.play('step', { surface: surf, v, vol: 0.9, pos: { x: this.pos.x, y: this.pos.y + 0.05, z: this.pos.z }, rev: 0.6 });
    let r = this.crouching ? 1.5 : run ? 15 : 5;
    if (surf === 'water') r *= 2.2;
    if (surf === 'metal' || surf === 'raised') r *= 1.3;
    if (surf === 'glass') r *= 2.4;
    if (z && z.noiseMul !== undefined) r *= z.noiseMul;
    G.noise(this.pos.x, this.pos.y, this.pos.z, r, 'step');
  }
  updateCamera(dt) {
    const cam = this.cam;
    if (this.camAnim) { if (this.camAnim(dt)) return; this.camAnim = null; }
    const sp = Math.min(1, this.speed / 2);
    const amp = lerp(lerp(0.03, 0.055, clamp((this.speed - 1.95) / (4.1 - 1.95), 0, 1)), 0.018, this.crouchT) * sp;
    const bobY = (Math.abs(Math.sin(this.phase)) - 0.6) * amp;
    const bobX = Math.sin(this.phase) * amp * 0.6;
    const strafe = this.vel.x * Math.cos(this.yaw) - this.vel.y * Math.sin(this.yaw);
    this.roll = damp(this.roll, -strafe * 0.006 + Math.sin(this.phase) * 0.003 * sp, 6, dt);
    // fear shake
    this.shake = damp(this.shake, this.fear * 0.004, 3, dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    // a flinch: the head jerks back a touch and settles
    this.flinch = damp(this.flinch || 0, 0, 5, dt);
    const fl = this.flinch * this.flinch;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    cam.position.set(this.pos.x + bobX * cos, this.pos.y + this.eye + bobY, this.pos.z - bobX * sin);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + sy + Math.abs(Math.sin(this.phase)) * amp * 0.15 + fl * 0.035, this.yaw + sx - fl * 0.012, this.roll + fl * 0.01);
    if (fl > 0.01) cam.position.addScaledVector(this.fwd, -fl * 0.05);
    cam.updateMatrixWorld();
    this.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
  }
  eyePos(v = new THREE.Vector3()) { return v.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
}
