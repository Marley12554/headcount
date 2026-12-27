// Clyde's memory and his own way round the building:
//   1. memory: a real sighting is remembered with where and which way it went; his guess of where it is now
//   2. route: told nothing, he goes round where he last saw it, not past it
//   3. peek: before a door where he died, he stops, eases it open, looks and says why, then goes on
//   4. seek: he finds his own way to another floor (corridor, stair door, flights) and arrives
//   5. death: taken, he's back up in the safe room after a while and makes his own way back
//   6. your death: you respawn and he isn't moved with you; he comes to you on foot
//   7. hiding: a spot where he was found is never used again; a spot that worked is preferred
// usage: npm run dev && CHROME_PATH=... node tools/clyde.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 960, h: 540 });
await ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  const P = window.__P = {};
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet();
  P.place = (x, y, z, yaw = 0) => { G.game.tp(x, y, z, yaw, 0); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return s; };
  P.walk = (f) => (x, z) => { const g = f.grid, w = g.nearestWalkable(x, z, 2); return w ? [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2] : null; };
  P.said = []; const pa = G.partner, s0 = pa.say.bind(pa); pa.say = (k, o) => { P.said.push(k); return s0(k, o); };
  P.reset = () => { P.quiet(); pa.enable(true); pa.searchCool = 1e9; P.said.length = 0; };
});
const log = (s) => console.log(s);
const verdict = (name, r) => { r.rows.forEach((s) => log('  ' + s)); log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}` + (r.fails.length ? '\n  - ' + r.fails.join('\n  - ') : '')); };

if (want(1)) verdict('memory', await ev(() => {
  const G = __G, P = __P, pa = G.partner, mo = G.monster, rows = [], fails = [];
  const f = G.world.floors.get(1), g = f.grid; P.reset();
  // you and Clyde at one end of a long open run on that floor; it walks across the far end
  let ln = null; for (let z = g.Z0 + 2; z < g.Z1 - 2 && !ln; z += 0.5) for (let x = g.X0 + 2; x < g.X1 - 18 && !ln; x += 0.5) if ([0, 0.5].every((o) => g.walkLine(x, z + o, x + 15, z + o)) && !g.losBlocked(x + 0.8, 1.6, z + 0.35, x + 12, 1.6, z) && !g.losBlocked(x + 0.8, 1.6, z + 0.35, x + 14.4, 1.6, z)) ln = { x, z };
  if (!ln) return { rows, fails: ['no long open run on floor 1 to test on'] };
  P.place(ln.x, 4, ln.z, -Math.PI / 2); pa.place(ln.x + 0.8, 4, ln.z + 0.35, -Math.PI / 2); pa.setMode('wait'); P.idle(0.5);
  mo.update = () => {}; mo.appear(1, ln.x + 12, ln.z, 0); mo.setState('stand', { kind: 'stand', noticedT: 0, reaction: { kind: 'stare', t: 0, watched: -1e9, away: -1e9, dur: 1e9 }, unseenT: 0, holdT: 1e9, gasped: false });
  pa.yaw = -Math.PI / 2; pa.headYaw = 0;
  for (let t = 0; t < 2; t += 1 / 30) { mo.pos.x = ln.x + 12 + t * 1.2; if (mo.state !== 'stand') mo.state = 'stand'; P.frame({}); }
  delete mo.update;
  mo.active = false; mo.pos.set(0, -100, 0);
  const e = pa.memory.lastOf('seen', 1);
  rows.push(`seen: ${e ? `from ${e.x0.toFixed(1)},${e.z0.toFixed(1)} to ${e.x1.toFixed(1)},${e.z1.toFixed(1)}, going ${e.hx.toFixed(2)},${e.hz.toFixed(2)}` : 'nothing'}`);
  if (!e) fails.push('the sighting was not remembered'); else if (e.hx < 0.8) fails.push('the way it was going was not remembered');
  P.idle(10);
  const est = pa.memory.estimate(1);
  rows.push(`10 s later he thinks it's near ${est ? `${est.x.toFixed(1)},${est.z.toFixed(1)} give or take ${est.r.toFixed(1)} m (sure ${(est.conf * 100).toFixed(0)}%)` : 'nowhere'}`);
  if (!est || est.x < e.x1) fails.push('his guess did not move on the way it was going');
  return { rows, fails };
}));

if (want(2)) verdict('route round it', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  const f = G.world.floors.get(0), g = f.grid; P.reset();
  // somewhere open in the lobby with a straight path through the middle
  let best = null;
  for (let tries = 0; tries < 8000 && !best; tries++) {
    const ax = 12 + Math.random() * 34, az = 1 + Math.random() * 12, bx = ax + (Math.random() - 0.5) * 18, bz = az + (Math.random() - 0.5) * 18;
    const p0 = g.findPath(ax, az, bx, bz, 25000); if (!p0 || p0.length < 2 || Math.hypot(bx - ax, bz - az) < 10) continue;
    const mid = p0[Math.floor(p0.length / 2)];
    let open = 0; for (let a = 0; a < 8; a++) if (g.nearestWalkable(mid[0] + Math.cos(a) * 2.6, mid[1] + Math.sin(a) * 2.6, 0.1)) open++;
    if (open < 7 || Math.hypot(mid[0] - ax, mid[1] - az) < 4 || Math.hypot(mid[0] - bx, mid[1] - bz) < 4) continue;
    // (and there is a way round: not a gap that everyone has to go through)
    const len = (q) => q.reduce((n, c, i) => n + (i ? Math.hypot(c[0] - q[i - 1][0], c[1] - q[i - 1][1]) : 0), 0), round = g.findPath(ax, az, bx, bz, 25000, (sx, sz) => (Math.hypot((sx + 0.5) * 0.2 - mid[0], (sz + 0.5) * 0.2 - mid[1]) < 2.8 ? 1e6 : 0));
    if (!round || len(round) > len(p0) * 1.5) continue;
    best = { ax, az, bx, bz, mx: mid[0], mz: mid[1], p0 };
  }
  if (!best) return { rows, fails: ['no open place found to test it in'] };
  pa.place(best.ax, 0, best.az, 0);
  pa.memory.add({ kind: 'seen', level: 0, x0: best.mx, z0: best.mz, x1: best.mx, z1: best.mz, tLast: G.t, hx: 0, hz: 0, t: G.t });
  const p1 = g.findPath(best.ax, best.az, best.bx, best.bz, 25000, pa.avoidCost(best.bx, best.bz));
  const minD = (P_) => Math.min(...P_.map((q) => Math.hypot(q[0] - best.mx, q[1] - best.mz)));
  rows.push(`straight path passes ${minD(best.p0).toFixed(1)} m from where he saw it; his path passes ${p1 ? minD(p1).toFixed(1) : '-'} m`);
  if (!p1 || minD(p1) < 2.5) fails.push('he walked past where he just saw it');
  return { rows, fails };
}));

if (want(3)) verdict('peek', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  // a shut door on floor 3 with room on both sides; he died just past it
  const f = G.world.floors.get(1), g = f.grid;
  let pick = null;
  for (const d of f.doors) {
    if (d.lock || d.kind !== 'wood') continue;
    const n = d.axis === 'x' ? [0, 1] : [1, 0];
    const a = g.nearestWalkable(d.mid.x - n[0] * 2.5, d.mid.z - n[1] * 2.5, 0.4), b = g.nearestWalkable(d.mid.x + n[0] * 3, d.mid.z + n[1] * 3, 0.4);
    if (!a || !b) continue;
    const A = [(a[0] + 0.5) * 0.2, (a[1] + 0.5) * 0.2], B = [(b[0] + 0.5) * 0.2, (b[1] + 0.5) * 0.2];
    const path = g.findPath(A[0], A[1], B[0], B[1], 20000); if (!path || path.length > 6) continue;
    // you stand well away and out of his sight, or he comes over to you instead
    let away = null;
    for (const [ox, oz] of [[-6, 0], [6, 0], [0, -6], [0, 6], [-9, 0], [9, 0], [0, -9], [0, 9]]) {
      const c = g.nearestWalkable(A[0] + ox, A[1] + oz, 0.4); if (!c) continue;
      const C = [(c[0] + 0.5) * 0.2, (c[1] + 0.5) * 0.2];
      if (Math.hypot(C[0] - A[0], C[1] - A[1]) > 5 && [A, B].every((q) => g.losBlocked(C[0], 1.6, C[1], q[0], 1.6, q[1]))) { away = C; break; }
    }
    if (!away) continue;
    pick = { d, A, B, away }; break;
  }
  if (!pick) return { rows: ['(no door found)'], fails: ['no door to test'] };
  const { d, A, B, away } = pick;
  if (d.isOpen) d.close && d.close();
  pa.memory.add({ kind: 'died', level: 1, x: B[0], z: B[1], t: G.t - 120 });
  P.place(away[0], 4, away[1], 0);
  pa.place(A[0], 4, A[1], 0); pa.startSeek({ level: 1, x: B[0], z: B[1] }, null);
  let peeked = false, opened = false, there = false, t = 0;
  for (; t < 20; t += 1 / 30) { P.frame({}); if (pa.peek) peeked = true; if (d.isOpen) opened = true; if (Math.hypot(pa.pos.x - B[0], pa.pos.z - B[1]) < 1) { there = true; break; } }
  rows.push(`door at ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}: peeked ${peeked}, door opened ${opened}, got there ${there} in ${t.toFixed(1)} s, said ${P.said.join(',')}`);
  if (!peeked) fails.push('he did not stop to look before the door');
  if (!P.said.includes('peekDied')) fails.push('he did not say why');
  if (!there) fails.push('he never went through after looking');
  return { rows, fails };
}));

if (want(4)) verdict('seek another floor', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  const out = [];
  const L = [...G.world.floors.keys()].filter((k) => k >= -1).sort((a, b) => a - b); rows.push('floors: ' + L.join(','));
  // the stair doors as the game has them shut most of these floors off; for the walking test, every door is passable
  const st = G.world.stair, saved = new Map(); for (const s of G.world.stairs) for (const [k, d] of s.doors) { saved.set(d, d.lock); d.lock = null; if (d.barricade) d.barricade = false; }
  for (const f of G.world.floors.values()) for (const q of Object.values(f.jams || {})) q.free(); // (and what fell on floor 2's is shifted, as the bar does: an unlocked door with it still leaning there opens a hand's width)
  const cfgB = new Map(); for (const k in st.cfg.doors) { cfgB.set(k, st.cfg.doors[k].barricade); st.cfg.doors[k].barricade = false; }
  const legs = [[-1, 1], [1, 0], [0, 2], [2, -1]];
  for (const [l0, l1] of legs) {
    const f0 = G.world.floors.get(l0), f1 = G.world.floors.get(l1);
    const s = f0.grid.nearestWalkable(30, 12, 6), e = f1.grid.nearestWalkable(36, 20, 6);
    const sx = (s[0] + 0.5) * 0.2, sz = (s[1] + 0.5) * 0.2, ex = (e[0] + 0.5) * 0.2, ez = (e[1] + 0.5) * 0.2;
    P.place(ex - 30, l1 * 4, ez, 0); // you, out of sight
    { const q = G.world.floors.get([-1, 0, 1, 2].find((k) => k !== l0 && k !== l1)).grid.nearestWalkable(40, 5, 6); G.game.tp((q[0] + 0.5) * 0.2, [-1, 0, 1, 2].find((k) => k !== l0 && k !== l1) * 4, (q[1] + 0.5) * 0.2, 0, 0); } // (not anywhere he can see)
    pa.place(sx, l0 * 4, sz, 0); pa.startSeek({ level: l1, x: ex, z: ez }, null); pa.lastSawP = null;
    let t = 0, maxStill = 0, still = 0, jumps = 0, last = pa.pos.clone();
    for (; t < 150; t += 1 / 30) {
      P.frame({});
      const mv = pa.pos.distanceTo(last); if (mv > 0.6) jumps++; last.copy(pa.pos);
      still = pa.speed < 0.2 ? still + 1 / 30 : 0; maxStill = Math.max(maxStill, still);
      if (pa.zone && pa.zone.kind === 'floor' && pa.zone.level === l1 && Math.hypot(pa.pos.x - ex, pa.pos.z - ez) < 1.2) break;
    }
    const ok = t < 150; // (he has never been on any of these floors: he has to find the stairs first)
    out.push(`${l0} to ${l1}: ${ok ? 'arrived in ' + t.toFixed(0) + ' s' : 'did not arrive (' + pa.pos.x.toFixed(1) + ',' + pa.pos.y.toFixed(1) + ',' + pa.pos.z.toFixed(1) + ' ' + (pa.zone ? pa.zone.kind : '-') + ' ' + pa.mode + ')'}, longest standing still ${maxStill.toFixed(1)} s, jumps ${jumps}`);
    if (!ok) fails.push(`he could not get from floor ${l0} to floor ${l1}`);
    if (jumps) fails.push(`he jumped (${l0} to ${l1})`);
  }
  rows.push(...out);
  for (const [d, l] of saved) d.lock = l; for (const [k, b] of cfgB) st.cfg.doors[k].barricade = b;
  return { rows, fails };
}));

if (want(5)) verdict('his death and return', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  // (the parking level: the stair doors up the building only open from their floor's side, so it's somewhere he
  // can get back to from the stairs on his own)
  const LV = -1, Y = LV * 4, f = G.world.floors.get(LV), w = f.grid.nearestWalkable(30, 20, 6), x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2;
  P.place(x + 2, Y, z, 0); pa.place(x, Y, z, 0); P.idle(1);
  pa.taken();
  P.place(x + 2, Y, z, 0); G.player.pos.set(x + 2, Y, z);
  let t = 0; for (; t < 30; t += 1 / 30) { P.frame({}); if (pa.alive) break; }
  rows.push(`back up after ${t.toFixed(0)} s at ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)}, mode ${pa.mode}, going to ${pa.seekTo ? pa.seekTo.level + ':' + pa.seekTo.x.toFixed(1) + ',' + pa.seekTo.z.toFixed(1) : '-'}`);
  if (!pa.alive) fails.push('he never came back');
  const C = G.checkpoint; if (pa.alive && (Math.abs(pa.pos.y - C.y) > 0.5 || Math.hypot(pa.pos.x - C.x, pa.pos.z - C.z) > 3)) fails.push('he did not come back in the safe room');
  // he walks back up; you wait where he died
  G.game.tp(x + 2, Y, z, 0, 0);
  let seen = false; for (t = 0; t < 120; t += 1 / 30) { P.frame({}); if (pa.mode === 'follow' && Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z) < 18 && Math.abs(pa.pos.y - Y) < 1) { seen = true; break; } }
  rows.push(`found you after ${t.toFixed(0)} s (${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.mode}); said ${P.said.join(',')}`);
  if (!seen) fails.push('he never made it back to you');
  if (!P.said.includes('seekCareful')) fails.push('he did not say he was going carefully, back to where he died');
  return { rows, fails };
}));

if (want(6)) verdict('your death', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  const LV = 2, Y = LV * 4, f = G.world.floors.get(LV), w = f.grid.nearestWalkable(30, 20, 6), x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2;
  P.place(x + 2, Y, z, 0); pa.place(x, Y, z, 0); P.idle(1);
  const before = pa.pos.clone();
  G.state = 'dead'; P.frame({}); G.game.respawn(false); if (Math.abs(G.player.pos.y - G.checkpoint.y) > 0.5) fails.push('you never woke up in the safe room: nothing was tested');
  const moved = pa.pos.distanceTo(before);
  G.state = 'play'; P.said.length = 0; for (let i = 0; i < 90; i++) P.frame({}); if (P.said.includes('reunion')) fails.push('he greeted you with you two floors away');
  rows.push(`you respawned at ${G.player.pos.x.toFixed(0)},${G.player.pos.y.toFixed(0)},${G.player.pos.z.toFixed(0)}, he's at y ${pa.pos.y.toFixed(1)}; he moved ${moved.toFixed(2)} m with you (should be 0), mode ${pa.mode}`);
  if (moved > 0.2) fails.push('he was moved with you');
  let t = 0; for (; t < 120; t += 1 / 30) { P.frame({}); if (pa.mode === 'follow' && Math.abs(pa.pos.y - G.player.pos.y) < 1 && Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z) < 18) break; }
  rows.push(`he came to you on foot in ${t.toFixed(0)} s; said ${P.said.join(',')}`);
  if (t >= 120) fails.push('he never came to you');
  return { rows, fails };
}));

if (want(7)) verdict('hiding spots', await ev(() => {
  const G = __G, P = __P, pa = G.partner, rows = [], fails = [];
  P.reset();
  const f = G.world.floors.get(1), w = f.grid.nearestWalkable(30, 20, 6), x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2;
  pa.place(x, 4, z, 0); P.place(x + 2, 4, z, 0); P.idle(0.5);
  const first = pa.findCover();
  pa.memory.add({ kind: 'hidFound', level: 1, x: first.x, z: first.z });
  const second = pa.findCover();
  rows.push(`first choice ${first.x.toFixed(1)},${first.z.toFixed(1)}; after being found there: ${second ? second.x.toFixed(1) + ',' + second.z.toFixed(1) : 'none'}`);
  if (second && Math.hypot(second.x - first.x, second.z - first.z) < 1.8) fails.push('he picked the spot where he was found');
  // a spot that worked, a little further off, wins over a closer one
  pa.memory.add({ kind: 'hidOk', level: 1, x: second.x, z: second.z });
  const third = pa.findCover();
  rows.push(`after it worked at the second spot: ${third.x.toFixed(1)},${third.z.toFixed(1)} (ok ${third.ok || 0})`);
  if (!third.ok) fails.push('he did not go back to the spot that worked');
  pa.command('hide'); rows.push(`said ${P.said.join(',')}`);
  if (!P.said.includes('hideSame')) fails.push('he did not say it worked last time');
  return { rows, fails };
}));
await close();
