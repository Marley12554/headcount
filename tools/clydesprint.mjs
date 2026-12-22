// You sprint in and Clyde has to keep up (a playtest: sprinting from outside round to the side door and in past the
// turnstiles, he was left outside, moving back and forth behind the glass)
//   1. from the plaza, sprinting round to the side door, in, and on west through a turnstile: he's in with you
//   2. the same with him starting further back, by the fountain
//   3. sprinting the whole way from the car, past the front doors, round and in
//   4. sprinting from the car across the plaza straight to the side door and in
//   5, 6. you well ahead of him when you sprint in, him a long way back across the plaza
//   7. you ran round the plaza first, then in: he doesn't walk the whole of your loop again before coming in
// usage: npm run dev && CHROME_PATH=... node tools/clydesprint.mjs [only=1,2]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
let ev, close;
const setup = () => ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
  P.trace = [];
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; G.player.stamina = 1; G.player.exhausted = false;
    const a = G.partner; if ((P.f = (P.f || 0) + 1) % 15 === 0) P.trace.push(`${a.pos.x.toFixed(1)},${a.pos.z.toFixed(1)} ${a.zone ? a.zone.kind[0] : '-'} ${a.mode}${a.goalName ? '/' + a.goalName : ''} ci${a.ci}/${a.crumbs.length}`); };
  P.run = (x, z, maxSec = 30) => {
    const p = G.player; let t = 0, best = 1e9, st = 0;
    while (t < maxSec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.45) return true;
      if (d < best - 0.02) { best = d; st = 0; } else st += 1 / 30;
      if (st > 3) return false;
      p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true, ShiftLeft: true }); t += 1 / 30;
    }
    return false;
  };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return s; };
});
const log = (s) => console.log(s);
let failed = 0;
const verdict = (name, r) => { r.rows.forEach((s) => log('  ' + s)); if (r.fails.length) failed++; log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}` + (r.fails.length ? '\n  - ' + r.fails.join('\n  - ') : '')); };
const leg = (start, from = [24, -2.5], via = []) => ev(([start, from, via]) => {
  const G = __G, P = __P, pa = G.partner, p = G.player, rows = [], fails = [];
  P.quiet(); pa.enable(true); pa.searchCool = 1e9; P.trace.length = 0;
  G.game.tp(from[0], -0.15, from[1], Math.PI, 0); pa.place(start[0], -0.15, start[1], Math.PI); pa.setMode('follow'); P.idle(1);
  for (const [x, z] of [...via, ...(via.length > 4 ? [] : [[39.5, -1.6]]), [50, 2], [49.6, 8.5], [48.6, 8.5], [46.4, 8.5], [42, 9.0], [33, 10.4], [26, 10.4], [20, 10.0]]) if (!P.run(x, z)) { fails.push(`you got stuck going to ${x},${z} at ${p.pos.x.toFixed(2)},${p.pos.z.toFixed(2)}; Clyde ${pa.pos.x.toFixed(2)},${pa.pos.z.toFixed(2)}`); break; }
  const t = P.idle(25, () => pa.zone && pa.zone.kind === 'floor' && pa.pos.x < 29 && Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 5);
  if (t > 15) fails.push(`he took ${t.toFixed(0)} s after you stopped to reach you`);
  rows.push(`${t.toFixed(1)} s after you stopped: Clyde at ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} in ${pa.zone ? pa.zone.kind : '-'} (${pa.mode}); sealed ${!!G.flag('sealed')}`);
  if (!pa.zone || pa.zone.kind !== 'floor') { fails.push('he was left outside'); rows.push('trace: ' + P.trace.slice(-40).join(' | ')); }
  else if (pa.pos.x > 29) fails.push('he never came through the gates');
  return { rows, fails };
}, [start, from, via]);
// each in a fresh game (the building shuts behind you once you're both in, and stays shut)
for (const [k, name, start, from, via] of [[1, 'sprinting in, Clyde beside you', [25.5, -3.5]], [2, 'sprinting in, Clyde back by the fountain', [14, -9.5]],
  [3, 'sprinting all the way from the car', [26.5, -40.5], [27.5, -41.3], [[27.5, -31], [27.5, -22], [27.5, -16], [24, -2.5]]],
  [5, 'you well ahead, Clyde far back across the plaza', [1.5, -12], [40, -2.5], [[44, -1.5]]],
  [6, 'you well ahead, Clyde round the far side of the fountain', [8, -12.5], [44, -1.5], [[46, -1.2]]],
  [7, 'you ran round the plaza first, then sprinted in', [12, -3], [14, -3], [[17, -13.2], [7, -13.2], [7, -3], [16, -2], [24, -15.5], [36, -15.5], [36, -5], [33, -3]]],
  [4, 'sprinting from the car straight to the side door', [26.5, -40.5], [27.5, -41.3], [[27.5, -22], [34, -15.5], [47, -15], [49, -6], [50, -1]]]]) {
  if (!want(k)) continue;
  ({ ev, close } = await open({ w: 640, h: 360 })); await setup();
  verdict(name, await leg(start, from, via));
  await close();
}
log(failed ? `${failed} FAILED` : 'all ok');
process.exit(failed ? 1 : 0);
