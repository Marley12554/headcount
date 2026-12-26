// Is it always there? Somebody really walks the building for a long time and every frame it's checked that the thing exists,
// stands somewhere it can stand, and gets about; now and then the page is thrown away and Continue pressed; and at the end
// of every stretch it's told where you are, and has to get to you on its own feet.
// usage: npm run dev && CHROME_PATH=... node tools/present.mjs fresh|cont|points|roof|spots|top [seeds=1,2] [clyde] [only=name,..]
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const what = process.argv[2] || 'fresh', arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const seeds = arg('seeds', '1').split(',').map(Number), clyde = process.argv.includes('clyde'), only = arg('only', ''), log = process.argv.includes('log');
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' });
// (no sound: at many times real speed it piles up until the memory's gone)
const quiet = () => ev(() => { __G.audio.init = () => {}; });
const ready = async () => { await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); await quiet(); };
await quiet();
const tot = { fresh: 0, cont: 0, off: 0, bad: 0, stood: 0, conts: 0, reach: 0, unreached: 0, same: 0, stretches: 0, seen: 0 }; let fails = 0, contd = false;
const fail = (s) => { fails++; console.log('  FAIL ' + s); };
const go = async (o) => {
  let r = null; const PIECE = 1.5;
  for (let done = 0, k = 0; done < o.mins - 0.2 && !(r && r.stopped); k++) {
    const q = await ev(walk, [o.mode || 'walk', o.seed + k * 1000, Math.min(PIECE, o.mins - done), clyde, 9, !!o.power, !!o.tower, false, !!o.react, !!o.resume || k > 0, o.stop || null, k > 0]);
    done += q.min; if (r) { q.min += r.min; q.jumps += r.jumps; q.kills += r.kills; q.eps = [...r.eps, ...q.eps]; } r = q; await page.waitForTimeout(150);
  }
  const W = r.W;
  tot[contd ? 'cont' : 'fresh'] += r.min; tot.off += W.off; tot.bad += W.badT; tot.stretches++; if (W.sameT > 0) tot.same++; tot.seen += r.eps.length;
  const st = W.still.filter((s) => s.t > 150 || (s.t > 95 && !/dormant|fed/.test(s.plan))); tot.stood += st.length;
  console.log(`  ${o.name || ''} ${r.min} min${r.stopped ? ' (stopped there)' : ''}: missing ${W.off.toFixed(0)} s, somewhere impossible ${W.badT.toFixed(1)} s, walked ${W.walked.toFixed(0)} m, longest in one spot ${W.maxStill.toFixed(0)} s, stuck ${r.stuck}, jumps ${r.jumps}; on your floor ${W.sameT.toFixed(0)} s, longest without ${(W.gap / 60).toFixed(1)} min; seen ${r.eps.length}, caught ${r.kills}; floors ${Object.keys(W.floors).join(' ')}`);
  if (W.off > 0.5) fail(`missing for ${W.off.toFixed(0)} s`); if (Object.values(W.bad).some((q) => q.t > 2)) fail('somewhere impossible: ' + JSON.stringify(W.bad)); else if (W.badT) console.log('    briefly: ' + JSON.stringify(W.bad));
  for (const s of st) fail(`stood in one spot for ${s.t} s from ${s.from} s: ${s.at}, ${s.plan}`); if (log) for (const s of W.still) console.log('    stood ' + JSON.stringify(s));
  if (r.jumps) fail(`${r.jumps} jumps`); if (r.stuck > 5) console.log('    held up at ' + r.sl.join('; '));
  return r;
};
// put away and gone, then Continue. How it is the moment you're back
const cont = async (closes = 1) => {
  let was, r;
  for (let i = 0; i < closes; i++) {
    was = await ev(() => { window.dispatchEvent(new Event('pagehide')); const s = localStorage.getItem('headcount.run'), mo = __G.monster; return { saved: !!s, mo: s && JSON.parse(s).mo, state: mo.state, plan: mo.brain.plan, where: mo.brain.where, L: mo.level }; });
    if (!was.saved) { fail('nothing was saved'); return null; }
    await page.reload(); await ready();
    r = await ev(() => { window.requestAnimationFrame = () => 0; document.getElementById('contBtn').click(); const G = __G, mo = G.monster, B = mo.brain, p = G.player; G.game.sim(0.5); return { active: mo.active, spawned: mo.spawned, where: B.where, L: mo.level, plan: B.plan, d: mo.pos.distanceTo(p.pos), dy: Math.abs(mo.pos.y - p.pos.y), you: p.zone && p.zone.kind + ' ' + (p.zone.level ?? ''), finale: !!mo.finale || !!G.director.finale, st: G.state }; });
    tot.conts++; contd = true;
    if (!r.active && !r.finale) fail(`after Continue it isn't there (saved while ${was.plan}, ${was.where} ${was.L})`); if (r.active && r.d < 12 && r.dy < 2) fail(`after Continue it's ${r.d.toFixed(1)} m from you`);
  }
  console.log(`  Continue${closes > 1 ? ' x' + closes : ''}: was ${was.plan}/${was.state} on ${was.where} ${was.L ?? ''}, now ${r.plan} on ${r.where} ${r.L}, ${r.d.toFixed(0)} m from you (${r.you})`);
  return r;
};
// told where you are, can it get to you? Then everything is put back as it was. (You stand where you are)
const reach = async () => {
  const r = await ev(() => {
    const G = __G, mo = G.monster, B = mo.brain, p = G.player; for (let k = 0; k < 1200 && G.state !== 'play'; k++) G.game.sim(1 / 30); if (G.state !== 'play') return { skip: 'state ' + G.state };
    window.dispatchEvent(new Event('pagehide')); window.__raw = localStorage.getItem('headcount.run'); G.saves = false; const z = p.zone; if (!z || (z.kind !== 'floor' && z.kind !== 'stair')) return { skip: z ? z.kind : 'nowhere' };
    if (G.partner) G.partner.enable(false); G.player.collideOff = false; const from = `${B.where} ${mo.level ?? (mo.pos.y / 4).toFixed(1)}`, L = Math.round(p.pos.y / 4); p.vel.set(0, 0); G.input.keys = {};
    if (B.plan === 'dormant') G.director.insideT = 1e4; B.backoffUntil = 0; B.fedUntil = 0; let t = 0, best = 1e9; const at = () => ({ where: z.kind, level: z.kind === 'floor' ? z.level : L, x: p.pos.x, y: p.pos.y, z: p.pos.z });
    while (t < 420) { if (t % 8 < 1 / 30 && mo.state !== 'kill') B.told(at(), 'hunt', 'test'); G.game.sim(1 / 30); t += 1 / 30; const d = mo.pos.distanceTo(p.pos); best = Math.min(best, d); if (mo.state === 'kill' || d < 1.6) return { t, from, you: `${z.kind} ${L}` }; }
    return { t: null, best, from, you: `${z.kind} ${L} ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`, now: `${B.where} ${mo.level} ${mo.pos.x.toFixed(1)},${mo.pos.y.toFixed(1)},${mo.pos.z.toFixed(1)}`, log: B.log.slice(-8) };
  });
  if (r.skip) { console.log('  (reach not tried: you were in ' + r.skip + ')'); }
  else if (r.t === null) { tot.unreached++; fail(`told where you were (${r.you}), it didn't get to you in 7 min from ${r.from}: nearest ${r.best.toFixed(1)} m, now ${r.now}\n    ` + r.log.join('\n    ')); }
  else { tot.reach++; console.log(`  told where you are (${r.you}), it walked there from ${r.from} in ${r.t.toFixed(0)} s`); }
  // back to the run as it was saved
  await ev(() => { if (window.__raw) localStorage.setItem('headcount.run', window.__raw); }); await page.reload(); await ready();
  const ok = await ev(() => { window.requestAnimationFrame = () => 0; if (!localStorage.getItem('headcount.run')) return false; document.getElementById('contBtn').click(); __G.game.sim(0.5); return true; }); contd = true; tot.conts++;
  return ok;
};
const fresh = async () => { await ev(() => localStorage.clear()); await ev(() => { __G.saves = false; }); await page.reload(); await ready(); await ev(() => localStorage.clear()); contd = false; };

for (const [n, seed] of seeds.entries()) {
  if (n) await fresh();
  if (what === 'spots') {
    // wherever the game may put it (after Continue, after a catch, back from the roof), it can walk to the stairs from there
    const r = await ev(() => { window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, out = []; G.game.startHeadless(); G.partner.enable(false); G.game.tp(40, 0, 8.5, 1.57); G.game.sim(0.5);
      const all = (when) => { for (const [L, f] of G.world.floors) { if (L > 18) continue; const g = f.grid, c = mo.candidates(L).all, s0 = G.world.stairs[0].place.toDoor ? [L === 0 ? 15 : 17.4, L === 0 ? 24 : 20.7] : null; g.navPrep(); const seen = new Uint8Array(g.SW * g.SH), q = [g.nearestWalkable(s0[0], s0[1], 3)]; seen[g.si(q[0][0], q[0][1])] = 1;
        while (q.length) { const [x, z] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, nz = z + b; if (nx < g.sx0 || nz < g.sz0 || nx >= g.sx1 || nz >= g.sz1) continue; const i = g.si(nx, nz); if (seen[i] || !g.walk[i] || g.navCell[g.ci(Math.floor(nx / 5), Math.floor(nz / 5))]) continue; seen[i] = 1; q.push([nx, nz]); } }
        const bad = c.filter((p) => !seen[g.si(Math.floor(p[0] * 5), Math.floor(p[1] * 5))]); out.push({ when, L, n: c.length, bad: bad.length, at: bad.slice(0, 2).map((p) => p.map((v) => +v.toFixed(1))) }); } };
      all('as it starts'); G.game.powerOn(); G.game.sim(1); for (const f of G.world.floors.values()) for (const d of f.doors) if (d.lock) { d.lock = null; } all('every lock off'); return out; });
    for (const q of r) if (q.bad) fail(`${q.when}, floor ${q.L}: ${q.bad} of ${q.n} places shut off from the stairs, at ${JSON.stringify(q.at)}`); console.log(`  ${r.length} floors looked over, ${r.reduce((a, q) => a + q.n, 0)} places`);
  } else if (what === 'top') {
    // closed while it was on the stairs near the top: Continue once shut it in the big office there
    await ev(() => { window.requestAnimationFrame = () => 0; const G = __G; document.getElementById('startBtn').click(); G.game.startHeadless(); G.partner.enable(false); G.game.tp(40, 0, 8.5, 1.57); G.game.sim(4); G.game.powerOn(); G.game.tp(30, 56, 20.5, 0); G.game.sim(1); window.dispatchEvent(new Event('pagehide')); const s = JSON.parse(localStorage.getItem('headcount.run')); Object.assign(s.mo, { where: 'stair', L: 18, x: 16, y: 70, z: 21, plan: 'roam', hot: false, active: true }); window.__raw = JSON.stringify(s); });
    const raw = await ev(() => window.__raw); for (const w of ['stair', 'shaft']) for (let i = 0; i < 1; i++) { await ev((q) => { __G.saves = false; localStorage.setItem('headcount.run', q); }, raw.replace('"where":"stair"', '"where":"' + w + '"')); await page.reload(); await ready();
      const q = await ev(() => { window.requestAnimationFrame = () => 0; document.getElementById('contBtn').click(); const G = __G, mo = G.monster, S = new Set(), at = [mo.level, +mo.pos.x.toFixed(0), +mo.pos.z.toFixed(0)]; let e = null; try { for (let t = 0; t < 200; t += 1 / 30) { G.game.sim(1 / 30); S.add(mo.brain.where === 'floor' ? mo.level : mo.brain.where); } } catch (x) { e = x.message; } return { at, been: [...S], e }; }); tot.conts++;
      console.log('  ' + JSON.stringify(q)); if (q.e) fail('it broke: ' + q.e); if (q.been.length < 2) fail('it never got off that floor'); }
  } else if (what === 'fresh') {
    console.log(`seed ${seed}: a new game, one long run`);
    await go({ name: 'before the power,', seed, mins: 9, mode: ['walk', 'run', 'sneak'][seed % 3] });
    await go({ name: 'power on,', seed: seed + 50, mins: 24, power: true, tower: true, resume: true, mode: ['walk', 'walk', 'run'][seed % 3], react: seed % 2 === 0 });
    await reach();
  } else if (what === 'cont') {
    console.log(`seed ${seed}: closed and continued over and over`);
    await go({ name: 'before the power,', seed, mins: 3 }); await cont(); await go({ name: 'before the power,', seed: seed + 20, mins: 3, resume: true }); await cont(); await go({ name: 'before the power,', seed: seed + 30, mins: 3, resume: true });
    for (let i = 0; i < 5; i++) { await cont(); await go({ name: 'power on,', seed: seed + 40 + i, mins: 4.5, power: true, tower: true, resume: true, react: i % 2 === 1 }); if (i === 1 || i === 4) await reach(); }
  } else if (what === 'points') {
    const P = [
      ['just inside', { mins: 0.6 }], ['before the power', { mins: 4 }],
      ['it on the stairs', { power: true, tower: true, mins: 15, stop: "T > 30 && B.where === 'stair'" }],
      ['it in the lift shaft', { power: true, tower: true, mins: 15, stop: "T > 5 && B.where === 'shaft'" }],
      ['you on the stairs', { power: true, tower: true, mins: 15, stop: "T > 60 && G.player.zone && G.player.zone.kind === 'stair'" }],
      ['mid-chase', { power: true, tower: true, mins: 18, stop: "B.plan === 'hunt' && B.seeP && mo.pos.distanceTo(G.player.pos) < 14" }],
      ['in its hands', { power: true, tower: true, mins: 18, stop: "mo.state === 'kill' && mo.t > 0.5" }],
      ['right after a catch', { power: true, tower: true, mins: 18, stop: "G.deaths > 0 && G.state === 'play' && B.plan === 'fed'" }],
      ['six closes in a row', { power: true, tower: true, mins: 5 }],
    ].filter(([k]) => !only || only.split(',').includes(k));
    for (const [i, [name, o]] of P.entries()) {
      if (i) await fresh(); console.log(`${name} (seed ${seed}):`);
      const r = await go({ ...o, seed: seed + i * 7 }); if (o.stop && !r.stopped) { console.log("  (it didn't come to that in the time)"); }
      await cont(/six/.test(name) ? 6 : 1); await go({ name: 'after it,', seed: seed + 60 + i, mins: 3, power: !!o.power, tower: !!o.power, resume: true }); await reach();
    }
  } else if (what === 'roof') {
    // up on the roof: on to the way down and off it again. It comes for you there, and later, back in the building, too
    for (const saved of [false, true]) {
      if (saved) await fresh(); console.log(`on to the way down and back off it${saved ? ', then closed and continued' : ''}:`);
      const r = await ev(() => { const G = __G, mo = G.monster; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.game.startHeadless(); G.partner.enable(false); G.game.tp(40, 0, 8.5, 1.57); G.game.sim(4); G.game.powerOn(); for (const L of [3, 7, 10, 14, 18]) G.director.visited.add(L);
        const use = (x, y, z, q = {}) => { let b = null, bd = 0.8; for (const it of G.interact.items) { if (it.enabled && !it.enabled()) continue; const p = typeof it.pos === 'function' ? it.pos() : it.pos, d = Math.hypot(p.x - x, p.y - y, p.z - z); if (d < bd) { bd = d; b = it; } } if (!b) throw new Error('nothing at ' + [x, y, z]); if (b.hold) { if (b.onHoldStart) b.onHoldStart(); for (let t = 0; t < 8; t += 1 / 30) { if (b.onHold) b.onHold(Math.min(1, t / b.hold), 1 / 30); G.game.sim(1 / 30); } } if (b.use) b.use(); };
        window.use = use; const ST = G.roofST; Object.assign(ST, { on: true, s: 1, deployed: true, gateOpen: true }); G.game.tp(39.5, 80, 1.4, 0); G.game.sim(0.5);
        use(39.5, 80.7, -0.25); G.game.sim(4); const on = ST.riding, fin = G.director.finale; G.game.sim(2);
        return { on, fin }; });
      console.log('  ' + JSON.stringify(r)); if (!r.on) { fail('could not get on'); continue; }
      const q = await ev(() => { const G = __G; use(39.5, 80.9, 0.55); G.game.sim(3); const mo = G.monster; return { riding: G.roofST.riding, active: mo.active, fin: G.director.finale, L: mo.level }; });
      console.log('  back off: ' + JSON.stringify(q));
      if (saved) await cont();
      const t = await ev(() => { const G = __G, mo = G.monster; let first = null, up = null; for (let t = 0; t < 150; t += 1 / 30) { G.game.sim(1 / 30); if (mo.active && first === null) first = t; if (mo.level === 20 && up === null) up = t; if (mo.state === 'kill') return { there: first, up, caught: t, y: G.player.pos.y }; } return { there: first, up, caught: null, L: mo.level, plan: mo.brain.plan }; });
      console.log('  waiting on the roof: ' + JSON.stringify(t)); if (t.there === null) fail("it's gone for good"); else if (t.up === null) fail('it never came up to the roof'); // (up there it searches; it may miss someone stood still by the edge, as on any visit)
      const d = await ev(() => { const G = __G, mo = G.monster, B = mo.brain; for (let k = 0; k < 1200 && G.state !== 'play'; k++) G.game.sim(1 / 30); let m = 0, l = mo.pos.clone(), off = 0; for (let t = 0; t < 180; t += 1 / 30) { G.game.sim(1 / 30); if (!mo.active) off += 1 / 30; m += Math.min(1, l.distanceTo(mo.pos)); l.copy(mo.pos); } return { walked: m, off, plan: B.plan, fin: G.director.finale }; });
      console.log('  3 min later, back in the building: ' + JSON.stringify(d)); if (d.off > 0.5 || d.walked < 20) fail("it isn't about in the building any more");
    }
  }
}
console.log(`== ${what}${clyde ? ' with Clyde' : ''}: ${tot.fresh.toFixed(0)} min of new games, ${tot.cont.toFixed(0)} min after Continue (${tot.conts} times); missing ${tot.off.toFixed(0)} s, somewhere impossible ${tot.bad.toFixed(1)} s, stood too long ${tot.stood}; on your floor in ${tot.same} of ${tot.stretches} stretches, seen ${tot.seen}; got to you when told ${tot.reach} of ${tot.reach + tot.unreached}`);
console.log(fails ? `FAILED ${fails}` : 'PASS'); await close(); process.exit(fails ? 1 : 0);
