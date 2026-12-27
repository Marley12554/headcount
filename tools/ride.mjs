// The way down off the roof. Being on it, or about to be, changes nothing for the thing in the building: it's never taken
// away or put anywhere, it can come for you there and catch you there, and only setting off gets you out of its reach.
// Nothing here passes by being skipped: a step that isn't there to take is a failure, and each case first checks you're on it.
// usage: npm run dev && CHROME_PATH=... node tools/ride.mjs [only=onoff,stood,saved,leave,restart] [part=1/3]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5), part = (process.argv.find((a) => a.startsWith('part=')) || 'part=1/1').slice(5).split('/').map(Number), mine = (l) => l.filter((_, i) => i % part[1] === part[0] - 1), want = (k) => !only || only.split(',').includes(k);
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' });
const ready = async () => { await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); await ev(() => { __G.audio.init = () => {}; }); };
let fails = 0; const must = (ok, s) => { if (!ok) fails++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}`); };
await ready();
const lib = () => {
  const G = __G, mo = G.monster, B = mo.brain; window.requestAnimationFrame = () => 0;
  const find = (x, y, z, r = 0.8, pred = null) => { let b = null, bd = r; for (const it of G.interact.items) { if (it.enabled && !it.enabled()) continue; if (pred && !pred(it)) continue; const p = typeof it.pos === 'function' ? it.pos() : it.pos, d = Math.hypot(p.x - x, p.y - y, p.z - z); if (d < bd) { bd = d; b = it; } } return b; };
  const T = window.T = { jumps: [], off: 0, last: null,
    // every step is watched: it must be there, and nowhere it couldn't have walked to since the last one
    sim(sec, stop) { for (let t = 0; t < sec; t += 1 / 30) { G.game.sim(1 / 30); const a = mo.pos, l = T.last, held = mo.state === 'kill' || mo.finale;
      if (!mo.active && !mo.finale) T.off += 1 / 30; if (l && !held && !l.held) { const d = Math.hypot(a.x - l.x, a.y - l.y, a.z - l.z); if (d > 0.7) T.jumps.push([+G.t.toFixed(1), +d.toFixed(1), mo.state]); } T.last = { x: a.x, y: a.y, z: a.z, held };
      if (stop && stop()) return t; } return null; },
    begin() { document.getElementById('startBtn').click(); G.game.startHeadless(); G.partner.enable(false); G.game.tp(40, 0, 8.5, 1.57); G.game.sim(4); G.game.powerOn(); for (const L of G.tower.UPPER) G.director.visited.add(L);
      Object.assign(G.roofST, { on: true, s: 8, deployed: true, gateOpen: true }); G.roofST.pose(); B.k.roofOpen = true; G.game.tp(39.5, G.tower.ROOF_Y, 1.4, 0); G.game.sim(0.2); },
    put(where, L, x, z, y) { mo.putBack({ where, L, x, z, y: y ?? L * 4, yaw: 0 }); T.last = null; },
    chase() { B.k.roofOpen = true; B.believe({ who: 'player', where: 'floor', level: G.tower.ROOF, x: G.player.pos.x, y: G.tower.ROOF_Y, z: Math.max(1.25, G.player.pos.z), kind: 'seen', vx: 0, vz: 0 }); B.lastSee = G.t; B.hunt('player', 'test'); },
    on() { const i = find(39.5, G.tower.ROOF_Y + 0.7, -0.25); if (!i) return false; i.use(); return true; },
    off_() { const i = find(39.5, G.tower.ROOF_Y + 0.9, 0.55); if (!i) return false; i.use(); return true; },
    // really on it: standing on the platform, not still stepping across (or never having pressed anything)
    aboard() { const R = G.roofST, z = G.player.zone; return !!(R.riding && !R.stepping && z && z.kind === 'gondola'); },
    ashore() { const R = G.roofST, z = G.player.zone; return !R.riding && !R.stepping && !!z && z.kind === 'floor' && z.level === G.tower.ROOF; },
    // get on, and say what happened: nothing to press, caught on the way, or on
    board(sec = 3) { if (!T.on()) return 'nothing to press to get on'; T.sim(sec, () => mo.state === 'kill'); return mo.state === 'kill' ? 'caught' : T.aboard() ? 'on' : 'pressed it, but not on it'; },
    go(dir, sec, stop) { G.roofST.dir = dir; const t = T.sim(sec, stop); G.roofST.dir = 0; T.sim(0.5); return t; },
    look() { const R = G.roofST; return { where: B.where, L: mo.level, x: +mo.pos.x.toFixed(2), y: +mo.pos.y.toFixed(2), z: +mo.pos.z.toFixed(2), plan: B.plan, state: mo.state, active: mo.active, riding: R.riding, away: R.away, py: +R.py.toFixed(2), fin: G.director.finale, mf: !!mo.finale, d: +mo.pos.distanceTo(G.player.pos).toFixed(1), st: G.state, zone: G.player.zone && G.player.zone.kind, me: G.player.pos.toArray().map((v) => +v.toFixed(1)), deaths: G.deaths }; } };
};
const fresh = async () => { await ev(() => { __G.saves = false; localStorage.clear(); }); await page.reload(); await ready(); await ev(() => localStorage.clear()); await ev(lib); await ev(() => T.begin()); };
const cont = async () => { const ok = await ev(() => { window.dispatchEvent(new Event('pagehide')); return !!localStorage.getItem('headcount.run'); }); if (!ok) return null; await page.reload(); await ready(); await ev(lib); return ev(() => { document.getElementById('contBtn').click(); const q = T.look(); __G.game.sim(5); T.last = null; return q; }); };
// where it is when you get on
const { ROOF: RF, ROOF_Y: RY, TOP, UPPER } = await ev(() => ({ ROOF: __G.tower.ROOF, ROOF_Y: __G.tower.ROOF_Y, TOP: __G.tower.TOP, UPPER: __G.tower.UPPER }));
const SPOTS = [['close by on the roof', 'floor', RF, 36, 4], ['far across the roof', 'floor', RF, 6, 30], ['on the stairs', 'stair', TOP, 17.4, 24.5, RY - 4], ['a floor down', 'floor', TOP, 24, 6], ['low in the building', 'floor', UPPER[0], 24, 6]];
const place = (s) => ev(([, w, L, x, z, y]) => { let at = [x, z]; if (w === 'floor') { const g = __G.world.floors.get(L).grid, n = g.nearestWalkable(x, z, 8); at = [(n[0] + 0.5) / 5, (n[1] + 0.5) / 5]; } else { const q = __G.world.stairs[0].place.landPt; at = Array.isArray(q) ? q : [q.x, q.z]; } T.put(w, L, at[0], at[1], y); }, s);
let first = true; const start = async () => { if (first) { first = false; await ev(lib); await ev(() => T.begin()); } else await fresh(); };

// for every case that's about being on it: you have to be on it first, or the case has shown nothing
const aboard = async (sec = 2.8) => { const w = await ev((q) => T.board(q), sec); must(w === 'on', 'you are on it before this starts' + (w === 'on' ? '' : ': ' + w)); return w === 'on'; };

if (want('onoff')) for (const [s, chase, quiet] of mine([[SPOTS[4], false, true], ...SPOTS.flatMap((s) => [[s, false], [s, true]])])) {
  await start(); console.log(`on and off it, over and over, ${quiet ? 'with nothing coming' : s[0] + (chase ? ', coming for you' : '')}:`); await place(s);
  const r = await ev(([c, quiet]) => { const G = __G; if (quiet) { __G.monster.update = () => {}; } if (c) T.chase(); let n = 0, caught = null, broke = null; const dead = () => __G.monster.state === 'kill'; const t0 = G.t;
    for (let k = 0; k < 5 && !caught && !broke; k++) {
      const w = T.board(3.2); if (w === 'caught') { caught = 'getting on'; break; } if (w !== 'on') { broke = `go ${k + 1}: ${w}`; break; }
      if (k % 2) { T.go(-1, 1.2, dead); if (!dead()) T.go(1, 3, dead); if (dead()) { caught = 'on it'; break; } }
      if (!T.off_()) { broke = `go ${k + 1}: nothing to press to get off`; break; } T.sim(3, dead); if (dead()) { caught = 'getting off'; break; } if (!T.ashore()) { broke = `go ${k + 1}: not back on the roof`; break; }
      n++;
    }
    return { n, caught, broke, after: +(G.t - t0).toFixed(1), ...T.look(), jumps: T.jumps, off: T.off }; }, [chase, !!quiet]);
  console.log(`    ${r.n} full times on and off, ${r.caught ? 'caught ' + r.caught : 'not caught'} (${r.after} s), it's ${r.plan} on ${r.where} ${r.L}, ${r.d} m away`);
  must(!r.broke, 'every step was there to take' + (r.broke ? ': ' + r.broke : ''));
  if (quiet) must(r.n === 5 && !r.caught, `all 5 goes, on and off (${r.n})`); else must(r.n === 5 || r.caught, `5 goes, or caught trying (${r.n})`);
  must(r.off === 0 && !r.jumps.length && !r.mf && !r.fin, `always there, and only ever walked ${r.jumps.length ? JSON.stringify(r.jumps) : ''}`);
}
if (want('stood')) for (const [s, low] of mine([[SPOTS[0], 0], [SPOTS[1], 0], [['in the roof\'s far corner', 'floor', RF, 44, 30], 0], [SPOTS[1], 0.8]])) {
  await start(); console.log(`stood on it, ready to go${low ? ', a little way down' : ''}, ${s[0]}, coming for you:`); if (!await aboard(3)) continue;
  if (low) must(await ev((low) => { T.go(-1, 5, () => __G.roofST.py < __G.tower.ROOF_Y - low); return T.aboard() && __G.roofST.py < __G.tower.ROOF_Y - low + 0.05; }, low), 'and that far down');
  await place(s); must(await ev(() => T.aboard()), 'still on it as it sets off for you');
  const r = await ev(() => { T.chase(); const t = T.sim(120, () => __G.monster.state === 'kill'); return { t, ...T.look(), jumps: T.jumps, off: T.off }; });
  if (r.t === null) console.log((await ev(() => __G.monster.brain.log.slice(-25))).join('\n'));
  must(r.t !== null, `it gets you: ${r.t === null ? JSON.stringify(r) : 'after ' + r.t.toFixed(1) + ' s'}`); must(!r.off && !r.jumps.length, 'having walked there ' + JSON.stringify(r.jumps));
  if (r.t === null) continue;
  const q = await ev(() => { T.sim(20, () => __G.state === 'play'); T.sim(3); return { ...T.look(), off: T.off, step: __G.roofST.stepping, lock: __G.player.lockMove, sp: !!__G.world.special, plat: +__G.roofST.plat.position.y.toFixed(2) }; });
  must(q.st === 'play' && !q.riding && !q.away && !q.step && !q.lock && !q.sp && !q.fin && !q.mf && q.active && q.me[1] < 1 && q.zone !== 'gondola', 'you come back where you started from, it stays about ' + JSON.stringify(q));
  const w = await ev(() => { const mo = __G.monster, x = mo.pos.x, z = mo.pos.z; T.sim(25); return { gone: +Math.hypot(mo.pos.x - x, mo.pos.z - z).toFixed(1), stuck: mo.brain.where === 'floor' && mo.level === __G.tower.ROOF && mo.pos.z < 1 }; }); must(w.gone > 3 && !w.stuck, `it walks off from there (${w.gone} m)`);
  const c = await cont(); must(c && c.st === 'play' && c.active && !c.riding && c.me[1] < 1 && !c.fin, 'Continue after that ' + JSON.stringify(c));
  const again = await ev(() => { __G.game.tp(39.5, __G.tower.ROOF_Y, 1.4, 0); T.sim(0.3); return { ok: T.board(3.2), ...T.look() }; });
  must(again.ok === 'on' || again.ok === 'caught', 'and it can be got on again: ' + again.ok);
}
if (want('saved')) {
  const M = [['about to get on', 0], ['stood on it', 1], ['a little way down', 2], ['just before it is too late to go back', 3], ['going back up', 4]];
  for (const [s, m, i] of mine(SPOTS.flatMap((s, i) => M.map((m, j) => [s, m, i, j]).filter((q) => q[3] && (i + q[3]) % 2 === 0)))) {
    // (off the ride, the ordinary rule for Continue holds)
    await start(); console.log(`closed ${m[0]}, ${s[0]}:`); if (!await aboard()) continue; await ev((k) => { if (k === 2) T.go(-1, 1.2); if (k === 3) T.go(-1, 9, () => __G.roofST.py < __G.tower.ROOF_Y - 1.84); if (k === 4) { T.go(-1, 1.4); T.go(1, 0.6); } }, m[1]);
    await place(s); if (i < 3) await ev(() => T.chase()); const a = await ev(() => { T.sim(0.4); return T.look(); });
    if (a.state === 'kill') { must(false, 'it had you before this could be closed: nothing shown'); continue; } must(await ev(() => T.aboard()), 'you are on it as this is closed');
    const b = await cont(); if (!b) { must(false, 'nothing was saved'); continue; }
    const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    must(b.active && b.where === a.where && b.L === a.L && d < 0.7 && !b.fin, `it's where it was (${d.toFixed(2)} m off): ${a.where} ${a.L} ${a.plan} -> ${b.where} ${b.L} ${b.plan}`); must(b.riding && !b.away && Math.abs(b.py - a.py) < 0.3, `so are you (${a.py} -> ${b.py})`);
    // (cont() has already run 5 s: the countdown and the first 2 s. Left alone, from 5 m off it has you in 0.8)
    const q = await ev(() => { const t = T.sim(25, () => __G.monster.state === 'kill'); return { t, jumps: T.jumps, off: T.off, ...T.look() }; }); must(!q.off && !q.jumps.length && (q.t === null || q.t > 0), `and carries on from there (${q.t === null ? q.plan + ' on ' + q.where + ' ' + q.L : 'has you after ' + q.t.toFixed(1) + ' s'}) ${q.jumps.length ? JSON.stringify(q.jumps) : ''}`);
  }
}
const down = () => ev(() => { const G = __G, mo = G.monster; const o = { seen: null, handed: null, real: null, beats: [], caught: false }; let was = null, wasSeen = false; G.roofST.dir = -1;
  for (let t = 0; t < 70 && !G.roofST.landed; t += 1 / 30) { if (!mo.finale) { was = T.look(); wasSeen = mo.inYourSight(); } G.input && 0; T.sim(1 / 60); if (mo.state === 'kill') { o.caught = true; break; } if (mo.finale && o.handed === null) { o.handed = +G.roofST.py.toFixed(1); o.real = was; o.seen = wasSeen; } if (mo.finale && mo.finale.cur !== null && o.beats[o.beats.length - 1] !== mo.finale.cur) o.beats.push(mo.finale.cur); }
  T.sim(1); return { ...o, land: G.roofST.landed, lobby: !!(mo.finale && mo.finale.lobbyOn), jumps: T.jumps, ...T.look() }; });
const finish = async () => { const r = await ev(() => { const p = __G.player.pos; const G = __G; let b = null; for (const it of G.interact.items) if (it.radius === 0.55 && (!it.enabled || it.enabled()) && it.anyLevel) b = it; if (!b) return { no: true }; b.use(); T.sim(3); for (let t = 0; t < 60 && G.state === 'play'; t += 1 / 30) { G.game.sim(1 / 30); } return T.look(); }); must(r.st === 'end', 'off it, and it ends ' + (r.st === 'end' ? '' : JSON.stringify(r))); };
if (want('leave')) for (const s of mine([...SPOTS, ['low in the building, closed on the way', ...SPOTS[4].slice(1)]])) {
  await start(); console.log(`leaving, ${s[0]}:`); if (!await aboard()) continue; await place(s); if (s === SPOTS[1]) await ev(() => T.chase());
  if (/closed/.test(s[0])) { await ev(() => { __G.roofST.dir = -1; T.sim(6); __G.roofST.dir = 0; T.sim(1); }); const b = await cont(); must(b && b.fin && b.riding && b.away && await ev(() => T.aboard()), 'closed half way and continued ' + JSON.stringify(b)); const up = await ev(() => { T.go(1, 30); return T.look(); }); must(up.py <= RY - 1.89, `it won't go back up past there (${up.py})`); }
  must(await ev(() => T.aboard()), 'on it as it sets off'); const r = await down(); console.log('    ' + JSON.stringify({ handed: r.handed, seen: r.seen, beats: r.beats, was: r.real && [r.real.where, r.real.L] }));
  must(r.land && !r.caught && r.beats.length === 2 && r.lobby, 'down, and all of it plays'); must(!r.seen && !r.jumps.length, 'it wasn\'t in your sight when it went ' + JSON.stringify(r.jumps)); await finish();
}
if (want('restart')) for (const s of mine([SPOTS[1], SPOTS[2], SPOTS[4]])) {
  await start(); console.log(`begun again from the menu half way down, ${s[0]}:`); if (!await aboard()) continue; await place(s);
  const r = await ev(() => { T.go(-1, 8); const real = __G.monster.finale && __G.monster.finale.real, on = T.aboard(); __G.game.respawn(true); return { real, on, ...T.look() }; }); await page.waitForTimeout(800);
  const q = await ev(() => { T.sim(1.5); return { ...T.look() }; }); must(r.on, 'on it half way down'); must(r.real && q.active && !q.mf && !q.fin && !q.riding && q.me[1] < 1 && Math.hypot(q.x - r.real.x, q.y - r.real.y, q.z - r.real.z) < 6, 'it\'s back where it was ' + JSON.stringify([r.real, q]));
}
console.log(fails ? `${fails} FAILED` : 'all ok'); await close(); process.exit(fails ? 1 : 0);
