// collision map around a point: node tools/gridmap.mjs L x0 x1 z0 z1   (# blocked cell, . free spot for the player, blank: too tight)
import { open } from './harness.mjs';
const [L, x0, x1, z0, z1] = process.argv.slice(2).map(Number);
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(([L, x0, x1, z0, z1]) => {
  const G = __G; G.game.startHeadless(); G.game.powerOn();
  const g = G.world.floors.get(L).grid, Z = G.world.zones.get(L), out = [`L${L} x ${x0}..${x1} z ${z0}..${z1}, 0.1 m per char`];
  for (let z = z0 + 0.05; z < z1; z += 0.1) {
    let s = z.toFixed(2).padStart(6) + ' ';
    for (let x = x0 + 0.05; x < x1; x += 0.1) {
      const [nx, nz] = Z.collide(x, z, 0.3);
      s += g.blockedAt(Math.floor(x * 5), Math.floor(z * 5)) ? '#' : (Math.abs(nx - x) + Math.abs(nz - z) < 1e-4 ? '.' : ' ');
    }
    out.push(s);
  }
  return out;
}, [L, x0, x1, z0, z1]);
console.log(r.join('\n'));
await close();
