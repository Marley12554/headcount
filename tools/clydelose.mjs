// Clyde keeps track of you when you step out of sight for a moment (playtests: on B1 you walked out of the stair
// door and a few steps along the corridor and he said "Where'd you go?"; on B2 "Hello?").
//   1, 2. B1: you and Clyde on the stair landing; you go out through the door and a few steps left (or right) and
//         stop. He comes out after you, ends up near you, and says nothing about having lost you
//   3. B2 the same
//   4, 5. B1 with the fire door swinging shut behind you, Clyde beside you or at the back of the landing
//   8. he went first down from the lobby and waits on the B1 landing; you come down and go straight out of the
//      B1 door: he comes after you, he doesn't wait there for you to come to him
//   9. Stay close: 'With you' only when he's with you, 'On my way' and the like otherwise
//   6, 7. he's making his own way to where you went out (as when he's fallen behind) and you walk on from there:
//         he follows you on, he doesn't stand where you were and call out
// usage: npm run dev && CHROME_PATH=... node tools/clydelose.mjs [only=1,2,3]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
let ev, close;
const setup = () => ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return s; };
  P.walkTo = (x, z, tol = 0.35, maxSec = 20) => { const p = G.player; let t = 0, best = 1e9, st = 0; while (t < maxSec) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < tol) return true; if (d < best - 0.02) { best = d; st = 0; } else st += 1 / 30; if (st > 3) return false; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); t += 1 / 30; } return false; };
  const pa = G.partner;
  P.said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { P.said.push(k); return s0(k, o); };
  P.pa = () => `${pa.pos.x.toFixed(2)},${pa.pos.y.toFixed(2)},${pa.pos.z.toFixed(2)} ${pa.zone ? pa.zone.kind : '-'} ${pa.mode}`;
});
const log = (s) => console.log(s);
let failed = 0;
const verdict = (name, r) => { r.rows.forEach((s) => log('  ' + s)); if (r.fails.length) failed++; log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}` + (r.fails.length ? '\n  - ' + r.fails.join('\n  - ') : '')); };
const walkOut = (L, side, shut = false, cx = 21.3, cz = 20.9, seek = false) => ev(([L, side, shut, cx, cz, seek]) => {
  const G = __G, P = __P, pa = G.partner, p = G.player, rows = [], fails = [], y = L * 4;
  pa.enable(true); pa.searchCool = 1e9; P.said.length = 0;
  // on the landing, Clyde a step behind you, the stair door shut
  G.game.tp(20.4, y, 20.6, Math.PI / 2, 0); pa.place(cx, y, cz, Math.PI / 2); pa.setMode('follow'); P.idle(1.5);
  const sd = G.world.stair.door(L);
  if (!P.walkTo(19.3, 20.6)) fails.push('you got stuck on the landing');
  sd.open(19.3, 20.6, 1, false); P.idle(0.8);
  if (!P.walkTo(16.6, 20.6)) fails.push('you got stuck in the doorway');
  // left behind: he sets off for where you are now (as when he's fallen back), and you walk on
  if (seek) pa.startSeek({ level: L, x: p.pos.x, z: p.pos.z }, null);
  // (right on B1 there's a wall and a fire shutter a step on: round to the left along it)
  const way = side < 0 && L === -1 ? [[15.6, 19.5], [12.6, 19.5]] : [[15.6, 20.6 + side * 2.6], [15.4, 20.6 + side * 4.5]];
  if (!way.every(([x, z]) => P.walkTo(x, z))) fails.push('you got stuck in the corridor');
  // the fire door swings shut behind you
  if (shut) sd.close(1, false);
  // you stop and wait a while, out of sight of the landing
  let lostT = null;
  const t = P.idle(20, () => { if (lostT === null && P.said.includes('separated')) lostT = 1; return false; });
  const d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
  rows.push(`you at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}; 20 s on Clyde is ${d.toFixed(1)} m from you (${P.pa()}); said ${P.said.join(', ') || 'nothing'}; door ${sd.isOpen ? 'open' : 'shut'}`);
  if (P.said.includes('separated')) fails.push('he said he\'d lost you');
  if (!pa.zone || pa.zone.kind !== 'floor' || d > 5) fails.push('he didn\'t come out after you');
  return { rows, fails };
}, [L, side, shut, cx, cz, seek]);
// 8: he went first down the stairs from the lobby and waits on the B1 landing; you come down and go straight out
// of the B1 door and along the corridor: he comes out after you
const leadThenOut = () => ev(() => {
  const G = __G, P = __P, pa = G.partner, p = G.player, rows = [], fails = [];
  pa.enable(true); pa.searchCool = 1e9; P.said.length = 0;
  G.game.tp(19.9, 0, 20.6, 0, -0.6); pa.place(20.6, 0, 20.9, 0); pa.setMode('follow'); P.idle(0.5);
  p.pitch = -0.6; p.fwd.set(0, -0.56, -0.83); pa.command('lead');
  P.idle(12);
  rows.push(`he went first: ${P.pa()}`);
  for (const [x, z] of [[19.35, 19.4], [19.35, 18], [19.35, 14.6], [21.65, 14.6], [21.65, 18.4]]) if (!P.walkTo(x, z)) { fails.push('you got stuck on the stairs'); break; }
  // off the flight and straight across to the B1 door, not up to him
  if (!P.walkTo(20.0, 20.3)) fails.push('you got stuck on the landing');
  const sd = G.world.stair.door(-1); sd.open(19.3, 20.6, 1, false); P.idle(0.6);
  if (!P.walkTo(16.6, 20.6) || !P.walkTo(15.6, 22.6) || !P.walkTo(15.4, 24.4)) fails.push('you got stuck going out');
  P.said.length = 0;
  P.idle(20);
  const d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
  rows.push(`20 s after you went out: Clyde ${d.toFixed(1)} m from you (${P.pa()}); said ${P.said.join(', ') || 'nothing'}`);
  if (P.said.includes('separated')) fails.push('he said he\'d lost you');
  if (!pa.zone || pa.zone.kind !== 'floor' || d > 5) fails.push('he stayed on the stairs');
  return { rows, fails };
});
if (want(8)) { ({ ev, close } = await open({ w: 640, h: 360 })); await setup(); verdict('he went first, you went out on B1', await leadThenOut()); await close(); }
// 9: Stay close: "With you" only when he is with you; across the lobby or on another floor, he says he's coming
const stayClose = () => ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  pa.enable(true); pa.searchCool = 1e9;
  const said = () => { const k = P.said[P.said.length - 1]; P.said.length = 0; return k; };
  for (const [name, px, py, pz, cx, cy, cz, want] of [['beside you', 30, 0, 4, 31.5, 0, 4.5, 'follow'], ['across the lobby', 6, 0, 4, 40, 0, 6, 'followFar'], ['a floor down', 30, 0, 4, 20, -4, 20.6, 'followFar']]) {
    G.game.tp(px, py, pz, 0, 0); pa.place(cx, cy, cz, 0); pa.setMode('wait'); P.idle(0.3); P.said.length = 0;
    pa.command('follow'); const k = said();
    rows.push(`${name}: Stay close -> ${k}`);
    if (k !== want) fails.push(`${name}: said ${k}, wanted ${want}`);
  }
  return { rows, fails };
});
if (want(9)) { ({ ev, close } = await open({ w: 640, h: 360 })); await setup(); verdict('Stay close says where he is', await stayClose()); await close(); }
for (const [k, name, L, side, shut, cx, cz, seek] of [[1, 'B1, out of the stair door and left', -1, 1], [2, 'B1, out of the stair door and right', -1, -1], [3, 'floor 3, out of the stair door and left', 2, 1],
  [4, 'B1, out and left, the door swinging shut behind you', -1, 1, true], [5, 'B1, the door shut behind you, Clyde at the back of the landing', -1, 1, true, 21.7, 19.2],
  [6, 'B1, Clyde making his way to where you went out, you walk on', -1, 1, true, 21.7, 19.2, true], [7, 'floor 3 the same', 2, 1, true, 21.7, 19.2, true]]) {
  if (!want(k)) continue;
  ({ ev, close } = await open({ w: 640, h: 360 })); await setup();
  verdict(name, await walkOut(L, side, shut, cx, cz, seek));
  await close();
}
log(failed ? `${failed} FAILED` : 'all ok');
process.exit(failed ? 1 : 0);
