// It's right there round a door and you're crouched in front of it for a second or two; then you're up and off into the safe
// room. How soon does it know, how soon does it come, and how far does it follow?
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/nearmiss.mjs [dash=1.5] (seconds crouched first) [react=1] (or: up and off this long after it screams) [log]
import { open } from './harness.mjs';
const A = process.argv.slice(2), num = (k, d) => { const q = A.find((a) => a.startsWith(k + '=')); return q ? +q.split('=')[1] : d; };
const { ev, close } = await open({ w: 320, h: 180 });
const R = await ev(([DASH, LOG, REACT]) => {
  window.requestAnimationFrame = () => 0; const G = __G; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); G.partner.enable(false); G.tune = { ...(G.tune || {}), wakeAt: 0 };
  const mo = G.monster, B = mo.brain, p = G.player, f = G.world.floors.get(-1), D = f.doors.find((d) => Math.abs(d.mid.x - 38.4) < 0.3 && Math.abs(d.mid.z - 28.5) < 0.3), out = []; let ev = [];
  for (const n of ['mon:spot', 'mon:chase', 'mon:giveup', 'mon:search', 'mon:lost', 'mon:lunge']) G.on(n, () => ev.push([n.slice(4), G.t]));
  const one = (name, P, M, { th = null, light = true, off = 0, plan = 'patrol', crouch = true, wait = DASH } = {}) => {
    if (mo.state === 'kill' || mo.state === 'carry' || G.state !== 'play') G.game.sim(9);
    G.state = 'play'; p.lockMove = p.lockLook = false; p.camAnim = null; p.stamina = 1; p.exhausted = false; G.input.keys = {};
    if (th !== null) { D.lock = null; D.setAngle(th); D.isOpen = Math.abs(th) > 0.01; }
    G.game.tp(P[0], -4, P[1], Math.atan2(-(M[0] - P[0]), -(M[1] - P[1])), 0); G.input.keys = crouch ? { KeyC: true } : {}; p.crouching = crouch; G.flashlight.on = light; G.game.tp(P[0], -4, P[1], p.yaw, 0);
    mo.appear(-1, M[0], M[1], Math.atan2(P[0] - M[0], P[1] - M[1]) + off); B.where = 'floor'; B.enc = false; B.seen = 0; B.vis = B.seeP = false; B.lastSee = -99; B.k.belief = null; B.k.saw = null; B.k.dull = []; B.k.reliefT = 0; B.k.deafT = 0; B.rip = null; B.setPlan('patrol', 'test', { force: true, pause: 60 }); if (plan === 'fed') { B.fedUntil = G.t + 100; B.setPlan('fed', 'test', { force: true }); } B.lookAround = () => {}; G.noises.length = 0; B.lastNoiseT = G.t; ev = [];
    const t0 = G.t, r = { name, vis: 0, n: 0, know: null, d0: +Math.hypot(P[0] - M[0], P[1] - M[1]).toFixed(1) }, way = [[36.6, 29.6], [36.1, 29.6], [34.6, 29.6], [32.6, 31]]; let i = 0, tIn = null, close = 99, by = 0, tr = [], nx = 0;
    G.game.sim(30, () => { const t = G.t - t0, sp = ev.find((e) => e[0] === 'spot'); if (REACT >= 0) wait = sp ? sp[1] - t0 + REACT : 6; const dd = mo.pos.distanceTo(p.pos); r.n++;
      if (mo.state === 'kill') { r.end = `CAUGHT ${t.toFixed(1)}`; return false; }
      if (B.vis && t < wait) r.vis++; if (r.know === null && B.seeP) r.know = +t.toFixed(1);
      if (LOG && t > nx) { nx += 0.5; tr.push(`${t.toFixed(1)} ${B.plan}${B.pd.phase ? '/' + B.pd.phase : ''} ${dd.toFixed(1)}m ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)}${B.vis ? ' v' : ''} seen ${B.seen.toFixed(1)}`); }
      if (t >= wait) { const w = way[i]; if (w) { if (Math.hypot(w[0] - p.pos.x, w[1] - p.pos.z) < 0.25) i++; p.yaw = Math.atan2(-(w[0] - p.pos.x), -(w[1] - p.pos.z)); const low = i >= 1 && i <= 2 && p.pos.x < 37; p.crouching = low || p.pos.x > 35.2 && p.pos.x < 36.6; G.input.keys = p.crouching ? { KeyW: true, KeyC: true } : { KeyW: true, ShiftLeft: true }; } else G.input.keys = {}; }
      const ins = p.pos.x < 35.6; if (ins && tIn === null) { tIn = t; r.inAt = +t.toFixed(1); r.dIn = +dd.toFixed(1); }
      if (tIn !== null) { const q = Math.hypot(mo.pos.x - 36.2, mo.pos.z - 29.6); close = Math.min(close, q); if (q < 1.6) by += 1 / 30; if (B.plan === 'patrol' && t > tIn + 1 && r.gone === undefined) { r.gone = +(t - tIn).toFixed(1); } if (r.gone !== undefined && t - tIn > r.gone + 3) return false; } });
    r.vis = Math.round(100 * r.vis / Math.max(1, Math.round(wait * 30))); r.close = +close.toFixed(1); r.by = +by.toFixed(1); r.ev = ev.map(([n, t]) => `${n} ${(t - t0).toFixed(1)}`).join(', '); r.tr = tr; out.push(r); G.input.keys = {}; };
  const S = [38.5, 29.7], N = [38.6, 27.7];
  for (const th of [0, 0.35, -0.35, 0.8, -0.8, 1.5, -1.5]) for (const light of [true, false]) one(`door ${th}, light ${light ? 'on' : 'off'}`, S, N, { th, light });
  const O = [[39.4, 31.2], [41.2, 31.6]];
  for (const light of [true, false]) for (const off of [0, 1.0, 1.9]) one(`in the open, light ${light ? 'on' : 'off'}, its head ${Math.round(off * 57)} off`, O[0], O[1], { light, off });
  for (const light of [true, false]) one(`in the open, standing, light ${light ? 'on' : 'off'}`, O[0], O[1], { light, crouch: false });
  one('it has just had someone, in the open', O[0], O[1], { plan: 'fed' });
  for (const [d, light] of [[4.5, true], [4.5, false], [7, true], [7, false]]) one(`in the open ${d} m, light ${light ? 'on' : 'off'}`, O[0], [O[0][0] + d, 31.6], { light });
  return out;
}, [num('dash', 1.5), A.includes('log'), num('react', -1)]);
for (const r of R) { console.log(`${r.name} (${r.d0} m): in view ${r.vis}% of the crouch, sure at ${r.know}; ${r.ev}; ${r.end || `in at ${r.inAt} with it ${r.dIn} m off, nearest the opening ${r.close}, by it ${r.by} s, off ${r.gone} s after`}`); if (r.tr.length) console.log('     ' + r.tr.join(' | ')); }
await close();
