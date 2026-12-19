// the well: from the main landing, a face over a mid-landing rail floors above/below
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; });
let ups = 0, downs = 0;
for (let i = 0; i < 6; i++) {
  await ev(() => { __G.monster.vanish(); __G.game.tp(20.5, 28, 18.85, Math.PI); });
  await gwait(0.3);
  const w = await ev(() => { const m = __G.monster; const ok = m.startWell(); return ok && { L: m.enc.L, up: m.enc.up }; });
  await gwait(0.3);
  const unseen = await ev(() => { const s = __G.monster._sw; return { faceVis: s.faceVis }; });
  await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y, f.z); });
  await gwait(0.06);
  const s1 = await ev(() => { const m = __G.monster, s = m._sw; return { faceVis: s.faceVis, noticed: s.noticed, d: +s.d.toFixed(1), st: m.state }; });
  console.log(i, JSON.stringify(w), 'facing-away', JSON.stringify(unseen), 'aimed', JSON.stringify(s1));
  if (w.up && !ups++) await shot('w_up'); else if (!w.up && !downs++) await shot('w_down');
  for (let k = 0; k < 8; k++) { await gwait(0.3); const st = await ev(() => __G.monster.state); if (st !== 'well') { console.log('  gone after', (k + 1) * 0.3); break; } }
}
// walking up to it: it should not be there when they arrive
await ev(() => { __G.monster.vanish(); __G.game.tp(20.5, 28, 18.85, 0); });
await gwait(0.2);
await ev(() => { const m = __G.monster; m.startWell(); });
const L = await ev(() => __G.monster.enc.L);
await ev((L) => { __G.game.tp(21.6, L * 4 + 0.2, 17.5, 0); }, L);
await gwait(0.4);
console.log('arrived on its floor:', await ev(() => ({ st: __G.monster.state, act: __G.monster.active })));
await close();
