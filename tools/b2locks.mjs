// B2's locks on the floor as built: from either stairwell, can you get into the generator room without its key, or into
// Fuel Storage without coming down the hatch from B1? Floods the floor's own walk map, going through a door only from a
// side it opens from; then tries the locked doors for real, from both sides. Also: every room can be reached, how far
// it is, and which rooms have only one way in.
// usage: npm run dev && CHROME_PATH=... node tools/b2locks.mjs      (about 15 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G, L = -2, f = G.world.floors.get(L), g = f.grid, rows = [], fails = [], N = g.SW * g.SH;
  G.game.startHeadless(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false);
  const doors = f.doors.map((d) => ({ d, name: d.name || d.kind, x: d.mid.x, z: d.mid.z, x0: d.axis === 'x' ? d.a0 : d.c - 0.5, x1: d.axis === 'x' ? d.a1 : d.c + 0.5, z0: d.axis === 'x' ? d.c - 0.5 : d.a0, z1: d.axis === 'x' ? d.c + 0.5 : d.a1 }));
  const at = new Int16Array(N).fill(-1); // which door's opening a subcell is in
  doors.forEach((q, i) => { for (let sz = Math.floor(q.z0 / .2 + .5); sz < q.z1 / .2; sz++) for (let sx = Math.floor(q.x0 / .2 + .5); sx < q.x1 / .2; sx++) if (g.in(sx, sz)) at[g.si(sx, sz)] = i; });
  const opens = (q, x, z, key) => { const K = q.d.lock; if (!K) return true; const s = q.d.sideOf(x, z); if (K.type === 'key') return key; if (K.type === 'oneway' || K.type === 'thumb') return s === K.side; return false; };
  const flood = (x, z, { key = false, shut = -1 } = {}) => {
    const w = g.nearestWalkable(x, z, 1.5), D = new Int32Array(N).fill(-1), Q = [w]; D[g.si(w[0], w[1])] = 0;
    for (let h = 0; h < Q.length; h++) { const [a, b] = Q[h], i = g.si(a, b);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + dx, d = b + dz; if (!g.in(c, d)) continue; const j = g.si(c, d); if (D[j] >= 0 || !g.walk[j]) continue;
        const k = at[j]; if (k >= 0 && at[i] !== k && (k === shut || !opens(doors[k], (a + .5) * .2, (b + .5) * .2, key))) continue; D[j] = D[i] + 1; Q.push([c, d]); } }
    return { D, n: Q.length, to: (X, Z) => { const q = g.nearestWalkable(X, Z, 2); const v = q ? D[g.si(q[0], q[1])] : -1; return v < 0 ? null : Math.round(v * 0.2); } };
  };
  const ROOMS = { 'generator room': [36, 9], 'fuel storage': [44, 14], electrical: [6, 5], office: [22, 5], 'boiler room': [9, 21], 'cooling plant': [10.5, -9.9], 'west tunnel': [8, -1.6], 'middle tunnel': [20, -7], 'past the fire door': [27, -7], 'water tanks': [23, -4.2], 'pipe store': [21, -11], 'street mains': [28, -12.4], 'old storage, west bay': [36, -8], 'old storage, middle bay': [40.6, -7], 'old storage, east bay': [45, -9.8], 'east tunnel': [38, -1.5], cages: [20, 30], 'pump room': [40, 30], 'riser room': [44, 21] };
  const S = G.world.stairs.map((s) => s.place);
  for (const s of S) {
    const [x, z] = s.floorPt, no = flood(x, z), yes = flood(x, z, { key: true });
    if (no.to(...ROOMS['generator room']) !== null) fails.push(`from ${s.name}, without the key, you can walk into the generator room`);
    for (const [k, F] of [['without', no], ['with', yes]]) if (F.to(...ROOMS['fuel storage']) !== null) fails.push(`from ${s.name}, ${k} the key, you can walk into Fuel Storage on B2`);
    if (yes.to(...ROOMS['generator room']) === null) fails.push(`from ${s.name}, with the key, you can't get to the generator room`);
    for (const [n, p] of Object.entries(ROOMS)) if (n !== 'fuel storage' && yes.to(...p) === null) fails.push(`from ${s.name}, no way to ${n}`);
    rows.push(`from ${s.name}, metres to walk: ` + Object.entries(ROOMS).map(([n, p]) => `${n} ${yes.to(...p) ?? 'no'}`).join(', '));
  }
  // from the bottom of the hatch: out of Fuel Storage, and on to the generator
  const F = flood(45.8, 15.5, { key: true }); if (F.to(...ROOMS['generator room']) === null) fails.push('from the bottom of the hatch you can\'t get to the generator room with the key');
  // rooms with one way in: shut each door in turn
  const base = flood(...S[0].floorPt, { key: true }), one = [];
  doors.forEach((q, k) => { const F = flood(...S[0].floorPt, { key: true, shut: k }); for (const [n, p] of Object.entries(ROOMS)) if (base.to(...p) !== null && F.to(...p) === null) one.push(`${n} (by ${q.x.toFixed(1)},${q.z.toFixed(1)})`); });
  rows.push('one way in only: ' + ([...new Set(one)].join(', ') || 'none'));
  // the doors themselves
  const p = G.player; for (const [x, z, inside, out] of [[29.5, 10.5, 'key', 'key'], [40.5, 0.5, [40.5, 1.6], [40.5, -0.6]], [34.5, 12.5, [34.5, 11.4], [34.5, 13.6]], [40.5, 15.5, [41.6, 15.5], [39.4, 15.5]]]) {
    const q = doors.find((o) => Math.hypot(o.x - x, o.z - z) < 0.6); if (!q) { fails.push(`no door at ${x},${z}`); continue; }
    const tryIt = (at) => { q.d.setAngle(0); q.d.target = 0; G.game.tp(at[0], -8, at[1], 0, 0); q.d.interactable.use(); const o = q.d.isOpen || Math.abs(q.d.target) > 0.1; const l = q.d.lock; if (o) { q.d.setAngle(0); q.d.target = 0; } return [o, l]; };
    if (inside === 'key') { const K = q.d.lock; if (!K || K.type !== 'key' || K.id !== 'genkey') fails.push('the generator room door is not on its key'); if (tryIt([28.3, 10.5])[0]) fails.push('the generator room door opens without the key'); continue; }
    if (tryIt(out)[0]) fails.push(`the one-way door at ${x},${z} opens from outside`);
    if (!tryIt(inside)[0]) fails.push(`the one-way door at ${x},${z} doesn't open from inside`);
  }
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => console.log('  FAIL ' + s)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
