// walking into the monster is never safe: in every state it can be in, a player who walks into it is caught.
// usage: npm run dev && CHROME_PATH=... node tools/montouch.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const res = await ev(() => {
  const G = __G, out = [];
  G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  for (const st of ['stand', 'peek', 'creep', 'search', 'leave', 'watchgone']) {
    G.game.respawn && null;
    G.state = 'play'; G.player.lockMove = false; G.player.lockLook = false; G.player.camAnim = null;
    G.game.tp(16.4, 12, 20.5, Math.PI / 2, 0); G.game.sim(0.2);
    const p = G.player, m = G.monster, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const x = p.pos.x + fx * 1.6, z = p.pos.z + fz * 1.6;
    m.appear(3, x, z, Math.atan2(p.pos.x - x, p.pos.z - z));
    m.setState(st, { kind: st, noticedT: 0, reaction: { kind: 'stare', t: 0, watched: -1e9, away: -1e9, dur: 1e9 }, unseenT: 0, holdT: 1e9, gasped: true, lookT: 0, walk: 0, backing: false, target: true, maxT: 1e9, closeT: 0 });
    m.lastKnown = p.pos.clone();
    G.input.keys = { KeyW: true };
    let caught = false;
    for (let i = 0; i < 90 && !caught; i++) { G.game.sim(1 / 30, null, 1 / 30); if (m.state === 'kill' || G.state === 'cut') caught = true; }
    G.input.keys = {};
    out.push(st + ': ' + (caught ? 'caught' : 'NOT caught (d ' + Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z).toFixed(2) + ')'));
    m.vanish(); G.state = 'play';
  }
  return out;
});
console.log(res.join('\n'));
const bad = res.filter((l) => l.includes('NOT'));
console.log(bad.length ? 'FAIL' : 'ok');
await close();
process.exit(bad.length ? 1 : 0);
