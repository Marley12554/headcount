// It never stalls: you stay on one floor for 10 minutes, looking about, walking a little. Before the power it keeps
// moving about the building, out of your way; later in the night it keeps coming back to where you are. It must never stand
// in one place for good, jump, or lose the way to your floor.
//   node tools/visits.mjs [level=-1,2] [when=early,later] [seed=1] [minutes=10]
import { open } from './harness.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const levels = arg('level', '-1,2').split(',').map(Number), whens = arg('when', 'early,later').split(','), seed = +arg('seed', 1), mins = +arg('minutes', 10);
let bad = 0; const later = []; const { ev, page, close } = await open({ w: 320, h: 180 }); let first = true;
for (const lvl of levels) for (const when of whens) {
  if (!first) { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); } first = false;
  const r = await ev(([lvl, when, seed, mins, LOG]) => {
    window.requestAnimationFrame = () => 0;
    let a = seed * 1009 + lvl * 31 + 7; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const G = __G, mo = G.monster, B = mo.brain, p = G.player; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.flashlight.on = true;
    const w0 = G.world.floors.get(lvl).grid.nearestWalkable(24, 11.5, 6), tp0 = () => G.game.tp((w0[0] + 0.5) / 5, lvl * 4, (w0[1] + 0.5) / 5, 0.5);
    if (when === 'later') { G.tune = { ...G.tune, shy: false }; G.setFlag('power'); }
    tp0(); G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
    let backAt = 0; const M = { visits: 0, walked: 0, seen: 0, near: 0, caught: 0, jumps: 0, floors: {}, still: 0, stillAt: '' }; let on = false, last = mo.pos.clone(), hold = mo.pos.clone(), held = 0, was = false, away = 1e9;
    for (let k = 0; k < mins * 60 * 30; k++) {
      const t = k / 30; G.input.keys = (t % 40) < 3 ? { KeyW: true } : {}; p.yaw += 0.7 / 30;
      G.game.sim(1 / 30);
      if (G.state !== 'play') { if (mo.state === 'kill' && !was) { M.caught++; was = true; } last.copy(mo.pos); continue; }
      if (was) { was = false; backAt = k + 45 * 30; on = false; } // (caught: you wake at the side door, and it's 45 s before you're down here again)
      if (backAt && k >= backAt) { backAt = 0; tp0(); }
      if (k > 2 && mo.pos.distanceTo(last) > 0.6) M.jumps++; M.walked += mo.pos.distanceTo(last); last.copy(mo.pos); if (mo._s && mo._s.noticed) M.seen += 1 / 30;
      const pl = B.myPlace(); M.floors[pl.level] = 1;
      // a visit: onto your floor, having been off it (or well away) for 20 s
      const here = pl.where === 'floor' && mo.level === lvl && Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) < 26; if (here) { if (!on && away > 20) M.visits++; on = true; away = 0; } else { away += 1 / 30; if (away > 20) on = false; }
      if (mo.pos.distanceTo(hold) > 2) { hold.copy(mo.pos); held = 0; } else if ((held += 1 / 30) > M.still) { M.still = held; M.stillAt = `${B.plan} at ${mo.pos.x.toFixed(0)},${mo.pos.z.toFixed(0)} on ${pl.level}`; }
    }
    M.floors = Object.keys(M.floors).length; M.still = +M.still.toFixed(0); M.walked = Math.round(M.walked); M.seen = +M.seen.toFixed(1); M.stuck = (B.stuckLog || []).length; if (LOG) M.log = B.log.slice(-60); return M;
  }, [lvl, when, seed, mins, process.argv.includes('log')]);
  if (r.log) console.log('   ' + r.log.join('\n   '));
  const f = []; if (r.jumps) f.push(r.jumps + ' jumps'); if (r.still > 110) f.push('stood in one place ' + r.still + ' s'); if (r.walked < 150) f.push('hardly moved (' + r.walked + ' m)'); if (when === 'later') later.push(r.visits);
  if (f.length) bad++; console.log(`${f.length ? 'FAIL' : 'ok'} floor ${lvl}, ${when}: visits ${r.visits}, seen ${r.seen} s, caught ${r.caught}, walked ${r.walked} m on ${r.floors} floors, longest in one place ${r.still} s (${r.stillAt}), stuck ${r.stuck}, jumps ${r.jumps}${f.length ? ': ' + f.join(', ') : ''}`);
}
// (some nights it's elsewhere for one of them; not for both)
if (later.length > 1 && later.reduce((a, b) => a + b, 0) < 3) { bad++; console.log('FAIL: later in the night it hardly comes to where you are: ' + later.join(' and ') + ' visits'); }
await close();
console.log(bad ? 'FAIL' : 'ok');
process.exit(bad ? 1 : 0);
