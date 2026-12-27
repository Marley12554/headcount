// What Clyde costs a frame while it's after one of you, and which part of him takes it. usage: node tools/clydecost.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
console.log(await ev(async () => { const G = __G, pa = G.partner, d = pa.danger, out = []; G.game.startHeadless(); G.setFlag('sealed'); pa.enable(true); const mo = G.monster; mo.update = () => {}; pa.map.learnAll(); const R = {};
  const cost = (o, k, n = k) => { const f = o[k]; R[n] = { s: 0, n: 0, m: 0 }; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a), q = performance.now() - t, e = R[n]; e.s += q; e.n++; e.m = Math.max(e.m, q); return r; }; };
  cost(pa, 'update'); cost(pa, 'findCover'); cost(d, 'away'); cost(pa, 'sense'); cost(pa, 'pathTo'); cost(pa.map, 'grid'); cost(pa.map, 'look');
  for (let k = 0; k < 8; k++) { const L = [1, 0, 2, -1][k % 4], g = G.world.floors.get(L).grid, P = (x, z) => { const w = g.nearestWalkable(x, z, 8); return [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; }, a = P(8 + Math.random() * 30, 5 + Math.random() * 25), b = P(a[0] + 9, a[1]); G.game.tp(a[0], L * 4, a[1], 0); d.reset(); pa.place(a[0] + 0.8, L * 4, a[1], 0); mo.active = true; mo.level = L; mo.pos.set(b[0], L * 4, b[1]); mo.mode = 'chase'; mo.state = 'hunt'; mo.encounter = 50 + k;
    G.game.sim(0.5); G.emit('mon:spot', { who: 'player', first: true, x: b[0], y: L * 4, z: b[1], level: L }); for (let i = 0; i < 300; i++) { if (i % 12 === 0) G.emit('mon:step', { x: mo.pos.x, y: L * 4, z: mo.pos.z, level: L, where: 'floor', gait: 'run', force: 1 }); G.game.sim(1 / 60); } await new Promise((r) => setTimeout(r, 0)); }
  for (const [k, e] of Object.entries(R)) out.push(`${k}: ${(e.s / Math.max(1, e.n)).toFixed(3)} ms, worst ${e.m.toFixed(1)}, ${e.n} times`); return out.join('\n'); }));
await close(); process.exit(0);
