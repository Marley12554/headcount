// runs saved standing where furniture stands now: you and Clyde have to come back somewhere free, in the same room
import { open } from './harness.mjs'; import fs from 'fs'; const raw = JSON.parse(fs.readFileSync('tools/old-save.json')).o['headcount.run']; const { ev } = await open({ w: 320, h: 180 });
console.log((await ev(async (raw) => {
  const G = __G; G.game.startHeadless(); G.game.frame = () => {}; G.partner.enable(true); const out = []; let bad = 0;
  const S = [[-1, 25.6, 1.03], [-1, 25.75, 1.85], [-1, 40.6, -14.96], [-1, 39.42, -14.98], [-1, 47, -5], [-1, 46.1, -4.8], [-1, 47.06, -7], [-1, 42.13, -9], [-1, 34.65, -4.15], [-1, 25.5, 28.9], [-1, 15.8, 28.85], [-1, 21.2, 34], [-1, 44, 28.9], [-1, 14.7, -9.9],
    [0, 6, 4.05], [0, 6, 6.95], [0, 40, 1.5], [0, 40, 2.75], [0, 0.92, 18.4], [0, 9.95, 22], [0, 9.95, 23.3], [0, 40.2, 23.07], [0, 47, 11.2], [0, 45.95, 11.2], [1, 1.05, 10.9], [1, 1.05, 9.25], [1, 29.95, 32.7], [2, 3, 3.9]];
  const free = (who, L) => { const g = G.world.floors.get(L).grid, c = g.collide(who.x, who.z, 0.22); return Math.hypot(c[0] - who.x, c[1] - who.z) < 0.05 && Math.abs(who.y - L * 4) < 0.3; };
  for (const [L, x, z] of S) { const s = JSON.parse(raw); Object.assign(s.p, { x, y: L * 4, z }); s.pa = null; const base = G.Save.now(); s.pa = base.pa; Object.assign(s.pa, { x: x + 0.1, y: L * 4, z }); G.Save.apply(s);
    const p = G.player.pos, q = G.partner.pos, a = free(p, L), b = free(q, L), m = Math.hypot(p.x - x, p.z - z), n = Math.hypot(q.x - x, q.z - z); for (let i = 0; i < 20; i++) G.game.sim(0.1); const b2 = free(q, Math.round(q.y / 4)); if (!a || !b2 || m > 2.5 || n > 2.5) bad++;
    out.push(`${L} ${x},${z}: you ${a ? 'free' : 'STUCK'} ${m.toFixed(1)} m away, Clyde ${b ? 'free' : 'stuck at first,'} ${b2 ? 'free' : 'STUCK'} after 2 s, ${n.toFixed(1)} m`); }
  return out.join('\n') + '\n' + (bad ? bad + ' FAIL' : 'PASS');
}, raw))); process.exit(0);
