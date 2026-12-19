import { open } from './harness.mjs';
const { ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); g.tp(24, 12, 9, Math.PI); __G.flashlight.toggle(true); __G.director.cool = 1e9; });
await gwait(1);
// fixed test: monster at a known open spot, ask for a head goal and see where the face ends up
for (const [h, lat, fwd, cr] of [[2.25, 0, 0.06, 0], [2.25, 0.46, 0.1, 0], [1.8, 0.46, 0.1, 0], [1.05, 0.46, 0.1, 1], [1.05, 0.34, 0.1, 1]]) {
  const r = await ev(([h, lat, fwd, cr]) => {
    const G = __G, m = G.monster, b = m.body;
    m.appear(3, 24, 13, Math.PI); // facing -z, toward the player at z 9
    m.setState('test', {});
    b.crouch = cr;
    const T = __G.THREE;
    const want = b.root.localToWorld(new b.look.constructor(lat, h, fwd));
    b.headGoal = m.headGoalFor(want, m.eye(new b.look.constructor()));
    for (let i = 0; i < 60; i++) b.update(0.05, true);
    const f = b.headWorld();
    const loc = b.root.worldToLocal(f.clone());
    return { want: [lat, h, fwd], got: [+loc.x.toFixed(2), +loc.y.toFixed(2), +loc.z.toFixed(2)], neck: +b.neckLen.toFixed(2), hips: +b.hips.position.y.toFixed(2) };
  }, [h, lat, fwd, cr]);
  console.log(JSON.stringify(r));
}
await close();
