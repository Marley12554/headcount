// The fire shutters jammed part way down (B1): everybody has to get under them, and nobody goes through one.
//   1 you walk, sprint and creep under each, both ways, with no key but forward: you duck by yourself, your eyes never
//     pass through the curtain, and you come out standing     2 the same for Clyde, on his way to somewhere
//   3 the thing, sneaking and running: every part of it that crosses the line is under the bar
//   4 sight: standing you can't see past one, down low you can       5 every room on the floor can be walked to
// usage: npm run dev && node tools/shutter.mjs [only=1,3]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean).map(Number);
const { ev, close } = await open({ w: 320, h: 180 }); let failed = 0;
{ const n = await ev(() => [...__G.world.floors.values()].reduce((s, f) => s + (f.lows || []).filter((q) => !q.hole).length, 0)); if (!n) { console.log('NOT RUN: there are no jammed fire shutters in the building any more (the low ways of the safe room are in start.mjs)'); await close(); process.exit(0); } }
const part = async (n, name, fn) => { if (only.length && !only.includes(n)) return; const r = await ev(fn); for (const l of r.rows) console.log('  ' + l); for (const f of r.fails) console.log('  FAIL ' + f); console.log(`== ${n} ${name}: ${r.fails.length ? 'FAIL' : 'ok'}`); if (r.fails.length) failed++; };
await ev(() => {
  const G = __G; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.game.powerOn(); G.monster.active = false; if (G.partner) G.partner.enable(false);
  const f = G.world.floors.get(-1), g = f.grid, W = window.__S = { f, g, SHUT: 1.3 };
  // each one both ways: a start 3.5 m off the middle of it, and the point as far past it
  W.runs = f.lows.flatMap((r) => [-1, 1].map((s) => { const m = (r.a0 + r.a1) / 2, X = r.axis === 'x', at = (d) => X ? [m, r.c + d] : [r.c + d, m]; return { r, s, from: at(-3.5 * s), to: at(3.5 * s), at, name: `${X ? 'z' : 'x'} ${r.c} going ${s > 0 ? '+' : '-'}`, yaw: X ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2) }; }));
  W.off = (r, x, z) => (r.axis === 'x' ? z : x) - r.c;
});
await part(1, 'you', () => {
  const G = __G, S = __S, p = G.player, rows = [], fails = [];
  for (const mode of ['walk', 'sprint', 'creep']) { let slow = 0, top = 0;
    for (const q of S.runs) {
      G.game.tp(q.from[0], -4, q.from[1], q.yaw, 0); p.vel.set(0, 0); p.stamina = 1; p.exhausted = false; p.crouchT = 0; let t = 0, hi = 0, done = false;
      G.input.keys = { KeyW: true, ...(mode === 'sprint' ? { ShiftLeft: true } : mode === 'creep' ? { KeyC: true } : {}) };
      G.game.sim(9, (dt) => { if (done) return true; t += dt; G.input.pressed = {}; G.input.mdx = G.input.mdy = 0; const d = S.off(q.r, p.pos.x, p.pos.z) * q.s; if (Math.abs(d) < 0.16) hi = Math.max(hi, G.cam.position.y + 4); if (d > 3) { done = true; return true; } });
      G.input.keys = {}; if (!done) fails.push(`${mode}, ${q.name}: didn't get through (stopped ${S.off(q.r, p.pos.x, p.pos.z).toFixed(2)} from it)`);
      if (hi > S.SHUT - 0.05) fails.push(`${mode}, ${q.name}: eyes at ${hi.toFixed(2)} m under it`); if (mode !== 'creep' && p.crouchT > 0.2) fails.push(`${mode}, ${q.name}: still down on the far side`);
      slow = Math.max(slow, t); top = Math.max(top, hi);
    }
    rows.push(`${mode}: ${S.runs.length} ways through, at most ${slow.toFixed(1)} s for 6.5 m, eyes at most ${top.toFixed(2)} m under the bar`); }
  return { rows, fails };
});
await part(2, 'Clyde', () => {
  const G = __G, T = G.THREE, S = __S, pa = G.partner, rows = [], fails = [], bb = new T.Box3(), b1 = new T.Box3(); pa.enable(true); let top = 0, slow = 0;
  for (const q of S.runs) {
    G.game.tp(9, 40, 24, 0, 0); pa.place(q.from[0], -4, q.from[1], q.yaw); pa.crouchT = 0; pa.memory.clear(); pa.lastSawP = null; pa.startSeek({ level: -1, x: q.to[0], z: q.to[1] }, null); let t = 0, hi = 0, ok = false;
    for (; t < 14; t += 1 / 30) { if (pa.mode !== 'seek') pa.startSeek({ level: -1, x: q.to[0], z: q.to[1] }, null); G.t += 1 / 30; pa.update(1 / 30); const d = S.off(q.r, pa.pos.x, pa.pos.z) * q.s;
      if (Math.abs(d) < 0.3) { pa.root.updateMatrixWorld(true); pa.root.traverse((m) => { if (m.isMesh && m.visible && m.geometry.attributes.position.count > 3) { b1.setFromObject(m); const lo = q.r.axis === 'x' ? b1.min.z : b1.min.x, h = q.r.axis === 'x' ? b1.max.z : b1.max.x; if (lo < q.r.c + 0.04 && h > q.r.c - 0.04 && isFinite(b1.max.y)) hi = Math.max(hi, b1.max.y + 4); } }); }
      if (d > 2.6) { ok = true; break; } }
    if (!ok) fails.push(`${q.name}: didn't get through (${S.off(q.r, pa.pos.x, pa.pos.z).toFixed(2)} from it, ${pa.mode})`); if (hi > S.SHUT) fails.push(`${q.name}: top of him at ${hi.toFixed(2)} m under it`); top = Math.max(top, hi); slow = Math.max(slow, t);
  }
  rows.push(`${S.runs.length} ways through, at most ${slow.toFixed(1)} s, his highest part ${top.toFixed(2)} m under a bar at ${S.SHUT}`); pa.enable(false); return { rows, fails };
});
await part(3, 'the thing', () => {
  const G = __G, T = G.THREE, S = __S, mo = G.monster, B = mo.brain, rows = [], fails = []; G.game.tp(9, 40, 24, 0, 0); G.director.canHunt = () => false;
  for (const speed of [1.2, 5.6]) { let slow = 0, worst = 0, wn = '', pts = 0, jump = 0, down = 0, tips = 0;
      const big = new Set(); { const s = mo.body.s; for (const L of s.limbs) for (const k of L.meshes) { big.add(k.seg); big.add(k.seg.userData.seg2); } for (const k of [...s.torso, s.neck, s.collar]) { big.add(k.seg); big.add(k.seg.userData.seg2); } }
    for (const q of S.runs) {
      mo.active = true; mo.appear(-1, q.from[0], q.from[1], Math.atan2(q.to[0] - q.from[0], q.to[1] - q.from[1])); mo.setState('brain', null); B.where = 'floor'; let t = 0, ok = false, lx = mo.pos.x, lz = mo.pos.z;
      B.setPlan('roam', 'test', { force: true }); B.pd.pause = 0; B.legs = null; mo.path = null;
      const P = mo.floor.grid.findPath(q.from[0], q.from[1], q.to[0], q.to[1]); mo.path = P; mo.pi = 0;
      const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
      for (; t < 12; t += 1 / 30) { G.t += 1 / 30; mo.t += 1 / 30; mo.followPath(1 / 30, speed);
        mo.body.root.position.copy(mo.pos); mo.body.root.rotation.y = mo.yaw; mo.body.update(1 / 30); jump = Math.max(jump, Math.hypot(mo.pos.x - lx, mo.pos.z - lz)); lx = mo.pos.x; lz = mo.pos.z;
        // where each bone, the torso, the neck and the head cross the curtain's plane, how high that is
        const s = mo.body.s; s.root.updateMatrixWorld(true);
        s.root.traverse((m) => { if (!m.isMesh || !m.visible || m.geometry !== s.segGeo) return; a.set(0, 0, 0).applyMatrix4(m.matrixWorld); b.set(0, 1, 0).applyMatrix4(m.matrixWorld); const da = S.off(q.r, a.x, a.z), db = S.off(q.r, b.x, b.z); if (da * db > 0) return; c.lerpVectors(a, b, da / (da - db || 1)); const al = q.r.axis === 'x' ? c.x : c.z; if (al < q.r.a0 || al > q.r.a1) return; const y = c.y + 4 + m.scale.x; if (!big.has(m)) { if (y > S.SHUT + 0.02) tips++; return; } pts++; if (y > S.SHUT + 0.06) { worst = Math.max(worst, y); wn = `${q.name}, ${(S.off(q.r, mo.pos.x, mo.pos.z) * q.s).toFixed(2)} m past`; down++; } });
        const hd = S.off(q.r, s.pos.x, s.pos.z); if (Math.abs(hd) < 0.16 && s.pos.y + 4 + 0.2 > S.SHUT) { worst = Math.max(worst, s.pos.y + 4.2); wn = 'head, ' + q.name; down++; }
        if (S.off(q.r, mo.pos.x, mo.pos.z) * q.s > 2.8) { ok = true; break; } }
      if (!ok) fails.push(`at ${speed}: ${q.name}: didn't get through (${S.off(q.r, mo.pos.x, mo.pos.z).toFixed(2)})`); slow = Math.max(slow, t);
    }
    rows.push(`at ${speed} m/s: at most ${slow.toFixed(1)} s for 6.3 m; ${pts} crossings of the curtain's line, ${down} above the bar${down ? `, the highest ${worst.toFixed(2)} (${wn})` : ''}; fingertips ${tips} times; biggest step ${jump.toFixed(2)} m`);
    if (down > pts * 0.01) fails.push(`at ${speed}: parts of it go through the curtain`); }
  mo.active = false; return { rows, fails };
});
await part(4, 'sight', () => {
  const S = __S, rows = [], fails = [];
  for (const q of S.runs) { const [a, b] = [q.at(-3), q.at(5)], see = (h, k) => !S.g.losBlocked(a[0], h, a[1], b[0], k, b[1]); const st = see(1.62, 1.6), lo = see(0.98, 1.2); if (st) fails.push(q.name + ': seen past standing up'); if (!lo) fails.push(q.name + ": can't see under it from down low"); }
  rows.push(`${S.runs.length} views: blocked standing, clear crouched`); return { rows, fails };
});
await part(5, 'every room', () => {
  const S = __S, g = S.g, rows = [], fails = [], R = { 'north hall': [9, -8], pumps: [15, -9.6], 'tunnel west': [24, -7], 'tunnel east': [40, -7], 'storage': [28, -10.5], bikes: [40, -11], workshop: [27, -3], salt: [41, -3.4], 'garage north-east': [36, 9], 'garage south-east': [36, 26], 'fuel fill': [44, 14], booth: [44.5, 25.6], 'by Stair B': [6, 29], 'lift lobby': [24, 11] };
  for (const [n, [x, z]] of Object.entries(R)) { const p = g.findPath(17, 21, x, z, 400000); if (!p) { fails.push(`no way on foot from Stair A to the ${n}`); continue; } let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); rows.push(`${n}: ${l.toFixed(0)} m`); const e = p.at(-1); if (Math.hypot(e[0] - x, e[1] - z) > 1) fails.push(`${n}: ends ${Math.hypot(e[0] - x, e[1] - z).toFixed(1)} m short`); }
  return { rows: [rows.join(', ')], fails };
});
console.log(failed ? failed + ' FAILED' : 'all ok'); await close(); if (failed) process.exitCode = 1;
