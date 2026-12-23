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
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const mode = arg('mode', 'walk'), seeds = arg('seeds', '1,2,3').split(',').map(Number), mins = +arg('minutes', '10'), clyde = process.argv.includes('clyde'), log = process.argv.includes('log'), floor = +arg('floor', '9'), climb = process.argv.includes('climb'), react = process.argv.includes('react'), tower = climb || process.argv.includes('tower'), power = tower || process.argv.includes('power');
const { ev, page, close } = await open({ w: 640, h: 360 });
const all = [];
for (const seed of seeds) {
  if (seed !== seeds[0]) { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); }
  const r = await ev(([mode, seed, mins, clyde, floor, power, tower, climb, react]) => {
    window.requestAnimationFrame = () => 0;
    const mul = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    Math.random = mul(seed * 1009 + 7); const rnd = mul(seed * 7919 + 13);
    const G = __G, I = G.input, mo = G.monster, B = mo.brain, p = G.player;
    G.game.startHeadless(); if (G.partner) G.partner.enable(clyde);
    G.game.tp(45.4, 0, 8.5, Math.PI / 2, 0); G.flashlight.on = true; G.checkpoint = { x: 45.4, y: 0, z: 8.5, yaw: Math.PI / 2 };
    if (floor < 0) { G.game.tp(16.6, floor * 4, 20.6, Math.PI / 2, 0); if (clyde) G.partner.place(15.4, floor * 4, 21.4, 0); } if (power) G.game.powerOn();
    // the whole tower, later on: every lock off, all its floors in a different order each time, any place on them
    if (tower) { for (const f of G.world.floors.values()) for (const d of f.doors) d.lock = null; for (const w of G.world.stairs) for (let L = -2; L <= 18; L++) { const d = w.door(L); if (d && d.lock && d.lock.type !== 'blocked' && G.world.floors.has(L)) d.lock = null; /* (4's by Stair A stays barricaded) */ } G.director.insideT = 100; }
    const t0 = G.t, M = { seed, rooms: {}, cgap: 0, clost: 0, csay: [], cstill: 0, eps: [], kills: 0, jumps: 0, hunts: 0, signsT: 0, doors: 0, near: {}, plans: {}, stuck: 0, maxStill: 0, clyde: 0 };
    if (clyde) { const s0 = G.partner.say.bind(G.partner); G.partner.say = (k, o) => { if (k === 'backAlive') M.back = (M.back || 0) + 1; M.csay.push(`${(G.t - t0).toFixed(0)} ${k}`); return s0(k, o); }; }
    let skip = -1, last = null, ep = null, lastPlan = B.plan, was = false, dn = 0;
    const frame = (keys) => {
      I.keys = keys; I.mdx = 0; I.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {};
      if (last && mo.state !== 'kill' && mo.state !== 'carry' && mo.pos.distanceTo(last) > 0.6) M.jumps++;
      last = (last || mo.pos.clone()).copy(mo.pos);
      const T = G.t - t0, s = mo._s || {}, d = mo.pos.distanceTo(p.pos);
      M.plans[B.plan] = (M.plans[B.plan] || 0) + 1 / 30;
      if (B.plan !== lastPlan) { if (B.plan === 'hunt') M.hunts++; lastPlan = B.plan; }
      if (mo.state === 'kill' && !was) { M.kills++; (M.kl || (M.kl = [])).push(`${T.toFixed(0)} s, you ${p.zone ? p.zone.kind + ' ' + (p.zone.level ?? '') : '-'} ${p.pos.x.toFixed(0)},${(p.pos.y / 4).toFixed(1)},${p.pos.z.toFixed(0)}: first seen ${M.seenAt !== undefined && G.t - M.seenT < 8 ? (G.t - M.seenAt).toFixed(1) : 'never'} s before, running ${(M.runT !== undefined && G.t - M.runT < 1 ? G.t - M.run0 : 0).toFixed(1)} s, ${M.kp || ''}`); M.killT = M.killT || T; } was = mo.state === 'kill';
      // seen: in your view with nothing between, and lit, or near enough to make out in the dark
      const seen = G.state === 'play' && mo.body.root.visible && s.glimpsed && (s.noticed || (d < 22 && s.lit > 0) || d < 7);
      if (mo.state !== 'kill') { if (seen && !(G.t - M.seenT < 8)) M.seenAt = G.t; if (mo.body.speed > 2 && d < 25) { if (!(G.t - M.runT < 1)) M.run0 = G.t; M.runT = G.t; } if (B.plan !== M.kq) { M.kp = (M.kq || '') + ' > ' + B.plan + ': ' + B.why; M.kq = B.plan; } }
      if (seen) M.sawT = M.sawT !== undefined && G.t - M.seenT < 0.5 ? M.sawT : G.t; if (seen) M.seenT = G.t;
      if (seen && T > skip) { if (!ep || T - ep.end > 5) { ep = { t: +T.toFixed(0), d: d, dur: 0, plan: B.plan, L: B.myPlace().level, where: B.where, moved: 0, noticed: false, at: [mo.pos.x, mo.pos.y, mo.pos.z].map((v) => +v.toFixed(1)).join(), you: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)).join(), v: +mo.body.speed.toFixed(1), pt: +B.planT.toFixed(1), pd: `${B.pd.why || ''}${B.pd.held ? ' held' : ''}${B.pd.cornered ? ' cornered' : ''}`, near: ((q) => (q ? `${q.how} ${(G.t - q.t).toFixed(1)} s ago, off by ${Math.hypot(q.x - p.pos.x, q.z - p.pos.z).toFixed(1)}` : ''))((B.k.near || {}).player) }; M.eps.push(ep); } ep.end = T; ep.dur += 1 / 30; ep.d = Math.min(ep.d, d); ep.noticed = ep.noticed || !!s.noticed; }
      const pl = p.zone && p.zone.kind === 'floor' ? p.zone.level : null, same = B.where === 'floor' && mo.level === pl;
      if (!seen && same && mo.body.speed > 0.4 && d < (mo.body.speed > 2 ? 25 : 9)) M.signsT += 1 / 30;
      for (const n of G.noises) if (n.src === 'monster' && n.t > dn) { if (n.kind === 'door' && Math.hypot(n.x - p.pos.x, (n.y - p.pos.y) * 1.5, n.z - p.pos.z) < 28 && !seen) M.doors++; } if (G.noises.length) dn = Math.max(dn, G.noises[G.noises.length - 1].t);
      if (pl >= 3) { const U = M.up || (M.up = { T: 0, same: 0, near: 0, by: {}, sig: 0 }), v = U.by[pl] || (U.by[pl] = { T: 0, same: 0, first: null }); U.T += 1 / 30; v.T += 1 / 30; if (same) { U.same += 1 / 30; v.same += 1 / 30; if (v.first === null) v.first = Math.round(v.T); if (d < 16) U.near += 1 / 30; } if (seen) U.saw = (U.saw || 0) + 1 / 30; if (B.plan === 'hunt' && M.uhp !== 'hunt' && same) U.hunts = (U.hunts || 0) + 1; M.uhp = B.plan; if (mo.state === 'kill' && !M.uk) U.kills = (U.kills || 0) + 1; M.uk = mo.state === 'kill'; }
      const k = same ? (d < 8 ? 'under 8 m' : d < 16 ? '8-16 m' : 'same floor') : 'elsewhere'; M.near[k] = (M.near[k] || 0) + 1 / 30;
      if (G.partner && clyde && G.partner.seeing) M.clyde += 1 / 30;
      // which parts of the floor you're kept to it goes to, and how well Clyde keeps up there
      if (tower) { const id = B.where === 'floor' ? 'L' + mo.level : B.where, y = p.zone ? (p.zone.kind === 'floor' ? 'L' + p.zone.level : p.zone.kind) : '-'; M.rooms[id] = (M.rooms[id] || 0) + 1 / 30; (M.you || (M.you = {}))[y] = (M.you[y] || 0) + 1 / 30; } else if (B.where === 'floor' && mo.level === floor) { const c = mo.pos, id = c.z < 0 ? `north ${c.x < 13.5 ? 'west' : c.x < 24.5 ? 'middle' : c.x < 33.5 ? 'centre' : 'east'}` : `old ${c.z < 12.5 ? 'north' : c.z < 24.5 ? 'middle' : 'south'} ${c.x < 18 ? 'west' : c.x < 30 ? 'middle' : 'east'}`; M.rooms[id] = (M.rooms[id] || 0) + 1 / 30; }
      const pa = G.partner; if (clyde && pa && pa.active !== false && !pa.dead && G.state === 'play') { const g = pa.pos.distanceTo(p.pos); if (g > 14) { M.cgap += 1 / 30; M.crun = (M.crun || 0) + 1 / 30; if (M.crun > 20 && M.crun % 20 < 1 / 30 && (M.cl || (M.cl = [])).length < 40) M.cl.push(`${T.toFixed(0)} ${pa.mode} at ${pa.zone ? pa.zone.kind + (pa.zone.level ?? '') : '-'} ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)}, you ${at()}; ${JSON.stringify(pa.debugWhy ? pa.debugWhy() : { goal: pa.goal && (pa.goal.kind || pa.goal.name), seek: pa.seek && { L: pa.seek.level, x: pa.seek.x && +pa.seek.x.toFixed(1), z: pa.seek.z && +pa.seek.z.toFixed(1), rep: pa.seek.replans, i: pa.seek.i, n: pa.seek.route && pa.seek.route.length }, sp: +pa.speed.toFixed(2), said: M.csay.slice(-4) })}`); const id = `${pa.mode} ${pa.pos.x.toFixed(0)},${pa.pos.y.toFixed(0)},${pa.pos.z.toFixed(0)}`; (M.cw || (M.cw = {}))[id] = (M.cw[id] || 0) + 1 / 30; } else M.crun = 0; M.cmax = Math.max(M.cmax || 0, g); }
    };
    const keysNow = () => { const q = rnd(); return mode === 'run' ? (q < 0.75 ? { KeyW: true, ShiftLeft: true } : { KeyW: true }) : mode === 'sneak' ? (q < 0.8 ? { KeyW: true, ControlLeft: true } : { KeyW: true }) : (q < 0.08 ? { KeyW: true, ShiftLeft: true } : { KeyW: true }); };
    const wl = M.wl = []; const at = () => `${p.zone ? p.zone.kind[0] + (p.zone.level ?? '') : '-'} ${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}`, wnote = (t) => { if (wl.length < 200) wl.push(`${(G.t - t0).toFixed(0)} ${t} at ${at()}`); };
    const step = (x, z, keys, tol, max = 12) => { let t = 0, best = 1e9, st = 0; while (t < max && G.state === 'play') { if (scared()) { flee(); return false; } const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < tol) return true; if (d < best - 0.02) { best = d; st = 0; } else if ((st += 1 / 30) > 2.5) { wnote(`held up going to ${x.toFixed(1)},${z.toFixed(1)}`); return false; } const want = Math.atan2(-dx, -dz); p.yaw = want; p.pitch = -0.08;
      // doors: opened the way you would, walking up to them
      const f = p.zone && p.zone.floor; if (f) for (const q of f.doors) if (!q.isOpen && !q.lock && Math.hypot(q.mid.x - p.pos.x, q.mid.z - p.pos.z) < 1.4) q.open(p.pos.x, p.pos.z, 1);
      const L = Math.round(p.pos.y / 4); for (const sw of G.world.stairs) { const sd = sw.door(L); if (sd && !sd.isOpen && !sd.lock && (sd.mid.x - x) * (sd.mid.x - p.pos.x) < 0 /* (going through it, not past) */ && Math.hypot(sd.mid.x - p.pos.x, sd.mid.z - p.pos.z) < 1.4 && Math.abs(p.pos.y - L * 4) < 0.6) sd.open(p.pos.x, p.pos.z, 1); }
      frame(keys); t += 1 / 30; } return false; };
    const look = (sec) => { const y0 = p.yaw; for (let t = 0; t < sec && G.state === 'play'; t += 1 / 30) { p.yaw = y0 + Math.sin(t * 1.1) * 1.9; frame({}); } p.yaw = y0; };
    // someone who runs for it when they see it, or hear it running at them: away from it, as far as they can get, for a while
    const scared = () => react && !M.flee && G.t > (M.calm || 0) && G.state === 'play' && mo.state !== 'kill' && ((M.sawT !== undefined && G.t - M.sawT < 0.8 && G.t - M.sawT > 0.3) || (mo.body.speed > 2 && mo.pos.distanceTo(p.pos) < 14 && Math.abs(mo.pos.y - p.pos.y) < 2.5));
    const flee = () => { M.flee = true; M.fled = (M.fled || 0) + 1; const e = G.t + 14; while (G.t < e && G.state === 'play' && p.zone && p.zone.kind === 'floor') {
        const g = p.zone.floor.grid, C = mo.candidates(p.zone.level).all; let b = null, bs = -1e9; for (let i = 0; i < 60; i++) { const c = C[(rnd() * C.length) | 0]; const dx = c[0] - p.pos.x, dz = c[1] - p.pos.z, d = Math.hypot(dx, dz), s = Math.min(30, Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z)) - 1.2 * Math.abs(d - 14) * 0.5 - 12 * (dx * (mo.pos.x - p.pos.x) + dz * (mo.pos.z - p.pos.z)) / (d * mo.pos.distanceTo(p.pos) + 0.1); if (s > bs) { bs = s; b = c; } }
        if (!b || !goTo(b[0], b[1])) frame({}); } M.flee = false; M.calm = G.t + 4; };
    const goTo = (x, z) => { const z0 = p.zone; if (!z0 || z0.kind !== 'floor') return false; const g = z0.floor.grid, w = g.nearestWalkable(x, z, 3); if (!w) return false; const k = M.flee ? { KeyW: true, ShiftLeft: true } : keysNow();
      // round the leaves of doors that stand open, and never through one that's locked; caught on something, it looks for the way again
      for (let go = 0; go < 4 && G.state === 'play'; go++) {
        const D = z0.floor.doors, near = (x, z, d) => { const ex = d.tip.x - d.hx, ez = d.tip.y - d.hz, t = Math.max(0, Math.min(1, ((x - d.hx) * ex + (z - d.hz) * ez) / (ex * ex + ez * ez))); return Math.hypot(d.hx + ex * t - x, d.hz + ez * t - z); };
        const bar = (sx, sz) => { const x = (sx + 0.5) * 0.2, z = (sz + 0.5) * 0.2; for (const d of D) { if (Math.abs(d.mid.x - x) > 1.8 || Math.abs(d.mid.z - z) > 1.8) continue; if (d.lock ? Math.hypot(d.mid.x - x, d.mid.z - z) < 0.6 : d.isOpen && near(x, z, d) < 0.42) return d.lock ? 1e6 : 40; } return 0; };
        const pth = g.findPath(p.pos.x, p.pos.z, (w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 200000, bar); if (!pth) { wnote(`no way to ${x.toFixed(1)},${z.toFixed(1)}`); return false; }
        if (pth.every(([a, b]) => step(a, b, k, 0.4))) return true;
      }
      return false; };
    const floorTo = (L1) => { const z0 = p.zone; if (!z0 || z0.kind !== 'floor') return false; const wps = __route({ level: z0.level, x: p.pos.x, z: p.pos.z }, (rnd() < 0.5 ? { level: L1, x: 15, z: L1 === 0 ? 24 : 20.7 } : { level: L1, x: 6.4, z: 29.4 })); /* by the main stairs, or by Stair B */ if (!wps) { wnote('no route to ' + L1); return false; } wnote('off to floor ' + L1); const k = keysNow(); for (const w of wps) { if (w.kind === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === w.level) { if (!goTo(w.x, w.z)) step(w.x, w.z, k, 0.4); } else step(w.x, w.z, k, 0.35); if (G.state !== 'play') return false; } return p.zone && p.zone.kind === 'floor' && p.zone.level === L1; };
    // where someone looking for the generator goes: the lobby and the security desk, down, along the corridors, back up
    const NEW = { [-1]: [[9, -8], [9, -13.5], [15, -9.6], [24, -7], [40, -7], [28, -10.5], [40, -11], [27, -3], [41, -3.4], [16, -1.5]], [-2]: [[6, -9], [3, -13], [19, -13], [29, -13], [40, -10], [36, -2], [45, -8], [22, -2], [6, -2], [19, -8], [30, -8], [15.5, 5], [38, 31], [20, 31], [6, 18]] };
    const SPOTS = { 0: [[33, 10], [25, 10], [12, 9], [11.5, 17.6], [14, 24], [35, 18], [20, 25], [38, 26], [5, 5]], [-1]: [[14, 20], [14, 10], [24, 10], [33, 14], [36, 25], [20, 26], [8, 25], ...(floor === -1 ? NEW[-1] : [[9, -8], [27, -7]])], [-2]: [[14, 20.7], [14, 10], [27.6, 10], [32, 14], [36, 25], [20, 26.5], [6, 6], [36, 16], [20, 4], ...(floor === -2 ? NEW[-2] : [[6, -9], [22, -2]])] };
    const plan = [[0, 7], [-1, 3], [-2, 7], [0, 4], [-2, 6], [-1, 4], [0, 5], [-2, 9], [-1, 9], [0, 9]]; if (tower) {
      const Ls = [-2, -1, 0, 3, 7, 10, 14, 18]; for (const L of Ls) { const g = G.world.floors.get(L).grid, from = [L === 0 ? 15 : 16.8, L === 0 ? 24 : 20.7], o = []; for (let k = 0; k < 400 && o.length < 24; k++) { const x = g.X0 + rnd() * (g.X1 - g.X0), z = g.Z0 + rnd() * (g.Z1 - g.Z0), w = g.nearestWalkable(x, z, 0.4); if (w && g.findPath(from[0], from[1], x, z, 200000)) o.push([x, z]); } SPOTS[L] = o; }
      const o = []; while (o.length < 30) { const q = Ls.slice().sort(() => rnd() - 0.5); for (const L of q) if (!o.length || o[o.length - 1][0] !== L) o.push([L, 4]); } plan.splice(0, 99, ...(climb ? [[0, 2], [3, 99], [7, 99], [10, 99], [14, 99], [18, 99], [18, 99]] : o));
    } else if (floor < 0) plan.splice(0, 99, [floor, 14], [floor === -2 ? -1 : -2, 2], [floor, 14], [0, 2], [floor, 30]); let legs = 0, fails = 0;
    outer: for (const [L, n] of plan) {
      if (p.zone && p.zone.kind === 'floor' && p.zone.level !== L && !floorTo(L)) { fails++; if (G.state === 'play') { G.game.tp(16.8, L * 4, 20.7, Math.PI / 2, 0); skip = G.t - t0 + 5; } }
      const S = SPOTS[L].slice(); if (L !== 0 || legs) S.sort(() => rnd() - 0.5);
      const till = climb && L ? G.t + 150 : 1e9;
      for (let i = 0; i < n; i++) { if (G.t - t0 > mins * 60) break outer; if (G.t > till) break; if (G.state !== 'play') { for (let k = 0; k < 900 && G.state !== 'play'; k++) frame({}); G.state = 'play'; continue outer; } const q = S[i % S.length]; if (goTo(q[0], q[1])) legs++; if (rnd() < 0.6) look(1 + rnd() * 4); }
    }
    M.min = +((G.t - t0) / 60).toFixed(1); M.legs = legs; M.fails = fails; M.rooms = Object.fromEntries(Object.entries(M.rooms).map(([k, v]) => [k, Math.round(v)])); M.cw = Object.entries(M.cw || {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)} s`); M.stuck = (B.stuckLog || []).length; M.sl = (B.stuckLog || []).slice(-3).map((s) => `${s.level} ${s.x.toFixed(1)},${s.z.toFixed(1)} ${s.plan} ${s.why}`);
    for (const e of M.eps) { e.d = +e.d.toFixed(1); e.dur = +e.dur.toFixed(1); e.end = +e.end.toFixed(0); }
    if (react) M.log2 = M.fled || 0;
    M.log = B.log.slice(climb ? -400 : -60); if (M.up) M.ueps = M.eps.filter((e) => e.L >= 3).length;
    return M;
  }, [mode, seed, mins, clyde, floor, power, tower, climb, react]);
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
