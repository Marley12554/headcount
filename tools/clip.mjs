// Clipping audit: is any visible geometry inside the space the player's body can occupy?
// 1. map every spot the player can stand (0.1 m grid, the game's own collision) on every level,
//    the stairwell and outside, with the ground height there
// 2. sample every triangle of the level geometry and flag samples that sit inside a standing
//    player's body (between ankle and head height, more than PEN inside the 0.3 m radius)
// usage: node tools/clip.mjs [levels...]   (default: all built floors + stair + ext)
import { open } from './harness.mjs';
const want = process.argv.slice(2);
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => { __G.game.startHeadless(); __G.game.powerOn(); });
const zones = want.length ? want : await ev(() => [...__G.world.floors.keys()].map(String).concat(['stair', 'ext']));
let total = 0;
// overlaps shallower than this are the 0.2 m collision grid rounding, not visible clipping
const MIN = +(process.env.MIN || 0.18);
for (const zname of zones) {
  const t0 = Date.now();
  const res = await ev((zname) => {
    const G = __G, W = G.world, R = 0.3, PEN = 0.1, LO = zname === 'stair' ? 0.25 : 0.15, HI = 1.85, GS = 0.1;
    const doorRoots = new Set();
    for (const f of W.floors.values()) for (const d of f.doors || []) doorRoots.add(d.root);
    for (const d of W.stair.doors.values()) doorRoots.add(d.root);
    // ---- 1. where can the player stand
    const free = new Map(); // "ix,iz" -> [gy...]
    const coarse = new Map(); // "cx,cz" -> [min gy, max gy]
    const put = (x, z, gy) => {
      const k = Math.floor(x / GS) + ',' + Math.floor(z / GS);
      (free.get(k) || free.set(k, []).get(k)).push(gy);
      const ck = Math.floor(x) + ',' + Math.floor(z), c = coarse.get(ck);
      if (!c) coarse.set(ck, [gy, gy]); else { c[0] = Math.min(c[0], gy); c[1] = Math.max(c[1], gy); }
    };
    let groups = [], nFree = 0, groundAt = (x, z, gy) => gy;
    if (zname === 'stair') {
      const S = { x0: 18.6, x1: 22.4, z0: 13.6, z1: 21.4, land: 18.4, mid: 15.3 };
      for (let L = -2; L <= 20; L++) for (let x = S.x0 + GS / 2; x < S.x1; x += GS) for (let z = S.z0 + GS / 2; z < S.z1; z += GS) {
        const gy = W.stair.ground(x, z, L * 4 + 1);
        if (Math.abs(gy - (L * 4 + 1)) > 3.01) continue;
        const [nx, nz] = W.stair.collide(x, z, R, gy);
        if (Math.abs(nx - x) + Math.abs(nz - z) < 1e-4) { put(x, z, gy); nFree++; }
      }
      groups.push(['stair', W.stair.group]);
      groundAt = (x, z, gy) => W.stair.ground(x, z, gy);
    } else if (zname === 'ext') {
      const E = W.ext, Z = E.zone;
      for (let x = E.bounds.x0; x < E.bounds.x1; x += GS) for (let z = E.bounds.z0; z < E.bounds.z1; z += GS) {
        const [nx, nz] = Z.collide(x, z, R);
        if (E.inClearing(x, z) && Math.abs(nx - x) + Math.abs(nz - z) < 1e-4 && !(Z.stuck && Z.stuck()) && W.zoneFor({ x, y: E.ground(x, z) + 0.1, z }, null) === Z) { put(x, z, E.ground(x, z)); nFree++; }
      }
      groups.push(['ext', E.group]);
      groundAt = (x, z) => E.ground(x, z);
      if (W.shell) groups.push(['shell', W.shell.group || W.shell]);
    } else {
      const L = +zname, f = W.floors.get(L), Z = W.zones.get(L), g = f.grid;
      const X = g.SW * 0.2, Zm = g.SH * 0.2;
      for (let x = GS / 2; x < X; x += GS) for (let z = GS / 2; z < Zm; z += GS) {
        if (!g.walk && false) continue;
        const [nx, nz] = Z.collide(x, z, R);
        if (Math.abs(nx - x) + Math.abs(nz - z) < 1e-4 && !(Z.stuck && Z.stuck()) && W.zoneFor({ x, y: Z.ground(x, z) + 0.1, z }, null) === Z) { put(x, z, Z.ground(x, z)); nFree++; }
      }
      groups.push(['floor' + L, f.group]);
      groundAt = (x, z) => Z.ground(x, z);
      // the stairwell and outside can be seen and touched from a floor too, but they're audited on their own
    }
    // ---- 2. sample geometry
    const hits = new Map();
    const v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const tmp = { x: 0, y: 0, z: 0 };
    const check = (px, py, pz, tag) => {
      const ix = Math.floor(px / GS), iz = Math.floor(pz / GS);
      const lim = R - PEN, lim2 = lim * lim;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const arr = free.get((ix + dx) + ',' + (iz + dz)); if (!arr) continue;
        const qx = (ix + dx + 0.5) * GS, qz = (iz + dz + 0.5) * GS;
        const d2 = (qx - px) ** 2 + (qz - pz) ** 2; if (d2 > lim2) continue;
        for (const gy0 of arr) {
          // the ground right under the sample, on the same flight / level as the standing spot
          const gy = groundAt(px, pz, gy0);
          if (Math.abs(gy - gy0) > 0.6) continue;
          if (py > gy + LO && py < gy + HI) {
            let e = hits.get(tag); if (!e) hits.set(tag, e = { n: 0, ex: [], pen: 0 });
            e.n++; const pen = R - Math.sqrt(d2); if (pen > e.pen) e.pen = pen;
            // keep the deepest example per spot (spots 1 m apart), deepest first
            const p = [+px.toFixed(2), +py.toFixed(2), +pz.toFixed(2), +gy.toFixed(2), +pen.toFixed(2)];
            const same = e.ex.find((q) => Math.hypot(q[0] - px, q[2] - pz) < 1);
            if (same) { if (pen > same[4]) same.splice(0, 5, ...p); } else e.ex.push(p);
            e.ex.sort((u, w) => w[4] - u[4]); if (e.ex.length > 6) e.ex.length = 6;
            return true;
          }
        }
      }
      return false;
    };
    const near = (x0, x1, z0, z1, y0, y1) => {
      for (let cx = Math.floor(x0 - R); cx <= Math.floor(x1 + R); cx++) for (let cz = Math.floor(z0 - R); cz <= Math.floor(z1 + R); cz++) {
        const c = coarse.get(cx + ',' + cz); if (c && y1 > c[0] + LO && y0 < c[1] + HI) return true;
      }
      return false;
    };
    let nTri = 0, nSamp = 0;
    const m4 = new Float64Array(16);
    const tf = (e, x, y, z, out) => { out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
    const doMesh = (o, tagBase, e) => {
      const geo = o.geometry; if (!geo || !geo.attributes.position) return;
      const pos = geo.attributes.position, idx = geo.index; const n = idx ? idx.count : pos.count;
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) { const i = idx ? idx.getX(t + k) : t + k; tf(e, pos.getX(i), pos.getY(i), pos.getZ(i), v[k]); }
        const x0 = Math.min(v[0][0], v[1][0], v[2][0]), x1 = Math.max(v[0][0], v[1][0], v[2][0]);
        const y0 = Math.min(v[0][1], v[1][1], v[2][1]), y1 = Math.max(v[0][1], v[1][1], v[2][1]);
        const z0 = Math.min(v[0][2], v[1][2], v[2][2]), z1 = Math.max(v[0][2], v[1][2], v[2][2]);
        nTri++;
        if (!near(x0, x1, z0, z1, y0, y1)) continue;
        const le = Math.max(Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]), Math.hypot(v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]), Math.hypot(v[2][0] - v[1][0], v[2][1] - v[1][1], v[2][2] - v[1][2]));
        const ns = Math.min(400, Math.max(1, Math.ceil(le / 0.08)));
        for (let a = 0; a <= ns; a++) for (let b = 0; b <= ns - a; b++) {
          const u = a / ns, w = b / ns, s = 1 - u - w;
          const px = v[0][0] * s + v[1][0] * u + v[2][0] * w, py = v[0][1] * s + v[1][1] * u + v[2][1] * w, pz = v[0][2] * s + v[1][2] * u + v[2][2] * w;
          nSamp++;
          if (check(px, py, pz, tagBase)) { a = ns + 1; break; } // one hit per triangle is enough
        }
      }
    };
    for (const [gname, root] of groups) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!(o.isMesh || o.isInstancedMesh)) return;
        for (let p = o; p; p = p.parent) if (doorRoots.has(p)) return;
        const mat = Array.isArray(o.material) ? o.material[0] : o.material;
        const tag = gname + ' | ' + (o.name || '-') + ' | ' + ((mat && mat.name) || (mat && mat.type) || '?') + (mat && mat.color ? ' #' + mat.color.getHexString() : '') + (mat && mat.transparent ? ' (transparent)' : '');
        if (o.isInstancedMesh) {
          const im = new Float64Array(16), mw = o.matrixWorld.elements;
          for (let i = 0; i < o.count; i++) {
            const e = o.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
            // world = matrixWorld * instance
            for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { let s = 0; for (let k = 0; k < 4; k++) s += mw[k * 4 + r] * e[c * 4 + k]; im[c * 4 + r] = s; }
            doMesh(o, tag, im);
          }
        } else doMesh(o, tag, o.matrixWorld.elements);
      });
    }
    return { nFree, nTri, nSamp, hits: [...hits.entries()].sort((a, b) => b[1].pen - a[1].pen).map(([k, e]) => ({ k, n: e.n, pen: +e.pen.toFixed(2), ex: e.ex })) };
  }, zname);
  total += res.hits.length;
  console.log(`== ${zname}: ${res.nFree} standing spots, ${res.nTri} triangles, ${res.nSamp} samples, ${res.hits.filter((h) => h.pen >= MIN).length} problem materials (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  const deep = res.hits.filter((h) => h.pen >= MIN);
  total += deep.length - res.hits.length;
  for (const h of deep) console.log(`  ${h.k}  x${h.n} tris, up to ${h.pen} m deep; deepest [x,y,z,ground,depth]: ${JSON.stringify(h.ex.filter((q) => q[4] >= MIN))}`);
}
console.log(total ? `${total} problem materials` : 'clean');
await close();
