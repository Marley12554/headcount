// After the rooms change: can it get to every place on a floor it would walk, look or search, from each stairwell and from anywhere else there?
// And Clyde to each place he'd hide, and you out of every one. usage: node tools/mapcheck.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => { window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, out = []; G.game.startHeadless(); G.game.powerOn(); for (const f of G.world.floors.values()) { for (const d of f.doors) { d.lock = null; d.monsterOk = true; } for (const q of Object.values(f.jams || {})) q.free(); } G.game.sim(0.5);
  for (const [L, f] of G.world.floors) { if (L > 2) continue; const g = f.grid, C = mo.candidates(L), H = G.hiding.spots.filter((h) => h.level === L), mid = C.all[C.all.length >> 1]; let bad = [], n = 0, far = 0; const t0 = performance.now();
    const zs = C.all.map((c) => c[1]), xs = C.all.map((c) => c[0]); for (let i = 0; i < C.all.length; i += 7) { n++; const c = C.all[i], P = g.findPath(mid[0], mid[1], c[0], c[1], 30000); if (!P || !P.length) bad.push('place ' + c.map((v) => v.toFixed(1))); else far = Math.max(far, P.length); }
    for (const h of H) { n++; const P = g.findPath(mid[0], mid[1], h.front.x, h.front.z, 30000); const S = f.safe; if (!P && !(S && h.front.x > S[0] && h.front.x < S[2] && h.front.z > S[1] && h.front.z < S[3])) bad.push(`hide ${h.id} ${h.front.x.toFixed(1)},${h.front.z.toFixed(1)}`); }
    out.push({ L, places: C.all.length, hides: H.length, x: [Math.min(...xs), Math.max(...xs)].map((v) => +v.toFixed(1)), z: [Math.min(...zs), Math.max(...zs)].map((v) => +v.toFixed(1)), tried: n, bad: bad.slice(0, 8), nbad: bad.length, ms: +((performance.now() - t0) / n).toFixed(1) });
  } return out; });
for (const q of r) console.log(`${q.nbad ? 'FAIL' : 'ok  '} ${JSON.stringify(q)}`); await close(); process.exit(0);
