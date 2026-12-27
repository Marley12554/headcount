// Clyde between floors with floor 2's stair doors as the player leaves them: one freed, the other still jammed. He has never
// been on any of these floors. He goes up the stairs he finds, finds that door won't open, comes off again and looks for others.
//   1. on his own way to you, one door freed, up and down     2. following you, when you've gone on out of sight
//   3. both still jammed: he doesn't walk the building for ever, he says so and waits; and gets there once one is freed
//   npm run dev && NO_DRAW=1 node tools/clydejam.mjs [only=1,2,3]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean), want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 320, h: 200 }); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? '  ok  ' : 'FAIL  ') + t); };
await ev(() => {
  const G = __G, pa = G.partner; G.game.startHeadless(); G.game.powerOn(); const f = G.world.floors.get(1), L = G.world.stairs.map((w) => w.door(1).lock);
  const spot = (l, x, z) => { const q = G.world.floors.get(l).grid.nearestWalkable(x, z, 6); return [(q[0] + 0.5) * 0.2, (q[1] + 0.5) * 0.2]; };
  window.free = (ids) => { G.world.stairs.forEach((w, i) => { const d = w.door(1); d.lock = ids.includes(w.id) ? null : L[i]; d.target = 0; d.setAngle(0); }); for (const j of Object.values(f.jams)) j.put(); };
  window.set = (ids, l0, l1, mode) => {
    G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; pa.enable(true); free(ids);
    const s = spot(l0, 30, 12), e = spot(l1, 36, 20); G.game.tp(e[0], l1 * 4, e[1], 0, 0); pa.place(s[0], l0 * 4, s[1], 0); pa.memory.clear(); pa.map.forget(); pa.lastSawP = null;
    if (mode === 'seek') pa.startSeek({ level: l1, x: e[0], z: e[1] }, null); else { pa.setMode('follow'); pa.u = { x: e[0], y: l1 * 4, z: e[1], zone: G.player.zone, t: G.t - 0.5, how: 'saw', vx: 0, vz: 0, speed: 0 }; }
  };
  window.go = (l1, max) => { let t = 0, jumps = 0, still = 0, worst = 0, flights = 0, lv = Math.round(pa.pos.y / 4); const last = pa.pos.clone(); for (; t < max; t += 1 / 30) { G.input.keys = {}; G.game.sim(1 / 30, () => G.world.updateVisibility()); if (pa.pos.distanceTo(last) > 0.6) jumps++; last.copy(pa.pos); still = pa.speed < 0.2 ? still + 1 / 30 : 0; worst = Math.max(worst, still); const n = Math.round(pa.pos.y / 4); if (n !== lv) { flights++; lv = n; } if (pa.zone && pa.zone.kind === 'floor' && pa.zone.level === l1) break; } return { t: Math.round(t), there: t < max, jumps, worst: +worst.toFixed(1), flights, mode: pa.mode, at: [pa.pos.x, pa.pos.y, pa.pos.z].map((v) => +v.toFixed(1)) }; };
});
const run = async (n, mode, ids, l0, l1) => { const r = await ev(([m, i, a, b]) => { set(i, a, b, m); return go(b, 200); }, [mode, ids, l0, l1]); say(r.there && !r.jumps, `${n} ${mode}, only ${ids} freed, floor ${l0} to ${l1}: ${JSON.stringify(r)}`); };
if (want(1)) for (const id of ['A', 'B']) for (const [a, b] of [[0, 1], [1, 0], [-1, 1]]) await run(1, 'seek', [id], a, b);
if (want(2)) for (const id of ['A', 'B']) await run(2, 'follow', [id], 0, 1);
if (want(3)) { const r = await ev(() => { set([], 0, 1, 'seek'); const a = go(1, 300), b = go(1, 60); free(['B']); const c = go(1, 240); return [a, b, c]; });
  say(!r[0].there && r[0].flights <= 12 && r[1].flights <= 2, `3 both jammed: he stops looking ${JSON.stringify(r.slice(0, 2))}`); console.log('      then B freed, with you still up there and silent: ' + JSON.stringify(r[2])); }
await close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
