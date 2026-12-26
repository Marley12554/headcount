// Clyde stood still when he ought to be coming: long walks with him along, every pause of his written down with what he was
// deciding at the time. (The same seed is much the same walk, not exactly: a few of the game's own checks go by the clock.)
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/clydefreeze.mjs [seed=1] [mins=12] [show=8] [trace=<game second>] [detail] [json]
import { open } from './harness.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(([seed, mins, trace]) => {
  const G = __G, pa = G.partner, I = G.input; window.requestAnimationFrame = () => 0;
  let q = seed * 7919 + 1; const rnd = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd;
  G.game.startHeadless(); G.game.powerOn(); G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; pa.enable(true);
  // what he called on this frame, in order
  let calls = []; for (const k of ['idle', 'hold', 'pathTo', 'walkPath', 'steer', 'explore', 'accompany', 'think', 'doSeek', 'doCheck', 'doWait', 'doFollow', 'peekAhead']) { const f = pa[k].bind(pa); pa[k] = (...a) => { calls.push(k); const o = f(...a); if (k === 'peekAhead' && !o) calls.pop(); return o; }; }
  const E = [], said = []; let cur = null, frames = 0, follow = 0; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push(k); return s0(k, o); };
  const n1 = (v) => (v === undefined || v === null ? '-' : v.toFixed(1));
  const state = () => { const p = G.player; return `${G.t.toFixed(1)} ${pa.mode}/${pa.goalName} at ${n1(pa.pos.x)},${n1(pa.pos.y)},${n1(pa.pos.z)} yaw ${pa.yaw.toFixed(2)} sp ${pa.speed.toFixed(2)} | you ${n1(p.pos.x)},${n1(p.pos.y)},${n1(p.pos.z)} v ${p.speed.toFixed(1)} | ${calls.join('>')} | st ${pa.stand ? n1(pa.stand.x) + ',' + n1(pa.stand.z) + (pa.stand.stay ? ' stay' : '') + (pa.stand.why ? ' ' + pa.stand.why : '') : '-'} path ${pa.path ? pa.path.slice(pa.pi, pa.pi + 2).map((w) => w.map(n1).join(',')).join(' ') : '-'} edge ${pa.edgeAt ? n1(pa.edgeAt.x) + ',' + n1(pa.edgeAt.z) : '-'} u ${pa.u ? n1(pa.u.x) + ',' + n1(pa.u.z) + ' ' + pa.u.how + ' ' + (G.t - pa.u.t).toFixed(1) : '-'} find ${pa.find ? pa.find.t.toFixed(1) + (pa.find.at ? ' at ' + pa.find.look.toFixed(1) : '') : '-'} pause ${n1(pa.pauseT)} dw ${n1(pa.doorWaitT)} wait ${n1(Math.max(0, (pa.map.wait || 0) - G.t))} soon ${n1(Math.max(0, (pa.soonT || 0) - G.t))} replan ${n1(Math.max(0, (pa.replanT || 0) - G.t))} stuck ${n1(pa.stuckT)} back ${n1(pa.backT)} auto ${pa.auto} saw ${pa.saw} off ${n1(pa.offT)} uv ${pa.u ? n1(Math.hypot(pa.u.vx, pa.u.vz)) : "-"} lookT ${n1(pa.lookT)}`; };
  const step = (keys) => {
    I.keys = keys; I.mdx = 0; I.mdy = 0; calls = []; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {}; frames++;
    const p = G.player, dy = Math.abs(p.pos.y - pa.pos.y), d = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) + dy * 2, pv = Math.hypot(p.vel.x, p.vel.y);
    const free = pa.enabled !== false && !pa.dead && !(pa.mode === 'wait' && !pa.waitingForYou) && pa.mode !== 'hide' && pa.mode !== 'lead' && !(pa.reading && G.t - pa.reading < 0.2); if (free) follow++;
    const away = pv > 0.6 && p.speed > 0.6 && ((p.pos.x - pa.pos.x) * p.vel.x + (p.pos.z - pa.pos.z) * p.vel.y) > 0; let door = false;
    if (pa.zone && pa.zone.kind === 'floor') for (const q2 of pa.doors()) if (Math.hypot(q2.mid.x - pa.pos.x, q2.mid.z - pa.pos.z) < 0.9) { door = true; break; }
    // he ought to be moving: you're a way off, or going off, or he's in a doorway
    const looking = (pa.mode === 'check' || pa.mode === 'return') && !(away && d > 3); // (having a look round of his own while you're stopped is what he's doing, not a freeze)
    const why = !free || looking || pa.speed > 0.2 ? null : d > 5 ? 'far' : away && d > 3 ? 'leaving' : door ? 'doorway' : null;
    if (cur && !cur.C && G.t - cur.t0 > 1 && calls.includes('accompany')) { // the places near you he could stand, best first, and whether he has a way there
      const g = pa.kg, y = pa.you(), yv = Math.hypot(y.vel.x, y.vel.y), mv = yv > 0.6, ax = y.pos.x + (mv ? y.vel.x * 0.9 : 0), az = y.pos.z + (mv ? y.vel.y * 0.9 : 0), C = [{ x: pa.pos.x, z: pa.pos.z, own: 1 }]; pa.spBudget = 6;
      for (const r0 of [1.4, 2.1, 2.8, 3.6]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + r0, w = g.nearestWalkable(ax + Math.cos(a) * r0, az + Math.sin(a) * r0, 0.3); if (w) C.push({ x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 }); }
      for (const c of C) c.s6 = pa.standScore(c, g, ax, az, mv, pa.closeUntil > G.t, y, yv); pa.spBudget = 99; for (const c of C) c.s = pa.standScore(c, g, ax, az, mv, pa.closeUntil > G.t, y, yv); C.sort((a, b) => b.s - a.s);
      cur.C = `he weighed ${C.filter((c) => c.s6 > -50).length} of ${C.filter((c) => c.s > -50).length} good places; close ${pa.closeUntil > G.t} known ${pa.map.knows(pa.level, y.pos.x, y.pos.z)}; ` + C.filter((c) => c.s > -50).slice(0, 9).map((c) => `${c.own ? 'OWN ' : ''}${c.x.toFixed(1)},${c.z.toFixed(1)} ${c.s.toFixed(1)} ${pa.lineClear(g, pa.pos.x, pa.pos.z, c.x, c.z) ? 'line' : g.findPath(pa.pos.x, pa.pos.z, c.x, c.z, 12000, pa.avoidCost(c.x, c.z)) ? 'way' : 'NOWAY'}`).join(' | '); }
    if (why) { if (!cur) cur = { t0: G.t, why: {}, s: [], calls: {} }; cur.why[why] = (cur.why[why] || 0) + 1 / 30; const c = (pa.find ? 'find:' : '') + calls.join('>'); cur.calls[c] = (cur.calls[c] || 0) + 1 / 30; if (cur.s.length < 40 && (!cur.last || G.t - cur.last > 0.45)) { cur.last = G.t; cur.s.push(state()); } cur.t1 = G.t; }
    else if (cur) { cur.s.push('  ends: ' + state()); if (cur.t1 - cur.t0 > 0.7) E.push(cur); cur = null; }
    if (trace && G.t > trace - 3 && G.t < trace + 8 && frames % 5 === 0) T.push(state());
  };
  const T = [], floors = [...G.world.floors.keys()].filter((L) => L >= -1 && L <= 2).sort((a, b) => a - b);
  for (const L of floors) {
    const f = G.world.floors.get(L), g = f.grid, Y = L * 4; for (const d of f.doors) d.lock = null;
    const s = g.nearestWalkable(30, 12, 8); G.game.tp((s[0] + 0.5) * 0.2, Y, (s[1] + 0.5) * 0.2, 0, 0); pa.place(G.player.pos.x + 1.5, Y, G.player.pos.z + 0.5, 0); pa.setMode('follow'); pa.closeUntil = 0;
    const until = G.t + mins * 60 / floors.length;
    while (G.t < until) {
      let path = null; for (let k = 0; k < 40 && !path; k++) { const w = g.nearestWalkable(2 + rnd() * 46, -10 + rnd() * 56, 1); if (w) path = g.findPath(G.player.pos.x, G.player.pos.z, (w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 20000); } if (!path) { step({}); continue; }
      const m = rnd(), keys = m < 0.2 ? { KeyW: true, ShiftLeft: true } : m < 0.3 ? { KeyW: true, ControlLeft: true } : { KeyW: true };
      for (const [x, z] of path) for (let t = 0; t < 12; t += 1 / 30) { const p = G.player, dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.4) break; p.yaw = Math.atan2(-dx, -dz); if (p.zone && p.zone.kind === 'floor') for (const q2 of f.doors) if (!q2.isOpen && Math.hypot(q2.mid.x - p.pos.x, q2.mid.z - p.pos.z) < 1.3) q2.open(p.pos.x, p.pos.z, 1); step(keys); }
      const pause = rnd() * 9, y0 = G.player.yaw; for (let t = 0; t < pause; t += 1 / 30) { G.player.yaw = y0 + Math.sin(t * 0.7) * 1.4; step({}); }
      const o = rnd(); if (o < 0.12) { const h = pa.headPos(new G.THREE.Vector3()); G.game.aim(h.x, h.y, h.z); for (let t = 0; t < 3; t += 1 / 30) step({}); } else if (o < 0.3) pa.command('follow'); else if (o < 0.38) pa.command('free'); else if (o < 0.42) pa.command('lead');
    }
  }
  return { E, T, mins: frames / 1800, follow: follow / 1800, said: said.length };
}, [+arg('seed', 1), +arg('mins', 12), +arg('trace', 0)]);
const len = (e) => e.t1 - e.t0, top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
if (r.T.length) console.log(r.T.join('\n'));
r.E.sort((a, b) => len(b) - len(a));
const lost = (e) => /^find:|doWait/.test(top(e.calls)[0][0]), H = r.E.filter((e) => !lost(e)), Q = r.E.filter(lost); // (out of his sight and hearing, he stops to look about: that's him searching)
const over = (E, s) => E.filter((e) => len(e) > s).length, worst = (E) => (E.length ? len(E[0]).toFixed(1) : 0);
console.log(`seed ${arg('seed', 1)}: ${r.mins.toFixed(1)} min; still when he ought to be coming: over 1.5 s ${over(H, 1.5)}, over 2.5 s ${over(H, 2.5)}, longest ${worst(H)} s; stopped to look for you: over 1.5 s ${over(Q, 1.5)}, longest ${worst(Q)} s`);
for (const e of r.E.slice(0, +arg('show', 8))) if (len(e) > 1.5) { console.log(`EP ${len(e).toFixed(1)} s from ${e.t0.toFixed(1)}: ${top(e.why)[0][0]}; ${top(e.calls).slice(0, 2).map(([k, v]) => k + ' ' + v.toFixed(1)).join(' ; ')}`); if (e.C) console.log('     could stand: ' + e.C); if (process.argv.includes('detail')) for (const s of e.s) console.log('     ' + s); }
if (process.argv.includes('json')) console.log('JSON ' + JSON.stringify(r.E.map((e) => [+len(e).toFixed(2), top(e.why)[0][0], top(e.calls)[0][0]])));
const f = []; if (+worst(H) > +arg('max', 3.4)) f.push(`stood still ${worst(H)} s when he ought to have been coming`); if (over(H, 1.5) > r.mins / 7) f.push(`${over(H, 1.5)} pauses in ${r.mins.toFixed(0)} minutes`); // (it was one every 3 or 4 minutes)
console.log(f.length ? 'FAIL\n- ' + f.join('\n- ') : 'ok');
await close();
