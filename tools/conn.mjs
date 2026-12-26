// flood-fill every place the player can stand from the stair / elevator / street start, with every door
// swung open, and record which interactables have a reachable spot in front of them.
// run from a build dir: node tools/conn.mjs [out.json]   (out.json: everything it found, for comparing two builds)
// Fails if something you can use has nowhere to stand in front of it, other than what the game itself keeps from you.
import { open } from './harness.mjs';
import fs from 'fs';
const { ev, close } = await open({ w: 320, h: 180 });
const res = await ev(() => {
  const G = __G, W = G.world; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  if (G.monster && G.monster.setState) { try { G.monster.setState('gone'); } catch (e) {} }
  const S = 0.1, R = 0.3, out = {};
  // swing every door wide open
  for (const [L, f] of W.floors) for (const d of f.doors || []) { d.lock = null; const t = d.angleAway(1); d.theta = d.target = t; d.updateTip && d.updateTip(); }
  for (const [L, d] of W.stair.doors) { d.lock = null; const t = d.angleAway(1); d.theta = d.target = t; d.updateTip && d.updateTip(); }
  const run = (name, collide, x0, x1, z0, z1, seeds, items, g) => {
    // (not from the other side of a wall: the game doesn't let you either. Things hung on a wall are allowed their own)
    const through = (P, x, z) => { if (!g) return false; const l = Math.hypot(P.x - x, P.z - z); for (let t = 0; t < l - 0.35; t += 0.05) { const px = x + (P.x - x) * t / l, pz = z + (P.z - z) * t / l; if (g.ch(Math.floor(px), Math.floor(pz)) === '#' && (() => { const c = g.collide(px, pz, 0.02); return Math.abs(c[0] - px) + Math.abs(c[1] - pz) > 2e-3; })()) return true; } return false; };
    const nx = Math.round((x1 - x0) / S), nz = Math.round((z1 - z0) / S);
    const free = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S;
      const c = collide(x, z); free[j * nx + i] = Math.abs(c[0] - x) + Math.abs(c[1] - z) < 2e-3 ? 1 : 0;
    }
    const seen = new Uint8Array(nx * nz), q = [];
    const used = [];
    for (const [sx, sz] of seeds) {
      const i = Math.floor((sx - x0) / S), j = Math.floor((sz - z0) / S);
      // nearest free point within 0.6 m
      let best = -1, bd = 1e9;
      for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; if (free[b * nx + a] && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = b * nx + a; } }
      if (best >= 0 && !seen[best]) { seen[best] = 1; q.push(best); used.push([sx, sz]); }
    }
    while (q.length) {
      const k = q.pop(), i = k % nx, j = (k - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const kk = b * nx + a; if (!free[kk] || seen[kk]) continue; seen[kk] = 1; q.push(kk);
      }
    }
    // reachable cells as 0.5 m buckets
    const buckets = {};
    let n = 0;
    for (let k = 0; k < seen.length; k++) if (seen[k]) { n++; const i = k % nx, j = (k - i) / nx; const key = Math.floor((x0 + i * S) * 2) / 2 + ',' + Math.floor((z0 + j * S) * 2) / 2; buckets[key] = (buckets[key] || 0) + 1; }
    const its = {};
    for (const it of items) {
      const P = typeof it.pos === 'function' ? it.pos() : it.pos;
      let ok = false;
      for (const r of [0.5, 0.7, 0.95, 1.2, 1.45]) { for (let k = 0; k < 32 && !ok; k++) { const a = k / 32 * 6.283, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; const i = Math.floor((x - x0) / S), j = Math.floor((z - z0) / S); if (i < 0 || j < 0 || i >= nx || j >= nz) continue; if (seen[j * nx + i] && !through(P, x, z)) ok = true; } if (ok) break; }
      its[(it.label || it.name || 'item') + '@' + P.x.toFixed(1) + ',' + P.y.toFixed(1) + ',' + P.z.toFixed(1)] = ok;
    }
    out[name] = { n, seeds: used, buckets, its };
  };
  for (const [L, f] of W.floors) {
    const items = G.interact.items.filter((it) => it.level === L && !it.anyLevel);
    run('L' + L, (x, z) => f.grid.collide(x, z, R), f.grid.X0, f.grid.X1, f.grid.Z0, f.grid.Z1, [[17.8, 20.5], [17.8, 19.5], [24.5, 12.9], [24.5, 18.1], [22.9, 15.5], [26.9, 15.5], ...(L === -1 ? [[32.4, 34]] : [])], items, f.grid); // (and in the basement's safe room, which you duck into: tools/start.mjs)
  }
  const ez = W.ext.zone;
  run('ext', (x, z) => ez.collide(x, z, R, 0), -40, 90, -40, 60, [[G.player.pos.x, G.player.pos.z], [24, -22], [24, -8]], G.interact.items.filter((it) => (it.level === 0 || it.level === undefined) && !it.anyLevel && (() => { const P = typeof it.pos === 'function' ? it.pos() : it.pos; const g0 = W.floors.get(0).grid; if (g0.in(Math.floor(P.x), Math.floor(P.z)) && g0.ch(Math.floor(P.x), Math.floor(P.z)) !== ' ') return false; /* the lobby's back wing is indoors */ return P.x < 0.4 || P.x > 47.6 || P.z < 0.4 || P.z > 35.6; })()));
  return out;
});
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(res));
// shut away until you open them: what's in the closed-in rooms on the people floor
const SHUT = { L1: 3 }; let bad = 0;
for (const k in res) console.log(k, res[k].n, 'seeds', res[k].seeds.length, 'items', Object.values(res[k].its).filter(Boolean).length + '/' + Object.keys(res[k].its).length);
for (const k in res) { const no = Object.entries(res[k].its).filter(([, ok]) => !ok).map(([n]) => n); if (no.length !== (SHUT[k] || 0)) { bad++; console.log('FAIL', k, 'cannot be reached:', no.join(' ') || 'nothing', '(expected ' + (SHUT[k] || 0) + ')'); } }
await close();
console.log(bad ? 'FAIL' : 'ok');
process.exit(bad ? 1 : 0);
