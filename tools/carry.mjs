// How sound carries round the building (carry.js): the same thud, heard from all over. Every place has to give sane numbers; more in the way
// is never louder; a shut stair door muffles; it seems to come from the right side. usage: npm run dev && NO_DRAW=1 node tools/carry.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
console.log(await ev(() => {
  const G = __G, out = []; G.game.startHeadless(); G.setFlag('sealed'); const { carry, placeAt } = G.carry, db = (x) => +(20 * Math.log10(x)).toFixed(1);
  // how loud it arrives, as mosound.js has it fall off, and how bright
  const at = (e, el, ew, s, sl, sw) => { const ear = { x: e[0], y: el * 4 + 1.6, z: e[1] }, src = { x: s[0], y: sl * 4 + 0.2, z: s[1] }; if (e.length > 2) ear.y = e[2]; if (s.length > 2) src.y = s[2]; const c = carry(ear, ew === 'out' ? { k: 'outside', L: el } : placeAt(ear, ew, el), src, sw === 'out' ? { k: 'outside', L: sl } : placeAt(src, sw, sl)); return { ...c, lv: db(c.g / Math.max(1, c.d) ** 0.85), ear }; };
  const show = (n, c) => `${n}: ${c.lv} dB, up to ${Math.round(c.fc)} Hz, ${c.how}`; const ok = (t, s) => out.push((t ? 'ok   ' : 'FAIL ') + s);
  const S = G.world.stairs[0], [ax, az] = S.floorPt, land = S.landPt || [ax, az], D = S.door(1), set = (d, k) => { if (d) { d.lock = null; d.target = k; d.setAngle(k); } };
  const a = at([20, 25.5], 1, 'floor', [26, 25.5], 1, 'floor'), b = at([20, 25.5], 1, 'floor', [26, 25.5], 2, 'floor'), c = at([20, 25.5], 0, 'floor', [26, 25.5], 2, 'floor');
  ok(a.how === 'clear' && a.lv > b.lv && b.lv > c.lv, `${show('6 m off', a)}; ${show('a floor up', b)}; ${show('two up', c)}`);
  const L = at([20, 25.5], 1, 'floor', [23, 25.5], 1, 'floor'), R = at([20, 25.5], 1, 'floor', [17, 25.5], 1, 'floor'); ok(L.x > 20 && R.x < 20, 'comes from the side it is on');
  set(D, 0); const shut = at([land[0], land[1]], 1, 'stair', [ax, az], 1, 'floor'); set(D, 1.4); const open_ = at([land[0], land[1]], 1, 'stair', [ax, az], 1, 'floor'); set(D, 0); ok(open_.lv > shut.lv + 3 && open_.fc > shut.fc, `${show('stair door open', open_)}; ${show('shut', shut)}`);
  const up = at([land[0], land[1]], 0, 'stair', [land[0], land[1], 8.2], 2, 'stair'), by = at([land[0], land[1]], 0, 'stair', [land[0], land[1], 0.2], 0, 'stair'); ok(by.lv > up.lv && up.lv > -40, `${show('in the stairwell with you', by)}; ${show('two floors up in it', up)}`);
  const o = at([50, -12], 0, 'out', [26, 25.5], 0, 'floor'), oo = at([50, -12], 0, 'out', [52, -10], 0, 'out'); ok(o.lv < oo.lv, `${show('outside, it inside', o)}; ${show('both outside', oo)}`);
  // everywhere against everywhere: nothing silly, and what it costs
  let n = 0, bad = 0, ex = ''; const P = []; for (const l of [-1, 0, 1, 2, 3]) { const f = G.world.floors.get(l); if (!f || !f.grid) continue; const g = f.grid; for (let i = 0; i < 14; i++) { const w = g.nearestWalkable(g.X0 + Math.random() * g.rows[0].length, g.Z0 + Math.random() * g.rows.length, 6); if (w) P.push([[(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2], l, 'floor']); } P.push([[land[0], land[1]], l, 'stair']); } P.push([[50, -12], 0, 'out']);
  const t0 = performance.now(); for (const e of P) for (const s of P) { n++; const q = at(...e, ...s); if (![q.g, q.d, q.fc, q.x, q.y, q.z, q.voice.g, q.voice.fc, q.echo].every(Number.isFinite) || q.g < 0 || q.g > 1 || q.d < 0) { bad++; ex = ex || JSON.stringify([e, s, q]); } } const ms = (performance.now() - t0) / n;
  ok(!bad, `${n} pairs of places, ${bad} silly ${ex.slice(0, 300)}, ${ms.toFixed(3)} ms each`); return out.join('\n');
}));
await close(); process.exit(0);
