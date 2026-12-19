// audio on: every one-shot and loop, then a monster soak and a hunt with sound running
import { open } from './harness.mjs';
const { page, ev, gwait, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G; G.audio.init(); G.game.startHeadless(); G.game.powerOn(); G.flashlight.toggle(true);
  const A = G.audio, names = Object.keys(A.sounds);
  const out = { ok: A.ok, state: A.ctx.state, n: names.length, fails: [] };
  const pos = { x: 24, y: 1, z: 10 };
  for (const n of names) { try { A.play(n, { pos, vol: 0.5, v: 0.8, surface: 'concrete', n: 2, on: true, dur: 0.3 }); A.play(n, {}); } catch (e) { out.fails.push(n + ': ' + e.message); } }
  for (const k of ['generator', 'motor', 'water', 'gondola', 'breath']) { try { const l = A.loop(k, pos, 0.5); l.set(0.7, 0.1); l.move && l.move({ x: 25, y: 1, z: 11 }); l.occl && l.occl(0.5); l.stop && l.stop(); } catch (e) { out.fails.push('loop ' + k + ': ' + e.message); } }
  return out;
});
console.log(JSON.stringify(r));
await gwait(1);
// soak with audio on, a creep and a hunt
await ev(() => { const G = __G; G.director.insideT = 1e9; G.director.cool = 0; G.game.tp(24, 12, 9, Math.PI); });
for (let i = 0; i < 6; i++) await ev(() => __G.game.sim(30));
const s = await ev(() => { const G = __G; G.setFlag('maint'); G.monster.vanish(); G.director.cool = 1e9; const g = G.world.floors.get(3).grid; const ok = G.monster.startHunt(3, { x: 12, y: 12, z: 9 }); G.game.sim(15); return { ok, st: G.monster.state, deaths: G.deaths, aok: G.audio.ok }; });
console.log(JSON.stringify(s));
await gwait(2);
await close();
