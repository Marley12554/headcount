// hunt -> kill -> respawn, a few trials, plus the kill close-up
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; __G.setFlag('maint'); });
const st = () => ev(() => { const m = __G.monster, p = __G.player; return { st: m.state, d: +Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z).toFixed(2), lvl: m.level, y: +m.pos.y.toFixed(2), tm: m.trailMode, lost: +(m.lostT || 0).toFixed(1), pth: m.path ? m.path.length - m.pi : -1, gs: __G.state, mp: [+m.pos.x.toFixed(1), +m.pos.z.toFixed(1)] }; });
for (let trial = 0; trial < 3; trial++) {
  await ev(() => { __G.monster.vanish(); __G.game.tp(24, 12, 9, Math.PI); });
  await gwait(0.3);
  const hs = await ev(() => { const m = __G.monster, g = __G.world.floors.get(3).grid, p = __G.player; let best = null; for (let k = 0; k < 400; k++) { const x = 2 + Math.random() * 44, z = 2 + Math.random() * 32; const sx = Math.floor(x * 5), sz = Math.floor(z * 5); if (!g.walk[g.si(sx, sz)]) continue; const d = Math.hypot(x - p.pos.x, z - p.pos.z); if (d > 9 && d < 13) { const path = g.findPath(x, z, p.pos.x, p.pos.z, 20000); if (path) { best = { x, z, y: 12 }; break; } } } if (!best) return null; m.startHunt(3, best); return best; });
  console.log('trial', trial, 'from', JSON.stringify(hs));
  let shotKill = false;
  for (let i = 0; i < 160; i++) {
    await gwait(0.1);
    const s = await st();
    if (i % 6 === 0 || s.st === 'kill') console.log(' h', i, JSON.stringify(s));
    if (s.st === 'kill' && !shotKill) { await page.waitForFunction(() => __G.monster.t > 0.6, null, { timeout: 60000, polling: 50 }); if (trial === 0) await shot('k_face'); shotKill = true; }
    if (shotKill && s.gs === 'play') { console.log('respawned', JSON.stringify(await ev(() => ({ pos: __G.player.pos, deaths: __G.deaths, mon: __G.monster.active })))); break; }
  }
}
await close();
