// You get through a stair door and shut it with the thing close behind: does being able to see through the window make
// it harder to shake? You stand in view of the glass, crouch behind the door, step aside, or do either while it doesn't know you're there.
// Prints how often it catches you in 25 s and how soon.  node tools/doorchase.mjs [runs]
import { open } from './harness.mjs';
import fs from 'fs';
const runs = +(process.argv[2] || 4);
const { ev, close } = await open({ w: 320, h: 180 });
const src = fs.readFileSync(new URL('./monster.mjs', import.meta.url), 'utf8');
await eval(`(async () => { ${src.slice(src.indexOf('await ev(() => {'), src.indexOf('let bad = 0;'))} })()`);
const r = await ev((runs) => {
  const G = __G, P = __P, mo = G.monster, B = mo.brain, out = {};
  G.director.insideT = 200; G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0); G.checkpoint = { L: -1, x: 32.4, y: -4, z: 34, yaw: 0 };
  const how = { 'in the window': [19.9, 20.4, 0], 'crouched behind the door': [19.15, 20.4, 1], 'stepped aside': [19.1, 18.9, 0], 'in the window, not hunted': [19.9, 20.4, 0], 'crouched, not hunted': [19.15, 20.4, 1] };
  for (const [name, [x, z, low]] of Object.entries(how)) { const o = out[name] = { n: 0, caught: 0, times: [] };
    for (const L of [-1, 0]) for (let k = 0; k < runs; k++) {
      const f = G.world.floors.get(L), g = f.grid, d = G.world.stair.door(L); d.setAngle(0);
      const w = g.nearestWalkable(12.2 + (k % 3) * 1.4, 20.4 + (k % 2) * 0.6, 0.4); if (!w) { o.missed = (o.missed || 0) + 1; continue; } const mx = (w[0] + 0.5) * 0.2, mz = (w[1] + 0.5) * 0.2;
      P.place(x, L * 4, z, Math.PI / 2); const cold = /not hunted/.test(name); P.put(L, mx, mz, cold ? 'roam' : 'hunt'); G.flashlight.on = !low; mo.yaw = Math.PI / 2;
      B.k.dodges = 0; B.k.stares = 0;
      if (!cold) { B.believe({ who: 'player', where: 'floor', level: L, x: 17.6, y: L * 4, z: 20.6, kind: 'seen', vx: 1, vz: 0 }); B.setPlan('hunt', 'test', { force: true }); }
      let t = 0; for (; t < 25; t += 1 / 30) { P.frame(low ? { KeyC: true } : {}); if (mo.state === 'kill') break; }
      o.n++; if (mo.state === 'kill') { o.caught++; o.times.push(+t.toFixed(1)); }
      P.run(12, {}, () => G.state === 'play' && mo.state !== 'kill' && mo.state !== 'carry');
    } }
  return out;
}, runs);
for (const [k, o] of Object.entries(r)) console.log(`  ${k}: caught ${o.caught} of ${o.n}${o.missed ? `, FAIL: ${o.missed} not run` : ''}, after ${o.times.sort((a, b) => a - b).join(' ') || '-'} s`);
await close();
