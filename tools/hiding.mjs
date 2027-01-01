// Every hiding place: you can stand in front of it with room to spare and walk there from the lift, the crosshair finds it from there,
// getting in and out works (and puts you back on the floor, light and all), it's kept in a save, torn open it stays open.
// usage: npm run dev && NO_DRAW=1 NO_TREES=1 CHROME_PATH=... node tools/hiding.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180, query: 'save' });
const r = await ev(() => {
  const G = __G, H = G.hiding, out = [], P = G.player; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed');
  G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  const bad = (s, t) => out.push(`FAIL ${s.id} (${s.kind}, ${s.level}): ${t}`);
  const step = (sec, each) => G.game.sim(sec, each, 1 / 60);
  const key = (c) => { G.input.keys[c] = true; G.input.pressed[c] = true; }, up = (c) => { G.input.keys[c] = false; G.input.pressed[c] = false; };
  for (const n of H.no) out.push('FAIL a desk there\'s no getting under: ' + n.join(' '));
  const flood = {};
  for (const L of [-1, 0, 1, 2, 3]) { const g = G.world.floors.get(L).grid, N = g.SW * g.SH, D = new Uint8Array(N), q = [g.nearestWalkable(...(L === 3 ? [17.5, 20.6] : [24.5, 12.4]), 2)]; D[g.si(...q[0])] = 1; for (let h = 0; h < q.length; h++) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = q[h][0] + u, b = q[h][1] + v; if (!g.in(a, b)) continue; const i = g.si(a, b); if (D[i] || !g.walk[i]) continue; D[i] = 1; q.push([a, b]); } flood[L] = [g, D]; }
  for (const s of H.spots) {
    const n0 = out.length, [g, D] = flood[s.level], c = g.clear ? g.clear[g.si(Math.floor(s.front.x * 5), Math.floor(s.front.z * 5))] / 5 : 9;
    if (c < 0.42) bad(s, `only ${c.toFixed(2)} m clear round where you stand`);
    let near = false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (D[g.si(Math.floor(s.front.x * 5) + i, Math.floor(s.front.z * 5) + j)]) near = true; if (!near) bad(s, 'no way there from the lift');
    // aim at it from in front, and from a step to either side
    const e = s.mid; let seen = 0;
    for (const off of [0, 0.5, -0.5]) { const rx = Math.cos(s.outYaw ?? s.yaw), rz = -Math.sin(s.outYaw ?? s.yaw), x = s.front.x + rx * off, z = s.front.z + rz * off; if (g.blockedAt(Math.floor(x * 5), Math.floor(z * 5))) continue; G.game.tp(x, s.y, z, 0, 0); G.game.aim(e.x, Math.min(e.y, s.y + (s.kind === 'desk' ? 0.4 : 1.3)), e.z); G.interact.cooldown = 0; G.interact.update(0.016); if (s.kind === 'desk') for (const [ax, ay] of [[0, 0.2], [-0.5, 0.6], [0.5, 0.6]]) if (G.interact.target !== s.item) { G.game.aim(e.x + rx * ax, s.y + ay, e.z + rz * ax); G.interact.update(0.016); } /* (a page on it goes first) */ if (G.interact.target === s.item) seen++; else if (!off && s.kind !== 'desk') bad(s, 'crosshair finds ' + (G.interact.target ? G.interact.target.verb || G.interact.target.hint || 'something else' : 'nothing')); }
    if (!seen) bad(s, 'crosshair never finds it');
    G.flashlight.on = true; G.game.tp(s.front.x, s.y, s.front.z, s.inYaw ?? s.yaw + Math.PI, 0); step(0.1);
    const ev0 = []; if (!H.enter(s)) { bad(s, 'would not let you in'); continue; }
    // on the way in and out your head never goes through anything but the place itself, and nothing jumps: not the view, not the light
    const watch = () => { const c = G.cam.position, l = H.k; if (watch.c) { const d = c.clone().sub(watch.c), L = d.length(), h = s.hit, in_ = c.x > h[0] - 0.1 && c.x < h[3] + 0.1 && c.z > h[2] - 0.1 && c.z < h[5] + 0.1; if (L > 0.19) watch.bad = `head jumps ${L.toFixed(2)} m`; if (Math.abs(l - watch.l) > 0.09) watch.bad = `light jumps ${Math.abs(l - watch.l).toFixed(2)}`; if (s.kind === 'boards') { if (c.z < h[2] + 0.22 && c.x > h[0] + 0.71 - (c.y - s.y) * 0.277) watch.bad = 'head goes through the boards'; } else if (L > 1e-4 && !in_) { const q = G.world.raycast(watch.c, d.divideScalar(L), L); if (q) watch.bad = 'head goes through something'; } } watch.c = c.clone(); watch.l = l; };
    step(0.3, watch); if (H.state !== 'entering') bad(s, 'state ' + H.state + ' half way in'); step(1.4, watch); if (H.state !== 'in') bad(s, 'state ' + H.state + ' when in');
    if (G.flashlight.on) bad(s, 'light still on inside');
    if (Math.hypot(P.pos.x - s.at.x, P.pos.z - s.at.z) > 0.2 || Math.abs(P.eye - s.eye) > 0.03) bad(s, 'not where it should be');
    // look as far as it goes both ways: never through its own walls
    const cam = G.cam.position; step(0.6);
    const sv = G.Save.now(); if (!sv.parts.hiding || sv.parts.hiding.i !== s.id) bad(s, 'not in the save');
    step(0.02, () => { key('KeyE'); }); up('KeyE'); if (H.state !== 'leaving') { bad(s, 'E does not get you out: ' + H.state); H.leave(); } step(1.2, watch); if (watch.bad) bad(s, watch.bad);
    if (H.state !== 'out' || P.lockMove || P.tucked || !G.flashlight.on || P.forced !== null) bad(s, `after: ${H.state} ${P.lockMove} ${P.tucked} light ${G.flashlight.on}`);
    if (Math.hypot(P.pos.x - s.front.x, P.pos.z - s.front.z) > 0.15) bad(s, `came out ${Math.hypot(P.pos.x - s.front.x, P.pos.z - s.front.z).toFixed(2)} m off`);
    P.lockMove = false;
    if (out.length === n0) out.push(`ok ${s.id} ${s.kind} on ${s.level} at ${s.front.x.toFixed(1)},${s.front.z.toFixed(1)}, ${c.toFixed(2)} m clear, seen from ${seen}/3`);
  }
  // torn open: never again
  const t = H.spots.find((s) => s.door); H.enter(t) || 0; step(1.8); t.burst(); step(0.5); if (!t.broken) out.push('FAIL torn open but not broken'); H.release(); if (H.state !== 'out' || P.lockMove) out.push('FAIL release'); if (H.can(t)) out.push('FAIL can hide in a broken one');
  if (!G.Save.now().parts.hiding.b.includes(t.id)) out.push('FAIL broken one not saved');
  // how far a run it is to one
  for (const L of [-1, 0, 1, 2]) { const g = flood[L][0], N = g.SW * g.SH, d = new Int32Array(N).fill(-1), q = []; for (const s of H.spots.filter((v) => v.level === L)) { const w = g.nearestWalkable(s.front.x, s.front.z, 1); if (w) { d[g.si(...w)] = 0; q.push(w); } }
    for (let h = 0; h < q.length; h++) { const k = d[g.si(...q[h])]; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = q[h][0] + u, b = q[h][1] + v; if (!g.in(a, b)) continue; const i = g.si(a, b); if (d[i] >= 0 || !g.walk[i]) continue; d[i] = k + 1; q.push([a, b]); } }
    let all = 0, far = 0, sum = 0, w = null; const f = G.world.floors.get(L); for (const [a, b] of q) { if (!flood[L][1][g.si(a, b)] || !f.inside(a / 5, b / 5)) continue; const m = d[g.si(a, b)] * 0.2 * 0.8; all++; sum += m; if (m > far) { far = m; w = [a / 5, b / 5]; } } out.push(`floor ${L}: ${H.spots.filter((v) => v.level === L).length} places, ${(sum / all).toFixed(0)} m to the nearest on average, ${far.toFixed(0)} m at most (from ${w[0].toFixed(0)},${w[1].toFixed(0)})`); }
  return out;
});
console.log(r.join('\n')); console.log(r.some((x) => x.startsWith('FAIL')) ? 'FAILED' : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.some((x) => x.startsWith('FAIL')) ? 1 : 0);
