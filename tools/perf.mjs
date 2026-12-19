import { open } from './harness.mjs';
const { ev, gwait, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; });
const spots = [['outside', 24, 0, -12, 0], ['lobby', 24, 0, 7, Math.PI], ['B2', 30, -8, 8, 1], ['f4', 24, 12, 9, Math.PI], ['f8', 24, 28, 9, Math.PI], ['f11', 24, 40, 9, Math.PI], ['f15', 34, 56, 18, 0], ['f19', 30, 72, 12, 1.5], ['roof', 30, 80, 12, 2], ['stair', 20.6, 40, 20.1, 1.57]];
for (const [n, x, y, z, yaw] of spots) {
  await ev(([x, y, z, yaw]) => __G.game.tp(x, y, z, yaw), [x, y, z, yaw]);
  await gwait(0.5);
  const r = await ev(() => new Promise((res) => { const i = __G.renderer.r.info; i.autoReset = false; requestAnimationFrame(() => { i.reset(); requestAnimationFrame(() => { const o = { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs && i.programs.length }; i.autoReset = true; res(o); }); }); }));
  console.log(n.padEnd(8), JSON.stringify(r));
}
await close();
