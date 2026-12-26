// Starting the generator, by hand, at its control cabinet. Use steps you up to it; from there it's one button (mouse, Space,
// or a thumb on the middle of the screen), held and let go, on whichever control comes next:
//   pump     pull the priming lever all the way down, let it spring back, again, till the fuel pressure is in the green
//   crank    hold START; it turns over, coughs, and catches
//   speed    it runs rough: hold to give it more, let go for less, and keep the needle in the green till it settles
//   breaker  throw it
// The building goes on round you the whole time. Q and E (or a thumb on either side of the screen) look back over that
// shoulder for as long as they're held; your hand can't work while you look, and what you were holding slips back a little,
// but looking never costs you the job. Any step moves you off, facing whichever way you were looking.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { keep } from '../game/save.js';
import { note, sign, wait } from '../game/things.js';
import { buildHand, GRIP } from '../game/hands.js';
import { handsOn, ease as smooth } from '../game/handson.js';
import { pipeRun } from './common.js';
import { clamp, damp } from '../util.js';

const HZ = [57, 63], NEED = 6, PULLS = 6; // the green, how long it has to be held there (s), and full pulls to prime it
// (as far as each look needs to go: the doors are behind you on the right, the way round the back of the generator is on your left)
const LOOK = { left: 1.45, right: 1.8 };

export function controlCabinet(floor, B, g, needle) {
  const FX = 32.15; // its face; you stand to the west of it
  const gen = floor.gen = { primes: 0, running: false, fuel: 0, st: 0, p: 0, hz: 0, good: 0, thr: 0 };
  const DUST = new THREE.Vector3();
  B.box('steel_dark', 32.45, 0, 5, 0.64, 0.08, 0.99); // plinth
  B.box('painted_metal', 32.45, 0.08, 5, 0.6, 1.62, 0.95);
  g.rasterBox(32.1, 4.5, 32.75, 5.5, 1.7);
  // lower door: seam, hinge side, a quarter-turn latch, louvres
  for (const [y0, y1] of [[0.12, 0.13], [0.8, 0.81]]) B.box('steel_dark', FX - 0.001, y0, 5, 0.004, y1 - y0, 0.88);
  for (const z of [4.565, 5.435]) B.box('steel_dark', FX - 0.001, 0.12, z, 0.004, 0.69, 0.01);
  B.cyl('steel', FX - 0.008, 0.5, 5.36, 0.016, 0.016, 0.016, 10, 0, 0, Math.PI / 2);
  for (let k = 0; k < 6; k++) B.box('steel_dark', FX - 0.006, 0.2 + k * 0.045, 4.85, 0.012, 0.012, 0.36);
  // lamps, off the battery
  const lamps = {};
  [['fuel', 4.75, 'lamp_off_red'], ['primed', 5.0, 'lamp_off_green'], ['run', 5.25, 'lamp_off_amber']].forEach(([k, z, m]) => {
    lamps[k] = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), M(m).clone()); lamps[k].scale.x = 0.6; lamps[k].position.set(FX - 0.012, 1.645, z); floor.group.add(lamps[k]);
    B.cyl('steel_dark', FX - 0.006, 1.645, z, 0.03, 0.03, 0.012, 20, 0, 0, Math.PI / 2);
    sign(B, { fuel: 'LOW FUEL', primed: 'PRIMED', run: 'RUN' }[k], FX - 0.002, 1.588, z, -Math.PI / 2, 0.17, 0.04, { bg: '#25282a', font: 'bold 40px Arial', grime: 0 });
  });
  // the gauges, each lit faintly from behind; a green arc where the needle ought to be. A sweep of 4.4 radians
  const A0 = -2.2, SW = 4.4, dial = (name, lo, hi, green, ticks, mul) => canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#e8e5da'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2);
    const an = (v) => A0 + SW * (v - lo) / (hi - lo);
    if (green) { c.strokeStyle = '#1f8a30'; c.lineWidth = 26; c.beginPath(); c.arc(0, 0, 106, an(green[0]) - Math.PI / 2, an(green[1]) - Math.PI / 2); c.stroke(); }
    c.strokeStyle = '#141414'; c.fillStyle = '#141414'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k <= ticks; k++) {
      const v = lo + (hi - lo) * k / ticks, a = an(v), big = !(k % mul); c.lineWidth = big ? 7 : 3;
      c.beginPath(); c.moveTo(Math.sin(a) * (big ? 92 : 102), -Math.cos(a) * (big ? 92 : 102)); c.lineTo(Math.sin(a) * 118, -Math.cos(a) * 118); c.stroke();
      if (big) { c.font = 'bold 27px Arial'; c.fillText(String(Math.round(v)), Math.sin(a) * 68, -Math.cos(a) * 68); }
    }
    c.font = 'bold 27px Arial'; c.fillText(name, 0, 92);
  });
  const G4 = [['FUEL', 0, 50, [30, 50], 10, 2], ['HERTZ', 45, 75, HZ, 6, 2], ['VOLTS', 0, 600, null, 12, 4], ['OIL', 0, 100, null, 10, 2]], needles = [], faces = []; // (the one that matters just now is lit a little more)
  G4.forEach(([name, lo, hi, green, ticks, mul], i) => {
    const z = 4.665 + i * 0.2235, t = dial(name, lo, hi, green, ticks, mul);
    B.cyl('steel', FX - 0.01, 1.43, z, 0.088, 0.088, 0.02, 32, 0, 0, Math.PI / 2); // bezel
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.081, 40), new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.05 })); face.rotation.y = -Math.PI / 2; face.position.set(FX - 0.024, 1.43, z); floor.group.add(face); faces.push(face.material);
    const nd = new THREE.Group(); nd.position.set(FX - 0.0285, 1.43, z);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.088, 0.0062), M('door_fire')); bl.position.y = 0.028; nd.add(bl);
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 14), M('steel_dark')); hb.rotation.z = Math.PI / 2; nd.add(hb);
    floor.group.add(nd); needles.push({ o: nd, k: 0 });
  });
  const setNeedle = (i, v) => { const [, lo, hi] = G4[i]; needles[i].k = clamp((v - lo) / (hi - lo), -0.035, 1.03); needles[i].o.rotation.x = A0 + SW * needles[i].k; };

  // a control you close your hand on: a bar standing out of the panel towards you, on an arm or in a slot
  const bar = (parent, y, z, len, mat = 'plastic_dark') => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, len, 16), M(mat)); b.rotation.z = Math.PI / 2; b.position.set(-len / 2 - 0.02, y, z); parent.add(b); const e = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 14, 8), M(mat)); e.position.set(-len - 0.02, y, z); parent.add(e); return b; };
  // the priming lever: a steel arm on a pivot boss, its handle standing out at the end, swinging over a plate from REST (up)
  // to its stop, and sprung back. Each full pull pushes fuel up the line
  const LP = { x: FX - 0.032, y: 1.14, z: 4.62 }, ARM = 0.2, REST = -0.62, DOWN = 0.72;
  const quad = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#25282a'; c.fillRect(0, 0, w, h); const cx = 46, cy = 128, R = 168; // the pivot, left middle
    c.strokeStyle = '#c9a227'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, R, REST, DOWN); c.stroke();
    for (const an of [REST, DOWN]) { c.beginPath(); c.moveTo(cx + Math.cos(an) * (R - 16), cy + Math.sin(an) * (R - 16)); c.lineTo(cx + Math.cos(an) * (R + 16), cy + Math.sin(an) * (R + 16)); c.stroke(); }
    c.fillStyle = '#e4e0d0'; c.font = 'bold 22px Arial'; c.textAlign = 'left'; c.fillText('PRIME', 16, 34); c.font = 'bold 14px Arial'; c.fillText('PULL FULLY DOWN', 16, 236);
  });
  B.plane(new THREE.MeshStandardMaterial({ map: quad, roughness: 0.6 }), FX - 0.001, LP.y, LP.z + 0.098, 0.3, 0.3, -Math.PI / 2);
  B.cyl('steel_dark', FX - 0.013, LP.y, LP.z, 0.032, 0.032, 0.026, 18, 0, 0, Math.PI / 2);
  const lever = new THREE.Group(); lever.position.set(LP.x, LP.y, LP.z); lever.rotation.x = REST; floor.group.add(lever);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.03, ARM), M('steel')); arm.position.set(-0.004, 0, ARM / 2); lever.add(arm);
  for (const [z, r] of [[0, 0.024], [ARM, 0.02]]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.026, 18), M('steel')); h.rotation.z = Math.PI / 2; h.position.set(-0.006, 0, z); lever.add(h); }
  bar(lever, 0, ARM, 0.12);
  // START: a sprung rotary switch, OFF RUN START; it goes back to RUN when you let go
  const plate = (y, z, w, h, draw) => B.plane(new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(w * 1400), Math.round(h * 1400), draw), roughness: 0.6 }), FX - 0.0015, y, z, w, h, -Math.PI / 2);
  const KZ = 5.1, KY = 1.18;
  plate(KY, KZ, 0.17, 0.15, (c, w, h) => { c.fillStyle = '#25282a'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4e0d0'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('OFF', w * 0.17, h * 0.42); c.fillText('RUN', w * 0.5, h * 0.17); c.fillStyle = '#7fd06a'; c.fillText('START', w * 0.82, h * 0.3); });
  const knob = new THREE.Group(); knob.position.set(FX - 0.002, KY - 0.012, KZ); floor.group.add(knob);
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.034, 0.02, 24), M('steel_dark')); c.rotation.z = Math.PI / 2; c.position.x = -0.01; knob.add(c);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.062, 0.013), M('plastic_dark')); f.position.x = -0.034; knob.add(f); const m = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.022, 0.004), M('paper')); m.position.set(-0.05, 0.018, 0); knob.add(m); }
  const KRUN = 0, KSTART = 0.85;
  // STOP: a red mushroom
  B.cyl('steel_dark', FX - 0.01, 1.2, 5.35, 0.022, 0.022, 0.02, 16, 0, 0, Math.PI / 2); B.cyl('door_fire', FX - 0.03, 1.2, 5.35, 0.04, 0.035, 0.022, 24, 0, 0, Math.PI / 2);
  sign(B, 'STOP', FX - 0.002, 1.137, 5.35, -Math.PI / 2, 0.11, 0.03, { bg: '#25282a', font: 'bold 22px Arial' });
  // SPEED: a stick in an upright slot, sprung down
  const TZ = 5.05, TY = 0.94, slot = (z, y, h, name, up, dn, col) => {
    plate(y, z, 0.15, h, (c, w, q) => { c.fillStyle = '#25282a'; c.fillRect(0, 0, w, q); c.fillStyle = '#0a0a0a'; c.fillRect(w * 0.5 - 7, q * 0.24, 14, q * 0.62); c.fillStyle = '#e4e0d0'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText(name, w / 2, q * 0.15); c.font = 'bold 15px Arial'; c.fillStyle = col; c.fillText(up, w * 0.2, q * 0.36); c.fillText(dn, w * 0.2, q * 0.84); });
  };
  slot(TZ, TY, 0.2, 'SPEED', '+', '\u2212', '#e4e0d0');
  const stick = new THREE.Group(); stick.position.set(FX, TY - 0.055, TZ); floor.group.add(stick);
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12), M('steel')); c.rotation.z = Math.PI / 2; c.position.x = -0.012; stick.add(c); bar(stick, 0, 0, 0.11); }
  // the breaker: a red bar in a bigger slot; up is ON
  const BZ = 5.33, BY = 0.95;
  slot(BZ, BY, 0.24, 'BREAKER', 'ON', 'OFF', '#e4e0d0');
  const brk = new THREE.Group(); brk.position.set(FX, BY - 0.068, BZ); floor.group.add(brk);
  { const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.05), M('steel')); c.position.x = -0.014; brk.add(c); bar(brk, 0, 0, 0.12, 'door_fire'); }
  // the instruction card and the warning, on the side you see as you come in
  note(floor, 'b2_panel', 32.3, 1.35, 5.4785, { flat: false, ry: 0, kind: 'card', w: 0.13, h: 0.18 });
  sign(B, 'WARNING · MAY START AUTOMATICALLY', 32.55, 1.38, 5.477, 0, 0.36, 0.09, { bg: '#c9a227', fg: '#111', font: 'bold 22px Arial' });
  // conduit from the cabinet's top over to the generator
  pipeRun(B, 'steel_dark', [[32.6, 1.7, 4.8], [32.6, 2.6, 4.8], [35.5, 2.6, 4.8], [35.5, 2.15, 4.8]], 0.022);

  // ---------------- your hand on it ----------------
  // the right hand, in the world, on whichever control it's at (the left one has the flashlight: viewmodel.js)
  const hand = new THREE.Group(); hand.rotation.y = -Math.PI / 2; hand.visible = false; floor.group.add(hand);
  let fist = null, pinch = null; const hv = { at: -1, k: 0, p: new THREE.Vector3() };
  const hands = () => { if (fist) return; fist = buildHand(GRIP.torch); pinch = buildHand(GRIP.pinch); fist.scale.setScalar(1.12); pinch.scale.setScalar(1.12); hand.add(fist, pinch); hand.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); };
  const reach = (st) => { // where that control's handle is now, in the floor's own frame
    if (st === 0) return DUST.set(LP.x - 0.09, LP.y - Math.sin(lever.rotation.x) * ARM, LP.z + Math.cos(lever.rotation.x) * ARM);
    if (st === 1) return DUST.set(FX - 0.045, KY - 0.012, KZ);
    if (st === 2) return DUST.set(FX - 0.085, stick.position.y, TZ);
    return DUST.set(FX - 0.09, brk.position.y, BZ);
  };
  function moveHand(dt, want) {
    hands();
    // off one control, down out of the way, and up on to the next
    if (hv.at !== want) { hv.k = Math.max(0, hv.k - dt / 0.16); if (hv.k <= 0) { hv.at = want; fist.visible = want !== 1; pinch.visible = want === 1; } } else hv.k = Math.min(1, hv.k + dt / 0.22);
    hand.visible = hv.at >= 0; if (!hand.visible) return;
    const q = reach(Math.max(0, hv.at)), o = 1 - smooth(hv.k); hand.position.set(q.x - 0.10 * o, q.y - 0.42 * o, q.z + 0.05 * o); hand.rotation.set(0, -Math.PI / 2, 0); hand.rotation.z = 0;
    if (hv.at === 1) pinch.rotation.z = -knob.rotation.x * 0.5; else pinch.rotation.z = 0;
  }

  // ---------------- how it runs ----------------
  const eng = { x: 38, y: floor.y + 1, z: 5 }, at = { x: FX, y: floor.y + 1.15, z: 4.85 };
  let leverV = 0, armed = true, tick = 0, crankT = 0, catchAt = 3.2, coughed = false, sndT = 0, bk = 0, noiseT = 0, thrV = 0, wob = 0, warm = false, shake = 0, letGo = false, tickLed = 0, hzT = 0;
  const loud = (r, dt) => { noiseT -= dt; if (noiseT <= 0) { noiseT = 1.1; G.noise(38, floor.y, 5, r, 'generator'); } };
  const loopOn = (v) => { if (!floor.genLoop) floor.genLoop = G.audio.loop('generator', { x: 38, y: floor.y + 1.2, z: 5 }, v); };
  const loopOff = () => { if (floor.genLoop) { floor.genLoop.stop(0.25); floor.genLoop = null; } };
  function stall(bang) { gen.running = false; gen.st = 1; gen.good = 0; crankT = 0; catchAt = 1.5; coughed = true; warm = true; letGo = true; loopOff(); G.audio.play('sputter', { pos: eng, vol: bang ? 1.2 : 0.8 }); if (bang) { G.audio.play('leverClunk', { pos: eng, vol: 1.1, delay: 0.1 }); G.noise(38, floor.y, 5, 34, 'generator'); } }
  // press: the button is held. away: you're looking over your shoulder (or have stepped back)
  function work(dt, press, away) {
    // --- the lever: it goes down only if you pull it, and comes back up by itself
    const pulling = gen.st === 0 && press, a = lever.rotation.x;
    if (pulling) { leverV = Math.min(6.2, leverV + dt * 13); } else leverV = Math.max(-7, Math.min(leverV, 0) - dt * 26);
    let na = a + leverV * dt * (pulling && gen.fuel < 0.5 ? 1.35 : 1);
    if (na >= DOWN) { na = DOWN; if (leverV > 0 && armed) { armed = false; G.audio.play('leverClunk', { pos: at, vol: 1 }); stroke(); } leverV = Math.max(0, Math.min(leverV, 0)); }
    if (na <= REST) { na = REST; if (a > REST + 0.03) G.audio.play('leverClunk', { pos: at, vol: 0.35, light: true }); leverV = 0; armed = true; }
    if (!armed && na < REST + 0.25) armed = true;
    if (pulling && leverV > 0) { tick += Math.abs(na - a); if (tick > 0.3) { tick = 0; G.audio.play('leverTick', { pos: at, vol: 0.45 }); } }
    lever.rotation.x = na;
    // the pressure leaks away slowly till the line's full and its check valve shuts
    if (gen.st === 0) gen.p = Math.max(0, gen.p - dt * (away ? 0.02 : 0.012));
    // --- START
    const crank = gen.st === 1 && press && !letGo; if (!press) letGo = false;
    knob.rotation.x = damp(knob.rotation.x, crank ? KSTART : KRUN, 16, dt); gen.cranking = crank;
    if (crank) {
      crankT += dt; sndT -= dt; if (sndT <= 0) { sndT = 0.52; G.audio.play('crank', { pos: eng, n: 4, vol: 2 }); }
      loud(17, dt); shake = 0.0022; gen.hz = 45 + 4 * Math.random();
      if (!coughed && crankT > catchAt * 0.52) { coughed = true; G.audio.play('sputter', { pos: eng, vol: 0.75 }); shake = 0.006; }
      if (crankT > catchAt) { gen.st = 2; gen.running = true; gen.hz = 51; hzT = 5; gen.good = 0; letGo = true; wob = 0; G.audio.play('sputter', { pos: eng, vol: 1.1 }); loopOn(1.6); G.noise(38, floor.y, 5, 30, 'generator'); shake = 0.009; }
    } else if (gen.st === 1) { crankT = Math.max(0, crankT - dt * 1.4); sndT = Math.min(sndT, 0.05); }
    // --- running, and not yet steady: it wants to die, and it wants to race
    if (gen.st === 2) {
      const on = press && !letGo; wob += dt;
      if (away) { hzT = damp(hzT, 0, 5, dt); gen.hz += (gen.hz > 55 ? -1.1 : 0) * dt; gen.good = Math.max(0, gen.good - dt * 0.12); } // (it drifts down a little, and no further)
      else {
        const want = on ? 7.4 : -5.6, w = 2.1 * Math.sin(wob * 1.9) + 1.5 * Math.sin(wob * 3.3 + 1);
        hzT = damp(hzT, want + w * (warm ? 0.8 : 1), 4.2, dt); gen.hz += hzT * dt;
        const ok = gen.hz >= HZ[0] - 0.2 && gen.hz <= HZ[1] + 0.2; gen.good = Math.max(0, gen.good + (ok ? dt : -dt * 0.35));
      }
      gen.thr = damp(gen.thr, on && !away ? 1 : 0, 12, dt); loud(26, dt); shake = 0.0012 + 0.004 * Math.min(1, Math.abs(gen.hz - 60) / 9);
      if (gen.hz < 45.5) stall(false); else if (gen.hz > 74.5) stall(true);
      else if (gen.good >= NEED) { gen.st = 3; letGo = true; G.audio.play('clack', { pos: at, vol: 0.6 }); }
    } else gen.thr = damp(gen.thr, gen.st >= 3 ? 0.5 : 0, 6, dt);
    if (gen.st === 3) { gen.hz = damp(gen.hz, 60, 3, dt); loud(26, dt); shake = 0.0008;
      const go = press && !letGo && !away; if (go && bk === 0) G.audio.play('leverTick', { pos: at, vol: 0.6 });
      bk = clamp(bk + (go ? dt / 0.3 : -dt / 0.25), 0, 1);
      if (bk >= 1) { gen.st = 4; G.audio.play('leverClunk', { pos: at, vol: 0.8 }); G.audio.play('clack', { pos: { x: 31, y: floor.y + 2, z: 0.9 }, vol: 0.8, delay: 0.16 }); G.noise(38, floor.y, 5, 40, 'generator'); gen.doneT = 0; wait(0.42, () => G.game.powerOn()); }
    }
  }
  function stroke() {
    G.audio.play('pump', { pos: at, vol: gen.fuel > 0.5 ? 0.9 : 0.5 }); G.noise(at.x, floor.y, at.z, 5, 'generator');
    if (gen.fuel > 0.5) {
      gen.primes++; gen.p = Math.min(1, gen.p + 1.06 / PULLS);
      if (gen.p >= 0.93) { gen.p = 1; gen.st = 1; letGo = true; G.audio.play('clack', { pos: at, vol: 0.45, delay: 0.2 }); }
    } else { gen.dry = (gen.dry || 0) + 1; gen.primes = 0; if (gen.dry >= 2 && !G.flag('fuelValve')) G.setFlag('noFuel'); }
  }
  const draw = (dt) => { // what shows, whether you're at it or not
    const pw = G.flag('power');
    gen.fuel = damp(gen.fuel, G.flag('fuelValve') ? 1 : 0, 0.25, dt);
    needle.rotation.z = 1.2 - gen.fuel * 2.3;
    lamps.fuel.material.emissiveIntensity = gen.fuel < 0.6 ? 2.0 * (G.t % 1.2 < 0.6 ? 1 : 0.2) : 0;
    lamps.primed.material.emissiveIntensity = gen.st >= 1 ? 2.0 : 0;
    lamps.run.material.emissiveIntensity = pw || gen.st >= 3 ? 2.2 : gen.st === 2 ? (G.t % 0.36 < 0.18 ? 1.8 : 0.25) : gen.cranking ? (Math.random() < 0.5 ? 1 : 0.2) : 0;
    stick.position.y = TY - 0.055 + 0.085 * gen.thr; brk.position.y = BY - 0.068 + 0.13 * smooth(bk);
    const jig = gen.running ? 1 : 0; gen.gk = damp(gen.gk || 0, jig, 1.6, dt); gen.pk = damp(gen.pk || 0, gen.p, 9, dt);
    setNeedle(0, gen.pk * 38 + (jig ? Math.sin(G.t * 23) * 0.3 : 0)); setNeedle(1, gen.running || gen.cranking ? gen.hz + Math.sin(G.t * 31) * 0.12 : damp(45 + 30 * needles[1].k, 44, 5, dt));
    setNeedle(2, 480 * gen.gk * (gen.running ? gen.hz / 60 : 1)); setNeedle(3, 58 * gen.gk + jig * Math.sin(G.t * 9) * 0.6);
    faces.forEach((m, i) => { m.emissiveIntensity = damp(m.emissiveIntensity, panel.open && i === (gen.st === 0 ? 0 : gen.st < 3 ? 1 : -1) ? 0.3 : 0.05, 6, dt); });
    if (floor.genLoop && floor.genLoop.param && !pw) floor.genLoop.param('hz', gen.hz);
  };

  // ---------------- standing at it ----------------
  // the face leans a little towards whatever your hand is on
  const LEAN = [[-0.03, 0.01, -0.18], [0.0, 0.01, -0.18], [0.0, 0.0, -0.18], [0.03, 0.0, -0.19], [0.03, 0.0, -0.19]], lean = [0, 0, -0.2];
  const SAY = ['Pull the lever all the way down, let it up, repeat', 'Hold to crank it until it catches', 'Hold for more, let go for less. Keep it in the green', 'Hold to throw the breaker', ''];
  const panel = gen.panel = handsOn({
    stand: [31.40, 5.0], off: [31.1, 31.6, 4.7, 5.3], look: LOOK, corner: [FX - 0.03, floor.y + 1.7, 5.475],
    eye(dt, out) { const q = LEAN[gen.st]; for (let i = 0; i < 3; i++) lean[i] = damp(lean[i], q[i], 5, dt); out.x = 31.37; out.y = floor.y + 1.31 + lean[1]; out.z = 5.0 + lean[0]; out.yaw = -Math.PI / 2 - lean[0] * 0.6; out.pitch = lean[2]; return out; },
    enter() { hands(); letGo = true; hv.at = -1; hv.k = 0; for (let i = 0; i < 3; i++) lean[i] = LEAN[gen.st][i]; },
    close() { hand.visible = false; hv.at = -1; if (gen.st === 2 && gen.running) gen.left = 0; },
    over: () => gen.st >= 4,
    work(dt, press, away) { if (gen.st >= 4) gen.doneT = (gen.doneT || 0) + dt; work(dt, press, away); moveHand(dt, gen.st < 4 ? gen.st : 3); panel.shake = Math.max(panel.shake, shake); shake = 0; },
    done: () => gen.st >= 4 && gen.doneT > 1.7,
    show: (press) => { const let_ = letGo && press && gen.st !== 0; return { text: let_ ? 'Let go' : SAY[gen.st], warn: let_, bar: gen.st === 0 ? gen.p : gen.st === 2 ? gen.good / NEED : null }; },
  });
  floor.interact({ pos: new THREE.Vector3(FX - 0.02, floor.y + 1.25, 5), radius: 0.42, reach: 1.9, verb: 'Start the generator', enabled: () => !G.flag('power') && gen.st < 4 && !panel.open, use: panel.enter });
  floor.updaters.push((dt) => {
    if (!panel.tick()) {
      work(dt, false, true); moveHand(dt, -1);
      if (gen.st === 2) { gen.left = (gen.left || 0) + dt; if (gen.left > 4) stall(false); } // nobody at it: it dies
      if (gen.st === 3) loopOn(1.6);
    } else gen.left = 0;
    draw(dt);
  });
  keep('b2.gen', {
    save: () => ({ fuel: gen.fuel, st: gen.st === 2 ? 1 : gen.st, p: Math.round(gen.p * 100) / 100 }), busy: () => gen.st === 4 && !G.flag('power'),
    load: (v) => { gen.fuel = v.fuel || 0; gen.st = Math.min(3, v.st || 0); gen.p = v.p || 0; if (gen.st === 3) { gen.running = true; gen.hz = 60; } if (gen.st >= 1) { crankT = 0; } },
    after: () => { if (G.flag('power')) { gen.st = 4; gen.p = 1; bk = 1; gen.running = true; gen.hz = 60; gen.gk = 1; floor.genLoop = G.audio.loop('generator', { x: 38, y: floor.y + 1.2, z: 5 }, 0); } },
  });
  return gen;
}
