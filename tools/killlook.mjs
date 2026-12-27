// Caught: is your view brought round to its face, and kept there till the black? From eight directions, standing, running flat
// out, crouched, with a finger or a mouse dragging the other way at top sensitivity, at the generator's panel, reading a note,
// with the bag open, by a wall, and at 12 frames a second.  node tools/killlook.mjs [phone]
import { open } from './harness.mjs';
const phone = process.argv.includes('phone'), { ev, close } = await open(phone ? { w: 874, h: 402 } : { w: 960, h: 540 });
const r = await ev(() => {
  const G = __G, T = G.THREE, mo = G.monster, p = G.player, rows = []; let bad = 0;
  G.game.startHeadless(); G.director.cool = 1e9; if (G.partner) G.partner.enable(false);
  const f = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3();
  const go = (name, { ang = 0, fps = 60, at = [36, -4, 10.4], keys = {}, setup, drag = 0, dist = 0.9 } = {}) => {
    G.state = 'play'; G.game.paused = false; mo.state = 'roam'; G.ui.fadeBlack(0, 0); G.game.tp(at[0], at[1], at[2], 0, 0); G.input.keys = {}; p.vel.set(0, 0); mo.brain.update = () => {}; mo.appear(-1, at[0] + 9, at[2], 0); mo.brain.where = 'floor';
    if (setup) setup(); G.input.keys = keys; for (let i = 0; i < 30; i++) G.game.sim(1 / 60, () => {});
    const mx = p.pos.x - Math.sin(p.yaw + ang) * dist, mz = p.pos.z - Math.cos(p.yaw + ang) * dist; mo.appear(-1, mx, mz, Math.atan2(p.pos.x - mx, p.pos.z - mz)); mo.brain.where = 'floor'; mo.kill(); if (mo.state !== 'kill') { rows.push('FAIL ' + name + ': no catch'); bad++; return; }
    const st = mo.body.s; let t = 0, on = null, worst = 0, worstS = 0, fill = 0, wall = 0, px = 0;
    while (mo.state === 'kill' && t < 3) { G.input.dx = (G.input.dx || 0) + drag; G.input.dy = (G.input.dy || 0) + drag * 0.5; G.game.sim(1 / fps, () => {}); t += 1 / fps; if (mo.state !== 'kill') break;
      const c = G.cam; c.updateMatrixWorld(true); st.face.getWorldPosition(f); q.copy(f).sub(c.position); const d = q.length(); q.normalize(); n.set(0, 0, -1).applyQuaternion(c.quaternion); const a = Math.acos(Math.min(1, q.dot(n))) * 57.3;
      if (on === null && a < 12) on = t; if (t > 0.35) worst = Math.max(worst, a); if (t > 0.75) worstS = Math.max(worstS, a); px = Math.atan(0.1875 * st.face.scale.y / d) * 2 * 57.3 / c.fov; fill = Math.max(fill, px);
      const g = G.world.floors.get(-1).grid; if (t > 0.35 && g.losBlocked(c.position.x, c.position.y + 4, c.position.z, f.x, f.y + 4, f.z)) wall++; }
    const ok = on !== null && on < 0.35 && worst < 11 && !wall && fill > 0.9; if (!ok) bad++;
    rows.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: on it after ${on === null ? 'never' : on.toFixed(2) + ' s'}, off by at most ${worst.toFixed(1)} deg (scream ${worstS.toFixed(1)}), face ${fill.toFixed(2)} of the view's height, wall between in ${wall} frames`);
    for (let i = 0; i < 400 && G.state !== 'play'; i++) G.game.sim(1 / 30, () => {});
  };
  for (let k = 0; k < 8; k++) go(`from ${k * 45} deg`, { ang: k * Math.PI / 4 });
  for (const k of [0, 2, 4, 6]) go(`running, from ${k * 45}`, { ang: k * Math.PI / 4, keys: { KeyW: true, ShiftLeft: true } });
  go('crouched, from behind', { ang: Math.PI, keys: { KeyC: true } });
  go('dragging hard, from behind', { ang: Math.PI, drag: 60 });
  go('12 frames a second, from behind', { ang: Math.PI, fps: 12 }); go('12 frames a second, running, from the side', { ang: Math.PI / 2, fps: 12, keys: { KeyW: true, ShiftLeft: true } });
  go('back to a wall', { ang: 0, at: [30, -4, 10.8] }); go('in a corner, from beside', { ang: Math.PI / 2, at: [30.1, -4, 1.3] });
  const P = G.world.floors.get(-1).gen.panel, pan = P.enter ? P : null; if (pan) go('working the panel, from behind', { ang: Math.PI, at: [31.4, -4, 5], setup: () => pan.enter() });
  if (G.ui.openNote) go('reading a note, from behind', { ang: Math.PI, setup: () => { try { G.ui.openNote({ title: 'x', body: 'x', text: 'x' }); } catch (e) {} } });
  if (G.inventory && G.inventory.open) go('in the bag, from behind', { ang: Math.PI, setup: () => { try { G.inventory.open(); } catch (e) {} } });
  return { rows, bad };
});
r.rows.forEach((x) => console.log(x)); console.log(r.bad ? r.bad + ' failed' : 'all ok'); await close(); process.exit(r.bad ? 1 : 0);
