// The second stairwell (Stair B, south-west corner; see StairPlace in world/mapdraw.js), as everything that uses stairs sees it.
//   1 you walk it from B2 to the top and back, and in and out of its doors   2 what's drawn and which stairwell you're in
//   3 routes: the nearer stairwell, one named, one ruled out, out of one and into the other   4 sound   5 sight
//   6 the thing walks it, both ways, without ever leaving the ground or jumping   7 Clyde follows you through it, and goes first
//   8 early on it leaves by the stairwell you are not in   9 Clyde keeps off the stairs he saw it on
// usage: npm run dev && CHROME_PATH=... node tools/stairb.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 480, h: 270 });
let failed = 0;
const part = async (k, name, fn) => { if (!want(k)) return; const r = await ev(fn).catch((e) => ({ rows: [], fails: ['threw: ' + e.message.slice(0, 600)] })); r.rows.forEach((s) => console.log('  ' + s)); if (r.fails.length) failed++; console.log(`== ${k} ${name}: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`); };
await ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.world.floors.get(0).sealInstant();
  const P = window.__P = {}, [A, B] = G.world.stairs.map((s) => s.place); P.A = A; P.B = B;
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.quiet(); if (G.partner) G.partner.enable(false);
  P.place = (x, y, z, yaw = 0) => { G.game.tp(x, y, z, yaw, 0); G.player.vel.set(0, 0); G.player.stamina = 1; };
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  P.idle = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { P.frame({}); if (until && until()) return t; } return null; };
  P.walkTo = (x, z, tol = 0.3, maxSec = 20) => { const p = G.player; let t = 0, best = 1e9, st = 0; while (t < maxSec) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < tol) return true; if (d < best - 0.02) { best = d; st = 0; } else st += 1 / 30; if (st > 3) return false; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true }); t += 1 / 30; } return false; };
  // local (Stair A's) points, walked in stairwell s
  P.flight = (s, up) => { for (const [x, z] of up ? [[21.65, 19.4], [21.65, 18], [21.65, 14.6], [19.35, 14.6], [19.35, 19.2]] : [[19.35, 19.4], [19.35, 18], [19.35, 14.6], [21.65, 14.6], [21.65, 19.2]]) if (!P.walkTo(s.X(x), s.Z(z))) return false; return true; };
  P.at = () => { const p = G.player.pos; return `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`; };
});

await part(1, 'you walk it', () => {
  const G = __G, { B, place, walkTo, flight, at, idle } = __P, rows = [], fails = [], p = G.player;
  place(...[B.landPt[0], -8, B.landPt[1]]); idle(0.3);
  const TOP = B.max;
  for (let L = -2; L < TOP; L++) { if (!flight(B, true)) { fails.push(`stuck going up from ${L} at ${at()}`); break; } if (Math.abs(p.pos.y - (L + 1) * 4) > 0.05) fails.push(`one flight up from ${L} is y ${p.pos.y}`); }
  rows.push('top ' + at());
  for (let L = TOP; L > -2; L--) { if (!flight(B, false)) { fails.push(`stuck going down from ${L} at ${at()}`); break; } if (Math.abs(p.pos.y - (L - 1) * 4) > 0.05) fails.push(`one flight down from ${L} is y ${p.pos.y}`); }
  rows.push('bottom ' + at());
  for (const L of [-2, -1, 0, 3, 7, 10, 14, 18]) {
    const d = B.door(L); if (!d) { fails.push('no door on ' + L); continue; }
    if (d.lock && L < 1) fails.push(`the door on ${L} is locked`); d.lock = null; // (the locks above have their own check, stairlocks.mjs)
    place(B.floorPt[0] + B.out * 1.4, L * 4, B.floorPt[1], Math.PI / 2); idle(0.2); d.open(p.pos.x, p.pos.z, 1.5, false); idle(1);
    if (!walkTo(...B.landPt)) fails.push(`can't walk in on ${L}: ${at()}`); if (p.zone.kind !== 'stair' || p.zone.stair !== B) fails.push(`in on ${L} but the game has you in ${p.zone.kind}`);
    d.close ? d.close() : 0; idle(1.5); d.open(p.pos.x, p.pos.z, 1.5, false); idle(1);
    if (!walkTo(B.floorPt[0] + B.out * 1.6, B.floorPt[1])) fails.push(`can't walk out on ${L}: ${at()}`); if (p.zone.kind !== 'floor' || p.zone.level !== L) fails.push(`out on ${L} but the game has you in ${p.zone.kind} ${p.zone.level}`);
  }
  for (const L of [1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 15, 16, 17]) { const d = B.door(L); if (!d || !d.lock || d.lock.type !== 'never') fails.push(`the door on ${L}, which has no floor behind it, isn't sealed`); }
  // nothing pushes you through a wall: every point you can be pushed to is inside the shaft
  for (let y = -8; y <= TOP * 4; y += 2) for (let x = B.x0 - 0.3; x < B.x1 + 0.3; x += 0.3) for (let z = B.z0 - 0.3; z < B.z1 + 0.3; z += 0.3) { const [a, b] = B.well.collide(x, z, 0.3, y); if (a < B.x0 - 1.2 || a > B.x1 + 1.2 || b < B.z0 || b > B.z1) { fails.push(`pushed out of the shaft at ${x.toFixed(1)},${y},${z.toFixed(1)}`); return { rows, fails }; } }
  return { rows, fails };
});

await part(2, "what's drawn, and which stairwell", () => {
  const G = __G, { A, B, place, idle, frame } = __P, rows = [], fails = [], chk = (n, got, exp) => { if (got !== exp) fails.push(`${n}: ${got}, should be ${exp}`); };
  for (const s of [A, B]) for (const d of s.well.doors.values()) if (d.isOpen) d.close();
  place(10, 0, 31); idle(2.5); const see = () => [A.well.group.visible, B.well.group.visible].join();
  chk('in the hall, 6 m off, doors shut, neither in sight', G.world.stairSeen(A), false);
  place(...[B.landPt[0], 0, B.landPt[1]]); idle(0.2); chk('on its landing: A,B drawn', see(), 'false,true'); chk('lobby drawn', G.world.floors.get(0).group.visible, false);
  place(...[A.landPt[0], 0, A.landPt[1]]); idle(0.2); chk("on Stair A's landing: A,B drawn", see(), 'true,false');
  place(B.floorPt[0] + B.out, 0, B.floorPt[1], Math.PI / 2); B.door(0).open(G.player.pos.x, G.player.pos.z, 2, true); idle(1); chk('at its open door: A,B drawn', see(), 'false,true');
  B.door(0).close(); idle(2);
  const f = A.well.fixtures.length, b = B.well.fixtures.length; rows.push(`${f} lights in A, ${b} in B`);
  chk('exit shutter down after the lockdown', B.well.exitShutter.visible, true);
  return { rows, fails };
});

await part(3, 'routes', async () => {
  const G = __G, { A, B } = __P, rows = [], fails = [], mo = G.monster, br = mo.brain;
  const legsFrom = (L, x, z, dest, stairs = null, y = null) => { mo.active = true; mo.appear(L, x, z, 0); br.where = 'floor'; if (y !== null) { br.where = 'stair'; mo.level = null; mo.pos.set(x, y, z); } br.goOpts = { stairs }; return br.planLegs(dest); };
  const wells = (r) => r ? [...new Set(r.filter((w) => w.kind === 'stair').map((w) => (B.inside(w.x, w.z, 0.1) ? 'B' : 'A')))].join('') : 'none';
  const T = (n, r, exp) => { const g = wells(r); rows.push(`${n}: ${g}, ${r ? r.length : 0} legs`); if (g !== exp) fails.push(`${n}: went by ${g}, should be ${exp}`); };
  T('lobby hall west to B1 south-west', legsFrom(0, 8, 31, { where: 'floor', level: -1, x: 9, z: 26 }), 'B');
  T('lobby by the lifts to B1 by the lifts', legsFrom(0, 20, 10.5, { where: 'floor', level: -1, x: 20, z: 8 }), 'A');
  T('lobby hall west to floor 8', legsFrom(0, 8, 31, { where: 'floor', level: 7, x: 20, z: 10 }), 'A');
  T('B2 stair lobby to the lobby hall', legsFrom(-2, 8, 30, { where: 'floor', level: 0, x: 8, z: 31 }), 'B');
  T('the same, only by A', legsFrom(-2, 8, 30, { where: 'floor', level: 0, x: 8, z: 31 }, { via: A }), 'A');
  T('the same, B ruled out', legsFrom(-2, 8, 30, { where: 'floor', level: 0, x: 8, z: 31 }, { cost: (s) => (s === B ? Infinity : 0) }), 'A');
  T('the same, B 200 m dearer', legsFrom(-2, 8, 30, { where: 'floor', level: 0, x: 8, z: 31 }, { cost: (s) => (s === B ? 200 : 0) }), 'A');
  T('lifts on B1 to the lobby, A ruled out', legsFrom(-1, 20, 8, { where: 'floor', level: 0, x: 20, z: 10.5 }, { cost: (s) => (s === A ? Infinity : 0) }), 'B');
  T("on Stair B's B1 landing to Stair A's lobby landing", legsFrom(-1, B.landPt[0], B.landPt[1], { where: 'stair', level: 0, stair: A }, null, -4), 'BA');
  T("to Stair B's landing from the lobby", legsFrom(0, 20, 10.5, { where: 'stair', level: 0, stair: B }), 'B');
  T('on Stair B to floor 8', legsFrom(0, B.landPt[0], B.landPt[1], { where: 'floor', level: 7, x: 8, z: 30 }, null, 0), 'B');
  // a route by B is a route by A turned half round: the flights point for point
  const f = (s) => { const r = legsFrom(-2, ...s.floorPt, { where: 'floor', level: 0, x: s.floorPt[0], z: s.floorPt[1] }, { via: s }); return r.filter((w) => w.kind === 'stair').map((w) => [s.X(w.x).toFixed(2), w.y, s.Z(w.z).toFixed(2)].join()).join(' '); };
  if (f(A) !== f(B)) fails.push('the flights in B are not those of A turned');
  __P.quiet(); return { rows, fails };
});

await part(4, 'sound', () => {
  const G = __G, { A, B } = __P, rows = [], fails = [], mo = G.monster, br = mo.brain;
  const inWell = (s, L) => { mo.active = true; mo.appear(0, 20, 10.5, 0); br.where = 'stair'; mo.level = null; mo.pos.set(s.landPt[0], L * 4, s.landPt[1]); };
  const n = (s, L, r = 8, kind = 'step') => ({ x: s.landPt[0], y: L * 4, z: s.landPt[1], level: L, r, kind });
  const T = (name, got, exp) => { rows.push(`${name}: ${got}`); if (!!got !== exp) fails.push(name); };
  inWell(B, 0); T('on B, a step one floor down in B: heard', br.hears(n(B, -1)), true); T('on B, the same step in A: not', br.hears(n(A, -1)), false);
  inWell(A, 0); T('on A, a step in B: not', br.hears(n(B, 0)), false); T('on A, a step in A: heard', br.hears(n(A, -1)), true);
  mo.appear(0, 8, 31, 0); br.where = 'floor'; T('in the hall by B, someone on its landing: heard', br.hears(n(B, 0, 9)), true); T('in the hall by B, a step on A: not', br.hears(n(A, 0, 9)), false);
  __P.quiet(); return { rows, fails };
});

await part(5, 'sight', () => {
  const G = __G, { A, B, idle, place } = __P, rows = [], fails = [], br = G.monster.brain, T3 = G.THREE;
  place(10, 0, 31); const T = (name, got, exp) => { rows.push(`${name}: ${got}`); if (!!got !== exp) fails.push(name); };
  const hall = new T3.Vector3(B.floorPt[0] + 2.5, 1.5, B.floorPt[1]), land = new T3.Vector3(B.landPt[0], 1.5, B.landPt[1]), below = new T3.Vector3(B.X(19.35), -1, B.Z(14.6));
  const F = { where: 'floor', level: 0 }, S = (L) => ({ where: 'stair', level: L, stair: B }), d = B.door(0);
  if (d.isOpen) d.close(); idle(2.5); T('through the shut door, not at the window', br.lineClear(hall, F, new T3.Vector3(B.landPt[0], 0.4, B.landPt[1]), S(0), {}), false);
  d.open(hall.x, hall.z, 3, true); idle(1.5); T('through the open door', br.lineClear(hall, F, land, S(0), {}), true); T('through the open door, down a flight', br.lineClear(hall, F, below, S(0), {}), false);
  d.close(); idle(2); return { rows, fails };
});

await part(6, 'the thing walks it', () => {
  const G = __G, { A, B, place } = __P, rows = [], fails = [], mo = G.monster, br = mo.brain;
  const go = (name, L, x, z, dest, stairs, maxSec = 120) => {
    __P.quiet(); place(30, 40, 9); mo.active = true; mo.appear(L, x, z, 0); br.where = 'floor';
    let jump = 0, off = 0, wells = new Set(), t = 0; const last = mo.pos.clone();
    if (!br.go(dest, { speed: 1.6, stairs })) { fails.push(name + ': no way'); return; }
    for (; t < maxSec; t += 1 / 30) {
      const more = br.walk(1 / 30); G.world.update(1 / 30); G.t += 1 / 30;
      const d = Math.hypot(mo.pos.x - last.x, mo.pos.z - last.z, mo.pos.y - last.y); if (d > 0.35) jump = Math.max(jump, d); last.copy(mo.pos);
      if (br.where === 'stair') { const s = br.stair; wells.add(s.id); for (let q = 0.6; !s.inside(mo.pos.x, mo.pos.z, q); q += 0.2) off = Math.max(off, q); }
      if (!more || br.li >= br.legs.length) break;
    }
    const end = Math.hypot(mo.pos.x - (dest.x ?? mo.pos.x), mo.pos.z - (dest.z ?? mo.pos.z)), lv = Math.round(mo.pos.y / 4);
    rows.push(`${name}: ${t.toFixed(0)} s by ${[...wells].join('')}, ends ${end.toFixed(1)} m off on ${lv}, out through the door ${off.toFixed(1)} m before it counts as on the floor`);
    if (end > 1 || lv !== dest.level) fails.push(`${name}: stopped at ${mo.pos.x.toFixed(1)},${mo.pos.y.toFixed(1)},${mo.pos.z.toFixed(1)} leg ${br.li}/${br.legs && br.legs.length}`);
    if (jump) fails.push(`${name}: jumped ${jump.toFixed(2)} m in one step`); if (off > 2.8) fails.push(`${name}: ${off.toFixed(1)} m outside the shaft while on the stairs`);
    return wells;
  };
  go('lobby hall to B2', 0, 8, 31, { where: 'floor', level: -2, x: 8, z: 30 });
  go('B2 to B1', -2, 8, 30, { where: 'floor', level: -1, x: 9, z: 26 });
  go('B1 up to the lobby', -1, 9, 26, { where: 'floor', level: 0, x: 12, z: 31 });
  go('lobby up to floor 8', 0, 8, 31, { where: 'floor', level: 7, x: 8.2, z: 24 }, null, 200);
  go('floor 8 to floor 4', 7, 8.2, 24, { where: 'floor', level: 3, x: 10, z: 28.5 });
  go('floor 4 to floor 11, round the closed-in rooms', 3, 10, 28.5, { where: 'floor', level: 10, x: 12, z: 34.9 }, null, 200);
  go('floor 11 to floor 15', 10, 12, 34.9, { where: 'floor', level: 14, x: 9, z: 30 });
  go('floor 15 to floor 19', 14, 9, 30, { where: 'floor', level: 18, x: 9, z: 27 });
  go('Stair A still: lobby to B1', 0, 15, 21, { where: 'floor', level: -1, x: 15, z: 21 }, { via: A });
  __P.quiet(); return { rows, fails };
});

await part(7, 'Clyde', () => {
  const G = __G, { B, place, idle, walkTo, flight } = __P, rows = [], fails = [], pa = G.partner, p = G.player;
  __P.quiet(); pa.enable(true); pa.searchCool = 1e9;
  place(B.floorPt[0] + 1.6, 0, B.floorPt[1], Math.PI / 2); pa.place(9, 0, 30.5, 0); pa.setMode('follow'); idle(0.5);
  B.door(0).open(p.pos.x, p.pos.z, 1.5, false); idle(1);
  if (!walkTo(...B.landPt) || !flight(B, false)) fails.push('you got stuck going down');
  B.door(-1).open(p.pos.x, p.pos.z, 1.5, false); idle(1); if (!walkTo(9, 27)) fails.push('you got stuck coming out on B1');
  const t = idle(40, () => pa.zone && pa.zone.kind === 'floor' && pa.zone.level === -1 && Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 5);
  rows.push(`follows you down: ${t === null ? 'never' : t.toFixed(0) + ' s after you'} (${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.zone && pa.zone.kind} ${pa.mode})`); if (t === null) fails.push('Clyde never followed you down Stair B');
  // on its landing, looking down: he goes first
  const on = (L) => pa.zone && pa.zone.kind === 'stair' && Math.abs(pa.pos.y - L * 4) < 0.4 && Math.hypot(pa.pos.x - B.landPt[0], pa.pos.z - B.landPt[1]) < 1.6;
  place(B.landPt[0] - 0.3, 0, B.landPt[1], Math.PI); p.pitch = -0.6; pa.place(B.landPt[0] - 1, 0, B.landPt[1] - 0.3, 0); pa.setMode('follow'); idle(0.5); p.pitch = -0.6; p.fwd.set(0, -0.56, 0.83); pa.command('lead');
  const t2 = idle(25, () => on(-1)); rows.push(`goes first, down: ${t2 === null ? 'never' : t2.toFixed(0) + ' s'}`); if (t2 === null) fails.push(`he never went down first (${pa.mode} ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)})`);
  // facing the lobby door from the landing: through it
  place(B.X(20.2), 0, B.Z(20.7), -Math.PI / 2); pa.place(B.X(20.9), 0, B.Z(19.9), -Math.PI / 2); pa.setMode('follow'); idle(0.5); p.yaw = -Math.PI / 2; p.pitch = -0.15; p.fwd.set(0.99, -0.15, 0); pa.command('lead');
  const t3 = idle(25, () => pa.zone && pa.zone.kind === 'floor' && pa.zone.level === 0); rows.push(`goes first, through the lobby door: ${t3 === null ? 'never' : t3.toFixed(0) + ' s'}`); if (t3 === null) fails.push(`he never went through the door first (${pa.mode} ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)})`);
  // off floor 4 with you, by the door that only opens from the floor
  place(B.floorPt[0] + 1.6, 12, B.floorPt[1], Math.PI / 2); pa.place(9, 12, 28.6, 0); pa.setMode('follow'); idle(0.5); B.door(3).lock = null; B.door(3).open(p.pos.x, p.pos.z, 1.5, false); idle(1);
  if (!walkTo(...B.landPt) || !flight(B, false)) fails.push('you got stuck going down from 4');
  const t4 = idle(40, () => pa.zone && pa.zone.kind === 'stair' && Math.hypot(pa.pos.x - p.pos.x, pa.pos.y - p.pos.y, pa.pos.z - p.pos.z) < 4); rows.push(`follows you off floor 4: ${t4 === null ? 'never' : t4.toFixed(0) + ' s after you'}`); if (t4 === null) fails.push(`Clyde never followed you off floor 4 (${pa.mode} ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)})`);
  pa.enable(false); return { rows, fails };
});
// early on, when it keeps out of your way: it leaves by the stairwell you're not in, and only minds the one you are in
await part(8, 'it slips off by the other one', () => {
  const G = __G, { A, B, place } = __P, rows = [], fails = [], mo = G.monster, br = mo.brain, p = G.player;
  let a = 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  G.flags.power = false; G.director.canHunt = () => false; if (!br.shy) fails.push('not keeping out of the way');
  // you come down one stairwell to B1 and out of its door; it is between the two
  const run = (you, L, seed, mx, mz) => {
    a = seed; __P.quiet(); G.director.canHunt = () => false; mo.active = true; place(you.landPt[0], (L + 1) * 4, you.landPt[1]); mo.appear(L, mx, mz, 0); br.where = 'floor'; br.k.near = {}; br.k.belief = null; br.k.pin = null; br.setPlan('roam', 'test', { force: true }); br.pd.pause = 60;
    __P.flight(you, false); const d = you.door(L); d.open(p.pos.x, p.pos.z, 1.5, false); __P.idle(0.8); __P.walkTo(you.floorPt[0] + you.out * 1.5, you.floorPt[1]);
    let by = null; const seenBy = () => { if (br.where === 'stair') by = br.stair.id; else if (br.where === 'shaft') by = 'lift'; return !!by; };
    for (let t = 0; t < 40 && !seenBy(); t += 1 / 30) __P.frame({}); d.close(); return by || 'stayed';
  };
  for (const [you, not] of [[A, 'A'], [B, 'B']]) {
    const got = {}; for (const L of [-1, 0]) for (let s = 1; s <= 4; s++) { const q = G.world.floors.get(L).grid.nearestWalkable(12, 27.5, 4); const by = run(you, L, s * 77, (q[0] + 0.5) * 0.2, (q[1] + 0.5) * 0.2); got[by] = (got[by] || 0) + 1; }
    rows.push(`you come out of ${you.id}: it left by ${JSON.stringify(got)}`); if (got[not]) fails.push(`met you on stairwell ${not} ${got[not]} times`);
    if (!got[not === 'A' ? 'B' : 'A']) fails.push(`never took the other stairwell with you at ${not}`);
  }
  // on a landing itself: someone below in the same shaft matters, someone in the other doesn't
  for (const s of [A, B]) {
    __P.quiet(); mo.active = true; mo.appear(0, 20, 10.5, 0); br.where = 'stair'; mo.level = null; mo.pos.set(s.landPt[0], 0, s.landPt[1]); br.k.near = {}; br.k.belief = null; G.noises.length = 0; p.pos.set(40, 0, 30); 
    const T = (o) => { br.setPlan('roam', 'test', { force: true }); br.pd.pause = 60; br.k.near = { player: { who: 'player', where: 'stair', stair: o, level: -1, x: o.landPt[0], y: -4, z: o.landPt[1], t: G.t, vx: 0, vz: 0, how: 'heard' } }; br.decide(); return br.plan === 'avoid'; };
    const same = T(s), other = T(s === A ? B : A); rows.push(`on ${s.id}: someone below it ${same}, someone in the other ${other}`); if (!same || other) fails.push(`on ${s.id}: minds the wrong one`);
  }
  G.flags.power = true; __P.quiet(); return { rows, fails };
});

await part(9, 'Clyde keeps off the stairs it was on', () => {
  const G = __G, { A, B, place } = __P, rows = [], fails = [], pa = G.partner; __P.quiet(); pa.enable(true); place(9, -4, 26.5);
  const by = (seen, x, z, to) => { pa.memory.clear(); pa.map.learnAll(); if (seen) pa.memory.sighting(0, ...seen.floorPt, 'roam'); pa.place(x, 0, z, 0); pa.lastSawP = null; pa.startSeek(to, null); pa.doSeek(1 / 30); const w = (pa.route || []).find((q) => q.kind === 'stair'); pa.setMode('wait'); return w ? (B.inside(w.x, w.z, 0.1) ? 'B' : 'A') : 'none'; };
  const near = { level: -1, x: 9, z: 26.5 }, far = { level: -1, x: 20, z: 8 };
  for (const [n, got, exp] of [['nothing seen, by the hall', by(null, 8, 31, near), 'B'], ['seen at B', by(B, 8, 31, near), 'A'], ['nothing seen, by the lifts', by(null, 20, 10.5, far), 'A'], ['seen at A', by(A, 20, 10.5, far), 'B']]) { rows.push(`${n}: goes by ${got}`); if (got !== exp) fails.push(`${n}: went by ${got}, should be ${exp}`); }
  pa.memory.clear(); pa.enable(false); return { rows, fails };
});
console.log(failed ? `${failed} FAILED` : 'all ok');
await Promise.race([close(), new Promise((r) => setTimeout(r, 1500))]);
process.exit(failed ? 1 : 0);
