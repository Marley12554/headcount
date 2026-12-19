import { open } from './harness.mjs';
const { ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); g.tp(16.4, 12, 20.5, Math.PI / 2); __G.flashlight.toggle(true); __G.director.cool = 1e9; });
await gwait(2.5);
// put it on the floor straight ahead of the player at distance d, facing them, staring
const place = (d) => ev((d) => {
  const G = __G, p = G.player, f = G.world.floors.get(3), g = f.grid;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let x = p.pos.x + fx * d, z = p.pos.z + fz * d;
  const w = g.nearestWalkable(x, z, 3); if (w) { x = (w[0] + 0.5) * 0.2; z = (w[1] + 0.5) * 0.2; }
  const m = G.monster;
  m.appear(3, x, z, Math.atan2(p.pos.x - x, p.pos.z - z));
  m.setState('stand', { kind: 'stand', noticedT: 0, reaction: { kind: 'stare', t: 0, watched: -1e9, away: -1e9, dur: 1e9 }, unseenT: 0, holdT: 1e9, gasped: true });
  const fw = m.body.headWorld(); G.game.aim(fw.x, fw.y - 0.25, fw.z);
  return [x.toFixed(2), z.toFixed(2), 'face', fw.x.toFixed(2), fw.y.toFixed(2), fw.z.toFixed(2)];
}, d);
console.log('at 6', await place(6)); await gwait(1.2); await shot('m_6m');
console.log('at 3', await place(3)); await gwait(1.2); await shot('m_3m');
console.log('at 1.6', await place(1.6)); await gwait(1.2); await shot('m_1m');
await ev(() => { __G.monster.body.jaw = 1; }); await gwait(1.0); await shot('m_1m_jaw');
console.log('at 10 dark', await place(10)); await ev(() => __G.flashlight.toggle(false)); await gwait(1.2); await shot('m_10m_dark');
await ev(() => __G.flashlight.toggle(true)); await gwait(0.8); await shot('m_10m_lit');
await close();
