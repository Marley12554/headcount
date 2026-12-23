// The moving shelves on 8: the two things kept on them can only be got at down one particular aisle, so reach.mjs and
// upper.mjs, which don't turn the wheels, list both. This one turns them: from every aisle that can be open, can you walk
// in from the stairs and the lift, turn wheels you can stand at, walk down the aisle and get both, and walk out again?
// usage: npm run dev && CHROME_PATH=... node tools/shelves.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G, L = 7; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.update = () => {};
  const f = G.world.floors.get(L), g = f.grid, P = G.player, st = f.mobile, rows = [], fails = [];
  const at = (it) => (typeof it.pos === 'function' ? it.pos() : it.pos);
  const its = G.interact.items.filter((it) => it.level === L && !it.anyLevel);
  const near = (x, y, z) => its.filter((it) => { const p = at(it); return Math.hypot(p.x - x, p.y - f.y - y, p.z - z) < 0.12; });
  const wheel = (k) => its.find((it) => { const p = at(it), x = 0.7 + (k < st.gap ? k : k + 1) + 0.5; return Math.abs(p.x - x) < 0.05 && Math.abs(p.z - 9.12) < 0.05; });
  // walk from where you stand to a place this thing can be used from: found on the grid, then stepped with your own collision
  const step = (x, z) => { const c = g.collide(x, z, 0.3); return Math.hypot(c[0] - x, c[1] - z) < 0.02; };
  const goUse = (it, from) => {
    const N = g.SW * g.SH, D = new Int32Array(N).fill(-1), w = g.nearestWalkable(from[0], from[1], 1.5), Q = [w]; D[g.si(...w)] = g.si(...w);
    for (let h = 0; h < Q.length; h++) { const [a, b] = Q[h]; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + u, d = b + v; if (!g.in(c, d)) continue; const j = g.si(c, d); if (D[j] >= 0 || !g.walk[j] || !step((c + .5) * .2, (d + .5) * .2)) continue; D[j] = g.si(a, b); Q.push([c, d]); } }
    const q = at(it); let best = null;
    for (const [a, b] of Q) { const x = (a + .5) * .2, z = (b + .5) * .2, d = Math.hypot(x - q.x, z - q.z); if (d > 1.5 || d < .3) continue;
      G.game.tp(x, f.y, z); P.crouching = false; P.eye = 1.62; G.game.aim(q.x, q.y, q.z); P.updateCamera(0); G.interact.update(0);
      if (G.interact.target === it) { best = [x, z]; break; } }
    return best;
  };
  const wait = (s) => G.game.sim(s);
  const WAYS = { 'Stair A': G.world.stairs[0].place.floorPt, 'Stair B': G.world.stairs[1].place.floorPt, 'the lift': [24.5, 12.4] };
  const door = f.doors.find((d) => d.name === 'mobile'); rows.push(`the room's door: ${door.lock ? 'LOCKED' : 'not locked'}`);
  for (const d of f.doors) if (!d.lock) d.open(d.mid.x + 1, d.mid.z + 1); wait(2); // unlocked: pushed open the ordinary way
  // which wheels to turn: shortest list from each open aisle to the one wanted
  const next = (gap, i) => (i === 7 ? gap : gap <= i ? i + 1 : i);
  const plan = (a, b) => { const from = new Map([[a, null]]), Q = [a]; for (const s of Q) for (let i = 0; i < 10; i++) { const n = next(s, i); if (!from.has(n)) { from.set(n, [s, i]); Q.push(n); } } if (!from.has(b)) return null; const o = []; for (let s = b; from.get(s); s = from.get(s)[0]) o.unshift(from.get(s)[1]); return o; };
  const turnTo = (goal, start, tag) => { const p = plan(st.gap, goal); if (!p) { fails.push(`${tag}: no turns lead there`); return null; } let here = start;
    for (const i of p) { const it = wheel(i), s = it && goUse(it, here); if (!s) { fails.push(`${tag}: can't stand at wheel ${i + 1} with aisle ${st.gap} open`); return null; } it.use(); wait(2.6); here = s; }
    if (st.gap !== goal) { fails.push(`${tag}: aisle ${goal} didn't open (${st.gap})`); return null; } return [here, p.map((i) => i + 1)]; };
  const letter = its.find((it) => Math.abs(at(it).y - f.y - 1.41) < .03 && Math.abs(at(it).z - 3.35) < .02), box = its.find((it) => Math.abs(at(it).z - 5.6) < .02 && at(it).x > 9);
  if (!letter || !box) return { rows, fails: ['the letter or the box was not found'] };
  for (const [name, w] of Object.entries(WAYS)) for (const [what, it, aisle] of [['the letter', letter, 2], ['the box', box, 8]]) for (let g0 = 0; g0 <= 10; g0++) {
    const tag = `${what}, from ${name}, aisle ${g0} open first`;
    const pre = turnTo(g0, [7, 10.8], tag + ' (setting up)'); if (!pre) { if (g0 === 0) break; continue; }
    if (goUse(it, w) && st.gap !== aisle) fails.push(`${tag}: got at with the wrong aisle open`);
    const t = turnTo(aisle, w, tag); if (!t) continue;
    const s = goUse(it, t[0]); if (!s) { fails.push(`${tag}: aisle open but can't be used`); continue; }
    if (!goUse(wheel(aisle), s)) fails.push(`${tag}: no way back out`);
    if (g0 === 3) rows.push(`${tag}: wheels ${t[1].join(', ')}, used from ${s.map((v) => v.toFixed(1))}`);
  }
  // and take the thing in the box, for real
  const t = turnTo(8, WAYS['Stair A'], 'the badge'); if (t) { goUse(box, t[0]); box.use(); wait(2.5); G.ui.closeNote(); // (it reads the label out)
    const b = G.interact.items.find((i) => i.level === L && i.itemName === 'Yellow IT access badge'), s = b && b.enabled() && goUse(b, t[0]); if (s) { b.use(); wait(1.5); } rows.push(`the badge: ${G.has('badge3') ? 'in hand' : 'NOT TAKEN'}`); if (!G.has('badge3')) fails.push('the badge could not be taken'); }
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s)); r.fails.slice(0, 30).forEach((s) => console.log('  FAIL ' + s)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
