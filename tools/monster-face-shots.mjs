// Renders the monster for review: its painted face on its own, then close up and at play distances on floor 4.
import fs from 'fs';
import { open } from './harness.mjs';
const { page, ev, shot, close } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.director.update = () => {}; });
const url = await ev(() => { const G = __G; G.monster.appear(3, 23.5, 9.2, 0); return G.monster.body.faceTex.canvas.toDataURL('image/png'); });
fs.writeFileSync('shots/m-face2d.png', Buffer.from(url.split(',')[1], 'base64'));
const take = async (name, cam, at, torch, look, dy = 0) => {
  await ev(([cam, at, torch, look, dy]) => { const G = __G, F = 12; const sim = (n) => { for (let i = 0; i < n; i++) G.game.sim(1 / 30); };
    G.monster.update = () => {};
    G.game.tp(cam[0], F, cam[1], 0); sim(10); G.flashlight.toggle(torch); sim(10);
    G.monster.appear(3, at[0], at[1], Math.atan2(cam[0] - at[0], cam[1] - at[1]), F + dy);
    G.game.aim(at[0], F + dy + look, at[1]);
    const b = G.monster.body; b.look.copy(G.player.eyePos(new (G.THREE.Vector3)())); for (let i = 0; i < 8; i++) b.update(0.1, true);
  }, [cam, at, torch, look, dy]);
  await page.waitForTimeout(2000); await shot(name);
};
await take('m-close', [23.5, 10.05], [23.5, 9.2], true, 2.32, -0.55);
await take('m-close-dark', [23.5, 10.05], [23.5, 9.2], false, 2.32, -0.55);
await take('m-side', [24.15, 9.85], [23.5, 9.2], true, 2.32, -0.55);
await take('m-4m', [23.5, 12.7], [23.5, 9.0], true, 1.4);
await take('m-8m', [23.3, 7.4], [31.5, 7.5], true, 1.4);
await close();
