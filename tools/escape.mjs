// Can you get away once it's after you? A fleeing player (sprints while it can, follows a path away from it, round
// corners and through doorways) on a few floors, 8 m ahead of it at the start. Reports how often it escapes.
//   node tools/escape.mjs [old]   (old: without the cornering, the stairs limit and the quicker breath)
import { open } from './harness.mjs';
import fs from 'fs';
const mode = process.argv[2] || 'new', noDoors = process.argv.includes('nodoors');
const { ev, close } = await open({ w: 640, h: 360 });
const src = fs.readFileSync(new URL('./monster.mjs', import.meta.url), 'utf8');
const pre = src.slice(src.indexOf('await ev(() => {'), src.indexOf('let bad = 0;'));
await eval(`(async () => { ${pre} })()`);
const r = await ev((mode, noDoors) => {
  const G = __G, P = __P, mo = G.monster, B = mo.brain, out = [];
  G.tune = mode === 'old' ? { corner: false, stairCap: 99, regen: 'old', wind: false } : mode === 'slow' ? { huntSpeed: 4.9 } : {};
  G.director.insideT = 200; G.director.canHunt = () => true; G.state = 'play'; G.ui.fadeBlack(0, 0); G.flashlight.on = true;
  G.checkpoint = { x: 45.6, y: 0, z: 8.5, yaw: Math.PI / 2 };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const trials = [];
  for (const L of [0, ...G.tower.UPPER.slice(0, 2), -1]) for (let k = 0; k < 4; k++) trials.push(L);
  let esc = 0, missed = 0, n = 0, rows = [];
  for (const L of trials) {
    const f = G.world.floors.get(L), g = f.grid, C = mo.candidates(L).all;
    // a start with room to run, it 8 m behind you
    let st = null;
    for (let a = 0; a < 200 && !st; a++) {
      const c = C[(rnd() * C.length) | 0], an = rnd() * 6.283, mx = c[0] + Math.cos(an) * 8, mz = c[1] + Math.sin(an) * 8;
      const w = g.nearestWalkable(mx, mz, 0.4); if (!w) continue;
      const wx = (w[0] + 0.5) * 0.2, wz = (w[1] + 0.5) * 0.2;
      if (Math.hypot(wx - c[0], wz - c[1]) < 6 || g.losBlocked(wx, 1.5, wz, c[0], 1.5, c[1])) continue;
      st = { px: c[0], pz: c[1], mx: wx, mz: wz };
    }
    if (!st) { rows.push(`L${L}: NO START FOUND, not run`); missed++; continue; }
    for (const d of f.doors) if (!d.lock && d.setAngle) { d.setAngle(0); }
    P.place(st.px, L * 4, st.pz, 0); P.put(L, st.mx, st.mz, 'hunt');
    B.k.dodges = 0; B.k.stares = 0;
    B.believe({ who: 'player', where: 'floor', level: L, x: st.px, y: L * 4, z: st.pz, kind: 'seen', vx: 0, vz: 0 });
    B.setPlan('hunt', 'test', { force: true });
    let path = null, pi = 0, caught = false, t = 0, lostAt = null;
    const away = () => { // somewhere far from it whose route doesn't start off toward it
      const p = G.player; let best = null, bs = -1e9;
      for (let a = 0; a < 60; a++) {
        const c = C[(rnd() * C.length) | 0];
        const dm = Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z), dp = Math.hypot(c[0] - p.pos.x, c[1] - p.pos.z);
        if (dp < 6 || dm < dp) continue;
        const path = g.findPath(p.pos.x, p.pos.z, c[0], c[1], 30000); if (!path || path.length < 3) continue;
        // walk the first 4 m of it: never within 3 m of it, and getting no closer to it
        let ok = true, len = 0, k = 1, d0 = Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z);
        for (; k < path.length && len < 4; k++) {
          len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
          const dk = Math.hypot(path[k][0] - mo.pos.x, path[k][1] - mo.pos.z);
          if (dk < 3 || dk < d0 - 1.2) { ok = false; break; }
        }
        if (!ok) continue;
        const sc = dm - dp * 0.3;
        if (sc > bs) { bs = sc; best = path; }
      }
      return best;
    };
    let repath = 0;
    let winded = 0, trace = [];
    for (; t < 45; t += 1 / 30) {
      if (B.k.windedT > 0) winded += 1 / 30;
      if (Math.abs(t % 2) < 1 / 60) trace.push(Math.hypot(G.player.pos.x - mo.pos.x, G.player.pos.z - mo.pos.z).toFixed(0));
      const p = G.player;
      repath -= 1 / 30;
      // keep to the way you picked unless it now leads you at it
      let bad = false;
      if (path && repath <= 0) {
        repath = 0.5;
        const p0 = G.player, d0 = Math.hypot(p0.pos.x - mo.pos.x, p0.pos.z - mo.pos.z);
        for (let k = pi, len = 0; k < path.length && len < 4; k++) { len += 0.2; const dk = Math.hypot(path[k][0] - mo.pos.x, path[k][1] - mo.pos.z); if (dk < 2.5 || dk < d0 - 1.5) { bad = true; break; } }
      }
      if (!path || pi >= path.length || bad) {
        let np = away();
        if (!np) { // nowhere safe: just the farthest place from it you can get to
          let bd = -1; for (let a = 0; a < 40; a++) { const c = C[(rnd() * C.length) | 0], dm = Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z); if (dm > bd) { const q = g.findPath(G.player.pos.x, G.player.pos.z, c[0], c[1], 30000); if (q && q.length > 2) { bd = dm; np = q; } } }
        }
        if (np) { path = np; pi = 1; }
      }
      // stuck on something: pick again
      const pp = G.player; if (!pp._sk || t - pp._sk.t > 1) { if (pp._sk && Math.hypot(pp.pos.x - pp._sk.x, pp.pos.z - pp._sk.z) < 0.5) { path = null; } pp._sk = { x: pp.pos.x, z: pp.pos.z, t }; }
      let keys = {};
      if (!path) { const np = away(); if (np) { path = np; pi = 1; } }
      if (path && path[pi]) {
        const [x, z] = path[pi], dx = x - p.pos.x, dz = z - p.pos.z;
        if (Math.hypot(dx, dz) < 0.45) pi++;
        p.yaw = Math.atan2(-dx, -dz);
        // sprint while you can; spent, and out of its sight with some room, go quiet
        const hid = g.losBlocked(p.pos.x, 1.5, p.pos.z, mo.pos.x, 1.5, mo.pos.z) && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) > 7;
        keys = p.exhausted ? (hid ? { KeyW: true, KeyC: true } : { KeyW: true }) : { KeyW: true, ShiftLeft: true };
      }
      // doors in the way open as you get to them (you push through)
      for (const d of f.doors) if (!d.isOpen && !d.lock && Math.hypot(d.mid.x - p.pos.x, d.mid.z - p.pos.z) < 1.1) d.open(p.pos.x, p.pos.z, 1.6, false);
      // through a door with it behind you: pull it shut after you
      if (!noDoors) for (const d of f.doors) if (d.isOpen && !d.lock && !d.closing && d.openAmt > 0.5) {
        const dp = Math.hypot(d.mid.x - p.pos.x, d.mid.z - p.pos.z), dm = Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z);
        if (dp > 1.0 && dp < 2.2 && dm > 2.5 && dm > dp && (d.shutBy || 0) < G.t - 3) { d.shutBy = G.t; d.close(1.4, false); }
      }
      P.frame(keys);
      if (mo.state === 'kill') { caught = true; break; }
      if (B.plan !== 'hunt' && B.plan !== 'stare' && lostAt === null) lostAt = t;
      if (B.plan === 'hunt') lostAt = null;
    }
    n++; if (!caught) esc++;
    rows.push(`L${L} (${trace.join(' ')}): ${caught ? 'caught at ' + t.toFixed(1) + ' s' : 'got away' + (lostAt !== null ? ' (it lost you at ' + lostAt.toFixed(0) + ' s)' : ' (still after you)')}, winded ${winded.toFixed(1)} s`);
    P.run(15, {}, () => G.state === 'play' && mo.state !== 'kill' && mo.state !== 'carry');
  }
  return { rows, esc, n, missed };
}, mode, noDoors);
r.rows.forEach((x) => console.log('  ' + x));
console.log(`${mode}: got away ${r.esc} of ${r.n}${r.missed ? `, FAIL: ${r.missed} not run` : ''}`); if (r.missed || !r.n) process.exitCode = 1;
await close();
