// Closing the game never shakes the thing off, and never hands you to it either. At all sorts of moments the page is thrown
// away and Continue pressed: it must be exactly where it was, doing what it was doing, and nothing may have moved on.
// usage: npm run dev && CHROME_PATH=... node tools/quit.mjs [only=moments,chase,caught] [part=1/4] [seed=1] [at=name,..]
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const only = arg('only', ''), names = arg('at', ''), want = (k) => !only || only.split(',').includes(k), part = arg('part', '1/1').split('/').map(Number), mine = (l) => l.filter((q) => !names || names.split(',').some((n) => q[0].includes(n))).filter((_, i) => i % part[1] === part[0] - 1), seed0 = +arg('seed', '1');
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' });
const lib = () => {
  __G.audio.init = () => {}; window.requestAnimationFrame = () => 0;
  const G = __G, mo = G.monster, B = mo.brain, p = G.player, r = (v) => +v.toFixed(2);
  window.L = () => ({ t: r(G.t), where: B.where, L: mo.level ?? r(mo.pos.y / 4), x: r(mo.pos.x), y: r(mo.pos.y), z: r(mo.pos.z), yaw: r(mo.yaw), plan: B.plan, why: B.why, state: mo.state, planT: r(B.planT), belief: B.k.belief && [B.k.belief.where, B.k.belief.level, r(B.k.belief.x), r(B.k.belief.z), r(B.k.belief.t)], wind: r(B.k.wind ?? 1), noticedN: B.k.noticedN || 0, pend: G.director.pending && r(G.director.pending.t), canHunt: B.canHunt, shy: B.shy, to: B.dest && B.legs ? [B.dest.where, B.dest.level, B.dest.x && r(B.dest.x), B.dest.z && r(B.dest.z)] : null,
    d: r(mo.pos.distanceTo(p.pos)), me: p.pos.toArray().map(r), zone: p.zone && p.zone.kind, st: G.state, deaths: G.deaths, lift: G.world.elev && [G.world.elev.state, r(G.world.elev.y), r(G.world.elev.doorT)], clyde: G.partner.enabled ? (G.partner.dead ? 'dead' : 'alive') : 'off', moved: !!mo.moved, active: mo.active, hold: G.game.holdT || 0 });
};
const ready = async () => { await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); await ev(lib); };
// (the same, give or take the last figure)
const alike = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 0.02 : Array.isArray(x) && Array.isArray(y) ? x.length === y.length && x.every((v, i) => alike(v, y[i])) : JSON.stringify(x) === JSON.stringify(y));
let fails = 0; const must = (ok, s) => { if (!ok) fails++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}`); return ok; };
await ready();
const fresh = async () => { await ev(() => { __G.saves = false; localStorage.clear(); }); await page.reload(); await ready(); await ev(() => localStorage.clear()); };
const cont = async () => { const ok = await ev(() => { window.dispatchEvent(new Event('pagehide')); __G.saves = false; return !!localStorage.getItem('headcount.run'); }); if (!ok) return null; await page.reload(); await ready(); return ev(() => { document.getElementById('contBtn').click(); __G.game.sim(1 / 30); return L(); }); };
let n = 0; const start = async () => { if (n++) await fresh(); };
const O = { power: true, tower: true, mins: 14 };
const go = async (o, seed) => { let r = null; for (let k = 0, done = 0; done < o.mins - 0.2; k++) { r = await ev(walk, [o.mode || 'walk', seed + k * 1000, 1.5, !!o.clyde, o.floor ?? 9, !!o.power, !!o.tower, false, !!o.react, k > 0, o.stop, k > 0]); if (r.stopped) return true; done += r.min; await page.waitForTimeout(100); } return false; };
// the same, then what comes of it
const M = [
  ['waiting, before anyone has been in long', { mins: 1, stop: 'T > 25' }],
  ['keeping out of the way early on', { mins: 8, stop: "B.plan === 'avoid' && B.legs && !B.arrived()" }],
  ['going about, on another floor', { ...O, stop: "T > 20 && B.plan === 'roam' && B.legs && B.where === 'floor' && p2(G) !== mo.level" }],
  ['on the stairs', { ...O, stop: "T > 20 && B.where === 'stair' && Math.abs(mo.pos.y / 4 % 1) > 0.2" }],
  ['in the lift shaft', { ...O, mins: 18, stop: "B.where === 'shaft'" }],
  ['chasing, near', { ...O, react: true, stop: "B.plan === 'hunt' && B.seeP && B.where === 'floor' && mo.pos.distanceTo(G.player.pos) < 7" }],
  ['chasing, far', { ...O, react: true, stop: "B.plan === 'hunt' && mo.pos.distanceTo(G.player.pos) > 14" }],
  ['chasing you onto the stairs', { ...O, react: true, mins: 18, stop: "B.plan === 'hunt' && B.where === 'stair'" }],
  ['close by, unseen', { ...O, stop: "B.plan === 'stalk' && B.where === 'floor' && mo.pos.distanceTo(G.player.pos) < 14" }],
  ['looking for you', { ...O, react: true, stop: "B.plan === 'search' && B.pd.i > 0" }],
  ['lying in wait', { ...O, react: true, mins: 18, stop: "B.plan === 'ambush' && B.pd.wait > 3" }],
  ['on its way to lie in wait', { ...O, react: true, mins: 18, stop: "B.plan === 'ambush' && B.legs && !B.arrived()" }],
  ['going to a sound', { ...O, stop: "B.plan === 'investigate' && B.legs" }],
  ['slipping off, seen', { ...O, stop: "B.plan === 'retreat'" }],
  ['staring', { ...O, mins: 18, stop: "B.plan === 'stare' && B.pd.held > 0.3" }],
  ['done with you', { ...O, stop: "G.deaths > 0 && G.state === 'play' && B.plan === 'fed'" }],
];
if (want('moments')) for (const [i, [name, o]] of mine(M).entries()) {
  await start(); console.log(`closed while it was ${name}:`);
  const stop = o.stop.replace('p2(G)', "(G.player.zone && G.player.zone.level)");
  let ok = false; for (let k = 0; k < 2 && !ok; k++) { if (k) await fresh(); ok = await go({ ...o, stop }, seed0 + i * 7 + k * 31); } if (!ok) { console.log("    (it didn't come to that in the time)"); continue; }
  const a = await ev(() => { G_ = 0; __G.input.keys = {}; __G.input.pressed = {}; return L(); }).catch(() => ev(() => L())), b = await cont(); if (!must(b, 'saved')) continue;
  const off = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), same = a.plan === b.plan || a.state !== a.plan;
  must(off < 0.05 && a.where === b.where && !b.moved && b.active, `exactly where it was: ${a.where} ${a.L}, ${a.d} m from you (${off.toFixed(2)} m off, you ${Math.hypot(...a.me.map((v, k) => v - b.me[k])).toFixed(2)})`);
  must(same && alike(a.belief, b.belief) && a.canHunt === b.canHunt && a.shy === b.shy && a.noticedN === b.noticedN && Math.abs(a.planT - b.planT) < 0.1 && Math.abs(a.wind - b.wind) < 0.02, `with the same in mind: ${a.plan} (${a.why}) -> ${b.plan}, ${JSON.stringify([a.belief, b.belief])}`);
  must(!a.to === !b.to && alike(a.to, b.to), `and on its way to the same place ${JSON.stringify(a.to)} ${JSON.stringify(b.to)}`);
  const h = await ev(() => { __G.input.keys = { KeyW: true, KeyE: true }; __G.input.pressed = { KeyE: true, KeyF: true }; __G.game.sim(4); __G.input.keys = {}; __G.input.pressed = {}; return L(); }); must(Math.hypot(h.me[0] - b.me[0], h.me[2] - b.me[2]) < 0.01 && Math.hypot(h.x - b.x, h.z - b.z) < 0.01 && Math.abs(h.t - b.t) < 0.1 && h.st === 'play', 'four seconds on, keys held, nothing has moved (you neither) and no time has gone by');
  const q = await ev(walk, ['walk', seed0 + 500 + i, 1.5, !!o.clyde, 9, false, false, false, true, true, null, false]);
  must(q.W.off < 0.1 && q.W.badT < 1 && !q.jumps, `then it carries on: walked ${q.W.walked.toFixed(0)} m, stuck ${q.stuck}, ${JSON.stringify(q.plans)}`);
}
// the same chase with and without closing the game in the middle of it. You run for it, the same way each time
const run = ([secs, first, seed]) => {
  let a = seed | 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // (the same luck every time)
  const G = __G, mo = G.monster, p = G.player, I = G.input, g = p.zone.floor && p.zone.floor.grid; if (first) { window.PATH = null; }
  if (!window.PATH) { let best = null, bd = -1; const c = mo.candidates(mo.level).all; for (const near of [0.8, 2.5, 99]) for (let k = 0; !(best && k === 0) && k < c.length; k += 7) { const w = g.findPath(p.pos.x, p.pos.z, c[k][0], c[k][1], 20000); if (!w || w.some(([x, z]) => Math.hypot(x - mo.pos.x, z - mo.pos.z) < mo.pos.distanceTo(p.pos) - near)) continue; /* (away from it, not past it) */ let l = 0; for (let i = 1; i < w.length; i++) l += Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]); if (l > bd) { bd = l; best = w; } } window.PATH = best; window.PI = 1; }
  const d0 = mo.pos.distanceTo(p.pos); let t = 0; const t0 = G.t;
  while (G.t - t0 < secs - 1e-6 && mo.state !== 'kill' && t < 60) { const w = PATH[Math.min(PI, PATH.length - 1)], dx = w[0] - p.pos.x, dz = w[1] - p.pos.z; if (Math.hypot(dx, dz) < 0.35 && PI < PATH.length - 1) PI++; p.yaw = Math.atan2(-dx, -dz); I.keys = PI < PATH.length - 1 || Math.hypot(dx, dz) > 0.4 ? { KeyW: true, ShiftLeft: true } : {}; G.game.sim(1 / 30); t += 1 / 30; }
  I.keys = {}; return { path: PATH, pi: PI, d: +mo.pos.distanceTo(p.pos).toFixed(2), d0: +d0.toFixed(2), caught: mo.state === 'kill', t: +(G.t - t0).toFixed(2), me: p.pos.toArray().map((v) => +v.toFixed(1)) };
};
const setup = async (L0, gap) => { await start(); await ev(() => { document.getElementById('startBtn').click(); __G.game.startHeadless(); __G.partner.enable(false); __G.game.tp(40, 0, 8.5, 1.57); __G.game.sim(4); __G.game.powerOn(); __G.flags.maint = true; for (const l of __G.tower.UPPER) __G.director.visited.add(l); });
  return ev(([L0, gap]) => { const G = __G, mo = G.monster, f = G.world.floors.get(L0), g = f.grid; for (const d of f.doors) if (!d.lock) d.setAngle(d.maxPos || -d.maxNeg); const c = mo.candidates(L0).all; for (let k = 11; k < c.length; k++) { const a = c[k], n = c.find((q) => { const d = Math.hypot(q[0] - a[0], q[1] - a[1]); return Math.abs(d - gap) < 0.6 && g.walkLine(a[0], a[1], q[0], q[1]); }); if (!n) continue; G.game.tp(a[0], L0 * 4, a[1], 0); G.game.sim(0.1); mo.putBack({ where: 'floor', L: L0, x: n[0], z: n[1], y: L0 * 4, yaw: Math.atan2(a[0] - n[0], a[1] - n[1]) }); mo.brain.believe({ who: 'player', where: 'floor', level: L0, x: a[0], y: L0 * 4, z: a[1], kind: 'seen', vx: 0, vz: 0 }); mo.brain.lastSee = G.t; mo.brain.hunt('player', 'test'); return true; } return false; }, [L0, gap]); };
if (want('chase')) for (const [name, L0, gap] of mine([['5 m ahead', 1, 5], ['9 m ahead', 1, 9], ['5 m ahead', 2, 5], ['3 m ahead', 0, 3], ['9 m ahead', 2, 9]])) {
  if (!must(await setup(L0, gap), `you're ${name} of it, on ${L0}`)) continue;
  await ev(run, [0.5, true, 1]); const P = await ev(() => { window.dispatchEvent(new Event('pagehide')); __G.saves = false; return { raw: localStorage.getItem('headcount.run'), path: PATH, pi: PI }; });
  // each time from that same moment: a second at a time, the game closed (or not) after each of the first ones. The last way,
  // the phone just drops it, and what was last written counts
  const out = [], T = 10, back = async () => { await page.reload(); await ready(); await ev(() => { document.getElementById('contBtn').click(); while (__G.game.holdT > 1 / 30 + 1e-6) __G.game.sim(1 / 30); }); };
  for (const closes of [0, 1, 4]) {
    await ev((raw) => { __G.saves = false; localStorage.setItem('headcount.run', raw); }, P.raw); await back(); let pi = P.pi, r = null, t = 0;
    for (let k = 0; k < T; k++) {
      await ev(([a, b]) => { window.PATH = a; window.PI = b; }, [P.path, pi]); r = await ev(run, [1, false, 100 + k]); pi = r.pi; t += r.t; if (r.caught) break;
      if (k < closes) { await ev(() => { window.dispatchEvent(new Event('pagehide')); __G.saves = false; }); await back(); }
    }
    r.t = t; out.push(r); console.log(`    closed ${closes} times: ${r.caught ? `caught after ${r.t.toFixed(1)} s of running` : `not caught in ${T} s, ${r.d} m behind you`} at ${r.me}`);
  }
  const v = (r) => (r.caught ? r.t : T + r.d / 3);
  must(out.slice(1).every((r) => Math.abs(v(r) - v(out[0])) < 1.5), 'closing it makes no real difference, once or over and over');
}
if (want('caught')) for (const [name, when] of mine([['as it takes hold', 'mo.t > 0.1'], ['in the scream', 'mo.t > 0.9'], ['in the black', "mo.state === 'carry'"], ['taking Clyde', 'clyde']])) {
  if (!await setup(1, 4)) { must(false, 'set up'); continue; } console.log(`closed ${name}:`); const cl = when === 'clyde';
  const a = await ev(([when, cl]) => { const G = __G, mo = G.monster, B = mo.brain; if (cl) { G.partner.enable(true); const q = mo.pos, pa = G.partner; pa.place(q.x + 0.9, q.y, q.z, 0); G.game.sim(0.05); mo.takePartner(pa); G.game.sim(0.5); return { ...L(), ok: mo.state === 'take' }; } const f = new Function('mo', 'return ' + when); for (let t = 0; t < 40; t += 1 / 30) { G.game.sim(1 / 30); if ((mo.state === 'kill' || mo.state === 'carry') && f(mo)) return { ...L(), ok: true }; } return { ...L(), ok: false }; }, [when, cl]);
  if (!must(a.ok, 'it has ' + (cl ? 'him' : 'you'))) continue;
  // (gone without a word to the page, as a phone does it: what was already written counts)
  const b = name === 'as it takes hold' ? await (async () => { await ev(() => { __G.saves = false; }); await page.reload(); await ready(); return ev(() => { document.getElementById('contBtn').click(); __G.game.sim(1 / 30); return L(); }); })() : await cont();
  if (cl) must(b.clyde === 'dead' && b.st === 'play' && Math.hypot(a.x - b.x, a.z - b.z) < 0.1, `he's gone (${b.clyde}), and it's still there, ${b.plan}`);
  else must(b.deaths === 1 && Math.abs(b.me[1] + 4) < 1 && b.st === 'play' && b.active && b.plan === 'fed' && b.L === a.L, `it counted: ${b.deaths} death, you're in the safe room, it's ${b.plan} on ${b.L}`);
  const q = await ev(walk, ['walk', seed0 + 900, 1, false, 9, false, false, false, true, true, null, false]); must(q.W.off < 0.1 && q.W.badT < 1 && !q.jumps, `and goes on from there, walked ${q.W.walked.toFixed(0)} m`);
}
console.log(fails ? `${fails} FAILED` : 'PASS'); await close(); process.exit(fails ? 1 : 0);
