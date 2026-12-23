// A long, varied run of the thing hunting you, looking for the quirks a cleverer brain can bring: jumps (it must
// never move more than a step a frame), standing stuck pushing at something, flip-flopping between two plans,
// being seen too much, and how it spends its time. You wander three floors: walk, sprint, crouch, stop and look
// round, light on and off, and walk the stairs between them (doors, footsteps on the flights). The first half
// is before it hunts, the second after. Clyde is off.
// usage: npm run dev && CHROME_PATH=... node tools/monsterlong.mjs [minutes=8] [seed=1]
import { open } from './harness.mjs';
const mins = Number((process.argv.find((a) => a.startsWith('minutes=')) || 'minutes=8').slice(8));
const seed = Number((process.argv.find((a) => a.startsWith('seed=')) || 'seed=1').slice(5));
const { ev, close } = await open({ w: 640, h: 360 });
const r = await ev(([mins, seed, dbg]) => { window.__dbgLog = dbg;
  const G = __G, I = G.input, mo = G.monster, B = mo.brain;
  G.game.startHeadless(); G.tune = { ...G.tune, shy: false }; G.game.powerOn(); if (G.partner) G.partner.enable(false);
  G.director.insideT = 100; B.debugHear = /debug/.test(location.search + (window.__dbg || ''));
  let rnd = seed * 7919 + 1; const rand = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  const M = { frames: 0, jumps: 0, worst: [], plans: {}, flaps: 0, kills: 0, noticedEps: 0, noticedT: 0, visT: 0, near20: 0, headMax: 0 };
  let last = null, was = false, lastPlan = B.plan, hist = [];
  const frame = (keys) => {
    I.keys = keys; I.mdx = 0; I.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {};
    M.frames++;
    if (last && mo.state !== 'kill' && mo.pos.distanceTo(last) > 0.6) { M.jumps++; M.worst.push(`jump ${mo.pos.distanceTo(last).toFixed(1)} m to ${mo.pos.toArray().map((v) => v.toFixed(1)).join(',')} ${B.plan}/${mo.state} ${B.where}`); }
    last = (last || mo.pos.clone()).copy(mo.pos);
    M.plans[B.plan] = (M.plans[B.plan] || 0) + 1 / 30;
    if (B.plan !== lastPlan) { hist.push([G.t, lastPlan, B.plan]); hist = hist.filter((h) => G.t - h[0] < 4); if (hist.length >= 2 && hist[hist.length - 2][1] === B.plan && hist[hist.length - 2][2] === lastPlan) { M.flaps++; if (M.flaps <= 6) M.worst.push(`flap ${lastPlan} <-> ${B.plan} at ${G.t.toFixed(1)}: ${B.why}`); } lastPlan = B.plan; }
    const n = !!(mo._s && mo._s.noticed); if (n && !was) M.noticedEps++; if (n) M.noticedT += 1 / 30; was = n;
    if (mo.body.root.visible && mo._s && mo._s.glimpsed) M.visT += 1 / 30;
    if (mo.pos.distanceTo(G.player.pos) < 20) M.near20 += 1 / 30;
    M.headMax = Math.max(M.headMax, Math.abs(mo.body._yaw || 0));
    if (mo.state === 'kill' && !M._k) { M._k = true; M.kills++; }
    if (mo.state !== 'kill') M._k = false;
  };
  const floors = [0, -1, -2];
  // you on foot from floor to floor: out of the stair door, the flights, in at the other door
  const walkTo = (L1) => {
    const p = G.player, L0 = p.zone.level, f0 = G.world.floors.get(L0);
    const wps = __route({ level: L0, x: p.pos.x, z: p.pos.z }, { level: L1, x: 30, z: 12 });
    if (!wps) return false;
    for (const w of wps) {
      if (w.kind === 'floor' && p.zone && p.zone.kind === 'floor') {
        const g = G.world.floors.get(w.level).grid, pth = g.findPath(p.pos.x, p.pos.z, w.x, w.z, 20000) || [[w.x, w.z]];
        for (const [x, z] of pth) { let t = 0; while (t < 12 && G.state === 'play') { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.4) break; p.yaw = Math.atan2(-dx, -dz); const sd = G.world.stair.door(p.zone && p.zone.level); if (sd && !sd.isOpen && Math.hypot(sd.mid.x - p.pos.x, sd.mid.z - p.pos.z) < 1.5) sd.open(p.pos.x, p.pos.z, 1, false); frame({ KeyW: true }); t += 1 / 30; } }
      } else {
        let t = 0; while (t < 12 && G.state === 'play') { const dx = w.x - p.pos.x, dz = w.z - p.pos.z; if (Math.hypot(dx, dz) < 0.35) break; p.yaw = Math.atan2(-dx, -dz); const L = Math.round(p.pos.y / 4), sd = G.world.stair.door(L); if (sd && !sd.isOpen && Math.hypot(sd.mid.x - p.pos.x, sd.mid.z - p.pos.z) < 1.5) sd.open(p.pos.x, p.pos.z, 1, false); frame({ KeyW: true }); t += 1 / 30; }
      }
      if (G.state !== 'play') return false;
    }
    return p.zone && p.zone.kind === 'floor' && p.zone.level === L1;
  };
  const out = [];
  const total = mins * 60, t0 = G.t;
  let fi = 0;
  while (G.t - t0 < total) {
    const half = G.t - t0 > total / 2;
    G.director.canHunt = () => half;
    const L = floors[fi++ % floors.length];
    const f = G.world.floors.get(L), g = f.grid, Y = L * 4;
    if (!(fi > 1 && walkTo(L))) { const s = g.nearestWalkable(30, 12, 8); G.game.tp((s[0] + 0.5) * 0.2, Y, (s[1] + 0.5) * 0.2, 0, 0); M.tps = (M.tps || 0) + 1; }
    G.state = 'play'; G.ui.fadeBlack(0, 0);
    const until = G.t + Math.min(total / 6, total - (G.t - t0));
    while (G.t < until) {
      if (G.state !== 'play' || !G.player.zone || G.player.zone.kind !== 'floor' || G.player.zone.level !== L) { for (let k = 0; k < 120 && G.state !== 'play'; k++) frame({}); const s2 = g.nearestWalkable(4 + rand() * 40, 4 + rand() * 30, 8); G.game.tp((s2[0] + 0.5) * 0.2, Y, (s2[1] + 0.5) * 0.2, 0, 0); G.state = 'play'; G.ui.fadeBlack(0, 0); }
      let tx = null, tz; for (let k = 0; k < 40; k++) { const w = g.nearestWalkable(4 + rand() * 44, 2 + rand() * 44, 1); if (w) { tx = (w[0] + 0.5) * 0.2; tz = (w[1] + 0.5) * 0.2; if (g.findPath(G.player.pos.x, G.player.pos.z, tx, tz, 20000)) break; } tx = null; }
      if (tx == null) continue;
      const path = g.findPath(G.player.pos.x, G.player.pos.z, tx, tz, 20000); if (!path) continue;
      const mode = rand(); const keys = mode < 0.2 ? { KeyW: true, ShiftLeft: true } : mode < 0.35 ? { KeyW: true, ControlLeft: true } : { KeyW: true };
      G.flashlight.on = rand() < 0.5;
      for (const [x, z] of path) {
        let t = 0; while (t < 12 && G.state === 'play') { const p = G.player, dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.4) break; p.yaw = Math.atan2(-dx, -dz); frame(keys); t += 1 / 30; }
        if (G.state !== 'play') break;
      }
      const pause = rand() * 8; const y0 = G.player.yaw;
      for (let t = 0; t < pause && G.state === 'play'; t += 1 / 30) { G.player.yaw = y0 + Math.sin(t * 0.7) * 1.6; frame({}); }
    }
  }
  const sl = B.stuckLog || [];
  out.push(`you walked between floors by the stairs ${fi - 1 - (M.tps || 1) + 1} of ${fi - 1} times`);
  out.push(`${mins} min, seed ${seed}: jumps ${M.jumps}; stuck pushing ${sl.length} times; plan flip-flops ${M.flaps}; catches ${M.kills}; you noticed it ${M.noticedEps} times for ${M.noticedT.toFixed(0)} s; any of it in view ${M.visT.toFixed(0)} s; within 20 m of you ${(100 * M.near20 / (M.frames / 30)).toFixed(0)}% of the time; head turn max ${(M.headMax * 57.3).toFixed(0)} deg`);
  out.push('time in each plan (s): ' + Object.entries(M.plans).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '));
  out.push('glimpses on purpose: ' + B.log.filter((l) => /glimpse:/.test(l)).length + ' (in the last part of its log)');
  for (const w of M.worst.slice(0, 12)) out.push('  ' + w);
  for (const q of sl.slice(0, 10)) {
    out.push(`  stuck on ${q.level} at ${q.x.toFixed(1)},${q.z.toFixed(1)} t ${q.t.toFixed(0)}: ${q.why}`);
    if (window.__dbgLog) out.push(`      plan ${q.plan} to ${q.to} next ${q.next} state ${q.st} you ${q.dP} m pi ${q.pi}/${q.plen} step-vs-collide ${JSON.stringify(q.blk)}`, ...(q.recent || []).map((l) => '      ' + l));
  }
  return out;
}, [mins, seed, process.argv.includes("log")]);
r.forEach((x) => console.log(x));
await close();
