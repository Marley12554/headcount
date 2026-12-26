// taking a thing: E puts it straight into the bag as the thing in your hand (the hotbar's picked slot),
// and the copy in the world goes to your hand in a blink and is gone. Takes the lobby key from its cabinet.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  // the generator room key, in the basement
  const it = G.interact.items.find((i) => i.keyId === 'genkey');
  if (!it) return { err: 'key not found' };
  const q = typeof it.pos === 'function' ? it.pos() : it.pos, y = it.level * 4, g0 = G.world.floors.get(it.level).grid; let at = null;
  for (let k = 0; k < 16 && !at; k++) { const x = q.x + Math.cos(k * Math.PI / 8) * 1.0, z = q.z + Math.sin(k * Math.PI / 8) * 1.0, w = g0.nearestWalkable(x, z, 0.15); if (w && !g0.losBlocked(x, 1.6, z, q.x, q.y - y + 0.05, q.z)) at = [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; }
  if (!at) return { err: 'nowhere to stand by the key' };
  G.game.tp(at[0], y, at[1], 0, 0); G.game.aim(q.x, q.y, q.z); G.game.sim(0.1);
  const target = G.interact.target === it;
  const g = it.group;
  it.use();
  const inBagAtOnce = !!G.inv.genkey;
  G.ui.update(1 / 30);
  const heldAtOnce = G.held;
  let goneAfter = null;
  for (let t = 0; t < 1; t += 1 / 30) { G.game.sim(1 / 30); if (!g.parent) { goneAfter = t; break; } }
  return { target, inBagAtOnce, heldAtOnce, goneAfter };
});
console.log(JSON.stringify(r));
const fails = [];
if (r.err) fails.push(r.err);
else {
  if (!r.target) fails.push('looking at the key from a step away does not target it');
  if (!r.inBagAtOnce) fails.push('the key is not in the bag the moment E is pressed');
  if (r.heldAtOnce !== 'genkey') fails.push('the key is not the thing in hand straight after taking it: ' + r.heldAtOnce);
  if (r.goneAfter === null || r.goneAfter > 0.3) fails.push('the key in the world is still there after ' + r.goneAfter);
}
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
