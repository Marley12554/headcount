// fast finale: simulate the roof sequence and the descent, stop to render each window beat at eye level
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
const variant = process.argv[2] || 'main';
await ev((variant) => {
  const G = __G, g = G.game; g.startHeadless(); g.powerOn(); G.flashlight.toggle(true);
  G.director.cool = 1e9; G.director.insideT = 1e9; G.give('bmukey', 'BMU key', '');
  if (variant === 'off') G.setFlag('indexOff');
  const its = G.interact.items;
  const near = (x, y, z) => its.find((it) => { if (it.level !== 3) return false; const P = typeof it.pos === 'function' ? it.pos() : it.pos; return Math.hypot(P.x - x, P.y - y, P.z - z) < 0.3; });
  g.tp(37.9, 12, 2.35, 0);
  near(38.1, 13.1, 3.1).use(); g.sim(2.5); G.director.pending = null;
  g.tp(37.3, 12, 3.1, -Math.PI / 2); g.sim(0.2); its.find((it) => it.platform).use(); g.sim(0.6); { const R = G.roofST; R.ctl.side = 0; for (let t = 0; t < 60 && !R.deployed; t += 1 / 30) { R.ctl.hand = t % 1.6 < 1.4; g.sim(1 / 30); } R.ctl.hand = R.ctl.side = undefined; g.sim(1.5); }
  g.sim(1); G.director.pending = null;
  g.tp(40, 12, 1.49, 0); near(40.0, 13, 0.7).use(); g.sim(1.5);
  g.tp(39.5, 12, 1.05, 0); near(39.5, 12.7, -0.25).use(); g.sim(3.2);
  G.down = its.filter((it) => it.hold === 9999 && it.anyLevel && it.radius === 0.045)[0];
}, variant);
console.log('aboard', await ev(() => ({ zone: __G.player.zone && __G.player.zone.kind, fin: __G.director.finale })));
let n = 0, lastBeat = null;
for (let k = 0; k < 400; k++) {
  const r = await ev(() => {
    const G = __G, m = G.monster;
    G.down.onHoldStart();
    let hit = null;
    G.game.sim(0.25, () => {
      if (!m.active || !m.body.root.visible) return;
      const f = m.body.headWorld(), e = G.player.eyePos(f.clone());
      if (Math.abs(f.y - e.y) < 0.35) { hit = { fy: f.y, py: G.player.pos.y }; return false; }
    });
    return { py: G.player.pos.y, hit, mpos: m.active ? [m.pos.x, m.pos.y, m.pos.z] : null, landed: G.player.pos.y < 0.3 };
  });
  if (r.hit && (!lastBeat || Math.abs(r.mpos[1] - lastBeat) > 1)) {
    lastBeat = r.mpos[1];
    await ev(() => { const G = __G; G.down.onHoldCancel(); const f = G.monster.body.headWorld(); G.game.aim(f.x, f.y, f.z); });
    await gwait(0.4);
    await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y, f.z); });
    await gwait(0.1);
    await shot(`f_${variant}_beat${n++}`);
    console.log('beat at', JSON.stringify(r));
  }
  if (r.landed) break;
}
console.log('landed', await ev(() => ({ py: __G.player.pos.y.toFixed(2), mon: __G.monster.body.root.visible })));
await close();
