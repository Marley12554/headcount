// How a floor hangs together, as built: how much of it can be walked to from Stair A's door, what each door shuts off if
// you stand in it (rooms with one way in), and how far you can see from where you stand, doors shut.
// usage: npm run dev && CHROME_PATH=... node tools/floorways.mjs 3 [level ...]      (about 20 s a floor)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
for (const L of process.argv.slice(2).map(Number)) {
  const r = await ev((L) => {
    const G = __G, f = G.world.floors.get(L), g = f.grid, N = g.SW * g.SH, at = new Int16Array(N).fill(-1), out = [];
    f.doors.forEach((d, i) => { const X = d.axis === 'x'; for (let sz = Math.floor((X ? d.c - 0.5 : d.a0) * 5 + .5); sz < (X ? d.c + 0.5 : d.a1) * 5; sz++) for (let sx = Math.floor((X ? d.a0 : d.c - 0.5) * 5 + .5); sx < (X ? d.a1 : d.c + 0.5) * 5; sx++) if (g.in(sx, sz)) at[g.si(sx, sz)] = i; });
    const flood = (shut) => { const w = g.nearestWalkable(...G.world.stairs[0].place.floorPt, 1.5), S = new Uint8Array(N), Q = [w]; S[g.si(...w)] = 1;
      for (let h = 0; h < Q.length; h++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = Q[h][0] + a, d = Q[h][1] + b; if (!g.in(c, d)) continue; const j = g.si(c, d); if (S[j] || !g.walk[j] || (shut >= 0 && at[j] === shut)) continue; S[j] = 1; Q.push([c, d]); } return { S, Q }; };
    const F = flood(-1); let all = 0; for (let i = 0; i < N; i++) if (g.walk[i] && f.inside(((i % g.SW) + g.X0 * 5 + .5) / 5, (((i / g.SW) | 0) + g.Z0 * 5 + .5) / 5)) all++;
    out.push(`walkable ${(all / 25).toFixed(0)} m2, ${(F.Q.length / all * 100).toFixed(1)}% of it reached from Stair A's door`);
    const lost = []; for (let i = 0; i < N; i++) if (g.walk[i] && !F.S[i]) { const x = (i % g.SW) + g.X0 * 5, z = ((i / g.SW) | 0) + g.Z0 * 5; if (f.inside(x / 5, z / 5) && !lost.some((q) => Math.hypot(q[0] - x / 5, q[1] - z / 5) < 4)) lost.push([x / 5, z / 5]); }
    if (lost.length) out.push('  not reached near: ' + lost.map((q) => q.map((v) => v.toFixed(1)).join(',')).join('  '));
    const one = []; f.doors.forEach((d, i) => { const n = F.Q.length - flood(i).Q.length; if (n > 150) one.push(`${(n / 25).toFixed(0)} m2 behind the door at ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}`); });
    out.push('one way in: ' + (one.join('; ') || 'none'));
    const V = []; for (let i = 0; i < F.Q.length; i += 23) { const x = (F.Q[i][0] + .5) * .2, z = (F.Q[i][1] + .5) * .2; let m = 0; for (let k = 0; k < 48; k++) { const dx = Math.cos(k * Math.PI / 24), dz = Math.sin(k * Math.PI / 24); let lo = 0; for (let d = 1; d < 60; d += 0.5) { if (!f.inside(x + dx * d, z + dz * d) || g.losBlocked(x + dx * lo, 1.6, z + dz * lo, x + dx * d, 1.6, z + dz * d)) break; lo = d; } m = Math.max(m, lo); } V.push(m); }
    V.sort((a, b) => a - b); out.push(`longest view: typical ${(V[V.length >> 1] * 3.281).toFixed(0)} ft, worst ${(V[V.length - 1] * 3.281).toFixed(0)} ft, over 82 ft from ${(V.filter((v) => v > 25).length / V.length * 100).toFixed(0)}% of spots`);
    return out;
  }, L);
  console.log(`level ${L}`); r.forEach((s) => console.log('  ' + s));
}
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(0);
