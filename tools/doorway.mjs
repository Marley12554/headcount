// At the generator with your back to the door, and it comes to the doorway. Does Clyde see it and shout (only when he can see
// it)? You step off and turn round: is it there, half in at the door, staring; does it draw its head back and go, never with
// its back to you; and if you run to the door, is it gone or looking back? And if you never turn round, how long is the warning?
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 874, h: 402 });
const r = await ev(() => {
  const G = __G, mo = G.monster, B = mo.brain, p = G.player, T = G.THREE, pa = G.partner, rows = []; let bad = 0; G.game.startHeadless(); G.saves = false; G.director.insideT = 400; G.setFlag('sealed'); G.setFlag('fuelValve');
  const F = G.world.floors.get(-1), P = F.gen.panel, f = new T.Vector3(); F.gen.fuel = 1; F.doors.find((d) => d.name === 'gen').lock = null; const said = []; const say = pa.say.bind(pa); pa.say = (k, o) => { said.push([k, G.t]); return say(k, o); };
  for (const [name, clyde, react] of [['with Clyde by the panel, turns round', [33, 7.5], 'turn'], ['Clyde facing the wrong way at first', [31.5, 3], 'turn'], ['no Clyde, turns at the first sound', null, 'turn'], ['runs to the door', [33, 7.5], 'run'], ['never turns round', [33, 7.5], 'never'], ['never turns round, no Clyde', null, 'never']]) {
    G.state = 'play'; G.game.paused = false; G.ui.fadeBlack(0, 0); G.input.keys = {}; F.gen.st = 1; if (P.open) P.leave(); G.game.tp(31.4, -4, 5, -Math.PI / 2, 0); pa.enable(!!clyde); if (clyde) { pa.place(clyde[0], -4, clyde[1], 0); pa.mem = null; pa.jobWarn = null; pa.lastCalm = 0; }
    mo.appear(-1, 24, 10.5, Math.PI / 2); B.where = 'floor'; B.k.groundT = B.k.drewT = -99; P.enter(); for (let i = 0; i < 20; i++) G.game.sim(1 / 30, () => {}); said.length = 0;
    B.k.sneak = { mood: react === 'never' ? 'right' : 'door', bold: true, heardAt: G.t, times: 1, signs: 0, seen: 0 }; B.setPlan('sneakup', 'test', { force: true, phase: 'come', i: -1, dwell: 0, look: 0 });
    const t0 = G.t; let sign = null, shout = null, off = null, seen = null, seenAt = null, gone = null, back = 0, caught = null, vis = 0, near = 99, S = mo.body.s, first = null, lean = null, again = 0; const dt = 1 / 30;
    while (G.t - t0 < 60) {
      B.k.sneak.heardAt = G.t; G.game.sim(dt, () => {}); const t = G.t - t0; if (mo.state === 'kill') { caught = t; break; }
      if (sign === null && B.k.sneak.signs > 0) sign = t; const sh = said.find((q) => q[0] === 'jobSeen' || q[0] === 'jobClose'); if (sh && shout === null) shout = sh[1] - t0; if (mo.level === -1) near = Math.min(near, mo.pos.distanceTo(p.pos));
      const cue = shout !== null ? shout : clyde ? null : sign; if (react !== 'never' && off === null && cue !== null && t > cue + 1.1) { off = t; P.leave(); }
      if (off !== null && t < off + 1.2) { const w = Math.atan2(-(29.6 - p.pos.x), -(10.5 - p.pos.z)); let a = w - p.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); p.yaw += Math.sign(a) * Math.min(Math.abs(a), 3.6 * dt); p.pitch = 0; }
      const s = mo._s; if (off !== null && s.faceVis) { if (seen === null) { seen = t; seenAt = [mo.pos.x, mo.pos.z, S.face.position.x, S.face.position.z].map((q) => +q.toFixed(2)); } vis += dt; f.copy(p.eyePos(f)).sub(S.face.position).setY(0).normalize(); const a = Math.acos(Math.max(-1, Math.min(1, (f.x * S.faceDir.x + f.z * S.faceDir.z) / Math.hypot(S.faceDir.x, S.faceDir.z)))) * 57.3; if (a > 60) back += dt; if (gone !== null) again += dt; }
      if (seen !== null && !s.glimpsed && gone === null) { if (first === null) first = t; if (t - first > 0.4) gone = first; } else if (s.glimpsed) first = null;
      if (react === 'run' && seen !== null && t > seen + 0.6) { const q = p.pos.z < 9.6 && p.pos.x > 30 ? [30.6, 10.4] : [28, 10.6]; p.yaw = Math.atan2(-(q[0] - p.pos.x), -(q[1] - p.pos.z)); G.input.keys = p.pos.x > 28.6 ? { KeyW: true, ShiftLeft: true } : {}; }
      if (gone !== null && t > gone + 5) break;
    }
    const w = []; if (react !== 'never') { if (seen === null) w.push('never seen'); else if (seenAt[0] > 29.9) w.push('already right inside'); if (gone === null) w.push('did not go'); if (caught !== null) w.push('caught'); if (back > 0.1) w.push('back to them'); if (clyde && shout === null) w.push('Clyde said nothing'); } else { if (caught !== null && caught - sign < 10) w.push('too little warning'); if (clyde && shout === null) w.push('Clyde said nothing'); }
    if (w.length) bad++; const n = (q) => (q === null ? '-' : q.toFixed(1)); rows.push(`${w.length ? 'FAIL' : 'ok  '} ${name}: first sound ${n(sign)}, Clyde ${n(shout)} ${JSON.stringify([...new Set(said.map((q) => q[0]))])}, off it ${n(off)}, sees it ${n(seen)} at ${JSON.stringify(seenAt)}, out of sight ${n(gone)} (face in view ${vis.toFixed(1)} s, again ${again.toFixed(1)} s), back ${back.toFixed(1)}, taken ${n(caught)}, nearest ${near.toFixed(1)} ${w.join('; ')} | ${B.log ? B.log.slice(-4).join(' / ') : ''}`);
    for (let i = 0; i < 500 && G.state !== 'play'; i++) G.game.sim(1 / 30, () => {});
  }
  return { rows, bad };
});
r.rows.forEach((x) => console.log(x)); console.log(r.bad ? r.bad + ' failed' : 'all ok'); await close(); process.exit(r.bad ? 1 : 0);
