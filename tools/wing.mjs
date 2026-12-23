// The lobby's back wing as built: every room can be reached and has a second way round, nothing opens to the outside
// but the side door, and how far you can see across the lobby from where you stand.
// usage: npm run dev && CHROME_PATH=... node tools/wing.mjs      (about 20 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G, f = G.world.floors.get(0), g = f.grid, N = g.SW * g.SH, rows = [], fails = [];
  const doors = f.doors.map((d) => ({ name: d.name || d.kind, x: d.mid.x, z: d.mid.z, d }));
  const at = new Int16Array(N).fill(-1);
  doors.forEach((q, i) => { const X = q.d.axis === 'x'; for (let sz = Math.floor((X ? q.d.c - 0.5 : q.d.a0) * 5 + .5); sz < (X ? q.d.c + 0.5 : q.d.a1) * 5; sz++) for (let sx = Math.floor((X ? q.d.a0 : q.d.c - 0.5) * 5 + .5); sx < (X ? q.d.a1 : q.d.c + 0.5) * 5; sx++) if (g.in(sx, sz)) at[g.si(sx, sz)] = i; });
  const flood = (x, z, shut = -1) => {
    const w = g.nearestWalkable(x, z, 1.5), D = new Int32Array(N).fill(-1), Q = [w]; D[g.si(w[0], w[1])] = 0;
    for (let h = 0; h < Q.length; h++) { const [a, b] = Q[h], i = g.si(a, b); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + dx, d = b + dz; if (!g.in(c, d)) continue; const j = g.si(c, d); if (D[j] >= 0 || !g.walk[j] || (shut >= 0 && at[j] === shut)) continue; D[j] = D[i] + 1; Q.push([c, d]); } }
    return { D, Q, to: (X, Z) => { const q = g.nearestWalkable(X, Z, 2), v = q ? D[g.si(q[0], q[1])] : -1; return v < 0 ? null : Math.round(v * 0.2); } };
  };
  const ROOMS = { security: [5, 16], 'mail room': [5, 23], kitchen: [10.3, 34], cafe: [19.5, 34], lockers: [3, 40.5], 'back hall west': [12, 40], 'back hall east': [24, 40], 'service hall west': [10, 30], 'service hall east': [23, 30], loading: [36, 31], reception: [36, 19], wellness: [42, 26], 'elevator hall': [24, 11] };
  const F = flood(44, 8.5); rows.push('metres to walk from the side door: ' + Object.entries(ROOMS).map(([n, p]) => `${n} ${F.to(...p) ?? 'no'}`).join(', '));
  for (const [n, p] of Object.entries(ROOMS)) if (F.to(...p) === null) fails.push(`no way to ${n}`);
  for (const [a, b] of F.Q) { const x = (a + .5) * .2, z = (b + .5) * .2; if (!f.inside(x, z) && !(x > 47 && z > 7.7 && z < 9.3)) { fails.push(`you can walk out of the building at ${x.toFixed(1)},${z.toFixed(1)}`); break; } }
  const one = new Set(); doors.forEach((q, k) => { const S = flood(44, 8.5, k); for (const [n, p] of Object.entries(ROOMS)) if (S.to(...p) === null) one.add(`${n} (by the door at ${q.x.toFixed(1)}, ${q.z.toFixed(1)})`); });
  rows.push('one way in only: ' + ([...one].join(', ') || 'none'));
  // sight: from every fourth walkable spot, the farthest you see at eye height; doors shut
  const L = []; for (let i = 0; i < F.Q.length; i += 23) { const [a, b] = F.Q[i], x = (a + .5) * .2, z = (b + .5) * .2; let m = 0; for (let k = 0; k < 48; k++) { const t = k / 48 * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t); let lo = 0; for (let d = 1; d < 60; d += 0.5) { if (!f.inside(x + dx * d, z + dz * d) || g.losBlocked(x + dx * lo, 1.6, z + dz * lo, x + dx * d, 1.6, z + dz * d)) break; lo = d; } m = Math.max(m, lo); } L.push(m); }
  L.sort((a, b) => a - b); const ft = (v) => (v * 3.281).toFixed(0); rows.push(`longest view: typical ${ft(L[L.length >> 1])} ft, worst ${ft(L[L.length - 1])} ft, over ${L.length} spots`);
  return { rows, fails };
});
r.rows.forEach((l) => console.log(l)); r.fails.forEach((l) => console.log('FAIL ' + l)); console.log(r.fails.length ? `${r.fails.length} failed` : 'ok');
await close(r.fails.length ? 1 : 0);
