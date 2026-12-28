// The way into the safe room, with it down at it. In there nothing of it ever reaches you, wherever you are and whatever you do;
// in the opening or outside you're caught from how it is; it goes afterwards; and closing the game in the middle of it is fine.
// usage: node tools/den.mjs [only=in,catch,round,clyde,again,save] [n=12] [seed=1]
import { open } from './harness.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), only = arg('only', ''), n = +arg('n', 12), seed0 = +arg('seed', 1), want = (k) => !only || only.split(',').includes(k);
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' }); let fails = 0, saved = 0; const must = (ok, s) => { if (!ok) fails++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}`); };
const lib = () => {
  __G.audio.init = () => {}; window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, B = mo.brain, p = G.player, V = mo.pos.constructor, v = new V();
  window.SEED = (s) => { Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  // it has just seen you go in by this side
  window.SET = (side, at, clyde) => { const C = side ? 29.5 : 35.5, o = side ? -1 : 1; G.game.paused = false; G.partner.enable(!!clyde); if (clyde) G.partner.place(32.5, -4, 33, 0);
    G.game.tp(at ? at[0] : C - o * 1.2, -4, at ? at[1] : 29.5, 0, 0); G.game.sim(0.2); p.lockLook = true; G.input.keys = {}; p.crouching = false; mo.body.den = 0; mo.body.k.den = 0; B.pd.den = undefined; B.k.reliefT = 0; B.k.tookT = undefined;
    mo.appear(-1, C + o * 2.6, 30.4, 0); mo.level = -1; B.where = 'floor'; mo.yaw = Math.atan2(-o, 0); B.setPlan('patrol', 'test', { force: true }); B.k.deafT = 0;
    B.believe({ who: 'player', where: 'floor', level: -1, x: C + o * 0.5, y: -4, z: 29.5, kind: 'seen', vx: 0, vz: 0 }); B.lastSee = G.t; B.hunt('player', 'test'); B.planT = 2; B.pd.dur = 0.1; mo.body.speed = 5; return [C, o]; };
  window.GO = (x, z, run, low) => { p.lockLook = false; p.yaw = Math.atan2(-(x - p.pos.x), -(z - p.pos.z)); G.input.keys = { KeyW: true, ...(run ? { ShiftLeft: true } : {}), ...(low ? { KeyC: true } : {}) }; if (low) p.crouching = true; };
  // how near anything of it is to somebody (a post as thick as they are), and what of it is in the wall
  const parts = () => { const b = mo.body, out = [['head', mo.face, 0.16]]; for (let i = 0; i < b.arms.length; i++) out.push(['hand' + i, b.handWorld(i, new V()), 0.1]); return out; };
  window.NEAR = (q, top) => { let m = 9, w = ''; for (const [k, c, r] of parts()) { const y = c.y - q.y, d = Math.hypot(c.x - q.x, c.z - q.z, y > top ? y - top : y < 0 ? y : 0) - r - 0.28; if (d < m) { m = d; w = k; } } return [m, w]; };
  window.INWALL = () => { let w = ''; for (const [k, c, r] of parts()) for (const C of [35.5, 29.5]) if (Math.abs(c.x - C) < 0.06 && c.z > 28.4 && c.z < 35.4 && (Math.abs(c.z - 29.5) > 0.5 - r * 0.6 || c.y + 4 > 1.12 - r * 0.4)) w = `${k} at ${c.x.toFixed(2)},${(c.y + 4).toFixed(2)},${c.z.toFixed(2)}`; return w; };
};
const ready = async () => { await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); await ev(lib); };
const start = () => ev((only) => { const G = __G; localStorage.clear(); G.saves = true; document.getElementById('startBtn').click(); G.game.startHeadless(); G.saves = only; G.game.powerOn(); G.setFlag('sealed'); G.tune = { ...(G.tune || {}), wakeAt: 0 }; G.game.sim(0.1); }, only === 'save');
await ready(); await start();
// in there, all the ways of being in there
if (want('in')) for (let i = 0; i < n; i++) {
  const r = await ev(([i, seed, clyde]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain, p = G.player, how = ['still', 'about', 'at the wall', 'at the opening', 'in its face'][i % 5], side = (i >> 1) % 2, [C, o] = SET(side, null, clyde); let near = 9, who = '', nc = 9, wall = '', ph = {}, t0 = 0, t1 = 0, tx = 0, tz = 0, next = 0, d1 = null, swings = 0, back = 0;
    for (let k = 0; k < 30 * 40; k++) {
      const w = B.pd.den; if (w && w.ph !== 'run' && !t0) t0 = G.t; if (w) { if (w.ph === 'claw' && ph.last !== 'claw') swings++; ph[w.ph] = (ph[w.ph] || 0) + 1 / 30; ph.last = w.ph; } else if (t0 && !t1) t1 = G.t;
      if (G.t > next) { next = G.t + 0.5 + Math.random(); const a = Math.random; [tx, tz] = how === 'about' ? [30.2 + a() * 4.6, 29.2 + a() * 5.4] : how === 'at the wall' ? [C - o * 0.42, 29.5 + (a() < 0.5 ? -1 : 1) * 0.86] : how === 'at the opening' ? [C - o * (0.45 + a() * 0.5), 29.5 + (a() - 0.5) * 0.6] : [C - o * (0.5 + a() * 0.9), 29.5]; }
      if (how === 'still') G.input.keys = {}; else if (Math.hypot(tx - p.pos.x, tz - p.pos.z) > 0.12) GO(tx, tz, how === 'about'); else G.input.keys = {};
      // (never past the inside of the wall: that's its own test)
      G.game.sim(1 / 30); if ((C - p.pos.x) * o < 0.3) { p.pos.x = C - o * 0.3; }
      if (t0) { const [m, what] = NEAR(p.pos, p.eye); if (m < near) { near = m; who = `${what}, ${w ? w.ph : B.plan}, at ${((C - p.pos.x) * o).toFixed(2)}`; } if (clyde) nc = Math.min(nc, NEAR(G.partner.pos, 1.2)[0]); wall = wall || INWALL(); }
      if (G.state !== 'play') return { how, side, out: `CAUGHT in there at ${p.pos.x.toFixed(2)},${p.pos.z.toFixed(2)}`, near };
      if (t1 && G.t > t1 + 1) { const d = Math.hypot(mo.pos.x - C, mo.pos.z - 29.5); if (d < 2.4) back += 1 / 30; if (G.t > t1 + 12) { d1 = d; break; } }
    }
    G.input.keys = {}; return { how, side, out: t1 ? 'gave up' : `STILL ${B.plan} ${ph.last}`, dur: +(t1 - t0).toFixed(1), swings, scream: +(ph.scream || 0).toFixed(1), near: +near.toFixed(2), who, nc: +nc.toFixed(2), wall, gone: d1 && +d1.toFixed(1), back: +back.toFixed(1), plan: B.plan }; }, [i, seed0 * 100 + i, i % 3 === 2]);
  must(r.out === 'gave up' && r.near > 0.02 && r.nc > 0.02 && !r.wall && r.dur > 3.4 && r.dur < 9 && r.gone > 5 && r.back < 2.5, `in there, ${r.how} (${r.side ? 'west' : 'east'}): ${JSON.stringify(r)}`);
}
// into the opening, or out with it
if (process.argv.includes('trace')) await ev(() => { window.TRACE = 1; });
if (want('catch')) for (let i = +arg('from', 0); i < n; i++) {
  if (process.argv.includes('trace')) await ev(() => { window.TR = []; });
  const r = await ev(([i, seed]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain, p = G.player, how = ['into the opening', 'beside it', 'behind it'][i % 3], side = (i >> 1) % 2, [C, o] = SET(side), T = 0.2 + Math.random() * 3; let t0 = 0, went = 0, wall = '', jump = 0, last = null, eyeIn = 9, was = '', caught = 0; const v = new mo.pos.constructor(), hd = { i: null };
    for (let k = 0; k < 30 * 25; k++) {
      const w = B.pd.den; if (w && w.ph === 'look' && !t0) t0 = G.t; if (t0 && !went && G.t > t0 + T) { went = G.t; was = w ? w.ph : B.plan; if (how === 'beside it') G.game.tp(C + o * 1.4, -4, 29.5 + 1.1, 0, 0); if (how === 'behind it') G.game.tp(C + o * 2.3, -4, 29.6, 0, 0); }
      if (went && how === 'into the opening' && G.state === 'play') { GO(C + o * 1.2, 29.5, false, true); }
      G.game.sim(1 / 30); const E = mo.enc, h = mo.face, now = [mo.pos.x, mo.pos.z, h.x, h.y, h.z, p.pos.x, p.pos.y + p.eye, p.pos.z];
      if (G.state !== 'play' && !caught) { caught = G.t; last = null; } if (caught) { const t = G.t - caught; if (last && t < 1.2) { const s = Math.max(Math.hypot(now[0] - last[0], now[1] - last[1]), Math.hypot(now[2] - last[2], now[3] - last[3], now[4] - last[4]), Math.hypot(now[5] - last[5], now[6] - last[6], now[7] - last[7])); if (s > jump) jump = s; } wall = wall || (t < 1.2 ? INWALL() : ''); eyeIn = Math.min(eyeIn, Math.hypot(h.x - p.pos.x, h.y - p.pos.y - p.eye, h.z - p.pos.z)); if (Math.abs(p.pos.x - C) < 0.05 && Math.abs(p.pos.z - 29.5) > 0.4) wall = wall || 'you'; if (t > 1.5) break; }
      if (went && !caught && window.TRACE) (window.TR = window.TR || []).push([(G.t - went).toFixed(1), B.plan, B.pd.den ? B.pd.den.ph : '-', 'vis', +!!B.vis, 'd', Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z).toFixed(1), 'me', p.pos.x.toFixed(1), p.pos.z.toFixed(1), 'it', mo.pos.x.toFixed(1), mo.pos.z.toFixed(1), 'yaw', mo.yaw.toFixed(1)].join(' ')); last = now; if (went && G.t > went + 9) break;
    }
    const res = { how, side, was, caught: caught ? +(caught - went).toFixed(1) : null, jump: +jump.toFixed(2), eye: +eyeIn.toFixed(2), wall, pre: mo.enc && mo.enc.pre }; G.input.keys = {}; let t = 0; while (G.state !== 'play' && t < 20) { G.game.sim(0.1); t += 0.1; } res.back = +t.toFixed(1); return res; }, [i, seed0 * 100 + 50 + i]);
  if (process.argv.includes('trace')) console.log((await ev(() => TR.filter((q, i) => i % 6 === 0))).join('\n'));
  must(r.caught !== null && r.jump < 0.45 && r.eye > 0.3 && !r.wall && r.back < 15, `${r.how} (${r.side ? 'west' : 'east'}): ${JSON.stringify(r)}`);
}
// out by the other way while it's at this one
if (want('round')) for (let i = 0; i < Math.min(n, 6); i++) {
  const r = await ev(([i, seed]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain, p = G.player, side = i % 2, [C, o] = SET(side), X = side ? 35.5 : 29.5; let t0 = 0, up = 0, out = 0; for (let k = 0; k < 30 * 14; k++) { const w = B.pd.den; if (w && w.ph === 'down' && !t0) t0 = G.t; if (t0 && !out) GO(Math.abs(p.pos.x - X) > 1 ? X + o * 0.8 : X - o * 1.4, 29.5, false, true); else G.input.keys = {}; G.game.sim(1 / 30); if (!out && (p.pos.x - X) * o < -0.7) out = G.t; if (out && !B.pd.den && !up) up = G.t; if (G.state !== 'play') break; }
    G.input.keys = {}; const s = G.state; let t = 0; while (G.state !== 'play' && t < 20) { G.game.sim(0.1); t += 0.1; } return { side, out: out ? +(out - t0).toFixed(1) : null, up: up ? +(up - out).toFixed(1) : null, plan: B.plan, state: s }; }, [i, seed0 * 100 + 80 + i]);
  must(r.out !== null && r.up !== null && r.up < 5, `out the other way: ${JSON.stringify(r)}`);
}
// you're caught, you come back in there: it doesn't come and do this, then or for a good while
if (want('again')) for (let i = 0; i < Math.min(n, 6); i++) {
  const r = await ev(([i, seed]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain, p = G.player, [C, o] = SET(i % 2); for (let k = 0; k < 300 && !(B.pd.den && B.pd.den.ph === 'look'); k++) G.game.sim(1 / 30); G.game.tp(C + o * 1.5, -4, 30.2, 0, 0); let k = 0; while (G.state === 'play' && k++ < 200) G.game.sim(1 / 30); const caught = G.state !== 'play'; k = 0; while (G.state !== 'play' && k++ < 600) G.game.sim(1 / 30); const d0 = Math.hypot(mo.pos.x - 32.5, mo.pos.z - 32), lv = mo.level; let den = 0, near = 99; for (k = 0; k < 30 * 45; k++) { G.game.sim(1 / 30); if (B.pd.den) den++; if (B.where === 'floor' && mo.level === -1) near = Math.min(near, Math.hypot(mo.pos.x - 32.5, mo.pos.z - 32)); } return { caught, inside: p.pos.x > 29.4 && p.pos.x < 35.6, d0: +d0.toFixed(1), lv, den, near: +near.toFixed(1), plan: B.plan }; }, [i, seed0 * 100 + 90 + i]);
  must(r.caught && r.inside && !r.den && r.d0 > 7, `back in there after it: ${JSON.stringify(r)}`);
}
// Clyde in the opening
if (want('clyde')) for (let i = 0; i < Math.min(n, 4); i++) {
  const r = await ev(([i, seed]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain, p = G.player, [C, o] = SET(i % 2, [i % 2 ? 34.6 : 30.4, 34], true); for (let k = 0; k < 300 && !(B.pd.den && B.pd.den.ph === 'look'); k++) G.game.sim(1 / 30); G.partner.place(C + o * 0.2, -4, 29.5, 0); const tr = []; let took = 0, wall = '', jump = 0, last = null; for (let k = 0; k < 30 * 9; k++) { G.game.sim(1 / 30); if (k < 60 && k % 6 === 0) tr.push([(G.partner.pos.x - C).toFixed(2), G.partner.pos.z.toFixed(2), B.pd.den && B.pd.den.ph, mo.body.k.den.toFixed(1), +G.partner.huntable(mo.level)].join(' ')); if (mo.state === 'take') { took = took || G.t; if (G.t - took < 1) wall = wall || INWALL(); const h = mo.face; if (last) jump = Math.max(jump, Math.hypot(h.x - last[0], h.y - last[1], h.z - last[2])); last = [h.x, h.y, h.z]; } if (G.state !== 'play') return { bad: 'you were caught' }; } const t = G.t; G.partner.enable(false); return { tr: took ? 0 : tr, took: !!took, wall, jump: +jump.toFixed(2), after: B.plan, state: mo.state }; }, [i, seed0 * 100 + 95 + i]);
  must(r.took && !r.wall && r.jump < 0.45, `Clyde in the way in: ${JSON.stringify(r)}`);
}
// closed in the middle of it, and Continue
if (want('save')) for (const ph of arg('ph', 'down,look,claw,scream,up').split(',')) {
  if (saved++) { await ev(() => localStorage.clear()); await page.reload(); await ready(); await start(); }
  const a = await ev(([ph, seed]) => { SEED(seed); const G = __G, mo = G.monster, B = mo.brain; SET(0); for (let k = 0; k < 600; k++) { if (B.pd.den && B.pd.den.ph === ph && G.t - B.pd.den.at > 0.15) break; G.game.sim(1 / 30); } G.player.lockLook = false; G.player.lockMove = false; G.saves = true; localStorage.clear(); const at = [mo.pos.x, mo.pos.z, mo.body.k.den]; window.dispatchEvent(new Event('pagehide')); G.saves = false; return { at, ph: B.pd.den && B.pd.den.ph, kept: !!localStorage.getItem('headcount.run') }; }, [ph, seed0 * 100 + 60]);
  await page.reload(); await ready(); const r = await ev(() => { const G = __G, mo = G.monster, B = mo.brain, p = G.player; document.getElementById('contBtn').click(); G.game.sim(1 / 30); const at = [mo.pos.x, mo.pos.z, mo.body.k.den], ph = B.pd.den && B.pd.den.ph; let k = 0, den = 0, d = 0, wall = ''; for (; k < 30 * 25; k++) { G.game.sim(1 / 30); if (B.pd.den) den = k / 30; wall = wall || INWALL(); if (G.state !== 'play') return { bad: G.state }; } d = Math.hypot(mo.pos.x - 35.5, mo.pos.z - 29.5); return { at, ph, den: +den.toFixed(1), plan: B.plan, stand: +mo.body.k.den.toFixed(2), d: +d.toFixed(1), wall, me: p.pos.toArray().map((v) => +v.toFixed(1)) }; });
  must(a.kept && !r.bad && Math.hypot(a.at[0] - r.at[0], a.at[1] - r.at[1]) < 0.3 && r.stand < 0.05 && r.den < 14 && r.d > 4 && !r.wall, `closed while it is at "${ph}": ${JSON.stringify(a)} then ${JSON.stringify(r)}`);
}
console.log(fails ? `${fails} FAILED` : 'PASS'); await close();
