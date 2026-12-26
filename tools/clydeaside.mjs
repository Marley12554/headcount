// Clyde in your way: you walk your route with him stood on it, you walk straight at him and keep on, and you're in a tight
// spot with him between you and the way out. He gets out of the way, you're never held up by him for long, and your view
// never goes inside him.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/clydeaside.mjs [seed=1] [n=150] [detail] [chased]
// chased: with it a few metres behind you all the way. Then he may never hold you up for more than a moment.
import { open } from './harness.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(([seed, n, chased]) => {
  const G = __G, pa = G.partner, P = G.player, I = G.input; window.requestAnimationFrame = () => 0;
  let q = seed * 7919 + 1; const rnd = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  G.game.startHeadless(); G.game.powerOn(); G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; pa.enable(true); pa.searchCool = 2000;
  const mo = G.monster; if (chased) mo.update = () => {}; const HP = new G.THREE.Vector3(), out = [], t0 = performance.now(), floors = [-1, 0, 1, 2], sim = (k) => { if (chased && G.chasing) { mo.active = true; mo.level = P.level; mo.pos.set(P.pos.x + Math.sin(P.yaw) * 5, P.pos.y, P.pos.z + Math.cos(P.yaw) * 5); } else if (chased) mo.active = false; I.keys = k; I.mdx = I.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {}; };
  for (let i = 0; i < n && performance.now() - t0 < 70000; i++) {
    const L = floors[i % 4], f = G.world.floors.get(L), g = f.grid, at = (w) => [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; for (const d of f.doors) d.lock = null;
    let path = null, len = 0; const zz = L === -1 ? -14 : 1;
    for (let k = 0; k < 60 && !path; k++) { const a = g.nearestWalkable(2 + rnd() * 44, zz + rnd() * 34, 1), b = a && g.nearestWalkable(at(a)[0] + (rnd() - 0.5) * 12, at(a)[1] + (rnd() - 0.5) * 12, 1); if (!b) continue; const p = g.findPath(...at(a), ...at(b), 20000); if (!p) continue; len = 0; for (let j = 1; j < p.length; j++) len += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); if (len > 4.5 && len < 12) path = p; }
    if (!path) continue;
    for (const d of f.doors) for (const w of path) if (!d.isOpen && Math.hypot(d.mid.x - w[0], d.mid.z - w[1]) < 1.5) d.open(path[0][0], path[0][1], 1);
    // where on it he stands: 1.2 to 3 m on
    let want = 1.2 + rnd() * 1.8, cx = path[1][0], cz = path[1][1]; for (let j = 1; j < path.length; j++) { const s = Math.hypot(path[j][0] - path[j - 1][0], path[j][1] - path[j - 1][1]); if (want <= s) { cx = path[j - 1][0] + (path[j][0] - path[j - 1][0]) * want / s; cz = path[j - 1][1] + (path[j][1] - path[j - 1][1]) * want / s; break; } want -= s; }
    // (the same walk with him nowhere near, first: one you can't do anyway says nothing about him)
    if (i % 3 !== 1) { const F2 = G.world.floors.get(L === 0 ? 1 : 0), w = F2.grid.nearestWalkable(14, 20, 6); pa.place(...[at(w)[0], (L === 0 ? 4 : 0), at(w)[1]], 0); pa.setMode('wait'); G.game.tp(path[0][0], L * 4, path[0][1], 0, 0); let j = 1, t = 0; for (; j < path.length && t < 14; t += 1 / 30) { const dx = path[j][0] - P.pos.x, dz = path[j][1] - P.pos.z; if (Math.hypot(dx, dz) < 0.35) { j++; continue; } P.yaw = Math.atan2(-dx, -dz); sim({ KeyW: true }); } if (j < path.length) continue; }
    const run = rnd() < 0.3, kind = ['through', 'at him', 'stays put'][i % 3]; G.game.tp(path[0][0], L * 4, path[0][1], 0, 0); pa.place(cx, L * 4, cz, rnd() * 6.28); pa.setMode(kind === 'stays put' ? 'wait' : 'follow'); pa.closeUntil = 0; pa.stand = null; P.stamina = 1;
    G.chasing = true; const keys = run || chased ? { KeyW: true, ShiftLeft: true } : { KeyW: true }; let min = 9, held = 0, heldMax = 0, t = 0, seen = 0, j = 1, where = '';
    const look = () => { pa.headPos(HP); const c = G.cam.position, d = Math.min(Math.hypot(c.x - HP.x, c.z - HP.z), Math.hypot(c.x - pa.pos.x, c.z - pa.pos.z)); if (Math.abs(P.pos.y - pa.pos.y) < 1 && d < min) { min = d; where = `${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)}`; } if (d < 0.4 && pa.root.visible) seen++; const b = P.speed < 0.25 && d < 1.1; held = b ? held + 1 / 30 : 0; heldMax = Math.max(heldMax, held); };
    if (kind === 'at him') for (; t < 5; t += 1 / 30) { P.yaw = Math.atan2(-(pa.pos.x - P.pos.x), -(pa.pos.z - P.pos.z)); sim(keys); look(); }
    else for (; j < path.length && t < 25; t += 1 / 30) { const dx = path[j][0] - P.pos.x, dz = path[j][1] - P.pos.z; if (Math.hypot(dx, dz) < 0.35) { j++; continue; } P.yaw = Math.atan2(-dx, -dz); sim(keys); look(); }
    // (stuck: take him away. Still stuck? Then it's the open door you're sprinting into, not him)
    if (kind !== 'at him' && j < path.length) { const F2 = G.world.floors.get(L === 0 ? 1 : 0), w = F2.grid.nearestWalkable(14, 20, 6), x = P.pos.x, z = P.pos.z; pa.place(at(w)[0], (L === 0 ? 4 : 0), at(w)[1], 0); pa.setMode('wait'); for (let u = 0; u < 2; u += 1 / 30) { P.yaw = Math.atan2(-(path[j][0] - P.pos.x), -(path[j][1] - P.pos.z)); sim(keys); } if (Math.hypot(P.pos.x - x, P.pos.z - z) < 0.3) { G.chasing = false; continue; } }
    G.chasing = false; out.push({ kind, run, L, min, inside: seen / 30, held: kind === 'at him' ? 0 : heldMax, late: kind === 'at him' ? 0 : t - len / 1.9, done: kind === 'at him' || j >= path.length, where, you: `${P.pos.x.toFixed(1)},${P.pos.z.toFixed(1)}` });
  }
  return out;
}, [+arg('seed', 1), +arg('n', 150), process.argv.includes('chased')]);
const f = [], LIM = process.argv.includes('chased') ? 0.5 : 1.2;
for (const k of ['through', 'at him', 'stays put']) { const R = r.filter((o) => o.kind === k), m = (g) => R.reduce((a, o) => Math.max(a, g(o)), 0); const near = Math.min(...R.map((o) => o.min)), ins = R.filter((o) => o.inside > 0), lateN = R.filter((o) => o.held > LIM);
  console.log(`${k}: ${R.length} tries; your eyes ${near.toFixed(2)} m from the middle of him at the least; view in him ${ins.length} times, ${m((o) => o.inside).toFixed(1)} s at most; held up over ${LIM} s ${lateN.length}, ${m((o) => o.held).toFixed(1)} s at most; never got there ${R.filter((o) => !o.done).length}`);
  if (process.argv.includes('detail')) for (const o of R.filter((o) => o.inside > 0 || o.held > LIM || !o.done).slice(0, 12)) console.log('   ', JSON.stringify(o));
  if (ins.length) f.push(`${k}: your view went inside him ${ins.length} times`); if (R.some((o) => !o.done)) f.push(`${k}: he kept you from getting there`); if (lateN.length > R.length * 0.02) f.push(`${k}: held up by him ${lateN.length} times`); }
console.log(f.length ? 'FAIL\n- ' + f.join('\n- ') : 'ok');
await close();
