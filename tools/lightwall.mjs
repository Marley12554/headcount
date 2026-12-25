// The flashlight beside a wall: standing against walls and rails, on every landing and flight of both stairwells and all
// over the floors, looking every way, is the light ever on the far side of something, or so close to it that it blinds?
// usage: node tools/lightwall.mjs stairs | <level> <level> ...
import { open } from './harness.mjs';
const what = process.argv.slice(2), { ev, close } = await open({ w: 320, h: 180 });
await ev(() => {
  const G = __G, P = G.player; G.game.startHeadless(); G.game.powerOn(); G.flashlight.toggle(true); window.requestAnimationFrame = () => 0; G.renderer.render = () => {};
  G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.update = () => {};
  const ray = new G.THREE.Raycaster(), d = new G.THREE.Vector3(); let sets = [];
  window.look = (roots) => { G.scene.updateMatrixWorld(true); sets = []; for (const r of roots) r.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position.count > 3) sets.push(o); }); };
  window.at = (x, y, z, yaw, pitch) => {
    G.game.tp(x, y, z, yaw, pitch); for (let i = 0; i < 12; i++) { P.pos.set(x, y, z); P.vel.set(0, 0); P.yaw = yaw; P.pitch = pitch; G.game.frame(1 / 20); }
    const cam = G.cam.position, lp = G.flashlight.pos, len = d.subVectors(lp, cam).length(); d.normalize(); ray.set(cam, d); ray.near = 0; ray.far = len;
    const h = ray.intersectObjects(sets, false).filter((q) => q.object.visible && !(q.object.material && q.object.material.transparent))[0];
    return { bad: !!h && [x, y, z, yaw, pitch].map((v) => +v.toFixed(2)).concat(h.object.name || (h.object.material && h.object.material.name) || '?', +h.distance.toFixed(2), +len.toFixed(2)), hd: G.flashlight.hitDist };
  };
});
let all = 0, bad = 0; const show = (tag, r) => { all += r.n; bad += r.bad.length; console.log(`${tag}: ${r.n} looks, light behind something ${r.bad.length}, closest it shines on a wall ${r.min.toFixed(2)} m`); for (const b of r.bad.slice(0, 4)) console.log('   ' + JSON.stringify(b)); };
if (what[0] === 'stairs') {
  for (const s of [0, 1]) { const lim = await ev((k) => { const st = __G.world.stairs[k]; look([st.group, ...[...st.doors.values()].map((d) => d.root)]); return [st.min, st.max]; }, s);
    for (let L = lim[0]; L <= lim[1]; L++) show(`stair ${'AB'[s]} level ${L}`, await ev(([k, L, top]) => {
      const st = __G.world.stairs[k], T = st.place, r = { n: 0, bad: [], min: 99 }, seen = new Set();
      const spots = [[18.7, 18.8, 0], [18.7, 19.6, 0], [18.7, 21.1, 0], [20.5, 21.1, 0], [22.1, 21.1, 0], [22.1, 19.4, 0], [20.5, 18.9, 0]];
      if (L < top) for (const t of [0.05, 0.5, 0.95]) for (const x of [22.3, 21]) spots.push([x, 17.9 - 3 * t, 2 * t]);
      if (L < top) for (const t of [0.05, 0.5, 0.95]) for (const x of [18.7, 20]) spots.push([x, 15.4 + 3 * t, 2 + 2 * t]);
      if (L < top) spots.push([18.7, 13.8, 2], [22.3, 13.8, 2], [20.5, 14.9, 2]);
      for (const [x0, z0, h] of spots) { const c = st.collide(T.X(x0), T.Z(z0), 0.3, L * 4 + h), y = st.ground(c[0], c[1], L * 4 + h + 0.3); const key = c.map((v) => v.toFixed(1)).join() + y.toFixed(1); if (seen.has(key)) continue; seen.add(key);
        for (let a = 0; a < 12; a++) { const q = at(c[0], y, c[1], a / 12 * 6.283, [0, 0.35, -0.4][a % 3]); r.n++; if (q.bad) r.bad.push(q.bad); r.min = Math.min(r.min, q.hd); } }
      return r; }, [s, L, lim[1]])); }
} else for (const L of what.map(Number)) show('floor ' + L, await ev((L) => {
  const f = __G.world.floors.get(L), g = f.grid, r = { n: 0, bad: [], min: 99 }; look([f.group, ...f.doors.map((d) => d.root)]); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const edge = []; for (let sz = g.sz0; sz < g.sz1; sz++) for (let sx = g.sx0; sx < g.sx1; sx++) if (g.navOk(sx, sz) && [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => g.blockedAt(sx + a, sz + b))) edge.push([sx, sz]);
  for (let i = 0; i < 60 && edge.length; i++) { const [sx, sz] = edge[Math.floor(rnd() * edge.length)], a0 = rnd() * 6.283, c = g.collide((sx + 0.5) / 5 + rnd() * 0.2 - 0.1, (sz + 0.5) / 5 + rnd() * 0.2 - 0.1, 0.3);
    for (let a = 0; a < 6; a++) { const q = at(c[0], f.y, c[1], a0 + a / 6 * 6.283, [0, 0.3, -0.4][a % 3]); r.n++; if (q.bad) r.bad.push(q.bad); r.min = Math.min(r.min, q.hd); } }
  return r; }, L));
console.log(`${all} looks, ${bad} with the light behind something`); await close(); process.exit(0);
