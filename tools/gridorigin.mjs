// A floor whose map starts north or west of the tower (negative cells) must behave exactly like the same floor drawn
// from 0: same walls, sight, rays, collision, paths and meshes, only moved. Pure grid code, no browser. A few seconds.
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
const out = await build({ stdin: { contents: "export * from './src/world/grid.js'; export { MapDraw } from './src/world/mapdraw.js';", resolveDir: fileURLToPath(new URL('..', import.meta.url)) }, bundle: true, format: 'esm', write: false });
const { FloorGrid, MapDraw, buildGridMeshes, buildPlanes, SS } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const make = (x0, z0) => {
  const m = new MapDraw(48, 52, '.', { x0, z0 }), X = (v) => v + x0, Z = (v) => v + z0;
  m.perimeter('W');
  m.hline(X(1), X(46), Z(16), '#').set(X(9), Z(16), 'a').set(X(30), Z(16), 'b').set(X(41), Z(16), '.');
  m.rect(X(18), Z(24), X(29), Z(36), '#').set(X(18), Z(30), 'c').set(X(24), Z(24), '.');
  m.vline(X(38), Z(1), Z(15), 'G').set(X(38), Z(8), 'd').hline(X(3), X(12), Z(40), 'p').rect(X(33), Z(28), X(44), Z(44), 'k').set(X(33), Z(34), 'q').fill(X(4), Z(20), X(6), Z(22), 'X');
  const g = new FloorGrid(m.rows(), { x0, z0 });
  g.region(X(1), Z(1), X(20), Z(15), { wall: 1, floor: 1, ceil: 1 });
  g.rasterBox(x0 + 10.3, z0 + 5.1, x0 + 12.9, z0 + 6.4, 0.8); g.rasterBox(x0 + 22, z0 + 44.2, x0 + 25.2, z0 + 45, 1.9); g.clearBox(x0 + 11, z0 + 5, x0 + 11.6, z0 + 7);
  g.buildNav(0.3);
  // one door the walker can't use
  g.navPrep = () => { const a = g.navCell || (g.navCell = new Uint8Array(g.W * g.Hc)); a.fill(0); a[g.ci(X(30), Z(16))] = 1; };
  return { m, g };
};
const A = make(0, 0); let bad = 0, n = 0;
const fail = (s) => { if (bad++ < 12) console.log('  - ' + s); };
const near = (a, b) => Math.abs(a - b) < 1e-5;
for (const [x0, z0] of [[0, -16], [-7, 0], [-9, -16], [3, 5]]) {
  const B = make(x0, z0), a = A.g, b = B.g; seed = 99;
  if (A.m.rows().join() !== B.m.rows().join()) fail(`${x0},${z0}: maps differ`);
  for (let t = 0; t < 4000; t++) {
    const x = rnd() * 52 - 2, z = rnd() * 56 - 2, u = rnd() * 48, v = rnd() * 52, y = rnd() * 2.6, w = rnd() * 2.6, r = 0.2 + rnd() * 0.3; n++;
    // (off the map everything is solid, and which side is nearest can be a tie that rounding settles)
    const p = a.collide(x, z, r), q = b.collide(x + x0, z + z0, r); if (x > 0 && z > 0 && x < 48 && z < 52) if (!near(p[0] + x0, q[0]) || !near(p[1] + z0, q[1])) fail(`${x0},${z0}: collide at ${x.toFixed(2)},${z.toFixed(2)}`);
    if (a.losBlocked(x, y, z, u, w, v) !== b.losBlocked(x + x0, y, z + z0, u + x0, w, v + z0)) fail(`${x0},${z0}: sight`);
    if (a.glassSeg(x, y, z, u, w, v) !== b.glassSeg(x + x0, y, z + z0, u + x0, w, v + z0)) fail(`${x0},${z0}: glass`);
    const l = Math.hypot(u - x, v - z, w - y) || 1, h = a.raycast(u, y, v, (u - x) / l, (w - y) / l, (v - z) / l), k = b.raycast(u + x0, y, v + z0, (u - x) / l, (w - y) / l, (v - z) / l);
    if (!h !== !k || (h && (!near(h.t, k.t) || h.nx !== k.nx || h.nz !== k.nz))) fail(`${x0},${z0}: ray`);
    const s = a.si(Math.floor(u * 5), Math.floor(v * 5)), s2 = b.si(Math.floor((u + x0) * 5 + 1e-7), Math.floor((v + z0) * 5 + 1e-7)), o = b.sOf(s2); if (s !== s2 || b.si(o[0], o[1]) !== s2) fail(`${x0},${z0}: index`);
    if (t % 40) continue;
    const e = a.findPath(x, z, u, v), f = b.findPath(x + x0, z + z0, u + x0, v + z0);
    if (!e !== !f || (e && (e.length !== f.length || e.some((c, i) => !near(c[0] + x0, f[i][0]) || !near(c[1] + z0, f[i][1]))))) fail(`${x0},${z0}: path ${x.toFixed(1)},${z.toFixed(1)} to ${u.toFixed(1)},${v.toFixed(1)}`);
  }
  // meshes: the same corners, moved. (Compared as sorted lists; the maker may emit faces in another order.)
  const pts = (g, dx, dz) => { const L = []; for (const set of [buildGridMeshes(g, (kind, cm, o) => (o ? 'out' : 'in' + cm)), buildPlanes(g, g.floorMat, 0, true, (x, z) => g.ch(x, z) === 'X')]) for (const [m, geo] of Object.entries(set)) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) L.push(`${m} ${(p.getX(i) - dx).toFixed(3)} ${p.getY(i).toFixed(3)} ${(p.getZ(i) - dz).toFixed(3)}`.replace(/-0\.000/g, '0.000')); } return L.sort().join('|'); };
  if (pts(a, 0, 0) !== pts(b, x0, z0)) fail(`${x0},${z0}: meshes differ`);
}
console.log(bad ? `FAIL: ${bad} of ${n}` : `all ok (${n} spots, 4 origins)`); process.exit(bad ? 1 : 0);
