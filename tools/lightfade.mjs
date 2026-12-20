// lights hold steady with distance: walking toward a fixture, the light it casts grows smoothly with where
// you stand, never switching on in a step (the light pool used to fade a fixture's light in over half a
// second the moment it made the cut, which looked like a motion sensor). Walks up to the side door's bulb
// outside and to a floor's stair-door exit sign, half a metre at a time, and fails on any jump bigger than
// a quarter of the light's full strength.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; if (G.monster) { G.monster.active = false; G.monster.update = () => {}; } });
let bad = 0;
for (const run of [
  { name: 'side door bulb (outside)', fx: [48.3, 8.5], from: [56, -0.15, -22], to: [49.5, -0.15, 7.5], yaw: Math.PI / 2 },
  { name: 'floor 4 stair-door exit sign, power off', level: 3, power: false, fx: [18.1, 20.5], from: [3, 12, 20.5], to: [16.5, 12, 20.5], yaw: -Math.PI / 2 },
  { name: 'floor 4 stair-door exit sign, power on', level: 3, power: true, fx: [18.1, 20.5], from: [3, 12, 20.5], to: [16.5, 12, 20.5], yaw: -Math.PI / 2 },
]) {
  const r = await ev((run) => {
    const G = __G, pool = G.lights;
    if (run.power && !G.flag('power')) G.game.powerOn();
    const all = pool.fixtures.concat(G.world.ext ? G.world.ext.fixtures : []);
    const fx = all.filter((f) => f.pos && Math.hypot(f.pos.x - run.fx[0], f.pos.z - run.fx[1]) < 0.6 && (run.level === undefined || Math.abs(f.pos.y - (run.level * 4 + 2.2)) < 1.2))[0];
    if (!fx) return { err: 'fixture not found' };
    fx.flicker = 'steady';
    const out = [];
    const n = Math.round(Math.hypot(run.to[0] - run.from[0], run.to[2] - run.from[2]) / 0.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = run.from[0] + (run.to[0] - run.from[0]) * t, z = run.from[2] + (run.to[2] - run.from[2]) * t;
      G.game.tp(x, run.from[1], z, run.yaw, 0); G.game.sim(0.2);
      for (let k = 0; k < 30; k++) pool.update(1 / 30, G.cam.position, (f) => G.world.fixtureVisible(f));
      const L = pool.lights.find((l) => l.fx === fx);
      out.push([+Math.hypot(x - fx.pos.x, z - fx.pos.z).toFixed(1), L ? +(L.l.intensity / fx.intensity).toFixed(3) : 0]);
    }
    return { out };
  }, run);
  if (r.err) { console.log(run.name, r.err); bad++; continue; }
  let jump = 0; for (let i = 1; i < r.out.length; i++) jump = Math.max(jump, Math.abs(r.out[i][1] - r.out[i - 1][1]));
  console.log(`${run.name}: strength by distance ${r.out.filter((_, i) => i % 3 === 0).map(([d, v]) => d + 'm ' + v).join(', ')}; biggest step ${jump.toFixed(2)}`);
  if (jump > 0.25) { bad++; console.log('  FAIL: the light switches on in a step'); }
}
console.log(bad ? 'FAIL' : 'ok');
await close();
process.exit(bad ? 1 : 0);
