// node texshots.mjs : each view with and without the repeats broken up, same session, same lights
import { open } from './harness.mjs';
const { ev, shot, close, page } = await open({ w: 1280, h: 720 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; if (G.partner) G.partner.enable(false); G.game.powerOn(); if (G.monster) { G.monster.active = false; G.monster.body.show(false); } });
const views = (process.argv[2] || 'rest,rest2,carpet,stairwall,b2floor,outside,office').split(',');
const V = {
  rest: [27.5, 12, 23.1, 0, -1.35], restfar: [27.5, 12, 23.1, 0.3, 0.55], restlong: [27.5, 12, 23.1, 0.4, -0.6], rest2: [24.0, 12, 23.1, 0.2, -0.5], carpet: [10, 12, 25.25, -Math.PI / 2, -0.35],
  stairwall: [20.6, 0, 20.1, Math.PI / 2, 0.0], b2floor: [30, -8, 12, -Math.PI / 2, -0.4], outside: [46, 0, 2, Math.PI / 2, -0.3],
  office: [8, 12, 12, -2.2, -0.25],
};
for (const name of views) {
  const [x, y, z, yaw, pitch] = V[name];
  // settle the lights and the eye first, then the two shots back to back
  await ev(([x, y, z, yaw, pitch]) => { const G = __G; __antiTile(false); G.game.tp(x, y, z, yaw, pitch); G.flashlight.on = true; if (G.monster) G.monster.pos.set(500, -50, 500); for (let i = 0; i < 90; i++) G.game.sim(1 / 30, () => G.world.updateVisibility()); }, [x, y, z, yaw, pitch]);
  await page.waitForTimeout(1500); await shot('before-' + name);
  await ev(() => { __antiTile(true); __G.game.sim(1 / 60, () => __G.world.updateVisibility()); });
  await page.waitForTimeout(1500); await shot('after-' + name);
}
await close();
