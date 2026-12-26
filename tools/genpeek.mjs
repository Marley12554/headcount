// Looking over your shoulder at the generator (src/levels/genpanel.js), all the way round both ways in small steps: nothing
// solid comes near the eye or the edges of the picture; no step in the way it moves; and what each side shows of the doors
// and the ways round. usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/genpeek.mjs    (about 30 s)
import { open } from './harness.mjs';
let bad = 0;
for (const [w, h] of [[874, 402], [1920, 1080]]) {
  const { ev, close } = await open({ w, h });
  const r = await ev(() => {
    const G = __G, T = G.tower, out = [], fails = []; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.monster.reset(); G.monster.active = false; G.monster.body.show(false); G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
    const f = G.world.floors.get(T.BASEMENT), gen = f.gen, P = gen.panel, cam = G.cam, V = cam.position.constructor; G.setFlag('sealed'); G.setFlag('fuelValve'); gen.fuel = 1;
    const meshes = []; f.group.traverse((m) => { if (m.isMesh) meshes.push(m); });
    // nearest triangle along a ray, by hand (every mesh of the floor near the panel)
    const tris = []; const box = [30, 34, 2, 8]; const load = () => { tris.length = 0; f.group.updateMatrixWorld(true); const a = new V(), b = new V(), c = new V(); for (const m of meshes) { let o = m, vis = true; while (o && o !== f.group) { if (!o.visible) vis = false; o = o.parent; } if (!vis || m.isInstancedMesh) continue; const g = m.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) { const [q, r2, s] = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2]; a.fromBufferAttribute(p, q).applyMatrix4(m.matrixWorld); if (a.x < box[0] - 6 || a.x > box[1] + 8 || a.z < -1 || a.z > 13) { b.fromBufferAttribute(p, r2).applyMatrix4(m.matrixWorld); if (b.x < 24 || b.x > 42) continue; } b.fromBufferAttribute(p, r2).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, s).applyMatrix4(m.matrixWorld); if (Math.max(a.x, b.x, c.x) < 30 || Math.min(a.x, b.x, c.x) > 33 || Math.max(a.z, b.z, c.z) < 3.5 || Math.min(a.z, b.z, c.z) > 6.5 || Math.max(a.y, b.y, c.y) < -4.1 || Math.min(a.y, b.y, c.y) > -1.8) continue; tris.push([a.clone(), b.clone(), c.clone()]); } } };
    const e1 = new V(), e2 = new V(), pv = new V(), tv = new V(), qv = new V(); const cast = (o, d) => { let best = 9; for (const [a, b, c] of tris) { e1.subVectors(b, a); e2.subVectors(c, a); pv.crossVectors(d, e2); const det = e1.dot(pv); if (Math.abs(det) < 1e-12) continue; tv.subVectors(o, a); const u = tv.dot(pv) / det; if (u < 0 || u > 1) continue; qv.crossVectors(tv, e1); const v = d.dot(qv) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(qv) / det; if (t > 0 && t < best) best = t; } return best; };
    G.game.tp(30.9, -4, 5.3); G.game.sim(0.1); G.interact.items.find((q) => q.verb === 'Start the generator').use(); P.side = 0; P.hand = false; G.game.sim(1.2);
    const names = { 'main door': [29.5, 1.2, 10.6], 'south door': [34.4, 1.2, 12.4], 'behind you': [29.9, 1.2, 7.5], 'round the back': [34.6, 1.3, 1.9], 'the back aisle': [35.6, 1.3, 1.2] };
    for (const side of [1, -1]) {
      let near = 9, where = '', prev = null, jump = 0, seen = new Set(), kk = 0; const d = new V();
      for (const phase of [side, 0]) for (let i = 0; i < 40; i++) {
        P.side = phase; G.game.sim(1 / 30); if (i % 3 === 0) load(); // (the lever comes back up meanwhile)
        for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { d.set(a, b, 0.5).unproject(cam).sub(cam.position); const l = d.length(); d.normalize(); const t = cast(cam.position, d); if (t < near) { near = t; where = `${P.peek.toFixed(2)} at ${a},${b}`; } }
        const c = [cam.position.x, cam.position.y, cam.position.z, G.player.yaw]; if (prev) jump = Math.max(jump, Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2])); prev = c;
        if (i === 39 && phase) for (const [n, [x, y, z]] of Object.entries(names)) { const q = new V(x, y - 4, z), s = q.clone().project(cam); if (Math.abs(s.x) < 1 && Math.abs(s.y) < 1 && s.z < 1) { d.subVectors(q, cam.position); const D = d.length(); d.normalize(); const hit = G.world.raycast(cam.position, d, D - 0.25); if (!hit) seen.add(n); } }
        kk = P.peek;
      }
      const L = side > 0 ? 'right' : 'left'; if (tris.length < 500) fails.push('nothing to test against: ' + tris.length); out.push(`${L}: nearest thing to the eye anywhere in the picture ${near.toFixed(2)} m (look ${where}); the eye moves at most ${(jump * 1000).toFixed(0)} mm a frame; shows: ${[...seen].join(', ')}`);
      if (near < 0.14) fails.push(`${L}: something ${near.toFixed(2)} m from the eye`); if (jump > 0.045) fails.push(`${L}: jumps ${jump.toFixed(3)} m`); if (Math.abs(kk) > 0.02) fails.push(`${L}: not back`);
      if (!seen.has(side > 0 ? 'main door' : 'round the back')) fails.push(`${L}: doesn't show ${side > 0 ? 'the main door' : 'the way round the back'}`);
    }
    return { out, fails };
  });
  console.log(`${w}x${h}`); r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); }); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
