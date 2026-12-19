import { open } from './harness.mjs';
const { ev, gwait, shot, close } = await open();
const st = () => ev(() => { const m = __G.monster, p = __G.player; const s = m._s || {}; return { st: m.state, act: m.active, d: +Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z).toFixed(2), pos: [+m.pos.x.toFixed(2), +m.pos.z.toFixed(2)], noticed: !!s.noticed, glimpsed: !!s.glimpsed, faceVis: !!s.faceVis, bodyVis: !!s.bodyVis, re: m.enc && m.enc.reaction ? m.enc.reaction.kind : null, out: m.enc && m.enc.out !== undefined ? +m.enc.out.toFixed(2) : null, gs: __G.state }; });
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); g.tp(24, 12, 9, Math.PI); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; });
await gwait(2);
// ---- PEEK ----
let ok = false;
for (let i = 0; i < 6 && !ok; i++) {
  ok = await ev(() => __G.monster.startPeek(3, { dmin: 4, dmax: 12, behind: 1 }));
  if (!ok) await ev(() => { const p = __G.player; __G.game.tp(p.pos.x - 3, 12, p.pos.z + 3, p.yaw); });
}
console.log('peek ok', ok, await ev(() => { const e = __G.monster.enc; return e && e.spot ? { x: e.spot.x.toFixed(2), z: e.spot.z.toFixed(2), h: e.spot.h, lean: e.spot.lean, hand: !!e.spot.hand } : null; }));
await gwait(4); // lean out while unseen
console.log('unseen', JSON.stringify(await st()));
// look at it
await ev(() => { const h = __G.monster.enc.spot.head; __G.game.aim(h.x, h.y, h.z); });
await gwait(0.3); await shot('p_peek');
console.log('looked', JSON.stringify(await st()));
for (let i = 0; i < 6; i++) { await gwait(0.6); console.log(' ', JSON.stringify(await st())); }
await shot('p_after');
await close();
