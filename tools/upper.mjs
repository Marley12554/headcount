// One floor as built (tools/upper.mjs 11 for the floor numbered 11): everything on it that can be used is reached from every
// way in, what a single shut door or blocked gap cuts off, how far you can see from where you stand, and it, walking
// between spots all over the floor.
// usage: npm run dev && CHROME_PATH=... node tools/upper.mjs <floor> [<floor> ...]      (about 40 s each)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0;
await ev(() => { const G = __G; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update0 = G.monster.update; G.monster.update = () => {}; if (G.partner) G.partner.enable(false); });
for (const n of process.argv.slice(2).map(Number)) {
  const r = await ev((L) => {
    const G = __G, f = G.world.floors.get(L), g = f.grid, N = g.SW * g.SH, rows = [], fails = [], P = G.player;
    const shutBy = f.doors.filter((d) => d.lock && !d.isOpen), gate = new Int16Array(N).fill(-1), gates = []; // gates: doorways and flaps, each one thing that could be shut or stood in
    const cellsOf = (axis, c, a0, a1) => { const o = []; const X = axis === 'x'; for (let sz = Math.floor((X ? c - .5 : a0) * 5 + .5); sz < (X ? c + .5 : a1) * 5; sz++) for (let sx = Math.floor((X ? a0 : c - .5) * 5 + .5); sx < (X ? a1 : c + .5) * 5; sx++) if (g.in(sx, sz)) o.push(g.si(sx, sz)); return o; };
    for (const d of f.doors) gates.push({ name: `door ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}`, d, locked: shutBy.includes(d), c: cellsOf(d.axis, d.c, d.a0, d.a1) });
    for (const s of g.sheetCells || []) if (s.ch === 'q') gates.push({ name: `flap ${s.cx + .5},${s.cz + .5}`, c: cellsOf(s.axis, (s.axis === 'x' ? s.cz : s.cx) + .5, s.axis === 'x' ? s.cx : s.cz, (s.axis === 'x' ? s.cx : s.cz) + 1) });
    gates.forEach((q, i) => q.c.forEach((k) => { gate[k] = i; }));
    const flood = (x, z, shut = -1) => { const w = g.nearestWalkable(x, z, 1.5), D = new Int32Array(N).fill(-1), Q = [w]; D[g.si(...w)] = 0;
      for (let h = 0; h < Q.length; h++) { const [a, b] = Q[h], i = g.si(a, b); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + u, d = b + v; if (!g.in(c, d)) continue; const j = g.si(c, d); if (D[j] >= 0 || !g.walk[j] || (gate[j] >= 0 && (gate[j] === shut || gates[gate[j]].locked))) continue; D[j] = D[i] + 1; Q.push([c, d]); } }
      return { D, Q }; };
    const IN = G.world.stairs.filter((s) => s.place.has(L)).map((s) => ({ name: s.place.name, at: s.place.floorPt })); if (L < 12) IN.push({ name: 'the lift', at: [24.5, 12.4] });
    const F = flood(...IN[0].at); for (const w of IN) { const q = g.nearestWalkable(...w.at, 1.5); if (F.D[g.si(...q)] < 0) fails.push(`${w.name} and ${IN[0].name} are cut off from each other`); }
    let all = 0; for (let i = 0; i < N; i++) if (g.walk[i]) all++; rows.push(`${Math.round(F.Q.length * .04)} m2 to walk on, ${Math.round((all - F.Q.length) * .04)} m2 behind locks or closed in; locked: ${gates.filter((q) => q.locked).map((q) => q.name).join(', ') || 'none'}`);
    // everything usable, from where you can stand
    let ok = 0; const no = [];
    for (const it of G.interact.items) { if (it.level !== L || it.anyLevel || it.anyZone || (it.enabled && !it.enabled())) continue; const q = typeof it.pos === 'function' ? it.pos() : it.pos; let hit = false;
      for (const R of [.7, .95, 1.2, 1.45, .5]) { for (let k = 0; k < 24 && !hit; k++) { const a = k / 24 * 6.283, x = q.x + Math.sin(a) * R, z = q.z + Math.cos(a) * R, i = g.si(Math.floor(x * 5), Math.floor(z * 5)); if (!(F.D[i] >= 0)) continue; for (const cr of [false, true]) { G.game.tp(x, f.y, z); P.crouching = cr; P.eye = cr ? 1 : 1.62; G.game.aim(q.x, q.y, q.z); P.updateCamera(0); G.interact.update(0); if (G.interact.target === it) { hit = true; break; } } } if (hit) break; }
      if (hit) ok++; else no.push(`${it.itemName || it.hint || 'something'} at ${q.x.toFixed(1)},${(q.y - f.y).toFixed(1)},${q.z.toFixed(1)}`); }
    P.crouching = false; P.eye = 1.62; rows.push(`${ok} usable things reached from the ways in; not (locked away, or a fault): ${no.join('; ') || 'none'}`);
    // what one shut door, or one person in a gap, cuts off
    const one = []; gates.forEach((q, i) => { if (q.locked) return; const n = (F.Q.length - flood(...IN[0].at, i).Q.length - q.c.length) * .04; if (n > 5) one.push(`${q.name} ${Math.round(n)} m2`); }); rows.push('only one way in: ' + (one.join(', ') || 'none'));
    const V = []; for (let i = 0; i < F.Q.length; i += 29) { const [a, b] = F.Q[i], x = (a + .5) * .2, z = (b + .5) * .2; let m = 0; for (let k = 0; k < 48; k++) { const t = k / 48 * 6.2832, dx = Math.cos(t), dz = Math.sin(t); let lo = 0; for (let d = 1; d < 60; d += .5) { if (!f.inside(x + dx * d, z + dz * d) || g.losBlocked(x + dx * lo, 1.6, z + dz * lo, x + dx * d, 1.6, z + dz * d)) break; lo = d; } if (lo > m) m = lo; } V.push([m, x, z]); }
    V.sort((a, b) => a[0] - b[0]); const top = V[V.length - 1]; rows.push(`longest view: typical ${V[V.length >> 1][0]} m, over 25 m from ${Math.round(V.filter((v) => v[0] > 25).length / V.length * 100)}% of spots, worst ${top[0]} m from ${top[1].toFixed(1)},${top[2].toFixed(1)}`);
    // it walks between spots all over the floor
    const mo = G.monster, br = mo.brain; let a0 = 7; const rnd = () => { a0 = (a0 * 16807) % 2147483647; return a0 / 2147483647; }; let far = 0, stuck = 0, noWay = 0, slow = 0; const own = gates.findIndex((q) => q.d && q.d.monsterOk === false && !q.d.isOpen); // (a room it can't open yet isn't somewhere it walks)
    const nav = (own < 0 ? F : flood(...IN[0].at, own)).Q.filter(([a, b]) => { const w = g.nearestWalkable((a + .5) * .2, (b + .5) * .2, .1); return !!w; });
    const spot = () => { const [a, b] = nav[(rnd() * nav.length) | 0]; return [(a + .5) * .2, (b + .5) * .2]; }; G.game.tp(45.4, 0, 8.5, 0, 0);
    for (let k = 0; k < 24; k++) { const [x, z] = spot(), [u, v] = spot(); mo.active = true; mo.appear(L, x, z, 0); br.where = 'floor'; if (!br.go({ where: 'floor', level: L, x: u, z: v }, { speed: 2.2 })) { noWay++; fails.push(`it has no way from ${x.toFixed(1)},${z.toFixed(1)} to ${u.toFixed(1)},${v.toFixed(1)}`); continue; } let t = 0, more = true; for (; t < 90 && more; t += 1 / 30) { more = br.walk(1 / 30); G.world.update(1 / 30); G.t += 1 / 30; if (!br.legs || br.li >= br.legs.length) break; } const e = Math.hypot(mo.pos.x - u, mo.pos.z - v); if (e > 1.6) { stuck++; fails.push(`it got stuck at ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} going to ${u.toFixed(1)},${v.toFixed(1)}`); } }
    mo.active = false; rows.push(`it walked 24 ways across the floor: ${stuck} stuck, ${noWay} with no way`);
    return { rows, fails };
  }, n - 1);
  console.log(`floor ${n}:`); r.rows.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => console.log('  FAIL ' + s)); bad += r.fails.length;
}
console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
