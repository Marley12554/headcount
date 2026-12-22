// Clyde left outside, the way it happened in a playtest: you went in through the side door, he ended up in the
// narrow walk between the tower and the garage ramp wall, pressing at the windows towards you, and an order
// given right next to him out there got "Get me on the same floor first."
//   1. stuck in the walk: you're inside; he finds his own way round to the side door and in, on foot
//   2. off your line outside: from the far end of the plaza, behind the fountain, he walks round to the door and in
//   3. an order outside: you're beside him out there; Search somewhere out there is done, not refused, and Stay close
//      brings him off the wall to you
//   4. your walk: you go up the walk to its end and back out and in through the side door; he follows you in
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
await close();
process.exit(failed ? 1 : 0);
