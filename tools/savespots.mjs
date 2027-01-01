// node tools/savespots.mjs [-1 0 1 ...]: runs saved standing where furniture stands now: you and Clyde have to come back somewhere free, in the same room
import { open } from './harness.mjs'; import fs from 'fs'; const raw = JSON.parse(fs.readFileSync('tools/old-save.json')).o['headcount.run']; const L0 = process.argv.slice(2).map(Number); const { ev } = await open({ w: 320, h: 180 });
console.log((await ev(async ([raw, Ls]) => {
  const G = __G; G.game.startHeadless(); G.game.frame = () => {}; G.partner.enable(true); const out = []; let bad = 0;
  const S = []; for (const [L, f] of G.world.floors) { if (!Ls.includes(L)) continue; const g = f.grid, at = []; // every few of the cells something stands in
    for (let sz = Math.floor(g.Z0 * 5); sz < g.Z1 * 5; sz += 2) for (let sx = Math.floor(g.X0 * 5); sx < g.X1 * 5; sx += 2) if (g.in(sx, sz)) { const i = g.si(sx, sz); if (g.k[i] === 7 && g.hi0[i] - g.lo0[i] > 0.3) at.push([L, (sx + 0.5) / 5, (sz + 0.5) / 5]); }
    const n = Math.max(1, Math.floor(at.length / 45)); for (let i = 0; i < at.length; i += n) S.push(at[i]); }
  const free = (who, L) => { const g = G.world.floors.get(L).grid, c = g.collide(who.x, who.z, 0.22); return Math.hypot(c[0] - who.x, c[1] - who.z) < 0.05 && Math.abs(who.y - L * 4) < 0.3; };
  for (const [L, x, z] of S) { const s = JSON.parse(raw); Object.assign(s.p, { x, y: L * 4, z }); s.pa = null; const base = G.Save.now(); s.pa = base.pa; Object.assign(s.pa, { x: x + 0.1, y: L * 4, z }); G.Save.apply(s);
    const p = G.player.pos, q = G.partner.pos, a = free(p, L), b = free(q, L), m = Math.hypot(p.x - x, p.z - z), n = Math.hypot(q.x - x, q.z - z); for (let i = 0; i < 20; i++) G.game.sim(0.1); const b2 = free(q, Math.round(q.y / 4)); if (!a || !b2 || m > 3.2 || n > 3.2) bad++;
    if (!a || !b2 || m > 2.5 || n > 2.5 || S.length < 12) out.push(`${L} ${x},${z}: you ${a ? 'free' : 'STUCK'} ${m.toFixed(1)} m away, Clyde ${b ? 'free' : 'stuck at first,'} ${b2 ? 'free' : 'STUCK'} after 2 s, ${n.toFixed(1)} m`); }
  return out.join('\n') + '\n' + (bad ? bad + ' FAIL' : 'PASS') + ' ' + S.length + ' places';
}, [raw, L0.length ? L0 : [-1]]))); process.exit(0);
