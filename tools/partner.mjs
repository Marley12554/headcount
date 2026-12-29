// The AI partner, played in a headless browser through the game's own step (keys held for you; the partner
// drives itself). Each part prints what happened and a verdict.
//   1. follow: outside from the car, up the plaza, in through the side door, through a lobby turnstile
//   2. stairs: up three flights and out onto a floor, the partner behind you all the way
//   3. a shut door: you go through and shut it behind you; the partner opens it and comes through
//   4. wait, hide, check that room, small talk
//   5. caught: the thing in the building finds it alone, it's gone for the run, you aren't touched
//   6. movement is yours: the same stepBody numbers (top speed walking, sprinting, crouched; stamina)
//   7. screenshots into shots/: its face, following on the stairs, the talk wheel, a line on screen
//   9. a friend, not a follower: never mirrors where you look; looks back a beat after you stare at it, and
//      doesn't turn away when you walk backwards looking at it; stops beside you on Stay close; sees the thing
//      on its own and runs back to you with a warning; a plain sprint is no alarm; won't go where it saw it,
//      asks once about where it heard it
//  10. outdoors and walls: from the car past the planters and down the colonnade to the side door, Stay
//      close asked again and again on the way; it never spins on the spot, never presses along a wall, and is
//      inside with you soon after you go in
//  11. orders: Check that room goes to the door you're looking at; a locked door is tried, remembered, stepped
//      back from, and not pushed against; sent there again it says it's still locked; Hide right after that
//      gets it into cover, low
//   8. a teammate: shut in with you at the entrance, searches on its own, tries a locked door and says so,
//      talks only about where it is, its own flashlight, T opens the wheel
// usage: npm run dev && CHROME_PATH=... node tools/partner.mjs [only=1,2,...]
import { open } from './harness.mjs';
import fs from 'fs';
fs.mkdirSync('shots', { recursive: true });
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { page, ev, shot, close } = await open({ w: 960, h: 540 });
await ev(() => {
  const G = __G;
  G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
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
const out = [];
const log = (s) => { out.push(s); console.log(s); };
const verdict = (name, fails) => log(`== ${name}: ${fails.length ? 'FAIL' : 'ok'}` + (fails.length ? '\n  - ' + fails.join('\n  - ') : ''));

// ---- 1. follow outside, into the lobby, through a turnstile ----
// ---- 8a. the entrance, when section 1 (which walks in through the same door) isn't run ----
if (want(8) && !want(1)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    // the entrance: you go down the ramp and into the bay; the building shuts behind you.
    // It must not shut on the partner
    G.world.ext.way.set(1, false); P.place(39.5, -0.15, -1.6, Math.PI); pa.enable(true); P.reset(); pa.place(38.5, -0.15, -2.4, 0); pa.setMode('follow'); P.idle(0.5);
    for (const [x, z] of [[50, 2], [51, 12], [51, 27], [50.2, 31], [46.4, 31], [43, 31], [39, 30.4]]) { const w = P.walkTo(x, z, 0.45, 30); if (!w.ok) { fails.push('you got stuck at ' + w.at); break; } }
    P.idle(5);
    rows.push(`entrance: sealed=${!!G.flag('sealed')}, partner in ${pa.zone ? pa.zone.kind : '-'} at ${P.pa()}`);
    if (!G.flag('sealed')) fails.push('the building never shut behind you');
    if (!pa.zone || pa.zone.kind !== 'floor') fails.push('the partner was left outside');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('shut in together', r.fails);
}

if (want(1)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [];
    P.place(27.5, -0.15, -41.3, Math.PI);
    G.world.ext.way.set(1, false); // (lifting it by hand: start.mjs)
    G.partner.enable(true); P.reset(); P.idle(0.5);
    const legs = [['up the road', [[27.5, -31], [27.5, -22]]], ['onto the plaza', [[27.5, -16], [24, -1.2]]], ['round to the ramp', [[39.5, -1.6], [50, 2], [51, 12]]], ['down it', [[51, 27], [50.2, 31]]], ['into the bay', [[46.4, 31], [43, 31]]]];
    for (const [name, pts] of legs) {
      for (const [x, z] of pts) { const w = P.walkTo(x, z, 0.45, 40); if (!w.ok) { fails.push(`you got stuck ${name}, at ${w.at}`); break; } }
      P.idle(4);
      const d = P.dist();
      rows.push(`${name}: partner ${d.toFixed(1)} m from you (${P.pa()})`);
      // (once you stop, it may go and look round on its own: that's searching, not lagging)
      if (d > 4.5 && !(G.partner.mode === 'check' && G.partner.auto) && !(G.partner.reading > G.t - 6)) fails.push(`${name}: the partner was ${d.toFixed(1)} m away after you stopped`);
    }
    // one step further in: the building shuts behind the two of you, never on it
    P.walkTo(39.0, 30.4, 0.45, 20); P.idle(5);
    rows.push(`shut in: sealed=${!!G.flag('sealed')}, partner in ${G.partner.zone ? G.partner.zone.kind : '-'}`);
    if (!G.flag('sealed')) fails.push('the building never shut behind you');
    if (!G.partner.zone || G.partner.zone.kind !== 'floor') fails.push('the partner was left outside');
    const W = P.watch;
    rows.push(`walk: ${W.frames} frames, biggest step ${W.maxJump.toFixed(2)} m, ${W.teleports} catch-ups, ${W.overlap} frames standing in you, furthest ${W.maxBehind.toFixed(1)} m`);
    if (W.overlap > 3) fails.push(`it stood inside you for ${W.overlap} frames`);
    if (W.teleports > 0) fails.push(`it had to catch up out of sight ${W.teleports} times on an open walk`);
    // a turnstile: you go through, it follows you through, pushing the arm the same way
    const f = G.world.floors.get(0), L = f.turnstiles && f.turnstiles[2];
    if (L) {
      const [vx, vz] = L.walk, yw = Math.atan2(-vx, -vz);
      P.place(L.wx - vx * 1.2, 0, L.wz - vz * 1.2, yw); G.partner.place(L.wx - vx * 1.9, 0, L.wz - vz * 1.9, yw); G.partner.setMode('follow'); P.reset();
      const a0 = L.angle, all0 = f.turnstiles.reduce((s, l) => s + Math.abs(l.angle), 0);
      P.walkTo(L.wx + vx * 2.3, L.wz + vz * 2.3, 0.2, 10); P.walkTo(L.wx + vx * 4.0, L.wz + vz * 4.0, 0.3, 8);
      const a1 = L.angle; P.idle(6);
      const past = (G.partner.pos.x - L.wx) * vx + (G.partner.pos.z - L.wz) * vz, turned = ((L.angle - a0) * 180 / Math.PI).toFixed(0);
      rows.push(`turnstile: you through, arm turned ${((a1 - a0) * 180 / Math.PI).toFixed(0)} deg; partner ${past.toFixed(2)} m past the line after, arm turned ${turned} deg in all, biggest partner step ${P.watch.maxJump.toFixed(2)} m`);
      if (past < 0.9) fails.push(`the partner didn't get through the turnstile (${past.toFixed(2)} m past, ${P.pa()})`);
      // (it may take the lane beside yours, as a person walking beside you would)
      const all = f.turnstiles.reduce((s, l) => s + Math.abs(l.angle), 0) - all0;
      rows.push(`turnstiles: ${(all * 180 / Math.PI).toFixed(0)} deg of turning in all lanes for the two of you`);
      if (all < 4.1) fails.push(`the arms turned ${(all * 180 / Math.PI).toFixed(0)} deg for the two of you; it should be two thirds of a turn each`);
      if (P.watch.teleports) fails.push('the partner jumped going through the turnstile');
    } else fails.push('no turnstiles');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('follow', r.fails);
}

// ---- 2. stairs ----
if (want(2)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [];
    P.place(21.65, -4, 19.6, Math.PI); G.partner.enable(true); G.partner.place(21.65, -4, 20.6, Math.PI); P.reset(); P.idle(1);
    for (let L = -1; L < 1; L++) {
      for (const [x, z] of [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]]) { const w = P.walkTo(x, z, 0.3, 12); if (!w.ok) { fails.push(`you stuck on the stairs at ${w.at}`); break; } }
      P.idle(3);
      rows.push(`landing ${L + 1}: you at y ${G.player.pos.y.toFixed(2)}, partner ${P.dist().toFixed(1)} m away (${P.pa()})`);
      if (P.dist() > 4) fails.push(`landing ${L + 1}: partner ${P.dist().toFixed(1)} m behind`);
    }
    rows.push(`stairs: biggest step ${P.watch.maxJump.toFixed(2)} m, ${P.watch.teleports} catch-ups`);
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('stairs', r.fails);
}

// ---- 3. a door you shut behind you ----
if (want(3)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [];
    // a plain hinged door on an office floor, no lock
    let pick = null;
    for (const L of [1, 2]) { const f = G.world.floors.get(L); if (!f) continue; for (const d of f.doors) if (!d.lock && d.w > 0.8 && d.kind !== 'glass') { pick = { d, f }; break; } if (pick) break; }
    if (!pick) return { rows, fails: ['no plain door found'] };
    const { d, f } = pick;
    // the two sides: along the door's normal from its middle
    const g = f.grid, n = d.axis === 'x' ? [0, 1] : [1, 0];
    const A = [d.mid.x - n[0] * 1.6, d.mid.z - n[1] * 1.6], B = [d.mid.x + n[0] * 2.2, d.mid.z + n[1] * 2.2];
    const ok = (q) => g.navOk(Math.floor(q[0] * 5), Math.floor(q[1] * 5));
    rows.push(`door ${d.name || ''} on ${f.level} at ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}; sides ${ok(A)} ${ok(B)}`);
    d.setAngle(0);
    // it waits on this side; you open the door, go through, and the door is shut behind you
    P.place(A[0], f.y, A[1], 0); G.partner.enable(true); G.partner.place(A[0] - n[0] * 0.9, f.y, A[1] - n[1] * 0.9, 0); G.partner.setMode('wait'); P.reset(); P.idle(0.5);
    d.open(A[0], A[1], 4); P.idle(0.6);
    P.walkTo(d.mid.x, d.mid.z, 0.35, 8); P.walkTo(B[0], B[1], 0.35, 8);
    d.setAngle(0); d.target = 0;
    const C = [d.mid.x + n[0] * 4.5, d.mid.z + n[1] * 4.5];
    if (ok(C)) P.walkTo(C[0], C[1], 0.4, 6);
    rows.push(`the door is shut: open=${d.isOpen}; you are ${(((G.player.pos.x - d.mid.x) * n[0] + (G.player.pos.z - d.mid.z) * n[1])).toFixed(2)} m past it`);
    G.partner.command('follow');
    let t = 0; const side0 = Math.sign((G.partner.pos.x - d.mid.x) * n[0] + (G.partner.pos.z - d.mid.z) * n[1]);
    while (t < 20) { P.frame({}); t += 1 / 30; const s = (G.partner.pos.x - d.mid.x) * n[0] + (G.partner.pos.z - d.mid.z) * n[1]; if (s > 0.6) break; }
    const s = (G.partner.pos.x - d.mid.x) * n[0] + (G.partner.pos.z - d.mid.z) * n[1];
    rows.push(`partner started on side ${side0}, after ${t.toFixed(1)} s it is ${s.toFixed(2)} m past the door, door open=${d.isOpen} (${P.pa()})`);
    if (s < 0.6) fails.push('the partner didn\'t come through the door you shut');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('door', r.fails);
}

// ---- 4. commands ----
if (want(4)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    const f = G.world.floors.get(1);
    // somewhere open on floor 4 to stand: the nearest walkable spot to the middle of the floor
    const g = f.grid, w0 = g.nearestWalkable(30, 20, 6), X = (w0[0] + 0.5) * 0.2, Z = (w0[1] + 0.5) * 0.2;
    P.place(X, f.y, Z, 0); pa.enable(true); pa.place(X + 1.2, f.y, Z + 0.6, 0); P.reset(); P.idle(1);
    // wait: you walk away, it stays
    P.cmd('wait'); P.idle(0.5); const at = pa.pos.clone(); // (a step to stop, then it holds)
    const far = g.nearestWalkable(X - 9, Z, 4) || g.nearestWalkable(X + 9, Z, 4);
    P.walkTo((far[0] + 0.5) * 0.2, (far[1] + 0.5) * 0.2, 0.4, 12); P.idle(2);
    const moved = Math.hypot(pa.pos.x - at.x, pa.pos.z - at.z);
    rows.push(`wait: you walked ${P.dist().toFixed(1)} m off, it moved ${moved.toFixed(2)} m; said "${pa.ui.text.textContent}"`);
    if (moved > 0.5) fails.push(`it didn't wait (moved ${moved.toFixed(2)} m)`);
    // follow again: it comes to you
    P.cmd('follow'); P.idle(8);
    rows.push(`follow: ${P.dist().toFixed(1)} m from you after 8 s`);
    if (P.dist() > 4) fails.push(`after "follow me" it was still ${P.dist().toFixed(1)} m away`);
    // hide
    G.flashlight.toggle(true);
    P.cmd('hide'); P.idle(10);
    rows.push(`hide: mode ${pa.mode} hiding=${!!pa.hideHere} crouched=${pa.crouching} light=${pa.lightOn}, ${P.pa()}`);
    if (!pa.hideHere || !pa.crouching || pa.lightOn) fails.push('it didn\'t hide (crouched, light off, still)');
    P.cmd('follow'); P.idle(6);
    // check that room: look somewhere a good way off and send it
    let best = null;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const e = G.player.eyePos(new G.THREE.Vector3()), d = new G.THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
      const h = G.world.raycast(e, d, 16), t = h ? h.t : 16;
      if (!best || t > best.t) best = { a, t };
    }
    G.player.yaw = best.a; G.player.pitch = 0; G.player.updateCamera(0);
    const trace = []; const s0 = pa.say.bind(pa), m0 = pa.setMode.bind(pa);
    pa.say = (k, o) => { trace.push('say ' + k); return s0(k, o); }; pa.setMode = (m) => { trace.push('mode ' + m); return m0(m); };
    P.cmd('check');
    const said = pa.cur ? pa.cur.text : (pa.talkQ[0] || {}).text;
    let maxD = 0, back = false, t = 0;
    const heard = new Set();
    while (t < 40) { P.frame({}); t += 1 / 30; maxD = Math.max(maxD, P.dist()); if (pa.cur && pa.cur.text !== said) heard.add(pa.cur.text); if (maxD > 3 && pa.mode === 'follow') { back = true; break; } }
    for (let k = 0; k < 90; k++) { P.frame({}); if (pa.cur && pa.cur.text !== said) heard.add(pa.cur.text); }
    P.idle(1); pa.say = s0; pa.setMode = m0;
    const report = [...heard].join(' / ');
    if (!report) rows.push('  trace: ' + trace.slice(0, 12).join(', '));
    rows.push(`check: sent ${best.t.toFixed(1)} m off ("${said}"), went as far as ${maxD.toFixed(1)} m, back=${back} in ${t.toFixed(1)} s, then "${report}"`);
    if (maxD < 3) fails.push('it didn\'t go to check the room');
    if (!back) fails.push('it didn\'t come back from checking');
    if (!report) fails.push('it came back without saying what it found');
    // small talk
    P.cmd('talk'); P.idle(0.2);
    const q = pa.talkQ[pa.talkQ.length - 1];
    rows.push(`small talk: "${q ? q.text : (pa.cur && pa.cur.text) || ''}"`);
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('commands', r.fails);
}

// ---- 5. caught ----
if (want(5)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner, mo = G.monster;
    const f = G.world.floors.get(1), g = f.grid;
    const w0 = g.nearestWalkable(30, 20, 6), X = (w0[0] + 0.5) * 0.2, Z = (w0[1] + 0.5) * 0.2;
    // you on another floor; it alone on 3; the thing comes up near it
    P.place(21.65, 8, 19.6, Math.PI); pa.enable(true); pa.place(X, f.y, Z, 0); pa.setMode('wait');
    G.director.canHunt = () => true; G.director.cool = 0;
    // (close: it's quick enough now to get away from one that starts across the room, which isn't what's tested)
    const sp = g.nearestWalkable(X + 2.2, Z, 1.5) || g.nearestWalkable(X - 2.2, Z, 1.5);
    mo.appear(1, (sp[0] + 0.5) * 0.2, (sp[1] + 0.5) * 0.2, Math.atan2((sp[0] + 0.5) * 0.2 - X, (sp[1] + 0.5) * 0.2 - Z)); mo.brain.where = 'floor'; mo.brain.k.tookT = -999; mo.brain.hunt('clyde', 'test');
    // it makes a sound: a few steps
    pa.footstep(); pa.footstep();
    const seen = new Set();
    let t = 0; while (t < 25 && !pa.dead) { P.frame({}); t += 1 / 30; seen.add(mo.state); if (G.state !== 'play') break; }
    rows.push(`after ${t.toFixed(1)} s: partner dead=${pa.dead}, monster went ${[...seen].join(' > ')}, now ${mo.state}, you ${G.state}`);
    if (!seen.has('take')) fails.push('it was never taken the way you would be (no take)');
    if (!pa.dead) fails.push(`it wasn't caught (monster ${JSON.stringify(mo.info())}, prey=${mo.prey === pa})`);
    if (G.state !== 'play') fails.push('you were caught, on another floor');
    P.idle(3);
    rows.push(`3 s later: monster ${mo.state}; partner lights ${pa.mats.ring.emissiveIntensity}, mode ${pa.mode}`);
    if (mo.state === 'take') fails.push('the monster stayed holding it');
    // down until it gets back up on its own, by the side door: your respawn doesn't bring it back with you
    pa.command('follow'); G.game.respawn(); P.idle(1);
    rows.push(`after your respawn: dead=${pa.dead}, alive=${pa.alive}`);
    if (pa.alive) fails.push('it came back with you when you respawned');
    P.quiet(); P.idle(20);
    rows.push(`20 s later: alive=${pa.alive} at ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)}, mode ${pa.mode}`);
    if (!pa.alive) fails.push('it never got back up');
    else if (pa.pos.y > 1 && pa.mode !== 'seek' && pa.mode !== 'follow') fails.push('it got back up somewhere odd');
    P.quiet();
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('caught', r.fails);
}

// ---- 6. its movement is yours ----
if (want(6)) {
  const r = await ev(() => {
    const G = __G, fails = [], rows = [];
    const pa = G.partner, p = G.player;
    pa.enable(true);
    const meas = (who, keys, intent, sec) => {
      let top = 0; const s0 = who.stamina;
      for (let t = 0; t < sec; t += 1 / 30) {
        if (who === p) { G.input.keys = keys; G.player.update(1 / 30); }
        else { pa.zone = pa.zoneAt(); G.partnerStep(pa, 1 / 30, intent); }
        top = Math.max(top, who.speed);
      }
      G.input.keys = {};
      return { top, used: s0 - who.stamina };
    };
    const lane = [[27.5, -40], [25.9, -40]];
    const res = {};
    for (const [name, keys, intent] of [['walk', { KeyW: true }, { mz: -1 }], ['sprint', { KeyW: true, ShiftLeft: true }, { mz: -1, run: true }], ['crouch', { KeyW: true, KeyC: true }, { mz: -1, crouch: true }]]) {
      p.setPose(lane[0][0], -0.15, lane[0][1], Math.PI); p.vel.set(0, 0); p.zone = G.world.zoneFor(p.pos, p.zone); p.stamina = 1; p.exhausted = false;
      pa.place(lane[1][0], -0.15, lane[1][1], Math.PI); pa.stamina = 1; pa.exhausted = false;
      const a = meas(p, keys, intent, 2.5), b = meas(pa, keys, intent, 2.5);
      res[name] = [a, b];
      rows.push(`${name}: you ${a.top.toFixed(2)} m/s using ${(a.used * 100).toFixed(0)}% stamina; partner ${b.top.toFixed(2)} m/s using ${(b.used * 100).toFixed(0)}%`);
      if (Math.abs(a.top - b.top) > 0.05 || Math.abs(a.used - b.used) > 0.02) fails.push(`${name} differs`);
    }
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('movement', r.fails);
}

// ---- 8. a teammate ----
if (want(8)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    // searching: you linger on floor 4; it goes and looks on its own (places it has looked at in the sections
    // before don't count: it remembers those for ten minutes, as it should)
    pa.seen.clear(); pa.closeUntil = 0; // (Stay close, from an earlier part, would rightly keep it beside you)
    const f = G.world.floors.get(1), g = f.grid, w0 = g.nearestWalkable(12, 6.5, 3), X = (w0[0] + 0.5) * 0.2, Z = (w0[1] + 0.5) * 0.2;
    P.place(X, f.y, Z, 0); pa.place(X + 1.2, f.y, Z + 0.4, 0); pa.setMode('follow'); pa.searchCool = 0;
    let searched = 0, said = new Set(), far = 0;
    for (let k = 0; k < 30 * 25; k++) { P.frame({}); if (pa.mode === 'check' && pa.auto) searched++; far = Math.max(far, P.dist()); if (pa.cur) said.add(pa.cur.text); }
    rows.push(`searching: ${(searched / 30).toFixed(1)} s of its own looking in 25 s of you standing still, as far as ${far.toFixed(1)} m; said: ${[...said].join(' / ') || '(nothing)'}`);
    if (searched < 30) fails.push('it never went looking on its own while you lingered');
    // a locked door: sent to check it, it tries it and says it's locked, never "empty"
    const dl = [0, 1, 2, -1].map((L) => G.world.floors.get(L)).find((q) => q.doors.some((d) => d.lock && ['key', 'card', 'thumb', 'oneway'].includes(d.lock.type))), door = dl && dl.doors.find((d) => d.lock && ['key', 'card', 'thumb', 'oneway'].includes(d.lock.type)); P.idle(0.1);
    if (door) {
      // (it has already pointed out what's on show in there: through the glass it would rightly tell you about that first)
      for (const it of G.interact.items) if (it.isPickup && it.level === dl.level) pa.pointed.add(it);
      const gl = dl.grid, wl = [1.6, -1.6].map((o) => (door.axis === 'x' ? gl.nearestWalkable(door.mid.x, door.mid.z + o, 1) : gl.nearestWalkable(door.mid.x + o, door.mid.z, 1))), ww = wl.find((q) => q && (!(door.lock.type === 'oneway' || door.lock.type === 'thumb') || door.sideOf((q[0] + 0.5) * 0.2, (q[1] + 0.5) * 0.2) !== door.lock.side));
      if (!ww) return { rows, fails: [...fails, 'nowhere to stand by the locked door'] };
      const sx = (ww[0] + 0.5) * 0.2, sz = (ww[1] + 0.5) * 0.2;
      P.place(sx + 1.2, dl.y, sz + 0.8, 0); pa.place(sx, dl.y, sz + 0.4, 0); pa.setMode('wait');
      pa.goal = { x: sx, z: sz }; pa.mode = 'check'; pa.auto = false; pa.at = false; pa.saw = null; pa.path = null; pa.triedDoor = null; pa.goalDoor = null;
      const lines = new Set();
      for (let k = 0; k < 30 * 8; k++) { P.frame({}); if (pa.cur) lines.add(pa.cur.text); }
      const all = [...lines].join(' / ');
      rows.push(`locked door: still locked=${!!door.lock}, said: ${all || '(nothing)'}`);
      if (!/lock/i.test(all)) fails.push('it didn\'t say the door was locked');
      if (/empty|nothing in there|nobody in there|clear/i.test(all)) fails.push('it said the room was clear without getting in');
    } else fails.push('no locked door anywhere to try');
    // where it talks: outside it never says "in here"
    pa.place(27.5, -0.15, -30, 0); pa.zone = pa.zoneAt(); const bad = [];
    for (let k = 0; k < 40; k++) { pa.talkQ = []; pa.cur = null; pa.smallTalk(); const t = pa.talkQ[0] && pa.talkQ[0].text; if (t && /in here|this floor|floors|desks/i.test(t)) bad.push(t); }
    rows.push(`outside small talk: ${bad.length ? 'said ' + bad[0] : 'nothing about being inside in 40 tries'}`);
    if (bad.length) fails.push('outside it talked about being inside: ' + bad[0]);
    // its flashlight is its own: yours off, it walking, its on
    G.flashlight.toggle(false); P.place(X, f.y, Z, 0); { const fw = g.nearestWalkable(X + 6, Z + 4, 3) || g.nearestWalkable(X - 6, Z - 4, 3); pa.place((fw[0] + 0.5) * 0.2, f.y, (fw[1] + 0.5) * 0.2, 0); } pa.setMode('follow'); pa.lightIdle = 0; pa.closeUntil = 0;
    for (let k = 0; k < 20; k++) P.frame({});
    rows.push(`flashlight: yours ${G.flashlight.on}, its ${pa.lightOn} while it moves`);
    if (!pa.lightOn) fails.push('its light only follows yours');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('teammate', r.fails);
  // T opens the wheel
  const t = await ev(() => { const G = __G, P = __P; G.partner.closeWheel(false); G.input.pressed = { KeyR: true }; P.frame({ KeyR: true }); const open1 = G.partner.wheelOpen; G.partner.closeWheel(false); return open1; });
  log('  T: wheel ' + (t ? 'opens' : 'did not open')); verdict('talk key', t ? [] : ['T did not open the talk wheel']);
}

// ---- 9. a friend ----
if (want(9)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner; let f = G.world.floors.get(1), g = f.grid, Y = f.y;
    const ad = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
    const facing = () => pa.yaw + pa.headYaw;
    const toYou = () => Math.atan2(-(G.player.pos.x - pa.pos.x), -(G.player.pos.z - pa.pos.z));
    // a long open run of floor: start, direction, the length that's clear with a metre and a half either side
    let lane = null;
    const levels = [0, -1, 1, 2]; // (the first of these with such a run)
    for (const lv of levels) { if (lane) break; f = G.world.floors.get(lv); g = f.grid; Y = f.y;
    // (scanned over the whole floor, half a metre apart, the longest such run wins)
    for (let x = g.X0 + 2; x < g.X1 - 2 && !lane; x += 0.5) for (let z = g.Z0 + 2; z < g.Z1 - 2 && !lane; z += 0.5) {
      if (!g.navOk(Math.floor(x * 5), Math.floor(z * 5))) continue;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const L = 21, ok = (o) => g.walkLine(x - dz * o, z + dx * o, x + dx * L - dz * o, z + dz * L + dx * o);
        if (ok(0) && ok(1.1) && ok(-1.1)) { lane = { x, z, dx, dz, L }; break; }
      }
    }
    }
    if (!lane) return { rows, fails: ['no long open run of floor to test on'] };
    const yawAlong = Math.atan2(-lane.dx, -lane.dz);
    rows.push(`test run: ${lane.x.toFixed(1)},${lane.z.toFixed(1)} heading ${lane.dx},${lane.dz}, ${lane.L} m`);
    P.quiet(); pa.enable(true);
    // (a) never mirrors: you stand and sweep your view left and right; its facing must not track yours
    P.place(lane.x, Y, lane.z, yawAlong); pa.place(lane.x + lane.dz * 1.3, Y, lane.z - lane.dx * 1.3, yawAlong + 0.4); pa.setMode('follow'); pa.closeUntil = 0; pa.searchCool = 1e9; P.idle(2);
    let match = 0, n = 0;
    for (let t = 0; t < 14; t += 1 / 30) { G.player.yaw = yawAlong + Math.sin(t * 0.9) * 1.3; P.frame({}); if (t > 2) { n++; if (Math.abs(ad(facing(), G.player.yaw)) < 0.25) match++; } }
    rows.push(`mirror: its facing matched yours in ${(100 * match / n).toFixed(0)}% of frames while you swept your view`);
    if (match / n > 0.5) fails.push(`it mirrors where you look (${(100 * match / n).toFixed(0)}% of frames)`);
    pa.searchCool = 3;
    // (b) you walk backwards looking at it, then stop: it doesn't turn away
    P.place(lane.x + lane.dx * 2, Y, lane.z + lane.dz * 2, yawAlong); pa.place(lane.x + lane.dx * 5, Y, lane.z + lane.dz * 5, yawAlong); pa.setMode('follow'); pa.searchCool = 1e9; P.idle(0.5);
    let away = 0, last = 0, best = -1;
    const lookAtIt = () => { const h = pa.headPos(new G.THREE.Vector3()); G.game.aim(h.x, h.y, h.z); };
    for (let t = 0; t < 7; t += 1 / 30) { lookAtIt(); P.frame(t < 3.5 ? { KeyS: true } : {}); if (t > 4.5) { const c = Math.cos(ad(facing(), toYou())); if (c < -0.3 && !(pa.gagT > 0)) away++; last = c; if (!(pa.gagT > 0 && pa.gag === 'behind')) best = Math.max(best, c); } }
    rows.push(`walking backwards looking at it: once you stopped it faced you ${best.toFixed(2)} at best (1 = straight at you), ${last.toFixed(2)} at the end${pa.gagT > 0 && pa.gag === 'behind' ? ' (mid glance over its shoulder, one of the stare gestures)' : ''}, turned away in ${away} frames`);
    if (away > 3) fails.push('it turned away from you while you looked at it');
    if (best < 0.8) fails.push('after you stopped, it never looked back at you');
    // (c) it looks back a beat after you turn to stare at it, not at once
    P.place(lane.x, Y, lane.z, yawAlong); pa.place(lane.x + lane.dz * 1.6, Y, lane.z - lane.dx * 1.6, 0); pa.setMode('follow'); pa.searchCool = 1e9; P.idle(1.5);
    // turned square away from you, then you look at it
    // (standing where it is, so it isn't also walking over to you)
    pa.setMode('wait'); pa.yaw = toYou() + Math.PI; pa.headYaw = 0; pa.stareT = 0; P.idle(0.1);
    let c03 = null, cEnd = null;
    const tr = [];
    for (let t = 0; t < 5; t += 1 / 30) { lookAtIt(); P.frame({}); const c = Math.cos(ad(facing(), toYou())); if (t < 0.3) c03 = c; if (t < 3.7) cEnd = c; if (Math.round(t * 30) % 15 === 0) tr.push(`${t.toFixed(1)}:${c.toFixed(2)}`); }
    rows.push('  facing you over 5 s: ' + tr.join(' ') + (pa.gag ? ` (then: ${pa.gag})` : ''));
    pa.setMode('follow');
    rows.push(`look back: facing you ${c03.toFixed(2)} at 0.3 s, ${cEnd.toFixed(2)} at 3.6 s`);
    if (cEnd < 0.8) fails.push('you stared at it and it never looked back');
    if (c03 > 0.8) fails.push('it snapped round to you the instant you looked');
    pa.searchCool = 3;
    // (d) Stay close: you walk and stop; it stops beside you, not right behind
    P.place(lane.x, Y, lane.z, yawAlong); pa.place(lane.x - lane.dx * 1.2, Y, lane.z - lane.dz * 1.2, yawAlong); P.cmd('follow'); P.idle(0.5);
    P.walkTo(lane.x + lane.dx * 12, lane.z + lane.dz * 12, 0.3, 12); P.idle(3);
    const ox = pa.pos.x - G.player.pos.x, oz = pa.pos.z - G.player.pos.z, od = Math.hypot(ox, oz), behind = -(ox * lane.dx + oz * lane.dz) / (od || 1);
    rows.push(`stay close: stopped ${od.toFixed(2)} m from you, ${behind > 0.92 ? 'right behind you' : 'beside you'} (${behind.toFixed(2)})`);
    if (od < 0.7 || od > 3) fails.push(`it stopped ${od.toFixed(2)} m from you`);
    if (behind > 0.92) fails.push('it stopped right behind you, not beside you');
    // (e) a plain sprint, nothing about: no alarm
    P.quiet(); pa.mem = null; pa.setMode('follow'); pa.closeUntil = 0;
    P.place(lane.x, Y, lane.z, yawAlong); pa.place(lane.x - lane.dx * 1.5, Y, lane.z - lane.dz * 1.5, yawAlong); P.idle(0.5);
    const alarm = new Set(['spotted', 'spottedNear', 'suspicious', 'backOut', 'behind']);
    const s0 = pa.say.bind(pa), said = []; pa.say = (k, o) => { said.push(k); return s0(k, o); };
    P.walkTo(lane.x + lane.dx * 20, lane.z + lane.dz * 20, 0.4, 10, true); let maxT = 0, fled = false;
    for (let t = 0; t < 4; t += 1 / 30) { P.frame({}); maxT = Math.max(maxT, pa.tense); if (pa.mode === 'flee') fled = true; }
    pa.say = s0;
    const bad = said.filter((k) => alarm.has(k));
    rows.push(`plain sprint: tense at most ${maxT.toFixed(2)}, fled ${fled}, lines ${said.join(', ') || 'none'}`);
    if (bad.length || fled || maxT > 0.2) fails.push('it panicked on a plain sprint with nothing about: ' + (bad.join(', ') || 'fled or tense'));
    // (f) it sees the thing ahead while you look the other way: it runs back to you and tells you to run
    P.quiet(); pa.mem = null;
    P.place(lane.x, Y, lane.z, yawAlong + Math.PI); // you, facing back the way you came
    // it has gone on ahead to look at something further along
    pa.place(lane.x + lane.dx * 6, Y, lane.z + lane.dz * 6, yawAlong); pa.setMode('check'); pa.auto = true; pa.goal = { x: lane.x + lane.dx * 13, z: lane.z + lane.dz * 13 }; pa.at = false; pa.searchCool = 1e9; pa.headYaw = 0; P.idle(0.4);
    const mo = G.monster, d0 = P.dist();
    mo.appear(f.level, lane.x + lane.dx * 19, lane.z + lane.dz * 19, yawAlong + Math.PI);
    const said2 = []; pa.say = (k, o) => { said2.push(k); return s0(k, o); };
    let sawAt = null, minToMo = 99, maxSp = 0, t = 0;
    for (; t < 5; t += 1 / 30) {
      P.frame({}); G.player.yaw = yawAlong + Math.PI;
      if (pa.seeing && sawAt === null) sawAt = t;
      if (sawAt !== null) { maxSp = Math.max(maxSp, pa.speed); minToMo = Math.min(minToMo, Math.hypot(pa.pos.x - mo.pos.x, pa.pos.z - mo.pos.z)); }
      if (pa.dead || pa.seizedBy) break;
    }
    pa.say = s0;
    const d1 = P.dist();
    rows.push(`spotted it: saw it at ${sawAt === null ? 'never' : sawAt.toFixed(2) + ' s'}, said ${said2.join(', ') || 'nothing'}, ${d0.toFixed(1)} m from you before, ${d1.toFixed(1)} m after, top speed ${maxSp.toFixed(1)} m/s, mode ${pa.mode}${pa.seizedBy || pa.dead ? ' (caught)' : ''}`);
    if (sawAt === null) fails.push('it never saw the thing standing in front of it');
    else {
      if (!said2.includes('spotted')) fails.push('it saw it and said nothing to warn you');
      if (minToMo < 5 || pa.seizedBy || pa.dead) fails.push(`it let the thing come within ${minToMo.toFixed(1)} m before it was away`); // (it looks after itself, its own way: it needn't come by you)
      if (maxSp < 3) fails.push(`it didn't run (top speed ${maxSp.toFixed(1)} m/s)`);
    }
    P.quiet(); pa.enable(true);
    // (g) it won't go where it saw it, and asks once about where it heard it
    P.place(lane.x, Y, lane.z, yawAlong); pa.place(lane.x + lane.dz * 1.3, Y, lane.z - lane.dx * 1.3, yawAlong); P.idle(0.3);
    const tgt = pa.checkTarget();
    if (tgt) {
      const said3 = []; pa.say = (k, o) => { said3.push(k); return s0(k, o); };
      pa.mem = { x: tgt.x, z: tgt.z, t: G.t, kind: 'seen', level: f.level }; const p0 = pa.pos.clone();
      P.cmd('check'); P.idle(3);
      const moved = Math.hypot(pa.pos.x - p0.x, pa.pos.z - p0.z);
      pa.mem = { x: tgt.x, z: tgt.z, t: G.t, kind: 'heard', level: f.level };
      P.cmd('check'); const m1 = pa.mode; P.idle(0.5); pa.mem = { x: tgt.x, z: tgt.z, t: G.t, kind: 'heard', level: f.level }; P.cmd('check'); const m2 = pa.mode, careful = pa.careful;
      pa.say = s0;
      rows.push(`orders: where it saw it -> ${said3[0]}, moved ${moved.toFixed(2)} m; where it heard it -> ${said3[1]} (mode ${m1}), asked again -> ${said3[2]} (mode ${m2}, careful ${careful})`);
      if (said3[0] !== 'refuse' || moved > 1.5) fails.push('it went toward where it had seen the thing');
      if (said3[1] !== 'hesitate' || m1 === 'check') fails.push('it went straight toward where it heard something, without asking');
      if (m2 !== 'check' || !careful) fails.push('asked again, it didn\'t go carefully');
      pa.mem = null; pa.setMode('follow');
    } else fails.push('nowhere to send it on the test run');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('friend', r.fails);
}

// ---- 10. outdoors and walls ----
if (want(10)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    // the building may have shut behind you in an earlier part: open it again for this walk in
    G.world.floors.get(-1).unseal(); G.world.ext.way.set(1, false); pa.mode = 'follow'; pa.setMode('follow');
    P.quiet(); P.place(27.5, -0.15, -41.3, Math.PI); pa.enable(true); pa.place(28.3, -0.15, -42.2, Math.PI); P.reset(); P.idle(0.5);
    const ad = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
    let spinMax = 0, win = [], slide = 0, walkF = 0, lastYaw = pa.yaw, px = pa.pos.x, pz = pa.pos.z, k = 0, stuckT = 0, stuckMax = 0, best = 1e9;
    const watch = () => {
      const vx = (pa.pos.x - px) * 30, vz = (pa.pos.z - pz) * 30, v = Math.hypot(vx, vz); px = pa.pos.x; pz = pa.pos.z;
      const dy = Math.abs(ad(lastYaw, pa.yaw)); lastYaw = pa.yaw;
      // turning on the spot: how much it turned in the last two seconds while hardly moving
      win.push(v < 0.4 ? dy : 0); if (win.length > 60) win.shift(); spinMax = Math.max(spinMax, win.reduce((a, b) => a + b, 0));
      // walking one way while facing another: pressed against something and sliding along it
      if (v > 0.8) { walkF++; if (Math.abs(ad(pa.yaw, Math.atan2(-vx, -vz))) > 0.5) slide++; }
      // stuck: wanting to come to you and getting no nearer
      const d = P.dist(); if (d > 4 && d > best - 0.2) stuckT += 1 / 30; else { stuckT = 0; best = d; } if (d < best) best = d; stuckMax = Math.max(stuckMax, stuckT);
      // Stay close, asked again and again
      if (++k % 90 === 0) P.cmd('follow');
    };
    const pts = [[27.5, -22], [27.5, -16], [35, -7], [39.6, -7], [40.5, -1.4], [46, -1.4], [48.9, 1.5], [49.6, 9], [51, 12], [51, 27], [49.6, 31], [45.8, 31], [41, 31.6]];
    let inT = null, tt = 0;
    for (const [x, z] of pts) {
      const p = G.player; let t = 0;
      while (t < 25) { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.45) break; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); watch(); t += 1 / 30; tt += 1 / 30; }
      if (inT === null && G.player.zone && G.player.zone.kind === 'floor') inT = tt;
    }
    let inside = null;
    for (let t = 0; t < 15; t += 1 / 30) { P.frame({}); watch(); if (inside === null && pa.zone && pa.zone.kind === 'floor') inside = t; }
    rows.push(`walk in: turned on the spot at most ${spinMax.toFixed(1)} rad in 2 s; slid along something in ${walkF ? (100 * slide / walkF).toFixed(0) : 0}% of walking frames; longest stuck ${stuckMax.toFixed(1)} s; inside ${inside === null ? 'never' : inside.toFixed(1) + ' s after you stopped'} (${P.pa()})`);
    if (spinMax > 4) fails.push(`it spun on the spot (${spinMax.toFixed(1)} rad in 2 s)`);
    if (walkF && slide / walkF > 0.1) fails.push(`it pressed along walls or things (${(100 * slide / walkF).toFixed(0)}% of walking frames)`);
    if (stuckMax > 4) fails.push(`it was stuck for ${stuckMax.toFixed(1)} s`);
    if (inside === null) fails.push('it never came inside');
    // hide outside, you wander off, then Stay close: it comes after you and never walks round and round a spot
    {
      G.world.floors.get(-1).unseal(); G.world.ext.way.set(1, false); pa.mode = 'follow'; pa.setMode('follow');
      P.place(27.5, -0.15, -41.3, Math.PI); pa.place(28.3, -0.15, -42.2, Math.PI); P.idle(0.5);
      P.walkTo(27.5, -31, 0.45, 20); P.idle(1); P.cmd('hide'); P.idle(2);
      P.walkTo(29, -27, 0.45, 20); P.walkTo(26, -25, 0.45, 20); P.walkTo(27.5, -22, 0.45, 20); P.idle(1);
      P.cmd('follow');
      let turn = [], circ = 0, last = pa.yaw, reached = null;
      for (let t = 0; t < 12; t += 1 / 30) {
        P.frame({}); const dy = Math.abs(ad(last, pa.yaw)); last = pa.yaw; turn.push(dy); if (turn.length > 120) turn.shift();
        circ = Math.max(circ, turn.reduce((a, b) => a + b, 0)); if (reached === null && P.dist() < 4) reached = t;
      }
      rows.push(`hide, then Stay close: turned ${circ.toFixed(1)} rad in its worst 4 s; with you after ${reached === null ? 'never' : reached.toFixed(1) + ' s'} (${P.pa()})`);
      if (circ > 7) fails.push(`it went round and round after hiding (${circ.toFixed(1)} rad in 4 s)`);
      if (reached === null) fails.push('after hiding it never came back to you');
    }
    // indoors: you walk off down a corridor beside a wall, Stay close; same checks
    const f = G.world.floors.get(1), g = f.grid; slide = 0; walkF = 0; win = []; spinMax = 0;
    const w0 = g.nearestWalkable(38, 12.5, 3), X = (w0[0] + 0.5) * 0.2, Z = (w0[1] + 0.5) * 0.2;
    P.place(X, f.y, Z, Math.PI); pa.place(X + 1.2, f.y, Z - 0.6, Math.PI); P.cmd('follow'); P.idle(0.5); px = pa.pos.x; pz = pa.pos.z; lastYaw = pa.yaw;
    for (const [x, z] of [[X, Z + 9], [X - 6, Z + 9], [X - 6, Z + 3], [X, Z]]) {
      const tgt = g.nearestWalkable(x, z, 2); if (!tgt) { fails.push(`indoors: nowhere to walk to at ${x.toFixed(1)},${z.toFixed(1)}`); continue; }
      const tx = (tgt[0] + 0.5) * 0.2, tz = (tgt[1] + 0.5) * 0.2, p = G.player; let t = 0;
      while (t < 12) { const dx = tx - p.pos.x, dz = tz - p.pos.z; if (Math.hypot(dx, dz) < 0.45) break; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); watch(); t += 1 / 30; }
      for (let i = 0; i < 45; i++) { P.frame({}); watch(); }
    }
    rows.push(`indoors: turned on the spot at most ${spinMax.toFixed(1)} rad in 2 s; slid along something in ${walkF ? (100 * slide / walkF).toFixed(0) : 0}% of walking frames`);
    if (walkF < 90) fails.push(`indoors it hardly walked (${walkF} frames): nothing was tested`);
    if (spinMax > 4) fails.push(`indoors it spun on the spot (${spinMax.toFixed(1)} rad in 2 s)`);
    if (walkF && slide / walkF > 0.1) fails.push(`indoors it pressed along walls (${(100 * slide / walkF).toFixed(0)}% of walking frames)`);
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('outdoors and walls', r.fails);
}

// ---- 12. calm: it stays put while you look at it, keeps its head when the thing is only standing there, and
// doesn't spin on the stairs ----
if (want(12)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner, mo = G.monster;
    const f = G.world.floors.get(1), g = f.grid;
    P.quiet(); pa.enable(true); pa.mem = null; pa.closeUntil = 0; pa.searchCool = 1e9;
    // (a) you stop, then turn to look at it: it doesn't walk round you
    const w0 = g.nearestWalkable(30, 20, 6), X = (w0[0] + 0.5) * 0.2, Z = (w0[1] + 0.5) * 0.2;
    P.place(X, f.y, Z, 0); pa.place(X + 1.6, f.y, Z + 0.8, 0); pa.setMode('follow'); P.idle(3);
    const a0 = pa.pos.clone(), yaw0 = G.player.yaw, want = Math.atan2(-(pa.pos.x - G.player.pos.x), -(pa.pos.z - G.player.pos.z));
    let moved = 0;
    for (let t = 0; t < 5; t += 1 / 30) { const k = Math.min(1, t / 1); G.player.yaw = yaw0 + (((want - yaw0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k; P.frame({}); moved = Math.max(moved, Math.hypot(pa.pos.x - a0.x, pa.pos.z - a0.z)); }
    rows.push(`you turn to look at it: it moved ${moved.toFixed(2)} m`);
    if (moved > 0.4) fails.push(`it walked off round you when you turned to look at it (${moved.toFixed(2)} m)`);
    // and while you keep turning round on the spot
    const a1 = pa.pos.clone(); let moved2 = 0;
    for (let t = 0; t < 8; t += 1 / 30) { G.player.yaw += 0.9 / 30; P.frame({}); moved2 = Math.max(moved2, Math.hypot(pa.pos.x - a1.x, pa.pos.z - a1.z)); }
    rows.push(`you turn round on the spot: it moved ${moved2.toFixed(2)} m`);
    if (moved2 > 0.6) fails.push(`it orbited you as you turned (${moved2.toFixed(2)} m)`);
    // (a2) you walk up to it from a few metres off and stop in front of it, following it with your eyes: it
    // stays where it is and looks back
    {
      // a start a few metres off with a clear walk straight to it
      const ox = pa.pos.x, oz = pa.pos.z; let sx = null, sz = null;
      for (let a = 0; a < Math.PI * 2 && sx === null; a += Math.PI / 12) { const cx = ox + Math.cos(a) * 5.5, cz = oz + Math.sin(a) * 5.5; if (g.navOk(Math.floor(cx / 0.2), Math.floor(cz / 0.2)) && g.walkLine(cx, cz, ox, oz)) { sx = cx; sz = cz; } }
      if (sx === null) fails.push('(test) no clear start to walk up to it from');
      else { P.place(sx, f.y, sz, 0); P.idle(0.2); pa.moving = false; }
      const b0 = pa.pos.clone(); let mv = 0, faced = -1;
      for (let t = 0; t < 6; t += 1 / 30) {
        const dx = pa.pos.x - G.player.pos.x, dz = pa.pos.z - G.player.pos.z, d = Math.hypot(dx, dz);
        G.player.yaw = Math.atan2(-dx, -dz);
        P.frame(d > 1.5 ? { KeyW: true } : {});
        mv = Math.max(mv, Math.hypot(pa.pos.x - b0.x, pa.pos.z - b0.z));
      }
      // (best over a few seconds: a little business of its own, like a look over its shoulder, is allowed)
      for (let t = 0; t < 3; t += 1 / 30) {
        const dx = pa.pos.x - G.player.pos.x, dz = pa.pos.z - G.player.pos.z; G.player.yaw = Math.atan2(-dx, -dz); P.frame({}); mv = Math.max(mv, Math.hypot(pa.pos.x - b0.x, pa.pos.z - b0.z));
        const look = pa.yaw + pa.headYaw, toYou = Math.atan2(-(G.player.pos.x - pa.pos.x), -(G.player.pos.z - pa.pos.z));
        faced = Math.max(faced, Math.cos(look - toYou));
      }
      rows.push(`you walk up to it, watching it: it moved ${mv.toFixed(2)} m, looking at you ${faced.toFixed(2)} (1 = straight at you)`);
      if (mv > 0.6) fails.push(`it moved away as you came up to it (${mv.toFixed(2)} m)`);
      if (faced < 0.7) fails.push('it didn\'t look back at you');
    }
    // (a3) a close, held stare: it looks back, does a bit of business, then says something, every time
    for (let rep = 0; rep < 2; rep++) {
      P.place(X, f.y, Z, 0); pa.place(X + 1.8, f.y, Z - 1.2, 0); pa.setMode('wait'); pa.askedWhat = -1e9; pa.proT = 1e9; /* (not in the middle of a remark of his own: he doesn't talk over himself) */ P.idle(1.5);
      const s0b = pa.say.bind(pa), said = []; pa.say = (k, o) => { said.push(k); return s0b(k, o); };
      let gag = null;
      for (let t = 0; t < 7.5; t += 1 / 30) { const dx = pa.pos.x - G.player.pos.x, dz = pa.pos.z - G.player.pos.z, dy = pa.headPos(new G.THREE.Vector3()).y - G.player.eyePos(new G.THREE.Vector3()).y; G.player.yaw = Math.atan2(-dx, -dz); G.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); P.frame({}); if (pa.gagT > 0 && !gag) gag = pa.gag; }
      pa.say = s0b;
      pa.proT = 20; rows.push(`stare ${rep + 1}: gesture ${gag || 'none'}, lines ${said.join(', ') || 'none'}`);
      if (!said.includes('what')) fails.push(`a close, held stare got no word from it (try ${rep + 1})`);
      if (!gag) fails.push(`a close, held stare got no gesture (try ${rep + 1})`);
      for (let t = 0; t < 1.5; t += 1 / 30) { G.player.yaw += 0.05; P.frame({}); }
    }
    // (b) the thing is standing down the floor, doing nothing; you stare it down with the partner beside you
    P.place(X, f.y, Z, 0); pa.place(X + 1.6, f.y, Z + 0.8, 0); pa.setMode('follow'); P.idle(2);
    let best = null;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
      const e = G.player.eyePos(new G.THREE.Vector3()), d = new G.THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
      const h = G.world.raycast(e, d, 20), t = h ? h.t : 20; if (!best || t > best.t) best = { a, t };
    }
    const D = Math.min(12, best.t - 1), mx = X - Math.sin(best.a) * D, mz = Z - Math.cos(best.a) * D;
    const mw = g.nearestWalkable(mx, mz, 1.5);
    mo.appear(1, (mw[0] + 0.5) * 0.2, (mw[1] + 0.5) * 0.2, best.a);
    pa.danger.reset();
    mo.update = () => {}; // (only standing there: the real one would come for you)
    mo.setState('stand', { kind: 'stand', noticedT: 0, reaction: { kind: 'stare', t: 0, watched: -1e9, away: -1e9, dur: 1e9 }, unseenT: 0, holdT: 1e9, gasped: false });
    G.player.yaw = best.a; pa.headYaw = 0; pa.yaw = best.a;
    { // beside you, somewhere it has a clear view of it too
      const rx = Math.cos(best.a), rz = -Math.sin(best.a), fx = -Math.sin(best.a), fz = -Math.cos(best.a); let put = false;
      for (const [u, v] of [[0.9, 0], [-0.9, 0], [0.9, -0.8], [-0.9, -0.8], [0, -1.2], [0.6, 0.6], [-0.6, 0.6]]) {
        const x = X + rx * u + fx * v, z = Z + rz * u + fz * v;
        if (!g.navOk(Math.floor(x / 0.2), Math.floor(z / 0.2)) || g.losBlocked(x, 1.6, z, mo.pos.x, 1.7, mo.pos.z)) continue;
        pa.place(x, f.y, z, best.a); put = true; break;
      }
      if (!put) pa.place(X + rx * 0.9, f.y, Z + rz * 0.9, best.a);
      pa.yaw = best.a; pa.moving = false;
    }
    const s0 = pa.say.bind(pa), said = []; pa.say = (k, o) => { said.push(k); return s0(k, o); };
    let maxSp = 0, fled = false, maxT = 0, saw = false;
    for (let t = 0; t < 20; t += 1 / 30) { P.frame({}); G.player.yaw = best.a; mo.pos.set(mo.pos.x, mo.pos.y, mo.pos.z); if (mo.state !== 'stand') mo.state = 'stand'; maxSp = Math.max(maxSp, pa.speed); maxT = Math.max(maxT, pa.tense); if (pa.mode === 'flee') fled = true; if (pa.seeing) saw = true; }
    delete mo.update;
    pa.say = s0;
    if (!saw) fails.push('(test) it never saw the thing standing there');
    const warn = said.filter((k) => /spotted|seenAway|suspicious|heard|backOut/.test(k));
    rows.push(`it only stands there, ${D.toFixed(1)} m off: lines ${said.join(', ') || 'none'}, ran ${maxSp > 3}, fled ${fled}, tense at most ${maxT.toFixed(2)}`);
    if (said.includes('spotted')) fails.push('it shouted to run while the thing only stood there');
    if (warn.length > 1) fails.push(`it kept warning (${warn.length} times in 20 s)`);
    if (fled || maxSp > 3) fails.push('it panicked and ran with nothing coming');
    if (maxT > 0.6) fails.push(`it was frantic (tense ${maxT.toFixed(2)})`);
    // now it comes: one "run", then no more of it
    const said2 = []; pa.say = (k, o) => { said2.push(k); return s0(k, o); };
    mo.state = 'patrol'; mo.brain.where = 'floor'; mo.brain.hunt('player', 'test');
    for (let t = 0; t < 4; t += 1 / 30) { P.frame({}); G.player.yaw = best.a; if (G.state !== 'play' || said2.includes('spotted')) break; }
    pa.say = s0;
    const runs = said2.filter((k) => k === 'spotted').length;
    rows.push(`then it comes: lines ${said2.join(', ') || 'none'}`);
    if (runs !== 1) fails.push(`when it came, "run" was said ${runs} times`);
    P.quiet(); pa.seizedBy = null; pa.enable(true); G.state = 'play'; G.player.lockMove = false; G.player.lockLook = false; G.player.camAnim = null; if (G.ui.fadeBlack) G.ui.fadeBlack(0, 0); pa.mem = null; pa.tense = 0; pa.setMode('follow');
    // (c) stairs and landings: up three flights with Stay close asked again and again; it never spins
    P.place(21.65, -4, 19.6, Math.PI); pa.place(21.65, -4, 20.6, Math.PI); pa.setMode('follow'); P.idle(1);
    const ad = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
    let win = [], spin = 0, lastYaw = pa.yaw, px = pa.pos.x, pz = pa.pos.z, k = 0;
    const watch = () => { const v = Math.hypot(pa.pos.x - px, pa.pos.z - pz) * 30; px = pa.pos.x; pz = pa.pos.z; const dy = Math.abs(ad(lastYaw, pa.yaw)); lastYaw = pa.yaw; win.push(v < 0.4 ? dy : 0); if (win.length > 60) win.shift(); spin = Math.max(spin, win.reduce((a, b) => a + b, 0)); if (++k % 90 === 0) P.cmd('follow'); };
    for (let L = -1; L < 1; L++) {
      for (const [x, z] of [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]]) { const p = G.player; let t = 0; while (t < 12) { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.3) break; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); watch(); t += 1 / 30; } }
      for (let i = 0; i < 60; i++) { P.frame({}); watch(); }
    }
    rows.push(`stairs: turned on the spot at most ${spin.toFixed(1)} rad in 2 s; you at y ${G.player.pos.y.toFixed(1)}, it ${P.dist().toFixed(1)} m from you at the top (${P.pa()})`);
    if (G.player.pos.y < -0.5) fails.push('you never got up the stairs (test)');
    if (spin > 4) fails.push(`it spun on the stairs (${spin.toFixed(1)} rad in 2 s)`);
    if (P.dist() > 5) fails.push(`it was left ${P.dist().toFixed(1)} m behind on the stairs`);
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('calm', r.fails);
}

// ---- 11. orders and locked doors ----
if (want(11)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner, f = G.world.floors.get(0), g = f.grid;
    P.quiet(); pa.enable(true); pa.lockedDoors = new Set();
    const door = f.doors.find((d) => d.name === 'security');
    if (!door || !door.lock) return { rows, fails: ['no locked security office door to test with'] };
    // you stand out in the lobby, a few metres off, looking at the door
    const w = g.nearestWalkable(door.mid.x + 2.5, door.mid.z - 3.5, 2), X = (w[0] + 0.5) * 0.2, Z = (w[1] + 0.5) * 0.2;
    P.place(X, 0, Z, 0); pa.place(X + 1.2, 0, Z - 0.6, 0); pa.setMode('follow'); P.idle(0.5);
    G.game.aim(door.mid.x, 1.2, door.mid.z);
    const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push(k); return s0(k, o); };
    const tgt = pa.checkTarget();
    rows.push(`looking at the security office door: target door ${tgt && tgt.door ? (tgt.door === door ? 'is that door' : 'is ANOTHER door') : 'none'}`);
    if (!tgt || tgt.door !== door) fails.push('Check that room did not pick the door you were looking at');
    P.cmd('check');
    let t = 0, pressT = 0, said1 = null;
    for (; t < 15; t += 1 / 30) {
      P.frame({});
      const dd = Math.hypot(pa.pos.x - door.mid.x, pa.pos.z - door.mid.z);
      if (dd < 0.75 && pa.speed < 0.2) pressT += 1 / 30;
      if (said.includes('locked')) { said1 = t; break; }
    }
    P.idle(2.5);
    const away = Math.hypot(pa.pos.x - door.mid.x, pa.pos.z - door.mid.z);
    rows.push(`sent to it: said ${said.join(', ')}, ${said1 === null ? 'never said it was locked' : 'locked after ' + said1.toFixed(1) + ' s'}, pressed against it ${pressT.toFixed(1)} s, ${away.toFixed(2)} m from it after`);
    if (said1 === null) fails.push('it never said the door was locked');
    if (pressT > 1.5) fails.push(`it stood pressed against the door for ${pressT.toFixed(1)} s`);
    if (away < 0.8) fails.push(`it stayed against the door (${away.toFixed(2)} m)`);
    // sent again: it remembers
    said.length = 0; P.place(X, 0, Z, 0); G.game.aim(door.mid.x, 1.2, door.mid.z); const p1 = pa.pos.clone();
    P.cmd('check'); P.idle(2);
    rows.push(`sent again: said ${said.join(', ') || 'nothing'}, moved ${Math.hypot(pa.pos.x - p1.x, pa.pos.z - p1.z).toFixed(2)} m`);
    if (said[0] !== 'stillLocked') fails.push('sent to a door it knew was locked, it went again instead of saying so');
    // pressed against the locked door on a path that runs through it, then told to hide
    pa.place(door.mid.x, 0, door.mid.z - 0.75, 0); pa.setMode('check'); pa.goal = { x: door.mid.x, z: door.mid.z + 2.5 }; pa.goalDoor = null; pa.at = false; pa.auto = false; P.idle(1.5);
    said.length = 0; const h0 = pa.pos.clone(); P.cmd('hide');
    let hidden = null;
    for (let t2 = 0; t2 < 10; t2 += 1 / 30) { P.frame({}); if (hidden === null && pa.hideHere && pa.crouching) hidden = t2; }
    pa.say = s0;
    rows.push(`hide after being stuck: said ${said.join(', ') || 'nothing'}, ${hidden === null ? 'never hid' : 'hidden and low after ' + hidden.toFixed(1) + ' s'}, moved ${Math.hypot(pa.pos.x - h0.x, pa.pos.z - h0.z).toFixed(1)} m, light ${pa.lightOn ? 'on' : 'off'}`);
    if (hidden === null) fails.push('told to hide, it never got into cover and down');
    if (pa.lightOn) fails.push('hiding with its light on');
    pa.setMode('follow');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('orders and locked doors', r.fails);
}

// ---- 13. through the stair doors with you: the lobby corridor, down a flight, out onto the basement and back up ----
if (want(13)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { const pz = G.player.zone; said.push(k + '@' + (pa.zone ? pa.zone.kind : '-') + Math.round(pa.pos.y / 4) + (/newFloor|stairs/.test(k) && pz && (pz.kind !== pa.zone.kind || (k === 'newFloor' && Math.round(G.player.pos.y / 4) !== Math.round(pa.pos.y / 4))) ? '!away' : '')); return s0(k, o); };
    const stairDoor = (L) => G.world.stair.door(L);
    const down = [[19.6, 20.6], [19.35, 19.3], [19.35, 14.5], [21.65, 14.5], [21.65, 18.0], [19.6, 20.6]];
    const through = (L, out) => {
      const d = stairDoor(L); if (!d.isOpen) d.open(G.player.pos.x, G.player.pos.z, 4); P.idle(0.5);
      for (const [x, z] of out) { const w = P.walkTo(x, z, 0.3, 12); if (!w.ok) { fails.push(`you stuck at ${w.at} going to ${x},${z}`); return false; } }
      return true;
    };
    for (const [shut, fromStairs, far] of [[false, false], [true, false], [false, true], [false, false, true], [false, true, true]]) {
      // you on the lobby, Clyde beside you; you go through the stair door, down a flight and out onto the basement
      P.place(14.5, 0, 20.6, -Math.PI / 2); pa.enable(true); pa.place(far ? 11.5 : 13.3, 0, far ? 20.6 : 20.9, -Math.PI / 2); pa.setMode('follow'); pa.closeUntil = 0; pa.pending = null; P.reset(); said.length = 0;
      for (const L of [0, -1]) { const d = stairDoor(L); d.setAngle(0); d.target = 0; if (fromStairs) { d.open(19.6, 20.6, 99, true); } }
      P.idle(1);
      if (!through(0, [[17.4, 20.6], ...down.slice(0, 5)])) break;
      // the the basement door: open it, step out onto the floor and walk on
      const d2 = stairDoor(-1); d2.open(G.player.pos.x, G.player.pos.z, 4); P.idle(0.5);
      for (const [x, z] of [[19.6, 20.6], [17.4, 20.6], [14.5, 20.6], [12.5, 20.6]]) P.walkTo(x, z, 0.3, 10);
      if (shut) { stairDoor(0).setAngle(0); stairDoor(0).target = 0; }
      // how long until Clyde is with you on the basement, and was he ever pressed against a door or stood on its hinge side
      let t = 0, there = -1, pressing = 0, last = pa.pos.clone(), still = 0;
      for (; t < 20; t += 1 / 30) {
        P.frame({});
        const onBase = pa.zone && pa.zone.kind === 'floor' && Math.round(pa.pos.y / 4) === -1;
        if (there < 0 && onBase && P.dist() < 5) there = t;
        const moved = pa.pos.distanceTo(last); last.copy(pa.pos);
        const nearDoor = [0, -1].some((L) => { const d = stairDoor(L); return Math.hypot(pa.pos.x - d.mid.x, pa.pos.z - d.mid.z) < 1.3 && Math.abs(pa.pos.y - L * 4) < 0.5; });
        if (nearDoor && moved < 0.004 && pa.speed > 0.4) pressing++;
        if (there >= 0 && t > there + 3) break;
      }
      rows.push(`${far ? 'Clyde well behind, ' : ''}${shut ? 'the lobby door shut behind you' : fromStairs ? 'doors open into the corridors' : 'doors left open'}: Clyde with you on the basement after ${there < 0 ? 'never' : there.toFixed(1) + ' s'}; ${pressing} frames pushing at a door; now ${P.pa()}; said ${said.join(', ') || 'nothing'}`);
      if (there < 0) fails.push(`${shut ? 'shut' : 'open'}: Clyde never joined you on the basement`);
      if (pressing > 20) fails.push(`${shut ? 'shut' : 'open'}: Clyde pushed at a door for ${pressing} frames`);
      if (said.some((q) => q.endsWith('!away'))) fails.push('he talked about where you are from somewhere else');
      // and an order there: he's on your floor (or its landing), so he doesn't ask to be on the same floor
      said.length = 0; pa.place(19.6, -4, 20.6, Math.PI / 2); P.idle(0.2);
      G.player.yaw = Math.PI / 2; P.frame({}); pa.qAim = null; pa.command('check'); P.idle(0.1);
      rows.push(`  an order with him on the the basement landing: said ${said.join(', ') || 'nothing'}`);
      if (said.some((q) => q.startsWith('checkFar'))) fails.push('on the landing of your floor, he said to get him on the same floor');
    }
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('stair doors with you', r.fails);
}

// ---- 14. keeping up: you just walk (no running) round a floor's corridors and rooms for two minutes ----
if (want(14)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push(k); return s0(k, o); };
    const f = G.world.floors.get(1), g = f.grid;
    P.place(16, 4, 25.25, -Math.PI / 2); pa.enable(true); pa.place(15, 4, 25.6, -Math.PI / 2); pa.setMode('follow'); pa.closeUntil = 0; pa.pending = null; pa.searchCool = 1e9; P.reset(); P.idle(1);
    let rnd = 7; const rand = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
    const ds = []; const f0 = P.frame; P.frame = (k) => { f0(k); ds.push(P.dist()); };
    let t0 = G.t, legs = 0;
    while (G.t - t0 < 120) {
      const tx = 6 + rand() * 40, tz = 4 + rand() * 30, w = g.nearestWalkable(tx, tz, 2); if (!w) continue;
      const pth = g.findPath(G.player.pos.x, G.player.pos.z, (w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 30000); if (!pth || pth.length < 2) continue;
      // through doors on the way: open each one you come to, as you would
      for (const q of pth.slice(1)) { for (const d of f.doors) if (!d.isOpen && !d.lock && Math.hypot(d.mid.x - G.player.pos.x, d.mid.z - G.player.pos.z) < 2.5) d.open(G.player.pos.x, G.player.pos.z, 4); P.walkTo(q[0], q[1], 0.35, 15); }
      legs++;
    }
    P.frame = f0;
    ds.sort((a, b) => a - b);
    const q = (k) => ds[Math.floor(ds.length * k)] || 0, over = ds.filter((d) => d > 8).length / 30;
    const moans = said.filter((k) => /separated|reunion/.test(k));
    rows.push(`${legs} walks, ${(ds.length / 30).toFixed(0)} s: Clyde typically ${q(0.5).toFixed(1)} m from you, 90% of the time within ${q(0.9).toFixed(1)} m, furthest ${q(0.999).toFixed(1)} m, ${over.toFixed(1)} s over 8 m; said ${said.join(', ') || 'nothing'}`);
    if (q(0.9) > 6) fails.push(`fell behind: 90% within ${q(0.9).toFixed(1)} m`);
    if (over > 6) fails.push(`over 8 m behind for ${over.toFixed(1)} s`);
    if (moans.length) fails.push('he complained about being left: ' + moans.join(', '));
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('keeping up', r.fails);
}

// ---- 15. the service bay shuts only with both of you well inside; Clyde is never moved in after it ----
if (want(15)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner, Y = -4;
    G.world.floors.get(-1).unseal(); G.world.ext.way.set(1, false);
    // Clyde told to wait outside; you go in and well into the bay
    P.place(50.4, Y, 30.4, Math.PI / 2); pa.enable(true); pa.place(51, Y, 32, Math.PI / 2); pa.setMode('wait'); P.reset(); P.idle(0.5);
    for (const [x, z] of [[47.2, 31], [43, 31], [38, 30.6]]) P.walkTo(x, z, 0.4, 12);
    P.idle(3);
    const sealed1 = G.flag('sealed'), where1 = pa.zone ? pa.zone.kind : '-';
    rows.push(`Clyde waiting outside, you ${G.player.pos.x.toFixed(1)} m in: shut ${sealed1}; Clyde ${where1} (${P.pa()}); teleports ${P.watch.teleports}`);
    if (sealed1) fails.push('the entrance shut with Clyde still outside');
    if (where1 !== 'outside' || P.watch.teleports) fails.push('Clyde was moved inside');
    // now he's told to come: he walks in, and once he's well in, it shuts
    pa.setMode('follow'); P.reset();
    let t = 0; for (; t < 30 && !G.flag('sealed'); t += 1 / 30) P.frame({});
    rows.push(`told to come: shut after ${t.toFixed(1)} s with Clyde at ${P.pa()}; biggest step ${P.watch.maxJump.toFixed(2)} m, teleports ${P.watch.teleports}`);
    if (!G.flag('sealed')) fails.push('it never shut once he came in');
    else if (!(pa.zone && pa.zone.kind === 'floor' && pa.pos.x < 46)) fails.push('it shut before he was well inside');
    if (P.watch.teleports) fails.push('Clyde jumped');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('the way in', r.fails);
}

// ---- 16. something it saw that you've since picked up: it doesn't send you for it ----
if (want(16)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push(k); return s0(k, o); };
    // a pickup out in the open: one it can see from a step or two away
    let it = null, w = null;
    for (const q of G.interact.items) {
      if (!q.isPickup || (q.enabled && !q.enabled()) || q.level == null) continue;
      const ff = G.world.floors.get(q.level); if (!ff) continue;
      for (const [ox, oz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2.5, 0], [0, 2.5], [-2.5, 0], [0, -2.5]]) {
        const ww = ff.grid.nearestWalkable(q.pos.x + ox, q.pos.z + oz, 0.4); if (!ww) continue;
        const hx = (ww[0] + 0.5) * 0.2, hz = (ww[1] + 0.5) * 0.2;
        if (!ff.grid.losBlocked(hx, 1.6, hz, q.pos.x, q.pos.y + 0.05 - ff.y, q.pos.z)) { it = q; w = ww; break; }
      }
      if (it) break;
    }
    if (!it) return { rows, fails: ['no pickup in the open found'] };
    const L = it.level, f = G.world.floors.get(L);
    P.place((w[0] + 0.5) * 0.2, f.y, (w[1] + 0.5) * 0.2 + 0.8, 0); pa.enable(true); pa.place((w[0] + 0.5) * 0.2, f.y, (w[1] + 0.5) * 0.2, 0);
    pa.setMode('check'); pa.auto = false; pa.goal = { x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 }; pa.path = null; pa.at = false; pa.saw = null; pa.pointed = new Set(); said.length = 0;
    let t = 0, modes = new Set(); for (; t < 3 && pa.saw !== 'item'; t += 1 / 30) { P.frame({}); modes.add(pa.mode); }
    const h = pa.headPos(new G.THREE.Vector3());
    rows.push(`it saw the ${it.name || 'item'} on ${L}: ${pa.saw === 'item'} (modes ${[...modes]}, head ${h.x.toFixed(1)},${h.y.toFixed(1)},${h.z.toFixed(1)}, item ${it.pos.x.toFixed(1)},${it.pos.y.toFixed(1)},${it.pos.z.toFixed(1)}, lvl ${pa.level})`);
    if (pa.saw !== 'item') return { rows, fails: ['it never saw the item (test set-up)'] };
    G.interact.remove(it);
    for (t = 0; t < 12 && pa.mode === 'check'; t += 1 / 30) P.frame({});
    rows.push(`you took it before it said: it said ${said.join(', ') || 'nothing'}`);
    if (said.includes('item')) fails.push('it told you about an item already taken');
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('items already taken', r.fails);
}

// ---- 17. shut doors in its way: it stops, opens them and lets them swing, and never walks into one ----
if (want(17)) {
  const r = await ev(() => {
    const G = __G, P = __P, fails = [], rows = [], pa = G.partner;
    // plain unlocked hinged doors on the office floors, each with walkable floor both sides
    const picks = [];
    for (const L of [1, 2, 0]) { const f = G.world.floors.get(L); if (!f) continue; for (const d of f.doors) {
      if (d.lock || !d.monsterOk || d.w < 0.8 || d.kind === 'glass' || d.kind === 'fire') continue;
      const n = d.axis === 'x' ? [0, 1] : [1, 0], g = f.grid, ok = (q) => g.navOk(Math.floor(q[0] * 5), Math.floor(q[1] * 5));
      const A = [d.mid.x - n[0] * 2.4, d.mid.z - n[1] * 2.4], B = [d.mid.x + n[0] * 3.2, d.mid.z + n[1] * 3.2];
      if (ok(A) && ok(B)) picks.push({ d, f, n, A, B }); if (picks.length >= 6) break; } if (picks.length >= 6) break; }
    if (!picks.length) return { rows, fails: ['no doors found'] };
    let worst = 0, total = 0, stuck = 0;
    for (const { d, f, n, A, B } of picks) {
      // you're already through (it's shut behind you); it is told to come to you
      d.setAngle(0); d.target = 0;
      P.place(B[0], f.y, B[1], 0); pa.enable(true); pa.place(A[0], f.y, A[1], 0); pa.setMode('follow'); pa.closeUntil = G.t + 30; pa.searchCool = 1e9; pa.lockedDoors = new Set(); P.reset(); pa.told();
      let touch = 0, through = -1;
      for (let t = 0; t < 12; t += 1 / 30) {
        P.frame({});
        // touching the shut leaf: its middle within its own width of the hinge-to-tip line while the door is still shut
        const ax = d.hx, az = d.hz, vx = d.tip.x - ax, vz = d.tip.y - az, k = Math.max(0, Math.min(1, ((pa.pos.x - ax) * vx + (pa.pos.z - az) * vz) / (vx * vx + vz * vz)));
        const dl = Math.hypot(pa.pos.x - ax - vx * k, pa.pos.z - az - vz * k);
        // (pressing on: walking at it and getting nowhere, beside a door that's still shut)
        if (d.openAmt < 0.5 && dl < pa.r + 0.25 && (pa.blockT || 0) > 0) touch++;
        const past = (pa.pos.x - d.mid.x) * n[0] + (pa.pos.z - d.mid.z) * n[1];
        if (through < 0 && past > 0.6) through = t;
      }
      worst = Math.max(worst, touch); total += touch; if (through < 0) stuck++;
      rows.push(`door on ${f.level} at ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}: through after ${through < 0 ? 'never' : through.toFixed(1) + ' s'}, ${touch} frames against the shut door`);
    }
    if (worst > 3) fails.push(`walked into a shut door for ${worst} frames`);
    if (stuck) fails.push(`${stuck} doors it never got through`);
    return { rows, fails };
  });
  r.rows.forEach((s) => log('  ' + s)); verdict('shut doors in the way', r.fails);
}

// ---- 7. pictures ----
if (want(7)) {
  // its face, in your torchlight, in the lobby
  await ev(() => {
    const G = __G, P = __P, pa = G.partner;
    P.quiet();
    P.place(30.5, 0, 22, Math.PI); pa.enable(true); pa.place(30.5, 0, 19.6, 0); pa.setMode('wait');
    G.flashlight.toggle(true); P.idle(1.5);
    G.game.aim(pa.pos.x, 1.45, pa.pos.z);
  });
  await page.waitForTimeout(1500); await shot('partner-face');
  // a line on screen and the wheel
  await ev(() => { const pa = __G.partner; pa.say('early', { now: true }); for (let i = 0; i < 90; i++) __P.frame({}); });
  await page.waitForTimeout(800); await shot('partner-line');
  // the wheel stays up while Q is held
  await ev(() => { const G = __G, pa = G.partner; G.input.keys = { KeyR: true }; G.input.pressed = { KeyR: true }; G.game.sim(1 / 30); pa.wheelSel = 3; pa.markWheel(); });
  await page.waitForTimeout(500); await shot('partner-wheel');
  await ev(() => { __G.input.keys = {}; __G.partner.closeWheel(false); });
  // following you up the stairs, looking back down at it
  await ev(() => {
    const G = __G, P = __P, pa = G.partner;
    P.place(21.65, -4, 19.6, Math.PI); pa.place(21.65, -4, 20.6, Math.PI); pa.setMode('follow');
    for (const [x, z] of [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5]]) P.walkTo(x, z, 0.3, 12);
    P.walkTo(19.35, 16.6, 0.3, 6);
    for (let i = 0; i < 8; i++) P.frame({});
    G.game.aim(pa.pos.x, pa.pos.y + 1.3, pa.pos.z);
  });
  await page.waitForTimeout(1500); await shot('partner-stairs');
}
fs.writeFileSync('shots/partner.txt', out.join('\n') + '\n');
await close();
