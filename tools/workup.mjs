// The two jobs you do by hand further up (levels/patch.js, levels/bmuctl.js), with the real thing in the building: you walk
// there, do the job with your back to the room, looking over your shoulder now and then, and go on. How often does a look
// show it, how much warning is there, how often does it end badly, and does it ever get anywhere but on foot?
// (the generator has its own: sneakup.mjs)
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/workup.mjs wall|roof [seeds=1-8] [peek=some|ears|often|never] (ears: some, and looks round when they hear it, mostly the right way) [quick|green] [clyde] [nopad] (never picks up the notepad; else it's read through at the start and glanced at at each new stage) [escape] (off it by the red X, and away, the moment they see it or hear it) [log] [mood=right] [bold=0|1]   or: workup.mjs wall|roof close
import { open } from './harness.mjs';
import { getOut, escLine, escSum } from './getout.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), has = (k) => process.argv.includes(k), site = has('roof') ? 'roof' : 'wall';
const [s0, s1] = arg('seeds', '1-8').split('-').map(Number), kind = arg('peek', 'some'), LOG = has('log'), close_ = has('close');
const { ev, page, close } = await open({ w: 874, h: 402 }); const rows = []; let bad = 0;
const fresh = async () => { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); };
const lib = () => {
  window.requestAnimationFrame = () => 0; const G = __G, T = G.tower, mo = G.monster, B = mo.brain, p = G.player, I = G.input, W = window.W = { roof: false };
  W.seed = (seed) => { let a = seed * 7919 + 3; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  // that far into the night: the power's been on a while, you've been about up here, and it has been near you, or not lately
  W.night = (site, clyde) => {
    const R = (x, y) => x + Math.random() * (y - x); G.game.startHeadless(); G.saves = false; if (G.partner) G.partner.enable(!!clyde); W.L = site === 'roof' ? T.ROOF : T.PEOPLE; W.f = G.world.floors.get(W.L); W.y = W.L * 4;
    G.setFlag('sealed'); G.game.powerOn(); G.give('crowbar', 'Crowbar', ''); G.flashlight.on = true; const D = G.director; D.insideT = 900; for (const l of [T.BASEMENT, 0, T.PEOPLE]) D.visited.add(l); if (site === 'roof') { D.visited.add(T.EXEC); G.setFlag('proof'); G.give('bmukey', 'Platform key', ''); }
    B.k.bolderAt = G.t - 300; B.nextGlimpse = G.t + R(0, 40); B.k.noticedN = 2; B.k.dueAt = G.t + R(-40, 180); B.k.about = R(0, 45); G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
  };
  W.item = (pred) => G.interact.items.find((q) => pred(q) && (!q.enabled || q.enabled()));
  W.near = (x, y, z, r) => W.item((q) => { const o = typeof q.pos === 'function' ? q.pos() : q.pos; return o && Math.hypot(o.x - x, o.y - y, o.z - z) < r; });
  // the hand, doing the job the way somebody does who has read what it says: true while the button's held
  W.hand = (site, quick, green) => { // green: a first go at it, small careful swings with a think between them
    const w = quick ? 0.55 : 0.3 + Math.random() * 0.25, rest = quick ? 0.45 : (green ? 0.9 : 0.5) + Math.random() * (green ? 0.9 : 0.4); let t = 0, was = 0, off = 0, begin = quick ? 0.3 : (green ? 2.5 : 1.5) + Math.random() * (green ? 3 : 2);
    if (site === 'wall') return (dt, wc) => { if ((begin -= dt) > 0) return false; t += dt; const [d] = wc.hurt(); if (d < 1) return t % (w + rest) < w; return t % 1.35 < 1.05; };
    const S = G.roofST, amp = () => Math.hypot(S.q, S.qv / 2.4); return (dt) => { if ((begin -= dt) > 0) return false; const k = S.trip ? 0 : S.s < 1.5 ? 1 : S.s < 6.5 ? (quick || S.s < 4.5 || S.w < 0.12 ? 2 : 0) : amp() < 0.08 || S.s > 6.6 ? 3 : 0; if (k !== was) { was = k; off = 0.25; } off -= dt; return k > 0 && off <= 0; };
  };
};
const spot = (n) => (n === 1 ? 10.5 : 14.5);
// close: the game's closed with it stood behind you. It's there when you come back, and carries on
if (close_) {
  const must = (ok, w) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${w}`); }; let first = true;
  for (const side of ['right', 'left']) {
    console.log(`${site}: closed with it behind you, ${side}:`); if (!first) { await ev(() => { __G.saves = false; localStorage.clear(); }); await fresh(); } first = false; await ev(lib);
    const a = await ev(([site, side]) => {
      const G = __G, T = G.tower, mo = G.monster, B = mo.brain, p = G.player; document.getElementById('startBtn').click(); W.seed(5); W.night(site, false); G.saves = true; const roof = site === 'roof', S = G.roofST; if (roof) { S.on = true; S.s = 3; B.k.roofOpen = true; }
      G.game.tp(roof ? 37.3 : 14.5, W.y, roof ? 3.1 : 25.2, roof ? -Math.PI / 2 : Math.PI, -0.1); G.game.sim(0.3); (roof ? W.item((q) => q.platform) : W.item((q) => q.patch === 2)).use(); G.atWork.hand = false; G.atWork.side = 0; G.game.sim(0.6);
      const st = B.workSpots(roof ? 'roof' : 'wall2', side), i = Math.min(2, st.length - 1); mo.appear(W.L, st[i][0], st[i][1], 0); B.where = 'floor'; B.k.work = { site: roof ? 'roof' : 'wall2', mood: side, bold: true, heardAt: G.t, times: 1, signs: 1, seen: 0, t0: G.t }; B.setPlan('sneakup', 'test', { force: true, phase: 'come', i, on: i, dwell: 9, look: 0 }); G.game.sim(1);
      const q = [mo.pos.x, mo.pos.z, B.plan]; window.dispatchEvent(new Event('pagehide')); return { q, saved: !!localStorage.getItem('headcount.run') };
    }, [site, side]);
    must(a.saved && a.q[2] === 'sneakup', `it was, and it is saved (${JSON.stringify(a.q)})`); await fresh(); await ev(lib);
    const b = await ev((site) => { const G = __G, mo = G.monster, B = mo.brain; document.getElementById('contBtn').click(); const q0 = [mo.pos.x, mo.pos.z, B.plan], S = B.k.work; G.game.sim(4); const it = W.item((q) => (site === 'roof' ? q.platform : q.patch === 2)); if (it) it.use(); G.game.sim(3); return { q0, q1: [mo.pos.x, mo.pos.z, B.plan], s: S && S.mood, st: G.state, at: !!G.atWork, mo: mo.state }; }, site);
    must(Math.hypot(b.q0[0] - a.q[0], b.q0[1] - a.q[1]) < 0.3 && b.q0[2] === 'sneakup' && b.s === side, `it's where it was, and knows what it was about (${JSON.stringify(b.q0)} ${b.s})`); must(b.st === 'play' && b.mo !== 'kill' && b.at, `and a few seconds on, back at it, you've not been taken for having closed the game (${JSON.stringify(b.q1)} ${b.st} ${b.mo} ${b.at})`);
  }
  console.log(bad ? 'FAIL' : 'PASS'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
}
for (let seed = s0; seed <= (s1 || s0); seed++) {
  if (seed > s0) await fresh(); await ev(lib); await ev(getOut);
  const r = await ev(([seed, site, kind, clyde, quick, LOG, mood, bold, green, escape, pad]) => {
    const G = __G, T = G.tower, mo = G.monster, B = mo.brain, p = G.player, I = G.input, R = (x, y) => x + Math.random() * (y - x), roof = site === 'roof'; W.seed(seed); W.night(site, clyde);
    const f = W.f, S = G.roofST, n = Math.random() < 0.35 ? 1 : 2, at = roof ? [37.3, 3.1] : [n === 1 ? 10.5 : 14.5, 25.2];
    const out = { seed, jumps: 0, looks: 0, shown: 0, seenAt: [], sign: null, work: 0, front: 0, mood: '-', caught: null, near: 99, arrive: null, plans: {} }; let last = null, working = false, t0 = 0, K = null, phase = 'on the way';
    const tick = () => {
      G.game.sim(1 / 30); const q = mo.pos; if (last && mo.state !== 'kill' && !G.director.finale && last.distanceTo(q) > 0.6) out.jumps++; last = q.clone(); const k = B.k.work; if (k && k !== K) { K = k; if (mood && !k.forced) { k.forced = true; k.mood = mood; } if (bold !== '') k.bold = bold === '1'; }
      if (k && k.t0 !== undefined && out.sign === null) out.sign = G.t; if (mo.state === 'kill' && out.caught === null) { out.caught = G.t; out.how = `${phase}, ${B.log.slice(-1)[0]}`; }
      if (working) { out.work += 1 / 30; out.plans[B.plan] = +((out.plans[B.plan] || 0) + 1 / 30).toFixed(2); if (B.where === 'floor' && mo.level === W.L) { const d = q.distanceTo(p.pos); if (out.arrive === null && d < 25) out.arrive = +(G.t - t0).toFixed(1); out.near = Math.min(out.near, d); } if (Math.abs(G.atWork ? G.atWork.peek : 0) < 0.1 && mo._s && mo._s.noticed) out.front += 1 / 30; }
      return out.caught === null && G.state === 'play'; };
    const wait = (s) => { for (let t = 0; t < s; t += 1 / 30) if (!tick()) return false; return true; };
    const walk = (x, z, run) => { let path = f.grid.findPath(p.pos.x, p.pos.z, x, z), i = 1, stuck = 0; if (!path) return false; for (let t = 0; t < 60; t += 1 / 30) { while (i < path.length - 1 && Math.hypot(path[i][0] - p.pos.x, path[i][1] - p.pos.z) < 0.45) i++; const q = path[Math.min(i, path.length - 1)], D = Math.hypot(x - p.pos.x, z - p.pos.z); if (D < 0.45) break; p.yaw = Math.atan2(-(q[0] - p.pos.x), -(q[1] - p.pos.z)); p.pitch = -0.1; I.keys = run ? { KeyW: true, ShiftLeft: true } : { KeyW: true };
      for (const o of f.doors) if (!o.isOpen && Math.hypot(o.mid.x - p.pos.x, o.mid.z - p.pos.z) < 1.2) { if (o.lock && o.lock.type !== 'oneway') continue; o.open(p.pos.x, p.pos.z); } const x0 = p.pos.x, z0 = p.pos.z; if (!tick()) return false; stuck = Math.hypot(p.pos.x - x0, p.pos.z - z0) < 0.005 ? stuck + 1 : 0; if (stuck > 40) { path = f.grid.findPath(p.pos.x, p.pos.z, x, z); i = 1; stuck = 0; if (path && path[2]) { G.game.tp(path[2][0], W.y, path[2][1], p.yaw); } } } I.keys = {}; return true; };
    // where you come from, and where it is: on this floor, on the stairs, or the floor above or below
    let from; { const C = mo.candidates(W.L).all; if (roof) from = [16.9, 20.6]; else for (let i = 0; i < 200; i++) { from = C[(Math.random() * C.length) | 0]; if (Math.hypot(from[0] - at[0], from[1] - at[1]) > 16 && f.grid.findPath(from[0], from[1], ...at)) break; } }
    const L0 = roof ? [T.EXEC, T.EXEC, T.PEOPLE, T.EXEC, 0, T.PEOPLE][seed % 6] : [T.PEOPLE, T.PEOPLE, T.EXEC, T.PEOPLE, 0, T.PEOPLE][seed % 6], C = mo.candidates(L0).all; let c; for (let i = 0; i < 120; i++) { c = C[(Math.random() * C.length) | 0]; if (L0 !== W.L || (Math.hypot(c[0] - from[0], c[1] - from[1]) > 18 && f.grid.losBlocked(c[0], 1.6, c[1], from[0], 1.5, from[1]))) break; }
    G.game.tp(from[0], W.y, from[1], 0); if (clyde) G.partner.place(from[0], W.y, from[1] + 0.9, 0); mo.appear(L0, c[0], c[1], 0); B.where = 'floor'; B.setPlan('roam', 'test', { force: true }); out.from = L0; G.game.sim(0.1); last = null; if (!roof) { const wc = f.wcs ? f.wcs[n] : null; void wc; }
    const go = () => {
      // up the stairs to the roof, as it would hear you go: the door below, your steps, the door at the top
      if (roof) { const st = G.world.stairs[0], P = st.place, d0 = st.door(T.EXEC), d1 = st.door(T.ROOF), [lx, lz] = P.landPt; G.game.tp(P.floorPt[0], T.EXEC * 4, P.floorPt[1], 0); if (!wait(R(2, 6))) return; if (d0) { d0.lock = null; d0.open(P.floorPt[0], P.floorPt[1]); } if (!wait(0.6)) return;
        G.game.tp(lx, T.EXEC * 4, lz, 0); for (let k = 0; k < 16; k++) { G.noise(P.X(21), T.EXEC * 4 + k * 0.25, P.Z(24), 6, 'step'); if (!wait(0.45)) return; } if (d1) { d1.lock = null; d1.open(lx, lz); } G.game.tp(from[0], W.y, from[1], 0); last = null; if (!wait(0.3)) return; }
      if (!walk(...at)) return; if (!wait(R(0.5, 2))) return; phase = 'at it';
      if (roof) { const k = W.item((q) => q.keyFor && q.keyFor() === 'bmukey'); if (!k) { out.broke = 'no key switch'; return; } k.use(); if (!wait(R(1.4, 3))) return; }
      const it = () => W.item((q) => (roof ? q.platform : q.patch === n)); if (!it()) { out.broke = 'nothing to do there'; return; } it().use(); const a = G.atWork; if (!a) { out.broke = 'not at it'; return; } working = true; t0 = G.t;
      const hurt = { hurt: () => { const s = G.Save.now(), m = JSON.stringify(s).match(/"hurt":(\{[^}]*\})/); return (m && JSON.parse(m[1])[n]) || [0, 0]; } }, hand = W.hand(site, quick, green), done = () => (roof ? S.deployed : !G.interact.items.some((q) => q.patch === n && (q.enabled() || a.open)));
      const gap = () => (kind === 'often' ? R(2.5, 4.5) : kind === 'never' ? 1e9 : R(4.5, 8)); let rd = pad ? R(13, 20) : 0, stage = 0, next = G.t + (kind === 'never' ? 1e9 : rd) + gap() * R(0.2, 0.7), until = 0, side = 0, lastSide = 0, shown = false, hq = 0, hv = null; const wc = { hurt: () => { if ((hq -= 1) < 0) { hq = 6; hv = hurt.hurt(); } return hv; } };
      while (!done() && G.t - t0 < 160) {
        if (!a.open) break;
        if (pad) { const s2 = roof ? (S.s < 1.5 ? 0 : S.s < 6.5 ? 1 : 2) : wc.hurt()[0] < 1 ? 0 : 1; if (s2 !== stage) { stage = s2; rd = Math.max(rd, R(2, 4)); } }
        if (kind === 'ears' && K && K.signs > (out.sg || 0)) { out.sg = K.signs; if (!side && Math.random() < 0.65) { next = Math.min(next, G.t + R(0.5, 1.8)); const dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z, onRight = roof ? dz > Math.abs(dx) * 0.6 : dx < 0; if (Math.random() < 0.8) lastSide = onRight ? -1 : 1; } }
        if (false /* nobody can look round from it any more: see 'escape' */) { side = lastSide = lastSide ? -lastSide : Math.random() < 0.55 ? 1 : -1; /* (one side, then the other) */ until = G.t + R(1.0, 1.7); out.looks++; shown = false; }
        if (side) { a.side = side; a.hand = false; if (mo._s && mo._s.noticed && !shown && Math.abs(a.peek) > 0.3) { shown = true; out.shown++; out.seenAt.push([+(G.t - t0).toFixed(0), side > 0 ? 'R' : 'L', +mo.pos.distanceTo(p.pos).toFixed(1), B.plan]); until = Math.max(until, G.t + R(0.5, 1.6)); }
          if (LOG && G.t > until) { const q = mo._s || {}; (out.pk || (out.pk = [])).push(`${(G.t - t0).toFixed(0)}s ${side > 0 ? 'R' : 'L'} it ${B.where} ${mo.level} ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} ${B.plan} ${B.pd.phase || ''}${B.pd.i ?? ''} on ${q.onScreen} face ${q.faceVis} body ${q.bodyVis} lit ${q.lit} noticed ${q.noticed}`); }
          if (G.t > until) { side = 0; next = G.t + gap() * (shown ? 0.4 : 1); a.side = 0; } } else if (rd > 0) { a.side = 0; a.hand = false; if (!a.reading && a.pad) a.pad.set(true); rd -= 1 / 30; out.read = (out.read || 0) + 1 / 30; if (rd <= 0 && a.pad) a.pad.set(false); } else { a.side = 0; a.hand = hand(1 / 30, wc); }
        if (escape && ((side && shown) || (K && K.signs > (out.sg2 || 0)))) { const saw = side && shown; out.padUp = !!a.reading; working = false; window.getOut({ tick, a, f, R, out, how: saw ? 'saw' : 'heard' }); return; }
        if (!tick()) return;
      }
      out.done = done(); a.side = undefined; a.hand = undefined; working = false; phase = 'after'; if (!wait(1.6 + (roof ? R(0, 3) : 0))) return; if (a.open) a.leave();
      if (roof) { // the gate, and on to it, and away
        if (!walk(39.7, 1.7)) return; if (!wait(0.3)) return; const g = W.near(40, W.y + 0.95, 0.69, 0.3); if (!g) { out.broke = 'no gate'; return; } g.use(); if (!wait(1.8)) return; const b = W.near(39.5, W.y + 0.7, -0.25, 0.5); if (!b) { out.broke = 'cannot board: ' + JSON.stringify({ g: !!g, open: S.gateOpen, dep: S.deployed, slew: S.slewing, me: p.pos.toArray().map((v) => +v.toFixed(1)), items: G.interact.items.filter((q) => { const o = typeof q.pos === 'function' ? q.pos() : q.pos; return o && Math.hypot(o.x - 39.5, o.z) < 2 && Math.abs(o.y - W.y) < 2; }).map((q) => { const o = typeof q.pos === 'function' ? q.pos() : q.pos; return [o.x, o.y - W.y, o.z].map((v) => +v.toFixed(2)).join() + ' ' + (!q.enabled || !!q.enabled()); }) }); return; } b.use(); if (!wait(2.8)) return; S.dir = -1; for (let t = 0; t < 14 && !G.director.finale; t += 1 / 30) if (!tick()) return; out.away = !!G.director.finale; S.dir = 0;
      } else { if (!wait(0.6)) return; walk(at[0], 28.4); wait(22); }
    };
    go(); const s = B.k.work; if (s) Object.assign(out, { site: s.site, mood: s.mood, bold: s.bold, times: s.times, signs: s.signs }); out.work = +out.work.toFixed(0); out.front = +out.front.toFixed(1); out.near = +out.near.toFixed(1); if (out.caught !== null) { out.warn = out.sign === null ? 0 : +(out.caught - out.sign).toFixed(0); out.caughtAt = t0 ? +(out.caught - t0).toFixed(0) : -1; out.during = working; out.padUp = !!(G.atWork && G.atWork.reading); } if (LOG) out.log = B.log.slice(-40); return out;
  }, [seed, site, kind, has('clyde'), has('quick'), LOG, arg('mood', ''), arg('bold', ''), has('green'), has('escape'), !has('nopad')]);
  rows.push(r); if (r.jumps || r.broke) bad++;
  console.log(`seed ${r.seed} from ${r.from}: ${r.mood}${r.bold ? ' bold' : ''}, ${r.work} s at it${r.done ? '' : ' (not done)'}, ${r.looks} looks, ${r.shown} showed it ${JSON.stringify(r.seenAt)}, nearest ${r.near} m (there after ${r.arrive} s), seen without looking round ${r.front} s, signs ${r.signs}${r.away ? ', got away' : ''}${has('escape') ? escLine(r.esc) : ''}${r.caught !== null ? `, CAUGHT ${r.how} at ${r.caughtAt} s, ${r.warn} s after the first sign${r.padUp ? ', reading' : ''}` : ''}${r.jumps ? `, JUMPS ${r.jumps}` : ''}${r.broke ? ' BROKE: ' + r.broke : ''} ${JSON.stringify(r.plans)}`);
  if (r.pk) console.log('   looks: ' + r.pk.join('\n          ')); if (r.log) console.log('   ' + r.log.join('\n   '));
}
const n = rows.length, A = (k) => rows.reduce((q, r) => q + (typeof k === 'string' ? +r[k] || 0 : +k(r)), 0);
console.log(`== ${site}, ${n} goes, ${kind}: it showed in ${A((r) => r.shown > 0)}; ${A('shown')} of ${A('looks')} looks; within 9 m unseen in ${A((r) => !r.shown && r.near < 9)}; caught ${A((r) => r.caught !== null)} (at it ${A((r) => !!r.during)}); ${(A('work') / n).toFixed(0)} s at it; away ${A((r) => !!r.away)}; jumps ${A('jumps')}`);
if (has('escape')) console.log(escSum(rows)); console.log('JSON ' + JSON.stringify(rows.map(({ log, pk, ...r }) => r))); console.log(bad ? 'FAIL' : 'PASS'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
