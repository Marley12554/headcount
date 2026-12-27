// Caught over and over: is leaving the safe room a way to be caught again? Caught in the basement (or anywhere else on the way
// up), back in the safe room, out by one of the low ways after a while, and about the basement for a minute. How often is
// that another catch, how near is it when you come out, and does it hang about the ways out? Then the game closed in there
// with it right outside.
// usage: npm run dev && CHROME_PATH=... node tools/safeout.mjs [wait=3] [rounds=12] [seed=1] [early] (before the power) [only=deaths,close]
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), only = arg('only', ''), want = (k) => !only || only === k;
const wait = +arg('wait', '3'), rounds = +arg('rounds', '12'), seed = +arg('seed', '1'), early = process.argv.includes('early');
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' });
let bad = 0; const must = (ok, s) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${s}`); };
const stages = [{ L: -1, secs: 1e6, power: !early }];
if (want('deaths')) {
  await ev(walk, ['walk', seed, 0.2, false, 'first', false, false, false, true, false, null, false, { stages, wait, gen: false }]); if (!early) await ev(() => { __G.director.visited.add(1); __G.director.visited.add(2); __G.director.insideT = 900; });
  const R = [];
  for (let n = 0; n < rounds; n++) {
    // it has you, by a different spot each time (every third one upstairs)
    const at = await ev(([n, seed]) => { const G = __G, mo = G.monster, L = n % 3 === 2 ? 0 : -1, c = mo.candidates(L).all, q = c[(n * 7919 + seed * 101) % c.length]; G.game.tp(q[0], L * 4, q[1], 0); G.game.sim(0.1); const o = c.find((k) => { const d = Math.hypot(k[0] - q[0], k[1] - q[1]); return d > 0.8 && d < 1.5; }) || q; mo.putBack({ where: 'floor', L, x: o[0], z: o[1], y: L * 4, yaw: 0 }); mo.state = 'chase'; mo.kill(); window.__FR.camp = window.__FR.campMax = 0; return { L, ok: mo.state === 'kill', me: q.map((v) => +v.toFixed(0)) }; }, [n, seed]);
    if (!at.ok) { console.log(`    (no catch at ${at.me})`); continue; }
    const k0 = await ev(() => window.__FR.back.length); await ev(walk, ['walk', seed + 50 + n, (wait + 70) / 60, false, 'first', false, false, false, true, true, null, true, { stages, wait, gen: false }]);
    const r = await ev((k0) => { const F = window.__FR, b = F.back[k0], mo = __G.monster; return { ...b, camp: +F.campMax.toFixed(0), plan: mo.brain.plan }; }, k0); R.push({ ...r, L: at.L });
    console.log(`    caught on ${at.L} at ${at.me}: out ${r.out ? (r.out - r.t).toFixed(0) + ' s later, it was ' + (typeof r.d === 'number' ? r.d + ' m off' : 'on ' + r.d) : 'never'}${r.next !== undefined ? `, CAUGHT AGAIN ${r.next} s on` : ''}, ${r.camp} s by the ways out`);
  }
  const again = R.filter((r) => r.next !== undefined && r.next < 60).length; must(R.length >= rounds * 0.7, `${R.length} catches, ${wait} s in the safe room each time`); must(R.every((r) => r.out), 'out every time');
  must(again <= R.length * 0.15, `caught again within a minute of leaving: ${again} of ${R.length}`); must(Math.max(...R.map((r) => r.camp)) < 40, `longest it stayed by the ways out with you inside: ${Math.max(...R.map((r) => r.camp))} s`);
}
if (want('close')) for (const [name, x, z] of [['the hatch', 37.2, 29.5], ['the welded door', 27.8, 29.6]]) {
  await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 });
  await ev(() => localStorage.clear()); await ev(walk, ['walk', 3, 0.1, false, 'first', false, false, false, true, false, null, false, { stages, wait: 1 }]);
  const S = () => { const G = __G, mo = G.monster, p = G.player; return { x: mo.pos.x, z: mo.pos.z, plan: mo.brain.plan, me: p.pos.toArray(), st: G.state, deaths: G.deaths }; };
  const a = await ev(([x, z, src]) => { const G = __G, mo = G.monster, p = G.player; G.saves = true; G.director.visited.add(1); G.game.tp(x > 33 ? 34.2 : 30.6, -4, 29.5, x > 33 ? -Math.PI / 2 : Math.PI / 2); mo.putBack({ where: 'floor', L: -1, x, z, y: -4, yaw: 0 }); mo.brain.believe({ who: 'player', where: 'floor', level: -1, x: p.pos.x, y: -4, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); mo.brain.lastSee = G.t; mo.brain.hunt('player', 'test'); G.game.sim(0.5); const s = eval('(' + src + ')')(); window.dispatchEvent(new Event('pagehide')); G.saves = false; return { ...s, raw: !!localStorage.getItem('headcount.run') }; }, [x, z, S.toString()]);
  await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 });
  const b = await ev((src) => { window.requestAnimationFrame = () => 0; __G.audio.init = () => {}; document.getElementById('contBtn').click(); const s = eval('(' + src + ')')(); let near = 0, t = 0, away = null; const mo = __G.monster, q = { x: mo.pos.x, z: mo.pos.z }; for (; t < 90; t += 0.5) { __G.game.sim(0.5); const by = mo.level === -1 && Math.min(Math.hypot(mo.pos.x - 36.5, mo.pos.z - 29.5), Math.hypot(mo.pos.x - 28.5, mo.pos.z - 29.5)) < 7; if (by) near += 0.5; else if (away === null) away = t; } return { ...s, near, away, end: __G.state, deathsEnd: __G.deaths, plan2: mo.brain.plan }; }, S.toString());
  must(a.raw && Math.hypot(a.x - b.x, a.z - b.z) < 0.05 && Math.hypot(a.me[0] - b.me[0], a.me[2] - b.me[2]) < 0.05, `closed in there with it at ${name}: both where you were (${a.plan} / ${b.plan})`);
  must(b.deathsEnd === a.deaths && b.end === 'play', '  it never has you in there'); must(b.away !== null && b.near < 45, `  and it goes: gone from the ways out after ${b.away} s, ${b.near} s by them in the 90 after (${b.plan2})`);
}
console.log(bad ? `FAILED ${bad}` : 'PASS'); await close(); process.exit(bad ? 1 : 0);
