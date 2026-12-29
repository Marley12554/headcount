// The Q wheel's marks and You go first: Search goes and looks where you aimed, Watch stands off and faces it,
// Danger is walked round and refused, looking at a mark and pressing Q takes it off, You go first keeps a few steps ahead of you.
// usage: npm run dev && CHROME_PATH=... node tools/marks.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 960, h: 540 });
const r = await ev(() => {
  const G = __G, I = G.input, pa = G.partner, fails = [], rows = [];
  G.game.startHeadless(); G.game.powerOn(); G.monster.reset && G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false;
  const frame = (keys = {}, extra = {}) => { I.keys = keys; I.mdx = 0; I.mdy = 0; Object.assign(I, extra); G.game.sim(1 / 30, () => G.world.updateVisibility()); I.endFrame(); };
  const idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { frame(); if (until && until()) return t; } return s; };
  const place = (x, z, yaw, pitch = 0) => { G.game.tp(x, 4, z, yaw, pitch); G.player.vel.set(0, 0); };
  const E = -Math.PI / 2; // facing +x along the floor 3 corridor
  const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push(k); return s0(k, o); };
  const cmds = []; const c0 = pa.command.bind(pa); pa.command = (id) => { cmds.push(id); return c0(id); };
  const fresh = () => { place(16, 25.25, E); pa.enable(true); pa.place(15.2, 4, 25.6, E); pa.setMode('follow'); pa.searchCool = 1e9; (pa.marks || []).slice().forEach((m) => pa.dropMark(m)); said.length = 0; cmds.length = 0; idle(0.5); };

  // the Q key itself: hold Q, move the mouse left (Search), let go
  fresh();
  I.pressed.KeyQ = true; frame({ KeyQ: true });
  rows.push(`Q pressed: wheel ${pa.wheelOpen ? 'open' : 'shut'} (${pa.wk})`);
  if (!pa.wheelOpen || pa.wk !== 'Q') fails.push('Q did not open the mark wheel');
  frame({ KeyQ: true }, { mdx: -110, mdy: -10 }); rows.push(`  aiming left picks ${pa.wheel.items[pa.wheelSel] ? pa.wheel.items[pa.wheelSel].id : pa.wheelSel}`);
  frame({});
  if (cmds[0] !== 'search') fails.push(`letting go of Q said ${cmds[0] || 'nothing'}, not search`);
  // Search: it goes and looks, the mark shows while it does, and goes when it's done
  const hadMark = !!(pa.jobMark && pa.jobMark.kind === 'search');
  let reach = 99; const t1 = idle(30, () => { reach = Math.min(reach, Math.hypot(pa.pos.x - (pa.goal ? pa.goal.x : 99), pa.pos.z - (pa.goal ? pa.goal.z : 99))); return pa.mode === 'follow'; });
  rows.push(`search: mark shown ${hadMark}, got within ${reach.toFixed(1)} m of the spot, done after ${t1.toFixed(1)} s, said ${said.join(',')}, mark left ${!!pa.jobMark}`);
  if (!hadMark) fails.push('no search mark');
  if (pa.mode !== 'follow' || pa.jobMark) fails.push('search did not finish and clear its mark');
  if (!said.includes('clear') && !said.includes('item')) fails.push('it never reported what it found');

  // Watch: it stands off the spot, faces it, and stays
  fresh(); pa.openWheel('Q'); pa.wheelSel = 1; pa.closeWheel(true);
  idle(12);
  const w = pa.watchAt, dW = w ? Math.hypot(pa.pos.x - w.x, pa.pos.z - w.z) : 0;
  const face = w ? Math.atan2(-(w.x - pa.pos.x), -(w.z - pa.pos.z)) : 0, look = pa.yaw + (pa.headYaw || 0);
  const off = Math.abs(Math.atan2(Math.sin(face - look), Math.cos(face - look)));
  rows.push(`watch: mode ${pa.mode}, there ${pa.at}, ${dW.toFixed(1)} m from the spot, facing it within ${(off * 57.3).toFixed(0)} deg, mark ${pa.jobMark ? pa.jobMark.kind : 'none'}`);
  if (pa.mode !== 'watch' || !pa.at) fails.push('watch: it did not get to its spot');
  if (dW < 1 || dW > 7) fails.push(`watch: stood ${dW.toFixed(1)} m from the spot`);
  if (off > 0.6) fails.push('watch: not facing the spot');
  // a T order ends the watch and its mark
  pa.command('follow'); idle(0.2);
  if (pa.jobMark) fails.push('the watch mark stayed after Stay close');

  // Danger: marked down the corridor; a search there is refused, You go first won't go past it, it can be cleared
  fresh(); G.game.tp(16, 4, 25.25, E, 0); pa.openWheel('Q'); pa.wheelSel = 2; pa.closeWheel(true);
  const dm = (pa.marks || []).find((m) => m.kind === 'danger');
  rows.push(`danger: mark at ${dm ? dm.x.toFixed(1) + ',' + dm.z.toFixed(1) : 'none'}, said ${said.join(',')}`);
  if (!dm) fails.push('no danger mark');
  // a search aimed at the same spot
  said.length = 0; pa.openWheel('Q'); pa.wheelSel = 0; pa.closeWheel(true); idle(0.3);
  rows.push(`  a search at it: mode ${pa.mode}, said ${said.join(',')}`);
  if (pa.mode === 'check') fails.push('it went to search a spot marked dangerous');
  // taking it off: look at it and the crosshair snaps onto it; Q then removes it, with no wheel
  if (dm) {
    const nEl = () => document.querySelectorAll('#pmarks .pmark').length;
    G.game.aim(dm.x, dm.y, dm.z); idle(0.2);
    const snapped = pa.snapMark === dm, hidden = document.body.classList.contains('markSnap');
    // moving the aim round it a while leaves nothing behind: one icon per mark, always
    let most = 0; for (let k = 0; k < 90; k++) { G.game.aim(dm.x + Math.sin(k * 0.4) * 1.2, dm.y + Math.cos(k * 0.3) * 0.6, dm.z + Math.cos(k * 0.5) * 1.2); frame(); most = Math.max(most, nEl()); }
    G.game.aim(dm.x + 3, dm.y + 2, dm.z); idle(0.2);
    const offSnap = !pa.snapMark && !document.body.classList.contains('markSnap');
    rows.push(`  looking at it: snapped ${snapped}, crosshair hidden ${hidden}; looking off it: let go ${offSnap}; icons on screen while aiming round it, at most ${most} for ${(pa.marks || []).length} marks`);
    if (!snapped || !hidden) fails.push('looking at the mark did not snap the crosshair onto it');
    if (!offSnap) fails.push('the snap stayed after looking away');
    if (most > (pa.marks || []).length) fails.push('more mark icons than marks while aiming round');
    G.game.aim(dm.x, dm.y, dm.z); idle(0.2);
    I.pressed.KeyQ = true; frame({ KeyQ: true }); frame({});
    const gone = !(pa.marks || []).some((m) => m.kind === 'danger');
    rows.push(`  Q while snapped: mark gone ${gone}, wheel ${pa.wheelOpen ? 'open' : 'shut'}, icons left ${nEl()}, said ${said.slice(-1)}`);
    if (!gone) fails.push('Q on the snapped mark did not remove it');
    if (pa.wheelOpen) fails.push('Q on the snapped mark opened the wheel');
    if (nEl()) fails.push('the removed mark left its icon on screen');
    // and Q anywhere else still opens the wheel
    G.game.tp(16, 4, 25.25, E, 0); idle(0.1); I.pressed.KeyQ = true; frame({ KeyQ: true });
    rows.push(`  Q looking elsewhere: wheel ${pa.wheelOpen ? 'open' : 'shut'}`);
    if (!pa.wheelOpen) fails.push('Q away from any mark did not open the wheel');
    I.pressed.Escape = true; frame({}); frame({});
    if (pa.wheel && pa.wheel.items.some((w) => w.id === 'clear')) fails.push('Clear mark is still on the wheel');
  }
  // three at most, and they lapse
  for (let k = 0; k < 4; k++) { G.game.tp(16, 4, 25.25, E + (k - 1.5) * 0.15, 0); pa.openWheel('Q'); pa.wheelSel = 2; pa.closeWheel(true); }
  const nD = (pa.marks || []).filter((m) => m.kind === 'danger').length;
  idle(92);
  const nD2 = (pa.marks || []).filter((m) => m.kind === 'danger').length;
  rows.push(`  four danger marks made, ${nD} kept; after 92 s, ${nD2} left`);
  if (nD !== 3) fails.push(`kept ${nD} danger marks, not 3`);
  if (nD2) fails.push('danger marks did not lapse');

  // a danger mark in an open room bends its path round it (when there's room to)
  const f0 = G.world.floors.get(0), g = f0.grid; // (the lobby: open floor)
  let best = null;
  for (let tries = 0; tries < 30000 && !best; tries++) {
    const ax = 12 + Math.random() * 34, az = 1 + Math.random() * 12, bx = ax + (Math.random() - 0.5) * 16, bz = az + (Math.random() - 0.5) * 16;
    const p0 = g.findPath(ax, az, bx, bz, 25000); if (!p0 || p0.length < 3) continue;
    const mid = p0[Math.floor(p0.length / 2)];
    if (Math.hypot(mid[0] - ax, mid[1] - az) < 4 || Math.hypot(mid[0] - bx, mid[1] - bz) < 4) continue;
    const ws = g.nearestWalkable(mid[0], mid[1], 0.1); if (!ws) continue;
    // open floor round the middle
    // a properly open bit of floor round the middle (a room, not a corridor), so there is a way round
    let open = 0; for (let a = 0; a < 16; a++) for (const rr of [1.5, 2.5, 3.5]) { const q = g.nearestWalkable(mid[0] + Math.cos(a * Math.PI / 8) * rr, mid[1] + Math.sin(a * Math.PI / 8) * rr, 0.1); if (q) open++; }
    if (open < 46) continue;
    best = { ax, az, bx, bz, mx: mid[0], mz: mid[1], p0 };
  }
  if (best) {
    pa.place(best.ax, 0, best.az, 0); (pa.marks || []).slice().forEach((m) => pa.dropMark(m));
    const dmk = pa.newMark('danger', best.mx, best.mz); dmk.level = 0;
    const p1 = g.findPath(best.ax, best.az, best.bx, best.bz, 25000, pa.avoidCost(best.bx, best.bz));
    const minD = (P) => Math.min(...P.map((q) => Math.hypot(q[0] - best.mx, q[1] - best.mz)));
    rows.push(`  open floor: closest pass ${minD(best.p0).toFixed(1)} m without the mark, ${p1 ? minD(p1).toFixed(1) : '-'} m with it`);
    if (!p1 || minD(p1) < 2) fails.push('the path did not bend round the danger mark');
    pa.dropMark(dmk);
  } else fails.push('NOT RUN: no open spot found to test the bend');

  // You go first: walking the corridor, it keeps ahead of you
  fresh(); pa.command('lead'); idle(1);
  let ahead = 0, n = 0, far = 0;
  for (let t = 0; t < 14; t += 1 / 30) {
    const p = G.player; p.yaw = E;
    frame(p.pos.x < 27.5 ? { KeyW: true } : {}); // (the open run ends at the furniture at x 29 since the floor got its rooms)
    if (t > 1.5 && p.pos.x < 27.5) { n++; const lead = pa.pos.x - p.pos.x; if (lead > 1) ahead++; if (lead > 7.5) far++; }
  }
  if (n < 90) fails.push(`You go first: only ${n} frames of walking to judge by`);
  rows.push(`you go first: ahead of you ${(ahead / Math.max(1, n) * 100).toFixed(0)}% of the walk, too far ahead ${far} frames, said ${said.join(',')}`);
  if (ahead / Math.max(1, n) < 0.6) fails.push('You go first: it did not keep ahead');
  if (far > 10) fails.push('You go first: it ran off too far ahead');
  // the old keys, T and Z, do nothing now
  for (const k of ['Key' + 'T', 'Key' + 'Z']) { fresh(); I.pressed[k] = true; frame({ [k]: true }); if (pa.wheelOpen) fails.push(k + ' still opens a wheel'); frame({}); }
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(r.fails.length ? 'FAIL\n- ' + r.fails.join('\n- ') : 'ok');
await close();
