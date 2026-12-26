// Looking over your shoulder at the two jobs further up (levels/patch.js, levels/bmuctl.js), all the way round both ways in
// small steps, at several points in each: nothing solid comes near the eye or the edges of the picture, no step in the way
// it moves, and what each side shows. The generator has its own (genpeek.mjs).
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/workpeek.mjs [phone|desktop] [wall|roof]    (about 30 s each)
import { open } from './harness.mjs';
let bad = 0; const A = process.argv.slice(2), sizes = [['phone', 874, 402], ['desktop', 1920, 1080]].filter((s) => !A.some((a) => a === 'phone' || a === 'desktop') || A.includes(s[0]));
for (const [name, w, h] of sizes) {
  const { ev, close } = await open({ w, h });
  const r = await ev((A) => {
    const G = __G, T = G.tower, out = [], fails = [], cam = G.cam, V = cam.position.constructor; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.state = 'play';
    G.monster.reset(); G.monster.active = false; G.monster.body.show(false); G.monster.update = () => {}; G.director.update = () => {}; G.director.onEvent = () => {}; if (G.partner) G.partner.enable(false);
    G.setFlag('power'); G.setFlag('sealed'); G.give('crowbar', 'Crowbar', ''); G.game.playT = 50; const R = G.roofST;
    const tris = []; const load = (f) => { // every triangle near the eye
      tris.length = 0; f.group.updateMatrixWorld(true); const a = new V(), b = new V(), c = new V(), e = cam.position, q = 1.3;
      f.group.traverse((m) => { if (!m.isMesh || m.isInstancedMesh) return; for (let o = m; o && o !== f.group; o = o.parent) if (!o.visible) return; const g = m.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
        if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere, k = a.copy(s.center).applyMatrix4(m.matrixWorld), sc = m.matrixWorld.getMaxScaleOnAxis(); if (k.distanceTo(e) > s.radius * sc + q) return;
        for (let i = 0; i < n; i += 3) { const I = (j) => (ix ? ix.getX(i + j) : i + j); a.fromBufferAttribute(p, I(0)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, I(1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, I(2)).applyMatrix4(m.matrixWorld); if (['x', 'y', 'z'].some((k) => Math.max(a[k], b[k], c[k]) < e[k] - q || Math.min(a[k], b[k], c[k]) > e[k] + q)) continue; tris.push([a.clone(), b.clone(), c.clone()]); } });
    };
    const e1 = new V(), e2 = new V(), pv = new V(), tv = new V(), qv = new V(), cast = (o, d) => { let best = 9; for (const [a, b, c] of tris) { e1.subVectors(b, a); e2.subVectors(c, a); pv.crossVectors(d, e2); const det = e1.dot(pv); if (Math.abs(det) < 1e-12) continue; tv.subVectors(o, a); const u = tv.dot(pv) / det; if (u < 0 || u > 1) continue; qv.crossVectors(tv, e1); const v = d.dot(qv) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(qv) / det; if (t > 0 && t < best) best = t; } return best; };
    const turn = (label, f, side, names, must) => {
      const P = G.atWork; let near = 9, where = '', prev = null, jump = 0, most = 0; const seen = new Set(), d = new V(); P.hand = false;
      for (const phase of [side, 0]) for (let i = 0; i < 48; i++) {
        P.side = phase; G.game.sim(1 / 30); if (i % 3 === 0) load(f); most = Math.max(most, tris.length);
        for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { d.set(a, b, 0.5).unproject(cam).sub(cam.position).normalize(); const t = cast(cam.position, d); if (t < near) { near = t; where = `${P.peek.toFixed(2)} at ${a},${b}`; } }
        const c = cam.position.toArray(); if (prev) jump = Math.max(jump, Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2])); prev = c;
        if (i === 47 && phase) for (const [n, [x, z]] of Object.entries(names)) { const q = new V(x, f.y + 1.6, z), s = q.clone().project(cam); if (Math.abs(s.x) < 0.97 && Math.abs(s.y) < 1 && s.z < 1) { d.subVectors(q, cam.position); const D = d.length(); d.normalize(); if (!G.world.raycast(cam.position, d, D - 0.25)) seen.add(n); } }
      }
      const L = `${label}, ${side > 0 ? 'right' : 'left'}`; out.push(`${L}: nearest thing to the eye ${near.toFixed(2)} m (look ${where}); the eye moves at most ${(jump * 1000).toFixed(0)} mm a frame; shows: ${[...seen].join(', ')}`);
      if (most < 50) fails.push(`${L}: nothing to test against (${most})`); if (near < 0.14) fails.push(`${L}: something ${near.toFixed(2)} m from the eye`); if (jump > 0.05) fails.push(`${L}: jumps ${jump.toFixed(3)} m`); if (Math.abs(P.peek) > 0.02) fails.push(`${L}: not back`); if (!seen.has(must)) fails.push(`${L}: doesn't show ${must}`);
    };
    if (!A.includes('roof')) for (const [n, x] of [[1, 10.5], [2, 14.5]]) {
      const f = G.world.floors.get(T.PEOPLE), names = { 'the corridor west': [4.5, 25], 'the corridor east': [19.2, 25], 'by the stair door': [17.2, 22.5], 'the open floor behind': [x - 3, 21.5] }; G.game.tp(x, T.PEOPLE * 4, 25.2, Math.PI, -0.1); G.game.sim(0.1); G.interact.items.find((q) => q.patch === n).use(); G.atWork.hand = false; G.atWork.side = 0; G.game.sim(1);
      const both = (l) => { turn(`wall ${n}, ${l}`, f, 1, names, 'the corridor west'); turn(`wall ${n}, ${l}`, f, -1, names, 'the corridor east'); };
      both('whole'); if (n === 2) { G.atWork.hand = true; G.game.sim(0.55); both('bar drawn back'); } for (let i = 0; i < 9; i++) { G.atWork.side = 0; G.atWork.hand = true; G.game.sim(0.6); G.atWork.hand = false; G.game.sim(0.5); if (i === 4) break; } both('hole in the middle'); G.atWork.leave(); G.game.sim(0.2);
    }
    if (!A.includes('wall')) {
      const f = G.world.floors.get(T.ROOF), names = { 'round the stair house': [17.2, 12.2], 'past it on the south': [30.5, 24], 'along the edge': [27, 1.6], 'the open roof': [31, 9] }; R.on = true;
      for (const [l, s] of [['parked', 0], ['half way round', 4], ['over the edge', 6.5]]) { Object.assign(R, { s, w: 0, q: 0, qv: 0, trip: false }); G.game.tp(37.3, T.ROOF_Y, 3.1, -Math.PI / 2, -0.1); G.game.sim(0.1); G.interact.items.find((q) => q.platform).use(); G.atWork.side = 0; G.atWork.hand = false; G.game.sim(2); turn(`roof, ${l}`, f, 1, names, 'the open roof'); turn(`roof, ${l}`, f, -1, names, 'along the edge'); G.atWork.leave(); G.game.sim(0.2); }
    }
    return { out, fails };
  }, A);
  console.log(name); r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); }); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
