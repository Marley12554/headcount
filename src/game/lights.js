import * as THREE from 'three';
import { G } from './state.js';
import { flashlightCookie } from '../render/textures.js';
import { damp, clamp } from '../util.js';
import { input } from './input.js';
import { SHADOW_NEAR, SHADOW_FAR } from '../render/shadows.js';

// ---------------- Flashlight ----------------
const FLASH_OFF = [0.05, -0.06, -0.1];
const LIGHT_GAP = 0.14; // the closest the light comes to a wall, m
const LENS = 0.03; // the lens, centre to edge, m: how fast shadows soften behind what casts them
// What the beam falls on is felt for with a handful of lines all over its bright middle, not one down the centre: a single line goes
// from a wall in your face to the far end of the next room in one step, as it slides off the edge of an opening, and with it
// went how bright the torch was, where it pointed and the light coming back off the wall (tools/lightstep.mjs)
const FAN = Array.from({ length: 28 }, (_, i) => { const r = 0.30 * Math.sqrt((i + 0.5) / 28), a = i * 2.39996; return [Math.tan(r) * Math.cos(a), Math.tan(r) * Math.sin(a), Math.exp(-r * r / 0.045)]; });
{ const all = FAN.reduce((a, f) => a + f[2], 0); for (const f of FAN) f[2] /= all; }
// the eye adapts: a wall right in front of you doesn't blow out to white (and right up against it, no brighter than at 0.3 m)
const adaptTo = (d) => (0.14 + 0.86 * Math.min(1, Math.max(0, (d - 0.3) / 2.7))) * (d < 0.3 ? Math.pow(Math.max(d, 0.1) / 0.3, 1.12) : 1);
// close surfaces send more light back, but it never becomes a fill light
const backOff = (d) => clamp(1.4 / (d * d + 0.6), 0.02, 1.0);
export class Flashlight {
  constructor(scene) {
    // a strong torch: it has to beat the dim light everywhere by a lot, and reach down a long corridor
    const s = this.spot = new THREE.SpotLight(0xfff1dc, 0, SHADOW_FAR, 0.74, 0.55, 1.12);
    s.map = flashlightCookie();
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.camera.near = SHADOW_NEAR; s.shadow.camera.far = SHADOW_FAR;
    s.shadow.bias = 0.006; s.shadow.normalBias = 0.01; // m (see shadows.js)
    s.shadow.focus = 1.04; // (the shadow map a touch wider than the beam: its edge showed as faint lines on a wall in your face)
    s.shadow.radius = LENS / (2 * Math.tan(s.angle));
    // light bouncing off the lit floor and walls fills a torch's shadow a little; it is never pure black
    s.shadow.intensity = 0.82;
    scene.add(s); scene.add(s.target);
    // the spill round the beam: a real torch's light doesn't stop at the edge of its hot spot. A wide, weak
    // cone with no shadow of its own, so what's to either side of where you point shows as dim shapes
    const sp = this.spill = new THREE.SpotLight(0xffeedd, 0, 22, 1.25, 1, 1.5);
    sp.castShadow = false;
    scene.add(sp); scene.add(sp.target);
    this.bounce = new THREE.PointLight(0xffe8d0, 0, 7, 1.6);
    scene.add(this.bounce);
    this.on = false; this.level = 0; this.power = 1;
    this.q = new THREE.Quaternion();
    this.pos = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, -1);
    this.baseInt = 115;
    this.spillK = 0.015;
    this.flick = 0;
    this.hitDist = 10; this.felt = null;
  }
  // how far off what it's lighting is (near counting for most), how far the eye shuts down for it, and how much light comes back
  feel(cam, fwd, ahead, dt) {
    const rt = (this._r1 || (this._r1 = new THREE.Vector3())).set(1, 0, 0).applyQuaternion(this.q), up = (this._r2 || (this._r2 = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(this.q), d = this._r3 || (this._r3 = new THREE.Vector3());
    let inv = 0, ad = 0, back = 0;
    for (const [x, y, w] of FAN) { d.copy(fwd).addScaledVector(rt, x).addScaledVector(up, y).normalize(); const h = G.world.raycast(cam.position, d, 25), t = Math.max(0.05, (h ? h.t : 25) - ahead); inv += w / t; ad += w * adaptTo(t); back += w * (h ? backOff(t) : 0); }
    const f = this.felt; if (!f) { this.felt = { inv, ad, back }; return this.felt; }
    f.inv = damp(f.inv, inv, 12, dt); f.ad = damp(f.ad, ad, 12, dt); f.back = damp(f.back, back, 12, dt); return f;
  }
  toggle(force) {
    const n = force === undefined ? !this.on : force;
    if (n === this.on) return;
    this.on = n;
    if (G.audio) G.audio.play('flash', { on: n, vol: 0.9, rev: 0.1 });
  }
  update(dt, cam, player) {
    // lagged aim
    const tq = cam.quaternion;
    const lam = player.camAnim ? 30 : 16;
    this.q.slerp(tq, 1 - Math.exp(-lam * dt));
    // held close to the eye line (not low at the hip), so the shadows it casts fall mostly behind what casts them
    // instead of off to one side, where a raised object's shadow reads as a second black object floating beside it
    const ov = this._offv || FLASH_OFF;
    const off = (this._off || (this._off = new THREE.Vector3())).set(ov[0], ov[1], ov[2]).applyQuaternion(this.q);
    // never into or through what's beside you: the hand hangs out ahead and to the right, further than your shoulder is from
    // a wall you're walking along, and from inside the wall the beam lit nothing at all. So it slides in toward the eye
    // until it's clear, at once if it would be in it and otherwise in a moment (a wall's end coming into the way moved it all in
    // one step), and eases back out
    const len = off.length(), od = (this._od || (this._od = new THREE.Vector3())).copy(off).divideScalar(len || 1);
    let k = 1, most = 1; const wall = G.world && len > 0.01 ? G.world.raycast(cam.position, od, len + 0.7) : null;
    this.beside = null;
    if (wall) { const sq = Math.max(0.15, Math.abs(od.dot(wall.n))); k = clamp((wall.t - LIGHT_GAP / sq) / len, 0, 1); most = clamp((wall.t - 0.05) / len, 0, 1); if (k < 1) this.beside = (this._bs || (this._bs = new THREE.Vector3())).copy(wall.n); }
    this.inK = Math.min(most, damp(this.inK ?? 1, k, k < (this.inK ?? 1) ? 16 : 8, dt));
    this.pos.copy(cam.position).addScaledVector(off, this.inK);
    // a hand-held light is pointed at whatever you are looking at, so the beam converges on it
    const fwd = (this._fw || (this._fw = new THREE.Vector3())).set(0, 0, -1).applyQuaternion(this.q);
    let gaze = this.gazeDist === undefined ? 6 : this.gazeDist;
    const mo0 = G.monster;
    if (mo0 && mo0.active && mo0.body.root.visible) {
      const f = mo0.face, fx = f.x - cam.position.x, fy = f.y - cam.position.y, fz = f.z - cam.position.z, fd = Math.hypot(fx, fy, fz);
      if (fd > 0.05 && (fx * fwd.x + fy * fwd.y + fz * fwd.z) / fd > 0.94) gaze = Math.min(gaze, fd);
    }
    // never converge closer than 1.6 m: when the view ray clips a door jamb or a wall edge right in front of
    // you (walking through a doorway), converging on that would swing the beam up and across the view
    gaze = Math.max(1.6, gaze);
    this.conv = this.conv === undefined ? gaze : damp(this.conv, gaze, 6, dt);
    const cv = clamp(this.conv, 1.6, 14);
    this.dir.copy(cam.position).addScaledVector(fwd, cv).sub(this.pos).normalize();
    // walking sway
    const ph = player.phase || 0;
    const sw = Math.min(1, player.speed / 2) * 0.018;
    this.dir.x += Math.sin(ph) * sw; this.dir.y += Math.abs(Math.cos(ph)) * sw * 0.6;
    this.dir.normalize();
    this.spot.position.copy(this.pos);
    this.spot.target.position.copy(this.pos).addScaledVector(this.dir, 4);
    this.spot.target.updateMatrixWorld();
    const tgt = this.on ? 1 : 0;
    // (hush: how far it's being covered or let go again, getting into a hiding place and out: hiding.js)
    this.raw = damp(this.raw ?? this.level, tgt, this.on ? 40 : 60, dt); this.level = this.raw * (1 - (this.hush || 0));
    const lv = this.level * this.power;
    let near = 25;
    // something standing in the beam counts as a wall too
    const mo = G.monster;
    if (mo && mo.active && mo.body.root.visible) {
      const f = mo.face, dx = f.x - this.pos.x, dy = f.y - 0.6 - this.pos.y, dz = f.z - this.pos.z, dd = Math.hypot(dx, dy, dz);
      if (dd > 0.01 && (dx * this.dir.x + dy * this.dir.y + dz * this.dir.z) / dd > 0.9) near = Math.min(near, dd);
    }
    let adapt = Math.min(this.felt ? this.felt.ad : 1, adaptTo(near));
    if (player.camAnim && player.camAnim.hands && Math.min(near, this.hitDist) < player.camAnim.dimTo) adapt *= player.camAnim.dim; // (reading gauges by it: the hot spot mustn't bleach them)
    this.adapt = this.adapt === undefined ? adapt : this.adapt + (adapt - this.adapt) * (1 - Math.exp(-6 * dt));
    this.spot.intensity = this.baseInt * lv * this.adapt;
    this.spill.position.copy(this.pos);
    this.spill.target.position.copy(this.spot.target.position);
    this.spill.target.updateMatrixWorld();
    this.spill.intensity = this.baseInt * this.spillK * lv * this.adapt;
    // bounce light, off what it's falling on
    if (G.world && (lv > 0.01 || this.on && this.hush)) { // (covered, it still takes in what it's facing: no glare as it comes back)
      const f = this.feel(cam, fwd, Math.max(0, off.dot(fwd)) * this.inK, dt), d = this.hitDist = 1 / f.inv; this.gazeDist = d;
      // reflected light fills the space between you and what you're lighting. kept well off the surface,
      // or it paints its own bright spot that slides around with the beam
      const p = (this._bp || (this._bp = new THREE.Vector3())).copy(this.pos).addScaledVector(this.dir, Math.min(d * 0.45, 2.5, d - 0.6)); // (with a wall in your face, behind you)
      if (this.beside) p.addScaledVector(this.beside, 0.45 * Math.min(1, (1 - this.inK) / 0.3)); // (and off the wall at your shoulder, the closer the more)
      p.y += 0.3;
      this.bounce.position.lerp(p, 1 - Math.exp(-20 * dt));
      this.bounce.intensity = lv * f.back * 1.6;
      this.bounce.distance = 4 + d * 0.8;
    } else { this.bounce.intensity = 0; this.felt = null; }
    if (mo && mo.state === 'kill' && player.camAnim) this.grabbed(cam, mo, dt); else this.grabT = 0;
  }
  // it has you: the torch is knocked up against your chest, and all it lights now is what's in front of your face, from
  // underneath. With the torch off, what little light there is, the same way
  grabbed(cam, mo, dt) {
    this.grabT = (this.grabT || 0) + dt; const k = Math.min(1, this.grabT / 0.25), f = mo.face, up = (this._up || (this._up = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(cam.quaternion), rt = (this._rt || (this._rt = new THREE.Vector3())).set(1, 0, 0).applyQuaternion(cam.quaternion);
    const b = this.bounce, sh = Math.sin(this.grabT * 47) * 0.012; b.position.copy(cam.position).lerp(f, -0.15).addScaledVector(up, -0.26 + sh).addScaledVector(rt, 0.10);
    const d2 = b.position.distanceToSquared(f); b.distance = 6; b.intensity = k * (this.on ? 3.3 : 1.7) * Math.min(1, d2 * 1.9);
    this.spot.intensity *= 1 - k; this.spill.intensity *= 1 - k * 0.5;
  }
}

// ---------------- Light pool for fixed fixtures ----------------
// fixtures: {pos:Vector3 world, color, intensity, dist, zone(fn or level), on: ()=>bool, flicker:'steady'|'buzz'|'blink'|'strobe'|'dying', mat?:material, matInt?}
export class LightPool {
  constructor(scene, n = 6) {
    this.lights = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 1.8);
      l.castShadow = false;
      scene.add(l);
      this.lights.push({ l, fx: null, w: 0 });
    }
    this.fixtures = [];
    this.t = 0;
  }
  add(fx) {
    fx.flk = 1; fx.seed = Math.random() * 100; fx.cur = 0;
    this.fixtures.push(fx);
    return fx;
  }
  flickerVal(fx, t) {
    switch (fx.flicker) {
      case 'buzz': { const n = Math.sin(t * 61 + fx.seed) * Math.sin(t * 13.3 + fx.seed * 2); return 0.92 + n * 0.08 * (Math.sin(t * 0.7 + fx.seed) > 0.6 ? 3 : 0.3); }
      case 'dying': { const s = Math.sin(t * 2.1 + fx.seed) + Math.sin(t * 5.7 + fx.seed * 3); if (s > 1.3) return Math.random() < 0.5 ? 0.05 : 0.6; return 0.85 + Math.random() * 0.1; }
      case 'blink': return (Math.floor((t + fx.seed) / 0.75) % 2) ? 1 : 0.02;
      case 'strobe': { const p = (t + fx.seed) % 2.4; return p < 0.12 ? 1 : 0.0; }
      case 'slowpulse': return 0.55 + 0.45 * Math.sin(t * 0.9 + fx.seed);
      default: return 1;
    }
  }
  update(dt, viewPos, visibleTest) {
    this.t += dt;
    const t = this.t;
    // update every fixture's emissive (cheap) and score
    const scored = [];
    for (const fx of this.fixtures) {
      const on = typeof fx.on === 'function' ? fx.on() : fx.on !== false;
      // fluorescent strike: a few seconds of stutter when a fixture first gets power
      if (on && fx.wasOn === false) fx.strike = 0.4 + Math.random() * (fx.strikeMax ?? 1.6);
      fx.wasOn = on;
      let f = on ? this.flickerVal(fx, t) : 0;
      if (fx.strike > 0) { fx.strike -= dt; f *= Math.random() < 0.35 ? 1 : 0.04; }
      fx.cur = f;
      if (fx.mat) fx.mat.emissiveIntensity = (fx.matInt ?? 1) * (fx.sharedMax ? Math.max(fx.mat.__max || 0, f) : f);
      // 0 to 1: a lamp you'd only see the light of through a door's window counts for less
      const vis = on ? +visibleTest(fx) : 0;
      if (!vis) { fx.view = 0; continue; }
      fx.view = fx.view ? damp(fx.view, vis, 4, dt) : vis;
      const d2 = viewPos.distanceToSquared(fx.pos);
      // past this a fixture gets no light of its own; its light fades out over the last stretch instead of
      // being cut at a line (cut at a line, the space round a lamp lit up the moment you stepped inside it)
      const far = fx.dist * 3.5;
      if (d2 > far * far) { fx.dfade = 0; continue; }
      const kd = Math.min(1, Math.max(0, (far - Math.sqrt(d2)) / (far * 0.5)));
      fx.dfade = kd * kd * (3 - 2 * kd);
      // (a room seen through a doorway half a flight off gives way to the lamps on the stairs you're on)
      scored.push([fx, fx.intensity * fx.view / (d2 + 4) * (G.world && !fx.stair && G.world.farLevels.has(fx.level) ? 0.5 : 1)]);
    }
    scored.sort((a, b) => b[1] - a[1]);
    const want = scored.slice(0, this.lights.length).map((s) => s[0]);
    // there are only a few real lights for all the fixtures, so each goes to whichever fixtures matter most
    // where you stand. A fixture's light used to switch on (over half a second) the moment it made the cut,
    // which looked like a motion sensor. Now its strength follows how far it is above the cut: one that has
    // only just made it gives almost nothing, and it grows smoothly as you walk toward it, so the lighting
    // changes with where you are, never in steps. The glowing fixture itself is lit at every distance.
    const cut = scored.length > this.lights.length ? scored[this.lights.length][1] : 0;
    for (const [fx, sc] of scored) { const k = cut > 0 ? Math.min(1, Math.max(0, sc / cut - 1)) : 1; const sh = k * k * (3 - 2 * k); fx.share = fx.share === undefined ? sh : damp(fx.share, sh, 8, dt); } // (eased: what's above the cut changes all at once when a room comes into view)
    // keep lights already assigned to wanted fixtures
    const free = [];
    for (const L of this.lights) {
      if (L.fx && want.includes(L.fx)) { want.splice(want.indexOf(L.fx), 1); L.target = 1; }
      else { L.target = 0; if (L.w < 0.02) { L.fx = null; free.push(L); } }
    }
    for (const fx of want) { const L = free.shift(); if (!L) break; L.fx = fx; L.w = 0; L.target = 1; }
    for (const L of this.lights) {
      L.w = damp(L.w, L.target, 6, dt);
      if (L.fx) {
        const fx = L.fx;
        L.l.position.copy(fx.pos);
        L.l.color.setHex(fx.color);
        L.l.distance = fx.dist;
        L.l.intensity = fx.intensity * fx.cur * L.w * (fx.share ?? 1) * (fx.dfade ?? 1) * (fx.view || 1);
      } else L.l.intensity = 0;
    }
  }
}
