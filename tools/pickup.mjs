// taking a thing: E puts it straight into the bag as the thing in your hand (the hotbar's picked slot),
// and the copy in the world goes to your hand in a blink and is gone. Takes the lobby key from its cabinet.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  const f = G.world.floors.get(0);
  const it = f.items.find((i) => i.group && Math.hypot(i.pos.x - 10.24, i.pos.z - 17.64) < 0.2);
  if (!it) return { err: 'key not found' };
  G.game.tp(9.25, 0, 17.45, -Math.PI / 2, 0); G.game.aim(10.24, 1.33, 17.64); G.game.sim(0.1);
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
  if (!r.target) fails.push('looking at the key from inside the office does not target it');
  if (!r.inBagAtOnce) fails.push('the key is not in the bag the moment E is pressed');
  if (r.heldAtOnce !== 'genkey') fails.push('the key is not the thing in hand straight after taking it: ' + r.heldAtOnce);
  if (r.goneAfter === null || r.goneAfter > 0.3) fails.push('the key in the world is still there after ' + r.goneAfter);
}
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
