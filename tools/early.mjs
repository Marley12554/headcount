// The first part of the night, before the power is on: you come in by the side door, find the generator key, and walk the
// lobby, B1 and B2 looking for its door. How soon, how often and how close do you see the thing, and what signs of it do
// you get instead? You really walk (keys held, doors opened), with a light, looking about, at a walk, mostly running, or
// mostly crouched. It must never jump, stand stuck, or be caught in a corner more than it can help.
// usage: npm run dev && CHROME_PATH=... node tools/early.mjs [mode=walk|run|sneak] [seeds=1,2,3] [minutes=10] [clyde] [page=path] [log]
//   floor=-2 (or -1): stay down on that floor, going round its new north half as well as the old one. power: with the power on
//   react: they run from it when they see it, or hear it running at them
//   climb: as tower, up by the stairs with two and a half minutes on each floor
//   tower: the power on, every lock off, all the floors in a different order each time
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const mode = arg('mode', 'walk'), seeds = arg('seeds', '1,2,3').split(',').map(Number), mins = +arg('minutes', '10'), clyde = process.argv.includes('clyde'), log = process.argv.includes('log'), floor = +arg('floor', '9'), climb = process.argv.includes('climb'), react = process.argv.includes('react'), tower = climb || process.argv.includes('tower'), power = tower || process.argv.includes('power');
const { ev, page, close } = await open({ w: 640, h: 360 });
const all = [];
for (const seed of seeds) {
  if (seed !== seeds[0]) { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); }
  const r = await ev(walk, [mode, seed, mins, clyde, floor, power, tower, climb, react]);
  all.push(r);
  const f = r.eps[0];
  console.log(`${mode}${clyde ? '+Clyde' : ''} seed ${seed}: ${r.min} min, seen ${r.eps.length} times (${r.eps.filter((e) => e.noticed).length} outright)${f ? `, first at ${f.t} s, nearest ${Math.min(...r.eps.map((e) => e.d))} m, ${r.eps.reduce((a, e) => a + e.dur, 0).toFixed(0)} s in all` : ''}; signs ${r.signsT.toFixed(0)} s of steps, ${r.doors} doors; hunts ${r.hunts}, caught ${r.kills}${r.killT ? ` (first ${r.killT.toFixed(0)} s)` : ''}, jumps ${r.jumps}, stuck ${r.stuck}${clyde ? `, Clyde saw it ${r.clyde.toFixed(0)} s` : ''}; ${Object.entries(r.near).map(([k, v]) => `${k} ${(v / r.min / 0.6).toFixed(0)}%`).join(', ')} | ${Object.entries(r.plans).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' ')} (walked ${r.legs}, ${r.fails} lost)`);
  for (const k of r.kl || []) console.log('    KILL ' + k);
  if (react) console.log(`    ran from it ${r.log2} times`); if (r.up) console.log('    up ' + JSON.stringify({ T: Math.round(r.up.T), same: Math.round(r.up.same), near: Math.round(r.up.near), eps: r.ueps, hunts: r.up.hunts || 0, kills: r.up.kills || 0, by: Object.fromEntries(Object.entries(r.up.by).map(([k, v]) => [k, `${Math.round(v.same)}/${Math.round(v.T)} from ${v.first}`])) }));
  if (tower) console.log(`    where you were (s): ${JSON.stringify(Object.fromEntries(Object.entries(r.you).map(([k, v]) => [k, Math.round(v)])))}, and it: ${JSON.stringify(r.rooms)}`);
  if (floor < 0) console.log(`    where it went on that floor (s): ${JSON.stringify(r.rooms)}`); if (clyde) console.log(`    clyde came back ${r.back || 0} times`); if (clyde) console.log(`    Clyde: over 14 m from you ${r.cgap.toFixed(0)} s, at most ${(r.cmax || 0).toFixed(0)} m ${r.cw.join('; ')}`); if (r.fails) console.log(`    the walker had to be put on the next floor ${r.fails} times`);
  if (log) { for (const e of r.eps) console.log('   ', JSON.stringify(e)); for (const s of r.sl) console.log('    stuck', s); for (const s of r.wl) console.log('    walker', s); for (const s of r.cl || []) console.log('    clyde behind', s); console.log('   ' + r.log.join('\n   ')); }
}
const n = all.length, sum = (f) => all.reduce((a, r) => a + f(r), 0), firsts = all.map((r) => (r.eps[0] ? r.eps[0].t : r.min * 60)).sort((a, b) => a - b);
console.log(`== ${tower ? 'tower' : 'early'}, ${mode}${clyde ? ' with Clyde' : ''}: seen ${(sum((r) => r.eps.length) / n).toFixed(1)} times a run (${(sum((r) => r.eps.reduce((a, e) => a + e.dur, 0)) / n).toFixed(1)} s), never in ${all.filter((r) => !r.eps.length).length} of ${n}; first at ${firsts[n >> 1]} s (median); caught ${sum((r) => r.kills)}; steps ${(sum((r) => r.signsT) / n).toFixed(0)} s and ${(sum((r) => r.doors) / n).toFixed(1)} doors heard; jumps ${sum((r) => r.jumps)}, stuck ${sum((r) => r.stuck)}`);
await close();
const often = !tower && sum((r) => r.eps.length) / n > 2.5; if (often) console.log('FAIL: seen too often for this early');
process.exit(sum((r) => r.jumps) || often ? 1 : 0);
