// The three jobs done by hand, as somebody who has never seen them would: all they have is the notepad and what the machine
// shows and does. Reads the pad once, then works a stage, glances back at it, works on; slow to react, not steady, looks over
// a shoulder now and then. And somebody who never touches the pad, and only tries things. How long each takes, and whether
// they get there. usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/firsttimer.mjs [goes=6] [generator|wall|platform]
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 874, h: 402 }), goes = +(process.argv.find((a) => a.startsWith('goes=')) || 'goes=6').slice(5), only = ['generator', 'wall', 'platform'].filter((n) => process.argv.includes(n)); let bad = 0;
await ev(() => {
  const G = __G, T = G.tower; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  for (const k of ['sealed', 'fuelValve', 'power']) G.setFlag(k); G.give('crowbar', 'Crowbar', '');
  window.go = (job, seed, reads) => {
    let sd = seed * 7919 + 13; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }, rr = (a, b) => a + (b - a) * R(), DT = 1 / 30, sim = (s, f) => { for (let i = 0; i < s / DT; i++) { if (f && f()) return true; G.game.sim(DT, null, DT); t += DT; } return false; }; let t = 0, noise = 0; const n0 = G.noise; G.noise = function (...a) { noise++; return n0.apply(this, a); };
    const gen = G.world.floors.get(T.BASEMENT).gen, ST = G.roofST; let it;
    if (job === 'generator') { G.flags.power = false; Object.assign(gen, { st: 0, p: 0, hz: 0, good: 0, running: false, doneT: 0, fuel: 1 }); if (gen.reset) gen.reset(); G.game.tp(30.9, 4 * T.BASEMENT, 5.3); it = G.interact.items.find((q) => q.verb === 'Start the generator'); }
    if (job === 'wall') { const n = window.wallN || 2; window.wallN = n - 1; if (!n) return null; G.game.tp(n === 2 ? 14 : 10, 4 * T.PEOPLE, 25, Math.PI, -0.1); it = G.interact.items.find((q) => q.patch === n); }
    if (job === 'platform') { ST.on = true; Object.assign(ST, { s: 0, deployed: false, w: 0, q: 0, qv: 0, trip: false }); G.game.tp(37.3, T.ROOF_Y, 3.1, -Math.PI / 2, -0.2); it = G.interact.items.find((q) => q.platform); }
    sim(1); t = 0; it.use(); sim(0.7); const A = G.atWork; if (!A) return { fail: 'not at it' }; A.hand = false; let looks = 0, glances = 0, trips = 0, was = null, nextLook = rr(5, 9);
    const wait = rr(0.28, 0.45), hist = [], see = (v) => { hist.push(v); return hist[Math.max(0, hist.length - 1 - Math.round(wait / DT))]; };
    const read = (s) => { if (!reads) { sim(rr(0.5, 1.5)); return; } glances++; A.hand = false; A.pad.set(true); sim(s, () => { A.hand = false; }); A.pad.set(false); sim(0.35); };
    const glanceBack = () => { if (false /* nobody can look round from it any more: see 'escape' */) { looks++; A.hand = false; A.side = R() < 0.5 ? 1 : -1; sim(rr(0.8, 1.4)); A.side = 0; sim(0.7); A.side = undefined; nextLook = t + rr(6, 11); } };
    if (reads) read(rr(13, 20));
    const over = () => G.atWork !== A || t > 240;
    if (job === 'generator') { let seen = -1, on = false;
      while (!over() && gen.st < 4) { glanceBack(); if (gen.st !== seen) { if (seen >= 0) read(rr(2, 4.5)); if (seen > gen.st) trips++; seen = gen.st; hist.length = 0; }
        if (gen.st === 0) { A.hand = true; sim(R() < 0.25 ? rr(0.15, 0.3) : rr(0.5, 0.8)); A.hand = false; sim(rr(0.35, 0.6)); }
        else if (gen.st === 1) { A.hand = true; const c = sim(reads ? rr(4.5, 7) : rr(0.6, 3.6), () => see(gen.st) !== 1); sim(rr(0.1, 0.3)); A.hand = false; sim(rr(0.3, 0.9)); void c; }
        else if (gen.st === 2) { const hz = see(gen.hz), lo = reads ? 59 : 56, hi = reads ? 61.5 : 64; if (hz < lo) on = true; else if (hz > hi) on = false; A.hand = on; sim(DT); }
        else { A.hand = true; sim(rr(0.4, 0.8)); A.hand = false; sim(0.3); } }
    } else if (job === 'wall') { const sv = () => { const m = JSON.stringify(G.Save.now()).match(/"hurt":(\{[^}]*\})/), h = m ? JSON.parse(m[1]) : {}; return h[it.patch] || [0, 0]; }; let first = true;
      while (!over()) { glanceBack(); const [d, p] = sv(); if (p >= 3) { sim(0.5); continue; } if (d < 1) { A.hand = true; sim(reads ? rr(0.45, 0.9) : rr(0.1, 0.7)); A.hand = false; sim(rr(0.5, 0.9)); } else { if (first) { first = false; read(rr(2, 4)); } A.hand = true; sim(reads ? rr(0.9, 1.4) : rr(0.3, 1.4)); A.hand = false; sim(rr(0.4, 0.8)); } }
    } else { let stage = 0;
      while (!over() && !ST.deployed) { glanceBack(); const s2 = ST.s < 1.5 ? 0 : ST.s < 6.5 ? 1 : 2; if (s2 !== stage) { stage = s2; read(rr(2, 4)); hist.length = 0; } if (ST.trip && !was) trips++; was = ST.trip;
        const wide = Math.hypot(ST.q, ST.qv / 2.4), lamp = see(ST.trip || (stage === 2 && wide > 0.085));
        if (lamp && reads) { A.hand = false; sim(0.2); continue; } if (stage === 1 && reads && ST.s < 3.6) { const off = rr(3.9, 5); A.hand = true; sim(9, () => see(ST.s) > off || G.atWork !== A || ST.trip); A.hand = false; sim(rr(1.5, 3)); } else if (stage === 1) { A.hand = true; sim(reads ? rr(0.7, 1.5) : rr(0.8, 2.6)); A.hand = false; sim(reads ? rr(1, 2.2) : rr(0.2, 0.8)); } else { if (stage === 2 && reads) sim(rr(0.3, 1)); A.hand = true; sim(rr(0.6, 1.8), () => see(ST.s) === 1e9); A.hand = false; sim(rr(0.3, 0.6)); } }
    }
    const done = job === 'generator' ? gen.st === 4 : job === 'wall' ? t < 240 : ST.deployed; A.hand = false; sim(2); if (G.atWork) G.atWork.leave(); sim(0.5); G.noise = n0; return { done, t, looks, glances, trips, noise };
  };
});
for (const job of only.length ? only : ['generator', 'platform', 'wall']) for (const reads of [true, false]) {
  const rows = []; for (let s = 1; s <= (job === 'wall' ? 1 : goes); s++) { const r = await ev(([j, s, q]) => window.go(j, s, q), [job, s, reads]); if (r) rows.push(r); }
  const ts = rows.map((r) => r.t).sort((a, b) => a - b), ok = rows.filter((r) => r.done).length; if (ok < rows.length) bad++;
  console.log(`${job}, ${reads ? 'with the pad' : 'without a look at it'}: ${ok} of ${rows.length} got there, ${ts.map((x) => x.toFixed(0)).join(' ')} s; went wrong ${rows.map((r) => r.trips).join(' ')}; looked round ${rows.map((r) => r.looks).join(' ')}${rows.some((r) => r.fail) ? ' ' + rows.map((r) => r.fail).join() : ''}`);
}
console.log(bad ? 'FAIL: somebody never got there' : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
