import { open } from './harness.mjs';
const { ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; });
const starts = [[24, 9, Math.PI], [10, 6, 0], [30, 28, 1.2], [8, 26, -1], [40, 20, 2.5], [24, 30, 0]];
let bad = 0, good = 0;
for (let trial = 0; trial < 16; trial++) {
  await ev(() => { const g = __G.world.floors.get(3).grid; __G.monster.vanish(); let x, z; for (;;) { x = 2 + Math.random() * 44; z = 2 + Math.random() * 32; const sx = Math.floor(x * 5), sz = Math.floor(z * 5); if (g.walk[g.si(sx, sz)] && g.clear[g.si(sx, sz)] > 3) break; } __G.game.tp(x, 12, z, Math.random() * 6.28); });
  await gwait(0.2);
  const ok = await ev(() => __G.monster.startPeek(3, { dmin: 4, dmax: 12, behind: 1 }));
  if (!ok) { console.log(trial, 'no spot'); continue; }
  await gwait(3.2);
  const r = await ev(() => {
    const m = __G.monster, b = m.body, E = m.eye(new b.look.constructor());
    const sp = m.enc.spot, f = b.headWorld();
    const pre = { faceClear: m.clear(E, f), body: m.bodyPoints([]).map((p) => m.clear(E, new b.look.constructor(p[0], p[1], p[2])) ? 1 : 0).join(''), out: +m.enc.out.toFixed(2) };
    __G.game.aim(f.x, f.y - 0.3, f.z);
    return { h: sp.h, lean: sp.lean, hand: !!sp.hand, st: m.state, ...pre };
  });
  await gwait(0.15);
  const s2 = await ev(() => { const m = __G.monster, s = m._s; return { st: m.state, faceVis: s.faceVis, bodyVis: s.bodyVis, noticed: s.noticed, re: m.enc && m.enc.reaction && m.enc.reaction.kind }; });
  if (s2.bodyVis || !r.faceClear) bad++; else good++;
  console.log(trial, JSON.stringify(r), JSON.stringify(s2));
  if (!s2.bodyVis && r.faceClear && good <= 3) await shot('p_good' + good);
}
console.log('good', good, 'bad', bad);
await close();
