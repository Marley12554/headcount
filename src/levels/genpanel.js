// Starting the generator, by hand, at its control cabinet. Use steps you up to it; from there you take hold of each control
// yourself, with a finger or the mouse, and it goes where you take it (handson.js). Any of them, any time; the machine does what
// a real one would, and nothing on the screen says which is next (the user): the notepad, the labels, lamps and gauges do.
//   PRIME    pull the lever all the way down, let it spring back, again, till the fuel pressure is in the green and stays there.
//            Go on pulling and it goes on up, stiffer all the time, through the green and out of it, till the relief valve lets go and
//            blows it back down into the green. No harm in it, and nothing lost
//   START    push it in and keep it in: it turns over, coughs, and catches. Not primed, it only ever turns over
//   SPEED    it runs rough, and wants less as it warms: slide it up and down to keep the needle in the green till it settles.
//            It stays where you leave it. Too slow and the engine dies, too fast and it trips
//   BREAKER  heave the lever up against its spring till it goes over and throws itself on (breaker.js). It won't stay on till she's
//            running steady: with nothing running it throws itself straight off again; on a rough engine the load drags her down and
//            it trips
//   STOP     stops her
// None of it can be got wrong for good: the worst is cranking her again. The building goes on round you the whole time.
import { outlineOn } from '../game/outline.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { keep } from '../game/save.js';
import { met, when, tryLine } from '../game/met.js';
import { sign, plate as plaque, wait } from '../game/things.js';
import { jotter } from '../game/jotter.js';
import { handsOn } from '../game/handson.js';
import { pipeRun, pipeCollar } from './common.js';
import { GX } from './genset.js';
import { breaker, SWING, REACH } from './breaker.js';
import { clamp, damp, lerp } from '../util.js';

const HZ = [57, 63], NEED = 6, PULLS = 6; // the green, how long it has to be held there (s), and full pulls to prime it
const PSI = 38, BLOW = 60 / PSI, SEAT = 45 / PSI; // the gauge's figure when it's primed (gen.p = 1), and where the relief valve opens and shuts

export function controlCabinet(floor, B, g, needle, set) {
  const FX = 32.15; // its face; you stand to the west of it
  const gen = floor.gen = { primes: 0, running: false, fuel: 0, st: 0, p: 0, hz: 0, good: 0, thr: 0 };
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
  const A0 = -2.2, SW = 4.4, dial = (name, lo, hi, green, ticks, mul, red) => canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#e8e5da'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2);
    const an = (v) => A0 + SW * (v - lo) / (hi - lo);
    if (green) { c.strokeStyle = '#1f8a30'; c.lineWidth = 26; c.beginPath(); c.arc(0, 0, 106, an(green[0]) - Math.PI / 2, an(green[1]) - Math.PI / 2); c.stroke(); }
    if (red) { c.strokeStyle = '#b3261e'; c.lineWidth = 9; c.beginPath(); c.moveTo(Math.sin(an(red)) * 84, -Math.cos(an(red)) * 84); c.lineTo(Math.sin(an(red)) * 122, -Math.cos(an(red)) * 122); c.stroke(); } // (where its relief valve opens)
    c.strokeStyle = '#141414'; c.fillStyle = '#141414'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k <= ticks; k++) {
      const v = lo + (hi - lo) * k / ticks, a = an(v), big = !(k % mul); c.lineWidth = big ? 7 : 3;
      c.beginPath(); c.moveTo(Math.sin(a) * (big ? 92 : 102), -Math.cos(a) * (big ? 92 : 102)); c.lineTo(Math.sin(a) * 118, -Math.cos(a) * 118); c.stroke();
      if (big) { c.font = 'bold 27px Arial'; c.fillText(String(Math.round(v)), Math.sin(a) * 68, -Math.cos(a) * 68); }
    }
    c.font = 'bold 27px Arial'; c.fillText(name, 0, 92);
  });
  const G4 = [['FUEL', 0, 80, [30, 50], 8, 2, 60], ['HERTZ', 45, 75, HZ, 6, 2], ['VOLTS', 0, 600, null, 12, 4], ['OIL', 0, 100, null, 10, 2]], needles = [], faces = []; // (all lit a little more while you're at it)
  G4.forEach(([name, lo, hi, green, ticks, mul, red], i) => {
    const z = 4.665 + i * 0.2235, t = dial(name, lo, hi, green, ticks, mul, red);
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
  const LP = { x: FX - 0.032, y: 1.14, z: 4.62 }, ARM = 0.2, REST = -0.75, DOWN = 0.85;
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
  const plate = (y, z, w, h, draw) => B.plane(new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(w * 1400), Math.round(h * 1400), draw), roughness: 0.6 }), FX - 0.0015, y, z, w, h, -Math.PI / 2);
  // START and STOP: two big sprung mushrooms, green and red, each in a steel collar; they go in under your thumb and come back
  const PY = 1.225, button = (z, name, mat, col) => {
    plate(PY, z, 0.15, 0.17, (c, w, h) => { c.fillStyle = '#25282a'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.font = 'bold 24px Arial'; c.textAlign = 'center'; c.fillText(name, w / 2, h * 0.17); });
    B.cyl('steel_dark', FX - 0.008, PY - 0.018, z, 0.045, 0.045, 0.016, 28, 0, 0, Math.PI / 2);
    const b = new THREE.Group(); b.position.set(FX - 0.016, PY - 0.018, z); floor.group.add(b);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 18), M('steel')), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.038, 0.02, 30), mat); st.rotation.z = cap.rotation.z = Math.PI / 2; st.position.x = -0.012; cap.position.x = -0.034; b.add(st, cap); return b;
  };
  const green = M('door_fire').clone(); green.color = new THREE.Color(0x2c7a35); green.map = null;
  const start = button(5.1, 'START', green, '#7fd06a'), stop = button(5.35, 'STOP', M('door_fire'), '#e08a7c'), IN = 0.017;
  // SPEED: a bar in an upright slot, and it stays where it's put. Beside it the breaker, in a case of its own
  const TZ = 5.09, BZ = 5.335, SY = 0.975, SH = 0.31, LOW = SY - 0.105, TRAVEL = 0.19, slot = (z, name, up, dn, marks) => plate(SY, z, 0.17, SH, (c, w, q) => {
    c.fillStyle = '#25282a'; c.fillRect(0, 0, w, q); const Y = (k) => q * (0.5 + (SY - LOW - TRAVEL * k) / SH); c.fillStyle = '#0a0a0a'; c.fillRect(w * 0.5 - 8, Y(1) - 16, 16, Y(0) - Y(1) + 32); c.fillStyle = '#e4e0d0'; c.textAlign = 'center'; c.font = 'bold 24px Arial'; c.fillText(name, w / 2, q * 0.085); c.font = 'bold 21px Arial'; c.fillText(up, w * 0.2, Y(1) + 7); c.fillText(dn, w * 0.2, Y(0) + 7);
    c.strokeStyle = '#8f8b7e'; c.lineWidth = 2; if (marks) for (let k = 0; k <= 1.001; k += 0.125) { c.beginPath(); c.moveTo(w * 0.68, Y(k)); c.lineTo(w * (Math.round(k * 8) % 4 ? 0.76 : 0.84), Y(k)); c.stroke(); }
  });
  slot(TZ, 'SPEED', 'FAST', 'SLOW', true);
  const stick = new THREE.Group(); stick.position.set(FX, LOW, TZ); floor.group.add(stick);
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12), M('steel')); c.rotation.z = Math.PI / 2; c.position.x = -0.012; stick.add(c); bar(stick, 0, 0, 0.09); }
  const brk = breaker(floor, B, FX, SY, BZ);
  // the fuel line's relief valve, between the lever and START: a brass body with its waste pipe going back in to the tank, and a stem
  // that jumps out as it blows
  const RV = { x: FX - 0.034, y: 1.232, z: 4.946 };
  B.cyl('steel_dark', FX - 0.004, RV.y, RV.z, 0.024, 0.024, 0.008, 20, 0, 0, Math.PI / 2); B.cyl('brass', FX - 0.018, RV.y, RV.z, 0.0135, 0.0135, 0.036, 16, 0, 0, Math.PI / 2); B.cyl('brass', FX - 0.03, RV.y, RV.z, 0.02, 0.02, 0.016, 6, 0, 0, Math.PI / 2); B.cyl('brass', FX - 0.046, RV.y, RV.z, 0.0125, 0.015, 0.018, 16, 0, 0, Math.PI / 2);
  pipeRun(B, 'copper', [[FX - 0.02, RV.y, RV.z], [FX - 0.02, RV.y - 0.062, RV.z], [FX + 0.01, RV.y - 0.062, RV.z]], 0.0065);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 12), M('steel')); stem.rotation.z = Math.PI / 2; floor.group.add(stem);
  plate(RV.y - 0.094, RV.z, 0.1, 0.032, (c, w, h) => { c.fillStyle = '#25282a'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4e0d0'; c.font = 'bold 24px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('RELIEF', w / 2, h / 2 + 1); });
  // how whoever looks after it does it, on a pad hung under the lever; and the warning, on the side you see as you come in
  const pad = jotter(floor, 'b2_panel', FX - 0.004, 0.897, 4.655, { ry: -Math.PI / 2, w: 0.2, h: 0.142 });
  plaque(B, ['WARNING', 'THIS SET MAY START', 'BY ITSELF'], 32.45, 1.36, 5.477, 0, 0.42, 0.2, { bg: '#c9a227', fg: '#141414', cap: 0.032 });
  // its cables: two short conduits out of the top and straight across to the box on the alternator, a gland at each end
  for (const z of [4.74, 4.9]) { pipeRun(B, 'steel', [[32.5, 1.7, z], [32.5, 1.86, z], [33.3, 1.86, z]], 0.024); pipeCollar(B, 'steel_dark', [32.5, 1.705, z], [32.5, 1.86, z], 0.024); pipeCollar(B, 'steel_dark', [33.295, 1.86, z], [32.5, 1.86, z], 0.024); }

  // ---------------- what you can take hold of ----------------
  const W = (v, x, y, z) => v.set(x, floor.y + y, z), handleY = () => LP.y - Math.sin(lever.rotation.x) * ARM;
  const cLever = { id: 'lever', r: 0.05, at: (v) => W(v, LP.x - 0.09, handleY(), LP.z + Math.cos(lever.rotation.x) * ARM), to: (v) => W(v, LP.x - 0.03, lerp(LP.y, handleY(), 0.45), LP.z + Math.cos(lever.rotation.x) * ARM * 0.45) };
  const cStart = { id: 'start', r: 0.05, press: true, at: (v) => W(v, FX - 0.05, PY - 0.018, 5.1) }, cStop = { id: 'stop', r: 0.045, press: true, at: (v) => W(v, FX - 0.05, PY - 0.018, 5.35) };
  const cSpeed = { id: 'speed', r: 0.05, at: (v) => W(v, FX - 0.08, stick.position.y, TZ) }, cBrk = { id: 'breaker', r: 0.06, at: (v) => { const [x, y] = brk.tip; return W(v, x, y, BZ); } };

  // ---------------- how it runs ----------------
  const eng = { x: GX, y: floor.y + 1, z: 5 }, at = { x: FX, y: floor.y + 1.15, z: 4.85 };
  let blink = 0, leverV = 0, armed = true, tick = 0, crankT = 0, catchAt = 3.2, coughed = false, sndT = 0, bk0 = 0, bkN = 0, offT = 0, vent = 0, idle = 0, jump = 0, mistT = 0, noiseT = 0, thr0 = 0, thrT = 0, y0 = 0, wob = 0, ran = 0, shake = 0;
  const loud = (r, dt) => { noiseT -= dt; if (noiseT <= 0) { noiseT = 1.1; G.noise(GX, floor.y, 5, r, 'generator'); } };
  const loopOn = (v) => { if (!floor.genLoop) floor.genLoop = G.audio.loop('generator', { x: GX, y: floor.y + 1.2, z: 5 }, v); };
  const loopOff = () => { if (floor.genLoop) { floor.genLoop.stop(0.25); floor.genLoop = null; } };
  function stall(bang) { gen.running = false; gen.st = 1; gen.good = 0; crankT = 0; catchAt = 1.5; coughed = true; loopOff(); G.audio.play('sputter', { pos: eng, vol: bang ? 1.2 : 0.8 }); if (bang) { G.audio.play('leverClunk', { pos: eng, vol: 1.1, delay: 0.1 }); G.noise(GX, floor.y, 5, 34, 'generator'); } }
  // away: you're reading the pad, or not at it
  function work(dt, away) {
    const primed = gen.st >= 1;
    // --- the lever goes where you take it, against the pressure it has built up already, stiffer with every pull; let go, it springs back
    const a = lever.rotation.x; let na;
    if (cLever.held) {
      if (cLever.fresh) { y0 = handleY(); G.audio.play('leverTick', { pos: at, vol: 0.25 }); }
      const want = clamp(Math.asin(clamp((LP.y - y0 - cLever.dy) / ARM, -0.95, 0.95)), REST, DOWN), step = (want - a) * (1 - Math.exp(-30 * dt)), most = (primed ? 4 - 1.6 * clamp(gen.p - 1, 0, 0.65) : gen.fuel < 0.5 ? 11 : 7.5 - 3.5 * gen.p) * dt;
      na = a + clamp(step, -12 * dt, most); if (want >= DOWN - 0.01 && na > DOWN - 0.03) na = DOWN; if (want <= REST + 0.01 && na < REST + 0.03) na = REST; leverV = 0;
      tick += Math.max(0, na - a); if (tick > 0.3) { tick = 0; G.audio.play('leverTick', { pos: at, vol: 0.45 }); }
    } else { leverV = Math.max(-7, Math.min(leverV, 0) - dt * 26); na = a + leverV * dt; }
    if (na >= DOWN) { na = DOWN; if (armed) { armed = false; G.audio.play('leverClunk', { pos: at, vol: 1 }); stroke(); } }
    if (na <= REST) { na = REST; if (a > REST + 0.03) G.audio.play('leverClunk', { pos: at, vol: 0.35, light: true }); leverV = 0; }
    if (na < REST + 0.4) armed = true;
    lever.rotation.x = na;
    // the pressure leaks away slowly till the line's full and its check valve shuts
    if (gen.st === 0) gen.p = Math.max(0, gen.p - dt * (away ? 0.02 : 0.012));
    else { // over what it's set to, it blows, and shuts again in the green; short of that, what's over the green weeps off by itself
      if (vent) { gen.p -= (0.25 + 1.5 * (gen.p - SEAT)) * dt; if (gen.p <= SEAT) { vent = 0; G.audio.play('leverTick', { pos: at, vol: 0.7 }); } }
      else if (gen.p > 1 && (idle += dt) > 1.2) gen.p = Math.max(1, gen.p - dt * (gen.p * PSI > 47 ? 0.14 : gen.running ? 0.03 : 0.004));
    }
    // --- START
    const on = cStart.held && !away, crank = on && !gen.running && gen.st < 4; if (on && cStart.fresh) G.audio.play('clack', { pos: at, vol: 0.35 });
    start.position.x = damp(start.position.x, FX - 0.016 + (on ? IN : 0), 30, dt); gen.cranking = crank;
    if (on && cStart.fresh && gen.running) { G.audio.play('leverTick', { pos: eng, vol: 1 }); G.audio.play('leverClunk', { pos: eng, vol: 0.7, delay: 0.05 }); shake = 0.004; } // (its teeth, on a wheel that's already going round)
    if (crank) {
      crankT += dt; sndT -= dt; if (sndT <= 0) { sndT = 0.52; G.audio.play('crank', { pos: eng, n: 4, vol: 2 }); }
      loud(17, dt); shake = 0.0022; gen.hz = 45 + 4 * Math.random();
      if (!primed) { // no fuel at the engine: round and round. With a little in the line, a cough now and then that comes to nothing
        if (gen.p > 0.3 && crankT > 1.7) { crankT = -1.2; G.audio.play('sputter', { pos: eng, vol: 0.55 }); shake = 0.005; }
        gen.dryT = (gen.dryT || 0) + dt; if (gen.fuel < 0.5 && gen.dryT > 3 && !G.flag('fuelValve')) G.setFlag('noFuel');
      } else {
        if (!coughed && crankT > catchAt * 0.52) { coughed = true; G.audio.play('sputter', { pos: eng, vol: 0.75 }); shake = 0.006; }
        if (crankT > catchAt) { gen.st = 2; gen.running = true; gen.hz = 57; gen.good = 0; ran = 0; wob = 0; G.audio.play('sputter', { pos: eng, vol: 1.1 }); loopOn(1.6); G.noise(GX, floor.y, 5, 30, 'generator'); shake = 0.009; }
      }
    } else if (!gen.running) { crankT = Math.max(0, crankT - dt * 1.4); sndT = Math.min(sndT, 0.05); }
    // --- STOP
    const off = cStop.held && !away; if (off && cStop.fresh) { G.audio.play('clack', { pos: at, vol: 0.45 }); if (gen.running && gen.st < 4) stall(false); }
    stop.position.x = damp(stop.position.x, FX - 0.016 + (off ? IN : 0), 30, dt);
    // --- SPEED: stiff enough to stay where you leave it
    if (cSpeed.held) {
      if (cSpeed.fresh) { thr0 = gen.thr; G.audio.play('leverTick', { pos: at, vol: 0.25 }); }
      const q = gen.thr, k = clamp(thr0 + cSpeed.dy / TRAVEL, 0, 1); gen.thr = damp(q, k, 26, dt); if (Math.abs(gen.thr - k) < 0.004) gen.thr = k; thrT += Math.abs(gen.thr - q); if (thrT > 0.125) { thrT = 0; G.audio.play('leverTick', { pos: at, vol: 0.3 }); }
      if ((gen.thr === 0 || gen.thr === 1) && q !== gen.thr) G.audio.play('leverClunk', { pos: at, vol: 0.4, light: true });
    }
    // --- running, and not yet steady: cold, it wants a good deal more than it will once it's warm, and it hunts up and down
    if (gen.st === 2) {
      const k = gen.good / NEED; wob += dt; ran += dt;
      if (away) { gen.hz = clamp(gen.hz + clamp(60 - gen.hz, -0.8, 0.8) * dt, 50, 70); gen.good = Math.max(0, gen.good - dt * 0.12); } // (while you're reading it keeps going, but gets no steadier)
      else {
        const want = 40 + 40 * gen.thr - 7 * (1 - k) + (2.6 * Math.sin(wob * 0.9) + 1.7 * Math.sin(wob * 1.9 + 1)) * (1.1 - 0.6 * k), most = ran < 3 ? 2.2 : 5;
        gen.hz += clamp((want - gen.hz) * 1.7, -most, 7) * dt;
        const ok = gen.hz >= HZ[0] - 0.2 && gen.hz <= HZ[1] + 0.2; gen.good = Math.max(0, gen.good + (ok ? dt : -dt * 0.35));
      }
      loud(26, dt); shake = Math.max(shake, 0.0012 + 0.004 * Math.min(1, Math.abs(gen.hz - 60) / 9));
      if (gen.hz < 45.5) stall(false); else if (gen.hz > 74.5) stall(true);
      else if (gen.good >= NEED) { gen.st = 3; G.audio.play('clack', { pos: at, vol: 0.6 }); }
    }
    if (gen.st === 3) { gen.hz = damp(gen.hz, 58.5 + 3 * gen.thr, 3, dt); loud(26, dt); shake = Math.max(shake, 0.0008); } // (warm, it looks after itself)
    // --- the breaker: it fights you, then it goes over and throws itself on. It only stays on an engine that can carry the load
    const box = { x: FX - 0.05, y: floor.y + SY, z: BZ };
    if (gen.st < 4) {
      if (cBrk.held && brk.busy) panel.letGo(cBrk);
      if (cBrk.held) {
        if (cBrk.fresh) { bk0 = brk.tip[1]; bkN = 0; G.audio.play('brkLoad', { pos: box, vol: 0.5 }); }
        brk.push = Math.asin(clamp((bk0 + cBrk.dy - SY) / REACH, -Math.sin(SWING), 0.95));
        const n = [0.3, 0.55, 0.75, 0.9].filter((q) => brk.load > q).length; if (n > bkN) G.audio.play('brkLoad', { pos: box, vol: 0.55 + 0.15 * n }); bkN = n; shake = Math.max(shake, 0.0016 * brk.load ** 3); // (you can feel it building)
      } else brk.push = null;
    } else brk.push = null;
    brk.tick(dt);
    if (brk.over) { panel.letGo(cBrk); G.audio.play('brkOn', { pos: box, vol: gen.st === 3 ? 1.2 : 1, hit: 0.055, bus: 'loud' }); }
    if (brk.landed > 0) {
      const live = gen.st >= 2; shake = live ? 0.022 : 0.015; G.player.flinch = live ? 0.9 : 0.6; brk.dust(live ? 1 : 0.7); if (live) { brk.arc(1); G.audio.play('brkArc', { pos: box, vol: 0.8 }); }
      if (gen.st === 3) { gen.st = 4; gen.sag = 5; G.audio.play('clack', { pos: { x: 31, y: floor.y + 2, z: 0.9 }, vol: 0.8, delay: 0.16 }); G.noise(GX, floor.y, 5, 40, 'generator'); gen.doneT = 0; wait(0.42, () => G.game.powerOn()); }
      else { // it won't stay: whatever you do, it throws itself off again
        offT = gen.st === 2 ? 0.1 : 0.16; if (gen.st === 2) { gen.hz -= 6; gen.good *= 0.5; G.audio.play('sputter', { pos: eng, vol: 0.9 }); G.noise(GX, floor.y, 5, 30, 'generator'); } else G.noise(at.x, floor.y, at.z, 6, 'generator');
      }
    }
    if (offT > 0 && (offT -= dt) <= 0) { brk.trip(); G.audio.play('brkTrip', { pos: box, vol: 1.1, bus: 'loud' }); shake = Math.max(shake, 0.014); }
    if (brk.landed < 0) { G.audio.play('brkBack', { pos: box, vol: clamp(brk.hit / 9, 0.2, 1) }); shake = Math.max(shake, 0.0006 * brk.hit); }
    if (gen.st === 4) { gen.sag = damp(gen.sag || 0, 0, 2.2, dt); gen.hz = 60 - gen.sag; } // (the load comes on to her: she dips, and picks it up)
  }
  function stroke() { // all the way down
    if (gen.st >= 1) { // more than it needs: it goes up all the same, till the relief valve's had enough
      G.audio.play('pump', { pos: at, vol: 1 }); G.noise(at.x, floor.y, at.z, 4, 'generator'); gen.p += 1.06 / PULLS; idle = 0;
      if (gen.p >= BLOW && !vent) { vent = 1; mistT = 0; G.audio.play('leverTick', { pos: at, vol: 0.9 }); G.audio.play('vent', { pos: { x: RV.x, y: floor.y + RV.y, z: RV.z } }); }
      return;
    }
    G.audio.play('pump', { pos: at, vol: gen.fuel > 0.5 ? 0.9 : 0.5 }); G.noise(at.x, floor.y, at.z, 5, 'generator');
    if (gen.fuel > 0.5) {
      gen.primes++; gen.p = Math.min(1, gen.p + 1.06 / PULLS);
      if (gen.p >= 0.93) { gen.p = 1; gen.st = 1; crankT = 0; G.audio.play('clack', { pos: at, vol: 0.45, delay: 0.2 }); }
    } else { gen.dry = (gen.dry || 0) + 1; gen.primes = 0; if (gen.dry >= 2 && !G.flag('fuelValve')) G.setFlag('noFuel'); }
  }
  const draw = (dt) => { // what shows, whether you're at it or not
    const pw = G.flag('power');
    gen.fuel = damp(gen.fuel, G.flag('fuelValve') ? 1 : 0, 0.25, dt);
    needle.rotation.z = 1.2 - gen.fuel * 2.3;
    blink = (blink + dt * lerp(4.2, 0.9, clamp(gen.good / NEED, 0, 1))) % 1; // RUN flashes fast while it's rough, slower as it settles, and stays on once it has
    lamps.fuel.material.emissiveIntensity = gen.fuel < 0.6 ? 2.0 * (G.t % 1.2 < 0.6 ? 1 : 0.2) : 0;
    lamps.primed.material.emissiveIntensity = gen.st >= 1 ? 2.0 : 0;
    lamps.run.material.emissiveIntensity = pw || gen.st >= 3 ? 2.2 : gen.st === 2 ? (blink < 0.5 ? 1.9 : 0.15) : gen.cranking ? (Math.random() < 0.5 ? 1 : 0.2) : 0;
    stick.position.y = LOW + TRAVEL * gen.thr;
    jump = damp(jump, vent ? 1 : 0, vent ? 40 : 14, dt); stem.position.set(FX - 0.05 - 0.013 * jump - (vent ? Math.random() * 0.002 : 0), RV.y, RV.z);
    if (vent && (mistT -= dt) <= 0) { mistT = 0.045; brk.mist(FX - 0.07, RV.y, RV.z); } brk.fx(dt);
    const jig = gen.running ? 1 : 0; gen.gk = damp(gen.gk || 0, jig, 1.6, dt); gen.pk = damp(gen.pk || 0, gen.p, 9, dt);
    setNeedle(0, gen.pk * PSI + (vent ? Math.sin(G.t * 47) * 0.5 : 0) + (jig ? Math.sin(G.t * 23) * 0.3 : 0)); setNeedle(1, gen.running || gen.cranking ? gen.hz + Math.sin(G.t * 31) * 0.12 : damp(45 + 30 * needles[1].k, 44, 5, dt));
    setNeedle(2, 480 * gen.gk * (gen.running ? gen.hz / 60 : 1)); setNeedle(3, 58 * gen.gk + jig * Math.sin(G.t * 9) * 0.6);
    faces.forEach((m) => { m.emissiveIntensity = damp(m.emissiveIntensity, panel.open ? 0.2 : 0.05, 6, dt); });
    if (floor.genLoop && floor.genLoop.param && !pw) floor.genLoop.param('hz', gen.hz);
  };

  // ---------------- standing at it ----------------
  gen.lever = lever;
  const panel = gen.panel = handsOn({
    stand: [31.40, 5.0], off: [31.1, 31.6, 4.7, 5.3], corner: [FX - 0.03, floor.y + 1.7, 5.475], keep: [FX - 0.02, floor.y + 1.645, 5.25], pad,
    grabs: [cLever, cStart, cStop, cSpeed, cBrk], face: [-1, 0, 0],
    eye(dt, out) { out.x = 31.37; out.y = floor.y + 1.31; out.z = 5.0; out.yaw = -Math.PI / 2; out.pitch = -0.19; return out; },
    close() { if (gen.st === 2 && gen.running) gen.left = 0; },
    over: () => gen.st >= 4,
    work(dt, press, away) { if (gen.st >= 4) gen.doneT = (gen.doneT || 0) + dt; work(dt, away); panel.shake = Math.max(panel.shake, shake); shake = 0; },
    done: () => gen.st >= 4 && gen.doneT > 1.7,
  });
  // (the generator: the machine and the cabinet you work it from)
  floor.interact({ hlObj: [outlineOn(floor.group, [[32.45, 0, 5, 0.64, 1.7, 0.97]]), set], pos: new THREE.Vector3(FX - 0.02, floor.y + 1.25, 5), radius: 0.42, reach: 1.9, verb: 'Start the generator', enabled: () => !G.flag('power') && gen.st < 4 && !panel.open, use() { if (!when('power')) tryLine('gen', ['If we get this running, we\'ll have power.'], 3.2); met('power'); met('gen'); panel.enter(); } });
  floor.updaters.push((dt) => {
    if (!panel.tick(dt)) {
      work(dt, true);
      if (gen.st === 2) { gen.left = (gen.left || 0) + dt; if (gen.left > 4) stall(false); } // nobody at it: it dies
      if (gen.st === 3) loopOn(1.6);
    } else gen.left = 0;
    draw(dt);
  });
  keep('b2.gen', {
    save: () => ({ fuel: gen.fuel, st: gen.st === 2 ? 1 : gen.st, p: Math.round(gen.p * 100) / 100, thr: Math.round(gen.thr * 100) / 100 }), busy: () => gen.st === 4 && !G.flag('power'),
    load: (v) => { gen.fuel = v.fuel || 0; gen.st = Math.min(3, v.st || 0); gen.p = v.p || 0; gen.thr = v.thr || 0; if (gen.st === 3) { gen.running = true; gen.hz = 60; } if (gen.st >= 1) { crankT = 0; } },
    after: () => { if (G.flag('power')) { gen.st = 4; gen.p = 1; brk.set(true); gen.running = true; gen.hz = 60; gen.gk = 1; floor.genLoop = G.audio.loop('generator', { x: GX, y: floor.y + 1.2, z: 5 }, 0); } },
  });
  return gen;
}
