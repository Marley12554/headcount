// With the thing right there, Clyde acts like it (playtests: "Wait. This is where it found us." with it in plain
// view; small talk with it in sight; after you pinned it as danger and backed off, he walked past you towards it)
//   1. it's close and he's seen it: memory lines and small talk don't come; anything he says is a whisper
//   2. a danger pin by the thing; you back away from it, him a step nearer it than you: he never goes towards it, and
//      ends up on your far side from it
// usage: npm run dev && CHROME_PATH=... node tools/clydethreat.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
const r = await ev(() => {
  const G = __G, T = G.THREE; G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.game.powerOn(); G.director.cool = 1e9; G.director.canHunt = () => false;
  const pa = G.partner, p = G.player, mo = G.monster, rows = [], fails = [];
  pa.enable(true); pa.searchCool = 1e9;
  const frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const idle = (s, each) => { for (let t = 0; t < s; t += 1 / 30) { frame(); if (each) each(); } };
  // 1: the thing in view, still, 9 m off on the lobby floor
  G.game.tp(30, 0, 4, 0, 0); pa.place(31.4, 0, 4.4, 0); pa.setMode('follow'); idle(0.5);
  mo.reset(); mo.active = true; mo.update = () => {}; mo.pos.set(31, 0, -4.5); mo.level = 0;
  pa.mem = { x: 31, z: -4.5, t: G.t, kind: 'seen', level: 0, threat: 1 };
  const lines = [];
  const s0 = pa.say.bind(pa);
  pa.talkQ = []; pa.cur = null;
  for (const k of ['peekBad', 'early', 'seekYou', 'wait']) { pa.mem.t = G.t; pa.say(k, { now: true }); const q = pa.talkQ[0]; lines.push(`${k}: ${q ? (q.whisper ? 'whispered' : 'said out loud') : 'kept quiet'}`); if (q && ['peekBad', 'early', 'seekYou'].includes(k)) fails.push(`${k} came out with the thing right there`); if (k === 'wait' && (!q || !q.whisper)) fails.push('his answer wasn\'t a whisper with the thing right there'); pa.talkQ = []; }
  rows.push('the thing in view: ' + lines.join(', '));
  mo.active = false; mo.pos.set(0, -100, 0); pa.mem = null;
  // 2: a danger pin on the thing at the end of the lobby; you back away from it, Clyde starts between
  G.game.tp(39, 0, 5, -Math.PI / 2, 0); pa.place(40.5, 0, 5.5, 0); pa.setMode('follow'); idle(0.5);
  pa.newMark('danger', 44, 5, { y: 1 });
  mo.reset(); mo.active = true; mo.update = () => {}; mo.pos.set(44.5, 0, 5); mo.level = 0;
  const d0 = Math.hypot(pa.pos.x - 44, pa.pos.z - 5); let closest = d0;
  for (let i = 0; i < 30 * 8; i++) {
    p.yaw = -Math.PI / 2; frame(i < 30 * 5 ? { KeyS: true } : {}); // backing off west, facing the pin
    closest = Math.min(closest, Math.hypot(pa.pos.x - 44, pa.pos.z - 5));
  }
  const dc = Math.hypot(pa.pos.x - 44, pa.pos.z - 5), dp = Math.hypot(p.pos.x - 44, p.pos.z - 5);
  rows.push(`backing off from the pin: you ${dp.toFixed(1)} m from it, Clyde ${dc.toFixed(1)} m; he started ${d0.toFixed(1)} m from it and was never nearer than ${closest.toFixed(1)} m`);
  if (dc < dp - 0.3) fails.push('he ended up nearer the pin than you');
  if (closest < d0 - 0.5) fails.push(`he went ${(d0 - closest).toFixed(1)} m towards the pin`);
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(`== the thing right there: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`);
await close();
process.exit(r.fails.length ? 1 : 0);
