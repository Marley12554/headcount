// The kill, as you see it: from the first moment of the scream to the black, is the whole of its face clear (nothing of
// its own body, and no wall, between it and your eye)? Caught from every side, in corridors, against walls, in the
// stairs, standing and crouched. Rays, no pictures.  node tools/killclear.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 480, h: 270 });
const r = await ev(() => {
  const G = __G, T = G.THREE, mo = G.monster, B = mo.brain, p = G.player, rows = []; let bad = 0, n = 0;
  G.game.startHeadless(); G.director.cool = 1e9; if (G.partner) G.partner.enable(false); G.game.powerOn();
  const spots = [];
  // the middle of corridors and rooms, and right up against walls, on several floors; then the stairs
  for (const L of [-1, 0, 3, 7]) { const g = G.world.floors.get(L).grid; let k = 0; for (let t = 0; t < 4000 && k < 5; t++) { const sx = 5 + ((t * 7919) % (g.SW - 10)), sz = 5 + ((t * 104729) % (g.SH - 10)), i = g.si(sx, sz); if (!g.walk[i]) continue; const c = g.clear[i]; if (k < 2 ? c < 4 : c > 2.6 || c < 1.6) continue; spots.push({ name: `floor ${L} ${k < 2 ? 'open' : 'by a wall'}`, L, x: (sx + .5) * .2, z: (sz + .5) * .2 }); k++; } }
  spots.push({ name: 'stairs', stair: true, x: 21.65, y: 1.0, z: 16.5 });
  const a = new T.Vector3(), q0 = new T.Vector3(), q1 = new T.Vector3(), w = new T.Vector3(), ax = new T.Vector3();
  // does the line from c, d long along unit v, pass through a round piece of its body (a rod or a ball)?
  const through = (c, v, d, o) => {
    const rod = o.geometry === mo.body.s.segGeo, r = o.scale.x * (rod ? 0.92 : 1), len = rod ? o.scale.y : 0;
    q0.copy(o.position); ax.set(0, 1, 0).applyQuaternion(o.quaternion);
    for (let k = 0; k <= (rod ? 24 : 0); k++) { w.copy(q0).addScaledVector(ax, len * k / 24).sub(c); const t = w.dot(v); if (t > 0.03 && t < d && w.addScaledVector(v, -t).length() < r) return true; }
    return false;
  };
  // points on its face as drawn (metres on the face): brow, eyes, cheeks, lips, and its chin, which the jaw moves
  const pts = []; for (const y of [0.13, 0.06, 0.02, -0.02]) for (const x of [-0.07, -0.035, 0, 0.035, 0.07]) pts.push([x, y]); for (const y of [-0.08, -0.13, -0.18]) for (const x of [-0.04, 0, 0.04]) pts.push([x, y]);
  for (const s of spots) for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const crouch of [false, true]) {
    if (s.stair && (crouch || Math.abs(ang) === Math.PI / 2)) continue;
    G.state = 'play'; const y = s.stair ? s.y : s.L * 4; G.game.tp(s.x, y, s.z, 0, 0); p.vel.set(0, 0); G.input.keys = crouch ? { KeyC: true } : {}; p.crouchT = crouch ? 1 : 0;
    const mx = s.x + Math.sin(ang) * 0.95, mz = s.z - Math.cos(ang) * 0.95;
    if (!s.stair) { const g = G.world.floors.get(s.L).grid; if (!g.walk[g.si(Math.floor(mx / .2), Math.floor(mz / .2))]) continue; }
    mo.appear(s.stair ? 0 : s.L, s.stair ? 17 : mx, s.stair ? 20.7 : mz, 0); if (s.stair) { B.where = 'stair'; mo.level = null; mo.pos.set(mx, y + 0.3, mz); } else B.where = 'floor';
    mo.yaw = Math.atan2(s.x - mx, s.z - mz); for (let i = 0; i < 6; i++) G.game.sim(1 / 60, () => {});
    mo.kill(); let cov = 0, worst = 0, fr = 0, hid = new Set(), minD = 9, hands = 0;
    for (let i = 0; i < 100 && mo.state === 'kill'; i++) {
      G.game.sim(1 / 60, () => {}); if (mo.state !== 'kill' || !mo.enc.screamed) continue;
      const S = mo.body.s, cam = G.cam.position; S.root.updateMatrixWorld(true);
      const parts = []; S.root.traverse((o) => { if (o.isMesh && o.visible && o !== S.face && o !== S.skull && o.parent === S.root) parts.push(o); });
      fr++; let c = 0; const drop = -0.075 * (S.face.morphTargetInfluences[1] || 0);
      for (const [x, y] of pts) { a.set(x, y + (y < -0.05 ? drop : 0), 0.05); S.face.localToWorld(a); const d = a.distanceTo(cam); minD = Math.min(minD, d); a.sub(cam).normalize(); if (parts.some((o) => through(cam, a, d - 0.02, o))) c++; }
      cov += c > 0; worst = Math.max(worst, c); for (const o of S.cleared || []) hid.add(o.id);
      // are both hands to be seen, on a phone held sideways (844 x 390)?
      const h = [0, 1].filter((k) => { const q = mo.body.arms[k].elbow.clone().lerp(mo.body.arms[k].target, 0.4).project(G.cam); const f = G.cam.aspect / (844 / 390); return q.z < 1 && Math.abs(q.x * f) < 1.05 && Math.abs(q.y) < 1.05; }); hands += h.length === 2;
    }
    n++; const ok = !cov && minD > 0.05 && fr > 15; if (!ok) bad++;
    rows.push(`${ok ? 'ok  ' : 'FAIL'} ${s.name} at ${s.x.toFixed(1)},${s.z.toFixed(1)}, from ${Math.round(ang * 57.3)}${crouch ? ', crouched' : ''}: covered in ${cov} of ${fr} frames (at worst ${worst} of ${pts.length} points), nearest ${minD.toFixed(2)} m, ${hid.size} pieces hidden, forearms in view ${hands}/${fr}`);
    for (let i = 0; i < 400 && G.state !== 'play'; i++) G.game.sim(1 / 30, () => {});
  }
  return { rows, bad, n };
});
r.rows.forEach((x) => console.log(x)); console.log(r.bad ? `${r.bad} of ${r.n} failed` : `all ${r.n} ok`);
await close(); process.exit(r.bad ? 1 : 0);
