// You go first on the stairs (a playtest: looking down the stairs, Go first, and he didn't go).
//   1. on a landing, looking down: he takes the flight down to the next landing first, waits there for you, then
//      takes the next one when you've caught up
//   2. just through the stair door, looking down, him still in the corridor: he comes through and goes down first
//   3. looking up from a landing: he goes up first
//   4. on the B1 landing facing the B1 door (a playtest: he said "Fine, down" and took the flight): through the door
//      and into B1, where he waits for you and then goes on ahead
//   5. the same landing, looking down the flight instead: down it
// usage: npm run dev && CHROME_PATH=... node tools/clydestairs.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 640, h: 360 });
await ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); // (the lobby's stair door, the one floor you can always use) G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
  P.place = (x, y, z, yaw = 0, pitch = 0) => { G.game.tp(x, y, z, yaw, pitch); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return s; };
  P.walkTo = (x, z, tol = 0.35, maxSec = 20) => {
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
  const pa = G.partner;
  P.said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { P.said.push(k); return s0(k, o); };
  P.pa = () => `${pa.pos.x.toFixed(2)},${pa.pos.y.toFixed(2)},${pa.pos.z.toFixed(2)} ${pa.zone ? pa.zone.kind : '-'} ${pa.mode}`;
  P.onLanding = (L) => pa.zone && pa.zone.kind === 'stair' && Math.abs(pa.pos.y - L * 4) < 0.4 && Math.hypot(pa.pos.x - 19.6, pa.pos.z - 20.6) < 1.6;
  P.reset = () => { P.quiet(); pa.enable(true); pa.searchCool = 1e9; P.said.length = 0; };
  // you, down one flight: across the landing, down to the half landing, round and down to the next landing
  P.downFlight = () => { for (const [x, z] of [[19.35, 19.4], [19.35, 18], [19.35, 14.6], [21.65, 14.6], [21.65, 19.2], [20.6, 20.4]]) if (!P.walkTo(x, z)) return false; return true; };
});
const log = (s) => console.log(s);
let failed = 0;
const verdict = (name, r) => { r.rows.forEach((s) => log('  ' + s)); if (r.fails.length) failed++; log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}` + (r.fails.length ? '\n  - ' + r.fails.join('\n  - ') : '')); };

if (want(1)) verdict('on a landing, looking down', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(19.9, 0, 20.6, 0, -0.6); pa.place(20.6, 0, 20.9, 0); pa.setMode('follow'); P.idle(0.5);
  G.player.pitch = -0.6; G.player.fwd.set(0, -0.56, -0.83);
  P.said.length = 0; pa.command('lead');
  rows.push(`said: ${P.said.join(', ')}`);
  if (P.said.includes('checkFar')) fails.push('he refused: "same floor first"');
  const t = P.idle(25, () => P.onLanding(-1));
  rows.push(`${t.toFixed(1)} s: ${P.pa()}`);
  if (!P.onLanding(-1)) fails.push('he never got down to the landing below');
  P.idle(4);
  rows.push(`4 s on, you still up top: ${P.pa()}`);
  if (!P.onLanding(-1)) fails.push('he didn\'t wait for you on the landing below');
  if (!P.downFlight()) fails.push('you got stuck on the stairs');
  const t2 = P.idle(25, () => P.onLanding(-2));
  rows.push(`you caught up; ${t2.toFixed(1)} s later: ${P.pa()}`);
  if (!P.onLanding(-2)) fails.push('he didn\'t go on to the next landing once you caught up');
  return { rows, fails };
}));

if (want(2)) verdict('just through the stair door', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  // you've just come through the stair door onto the landing; Clyde is behind you in the corridor
  P.place(15.6, 0, 20.6, -Math.PI / 2); pa.place(14.2, 0, 20.4, -Math.PI / 2); pa.setMode('follow'); P.idle(0.5);
  P.walkTo(17.3, 20.6); G.world.stair.door(0).open(17.3, 20.6, 1, false); P.idle(1.2);
  if (!P.walkTo(19.5, 20.7)) fails.push('you got stuck at the stair door');
  G.player.yaw = 0; G.player.pitch = -0.5; G.player.fwd.set(0, -0.48, -0.88);
  P.said.length = 0; pa.command('lead');
  rows.push(`you at ${G.player.pos.x.toFixed(1)},${G.player.pos.z.toFixed(1)} in ${G.player.zone.kind}; said: ${P.said.join(', ')}`);
  const t = P.idle(30, () => P.onLanding(-1));
  rows.push(`${t.toFixed(1)} s: ${P.pa()}`);
  if (!P.onLanding(-1)) fails.push('he never went down to the landing below');
  return { rows, fails };
}));

if (want(3)) verdict('on a landing, looking up', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(19.9, 0, 20.6, 0, 0.5); pa.place(20.6, 0, 20.9, 0); pa.setMode('follow'); P.idle(0.5);
  G.player.pitch = 0.5; G.player.fwd.set(0, 0.48, -0.88);
  P.said.length = 0; pa.command('lead');
  const t = P.idle(25, () => P.onLanding(1));
  rows.push(`said ${P.said.join(', ')}; ${t.toFixed(1)} s: ${P.pa()}`);
  if (!P.onLanding(1)) fails.push('he never got up to the landing above');
  return { rows, fails };
}));

if (want(4)) verdict('B1 landing, facing the door', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(20.2, -4, 20.7, Math.PI / 2, -0.15); pa.place(20.9, -4, 19.9, Math.PI / 2); pa.setMode('follow'); P.idle(0.5);
  G.player.yaw = Math.PI / 2; G.player.pitch = -0.15; G.player.fwd.set(-0.99, -0.15, 0);
  P.said.length = 0; pa.command('lead');
  let lowest = 1e9;
  const t = P.idle(25, () => { lowest = Math.min(lowest, pa.pos.y); return pa.zone && pa.zone.kind === 'floor' && pa.zone.level === -1 && pa.pos.x < 15.5; });
  rows.push(`said ${P.said.join(', ')}; ${t.toFixed(1)} s: ${P.pa()}; lowest he went ${lowest.toFixed(1)}`);
  if (!(pa.zone && pa.zone.kind === 'floor' && pa.zone.level === -1)) fails.push('he didn\'t go through the B1 door');
  if (lowest < -4.8) fails.push('he went down the stairs');
  // you come in after him: he goes on ahead on the floor
  if (!P.walkTo(17.2, 20.6) || !P.walkTo(15.2, 20.4)) fails.push('you couldn\'t follow him in');
  P.idle(3);
  rows.push(`you in: ${P.pa()}`);
  if (pa.mode !== 'lead') fails.push(`once you were in he was in ${pa.mode}, not going first`);
  return { rows, fails };
}));

if (want(5)) verdict('B1 landing, looking down the flight', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  P.place(19.9, -4, 20.6, 0, -0.6); pa.place(20.6, -4, 20.9, 0); pa.setMode('follow'); P.idle(0.5);
  G.player.pitch = -0.6; G.player.fwd.set(0, -0.56, -0.83);
  P.said.length = 0; pa.command('lead');
  const t = P.idle(25, () => P.onLanding(-2));
  rows.push(`said ${P.said.join(', ')}; ${t.toFixed(1)} s: ${P.pa()}`);
  if (!P.onLanding(-2)) fails.push('he didn\'t go down the flight');
  return { rows, fails };
}));

log(failed ? `${failed} FAILED` : 'all ok');
await close();
process.exit(failed ? 1 : 0);
