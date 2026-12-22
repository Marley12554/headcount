// Do its hands and feet touch what they hold? For every planted hand or foot, each frame, how far the wrist or
// ankle is from the surface it is planted on (the ideal is the joint's own radius, so it touches), walking about
// on a floor, through a doorway, and up and down the stairs.
import { open } from './harness.mjs';
import fs from 'fs';
const { ev, close } = await open({ w: 640, h: 360 });
const src = fs.readFileSync(new URL('./monster.mjs', import.meta.url), 'utf8');
const pre = src.slice(src.indexOf('await ev(() => {'), src.indexOf('let bad = 0;'));
await eval(`(async () => { ${pre} })()`);
const DBG = !!process.env.FEETDBG;
const r = await ev((DBG) => { const process = { env: { FEETDBG: DBG } };
  const G = __G, P = __P, mo = G.monster, B = mo.brain, s = mo.body.s, V = () => new G.THREE.Vector3();
  G.director.insideT = 200; G.state = 'play';
  G.game.tp(5, 0, 5, 0, 0);
  const runs = [
    ['floor walk', () => { P.put(0, 14.3, 31, 'goto'); B.go({ where: 'floor', level: 0, x: 30, z: 31 }, { speed: 1.2 }); }, 10],
    ['floor run', () => { P.put(-1, 10, 10, 'goto'); B.go({ where: 'floor', level: -1, x: 40, z: 10 }, { speed: 4.9 }); }, 7],
    ['stairs up', () => { P.put(-2, 14, 20.7, 'goto'); G.world.stair.door(-2).open(16, 20.7, 3, true); G.world.stair.door(0).open(19, 20.7, 3, true); B.go({ where: 'floor', level: 0, x: 10, z: 20.7 }, { speed: 2 }); }, 16],
    ['stairs down', () => { P.put(0, 14, 20.7, 'goto'); B.go({ where: 'floor', level: -2, x: 10, z: 20.7 }, { speed: 2 }); }, 16],
  ];
  const out = [];
  for (const [name, start, secs] of runs) {
    start(); P.run(0.3);
    const gaps = [], deep = []; let clip = 0, frames = 0;
    for (let t = 0; t < secs; t += 1 / 30) {
      P.frame({}); frames++;
      if (!s.grid) continue;
      if (s.clipCount() > 0) { clip++; if (DBG && deep.length < 400 && clip % 5 === 1) deep.push(`clip t${t.toFixed(1)} ${B.where} ${mo.state} y${mo.pos.y.toFixed(2)} (${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)})`); }
      for (const L of s.limbs) {
        if (!L.plant || L.step || L.held) continue;
        const n = L.len.length, w = L.J[n], N = L.plant.n, er = L.r[L.r.length - 1];
        // from the joint, back along the surface's normal: where is the surface?
        const o = V().copy(w).addScaledVector(N, 0.5), h = s.ray(s.grid, s.fy, o.x, o.y, o.z, -N.x, -N.y, -N.z, 1.5);
        if (!h) continue;
        const gap = h.t - 0.5 - er; // + : in the air, - : sunk in
        gaps.push(gap);
        if (gap > 0.03 && deep.length < 400) deep.push((L.J[0].distanceTo(L.plant.p) / L.reach).toFixed(2) + (L.via ? 'v' : '') + L.name[0]);
      }
    }
    gaps.sort((a, b) => a - b);
    const q = (f) => gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(f * gaps.length))] : NaN;
    const air = gaps.filter((g) => g > 0.03).length / (gaps.length || 1);
    out.push(`${name}: ${gaps.length} planted samples; gap median ${(q(0.5) * 39.37).toFixed(1)} in, 90% ${(q(0.9) * 39.37).toFixed(1)} in, worst ${(q(0.999) * 39.37).toFixed(1)} in; more than an inch off: ${(air * 100).toFixed(0)}%; frames with a limb in a wall ${clip} of ${frames}; sunk worst ${(q(0) * 39.37).toFixed(1)} in; ended on ${mo.level} at ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)}` + (process.env.FEETDBG ? ' | ' + deep.slice(0, 40).join(' ') : ''));
  }
  return out.join('\n');
}, DBG);
console.log(r); await close();
