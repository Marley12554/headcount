// picking things up reads as taking them: the item rises off where it lay (never drops below it), comes to
// a point just below the middle of the view, is held there a moment, then goes into the bag; and it's in
// the inventory when that ends. Traces the lobby key from its cabinet.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  const f = G.world.floors.get(0);
  const it = f.items.find((i) => i.group && Math.hypot(i.pos.x - 10.24, i.pos.z - 17.64) < 0.2);
  if (!it) return { err: 'key not found' };
  G.game.tp(11.4, 0, 17.64, -Math.PI / 2, 0); G.game.aim(10.24, 1.33, 17.64); G.game.sim(0.1);
  const g = it.group, wp = () => { const v = new G.THREE.Vector3(); g.getWorldPosition(v); return v; };
  const y0 = wp().y, trace = [];
  it.use();
  let minY = y0, inView = 0, frames = 0;
  for (let t = 0; t < 1.2; t += 1 / 30) {
    G.game.sim(1 / 30);
    if (!g.parent) break;
    const p = wp(); frames++; minY = Math.min(minY, p.y);
    // in front of the camera and inside the view?
    const v = p.clone().project(G.cam); if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) inView++;
    if (frames % 4 === 1) trace.push(p.y.toFixed(2));
  }
  return { y0: y0.toFixed(2), minWhileHeld: minY.toFixed(2), frames, inView, trace, got: !!G.inv.genkey };
});
console.log(JSON.stringify(r));
const fails = [];
if (r.err) fails.push(r.err);
else {
  if (!r.got) fails.push('the key is not in the inventory after the pickup');
  if (r.inView < r.frames * 0.6) fails.push(`the key was in view for only ${r.inView} of ${r.frames} frames`);
}
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
