// The thing in the building: it only ever walks (floors, doors, stairs, the lift shaft), knows only what it saw or
// heard, keeps a record of you and decides from it. Each section prints what it did and why, and a verdict.
//   node tools/monster.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 960, h: 540 });
await ev(() => {
  const G = __G;
  G.game.startHeadless(); G.director.cool = 1e9; G.tune = { ...G.tune, shy: false, due: true }; // (later in the night, and when it has made up its mind: before that it keeps out of the way and bides its time, tools/early.mjs, tools/firstrun.mjs)
  const P = window.__P = {};
  P.quiet = () => {};
  if (G.partner) G.partner.enable(false);
  // put it somewhere (tests only; in play it is only ever placed once, at the start)
  P.put = (L, x, z, plan = 'roam') => { const mo = G.monster; mo.appear(L, x, z, 0); mo.brain.where = 'floor'; mo.brain.k.belief = null; mo.brain.setPlan(plan, 'test', { force: true }); };
  // run frames, watching it for jumps (anything over 0.6 m in a frame that isn't the catch)
  P.run = (sec, keys = {}, each = null) => { const mo = G.monster; let last = mo.pos.clone(), jumps = 0, maxJ = 0; for (let t = 0; t < sec; t += 1 / 30) { P.frame(typeof keys === 'function' ? keys(t) : keys); const j = mo.pos.distanceTo(last); if (j > 0.6 && mo.state !== 'kill' && mo.state !== 'carry') jumps++; else maxJ = Math.max(maxJ, j); last.copy(mo.pos); if (each && each(t) === true) break; } return { jumps, maxJ }; };
  P.far = (L) => { const p = G.player; p.setPose(45.4, 0, 8.5, 0); p.zone = G.world.zoneFor(p.pos, p.zone); };
  P.place = (x, y, z, yaw = 0, pitch = 0) => { G.game.tp(x, y, z, yaw, pitch); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  // one frame of the game, keys as given; watches the partner for jumps and for standing in you
  P.watch = { jumps: 0, maxJump: 0, overlap: 0, maxBehind: 0, frames: 0, teleports: 0 };
  P.frame = (keys = {}) => {
    const pa = G.partner, x0 = pa.pos.x, y0 = pa.pos.y, z0 = pa.pos.z;
    G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0;
    G.game.sim(1 / 30, () => { G.world.updateVisibility(); });
    G.input.pressed = {};
    const W = P.watch; W.frames++;
    const j = Math.hypot(pa.pos.x - x0, pa.pos.z - z0, pa.pos.y - y0);
    if (j > 0.6) W.teleports++; else W.maxJump = Math.max(W.maxJump, j);
    const p = G.player, d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
    if (d < 0.5 && Math.abs(pa.pos.y - p.pos.y) < 1) W.overlap++;
    W.maxBehind = Math.max(W.maxBehind, Math.hypot(d, pa.pos.y - p.pos.y));
  };
  P.reset = () => { P.watch = { jumps: 0, maxJump: 0, overlap: 0, maxBehind: 0, frames: 0, teleports: 0 }; };
  P.walkTo = (x, z, tol = 0.35, maxSec = 20, run = false) => {
    const p = G.player; let t = 0, best = 1e9, stuckT = 0;
    while (t < maxSec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < tol) return { ok: true, t };
      if (d < best - 0.02) { best = d; stuckT = 0; } else stuckT += 1 / 30;
      if (stuckT > 3) return { ok: false, t, at: [p.pos.x.toFixed(2), p.pos.y.toFixed(2), p.pos.z.toFixed(2)] };
      p.yaw = Math.atan2(-dx, -dz);
      P.frame(run ? { KeyW: true, ShiftLeft: true } : { KeyW: true });
      t += 1 / 30;
    }
    return { ok: false, t, timeout: true, at: [p.pos.x.toFixed(2), p.pos.y.toFixed(2), p.pos.z.toFixed(2)] };
  };
  P.idle = (sec) => { for (let t = 0; t < sec; t += 1 / 30) P.frame({}); };
  P.dist = () => { const p = G.player.pos, a = G.partner.pos; return Math.hypot(p.x - a.x, p.z - a.z, p.y - a.y); };
  P.pa = () => { const a = G.partner; return `${a.pos.x.toFixed(2)},${a.pos.y.toFixed(2)},${a.pos.z.toFixed(2)} ${a.zone ? a.zone.kind : '-'} ${a.mode}`; };
  P.pressE = () => { G.input.pressed = { KeyE: true }; P.frame({ KeyE: true }); P.frame({}); };
  P.cmd = (id) => G.partner.command(id);
});

let bad = 0;
const verdict = (name, fails) => { console.log(`== ${name}: ${fails.length ? 'FAIL' : 'ok'}`); for (const f of fails) console.log('  - ' + f); if (fails.length) bad++; };
const show = (rows) => rows.forEach((x) => console.log('  ' + x));

// ---- 1. it walks between floors: stairs up and down, and the lift shaft to floor 4 ----
if (want(1)) {
  const r = await ev(() => {
    const G = __G, P = __P, mo = G.monster, B = mo.brain, rows = [], fails = [];
    G.director.insideT = 100; G.director.canHunt = () => false;
    P.place(45.4, 0, 8.5, 0);
    const legs = [[-1, 30, 26, 0, 30, 12], [0, 30, 12, 2, 10, 10], [2, 10, 10, 1, 20, 10], [1, 20, 10, -1, 30, 26]];
    for (const [L0, x0, z0, L1, x1, z1] of legs) {
      const f0 = G.world.floors.get(L0), w0 = f0.grid.nearestWalkable(x0, z0, 4), f1 = G.world.floors.get(L1), w1 = f1.grid.nearestWalkable(x1, z1, 4);
      P.put(L0, (w0[0] + 0.5) * 0.2, (w0[1] + 0.5) * 0.2, 'goto');
      // the car parked up out of the way (the car in the shaft is a later check)
      const el = G.world.elev; el.y = 8; el.level = 2; el.state = 'idle'; el.moving = false;
      const dest = { where: 'floor', level: L1, x: (w1[0] + 0.5) * 0.2, z: (w1[1] + 0.5) * 0.2 };
      const ok = B.go(dest, { speed: 1.6 });
      if (!ok) { fails.push(`no way from ${L0} to ${L1}`); continue; }
      const kinds = [...new Set(B.legs.map((w) => w.kind))].join(' ');
      let t0 = G.t;
      const w = P.run(240, {}, () => B.arrived());
      const there = B.where === 'floor' && mo.level === L1 && Math.hypot(mo.pos.x - dest.x, mo.pos.z - dest.z) < 1.2;
      rows.push(`${L0} -> ${L1} by ${kinds}: ${there ? 'got there' : 'did not get there'} in ${(G.t - t0).toFixed(0)} s, jumps ${w.jumps}, biggest step ${w.maxJ.toFixed(2)} m, now ${B.where} ${mo.level} ${mo.pos.toArray().map((v) => v.toFixed(1)).join(',')}`);
      if (!there) fails.push(`${L0} -> ${L1}: stopped at ${B.where} ${mo.level}`);
      if (w.jumps) fails.push(`${L0} -> ${L1}: ${w.jumps} jumps`);
    }
    // the car between it and where it wants to go: it waits a while, then backs out and finds another way
    {
      const el = G.world.elev; el.y = 0; el.level = 0;
      const f3 = G.world.floors.get(1), w = f3.grid.nearestWalkable(20, 10, 4);
      const sds = G.world.stairs.map((s) => s.door(1)); for (const d of sds) d.monsterOk = false; // (either stairwell would take it there without the shaft)
      P.put(1, (w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 'roam');
      B.k.belief = null;
      // something heard on B1: it'll want to go there
      B.heard({ x: 30, y: -4, z: 26, r: 30, kind: 'bang', level: -1, src: null });
      let inShaft = 0, outAgain = false;
      P.run(90, {}, () => { if (B.where === 'shaft') inShaft++; else if (inShaft && B.where === 'floor') outAgain = true; return outAgain && B.where === 'floor'; });
      rows.push(`car parked on the lobby, it on floor 4 wanting B1: in the shaft ${(inShaft / 30).toFixed(0)} s, ${outAgain ? 'came back out onto floor ' + mo.level : 'still in the shaft (' + B.where + ')'}; plan ${B.plan}`);
      for (const d of sds) d.monsterOk = true;
      if (!inShaft) fails.push('it never took the shaft: nothing was tested'); else if (!outAgain) fails.push('stuck in the shaft behind the car');
    }
    return { rows, fails };
  });
  show(r.rows); verdict('travel', r.fails);
}

// helpers shared below: a walkable point near (x, z) on a floor
const prep = `
  const G = __G, P = __P, mo = G.monster, B = mo.brain, rows = [], fails = [];
  const W = (L, x, z) => { const w = G.world.floors.get(L).grid.nearestWalkable(x, z, 4); return [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; };
  const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
  const fmt = (v) => v.toArray().map((q) => q.toFixed(1)).join(',');
  G.director.insideT = 100; G.flashlight.on = false;
  const el = G.world.elev; el.y = 4; el.level = 1;
  // a long open stretch of floor with a clear view along it: start x, z and the way along it
  const lane = (L, len) => {
    const g = G.world.floors.get(L).grid;
    for (let x = g.X0 + 2; x < g.X1 - 2; x += 0.5) for (let z = g.Z0 + 2; z < g.Z1 - 2; z += 0.5) {
      if (!g.navOk(Math.floor(x * 5), Math.floor(z * 5))) continue;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const ok = (o) => g.walkLine(x - dz * o, z + dx * o, x + dx * len - dz * o, z + dz * len + dx * o);
        if (ok(0) && ok(0.7) && ok(-0.7) && !g.losBlocked(x, 1.6, z, x + dx * len, 1.6, z + dz * len) && !g.losBlocked(x, 1.2, z, x + dx * len, 2.3, z + dz * len)) return { x, z, dx, dz };
      }
    }
    return null;
  };
`;
const sec = (n, name, body) => { if (!want(n)) return Promise.resolve(); return ev(new Function(prep + body)).then((r) => { show(r.rows); verdict(name, r.fails); }); };

// ---- 2. it hears you, and comes to see (only what carried to it) ----
await sec(2, 'hearing', `
  G.director.canHunt = () => false;
  const [mx, mz] = W(0, 12, 12); P.put(0, mx, mz, 'roam'); B.pd.pause = 99;
  const [px, pz] = W(0, 24, 12); P.place(px, 0, pz, 0);
  P.run(1);
  const before = B.plan;
  G.noise(px, 0.1, pz, 15, 'step');
  P.place(45.4, 0, 8.5, 0); P.run(1.5);
  rows.push('a running step ' + Math.hypot(px - mx, pz - mz).toFixed(0) + ' m off: ' + before + ' -> ' + B.plan + ' (' + B.why + ')');
  if (B.plan !== 'investigate') fails.push('did not go to see');
  let near = 99; P.run(40, {}, () => { near = Math.min(near, Math.hypot(mo.pos.x - px, mo.pos.z - pz)); return near < 3; });
  rows.push('came within ' + near.toFixed(1) + ' m of where the sound was');
  if (near > 4) fails.push('never got there');
  // the same sound from a floor it's not on, far away, is nothing to it
  const [qx, qz] = W(0, 12, 12); P.put(0, qx, qz, 'roam'); B.k.belief = null;
  G.noise(30, 28.1, 12, 15, 'step'); P.run(1);
  rows.push('a step on floor 8 while it is on the lobby: ' + B.plan);
  if (B.plan !== 'roam') fails.push('heard through four floors');
  return { rows, fails };
`);

// ---- 3. before it hunts: watched, it gets out of sight, and comes back another way; it doesn't vanish ----
await sec(3, 'stealth', `
  G.director.canHunt = () => false;
  const ln = lane(1, 14); if (!ln) return { rows, fails: ['no open stretch on floor 4'] };
  const px = ln.x, pz = ln.z; P.place(px, 4, pz, Math.atan2(ln.dx, ln.dz)); G.flashlight.on = true; // (your back to it)
  const mx = px + ln.dx * 12, mz = pz + ln.dz * 12; P.put(1, mx, mz, 'roam'); B.pd.pause = 99;
  mo.yaw = Math.atan2(px - mx, pz - mz);
  P.run(1.5);
  rows.push('it can see you 12 m off, your light on, your back to it: plan ' + B.plan + ' (' + B.why + ')');
  if (B.plan !== 'stalk') fails.push('not watching you (' + B.plan + ')');
  // now you look at it
  let saw = false, active = true, vis = 0, frames = 0;
  P.run(8, () => { const h = mo.body.headWorld(new G.THREE.Vector3()); G.game.aim(h.x, h.y, h.z); return {}; }, () => { if (B.plan === 'retreat') saw = true; if (!mo.active) active = false; frames++; if (mo.body.root.visible) vis++; });
  rows.push('you look straight at it: ' + (saw ? 'it went for cover' : 'no retreat') + '; plan now ' + B.plan + ', drawn ' + (100 * vis / frames).toFixed(0) + '% of frames, never gone: ' + active);
  if (!saw) fails.push('did not get out of sight');
  if (!active) fails.push('it vanished');
  const E = G.player.eyePos(new G.THREE.Vector3());
  const hidden = mo.hiddenFrom(E, mo.pos.x, 12, mo.pos.z, [0.6, 1.4, 2.2], 3);
  const d = Math.hypot(mo.pos.x - px, mo.pos.z - pz);
  rows.push('after: ' + (hidden ? 'out of your sight' : 'still in your sight') + ', ' + d.toFixed(1) + ' m from you, plan ' + B.plan);
  if (!hidden && B.plan !== 'stalk') fails.push('still in sight after retreating');
  if (d > 25) fails.push('it went off a long way (' + d.toFixed(1) + ' m) instead of staying near');
  return { rows, fails };
`);

// ---- 4. walk up to it: it takes you or slips away; it never lets you right up to it ----
await sec(4, 'walk up to it', `
  G.director.canHunt = () => false;
  const ln = lane(1, 14); const px = ln.x, pz = ln.z; P.place(px, 4, pz, 0); G.flashlight.on = true;
  const mx = px + ln.dx * 7, mz = pz + ln.dz * 7; P.put(1, mx, mz, 'roam'); B.pd.pause = 99; mo.yaw = Math.atan2(px - mx, pz - mz);
  P.run(1);
  let minD = 99, maxAway = 0, caught = false, t0 = null, blackAt = null;
  const d0 = Math.hypot(mo.pos.x - px, mo.pos.z - pz);
  P.run(14, () => { const p = G.player; if (G.state !== 'play') return {}; p.yaw = yawTo(p.pos.x, p.pos.z, mo.pos.x, mo.pos.z); return { KeyW: true }; }, (t) => {
    const p = G.player, d = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
    minD = Math.min(minD, d);
    if (mo.state === 'kill' && t0 === null) { t0 = t; caught = true; }
    if (caught && mo.enc && mo.enc.black && blackAt === null) blackAt = t;
    return blackAt !== null;
  });
  rows.push(B.log.slice(-8).join(' | '));
  rows.push('you walk at it from ' + d0.toFixed(1) + ' m: ' + (caught ? 'it took you; black ' + ((blackAt - t0)).toFixed(2) + ' s after the catch' : 'no catch, closest ' + minD.toFixed(1) + ' m') + '; its last reason: ' + B.why);
  // (walked at with your eyes on it, it may slip away instead, as long as it does: you never get right up to it untaken)
  if (!caught && minD < 1.6) fails.push('it let you walk right up to it (' + minD.toFixed(1) + ' m)');
  // (grabbed, lifted, screamed at, black: long enough to see it, and no longer)
  if (caught && (blackAt - t0 > 1.6 || blackAt - t0 < 1)) fails.push('the catch is the wrong length (' + (blackAt - t0).toFixed(2) + ' s)');
  P.run(4);
  return { rows, fails };
`);

// ---- 5. hunting: it closes in and rushes the last few metres ----
await sec(5, 'hunt and rush', `
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  const ln = lane(1, 14); const px = ln.x, pz = ln.z; P.place(px, 4, pz, Math.atan2(ln.dx, ln.dz)); G.flashlight.on = true;
  const mx = px + ln.dx * 11, mz = pz + ln.dz * 11; P.put(1, mx, mz, 'roam'); B.pd.pause = 99; mo.yaw = Math.atan2(px - mx, pz - mz);
  let top = 0, plans = new Set(), lunged = false, caught = false, shake = 0;
  // (it works its way in first, unseen, and goes for you when it's close enough to pounce: that can take it over a minute)
  const t5 = G.t; P.run(150, {}, () => { plans.add(B.plan); top = Math.max(top, mo.body.speed); if (B.lunge) lunged = true; shake = Math.max(shake, G.player.encShake || 0); if (mo.state === 'kill') caught = true; return caught; });
  rows.push('you, 11 m off, back to it, light on: plans ' + [...plans].join(' > ') + '; top speed ' + top.toFixed(1) + ' m/s; ' + (lunged ? 'rushed you' : 'no rush') + '; ' + (caught ? 'caught after ' + (G.t - t5).toFixed(0) + ' s' : 'not caught') + '; shake up to ' + shake.toFixed(3));
  if (!plans.has('hunt')) fails.push('never hunted: ' + B.log.slice(-10).join(' | '));
  if (!lunged) fails.push('no rush at the end');
  if (!caught) fails.push('did not catch you');
  if (shake <= 0) fails.push('no screen shake in the encounter');
  P.run(4);
  return { rows, fails };
`);

// ---- 6. no shake from just being near it; its head stays on its neck ----
await sec(6, 'shake and head', `
  G.director.canHunt = () => false; G.state = 'play';
  const [px, pz] = W(1, 20, 18); P.place(px, 4, pz, 0); G.flashlight.on = false;
  const [mx, mz] = W(1, px, pz + 5); P.put(1, mx, mz, 'dormant'); B.plan = 'goto'; mo.state = 'goto';
  let shake = 0, maxHead = 0;
  P.run(5, {}, () => { shake = Math.max(shake, G.player.shake); maxHead = Math.max(maxHead, Math.abs(mo.body._yaw)); });
  rows.push('standing 5 m from it while it does nothing about you: screen shake ' + shake.toFixed(4));
  if (shake > 0.0005) fails.push('shakes from being near it');
  // look at you from behind its shoulder: the head turns only so far, then the body comes round
  mo.yaw = Math.atan2(px - mx, pz - mz) + Math.PI; B.setPlan('stalk', 'test', { force: true }); B.k.belief = { who: 'player', where: 'floor', level: 1, x: px, y: 4, z: pz, t: G.t, kind: 'seen' };
  P.run(6, {}, () => { maxHead = Math.max(maxHead, Math.abs(mo.body._yaw)); });
  rows.push('its head turned at most ' + (maxHead * 57.3).toFixed(0) + ' degrees from its body');
  if (maxHead > 1.08) fails.push('head turned past ' + (maxHead * 57.3).toFixed(0) + ' degrees');
  return { rows, fails };
`);

// ---- 7. hiding: it searches the places out of sight of where it lost you, remembers where it found you ----
await sec(7, 'search and remember', `
  G.director.canHunt = () => true; G.state = 'play';
  const [px, pz] = W(1, 20, 18); P.place(px, 4, pz, 0); G.flashlight.on = false; G.player.crouching = true;
  const [mx, mz] = W(1, px + 14, pz); P.put(1, mx, mz, 'roam');
  B.k.belief = null; B.k.hides.length = 0;
  // it last saw you a few metres from where you are now, and lost you
  B.believe({ who: 'player', where: 'floor', level: 1, x: px + 3, y: 4, z: pz, kind: 'seen', vx: -1, vz: 0 });
  B.setPlan('search', 'test', { force: true, from: B.k.belief.t });
  let found = false, spots = null;
  P.run(60, { ControlLeft: true }, () => { if (!spots && B.pd.spots) spots = B.pd.spots.length; if (mo.state === 'kill' || B.plan === 'hunt') found = true; return found; });
  rows.push('searched ' + spots + ' spots; ' + (found ? 'found you' : 'did not find you') + '; places it remembers you hiding: ' + B.k.hides.length);
  P.run(4);
  if (G.state !== 'play') { G.state = 'play'; G.ui.fadeBlack(0, 0); }
  // next time it searches from near there, the place it found you comes first
  B.believe({ who: 'player', where: 'floor', level: 1, x: px + 2, y: 4, z: pz, kind: 'seen', vx: 0, vz: 0 });
  const t2 = G.t; B.setPlan('search', 'test', { force: true, from: B.k.belief.t }); P.run(0.2);
  const first = B.pd.spots && B.pd.spots[0];
  const h = B.k.hides[0];
  // (from where it stands it may see you there at once and be done searching: that's the old place found again)
  const again = !first && h && h.t >= t2;
  const firstIsHide = again || first && h && Math.hypot(first.x - h.x, first.z - h.z) < 0.5;
  rows.push('the next search starts at ' + (again ? 'you, seen at once where it found you before' : firstIsHide ? 'the place it found you before' : 'somewhere else'));
  if (found && !B.k.hides.length) fails.push('found you but kept no record of the hiding place');
  if (h && !firstIsHide) fails.push('did not check the old hiding place first: plan ' + B.plan + ', first ' + JSON.stringify(first) + ', remembered ' + JSON.stringify(B.k.hides) + ', log ' + B.log.slice(-6).join(' | '));
  G.player.crouching = false;
  return { rows, fails };
`);

// ---- 8. you die: it stays where it was (no reset), done for a while, and doesn't come for where you start ----
await sec(8, 'after a catch', `
  // black, a short beat, and you're back at your checkpoint; it goes on about the building from where it was (caught
  // near where you come back, it has walked off from there first)
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
  const [px, pz] = W(0, 12, 20.7); P.place(px, 0, pz, 0); G.flashlight.on = true;
  const [mx, mz] = W(0, 13.5, 20.7); P.put(0, mx, mz, 'hunt'); mo.yaw = Math.atan2(px - mx, pz - mz);
  let killedAt = null, blackT = 0, jumps = 0, last = mo.pos.clone();
  for (let t = 0; t < 40; t += 1 / 30) {
    const wasBlack = mo.state === 'carry'; // (the frame you come back in still began in the black, and it may walk its last few metres in it)
    P.frame({});
    if (mo.state === 'kill' && !killedAt) killedAt = mo.pos.clone();
    if (mo.state === 'carry' || wasBlack) { blackT += 1 / 30; } else if (mo.pos.distanceTo(last) > 0.6 && mo.state !== 'kill') jumps++;
    last.copy(mo.pos);
    if (G.state === 'play' && killedAt && mo.state !== 'kill' && mo.state !== 'carry') break;
  }
  const p = G.player, dist = mo.pos.distanceTo(p.pos);
  rows.push('caught in the lobby at ' + (killedAt ? fmt(killedAt) : '-') + '; ' + blackT.toFixed(1) + ' s of black; you are back at ' + fmt(p.pos) + '; it is at ' + fmt(mo.pos) + ' (' + B.where + ' ' + mo.level + ', ' + B.plan + ')');
  if (!mo.active) fails.push('it was reset/removed when you came back');
  if (p.pos.distanceTo(new G.THREE.Vector3(32.4, -4, 34)) > 0.6) fails.push('you were not back at your checkpoint');
  if (dist < 12) fails.push('it was waiting where you came back (' + dist.toFixed(1) + ' m)');
  if (blackT < 1 || blackT > 4) fails.push('the black lasted the wrong time (' + blackT.toFixed(1) + ' s)');
  if (jumps) fails.push(jumps + ' jumps outside the blackout');
  let minD = 99;
  P.run(25, {}, () => { if (B.where === 'floor' && mo.level === -1) minD = Math.min(minD, mo.pos.distanceTo(G.player.pos)); }); // (on your floor: overhead, through the slab, it's nowhere near you)
  rows.push('in the 25 s after, it came ' + (minD < 99 ? 'no closer than ' + minD.toFixed(1) + ' m to you' : 'nowhere near your floor') + '; plan ' + B.plan);
  if (minD < 8) fails.push('it came for you straight after you came back');
  return { rows, fails };
`);

// ---- 9. searched and found nothing: it waits by the way off that floor ----
await sec(9, 'ambush', `
  G.director.canHunt = () => true; G.state = 'play';
  // you were last seen on the lobby, then slipped away to B1 without a sound
  const [mx, mz] = W(0, 30, 12); P.put(0, mx, mz, 'roam');
  B.believe({ who: 'player', where: 'floor', level: 0, x: 36, y: 0, z: 12, kind: 'seen', vx: 0, vz: 0 });
  B.setPlan('search', 'test', { force: true, from: B.k.belief.t });
  P.place(30, -4, 26, 0);
  let amb = false;
  P.run(200, {}, () => { if (B.plan === 'ambush' && B.pd.spot && B.arrived()) amb = true; return amb; });
  const sd = { x: 17.55, z: 20.6 };
  const d = Math.hypot(mo.pos.x - sd.x, mo.pos.z - sd.z);
  rows.push(...B.log.slice(-8));
  rows.push((amb ? 'searched, then waited ' : 'did not wait ') + d.toFixed(1) + ' m from the lobby stair door, by the ' + (B.pd.how || '-') + '; plan ' + B.plan + ' (' + B.why + ')');
  if (!amb) fails.push('no ambush after an empty search');
  else if (d > 9 && B.pd.how === 'stair') fails.push('waited too far from the stair door');
  return { rows, fails };
`);

// ---- 10. before it hunts: it shows itself now and then, on purpose, having walked there ----
await sec(10, 'glimpses', `
  G.director.canHunt = () => false; G.state = 'play';
  G.director.phase; Object.defineProperty(G.director, 'phase', { get: () => 1, configurable: true });
  const ln = lane(0, 14); const px = ln.x, pz = ln.z; P.place(px, 0, pz, 0); G.flashlight.on = false;
  const [mx, mz] = W(0, 40, 30); P.put(0, mx, mz, 'roam');
  B.nextGlimpse = G.t + 5;
  const kinds = [], seenStates = new Set();
  let jumps = 0;
  // you walk up and down that stretch with your light on, turning round now and then
  G.flashlight.on = true;
  let eps = 0, seenT = 0, was = false, onScreenT = 0;
  const w = P.run(240, (t) => { const k = Math.floor(t / 9) % 2; G.player.yaw = Math.atan2(k ? ln.dx : -ln.dx, k ? ln.dz : -ln.dz); return (t % 9) < 6 ? { KeyW: true } : {}; }, () => {
    seenStates.add(mo.state); const n = !!(mo._s && mo._s.noticed); if (n && !was) eps++; if (n) seenT += 1 / 30; was = n; if (mo._s && mo._s.glimpsed) onScreenT += 1 / 30; });
  for (const l of B.log) { const m = /glimpse: (\\w+)/.exec(l); if (m) kinds.push(m[1]); }
  rows.push(...B.log.filter((l) => /glimpse|->/.test(l)).slice(-12));
  rows.push('4 minutes on its floor: glimpses on purpose ' + (kinds.join(', ') || 'none') + '; you noticed it ' + eps + ' times for ' + seenT.toFixed(1) + ' s in all (any part of it in view ' + onScreenT.toFixed(1) + ' s); states ' + [...seenStates].join(' ') + '; jumps ' + w.jumps);
  if (!kinds.length && !eps) fails.push('never showed itself');
  if (eps > 8) fails.push('seen too often (' + eps + ' times)');
  if (kinds.length > 7) fails.push('showed itself too often (' + kinds.length + ')');
  if (w.jumps) fails.push(w.jumps + ' jumps');
  delete G.director.phase;
  return { rows, fails };
`);
// ---- 11. once it has you it keeps after you: through the stair door, up or down the stairs, and out onto another floor ----
await sec(11, 'chase through the stairwell', `
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
  const runRoute = (way, sec, L1) => {
    let wi = 0, caught = null, stairAt = null, top = 0, lastHunt = 0, t = 0, outAt = null;
    for (; t < sec; t += 1 / 30) {
      const p = G.player; let keys = {};
      if (wi < way.length) { const [x, z] = way[wi], dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.7) wi++; p.yaw = Math.atan2(-dx, -dz); keys = { KeyW: true, ShiftLeft: true }; }
      P.frame(keys);
      top = Math.max(top, mo.body.speed); if (B.plan === 'hunt') lastHunt = t; if (B.where === 'stair' && stairAt === null) stairAt = t; if (stairAt !== null && outAt === null && B.where === 'floor' && mo.level === L1) outAt = t;
      if (mo.state === 'kill') { caught = t; break; }
    }
    return { caught, stairAt, top, lastHunt, wi, py: G.player.pos.y, outAt };
  };
  // (the stair doors on B1 and the lobby are ordinary doors; you've opened the ones you go through)
  for (const [dir, L0, L1] of [['up', -1, 0], ['down', 0, -1]]) {
    G.world.stair.door(L0).open(16, 20.7, 3, true); G.world.stair.door(L1).open(19, 20.7, 3, true);
    const [px, pz] = W(L0, 14, 20.7); P.place(px, L0 * 4, pz, Math.PI / 2);
    const [mx, mz] = W(L0, 3, 20.7); P.put(L0, mx, mz, 'roam'); P.run(1);
    B.believe({ who: 'player', where: 'floor', level: L0, x: px, y: L0 * 4, z: pz, kind: 'seen', vx: 0, vz: 0 });
    B.setPlan('hunt', 'test: seen', { force: true, stare: 2.5 });
    const r = B.stairLegs({ level: L0, x: 16, z: 20.7, inStair: false }, { level: L1, x: 17.5, z: 20.7 }, () => true);
    const way = [[17.5, 20.7]].concat(r.filter((w) => w.kind === 'stair').map((w) => [w.x, w.z])).concat([[17.5, 20.7], [14, 20.7], [10, 20.7], [6, 20.7]]);
    const o = runRoute(way, 40, L1);
    rows.push(dir + ': you ran ' + (dir === 'up' ? 'up from B1 to the lobby and out onto it' : 'down from the lobby to B1 and out onto it') + ' with a 2.5 s start; it was in the stairwell at ' + (o.stairAt === null ? 'never' : o.stairAt.toFixed(1) + ' s') + ', top speed ' + o.top.toFixed(1) + ' m/s, ' + (o.caught !== null ? 'caught you at ' + o.caught.toFixed(1) + ' s' : 'did not catch you; came out onto your floor at ' + (o.outAt === null ? 'never' : o.outAt.toFixed(1) + ' s') + ', last hunting at ' + o.lastHunt.toFixed(1) + ' s'));
    if (o.stairAt === null) fails.push(dir + ': never followed into the stairwell');
    // (it tires now: a runner who keeps going can get away, but it has to come all the way after you, out onto your floor)
    if (o.caught === null && o.outAt === null) { fails.push(dir + ': gave up before it got to your floor (last hunting ' + o.lastHunt.toFixed(1) + ' s)'); rows.push(...B.log.filter((l) => /hunt|wind/.test(l)).slice(-8)); }
    if (o.top < 4.8) fails.push(dir + ': too slow (' + o.top.toFixed(1) + ' m/s)');
    // let the catch play out and you come back before the next run
    P.run(15, {}, () => G.state === 'play' && mo.state !== 'kill' && mo.state !== 'fed');
  }
  return { rows, fails };
`);
// ---- 12. noise somewhere: it doesn't walk at it, it waits where you'll come through (here, the landing below) ----
await sec(12, 'waits where you will come through', `
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
  G.world.stair.door(-1).open(16, 20.7, 3, true); G.world.stair.door(0).open(16, 20.7, 3, true);
  P.place(19.6, 4, 20.6, Math.PI);
  const [mx, mz] = W(0, 10, 20.7); P.put(0, mx, mz, 'roam'); B.pd.pause = 99; P.run(0.5);
  // a row up on the stairs: talking, feet going back and forth
  G.noiseSrc = 'partner'; G.noise(19.6, 4.2, 20.6, 8, 'voice'); G.noiseSrc = null;
  for (let i = 0; i < 6; i++) { G.noise(19.6, 4.2, 20.6, 15, 'step'); P.run(0.4); }
  const plan0 = B.plan, why0 = B.why;
  let at = null;
  P.run(40, {}, () => { if (B.plan === 'ambush' && B.legs && B.arrived() && !at) at = mo.pos.clone(); return !!at; });
  const r = B.stairLegs({ level: 1, x: 19.6, z: 20.6, inStair: true }, { level: -1, x: 17.5, z: 20.7 }, () => true);
  const way = (r || []).filter((w) => w.kind === 'stair').map((w) => [w.x, w.z]);
  let wi = 0, caught = null;
  for (let t = 0; t < 30; t += 1 / 30) {
    const p = G.player; let keys = {};
    if (wi < way.length) { const [x, z] = way[wi], dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.6) wi++; p.yaw = Math.atan2(-dx, -dz); keys = { KeyW: true }; }
    P.frame(keys);
    if (mo.state === 'kill') { caught = t; break; }
  }
  rows.push('a row on the stairs above the lobby; it was on the lobby floor: ' + plan0 + ' (' + why0 + '); waited at ' + (at ? fmt(at) + ' (' + B.where + ')' : 'nowhere') + '; you came down: ' + (caught !== null ? 'grabbed at ' + caught.toFixed(1) + ' s' : 'not grabbed'));
  if (plan0 !== 'ambush') fails.push('did not go to wait for you');
  if (!at || at.y > 0.5 || at.y < -0.5) fails.push('did not wait on the landing below');
  if (caught === null) fails.push('you got past it');
  P.run(15, {}, () => G.state === 'play' && mo.state !== 'kill' && mo.state !== 'carry');
  return { rows, fails };
`);
if (bad) console.log(`${bad} section(s) failed`); else console.log('all ok');
await close();
