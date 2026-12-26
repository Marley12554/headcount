// The platform's controls on the roof (levels/roof.js has the machine itself), worked by hand (game/handson.js). One lever:
//   up     lifts the platform off its cradle
//   out    swings it round on the jib and over the edge. It hangs on ropes, so it swings: the harder you drive it the more.
//          Let go and it coasts to a stop. Swing it too far and the limit switch cuts the motor till it settles; run it into
//          the end stop and it's left swinging
//   down   lowers it to the gate, once it's hanging still: swinging, it hits the parapet, and the motor stays off till it's still
// Nothing's lost by stopping: the brake holds it wherever it is. It's as loud as it ever was.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { buildHand, GRIP } from '../game/hands.js';
import { handsOn, ease } from '../game/handson.js';
import { sign } from '../game/things.js';
import { clamp, damp, lerp, angDiff } from '../util.js';

export const UP_T = 1.5, OUT_T = 5, ALL = 8; // ST.s: seconds' worth of lifting, of swinging out, and all of it
const R = 3.25, L = 1.7, W2 = 9.81 / L, DAMP = 0.11; // jib, and how the platform swings under it: about 2.6 s there and back
const FAST = 0.85, GO = 0.42, COAST = 0.3, HOLD = 1.6; // rad/s, and rad/s2: driving, letting go, and the brake
export const TRIP = 0.28, CALM = 0.085; // how far it may swing: before the motor cuts out, and to be let down
const FE = -Math.PI / 2;

// how far round the jib is, for that much of it done
export const angleAt = (s) => Math.PI * clamp((s - UP_T) / OUT_T, 0, 1);

export function platformControls(floor, B, ST, { BX, BZ, px, onOut }) {
  const Y = floor.y, LZ = BZ + 0.34, LY = 1.2, motorPos = { x: BX, y: Y + 3.2, z: BZ }, at0 = { x: px - 0.2, y: Y + LY, z: LZ };
  ST.w = 0; ST.q = 0; ST.qv = 0; ST.trip = false;
  // the lever: a stick standing out of the panel, in a rubber boot
  const lever = new THREE.Group(); lever.position.set(px - 0.175, LY, LZ); floor.group.add(lever);
  { const add = (geo, m, x) => { const o = new THREE.Mesh(geo, M(m)); o.rotation.z = Math.PI / 2; o.position.x = x; o.castShadow = true; lever.add(o); }; add(new THREE.CylinderGeometry(0.012, 0.034, 0.03, 18), 'rubber', -0.012); add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.06, 10), 'steel', -0.04); add(new THREE.CylinderGeometry(0.0155, 0.0155, 0.11, 16), 'plastic_dark', -0.115); }
  const say = (t, y, z, w = 0.075) => sign(B, t, px - 0.177, y, z, FE, w, 0.025, { bg: null, fg: '#ddd', font: 'bold 30px Arial' });
  say('UP ▴', LY + 0.085, LZ); say('DOWN ▾', LY - 0.085, LZ, 0.1); say('◂ OUT', LY, LZ - 0.095); say('SWING', 1.35, BZ + 0.08, 0.09);
  const lamp = M('lamp_off_red').clone(); lamp.emissiveIntensity = 0; B.cyl(lamp, px - 0.18, 1.3, BZ + 0.08, 0.022, 0.022, 0.02, 12, 0, 0, Math.PI / 2);

  // ---------------- how it moves ----------------
  let motor = null, noiseT = 0, drive = false, letGo = false, doneT = 0, tilt = [0, 0], beepT = 0, gust = 0;
  const stage = () => (ST.deployed ? 3 : ST.s < UP_T ? 0 : ST.s < UP_T + OUT_T ? 1 : 2);
  const knock = (k, p) => { G.audio.play('bang', { pos: p, vol: 0.35 + k * 0.6 }); G.audio.play('creak', { pos: motorPos, vol: 0.3 + k * 0.3, dur: 0.8 }); G.noise(BX, Y + 2, BZ, 30 + k * 18, 'motor'); };
  function motorOn(on) {
    if (on === drive) return; drive = ST.slewing = on; G.audio.play('contactor', { pos: motorPos, vol: on ? 0.9 : 0.8 });
    if (!motor && on) motor = G.audio.loop('motor', motorPos, 0); if (motor) motor.set(on ? 0.6 : 0, on ? 0.22 : 0.12);
    if (!on && stage() !== 1) { ST.bounceV -= 0.25; G.audio.play('creak', { pos: { x: BX, y: Y + 2, z: BZ }, vol: 0.35, dur: 0.6 }); }
  }
  const wide = () => Math.hypot(ST.q, ST.qv / Math.sqrt(W2)); // how far it swings, wherever in its swing it is now
  const lamped = () => ST.trip || (stage() === 2 && wide() > CALM);
  // go: the lever's held over. there: somebody's at it (nobody: the brake's on)
  function move(dt, go, there) {
    const st = stage(); if (st === 3 && !ST.w && Math.abs(ST.q) < 1e-4 && Math.abs(ST.qv) < 1e-4) { ST.q = ST.qv = 0; if (drive) motorOn(false); return; }
    const on = go && !letGo && !ST.trip;
    motorOn(on && st < 3);
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(left, 1 / 120); left -= h; let acc = 0;
      if (st === 1) {
        const w0 = ST.w; ST.w = clamp(ST.w + (on ? GO : -(there ? COAST : HOLD)) * h, 0, FAST); acc = (ST.w - w0) / h; ST.s = Math.min(UP_T + OUT_T, ST.s + ST.w * h * OUT_T / Math.PI);
        if (ST.s >= UP_T + OUT_T - 1e-6) { // the end of its travel: gently, if you let go in time
          const k = clamp(ST.w / FAST, 0, 1); ST.qv = clamp(ST.qv + ST.w * R / L, -0.92, 0.92); ST.w = 0; ST.s = UP_T + OUT_T; letGo = true; motorOn(false);
          if (k > 0.3) { knock(k * 0.8, motorPos); at.shake = 0.006 * k; } else G.audio.play('clack', { pos: motorPos, vol: 0.5 }); break;
        }
      } else ST.w = 0;
      const wind = ST.s > 0.4 ? 0.012 * Math.sin(gust * 1.1) + 0.012 * Math.sin(gust * 4.1 + 1) : 0; // (nowhere near the rate it swings at, or it never hangs still)
      gust += h;
      ST.qv += (-W2 * (ST.q - wind) - 2 * DAMP * Math.sqrt(W2) * ST.qv - acc * R / L) * h; ST.q += ST.qv * h;
    }
    if (st === 0 && on) { ST.s = Math.min(UP_T, ST.s + dt); if (ST.s >= UP_T) { letGo = true; motorOn(false); G.audio.play('clack', { pos: motorPos, vol: 0.6 }); } }
    if (st === 2 && on) {
      ST.s = Math.min(ALL, ST.s + dt * 0.72);
      if (Math.abs(ST.q) > CALM && ST.s > UP_T + OUT_T + 0.25 && ST.s < ALL - 0.1) { // against the parapet
        ST.s = Math.max(UP_T + OUT_T, ST.s - 0.4); ST.qv = -Math.sign(ST.q) * 0.3; ST.trip = letGo = true; beepT = 0.6; motorOn(false); knock(0.7, { x: BX, y: Y + 1.1, z: 0.4 }); at.shake = 0.004;
      }
      if (ST.s >= ALL) { ST.deployed = true; doneT = 0; motorOn(false); G.audio.play('clack', { pos: { x: BX, y: Y + 0.5, z: -0.2 }, vol: 0.7, delay: 0.2 }); if (onOut) onOut(); }
    }
    // too far: the motor cuts out, and stays out till it's quietened down
    if (!ST.trip && st === 1 && Math.abs(ST.q) > TRIP) { ST.trip = true; letGo = true; beepT = 0; motorOn(false); }
    if (ST.trip) { beepT -= dt; if (beepT <= 0) { beepT = 1.1; G.audio.play('limit', { pos: at0, vol: 0.8 }); G.noise(at0.x, Y, at0.z, 12, 'alarm'); } if (wide() < (st === 2 ? CALM * 0.9 : TRIP * 0.5)) ST.trip = false; }
    if (drive) { noiseT -= dt; if (noiseT <= 0) { noiseT = 0.5; G.noise(BX, Y + 2, BZ, 34, 'motor'); } }
  }
  function draw(dt, there) {
    const st = stage(), to = drive ? (st === 0 ? [0, 0.32] : st === 1 ? [0.36, 0] : [0, -0.32]) : [0, 0];
    for (let i = 0; i < 2; i++) tilt[i] = damp(tilt[i], to[i], 13, dt); lever.rotation.set(0, tilt[0], -tilt[1]);
    lamp.emissiveIntensity = ST.on && lamped() ? (ST.trip ? (G.t % 0.5 < 0.28 ? 2.4 : 0.3) : 2) : 0; void there;
  }

  // ---------------- standing at it ----------------
  const hand = new THREE.Group(); hand.rotation.y = -Math.PI / 2; hand.visible = false; floor.group.add(hand); let fist = null, up = 0;
  const S = [px - 0.92, BZ + 0.2]; let turn = 0, nod = 0;
  // where the platform is from here, to keep an eye on it
  const aim = () => { const a = angleAt(ST.s), dx = BX + Math.sin(a) * R - S[0], dz = BZ + Math.cos(a) * R - S[1], y = ST.plat.position.y + 3.2 + 0.75 - 1.5; return [clamp(angDiff(FE, Math.atan2(-dx, -dz)), -1.1, 1.1) * 0.52, clamp(Math.atan2(y, Math.hypot(dx, dz)) * 0.55, -0.14, 0.12) - 0.09]; };
  const at = ST.ctl = handsOn({
    stand: S, off: [S[0] - 0.35, S[0] + 0.12, S[1] - 0.35, S[1] + 0.35], look: { left: 2.75, right: 2.1, most: 3.1, w: 5.3 }, corner: [px - 0.18, Y + 1.41, BZ + 0.47], inside: 0, dim: 0.34, dimTo: 2.6,
    eye(dt, out) { const [a, b] = aim(); turn = damp(turn, a, 2.6, dt); nod = damp(nod, b, 2.6, dt); out.x = S[0]; out.y = Y + 1.5; out.z = S[1]; out.yaw = FE + turn; out.pitch = nod; out.front = FE; out.rise = 0.07; return out; },
    enter() { if (!fist) { fist = buildHand(GRIP.torch); fist.scale.setScalar(1.12); hand.add(fist); hand.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); } [turn, nod] = aim(); letGo = true; up = 0; },
    close() { hand.visible = false; if (drive) motorOn(false); },
    over: () => ST.deployed,
    work(dt, press, away) {
      if (!press) letGo = false; if (ST.deployed) doneT += dt; move(dt, press, true); void away;
      up = damp(up, ST.deployed ? 0 : 1, 9, dt); const o = 1 - ease(up); hand.visible = up > 0.02;
      lever.updateMatrix(); hand.position.set(-0.105, 0, 0).applyMatrix4(lever.matrix); hand.position.x -= 0.1 * o; hand.position.y -= 0.42 * o; hand.rotation.set(0, -Math.PI / 2 + tilt[0], 0); if (drive) at.shake = Math.max(at.shake, 0.0009);
    },
    done: () => ST.deployed && doneT > 1.1,
    show(press) {
      const st = stage(), bar = ST.s / ALL; if (st === 3) return { text: '' };
      if (ST.trip) return { text: 'It\'s swinging too hard. Let it settle', warn: true, bar };
      if (st === 2 && wide() > CALM && ST.s < ALL - 0.5) return { text: 'Let it hang still first', warn: true, bar };
      if (letGo && press) return { text: 'Let go', warn: true, bar };
      return { text: ['Hold to lift it', 'Hold to swing it out. Let go early, it coasts', 'Hold to lower it'][st], bar };
    },
  });
  floor.updaters.push((dt) => { if (!at.tick()) move(dt, false, false); draw(dt, at.open); });
  floor.interact({ pos: new THREE.Vector3(px - 0.22, Y + LY, LZ), radius: 0.1, reach: 1.7, looseAim: true, verb: 'Swing it out', platform: true, enabled: () => ST.on && !ST.deployed && !at.open, use: at.enter });
  return at;
}
