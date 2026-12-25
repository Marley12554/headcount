// Clyde left outside, the way it happened in a playtest: you went in through the side door, he ended up in the
// narrow walk between the tower and the garage ramp wall, pressing at the windows towards you, and an order
// given right next to him out there got "Get me on the same floor first."
//   1. stuck in the walk: you're inside; he finds his own way round to the side door and in, on foot
//   2. off your line outside: from the far end of the plaza, behind the fountain, he walks round to the door and in
//   3. an order outside: you're beside him out there; Search somewhere out there is done, not refused, and Stay close
//      brings him off the wall to you
//   4. your walk: you go up the walk to its end and back out and in through the side door; he follows you in
//   5. you go round and round the thin things out there (lights, flagpoles, the car, a fence end), double back and leave
// usage: npm run dev && CHROME_PATH=... node tools/clydeoutside.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 640, h: 360 });
await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
  P.place = (x, y, z, yaw = 0) => { G.game.tp(x, y, z, yaw, 0); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  P.W = { teleports: 0 };
  P.frame = (keys = {}) => {
    const pa = G.partner, x0 = pa.pos.x, z0 = pa.pos.z;
    G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {};
    if (Math.hypot(pa.pos.x - x0, pa.pos.z - z0) > 0.6) P.W.teleports++;
  };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return s; };
  P.walkTo = (x, z, tol = 0.4, maxSec = 30) => {
    const p = G.player; let t = 0, best = 1e9, st = 0;
    while (t < maxSec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < tol) return true;
      if (d < best - 0.02) { best = d; st = 0; } else st += 1 / 30;
      if (st > 3) return false;
      p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); t += 1 / 30;
    }
    return false;
  };
  P.pa = () => { const a = G.partner; return `${a.pos.x.toFixed(2)},${a.pos.z.toFixed(2)} ${a.zone ? a.zone.kind : '-'} ${a.mode}`; };
  P.said = []; const pa = G.partner, s0 = pa.say.bind(pa); pa.say = (k, o) => { P.said.push(k); return s0(k, o); };
  P.inside = () => { const a = G.partner; return a.zone && a.zone.kind === 'floor' && a.zone.level === 0; };
  P.reset = () => { P.quiet(); pa.enable(true); pa.searchCool = 1e9; P.said.length = 0; P.W.teleports = 0; };
});
const log = (s) => console.log(s);
let failed = 0;
const verdict = (name, r) => { r.rows.forEach((s) => log('  ' + s)); if (r.fails.length) failed++; log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}` + (r.fails.length ? '\n  - ' + r.fails.join('\n  - ') : '')); };

if (want(1)) verdict('stuck in the walk', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  // you're in the lobby by the windows, just inside from the walk; his trail runs through the wall to you
  P.place(45.2, 0, 18, -Math.PI / 2);
  pa.place(48.25, -0.15, 22, Math.PI / 2); pa.setMode('follow');
  const c0 = pa.cum; pa.cum += 8;
  pa.crumbs = [{ x: 48.25, y: -0.15, z: 22, kind: 'outside', cum: c0 }, { x: 46.5, y: 0, z: 20, kind: 'floor', cum: c0 + 4 }, { x: 45.4, y: 0, z: 18.2, kind: 'floor', cum: c0 + 8 }];
  pa.ci = 1;
  const t = P.idle(45, () => P.inside() && Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z) < 4);
  rows.push(`after ${t.toFixed(1)} s: Clyde ${P.pa()}, ${P.W.teleports} jumps`);
  if (!P.inside()) fails.push('he was still outside after 45 s');
  if (P.W.teleports) fails.push('he jumped instead of walking');
  return { rows, fails };
}));

if (want(2)) verdict('round to the door from the plaza', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(42, 0, 8.5, -Math.PI / 2);
  pa.place(8, -0.15, -10, 0); pa.setMode('follow');
  const c0 = pa.cum; pa.cum += 44;
  pa.crumbs = [{ x: 8, y: -0.15, z: -10, kind: 'outside', cum: c0 }, { x: 44, y: 0, z: 8.5, kind: 'floor', cum: c0 + 40 }, { x: 42, y: 0, z: 8.5, kind: 'floor', cum: c0 + 44 }];
  pa.ci = 1;
  const t = P.idle(60, () => P.inside());
  rows.push(`after ${t.toFixed(1)} s: Clyde ${P.pa()}, ${P.W.teleports} jumps`);
  if (!P.inside()) fails.push('he was still outside after 60 s');
  if (P.W.teleports) fails.push('he jumped instead of walking');
  return { rows, fails };
}));

if (want(3)) verdict('an order outside', await ev(() => {
  const G = __G, P = __P, pa = G.partner, T = G.THREE, rows = [], fails = [];
  P.reset();
  // you're beside him in the walk, he's at the windows with a stale trail through the wall
  P.place(48.3, -0.15, 20.5, Math.PI);
  pa.place(47.95, -0.15, 22, Math.PI / 2); pa.setMode('follow');
  const c0 = pa.cum; pa.cum += 6;
  pa.crumbs = [{ x: 47.95, y: -0.15, z: 22, kind: 'outside', cum: c0 }, { x: 45.4, y: 0, z: 22, kind: 'floor', cum: c0 + 3 }, { x: 48.3, y: -0.15, z: 20.5, kind: 'outside', cum: c0 + 6, jump: true }]; pa.ci = 1;
  P.idle(2);
  // Search, aimed down the walk the way back out
  const e = new T.Vector3(48.2, 1.5, 20.5), tgt = new T.Vector3(48.2, 0, 11.5), f = tgt.clone().sub(e).normalize();
  G.player.yaw = Math.atan2(-f.x, -f.z);
  pa.qAim = { e, f, level: 0 }; P.said.length = 0; pa.command('search');
  const x0 = pa.pos.x, z0 = pa.pos.z; let moved = 0;
  P.idle(12, () => { moved = Math.max(moved, Math.hypot(pa.pos.x - x0, pa.pos.z - z0)); });
  rows.push(`Search: said ${P.said.join(', ') || 'nothing'}; moved ${moved.toFixed(1)} m; now ${P.pa()}`);
  if (P.said.includes('checkFar')) fails.push('he refused: "same floor first"');
  if (moved < 3) fails.push(`he only moved ${moved.toFixed(1)} m`);
  // Stay close from beside him
  P.walkTo(48.3, 14); P.said.length = 0; pa.command('follow'); P.idle(10);
  const d = Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z);
  rows.push(`Stay close: ${d.toFixed(1)} m from you, ${P.pa()}`);
  if (d > 3.5) fails.push(`Stay close left him ${d.toFixed(1)} m away`);
  if (d < 0.45) fails.push(`he ended up standing in you (${d.toFixed(1)} m)`);
  return { rows, fails };
}));

if (want(4)) verdict('up the walk and in', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(50, -0.15, 4, Math.PI); pa.place(50.5, -0.15, 2.5, Math.PI); pa.setMode('follow'); P.idle(1);
  const legs = [[48.3, 12.5], [48.3, 26.5], [48.3, 12.5], [49.4, 8.5], [46.4, 8.5], [42, 8.5]];
  for (const [x, z] of legs) if (!P.walkTo(x, z)) { fails.push(`you got stuck going to ${x},${z}`); break; }
  const t = P.idle(25, () => P.inside() && pa.pos.x < 46);
  rows.push(`${t.toFixed(1)} s after you were in: Clyde ${P.pa()}, ${P.W.teleports} jumps`);
  if (!P.inside()) fails.push('he was left outside');
  return { rows, fails };
}));

log(failed ? `${failed} FAILED` : 'all ok');
if (want(5)) verdict('loops round thin things', await ev(() => {
  const G = __G, P = __P, pa = G.partner, p = G.player, ext = G.world.ext, rows = [], fails = [];
  let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // you go round and round something thin, double back, run or walk, tell him to stay close now and then, and leave
  const spots = [['light by the booth', 16.6, -38.5], ['light by the car', 31.4, -33], ['light on the verge', 33, -16.6], ['flagpoles', 30, -13], ['car', 25.8, -42.2], ['booth', 16.6, -44], ['fence end', 13.9, -31], ['garden bed edge', 23, -15.4]];
  for (const [name, x, z] of spots) for (const run of [false, true]) {
    P.reset(); const s = x > 31 && z < -30 ? -1 : 1; /* (the fence is right behind that one) */ P.place(x + 3.2 * s, ext.ground(x + 3.2 * s, z + 1) + 0.05, z + 1); pa.place(x + 3.5 * s, ext.ground(x + 3.5 * s, z + 3), z + 3, 0); pa.setMode('follow');
    const go = (tx, tz, sec) => { let t = 0; while (t < sec) { const dx = tx - p.pos.x, dz = tz - p.pos.z; if (Math.hypot(dx, dz) < 0.5) return; p.yaw = Math.atan2(-dx, -dz); P.frame(run ? { KeyW: true, ShiftLeft: true } : { KeyW: true }); t += 1 / 30; note(); } };
    let away = 0, worst = 0, T = 0; const ring = [];
    const note = () => { T++; const d = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z);
      ring.push([pa.pos.x, pa.pos.z]); if (ring.length > 120) ring.shift();
      const still = ring.length === 120 && ring.every((q) => Math.hypot(q[0] - pa.pos.x, q[1] - pa.pos.z) < 2);
      away = d > 6 && still ? away + 1 / 30 : 0; worst = Math.max(worst, away); };
    for (let k = 0; k < 22; k++) { const a = k * 0.9 * (k > 11 ? -1 : 1), r = 1.2 + R() * 2.2; go(x + Math.cos(a) * r, z + Math.sin(a) * r, 2.5); if (k % 7 === 6) { pa.setMode('follow'); for (let i = 0; i < 40; i++) { P.frame({}); note(); } } }
    pa.setMode('follow'); // Stay close, right before you go
    go(24, -30, 12); go(40, -23, 12); go(52, -4, 14);
    let t = 0; for (; t < 14; t += 1 / 30) { P.frame({}); note(); if (Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) < 3.2) break; }
    const d = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z);
    rows.push(`${name}, ${run ? 'running' : 'walking'}: with you ${t.toFixed(1)} s after you stop, ${d.toFixed(1)} m; longest hanging back ${worst.toFixed(1)} s`);
    if (d > 3.3) fails.push(`${name} ${run ? 'running' : 'walking'}: never came, ${d.toFixed(1)} m off at ${P.pa()}`);
    if (worst > 2) fails.push(`${name} ${run ? 'running' : 'walking'}: went nowhere for ${worst.toFixed(1)} s while you were away`);
    if (P.W.teleports) fails.push(name + ': he jumped');
  }
  return { rows, fails };
}));
await close();
process.exit(failed ? 1 : 0);
