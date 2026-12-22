// Following you through the lobby gates (a playtest: you went through a turnstile and walked on along the glass
// front of the lift lobby, and Clyde walked along the other side of the glass beside you instead of coming through
// after you, only crossing once the glass ended). He should come through the gates behind you.
//   1. through a lane and on west along the glass: once you're well past, he's on your side of the glass
// usage: npm run dev && CHROME_PATH=... node tools/clydegates.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
const r = await ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  G.monster.reset(); G.monster.active = false; G.director.canHunt = () => false;
  const pa = G.partner, p = G.player, f = G.world.floors.get(0), rows = [], fails = [];
  const frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const walkTo = (x, z, each) => { let best = 1e9, st = 0; for (let t = 0; t < 30; t += 1 / 30) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.35) return true; if (d < best - 0.02) { best = d; st = 0; } else if ((st += 1 / 30) > 3) return false; p.yaw = Math.atan2(-dx, -dz); frame({ KeyW: true }); if (each) each(); } return false; };
  pa.enable(true); pa.searchCool = 1e9;
  const L = f.turnstiles[1], [vx, vz] = L.walk;
  // east of the gates, about to go west through the middle lane, Clyde a step behind
  const sx = L.wx - vx * 2.5, sz = L.wz - vz * 2.5;
  G.game.tp(sx, 0, sz, Math.atan2(-vx, -vz), 0); pa.place(sx - vx * 1.2 + 0.6, 0, sz - vz * 1.2, Math.atan2(-vx, -vz)); pa.setMode('follow');
  for (let i = 0; i < 30; i++) frame();
  rows.push(`lane at ${L.wx.toFixed(1)},${L.wz.toFixed(1)} walking ${vx.toFixed(1)},${vz.toFixed(1)}`);
  let wrong = 0, n = 0;
  const watch = () => { if (p.pos.x < 27.5) { n++; if (pa.pos.z < 8.5 && pa.pos.x < 28.8) wrong++; } };
  if (!walkTo(L.wx + vx * 2.0, L.wz + vz * 2.0, watch)) fails.push('you got stuck in the lane');
  if (!walkTo(26, 9.4, watch)) fails.push('you got stuck past the gates');
  if (!walkTo(14, 9.4, watch)) fails.push('you got stuck along the glass');
  for (let i = 0; i < 90; i++) { frame(); watch(); }
  const d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
  rows.push(`walking along the glass: Clyde on the wrong side of it ${(wrong / Math.max(1, n) * 100).toFixed(0)}% of the time; at the end ${d.toFixed(1)} m from you at ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} (${pa.mode})`);
  if (wrong / Math.max(1, n) > 0.25) fails.push('he walked along the other side of the glass instead of coming through the gates');
  if (pa.pos.z < 8.5) fails.push('he ended up on the other side of the glass from you');
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(`== through the gates: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`);
await close();
process.exit(r.fails.length ? 1 : 0);
