// The player's heart and tunnel vision: the danger value that drives them, through a real scene (the monster
// sees you, comes on, charges; you get away; it calms down), and the extremes (caught; calm, far off).
//   node tools/heart.mjs
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const seed = Number((process.argv.find((a) => a.startsWith('seed=')) || 'seed=1').slice(5));
const { ev, close } = await open({ w: 960, h: 540 });
await ev((seed) => {
  const G = __G;
  // the same run every time for a seed: what it decides to do on seeing you is partly chance
  let a = seed * 1009 + 7; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.director.cool = 1e9;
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
}, seed);

let bad = 0;
const verdict = (name, fails) => { console.log(`== ${name}: ${fails.length ? 'FAIL' : 'ok'}`); for (const f of fails) console.log('  - ' + f); if (fails.length) bad++; };
const show = (rows) => rows.forEach((x) => console.log('  ' + x));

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

// ---- 1. a whole scene: calm, it sees you down a corridor, comes for you, you get away through a door, it calms ----
await sec(1, 'danger through a chase', `
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  G.checkpoint = { L: 0, x: 20.6, y: 0, z: 20.1, yaw: Math.PI / 2 };
  const H = G.heart; H.reset();
  const ln = lane(1, 16); const px = ln.x, pz = ln.z; P.place(px, 4, pz, Math.atan2(ln.dx, ln.dz) + Math.PI); G.flashlight.on = true;
  // it starts far away on another floor: calm
  P.put(-1, ...W(-1, 30, 12), 'roam'); B.pd.pause = 99;
  const log = [], at = (t, tag) => { const i = H.info(); log.push(t.toFixed(1) + 's ' + tag + ' plan=' + B.plan + ' d=' + i.danger.toFixed(2) + ' want=' + i.want.toFixed(2) + ' bpm=' + i.bpm + ' tunnel=' + G.renderer.uniforms.tunnel.value.toFixed(2) + (i.why ? ' (' + i.why + ')' : '')); };
  let calmMax = 0;
  P.run(4, {}, (t) => { calmMax = Math.max(calmMax, H.danger); });
  at(4, 'calm');
  // now it's at the far end of your corridor, facing you, and you face it with your light on
  const mx = px + ln.dx * 15, mz = pz + ln.dz * 15; P.put(1, mx, mz, 'roam'); mo.yaw = Math.atan2(px - mx, pz - mz);
  G.player.yaw = Math.atan2(-(mx - px), -(mz - pz));
  let firstAware = null, peak = 0, peakT = 0, caught = false;
  P.run(6, {}, (t) => { if (firstAware === null && H.danger > 0.3) firstAware = t; peak = Math.max(peak, H.danger); if (Math.abs(t - Math.round(t)) < 0.02) at(4 + t, 'seen'); if (mo.state === 'kill') { caught = true; return true; } });
  rows.push('danger rose past 0.3 ' + (firstAware === null ? 'never' : firstAware.toFixed(2) + ' s') + ' after it was put in view; peak ' + peak.toFixed(2));
  // then it comes for you
  if (!caught) { B.believe({ who: 'player', where: 'floor', level: 1, x: px, y: 4, z: pz, kind: 'seen', vx: 0, vz: 0 }); B.setPlan('hunt', 'test: go', { force: true }); }
  let huntMax = 0, near = 1e9;
  // (how far off it starts is up to it, so this is until it's nearly on you, not for a set time)
  P.run(12, {}, (t) => { huntMax = Math.max(huntMax, H.danger); near = Math.min(near, mo.level === 1 ? Math.hypot(mo.pos.x - G.player.pos.x, mo.pos.z - G.player.pos.z) : 1e9); if (Math.abs(t - Math.round(t)) < 0.02) at(10 + t, 'hunt'); if (mo.state === 'kill') { caught = true; return true; } if (near < 3.5) return true; });
  if (near > 4 && !caught) fails.push('its charge never reached you (' + near.toFixed(1) + ' m)');
  rows.push('charging: came within ' + near.toFixed(1) + ' m, danger up to ' + huntMax.toFixed(2) + ', heart ' + H.info().bpm + ' bpm');
  // and you get away: it is gone (put on a far floor, as if you shut a door on it and it lost you)
  P.put(-1, ...W(-1, 30, 12), 'roam'); B.pd.pause = 99; B.k.belief = null; G.player.fear = 0;
  const d0 = H.danger; let d5 = null, d15 = null;
  P.run(20, {}, (t) => { if (d5 === null && t >= 5) d5 = H.danger; if (d15 === null && t >= 15) d15 = H.danger; if (Math.abs(t % 2) < 0.02) at(13 + t, 'lost'); });
  rows.push('after losing it: ' + d0.toFixed(2) + ' -> ' + (d5 ?? 0).toFixed(2) + ' at 5 s -> ' + (d15 ?? 0).toFixed(2) + ' at 15 s -> ' + H.danger.toFixed(2) + ' at 20 s');
  rows.push(...log);
  if (calmMax > 0.05) fails.push('not calm with it far away (' + calmMax.toFixed(2) + ')');
  if (!(peak > 0.45)) fails.push('seeing it did not raise the danger (' + peak.toFixed(2) + ')');
  if (firstAware !== null && firstAware > 1.5) fails.push('slow to rise (' + firstAware.toFixed(2) + ' s)');
  if (!caught && huntMax < 0.85) fails.push('its charge did not bring the danger near the top (' + huntMax.toFixed(2) + ')');
  if (d5 !== null && d5 < 0.2) fails.push('fell too fast after you lost it (' + d5.toFixed(2) + ' at 5 s)');
  if (H.danger > 0.15) fails.push('still not calm 20 s after (' + H.danger.toFixed(2) + ')');
  return { rows, fails };
`);

// ---- 2. caught: full danger; back at the side door: calm again ----
await sec(2, 'catch and respawn', `
  G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0);
  G.checkpoint = { L: 0, x: 20.6, y: 0, z: 20.1, yaw: Math.PI / 2 };
  const H = G.heart; H.reset();
  const [px, pz] = W(0, 12, 20.7); P.place(px, 0, pz, 0); G.flashlight.on = true;
  const [mx, mz] = W(0, 13.5, 20.7); P.put(0, mx, mz, 'hunt'); mo.yaw = Math.atan2(px - mx, pz - mz);
  let inKill = 0, back = null;
  for (let t = 0; t < 40; t += 1 / 30) {
    P.frame({});
    if (mo.state === 'kill') inKill = Math.max(inKill, H.danger);
    if (G.state === 'play' && inKill && mo.state !== 'kill' && mo.state !== 'carry') { back = H.danger; break; }
  }
  rows.push('during the catch: ' + inKill.toFixed(2) + '; back at the side door: ' + (back === null ? '-' : back.toFixed(2)));
  if (inKill < 0.9) fails.push('the catch did not take it to the top');
  if (back === null || back > 0.1) fails.push('not calm after coming back');
  return { rows, fails };
`);
await close();
process.exit(bad ? 1 : 0);
