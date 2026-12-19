// director soak: a simulated player wanders and loots on a floor; log every encounter. no rendering.
import { open } from './harness.mjs';
const { page, ev, close, errs } = await open({ w: 320, h: 180 });
const LEVELS = (process.argv[2] || '3,7,10').split(',').map(Number);
const MIN = +(process.argv[3] || 8);
await ev(() => {
  const G = __G, g = G.game; g.startHeadless(); g.powerOn(); G.flashlight.toggle(true);
  G.log = []; const m = G.monster, ss = m.setState.bind(m);
  m.setState = (s, enc) => { G.log.push([+G.t.toFixed(1), s, enc && enc.kind, m.level, +Math.hypot(m.pos.x - G.player.pos.x, m.pos.z - G.player.pos.z).toFixed(1)]); ss(s, enc); };
  // wander: walk to random walkable points; at each, stand and look around for a while
  G.wander = { L: null, path: null, pi: 0, pause: 0, look: 0 };
  G.wanderStep = (dt) => {
    const w = G.wander, p = G.player;
    if (G.state !== 'play') return;
    const L = w.L, f = G.world.floors.get(L), gr = f.grid;
    if (!p.zone || p.zone.kind !== 'floor' || p.zone.level !== L) { const c = gr.nearestWalkable(24, 9, 6); G.game.tp((c[0] + .5) * .2, f.y, (c[1] + .5) * .2, 0); w.path = null; return; }
    if (w.pause > 0) { w.pause -= dt; w.look -= dt; if (w.look <= 0) { w.look = 0.8 + Math.random() * 2; w.yawT = Math.random() * 6.28; } p.yaw += Math.atan2(Math.sin(w.yawT - p.yaw), Math.cos(w.yawT - p.yaw)) * Math.min(1, dt * 3); p.pitch = -0.15; return; }
    if (!w.path || w.pi >= w.path.length) {
      for (let k = 0; k < 30 && !w.path; k++) { const x = 1 + Math.random() * 46, z = 1 + Math.random() * 34; if (gr.navOk(Math.floor(x * 5), Math.floor(z * 5))) w.path = gr.findPath(p.pos.x, p.pos.z, x, z, 30000); }
      w.pi = 1;
      if (!w.path) return;
    }
    const t = w.path[w.pi]; if (!t) { w.path = null; w.pause = 3 + Math.random() * 6; return; }
    const dx = t[0] - p.pos.x, dz = t[1] - p.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { w.pi++; if (w.pi >= w.path.length) { w.path = null; w.pause = 3 + Math.random() * 6; } return; }
    const st = Math.min(d, 1.9 * dt);
    const ny = Math.atan2(-dx, -dz); p.yaw += Math.atan2(Math.sin(ny - p.yaw), Math.cos(ny - p.yaw)) * Math.min(1, dt * 5); p.pitch = 0;
    p.pos.x += dx / d * st; p.pos.z += dz / d * st;
  };
});
for (const L of LEVELS) {
  await ev((L) => { const G = __G; G.wander.L = L; G.wander.path = null; G.monster.vanish(); G.director.visited.add(L); }, L);
  const t0 = await ev(() => __G.t);
  for (let chunk = 0; chunk < MIN * 2; chunk++) {
    await ev(() => __G.game.sim(30, (dt) => __G.wanderStep(dt)));
  }
  const res = await ev((t0) => { const G = __G; const l = G.log.filter((e) => e[0] >= t0); G.logShown = G.log.length; return { deaths: G.deaths, phase: G.director.phase, bold: +G.director.boldness.toFixed(2), log: l }; }, t0);
  console.log(`== L${L} ${MIN} min: phase ${res.phase} bold ${res.bold} deaths ${res.deaths}`);
  const counts = {};
  for (const e of res.log) counts[e[1] + (e[2] && e[2] !== e[1] ? ':' + e[2] : '')] = (counts[e[1] + (e[2] && e[2] !== e[1] ? ':' + e[2] : '')] || 0) + 1;
  console.log(JSON.stringify(counts));
  console.log(res.log.map((e) => e.join(' ')).join(' | '));
}
await close();
