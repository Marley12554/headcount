// Stair B skips nothing. Tries every open floor's stair doors for real, from both sides, holding every mix of the things
// that open doors, and asks the real lift where it goes. From that it walks every order you could do things in, once
// with Stair A alone and once with both, and compares: nothing may be reached holding less than Stair A already allowed,
// and nowhere, holding anything, may you be stuck or cut off from something you still need. Also floods each floor: from
// Stair B's door you can walk to Stair A's, the lift and what the floor holds, and to its landing on every storey.
// usage: npm run dev && CHROME_PATH=... node tools/stairlocks.mjs      (about 30 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const D = await ev(() => {
  const G = __G, fails = [], rows = [], LV = [...G.world.floors.keys()], TW = G.tower, KEYS = ['card2', 'badge3', 'crowbar', 'maint', 'power'];
  G.game.startHeadless(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false);
  const hold = (m) => { KEYS.forEach((k, i) => { const on = !!(m >> i & 1); if (k === 'maint' || k === 'power') G.setFlag(k, on); else { G.take(k); if (on) G.give(k, k); } }); };
  const doors = {}, lift = {};
  for (const w of G.world.stairs) for (let L = w.place.min; L <= w.place.max; L++) {
    const d = w.door(L), id = w.place.id + L, orig = d.lock, t = doors[id] = { out: [], in: [] };
    for (let m = 0; m < 16; m++) { hold(m);
      for (const [dir, at] of [['out', w.place.floorPt], ['in', w.place.landPt]]) {
        d.lock = orig ? { ...orig } : null; d.setAngle(0); d.target = 0; G.game.tp(at[0], L * 4, at[1], 0, 0);
        const it = d.interactable; let ok;
        // (jammed and chained doors give to the crowbar only, by holding the button: see setupPry)
        if (it.hold > 0) { it.onHoldStart(); it.use(); ok = !d.lock; } else { it.use(); ok = d.isOpen || Math.abs(d.target) > 0.1; }
        t[dir].push(ok ? 1 : 0);
      } }
    d.lock = orig; d.setAngle(0); d.target = 0;
    if (!LV.includes(L) && (t.in.includes(1) || t.out.includes(1))) fails.push(`${id}: a floor that isn't built opens`);
  }
  const e = G.world.elev; for (let m = 0; m < 32; m++) { hold(m); lift[m] = LV.filter((L) => e.allowed(L)); } hold(0);
  // each floor's walk map, doors on the floor taken as open
  for (const L of LV) { const w = G.world.stairs[1]; if (!w.place.has(L)) continue; const g = G.world.floors.get(L).grid;
    const s = g.nearestWalkable(...w.place.floorPt, 0.8); if (!s) { fails.push(`${L}: can't stand outside Stair B's door`); continue; }
    const seen = new Uint8Array(g.SW * g.SH), Q = [s]; seen[g.si(...s)] = 1; for (let h = 0; h < Q.length; h++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = Q[h][0] + a, d = Q[h][1] + b; if (!g.in(c, d)) continue; const i = g.si(c, d); if (!seen[i] && g.walk[i]) { seen[i] = 1; Q.push([c, d]); } }
    const to = (n, x, z, r = 1) => { const q = g.nearestWalkable(x, z, r); if (!q || !seen[g.si(...q)]) fails.push(`${L}: no way on foot from Stair B to ${n}`); };
    to('Stair A', ...G.world.stairs[0].place.floorPt); if (TW.LIFT.includes(L)) to('the lift', 24.5, 12.4);
    let all = 0; for (let i = 0; i < seen.length; i++) if (g.walk[i]) all++; rows.push(`${L}: ${Math.round(Q.length / all * 100)}% of the floor's walkable cells reached from Stair B on foot`); }
  // and up and down the shaft itself, floor by floor
  const p = G.player, w = G.world.stairs[1]; for (let L = w.place.min; L <= w.place.max; L++) { const [x, z] = w.place.landPt, y = w.ground(x, z, L * 4 + 0.1); if (Math.abs(y - L * 4) > 0.05) fails.push(`${L}: no landing in Stair B (${y})`); }
  return { TW: { CLAIMS: TW.CLAIMS, RECORDS: TW.RECORDS, PEOPLE: TW.PEOPLE, DATA: TW.DATA, ROOF: TW.ROOF, LIFT: TW.LIFT }, doors, lift, LV, KEYS, fails, rows };
});
const { TW, doors, lift, LV, KEYS, fails, rows } = D, K = Object.fromEntries(KEYS.map((k, i) => [k, 1 << i]));
// what each floor gives (and what it takes to get it: B2's power needs nothing kept, 11's crowbar lies on the scaffold)
const GIVES = { [-2]: [['power', 0]], [TW.CLAIMS]: [['card2', 0]], [TW.RECORDS]: [['badge3', 0]], [TW.PEOPLE]: [['crowbar', 0]], [TW.DATA]: [['maint', 0]] };
const BIG = [...LV];
// a state: where (a floor, or a stairwell), what you hold, and which stair doors you have left unlocked behind you
const walk = (stairs, drop = null) => {
  const ids = []; for (const s of stairs) for (const L of LV) if (doors[s + L]) ids.push(s + L); const bit = Object.fromEntries(ids.map((d, i) => [d, i]));
  const key = (q) => q.at + '|' + q.m + '|' + q.o, seen = new Map(), Q = [{ at: 0, m: 0, o: 0 }]; seen.set(key(Q[0]), 0); const next = [[]];
  const persist = { };
  for (let h = 0; h < Q.length; h++) { const q = Q[h], out = [];
    const go = (at, m, o) => { const n = { at, m, o }, k = key(n); if (!seen.has(k)) { seen.set(k, Q.length); Q.push(n); next.push([]); } out.push(seen.get(k)); };
    if (typeof q.at === 'number') {
      for (const [it, need] of GIVES[q.at] || []) if (it !== drop && (q.m & need) === need && !(q.m & K[it])) go(q.at, q.m | K[it], q.o);
      for (const s of stairs) { const d = doors[s + q.at]; if (d && (q.o >> bit[s + q.at] & 1 || d.out[q.m & 15])) go(s, q.m, q.o | 1 << bit[s + q.at]); }
      if (TW.LIFT.includes(q.at) && (q.m & K.power)) for (const L of lift[q.m]) if (L !== q.at) go(L, q.m, q.o);
    } else for (const L of LV) { const id = q.at + L, d = doors[id]; if (d && (q.o >> bit[id] & 1 || d.in[q.m & 15])) go(L, q.m, q.o | (d.out[q.m & 15] || L === TW.PEOPLE ? 1 << bit[id] : 0)); }
    next[h] = out; }
  return { Q, next };
};
const least = (W) => { const r = {}; for (const q of W.Q) if (typeof q.at === 'number') (r[q.at] = r[q.at] || new Set()).add(q.m); return r; };
const canReach = (W, goal) => { const back = W.Q.map(() => []); W.next.forEach((o, i) => o.forEach((j) => back[j].push(i))); const ok = new Uint8Array(W.Q.length), S = []; W.Q.forEach((q, i) => { if (goal(q)) { ok[i] = 1; S.push(i); } }); while (S.length) for (const j of back[S.pop()]) if (!ok[j]) { ok[j] = 1; S.push(j); } return ok; };
const names = (m) => KEYS.filter((k) => m & K[k]).join('+') || 'nothing', FL = (L) => (L === TW.ROOF ? 'roof' : L < 0 ? 'B' + -L : L === 0 ? 'L' : String(L + 1));
for (const drop of [null, 'power', 'card2', 'badge3', 'crowbar', 'maint']) {
  const A = walk(['A'], drop), AB = walk(['A', 'B'], drop), a = least(A), b = least(AB); let extra = 0;
  for (const L of LV) for (const m of b[L] || []) if (![...(a[L] || [])].some((n) => (n & m) === n)) { extra++; fails.push(`with Stair B you can be on ${FL(L)} holding ${names(m)}, which Stair A never let you${drop ? ' (without the ' + drop + ')' : ''}`); }
  rows.push(`${drop ? 'never finding the ' + drop : 'everything to find'}: ${A.Q.length} states by Stair A alone, ${AB.Q.length} by both, ${extra} new ways in; floors reached: ${LV.filter((L) => b[L]).map(FL).join(' ')}`);
  if (drop) continue;
  for (const [what, goal] of [['the roof', (q) => q.at === TW.ROOF], ['the lobby', (q) => q.at === 0], ...['card2', 'badge3', 'crowbar', 'maint', 'power'].map((k) => ['holding the ' + k, (q) => q.m & K[k]])]) { const ok = canReach(AB, goal), bad = AB.Q.filter((q, i) => !ok[i]); if (bad.length) fails.push(`${bad.length} places you can get to with no way on to ${what}, the first: ${bad[0].at} holding ${names(bad[0].m)}`); }
}
for (const s of ['A', 'B']) rows.push(`Stair ${s}, opens from the stairs holding: ` + LV.filter((L) => doors[s + L]).map((L) => { const l = doors[s + L].in, i = l.map((v, m) => (v ? m : -1)).filter((m) => m >= 0); return `${FL(L)} ${!i.length ? 'never' : names(i.sort((x, y) => x - y)[0]) + (l[8] && !l[0] ? ' (or maint)' : '')}`; }).join(', '));
rows.forEach((s) => console.log('  ' + s)); fails.forEach((s) => console.log('  FAIL ' + s)); console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(fails.length ? 1 : 0);
