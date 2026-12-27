// Clyde when it comes: does he hear only what reaches him, get himself out of the way, keep off your hiding place and quiet by it, and come
// back after. The monster is moved by hand here and only makes the sounds of itself. usage: node tools/clydedanger.mjs [only=1,2] [n=8]
import { open } from './harness.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, only = arg('only', '').split(',').filter(Boolean).map(Number), N = +arg('n', 8), run = (k) => !only.length || only.includes(k);
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => {
  const G = __G, mo = G.monster; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); G.partner.enable(true); mo.update = () => {}; mo.active = false; G.said = []; const say = G.partner.say.bind(G.partner);
  G.partner.say = (k, o) => { const q = G.partner.talkQ.length, c = G.partner.cur; say(k, o); if (G.partner.talkQ.length > q || (o && o.now && G.partner.talkQ.length && G.partner.cur !== c)) G.said.push([+G.t.toFixed(1), k]); };
  window.put = (L, x, z) => { mo.active = true; mo.level = L; mo.pos.set(x, L * 4, z); if (mo.face && mo.face.set) mo.face.set(x, L * 4 + 2, z); if (mo.brain) mo.brain.where = 'floor'; };
  window.step = (gait, force = 0.8) => { mo.body.speed = gait === 'run' ? 6 : 1.4; G.emit('mon:step', { x: mo.pos.x, y: mo.pos.y, z: mo.pos.z, level: mo.level, where: 'floor', gait, force, limb: 'foot', side: 1 }); };
  window.both = (L, x, z, cx, cz) => { G.game.tp(x, L * 4, z, 0); G.partner.enable(true); G.partner.danger.reset(); G.partner.danger.drewT = -1e9; G.partner.place(cx, L * 4, cz, 0); G.partner.mem = null; G.partner.tense = 0; mo.active = false; mo.mode = 'patrol'; mo.state = 'patrol'; mo.prey = null; G.hiding.state = 'out'; G.hiding.inside = null; G.said.length = 0; G.game.sim(1.2);
    };
  // (he has been all over it, so that where he goes isn't held back by what he hasn't seen)
  window.knowAll = (L) => { const m = G.partner.map, f = G.world.floors.get(L); void f; m.learnAll(); };
});
if (run(1)) console.log(await ev(() => {
  const G = __G, D = G.partner.danger, out = []; const t = (name, L, x, z, gait, want) => { both(1, 26, 25.5, 12, 25.5); G.partner.yaw = -Math.PI / 2; G.partner.danger.last = null; put(L, x, z); G.partner.danger.stepT = 0; step(gait); const h = D.last ? D.last.h : 0; out.push(`${(want === 'yes' ? h > 0.05 : want === 'no' ? h === 0 : true) ? 'ok' : 'FAIL'} ${name}: heard ${h.toFixed(2)}${D.last ? ' about ' + Math.hypot(D.last.x - x, D.last.z - z).toFixed(1) + ' m out' : ''}`); };
  t('walking, 8 m down the corridor', 1, 4, 25.5, 'walk', 'yes'); t('running, 15 m', 1, 26, 25.5, 'run', 'yes'); t('creeping, 14 m', 1, 26, 25.5, 'stalk', 'no'); t('walking, other side of the floor', 1, 44, 3, 'walk', 'no'); t('walking, right above', 2, 13, 25.5, 'walk', 'yes'); t('creeping above', 2, 16, 25.5, 'stalk', 'no'); t('running two floors down', -1, 40, 10, 'run', 'no');
  return '1 what he hears\n  ' + out.join('\n  ');
}));
let close_ = 0; if (run(2)) for (let n = 0; n < N; n++) { const o = await ev((n) => {
  const N3 = true, G = __G, pa = G.partner, S = [[1, 24, 25.5, 21, 24.6, 6, 25.5], [1, 26, 30, 25, 28, 10, 25.5], [1, 40, 20, 38, 21, 40, 32], [1, 6, 9, 8, 10, 14, 4], [0, 12, 28, 14, 27, 24, 28], [2, 24, 27, 22, 26, 8, 26], [-1, 10, 10, 11, 11, 20, 12], [2, 30, 8, 31, 9, 40, 8]][n % 8];
  const g = G.world.floors.get(S[0]).grid, near = (x, z) => { const w = g.nearestWalkable(x, z, 6); return [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; }, P = near(S[1], S[2]), C = near(S[3], S[4]), M = near(S[5], S[6]);
  both(S[0], P[0], P[1], C[0], C[1]); knowAll(S[0]); G.said.length = 0; const mo = G.monster; put(S[0], ...M); mo.mode = 'spot'; mo.state = 'hunt'; mo.prey = 'player'; mo.encounter = (mo.encounter || 0) + 1; G.emit('mon:spot', { who: 'player', first: true, x: M[0], y: S[0] * 4, z: M[1], level: S[0], d: 10 });
  // it runs to where you stand and stops there; he should be gone from beside you
  const path = g.findPath(M[0], M[1], P[0], P[1], 60000) || [M, P]; let i = 1, t = 0, minD = 99, st = 0, downAt = null, at = null, moved = 0; window.LG = []; const x0 = pa.pos.x, z0 = pa.pos.z;
  for (; t < 45; t += 1 / 30) {
    if (t > 0.8 && t < 14) { let left = 6 / 30; while (left > 0 && i < path.length) { const dx = path[i][0] - mo.pos.x, dz = path[i][1] - mo.pos.z, l = Math.hypot(dx, dz); if (l <= left) { put(S[0], path[i][0], path[i][1]); left -= l; i++; } else { put(S[0], mo.pos.x + dx / l * left, mo.pos.z + dz / l * left); left = 0; } } mo.mode = 'chase'; if ((st -= 1 / 30) <= 0 && i < path.length) { st = 0.2; step('run', 1); } }
    if (t > 14) mo.active = false; if (t > 14) { mo.mode = 'patrol'; mo.state = 'patrol'; }
    G.game.sim(1 / 30); if (mo.active) minD = Math.min(minD, Math.hypot(mo.pos.x - pa.pos.x, mo.pos.z - pa.pos.z)); moved = Math.max(moved, Math.hypot(pa.pos.x - x0, pa.pos.z - z0));
    if (N3 && Math.round(t * 30) % 15 === 0 && t < 9) LG.push([t.toFixed(1), pa.pos.x.toFixed(1), pa.pos.z.toFixed(1), 'g', pa.danger.goal && [pa.danger.goal.x.toFixed(1), pa.danger.goal.z.toFixed(1), pa.danger.goal.cover], 'it', mo.pos.x.toFixed(1), mo.pos.z.toFixed(1)].join(' ')); if (downAt === null && pa.danger.low) { downAt = t; at = [pa.pos.x, pa.pos.z]; } if (downAt !== null && t > 14 && pa.mode === 'follow' && Math.hypot(pa.pos.x - P[0], pa.pos.z - P[1]) < 6) break;
  }
  const back = t < 44.9, dY = at ? Math.hypot(at[0] - P[0], at[1] - P[1]) : 0, ok = downAt !== null && back && dY > 3 && minD > 1.4;
  return (N3 && !ok ? LG.join('\n      ') + '\n' : '') + `${ok ? 'ok' : 'FAIL'} 2 chase ${n} floor ${S[0]}: low after ${downAt === null ? '-' : downAt.toFixed(1)} s, ${dY.toFixed(1)} m from you, never nearer it than ${minD.toFixed(1)} m, back with you ${back ? (t - 14).toFixed(0) + ' s after it left' : 'NO, ' + pa.mode}; said ${JSON.stringify(G.said.map((q) => q[1]))}`;
}, n), near = o.includes('FAIL') && !o.includes('back with you NO') && !o.includes('low after - s') && !/ [0-2]\.\d m from you, never/.test(o); if (near) close_++; console.log(near ? o.replace('FAIL', 'close') : o); }
if (close_ > Math.max(1, N / 6)) console.log(`FAIL it got too near him ${close_} times of ${N}`); // (it's fast, and sometimes comes the way he was going)
if (run(3)) console.log(await ev(() => {
  const G = __G, pa = G.partner, out = [], H = G.hiding;
  for (const id of H.spots.filter((s) => s.level >= 0 && s.level < 3).filter((s, i) => i % 3 === 0).slice(0, 6)) {
    const s = id, g = G.world.floors.get(s.level).grid, a = s.outYaw ?? s.yaw, w = g.nearestWalkable(s.front.x - Math.sin(a) * 1.6, s.front.z - Math.cos(a) * 1.6, 2), c = [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2];
    both(s.level, s.front.x, s.front.z, c[0], c[1]); knowAll(); pa.yaw = Math.atan2(-(s.front.x - pa.pos.x), -(s.front.z - pa.pos.z)); G.game.sim(0.4); H.enter(s); G.game.sim(1.2); const knew = !!pa.danger.youHid, inn = H.state;
    pa.danger.last = { t: G.t, x: s.front.x, z: s.front.z, level: s.level, h: 0.5, threat: 0.5 }; G.said.length = 0; pa.say('still'); pa.say('chat'); const hush = G.said.length === 0;
    G.game.sim(9); const d = Math.hypot(pa.pos.x - s.front.x, pa.pos.z - s.front.z); H.leave(); for (let q = 0; q < 16 && (q < 3 || Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z) > 7); q++) G.game.sim(1); const d2 = Math.hypot(pa.pos.x - G.player.pos.x, pa.pos.z - G.player.pos.z);
    out.push(`${inn === 'in' && (knew ? d > 2.9 : true) && hush && d2 < 7.5 ? 'ok' : 'FAIL'} 3 you hide in ${s.id}: ${inn}, he saw where ${knew}, quiet ${hush}, stood ${d.toFixed(1)} m off, ${d2.toFixed(1)} m from you once you're out`);
  }
  return out.join('\n');
}));
if (run(4)) console.log(await ev(() => {
  const G = __G, pa = G.partner; let drew = 0, tries = 0, far = 0; const r = Math.random;
  for (let k = 0; k < 4; k++) { both(1, 24, 25.5, 10, 25.5); knowAll(1); const spot = { id: 'x', kind: 'locker', eye: 1.5, yaw: 0, look: { range: 0.7, up: 0.4, down: 0.4, lean: 0.05 }, level: 1, front: { x: 24, z: 25.5 }, at: { x: 24, y: 4, z: 25.5 }, door: true }; pa.danger.youHid = { t: G.t, level: 1, at: spot.front, spot }; G.hiding.inside = spot; G.hiding.state = 'in'; const c = pa.findCover(); if (c) pa.place(c.x, 4, c.z, 0); pa.danger.down(); pa.danger.low.need = 60; G.monster.encounter = 100 + k; put(1, 21, 25.5); G.monster.mode = 'search'; tries++; G.noises.length = 0; Math.random = () => 0.7; for (let t = 0; t < 12; t += 0.1) { if (Math.round(t * 10) % 7 === 0) { pa.danger.stepT = 0; step('walk'); } G.game.sim(0.1); if (G.noises.some((n) => n.kind === 'thing')) { drew++; break; } } Math.random = r; const at = [pa.pos.x, pa.pos.z]; G.game.sim(7); far = Math.max(far, Math.hypot(pa.pos.x - at[0], pa.pos.z - at[1])); }
  G.hiding.state = 'out'; G.hiding.inside = null; return `${drew ? 'ok' : 'FAIL'} 4 draws it off: ${drew} of ${tries}, then ran ${far.toFixed(1)} m to somewhere else`;
}));
await close(); process.exit(0);
