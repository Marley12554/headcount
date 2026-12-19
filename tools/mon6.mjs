// peek visuals: crop around the face, peripheral (unlit) and aimed (lit)
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; });
let n = 0;
for (let trial = 0; trial < 20 && n < 4; trial++) {
  await ev(() => { const g = __G.world.floors.get(3).grid; __G.monster.vanish(); let x, z; for (;;) { x = 2 + Math.random() * 44; z = 2 + Math.random() * 32; const sx = Math.floor(x * 5), sz = Math.floor(z * 5); if (g.walk[g.si(sx, sz)] && g.clear[g.si(sx, sz)] > 3) break; } __G.game.tp(x, 12, z, Math.random() * 6.28); });
  await gwait(0.2);
  const ok = await ev(() => __G.monster.startPeek(3, { dmin: 3, dmax: 8, behind: 1 }));
  if (!ok) continue;
  await gwait(3.5);
  const info = await ev(() => {
    const m = __G.monster, b = m.body, f = b.headWorld();
    // look 25deg to the side of the face so it is in view but not centered
    const E = __G.player.eyePos ? __G.player.eyePos() : null;
    __G.game.aim(f.x, f.y, f.z);
    const p = __G.player; p.yaw += 0.42;
    return { st: m.state, out: m.enc && m.enc.out, h: m.enc.spot.h, d: Math.hypot(f.x - p.pos.x, f.z - p.pos.z) };
  });
  if (info.st !== 'peek') continue;
  await gwait(0.05);
  const proj = () => { const f = __G.monster.body.headWorld().clone(); f.project(__G.cam); return { x: (f.x + 1) / 2 * innerWidth, y: (1 - f.y) / 2 * innerHeight, z: f.z }; };
  let p = await ev(proj);
  const clip = (p) => ({ x: Math.max(0, Math.min(960 - 320, p.x - 160)), y: Math.max(0, Math.min(540 - 320, p.y - 160)), width: 320, height: 320 });
  if (p.z < 1) await page.screenshot({ path: `shots/q${n}_side.png`, clip: clip(p) });
  await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y - 0.1, f.z); });
  await gwait(0.05);
  p = await ev(proj);
  await page.screenshot({ path: `shots/q${n}_lit.png`, clip: clip(p) });
  await page.screenshot({ path: `shots/q${n}_full.png` });
  console.log(n, JSON.stringify(info), JSON.stringify(p));
  n++;
}
await close();
