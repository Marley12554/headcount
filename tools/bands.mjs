// The walls' painted bands (a colour for each side of a floor): one only ends at a corner, a door frame or a column, never part way
// along a wall. Lists every upright line where two kinds of wall meet in the same plane.
// usage: npm run dev && NO_DRAW=1 NO_TREES=1 CHROME_PATH=... node tools/bands.mjs [levels...]
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const L = process.argv.slice(2).map(Number);
const out = await ev((L) => {
  const res = []; // (only where you could stand on both sides of the line and see it)
  const open_ = (g, x, z) => { const i = g.si(Math.floor(x * 5), Math.floor(z * 5)), c = g.ch(Math.floor(x), Math.floor(z)); return !g.rend[i] && g.in(Math.floor(x * 5), Math.floor(z * 5)) && !'sXv '.includes(c); };
  for (const [l, f] of __G.world.floors) {
    if (L.length && !L.includes(l)) continue; const at = new Map();
    for (const m of f.group.children) {
      if (!m.isMesh || !m.userData.wall || /^(frame|facade)/.test(m.userData.wall)) continue; const p = m.geometry.attributes.position, n = m.geometry.attributes.normal;
      for (let i = 0; i < p.count; i += 4) {
        if (Math.abs(n.getY(i)) > 0.1) continue; let a0 = 1e9, a1 = -1e9, y0 = 1e9, y1 = -1e9; const nx = Math.round(n.getX(i)), nz = Math.round(n.getZ(i));
        for (let k = i; k < i + 4; k++) { const a = nx ? p.getZ(k) : p.getX(k), y = p.getY(k); a0 = Math.min(a0, a); a1 = Math.max(a1, a); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (y0 > 1) continue; const c = nx ? p.getX(i) : p.getZ(i);
        for (const [a, e] of [[a0, 1], [a1, 0]]) { const k = [nx, nz, c.toFixed(2), a.toFixed(2)].join(); if (!at.has(k)) at.set(k, []); at.get(k).push([e, m.userData.wall, a]); }
      }
    }
    for (const [k, v] of at) for (const [e, w, a] of v) if (!e) for (const [e2, w2] of v) if (e2 && w2 !== w) { const [nx, nz, c] = k.split(',').map(Number); if (![-0.1, 0.1].every((t) => open_(f.grid, nx ? c + nx * 0.1 : a + t, nx ? a + t : c + nz * 0.1))) continue; res.push(`${l} ${nx ? `x ${c} z ${a.toFixed(1)}` : `z ${c} x ${a.toFixed(1)}`} (${k.split(',').slice(0, 2)}): ${w} | ${w2}${(f.columns || []).some((q) => Math.abs(q[0] - (nx ? c : a)) < 0.3 && Math.abs(q[1] - (nx ? a : c)) < 0.3) ? '  (column)' : ''}`); }
  }
  return res;
}, L);
// not seen: inside the lift shafts' walls. And the lobby's stone ends where its counter meets the wall
const FINE = ['-1 x 29.4 z 14.0', '-1 x 22 z 23.0', '0 x 22 z 23.0', '0 x 47.4 z 14.0', '0 x 29.6 z 14.0'];
const bad = out.filter((s) => !s.endsWith('(column)') && !FINE.some((q) => s.startsWith(q + ' ')));
console.log(out.join('\n')); console.log(bad.length ? `FAIL ${bad.length} bands end part way along a wall` : `all ok`);
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad.length ? 1 : 0);
