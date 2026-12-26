// A player who really walks the building (keys held, doors opened, looking about) while the thing does as it likes: one
// function, run in the page. Used by early.mjs (how it feels) and present.mjs (is it there at all, also after Continue).
// more: another piece of the same stretch (a page needs a breath now and then, or its memory fills up).
// first: someone's first run through the short building, in stages ({ L, secs, power }); see firstrun.mjs
// resume: carry on from the run as it stands instead of starting one. stop: an expression of G, mo, B and T (seconds so far)
export const walk = ([mode, seed, mins, clyde, floor, power, tower, climb, react, resume = false, stop = null, more = false, first = null]) => {
    window.requestAnimationFrame = () => 0;
    const mul = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    Math.random = mul(seed * 1009 + 7); const rnd = mul(seed * 7919 + 13);
    const G = __G, I = G.input, mo = G.monster, B = mo.brain, p = G.player;
    if (resume) G.debug = true; else {
    if (G.saves) { document.getElementById('startBtn').click(); G.game.settings.partner = clyde; } G.game.startHeadless(); if (G.partner) G.partner.enable(clyde);
    if (first) { G.world.ext.way.set(0, true); G.world.floors.get(-1).lockdown(); G.game.tp(41, -4, 31, Math.PI / 2, 0); if (clyde) G.partner.place(43, -4, 31, 0); } else G.game.tp(45.4, 0, 8.5, Math.PI / 2, 0); } G.flashlight.on = true; if (!first) G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
    if (floor < 0) { G.game.tp(16.6, floor * 4, 20.6, Math.PI / 2, 0); if (clyde) G.partner.place(15.4, floor * 4, 21.4, 0); } if (power && !G.flag('power')) G.game.powerOn();
    // the whole tower, later on: every lock off, all its floors in a different order each time, any place on them
    if (tower) { for (const f of G.world.floors.values()) for (const d of f.doors) d.lock = null; for (const w of G.world.stairs) for (let L = -1; L <= 2; L++) { const d = w.door(L); if (d && d.lock && d.lock.type !== 'blocked' && G.world.floors.has(L)) d.lock = null; /* (4's by Stair A stays barricaded) */ } G.director.insideT = 100; }
    const t0 = G.t, M = { seed, rooms: {}, cgap: 0, clost: 0, csay: [], cstill: 0, eps: [], kills: 0, jumps: 0, hunts: 0, signsT: 0, doors: 0, near: {}, plans: {}, stuck: 0, maxStill: 0, clyde: 0 };
    if (clyde) { const s0 = G.partner.say.bind(G.partner); G.partner.say = (k, o) => { if (k === 'backAlive') M.back = (M.back || 0) + 1; M.csay.push(`${(G.t - t0).toFixed(0)} ${k}`); return s0(k, o); }; }
    let skip = -1, last = null, ep = null, lastPlan = B.plan, was = false, dn = 0;
    // is it there, somewhere it can be, and getting about? (see present.mjs)
    const W = M.W = more ? window.__W : { off: 0, bad: {}, badT: 0, still: [], maxStill: 0, floors: {}, sameT: 0, lastSame: G.t, gap: 0, first: null, walked: 0, s: { x: 0, y: 0, z: 0, t: G.t, p: '' } }, Z0 = W.s; window.__W = W;
    const watch = () => {
      const dt = 1 / 30; if (mo.finale || G.director.finale) return;
      if (!mo.active || !mo.spawned) { W.off += dt; return; }
      if (mo.state === 'kill' || mo.state === 'carry' || mo.state === 'take') { Z0.t = G.t; return; }
      if (last) W.walked += Math.min(1, mo.pos.distanceTo(last));
      const P = mo.pos, here = B.where, f = here === 'floor' ? G.world.floors.get(mo.level) : null; let why = null;
      if (![P.x, P.y, P.z].every(Number.isFinite)) why = 'nowhere (not a number)';
      else if (here === 'floor') { if (!f) why = 'no such floor ' + mo.level; else if (Math.abs(P.y - f.y) > 1.2) why = `off the floor's height on ${mo.level}`; else if (!f.grid.nearestWalkable(P.x, P.z, 0.7)) why = `off the walkable floor on ${mo.level}`; }
      else if (here === 'stair') { if (!G.world.stairs.some((s) => s.place.inside(P.x, P.z, 3.4))) why = 'on the stairs but not in a stairwell'; }
      else if (here === 'shaft') { if (Math.hypot(P.x - 24.5, P.z - 14.6) > 4.5) why = 'in the shaft but not at it'; }
      if (!why && here === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level && !mo.body.root.visible && G.state === 'play') why = 'on your floor but not drawn';
      if (why) { W.badT += dt; const q = W.bad[why] || (W.bad[why] = { t: 0, at: [P.x, P.y, P.z].map((v) => +v.toFixed(1)).join(), plan: B.plan }); q.t += dt; }
      if (Math.hypot(P.x - Z0.x, P.y - Z0.y, P.z - Z0.z) > 0.8) { const t = G.t - Z0.t; W.maxStill = Math.max(W.maxStill, t); if (t > 60) W.still.push({ t: +t.toFixed(0), from: +(Z0.t - t0).toFixed(0), at: [Z0.x, Z0.y, Z0.z].map((v) => +v.toFixed(1)).join(), plan: Z0.p }); Z0.x = P.x; Z0.y = P.y; Z0.z = P.z; Z0.t = G.t; Z0.p = B.plan + ': ' + B.why; }
      const id = here === 'floor' ? mo.level : here; W.floors[id] = (W.floors[id] || 0) + dt;
      if (here === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level) { W.sameT += dt; W.lastSame = G.t; if (W.first === null) W.first = +(G.t - t0).toFixed(0); } W.gap = Math.max(W.gap, G.t - W.lastSame);
    };
    // what comes of it being about: it's near and knows of you, for as long as that lasts. A chase if it ran at you, and why
    const FR = first && (window.__FR || (window.__FR = { i: 0, left: first.stages[0].secs, enc: [], cur: null, back: [], plan: '', camp: 0, campMax: 0, T: 0, st0: {} }));
    const inSafe = () => { const q = G.world.floors.get(-1).safe; return p.pos.y < -3 && p.pos.x > q[0] && p.pos.x < q[2] && p.pos.z > q[1] && p.pos.z < q[3]; }, OUTS = [[36.5, 29.5], [28.5, 29.5]];
    const met = () => { const dt = 1 / 30; FR.T += dt; if (mo.state === 'kill' && FR.st !== 'kill') { const c = FR.cur || (FR.cur = { t: +FR.T.toFixed(0), i: FR.i, min: 0, secs: 0, chase: 0, why: [], plans: {} }); c.caught = true; if (FR.plan !== 'hunt') c.why.push(`TOUCHED it, ${FR.st} / ${B.plan}: ${B.why}, your speed ${p.speed.toFixed(1)}, its ${FR.sp.toFixed(1)}, side ${FR.fr.toFixed(1)}, crouch ${mo.body.crouch.toFixed(1)}, on ${B.where} ${mo.level} ${mo.pos.x.toFixed(0)},${mo.pos.z.toFixed(0)}`); const b = FR.back[FR.back.length - 1]; if (b && b.next === undefined) b.next = b.out === undefined ? 0 : +(FR.T - b.out).toFixed(0); } FR.st = mo.state;
      const q = FR.st0[FR.i] || (FR.st0[FR.i] = { T: 0, same: 0, steps: 0, over: 0, doors: 0, saw: 0, stalk: 0 }), sL = p.zone && p.zone.kind === 'floor' ? p.zone.level : null, sD = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z); q.T += dt; if (sL !== null && mo.level === sL && B.where === 'floor') { q.same += dt; if (mo.body.speed > 0.4 && sD < 16) q.steps += dt; if (sD < 20 && ['stalk', 'ambush', 'watch', 'peek', 'stand', 'creep'].includes(mo.state)) q.stalk += dt; } else if (sL !== null && B.where === 'floor' && mo.level === sL + 1 && mo.body.speed > 0.4 && sD < 9) q.over += dt; if ((mo._s || {}).glimpsed && mo.body.root.visible) q.saw += dt;
      for (const n of G.noises) if (n.src === 'monster' && n.kind === 'door' && n.t > (FR.nt || 0) && Math.hypot(n.x - p.pos.x, (n.y - p.pos.y) * 1.5, n.z - p.pos.z) < 28) q.doors++; if (G.noises.length) FR.nt = Math.max(FR.nt || 0, G.noises[G.noises.length - 1].t);
      if (G.state !== 'play') return; if (inSafe() && mo.level === -1 && B.where === 'floor' && OUTS.some(([x, z]) => Math.hypot(mo.pos.x - x, mo.pos.z - z) < 7)) { FR.camp += dt; FR.campMax = Math.max(FR.campMax, FR.camp); } else if (!inSafe() || FR.camp > 0) FR.camp = 0;
      const me = p.zone, same = me && (me.kind === 'floor' ? B.where === 'floor' && mo.level === me.level : me.kind === 'stair' && B.where === 'stair' && Math.abs(mo.pos.y - p.pos.y) < 6), d = mo.pos.distanceTo(p.pos), b = B.k.belief, knows = B.seeP || !!(b && b.who !== 'partner' && G.t - b.t < 5) || (B.shy && B.plan === 'avoid'), hunt = B.plan === 'hunt' && !!(b && b.who !== 'partner');
      let c = FR.cur; if (!c && ((same && d < 18 && knows) || (hunt && d < 30))) c = FR.cur = { t: +FR.T.toFixed(0), i: FR.i, min: d, secs: 0, chase: 0, why: [], plans: {} };
      if (c) { if ((same && d < 20 && knows) || hunt) c.last = FR.T; c.min = Math.min(c.min, d); c.secs += dt; c.plans[B.plan] = (c.plans[B.plan] || 0) + dt; if (hunt && (mo.body.speed > 2.2 || B.lunge)) c.chase += dt; const s = mo._s || {}; if (s.glimpsed && mo.body.root.visible) c.saw = (c.saw || 0) + dt; if (hunt && FR.plan !== 'hunt') c.why.push(`${FR.plan}: ${B.why} (${d.toFixed(0)} m, seen ${(c.saw || 0).toFixed(1)} s)`);
        if (mo.state === 'carry' || FR.T - (c.last ?? FR.T) > 12) { FR.enc.push(c); FR.cur = null; } }
      FR.plan = B.plan; FR.sp = mo.body.speed; { const dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z; FR.fr = (dx * p.fwd.x + dz * p.fwd.z) / (Math.hypot(dx, dz) || 1); } };
    const until = stop && new Function('G', 'mo', 'B', 'T', 'return ' + stop);
    const frame = (keys) => {
      if (until && until(G, mo, B, G.t - t0)) throw new Error('STOP');
      I.keys = keys; I.mdx = 0; I.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {};
      if (last && mo.state !== 'kill' && mo.state !== 'carry' && mo.pos.distanceTo(last) > 0.6) M.jumps++;
      watch(); if (FR) met(); last = (last || mo.pos.clone()).copy(mo.pos);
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
      const Ls = [-1, 0, 1, 2]; for (const L of Ls) { const g = G.world.floors.get(L).grid, from = [L === 0 ? 15 : 16.8, L === 0 ? 24 : 20.7], o = []; for (let k = 0; k < 400 && o.length < 24; k++) { const x = g.X0 + rnd() * (g.X1 - g.X0), z = g.Z0 + rnd() * (g.Z1 - g.Z0), w = g.nearestWalkable(x, z, 0.4); if (w && g.findPath(from[0], from[1], x, z, 200000)) o.push([x, z]); } SPOTS[L] = o; }
      const o = []; while (o.length < 30) { const q = Ls.slice().sort(() => rnd() - 0.5); for (const L of q) if (!o.length || o[o.length - 1][0] !== L) o.push([L, 4]); } plan.splice(0, 99, ...(climb ? [[0, 2], [3, 99], [7, 99], [10, 99], [14, 99], [18, 99], [18, 99]] : o));
    } else if (floor < 0) plan.splice(0, 99, [floor, 14], [floor === -2 ? -1 : -2, 2], [floor, 14], [0, 2], [floor, 30]); let legs = 0, fails = 0;
    // out of the safe room, down through one of the low ways (the nearer to nothing in particular: either)
    const leave = () => { const k = { KeyW: true, KeyC: true }, w = rnd() < 0.5 ? [[34.4, 29.5], [37.2, 29.5]] : [[30.4, 29.5], [28, 29.6]]; for (const [x, z] of [...(p.pos.z > 32 ? [[30.6, 33.4], [30.8, 31.6]] : []), ...w]) if (!step(x, z, k, 0.35, 12)) return false; return true; };
    // the generator, by hand: the panel, dry; the valve; back; and the job, reading each control first, looking round now and then
    // (first.gen === false: the power just comes on). See sneakup.mjs for this by itself
    const z_ = () => (p.zone && p.zone.kind === 'floor' ? p.zone.level : null);
    const genJob = () => {
      const f = G.world.floors.get(-1), gen = f.gen, P = gen && gen.panel; if (first.gen === false || !P) return false; const d = f.doors.find((q) => q.name === 'gen'); if (d) d.lock = null;
      const ok = () => G.state === 'play' && mo.state !== 'kill', idle = (s) => { for (let t = 0; t < s && ok(); t += 1 / 30) frame({}); return ok(); }, R = (a, b) => a + rnd() * (b - a), use = () => { const q = G.interact.items.find((o) => o.verb === 'Start the generator'); if (q && q.enabled()) q.use(); };
      if (!G.flag('fuelValve')) { if (!goTo(30.9, 5.3) || !ok()) return false; use(); idle(1); for (let k = 0; k < 2; k++) { P.hand = true; idle(0.7); P.hand = false; idle(0.6); } P.leave(); if (!ok() || !idle(R(1, 3)) || !goTo(40.7, 15.9) || !idle(2.4)) return false; const v = G.interact.items.find((o) => o.pos && Math.hypot(o.pos.x - 40.75, o.pos.z - 16.6) < 0.4 && (!o.enabled || o.enabled())); if (v) v.use(); idle(R(1, 4)); }
      if (!goTo(30.9, 5.3) || !ok()) return false; use(); idle(0.6); const t9 = G.t, hist = []; let next = G.t + R(2, 10), until = 0, side = 0, was = -1, lift = 0, tt = 0, slip = rnd() < 0.5, seen = false;
      while (gen.st < 4 && G.t - t9 < 150 && ok()) { if (!P.open) { use(); if (!P.open) break; }
        if (!side && G.t > next) { side = rnd() < 0.55 ? 1 : -1; until = G.t + R(1.1, 1.8); FR.looks = (FR.looks || 0) + 1; seen = false; } P.side = side; if (gen.st !== was) { was = gen.st; lift = G.t + R(0.8, 4); }
        if (side) { P.hand = false; if (mo._s && mo._s.noticed && !seen) { seen = true; FR.shown = (FR.shown || 0) + 1; } if (G.t > until) { side = 0; next = G.t + R(6, 12) * (seen ? 0.4 : 1); } } else { tt += 1 / 30; hist.push(gen.hz); const lag = hist[Math.max(0, hist.length - 7)] < 60; P.hand = gen.st === 2 ? lag && G.t - lift > -3 && !(slip && tt % 60 < 0) : G.t < lift ? false : gen.st === 0 ? tt % 1.6 < 0.85 : gen.st === 1 ? tt % 5 > 0.15 : tt % 1.5 > 0.4; }
        frame({}); }
      P.side = undefined; P.hand = undefined; if (ok()) { idle(2.5); if (P.open) P.leave(); } return gen.st >= 4;
    };
    try { if (first) { for (let guard = 0; FR.i < first.stages.length && guard < 4000; guard++) {
      if (G.t - t0 > mins * 60) break; const Q = first.stages[FR.i];
      if (Q.power && !G.flag('power') && !(FR.gen >= 9) && z_() === -1 && G.state === 'play' && !inSafe()) { FR.gen = (FR.gen || 0) + 1; if (genJob()) FR.genOk = FR.T; else if (G.state === 'play' && FR.gen < 9) { (FR.gwhy = FR.gwhy || []).push(`${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}${M.flee ? ' fleeing' : ''} ${(M.wl || []).slice(-1)}`); look(1); if (G.state === 'play' && !(mo.level === -1 && Math.hypot(mo.pos.x - 25, mo.pos.z - 10.5) < 10)) G.game.tp(25, -4, 10.5, -1.57, 0); /* (caught on a stair door's leaf, which people aren't) */ last = null; continue; } if (G.state !== 'play') continue; }
      if (Q.power && !FR.on) { FR.on = true; if (!G.flag('power')) G.game.powerOn(); for (const f of G.world.floors.values()) for (const d of f.doors) d.lock = null; for (const w of G.world.stairs) for (let L = -1; L <= 2; L++) { const d = w.door(L); if (d && d.lock && d.lock.type !== 'blocked') d.lock = null; } }
      if (G.state !== 'play') { for (let k = 0; k < 900 && G.state !== 'play'; k++) frame({}); FR.back.push({ t: +FR.T.toFixed(0), i: FR.i }); FR.wait = first.wait ?? 4; continue; }
      if (inSafe()) { const b = FR.back[FR.back.length - 1]; while (FR.wait > 0 && G.state === 'play') { FR.wait -= 1 / 30; frame({}); } if (leave() || !inSafe()) { if (b && b.out === undefined) { b.out = FR.T; b.d = mo.level === -1 && B.where === 'floor' ? +mo.pos.distanceTo(p.pos).toFixed(0) : 'L' + (mo.level ?? B.where); } } else frame({}); continue; }
      const z0 = p.zone, a = FR.T, L = z0 && z0.kind === 'floor' ? z0.level : null;
      if (L !== Q.L) { if (!floorTo(Q.L) && G.state === 'play' && !inSafe() && (FR.lost = (FR.lost || 0) + 1) > 3) { FR.lost = 0; fails++; G.game.tp(16.8, Q.L * 4, Q.L === 0 ? 24 : 20.7, Math.PI / 2, 0); } if (p.zone && p.zone.kind === 'floor' && p.zone.level === Q.L) FR.lost = 0; continue; }
      const g = z0.floor.grid, x = g.X0 + rnd() * (g.X1 - g.X0), z = g.Z0 + rnd() * (g.Z1 - g.Z0), w = g.nearestWalkable(x, z, 0.4); if (!w || Math.hypot(x - p.pos.x, z - p.pos.z) > 26) { if (rnd() < 0.02) frame({}); continue; }
      if (goTo(x, z)) { legs++; if (rnd() < 0.7) look(1 + rnd() * 6); } else frame({});
      FR.left -= FR.T - a; if (FR.left <= 0) { FR.i++; if (first.stages[FR.i]) FR.left = first.stages[FR.i].secs; }
    } M.first = FR; M.over = FR.i >= first.stages.length; } else outer: for (const [L, n] of plan) {
      if (p.zone && p.zone.kind === 'floor' && p.zone.level !== L && !floorTo(L)) { fails++; if (G.state === 'play') { G.game.tp(16.8, L * 4, 20.7, Math.PI / 2, 0); skip = G.t - t0 + 5; } }
      const S = SPOTS[L].slice(); if (L !== 0 || legs) S.sort(() => rnd() - 0.5);
      const till = climb && L ? G.t + 150 : 1e9;
      for (let i = 0; i < n; i++) { if (G.t - t0 > mins * 60) break outer; if (G.t > till) break; if (G.state !== 'play') { for (let k = 0; k < 900 && G.state !== 'play'; k++) frame({}); G.state = 'play'; continue outer; } const q = S[i % S.length]; if (goTo(q[0], q[1])) legs++; if (rnd() < 0.6) look(1 + rnd() * 4); }
    } } catch (e) { if (e.message !== 'STOP') throw e; M.stopped = true; }
    { const t = G.t - Z0.t; W.maxStill = Math.max(W.maxStill, t); if (t > 60 && mo.active) W.still.push({ t: +t.toFixed(0), from: +(Z0.t - t0).toFixed(0), at: [Z0.x, Z0.y, Z0.z].map((v) => +v.toFixed(1)).join(), plan: Z0.p + ' (still)' }); }
    M.min = +((G.t - t0) / 60).toFixed(1); M.legs = legs; M.fails = fails; M.rooms = Object.fromEntries(Object.entries(M.rooms).map(([k, v]) => [k, Math.round(v)])); M.cw = Object.entries(M.cw || {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)} s`); M.stuck = (B.stuckLog || []).length; M.sl = (B.stuckLog || []).slice(-3).map((s) => `${s.level} ${s.x.toFixed(1)},${s.z.toFixed(1)} ${s.plan} ${s.why}`);
    for (const e of M.eps) { e.d = +e.d.toFixed(1); e.dur = +e.dur.toFixed(1); e.end = +e.end.toFixed(0); }
    if (react) M.log2 = M.fled || 0;
    M.log = B.log.slice(climb ? -400 : -60); if (M.up) M.ueps = M.eps.filter((e) => e.L >= 1).length;
    return M;
};
