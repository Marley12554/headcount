// It saw you get into a hiding place: from everywhere near it, does it get there and open it? (It must: seen going in is never safe.)
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/riphide.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
console.log(await ev(() => { const G = __G, mo = G.monster, B = mo.brain, H = G.hiding, o = []; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); G.partner.enable(false); G.tune = { ...(G.tune || {}), wakeAt: 0 };
  for (const s of H.spots) { const st = B.ripFrom(s), g = G.world.floors.get(s.level).grid; let worst = 0, n = 0, where = '';
    for (let k = 0; k < 12; k++) { const a = k * 0.524, r = k % 3 + 1.5, w = g.nearestWalkable(st.x + Math.cos(a) * r, st.z + Math.sin(a) * r, 1.2); if (!w) continue; const x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2; if (!g.findPath(x, z, st.x, st.z, 4000)) continue; n++;
      if (H.state !== 'out') H.release(); G.state = 'play'; G.player.lockMove = false; G.player.camAnim = null; if (s.broken && s.mend) s.mend(); s.broken = false; s.tearing = 0; mo.setState('patrol', null); mo.active = false; G.game.tp(s.front.x, s.level * 4, s.front.z, s.yaw, 0); H.enter(s); G.game.sim(1.2); if (H.state !== 'in') continue; mo.appear(s.level, x, z, a); B.where = 'floor'; B.enc = false; B.k.belief = null; B.k.saw = null; B.rip = null; B.setPlan('patrol', 't', { force: true, pause: 60 }); B.sawIn(s); const t0 = G.t; let t = null;
      for (let i = 0; i < 600; i++) { G.game.sim(1 / 30, () => {}); if (mo.state === 'kill' || B.rip) { t = G.t - t0; break; } } if (t === null) { worst = 99; where += ` from ${x.toFixed(1)},${z.toFixed(1)} now ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} rip at ${st.x.toFixed(2)},${st.z.toFixed(2)} plan ${B.plan}`; } else worst = Math.max(worst, t); G.game.sim(6); }
    if (worst > 8) o.push(`${s.id} level ${s.level}: ${n} starts, ${worst === 99 ? 'NEVER' : worst.toFixed(1)}${where.slice(0, 300)}`); }
  if (o.some((q) => q.includes('NEVER'))) o.push('FAIL');
  return o.join('\n') || 'every place opened from everywhere near it'; }));
await close(); process.exit(0);
