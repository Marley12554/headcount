// Ground audit, two checks on every level and outside:
// A. floor under your feet: everywhere the player can stand, the visible floor right below them must
//    be at the height the game puts their feet (no holes, no gaps, no floor drawn above or below you)
// B. hovering: anything with a bottom face sitting a little above whatever is under it (decals,
//    boxes, paint, papers lifted off the surface they're meant to lie on)
// usage: node tools/ground.mjs [levels...]   (default: all built floors + stair + ext)
import { open } from './harness.mjs';
const want = process.argv.slice(2);
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => { __G.game.startHeadless(); __G.game.powerOn(); });
const zones = want.length ? want : await ev(() => [...__G.world.floors.keys()].map(String).concat(['stair', 'ext']));
let total = 0;
for (const zname of zones) {
  const t0 = Date.now();
  const res = await ev((zname) => {
    const G = __G, W = G.world, R = 0.3, B = 0.5;
    const doorRoots = new Set();
    for (const f of W.floors.values()) for (const d of f.doors || []) doorRoots.add(d.root);
    for (const d of W.stair.doors.values()) doorRoots.add(d.root);
    let groups = [], spots = [], groundAt;
    if (zname === 'stair') {
      groups = [W.stair.group];
      groundAt = null; // the flights are stepped, the walk height is a ramp: check B only
    } else if (zname === 'ext') {
      const E = W.ext, Z = E.zone;
      groups = [E.group];
      groundAt = (x, z) => E.ground(x, z);
      for (let x = E.bounds.x0 + 0.05; x < E.bounds.x1; x += 0.2) for (let z = E.bounds.z0 + 0.05; z < E.bounds.z1; z += 0.2) {
        const [nx, nz] = Z.collide(x, z, R);
        if (E.inClearing(x, z) && Math.abs(nx - x) + Math.abs(nz - z) < 1e-4 && !(Z.stuck && Z.stuck()) && W.zoneFor({ x, y: E.ground(x, z) + 0.1, z }, null) === Z) spots.push([x, z, E.ground(x, z)]);
      }
    } else {
      const L = +zname, f = W.floors.get(L), Z = W.zones.get(L), g = f.grid;
      groups = [f.group];
      groundAt = (x, z) => Z.ground(x, z);
      for (let x = g.X0 + 0.1; x < g.X1; x += 0.2) for (let z = g.Z0 + 0.1; z < g.Z1; z += 0.2) {
        const [nx, nz] = Z.collide(x, z, R);
        // only where the game actually puts you in this floor's zone (not the stairwell, and not the
        // elevator shaft, which is the car's zone when the car is here and behind shut doors when not)
        if (!(x > 22.4 && x < 26.6 && z > 13.5 && z < 17.5) && Math.abs(nx - x) + Math.abs(nz - z) < 1e-4 && !(Z.stuck && Z.stuck()) && W.zoneFor({ x, y: Z.ground(x, z) + 0.1, z }, null) === Z) spots.push([x, z, Z.ground(x, z)]);
      }
    }
    // ---- triangles into a 0.5 m XZ hash
    const T = []; // [ax,ay,az,bx,by,bz,cx,cy,cz, ny, dbl, tag]
    const tf = (e, x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    const addMesh = (o, e, tag, dbl) => {
      const geo = o.geometry; if (!geo || !geo.attributes.position) return;
      const pos = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pos.count;
      for (let t = 0; t < n; t += 3) {
        const v = [0, 1, 2].map((k) => { const i = idx ? idx.getX(t + k) : t + k; return tf(e, pos.getX(i), pos.getY(i), pos.getZ(i)); });
        const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-9) continue;
        T.push([v, ny / nl, dbl, tag]);
      }
    };
    for (const root of groups) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!(o.isMesh || o.isInstancedMesh)) return;
        for (let p = o; p; p = p.parent) if (doorRoots.has(p)) return;
        // the woods (thousands of leaf cards over each other) have their own check: audit.mjs outdoor
        if (o.name && o.name.startsWith('forest:') && o.name !== 'forest:floor') return;
        const mat = Array.isArray(o.material) ? o.material[0] : o.material;
        if (mat && mat.visible === false) return;
        const tag = ((mat && mat.name) || (mat && mat.type) || '?') + (mat && mat.transparent ? ' (transparent)' : '');
        const dbl = !!(mat && mat.side === 2);
        if (o.isInstancedMesh) {
          const im = new Float64Array(16), mw = o.matrixWorld.elements;
          for (let i = 0; i < o.count; i++) {
            const e = o.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
            for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { let s = 0; for (let k = 0; k < 4; k++) s += mw[k * 4 + r] * e[c * 4 + k]; im[c * 4 + r] = s; }
            addMesh(o, im, tag, dbl);
          }
        } else addMesh(o, o.matrixWorld.elements, tag, dbl);
      });
    }
    const hash = new Map();
    T.forEach((t, i) => {
      const v = t[0];
      const x0 = Math.floor(Math.min(v[0][0], v[1][0], v[2][0]) / B), x1 = Math.floor(Math.max(v[0][0], v[1][0], v[2][0]) / B);
      const z0 = Math.floor(Math.min(v[0][2], v[1][2], v[2][2]) / B), z1 = Math.floor(Math.max(v[0][2], v[1][2], v[2][2]) / B);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 40000) return; // giant ground planes: hashed below as a few big cells
      for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a + ',' + b; (hash.get(k) || hash.set(k, []).get(k)).push(i); }
    });
    const big = T.map((t, i) => i).filter((i) => { const v = T[i][0]; return (Math.floor(Math.max(v[0][0], v[1][0], v[2][0]) / B) - Math.floor(Math.min(v[0][0], v[1][0], v[2][0]) / B) + 1) * (Math.floor(Math.max(v[0][2], v[1][2], v[2][2]) / B) - Math.floor(Math.min(v[0][2], v[1][2], v[2][2]) / B) + 1) > 40000; });
    // every surface a vertical line at (x,z) passes through: [y, ny, dbl, tag]
    const column = (x, z) => {
      const out = [], list = (hash.get(Math.floor(x / B) + ',' + Math.floor(z / B)) || []).concat(big);
      for (const i of list) {
        const [v, ny, dbl, tag] = T[i];
        const d = (v[1][2] - v[2][2]) * (v[0][0] - v[2][0]) + (v[2][0] - v[1][0]) * (v[0][2] - v[2][2]);
        if (Math.abs(d) < 1e-12) continue; // vertical face
        const l1 = ((v[1][2] - v[2][2]) * (x - v[2][0]) + (v[2][0] - v[1][0]) * (z - v[2][2])) / d;
        const l2 = ((v[2][2] - v[0][2]) * (x - v[2][0]) + (v[0][0] - v[2][0]) * (z - v[2][2])) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        out.push([l1 * v[0][1] + l2 * v[1][1] + l3 * v[2][1], ny, dbl, tag, i]);
      }
      return out;
    };
    const report = new Map();
    const flag = (kind, tag, x, y, z, info) => {
      const k = kind + ' | ' + tag; let e = report.get(k); if (!e) report.set(k, e = { n: 0, ex: [] });
      e.n++;
      if (e.ex.length < 6 && !e.ex.some((p) => Math.hypot(p[0] - x, p[2] - z) < 1.5)) e.ex.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), info]);
    };
    // ---- A. floor under the feet
    let nA = 0;
    if (groundAt) for (const [x, z, gy] of spots) {
      nA++;
      // highest surface you'd see looking straight down from knee height
      let top = null;
      for (const h of column(x, z)) if ((h[1] > 0.3 || h[2]) && h[0] < gy + 0.5 && h[0] > gy - 1.5 && (!top || h[0] > top[0])) top = h;
      if (!top) flag('HOLE (no floor under you)', '-', x, gy, z, 'ground ' + gy.toFixed(2));
      else if (Math.abs(top[0] - gy) > 0.06) flag(top[0] > gy ? 'FEET SUNK (floor drawn above feet)' : 'FLOATING (feet above floor)', top[3], x, top[0], z, 'feet ' + gy.toFixed(2));
    }
    // ---- B. hovering bottoms
    let nB = 0;
    for (let i = 0; i < T.length; i++) {
      const [v, ny, dbl, tag] = T[i];
      if (!(ny < -0.7 || (dbl && Math.abs(ny) > 0.7))) continue;
      // sample the face at its centroid and three points pulled in toward it
      const c = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
      const pts = [c, ...v.map((p) => p.map((q, a) => c[a] + (q - c[a]) * 0.7))];
      let hover = 0, minGap = 1e9, under = null;
      for (const p of pts) {
        let best = null, embedded = false;
        for (const h of column(p[0], p[2])) {
          if (h[4] === i) continue;
          if (!(h[1] > 0.3 || h[2])) continue;
          if (h[0] <= p[1] + 1e-4 && (!best || h[0] > best[0])) best = h;
          // stuck a little way into something else (twigs in soil, a leg in a carpet): not hovering
          if (h[0] > p[1] && h[0] < p[1] + 0.1 && h[3] !== tag) embedded = true;
        }
        const gap = best ? p[1] - best[0] : 1e9;
        if (!embedded && gap > 0.008 && gap < 0.3) { hover++; if (gap < minGap) { minGap = gap; under = best; } }
      }
      nB++;
      if (hover === pts.length) flag('HOVERING', tag, c[0], c[1], c[2], 'gap ' + minGap.toFixed(3) + ' over ' + under[3]);
    }
    return { nA, nB, nT: T.length, rep: [...report.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => ({ k, n: e.n, ex: e.ex })) };
  }, zname);
  total += res.rep.length;
  console.log(`== ${zname}: ${res.nA} standing spots, ${res.nT} triangles, ${res.rep.length} problems (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  for (const h of res.rep) console.log(`  ${h.k}  x${h.n}: ${JSON.stringify(h.ex)}`);
}
console.log(total ? `${total} problems` : 'clean');
await close();
