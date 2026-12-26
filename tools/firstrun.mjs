// Someone's first run through the building, about as long as it takes them: the basement in the dark, the power, the lobby, the
// two floors. They walk, look about, run from it when they see it or hear it running, and come back from the safe room
// after a catch. How often are they caught, and is it a stalker (near, knowing of them, not running at them) or a chaser?
// And does leaving the safe room lead straight to another catch?
// usage: npm run dev && CHROME_PATH=... node tools/firstrun.mjs [seeds=1] [wait=4] (seconds in the safe room before they leave) [mode=walk|run|sneak] [clyde] [brave] (doesn't run from it) [nogen] (no work at the generator) [nowork] (nor at the two jobs further up) [nopad] (never reads the notepads there) [log]
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), has = (k) => process.argv.includes(k);
const seeds = arg('seeds', '1').split(',').map(Number), wait = +arg('wait', '4'), log = has('log'), k = +arg('part', '1'), NAMES = ['basement', 'lobby', 'people', 'exec'];
const stages = [{ L: -1, secs: 440 * k }, { L: 0, secs: 80 * k, power: true }, { L: 1, secs: 500 * k, job: ['wall', 250 * k] }, { L: 2, secs: 320 * k, job: ['roof', 25] }];
const { ev, page, close } = await open({ w: 320, h: 180 });
const tot = [];
for (const seed of seeds) {
  if (seed !== seeds[0]) { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); }
  let r, jumps = 0, badT = 0; for (let n = 0; n < 40; n++) { r = await ev(walk, [arg('mode', 'walk'), seed + n * 1000, 2, has('clyde'), 'first', false, false, false, !has('brave'), n > 0, null, n > 0, { stages, wait, gen: !has('nogen'), work: !has('nowork'), pad: !has('nopad') }]); jumps += r.jumps; if (r.jl) console.log('  JUMP ' + r.jl.join('\n  JUMP ')); badT = r.W.badT; if (log) for (const l of r.log) if (/hunt|kill|glimpse/.test(l)) console.log('      ' + l); if (r.over) break; }
  const F = r.first, E = F.enc.concat(F.cur ? [F.cur] : []), chase = E.filter((e) => e.chase > 1), caught = E.filter((e) => e.caught);
  tot.push({ min: F.T / 60, d: caught.length, e: E.length, c: chase.length, calm: caught.filter((e) => !(e.chase > 1)).length, again: F.back.filter((b) => b.next !== undefined && b.next < 60).length, back: F.back.length, camp: F.campMax, by: NAMES.map((_, i) => [E.filter((e) => e.i === i).length, chase.filter((e) => e.i === i).length, caught.filter((e) => e.i === i).length]), why: chase.map((e) => e.why.join(' / ')), first: E[0] ? E[0].t : null, st: NAMES.map((_, i) => F.st0[i] || {}) });
  const t = tot[tot.length - 1]; console.log(`seed ${seed}: ${t.min.toFixed(0)} min, caught ${t.d}, encounters ${t.e}, of them chases ${t.c}; ${NAMES.map((n, i) => `${n} ${t.by[i].join('/')}`).join(', ')}; after a catch: ${JSON.stringify(F.back.map((b) => ({ out: b.out && +(b.out - b.t).toFixed(0), it: b.d, next: b.next })))}; longest by the ways out ${t.camp.toFixed(0)} s; generator ${F.genOk ? 'done' : 'no'}, ${F.shown || 0} of ${F.looks || 0} looks showed it${F.genOk || !F.gwhy ? '' : ' (' + F.gwhy.join(' | ') + ')'}; jobs ${JSON.stringify(F.did || {})}, ${F.wshown || 0} of ${F.wlooks || 0} looks at them showed it, caught at them ${F.wkill || 0}${F.jwhy ? ' (' + F.jwhy.join(' | ') + ')' : ''}; jumps ${jumps}, bad ${badT.toFixed(1)}, tp ${r.fails}`);
  for (const e of E) if (log || e.chase > 1 || e.caught) console.log(`    ${NAMES[e.i]} at ${(e.t / 60).toFixed(1)} min: ${e.secs.toFixed(0)} s, nearest ${e.min.toFixed(1)} m, seen ${(e.saw || 0).toFixed(1)} s, ran at them ${e.chase.toFixed(1)} s${e.caught ? ', CAUGHT' : ''}. ${e.why.join(' / ')} ${log ? JSON.stringify(Object.fromEntries(Object.entries(e.plans).map(([a, b]) => [a, Math.round(b)]))) : ''}`);
}
const n = tot.length, sum = (f) => tot.reduce((a, t) => a + f(t), 0);
console.log(`== ${n} runs: caught ${(sum((t) => t.d) / n).toFixed(1)} a run (${tot.map((t) => t.d).join(' ')}), encounters ${(sum((t) => t.e) / n).toFixed(1)}, chases ${(sum((t) => t.c) / n).toFixed(1)}, caught again within a minute of leaving ${sum((t) => t.again)} of ${sum((t) => t.back)}, by the ways out at most ${Math.max(...tot.map((t) => t.camp)).toFixed(0)} s`);
console.log('JSON ' + JSON.stringify(tot)); await close(); process.exit(0);
