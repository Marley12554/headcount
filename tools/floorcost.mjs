// What each floor costs to draw, from fixed standing points, so two builds can be compared.
// usage: node tools/floorcost.mjs [out.json] [level ...]    (default levels 0 -1 -2)
// Prints per floor: what's on it (meshes, triangles, lamps), then the draws and triangles from every point looking
// four ways, and how many of the real lights are in use, with the power off and on.
import { writeFileSync } from 'fs';
import { open } from './harness.mjs';
const out = process.argv[2] || null, want = process.argv.slice(3).map(Number);
const POINTS = {
  0: [[24, 5], [12, 6], [36, 12], [17, 20], [31, 9], [14, 30], [20, 26], [36, 31], [44, 8]],
  '-1': [[9, 8], [24, 6], [36, 9], [17, 20], [34, 21], [20, 26], [36, 30], [10, 24], [24, 11]],
  3: [[8, 6], [23, 8], [38, 6], [38, 16], [8, 19], [16, 25], [22, 31], [37, 31], [33, 20]],
  18: [[3, 6.6], [15.5, 9], [28, 11], [33, 20], [15.5, 20], [3, 22], [15, 27], [27, 26], [41, 28], [41.5, 25]],
  '-2': [[22, 10.5], [14.5, 10.5], [14, 20], [35, 8], [35, 20], [30, 25.5], [7, 6], [8, 18], [20, 31], [38, 32]],
  7: [[16.5, 6], [24, 10], [16.5, 18], [5, 17], [8.5, 28], [20, 25.5], [33, 6], [38.1, 18], [33, 29], [46, 16]],
};
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => { const G = __G; window.requestAnimationFrame = () => 0; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.monster.active = false; G.monster.update = () => {}; G.flashlight.on = true; if (G.director) G.director.cool = 1e9; });
const res = {};
for (const L of want.length ? want : [0, -1, -2]) {
  const o = res[L] = await ev((L) => {
    const G = __G, F = G.world.floors.get(L); let meshes = 0, tris = 0;
    F.group.traverse((m) => { if (!m.isMesh) return; meshes += Array.isArray(m.material) ? m.material.length : 1; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.count ?? 1); });
    return { meshes, tris: Math.round(tris), lamps: F.fixtures.length, materials: new Set(F.group.children.flatMap((c) => { const a = []; c.traverse((m) => m.isMesh && a.push(...[].concat(m.material).map((x) => x.uuid))); return a; })).size };
  }, L);
  for (const power of ['off', 'on']) {
    o[power] = await ev(([L, pts, power]) => {
      const G = __G, i = G.renderer.r.info, y = G.world.floors.get(L).y; i.autoReset = false;
      if (power === 'on') G.game.powerOn();
      return pts.map(([x, z]) => { const v = [];
        for (let k = 0; k < 4; k++) {
          for (let n = 0; n < 40; n++) { G.game.tp(x, y, z, k * Math.PI / 2, 0); G.player.updateCamera(0); G.lights.update(1 / 20, G.cam.position, (f) => G.world.fixtureVisible(f)); }
          G.game.frame(1 / 60); i.reset(); G.game.frame(1 / 60);
          v.push([i.render.calls, i.render.triangles, G.lights.lights.filter((l) => l.l.intensity > 0.01).length]);
        }
        const mx = (j) => Math.max(...v.map((a) => a[j])), av = (j) => Math.round(v.reduce((a, b) => a + b[j], 0) / 4);
        return { x, z, calls: av(0), callsMax: mx(0), tris: av(1), trisMax: mx(1), lights: mx(2) }; });
    }, [L, POINTS[L], power]);
  }
  const s = (p) => { const a = o[p], m = (k) => Math.round(a.reduce((q, r) => q + r[k], 0) / a.length); return `power ${p}: draws avg ${m('calls')} max ${Math.max(...a.map((r) => r.callsMax))}, k-tris avg ${Math.round(m('tris') / 1000)} max ${Math.round(Math.max(...a.map((r) => r.trisMax)) / 1000)}, lights max ${Math.max(...a.map((r) => r.lights))}`; };
  console.log(`floor ${L}: ${o.meshes} meshes, ${o.materials} materials, ${(o.tris / 1000).toFixed(0)}k triangles, ${o.lamps} lamps\n  ${s('off')}\n  ${s('on')}`);
}
if (out) writeFileSync(out, JSON.stringify(res));
await close();
