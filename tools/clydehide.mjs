// "Hide": where does Clyde go? From many places on every floor, with the thing heard near, heard far off and not heard at all: how far,
// how long, whether he went towards it, what of him shows, and whether it's a real hiding place. Then the rules round it.
// usage: npm run dev && NO_DRAW=1 NO_TREES=1 CHROME_PATH=... node tools/clydehide.mjs [only=1,2,3,4] [floor=1] [n=12] [v=1]
import { open } from './harness.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, only = arg('only', '').split(',').filter(Boolean).map(Number), run = (k) => !only.length || only.includes(k);
const N = +arg('n', 12), floors = arg('floor', '-1,0,1,2').split(',').map(Number), V = arg('v', '');
const { ev, close, page } = await open({ w: 320, h: 180, query: 'save' });
await ev(() => {
  window.requestAnimationFrame = () => 0;
  const G = __G, mo = G.monster, pa = G.partner; Object.assign(window, { G, mo, pa }); G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); pa.enable(true); mo.update = () => {}; mo.active = false; G.director.update = () => {};
  G.said = []; const say = pa.say.bind(pa); pa.say = (k, o) => { G.said.push(k); say(k, o); };
  let sd = 1; window.seed = (n) => { sd = n * 7919 + 13; }; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
  const q = (w) => [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2];
  window.grid = (L) => G.world.floors.get(L).grid; window.near = (L, x, z, r = 3) => { const w = grid(L).nearestWalkable(x, z, r); return w && q(w); };
  // the room somebody is in: everywhere on foot without going through a door's opening (subcells)
  window.room = (L, x, z) => { const f = G.world.floors.get(L), g = f.grid, D = new Set(); for (const d of f.doors) for (let a = d.a0 - 0.1; a <= d.a1 + 0.1; a += 0.1) for (let c = -0.3; c <= 0.3; c += 0.1) D.add(d.axis === 'x' ? g.si(Math.floor(a * 5), Math.floor((d.c + c) * 5)) : g.si(Math.floor((d.c + c) * 5), Math.floor(a * 5)));
    const s = new Uint8Array(g.SW * g.SH), w = g.nearestWalkable(x, z, 2), Q = [w]; s[g.si(...w)] = 1; for (let h = 0; h < Q.length; h++) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = Q[h][0] + u, b = Q[h][1] + v; if (!g.in(a, b)) continue; const i = g.si(a, b); if (s[i] || !g.walk[i] || D.has(i)) continue; s[i] = 1; Q.push([a, b]); }
    return { has: (x1, z1) => { const w1 = g.nearestWalkable(x1, z1, 1.2); return !!w1 && !!s[g.si(...w1)]; }, n: Q.length, Q }; };
  // how much of the floor round him (his room, within 10 m) he shows from, somebody standing there. In a closed place: none
  window.shows = () => { const L = pa.level, g = grid(L); if (pa.nook && pa.nook.st === 'in') return 0; const R = room(L, pa.pos.x, pa.pos.z); let n = 0, s = 0; for (let i = 0; i < R.Q.length; i += 17) { const [x, z] = q(R.Q[i]), d = Math.hypot(x - pa.pos.x, z - pa.pos.z); if (d > 10 || d < 1) continue; n++; if (!g.losBlocked(x, 1.6, z, pa.pos.x, 0.95, pa.pos.z) || !g.losBlocked(x, 1.6, z, pa.pos.x, 0.5, pa.pos.z)) s++; } return n ? s / n : 1; };
  window.step = (M, gait) => { mo.pos.set(M[1], M[0] * 4, M[2]); mo.level = M[0]; G.emit('mon:step', { x: M[1], y: M[0] * 4, z: M[2], level: M[0], where: 'floor', gait, force: 0.8, limb: 'foot', side: 1 }); };
  window.clean = (L, P, yaw, C, cyaw) => { G.hiding.release(); if (pa.nook && pa.leaveNow) pa.leaveNow(); for (const s of G.hiding.spots) { s.taken = null; s.broken = false; } mo.active = false; mo.prey = null; G.game.tp(P[0], L * 4, P[1], yaw); pa.enable(true); pa.danger.reset(); pa.danger.drewT = -1e9; pa.place(C[0], L * 4, C[1], cyaw); pa.mem = null; pa.tense = 0; pa.seeing = false; pa.memory.clear(); for (const d of G.world.floors.get(L).doors) if (d.isOpen) { d.isOpen = false; d.target = 0; d.theta = 0; } G.said.length = 0; };
  // one go. o: { L, P, C, M (the thing), gait, sec, all (he knows the floor) }
  window.go = (o) => {
    clean(o.L, o.P, o.yaw || 0, o.C, o.cyaw || 0); if (o.live) { mo.pos.set(o.M[0], o.L * 4, o.M[1]); mo.level = o.L; mo.active = true; mo.body.show(true); mo.state = 'patrol'; mo.yaw = o.live; } if (o.all) pa.map.learnAll(); if (o.open) for (const d of G.world.floors.get(o.L).doors) if (Math.hypot(d.mid.x - o.open[0], d.mid.z - o.open[1]) < 1) d.open(o.P[0], o.P[1], 1, true);
    // (the way he'd have come there: with you from the lift, eyes open)
    if (o.via) { const W = grid(o.L).findPath(...o.via, ...o.C, 60000) || []; let d = 9; for (let i = 1; i < W.length; i++) { const dx = W[i][0] - W[i - 1][0], dz = W[i][1] - W[i - 1][1], l = Math.hypot(dx, dz); for (let k = 0; k < l; k += 0.5) { d += 0.5; if (d < 2.5) continue; d = 0; pa.place(W[i - 1][0] + dx * k / l, o.L * 4, W[i - 1][1] + dz * k / l, Math.atan2(-dx, -dz)); for (let q = 0; q < 12; q++) pa.map.look(1 / 30); } } pa.place(o.C[0], o.L * 4, o.C[1], o.cyaw || 0); }
    for (let i = 0; i < 8; i++) { pa.yaw = (o.cyaw || 0) + i * 0.785; G.game.sim(0.15); } // (a look round)
    if (o.at) pa.place(o.C[0], o.L * 4, o.C[1], o.cyaw || 0);
    const R = room(o.L, pa.pos.x, pa.pos.z), hear = (t) => { if (!o.M) return; if (t === undefined || (hear.t = (hear.t || 0) - 1 / 30) <= 0) { hear.t = 0.62; step([o.L, ...o.M], o.gait || 'walk'); } };
    for (let i = 0; i < 3; i++) { hear(); G.game.sim(0.4); } const s0 = [pa.pos.x, pa.pos.z], heard = !!(pa.danger.last && G.t - pa.danger.last.t < 2), mode0 = pa.mode; pa.command('hide');
    const T = [], g = grid(o.L); let way = 0, t = 0, still = 0, px = s0[0], pz = s0[1], left = 0, min = 99, settled = null, jump = 0; const d0 = o.M ? Math.hypot(s0[0] - o.M[0], s0[1] - o.M[1]) : 0;
    for (; t < (o.sec || 24); t += 1 / 30) { hear(t); G.game.sim(1 / 30); const m = Math.hypot(pa.pos.x - px, pa.pos.z - pz); way += m; jump = Math.max(jump, m); px = pa.pos.x; pz = pa.pos.z; if (!R.has(px, pz) && !(Math.hypot(px - s0[0], pz - s0[1]) < 1.3)) left = 1; if (o.M) min = Math.min(min, Math.hypot(px - o.M[0], pz - o.M[1])); still = m < 0.003 ? still + 1 / 30 : 0; if (pa.hideHere && still > 0.3 && settled === null && !(pa.nook && pa.nook.st !== 'in')) settled = t - 0.3; if (Math.round(t * 30) % 30 === 0) T.push([+px.toFixed(1), +pz.toFixed(1)]); if (settled !== null && t > settled + 6) break; }
    const e = [pa.pos.x, pa.pos.z], lift = Math.hypot(e[0] - 24.5, e[1] - 13.4) < 2.2 && e[1] > 12.2, dw = pa.doors().some((d) => Math.hypot(d.mid.x - e[0], d.mid.z - e[1]) < 1.15) && !(pa.nook && pa.nook.st === 'in'), d1 = o.M ? Math.hypot(e[0] - o.M[0], e[1] - o.M[1]) : 0;
    return { from: s0.map((v) => +v.toFixed(1)), to: e.map((v) => +v.toFixed(1)), way: +way.toFixed(1), t: settled === null ? null : +settled.toFixed(1), left, lift, dw, toward: !!(o.M && heard && left && min < d0 - 1.5), d0: +d0.toFixed(1), min: +min.toFixed(1), d1: +d1.toFixed(1), shows: +shows().toFixed(2), nook: pa.nook ? pa.nook.s.kind + ' ' + pa.nook.s.id : null, mode: pa.mode, mode0, heard, jump: +jump.toFixed(2), said: [...G.said], T, sight: !!(o.M && !(pa.nook && pa.nook.st === 'in') && !g.losBlocked(o.M[0], 1.8, o.M[1], e[0], 0.8, e[1])), free: G.hiding.spots.some((s) => s.level === o.L && s.kind !== 'desk' && s.kind !== 'boards' && s.kind !== 'locker' && R.has(s.front.x, s.front.z) && Math.hypot(s.front.x - s0[0], s.front.z - s0[1]) < 14) };
  };
});
const show = (r) => `(${r.from}) to (${r.to})${r.nook ? ' in ' + r.nook : ''}: ${r.way} m, ${r.t === null ? 'never settled' : r.t + ' s'}${r.left ? ', LEFT THE ROOM' : ''}${r.toward ? ', TOWARDS IT' : ''}${r.lift ? ', IN THE LIFT DOORWAY' : ''}${r.dw ? ', in a doorway' : ''}; shows from ${Math.round(r.shows * 100)}%; ${r.mode}; said ${r.said.join(',')}`;
if (run(1)) {
  // the very one: floor 2, the conference room with the closet by its door, its steps out in the hall
  for (let n = 0; n < 6; n++) { const r = await ev((n) => { seed(n + 1); const P = [[38.4, 7.6], [40.4, 8.3], [43.5, 6.9]][n % 3], C = [[39.2, 7.9], [41.5, 8.0], [44.4, 7.3]][n % 3]; return go({ L: 1, P: near(1, ...P), C: near(1, ...C), yaw: 2, cyaw: 1.5, open: n % 2 ? [36, 8.5] : null, M: [[29, 11], [31, 12], [26, 9]][n % 3], sec: 30 }); }, n); console.log('1 ' + show(r)); if (V) console.log('   ' + JSON.stringify(r.T)); if (r.left || r.toward || r.lift || !r.nook) console.log('FAIL'); }
}
if (run(1)) for (const [n, [M, C, P]] of [[[28.5, 11.2], [42.4, 8.6], [38, 6]], [[33, 9], [42.4, 8.6], [38, 6]], [[33, 9], [38.5, 8.3], [40.4, 6.8]], [[29, 11], [38, 9], [38, 6.5]], [[34.3, 8.6], [44, 7.5], [43.5, 6]]].entries()) {
  const r = await ev(([M, C, P, n]) => { seed(n + 40); return go({ L: 1, P: near(1, ...P), C: near(1, ...C), yaw: 2, cyaw: 1.57, open: [36, 8.5], M, live: 1, all: 1, sec: 20 }); }, [M, C, P, n]); console.log('1 in the hall: ' + show(r)); if (r.left || r.toward || r.lift || !r.nook && (r.dw || r.sight)) console.log('FAIL');
  if (!r.nook) { const q = await ev(() => { mo.pos.set(26, 4, 9); let t = 0; for (; t < 25 && !(pa.nook && pa.nook.st === 'in'); t += 1 / 30) G.game.sim(1 / 30); return [!!pa.nook, +t.toFixed(1)]; }); console.log(`  ${q[0] ? 'ok' : 'FAIL'}: it has walked on, and he's in the closet ${q[1]} s later`); } }
if (run(2)) {
  const all = [];
  for (const L of floors) for (let n = 0; n < N; n++) for (const k of ['near', 'far', 'none', 'seen']) {
    const r = await ev(([L, n, k]) => { seed(L * 100 + n); const g = grid(L), f = G = __G.world.floors.get(L), R = Math.random; let P, C; const lift = near(L, 24.5, 12.4, 4) || near(L, 24, 20, 6);
      for (let i = 0; i < 400; i++) { P = near(L, 1.5 + R() * 45, 1.5 + R() * 40, 0.3); if (!P || !f.inside(...P) || !g.findPath(lift[0], lift[1], P[0], P[1], 60000)) { P = null; continue; } C = near(L, P[0] + R() * 3 - 1.5, P[1] + R() * 3 - 1.5, 0.6); if (C && Math.hypot(C[0] - P[0], C[1] - P[1]) > 0.8 && g.walkLine(...P, ...C)) break; C = null; }
      if (!P || !C) return null; let M = null; if (k !== 'none') for (let i = 0; i < 600; i++) { const m = near(L, P[0] + R() * 40 - 20, P[1] + R() * 40 - 20, 0.3); if (!m || !f.inside(...m)) continue; const d = Math.hypot(m[0] - P[0], m[1] - P[1]); if (k === 'near' ? d < 6 || d > 10 : k === 'seen' ? d < 5 || d > 13 : d < 12 || d > 18) continue; if (g.losBlocked(C[0], 1.5, C[1], m[0], 1.5, m[1]) === (k === 'seen')) continue; if (!g.findPath(m[0], m[1], P[0], P[1], 60000)) continue; M = m; break; }
      if (k !== 'none' && !M) return null; return { ...go({ L, P, C, M, yaw: R() * 6, cyaw: k === 'seen' ? Math.atan2(-(M[0] - C[0]), -(M[1] - C[1])) : R() * 6, live: k === 'seen' || k === 'near' ? 0.01 + R() * 6 : 0, sec: 24, gait: 'walk', all: n % 2, via: n % 2 ? null : lift }), k, L }; }, [L, n, k]);
    if (!r) continue; all.push(r); if (V) console.log(`2 floor ${L} ${k} ${n}: ` + show(r));
  }
  const pc = (l, f) => `${Math.round(100 * l.filter(f).length / l.length)}%`, av = (l, f) => (l.reduce((a, r) => a + f(r), 0) / l.length).toFixed(1);
  for (const [name, l] of [...floors.map((L) => ['floor ' + L, all.filter((r) => r.L === L)]), ...['near', 'far', 'none', 'seen'].map((k) => [k, all.filter((r) => r.k === k)]), ['all', all]]) if (l.length) console.log(`2 ${name}: ${l.length} orders; towards it ${pc(l.filter((r) => r.heard && r.M !== null).length ? l.filter((r) => r.heard) : l, (r) => r.toward)} of those who heard it, left the room ${pc(l, (r) => r.left)}, lift doorway ${pc(l, (r) => r.lift)}, a doorway ${pc(l, (r) => r.dw)}; ${av(l, (r) => r.way)} m, ${av(l.filter((r) => r.t !== null), (r) => r.t)} s, never settled ${pc(l, (r) => r.t === null)}; shows from ${Math.round(100 * l.reduce((a, r) => a + r.shows, 0) / l.length)}% of the room, in plain sight (over half) ${pc(l, (r) => r.shows > 0.5)}; in a real place ${pc(l, (r) => r.nook)}, with one free in the room ${pc(l.filter((r) => r.free), (r) => r.nook)}; in its sight ${pc(l, (r) => r.sight)}; biggest step ${Math.max(...l.map((r) => r.jump))} m`);
  console.log('RAW ' + JSON.stringify(all.map(({ T, ...r }) => r)));
}
if (run(3)) {
  await ev(() => {
    const G = __G, pa = G.partner, mo = G.monster, H = G.hiding;
    window.rows = []; window.ok = (n, k, t) => rows.push(`${k ? 'ok' : 'FAIL'} 3 ${n}: ${t}`); window.S = (id) => H.spots.find((s) => s.id === id);
    // he's told to hide with you (dx, dz) from the front of that place, and gets into it. Watches for jumps
    window.hideIn = (id, d = 3, sec = 6) => { const s = S(id), a = Math.atan2(s.front.z - s.at.z, s.front.x - s.at.x), P = near(s.level, s.front.x + Math.cos(a) * d, s.front.z + Math.sin(a) * d, 2), C = near(s.level, s.front.x + Math.cos(a) * 1.5 + 0.5, s.front.z + Math.sin(a) * 1.5, 1); clean(s.level, P, 0, C, 0); pa.map.learnAll(); pa.command('hide'); sim(sec); return s; };
    window.J = 0; window.JW = null; window.sim = (sec, each) => { let px = pa.pos.x, pz = pa.pos.z; for (let t = 0; t < sec; t += 1 / 30) { G.game.sim(1 / 30); const m = Math.hypot(pa.pos.x - px, pa.pos.z - pz); if (m > J && !pa.seizedBy && !pa.dead) { J = m; JW = [pa.nook ? pa.nook.st : pa.mode, +pa.speed.toFixed(1), +pa.pos.x.toFixed(1), +pa.pos.z.toFixed(1)]; } px = pa.pos.x; pz = pa.pos.z; if (each && each(t) === false) return t; } return sec; };
  });
  console.log(await ev(() => {
    const G = __G, pa = G.partner, mo = G.monster, H = G.hiding, p = G.player; seed(5);
    for (const id of ['p-meeting', 'p-claims', 'l-coats', 'b-gen', 'wc1w', 'd-1:256,10']) { const s = hideIn(id), inn = pa.nook && pa.nook.s === s && pa.nook.st === 'in', dark = !pa.lightOn, shut = !s.door || s.k < 0.02; pa.command('follow'); const t = sim(6, () => !(pa.nook === null && Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 3.5)); ok('in and out of ' + id, inn && dark && shut && t < 5.9 && !s.taken, `in ${inn}, light out ${dark}, shut ${shut}; called, back by you in ${t.toFixed(1)} s`); }
    // you want that one
    for (const id of ['p-meeting', 'b-gen', 'l-mail']) { const s = hideIn(id); const inn = pa.nook && pa.nook.s === s; G.game.tp(s.front.x, s.y, s.front.z, s.yaw + Math.PI); sim(0.2); const can = H.can(s); H.enter(s); let close = 9; const t = sim(4, () => { if (H.state !== 'out') close = Math.min(close, Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z)); return H.state !== 'in'; }); const st = H.state; sim(8); ok('you want ' + id, inn && can && st === 'in' && H.inside === s && t < 2.9 && !(pa.nook && pa.nook.s === s), `he was in it ${inn}; you're in ${t.toFixed(1)} s after E; he's ${pa.nook ? 'in ' + pa.nook.s.id : pa.hideHere ? 'down low' : pa.mode} ${Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z).toFixed(1)} m off`); H.release(); }
    // yours if you're making for it
    { const s = S('p-meeting'), P = near(1, 41.5, 6.8); clean(1, P, 0, near(1, 43.6, 8), 0); pa.map.learnAll(); G.game.tp(s.front.x + 0.4, 4, s.front.z - 1, 0); G.game.aim(s.at.x, 5.2, s.at.z); sim(0.1); G.game.aim(s.at.x, 5.2, s.at.z); pa.command('hide'); sim(7); ok('you are at the only one', !(pa.nook && pa.nook.s === s), `he went to ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.nook ? 'in ' + pa.nook.s.id : ''}, shows from ${Math.round(shows() * 100)}%`); }
    // he stays while you hide, and while it's about; out by himself once it's quiet
    { const s = hideIn('p-claims', 4), y = S('d1:250,380'); G.game.tp(y.front.x, y.y, y.front.z, 0); H.enter(y); pa.danger.youHid = { t: G.t, level: 1, at: y.front, spot: y }; sim(45); const a = !!pa.nook; H.leave(); const t = sim(14, () => !!pa.nook); ok('with you hidden', a && t < 13, `45 s in, still in ${a}; out ${t.toFixed(1)} s after you got out`); void s; }
    { hideIn('p-meeting', 4); const M = near(1, 33, 8); let n = 0; sim(40, (t) => { if (t > n) { n += 0.6; step([1, ...M], 'walk'); } }); const a = !!pa.nook; mo.active = false; const t = sim(40, () => !!pa.nook); ok('its steps in the hall', a && t > 5 && t < 39, `40 s of steps, still in ${a}; out ${t.toFixed(1)} s after the last`); }
    // kept
    { const s = hideIn('p-meeting', 4), v = JSON.parse(JSON.stringify(G.Save.now())); pa.command('follow'); sim(3); const keep = v.pa && v.pa.hid; window.SV = v; ok('in the save', keep && keep.id === s.id && Math.hypot(keep.f[0] - s.front.x, keep.f[1] - s.front.z) < 0.02, JSON.stringify(keep)); }
    ok('no jumps', J < 0.24, `biggest step in a thirtieth of a second ${J.toFixed(2)} m, ${JSON.stringify(JW)}`);
    return rows.join('\n');
  }));
  // the thing itself, its own mind and legs: it sees him get in, or it doesn't
  console.log(await ev(() => {
    const G = __G, pa = G.partner, mo = G.monster, B = mo.brain, H = G.hiding; rows.length = 0; delete mo.update; clean(0, near(0, 24, 20), 0, near(0, 25, 21), 0); mo.active = true; G.game.sim(1); G.tune = { ...(G.tune || {}), wakeAt: 0 };
    for (const [id, M] of [['p-meeting', [43, 7.6]], ['p-claims', [25, 34.5]], ['b-gen', null], ['l-coats', null]]) for (const saw of [true, false]) {
      const s = S(id), a = Math.atan2(s.front.z - s.at.z, s.front.x - s.at.x), m = M ? near(s.level, ...M) : near(s.level, s.front.x + Math.cos(a) * 4, s.front.z + Math.sin(a) * 4, 2); clean(s.level, near(s.level, 20, s.level === 1 ? 8 : 20, 6), 0, near(s.level, s.front.x, s.front.z, 1), 0); { const L = s.level === 1 ? 2 : 1, q = near(L, 3, 20, 6); G.game.tp(q[0], L * 4, q[1], 0); } pa.map.learnAll(); B.k.tookT = -999; B.k.himT = 0; B.k.sawHim = null; B.k.saw = null; B.enc = false; B.rip = null; B.lunge = null;
      G.tune = { ...(G.tune || {}), pull: 0 }; H.next = null; G.emit = G.emit; mo.active = false; pa.setMode('wait'); pa.hideHere = true; if (!saw) { pa.tryIn(s); for (let i = 0; i < 60; i++) { G.game.sim(1 / 30); } }
      mo.place ? mo.place(s.level, m[0], m[1]) : 0; mo.active = true; mo.state = 'patrol'; mo.pos.set(m[0], s.y, m[1]); mo.level = s.level; B.where = 'floor'; mo.yaw = Math.atan2(s.front.x - m[0], s.front.z - m[1]); B.setPlan('patrol', 'test', { force: true });
      if (saw) { pa.tryIn(s); B.seenPa = 1; B.seePa = true; B.lastSeePa = G.t; B.himIn(s); } else B.setPlan('search', 'test', { force: true, from: G.t, b: { who: 'partner', kind: 'seen', where: 'floor', level: s.level, x: s.front.x, y: s.y, z: s.front.z, t: G.t } });
      let took = null, ripped = false; for (let t = 0; t < 20; t += 1 / 30) { G.game.sim(1 / 30); if (B.rip) ripped = true; if (mo.state === 'take' && took === null) took = t; if (pa.dead) break; }
      ok(`${saw ? 'it sees him get into' : 'it searches right by'} ${id}`, saw ? took !== null && ripped && s.broken : took === null && !s.broken && !!pa.nook, `${took === null ? 'not caught' : 'caught after ' + took.toFixed(1) + ' s, the door torn open ' + s.broken}${pa.nook ? ', still in it' : ''}; ${B.plan}`);
      if (pa.dead || pa.seizedBy) { for (let t = 0; t < 4; t += 1 / 30) G.game.sim(1 / 30); pa.seizedBy = null; pa.revive(); } if (s.broken) { s.broken = false; s.tearing = 0; s.set(s.k = s.rest); if (s.tilt) s.tilt(0); } mo.state = 'patrol'; mo.enc = { kind: 'patrol' }; B.enc = false;
    }
    return rows.join('\n');
  }));
}
// put away with him in there, and opened again: in there he is, and out he comes when called
if (run(4)) for (const id of ['p-meeting', 'd-1:256,10']) {
  const raw = await ev((id) => { const G = __G, pa = G.partner, s = G.hiding.spots.find((q) => q.id === id), P = near(s.level, s.front.x - 2.5, s.front.z + 2, 3); clean(s.level, P, 0, [s.front.x, s.front.z], 0); G.begun = true; pa.map.learnAll(); pa.tryIn(s); pa.danger.lie(true); G.game.sim(3); const v = G.Save.now(); G.saves = false; return JSON.stringify(v); }, id);
  await page.evaluate((v) => localStorage.setItem('headcount.run', v), raw); await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  console.log(await ev((id) => { window.requestAnimationFrame = () => 0; document.getElementById('contBtn').click(); const G = __G, pa = G.partner, H = G.hiding; for (let i = 0; i < 300 && G.game.holdT > 0; i++) G.game.sim(1 / 30); G.monster.active = false; G.monster.update = () => {}; G.game.sim(2); const s = H.spots.find((q) => q.id === id), inn = pa.nook && pa.nook.s === s && pa.nook.st === 'in' && s.taken === 'clyde', told = pa.danger.low && pa.danger.low.told; pa.command('follow'); let t = 0; for (; t < 6 && pa.nook; t += 1 / 30) G.game.sim(1 / 30); G.game.sim(2);
    return `${inn && told && t < 3 && !s.taken && pa.freeAt(pa.pos.x, pa.pos.z) ? 'ok' : 'FAIL'} 4 opened again, in ${id}: ${inn}, still lying low ${told}; out when called ${t.toFixed(1)} s`; }, id));
  if (id === 'p-meeting') await ev(() => { window.near = (L, x, z, r = 3) => { const w = __G.world.floors.get(L).grid.nearestWalkable(x, z, r); return w && [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; }; window.clean = (L, P, y, C) => { const G = __G, pa = G.partner; G.game.tp(P[0], L * 4, P[1], y); pa.enable(true); pa.danger.reset(); pa.place(C[0], L * 4, C[1], 0); }; });
}
await close(); process.exit(0);
