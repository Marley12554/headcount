// Does Clyde find his own way to you, or walk in your footsteps? You walk set routes (loops outside, in through the side
// door, both stairwells, halls and doors, stood still); for each: how much of his walk is on ground you had already
// walked (within 0.3 m of your line), how far off he is, and whether he's with you soon after you stop. No jumps allowed.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/clydepath.mjs [only=1,2,...]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(String(k));
const { ev, close } = await open({ w: 640, h: 360 });
await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9;
  const P = window.__P = {}, p = G.player, pa = G.partner, ext = G.world.ext;
  P.quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; };
  P.start = (px, py, pz, cx, cz) => { P.quiet(); pa.enable(true); pa.searchCool = 1e9; G.game.tp(px, py, pz, 0, 0); p.vel.set(0, 0); p.stamina = 1; pa.memory.clear(); pa.lockedDoors = new Set(); pa.place(cx, py, cz, 0); pa.setMode('follow'); P.mine = []; P.his = []; P.gap = []; P.jumps = 0; P.T = 0; P.still = 0; P.stillMax = 0; };
  P.frame = (keys = {}) => {
    const x0 = pa.pos.x, z0 = pa.pos.z, y0 = pa.pos.y; p.stamina = 1; pa.searchCool = 1e9;
    G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; P.T += 1 / 30;
    if (Math.hypot(pa.pos.x - x0, pa.pos.z - z0) > 0.6 || Math.abs(pa.pos.y - y0) > 1.2) P.jumps++;
    const a = P.mine[P.mine.length - 1]; if (!a || Math.hypot(a[0] - p.pos.x, a[2] - p.pos.z, a[1] - p.pos.y) > 0.12) P.mine.push([p.pos.x, p.pos.y, p.pos.z, P.T]);
    const b = P.his[P.his.length - 1]; if (!b || Math.hypot(b[0] - pa.pos.x, b[2] - pa.pos.z, b[1] - pa.pos.y) > 0.25) P.his.push([pa.pos.x, pa.pos.y, pa.pos.z, P.T]);
    const d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z, pa.pos.y - p.pos.y); P.gap.push(d);
    P.still = d > 7 && pa.speed < 0.3 ? P.still + 1 / 30 : 0; P.stillMax = Math.max(P.stillMax, P.still);
  };
  P.idle = (s, until) => { let t = 0; for (; t < s; t += 1 / 30) { P.frame({}); if (until && until()) break; } return t; };
  P.go = (x, z, run = false, sec = 12, tol = 0.3) => { for (let t = 0; t < sec; t += 1 / 30) { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < tol) return true; p.yaw = Math.atan2(-dx, -dz); P.frame(run ? { KeyW: true, ShiftLeft: true } : { KeyW: true }); P.doors(); } P.missed = (P.missed || 0) + 1; return false; };
  P.doors = () => { const z = p.zone; const L = Math.round(p.pos.y / 4), f = G.world.floors.get(L); const ds = [...(f ? f.doors : [])]; for (const s of G.world.stairs) { const d = s.door(L); if (d) ds.push(d); } for (const d of ds) if (!d.isOpen && !d.lock && Math.hypot(d.mid.x - p.pos.x, d.mid.z - p.pos.z) < 1.3) d.open(p.pos.x, p.pos.z, 1); void z; };
  P.floorGo = (x, z, run) => { const g = p.zone.floor.grid, q = g.findPath(p.pos.x, p.pos.z, x, z, 60000); if (!q) { P.missed = (P.missed || 0) + 1; return false; } for (const [a, b] of q.slice(1)) P.go(a, b, run, 8, 0.25); return true; };
  // up or down stairwell st (drawn coordinates turned by it) from storey a to b
  P.flights = (st, a, b, run) => { const step = b > a ? 1 : -1, U = [[21.65, 19.6], [21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]], D = [[19.35, 19.6], [19.35, 18.0], [19.35, 14.5], [21.65, 14.5], [21.65, 19.3]]; for (let k = a; k !== b; k += step) for (const [x, z] of step > 0 ? U : D) P.go(st.X(x), st.Z(z), run, 8, 0.25); P.go(...st.landPt, run, 6, 0.3); };
  P.report = (name, settle) => {
    let on = 0, n = 0; for (const h of P.his) { n++; if (P.mine.some((m) => m[3] < h[3] - 0.4 && Math.abs(m[1] - h[1]) < 0.5 && Math.hypot(m[0] - h[0], m[2] - h[2]) < 0.3)) on++; }
    const g = [...P.gap].sort((a, b) => a - b), end = P.gap[P.gap.length - 1];
    const r = { name, walked: n * 0.25, on: Math.round(100 * on / (n || 1)), mid: +g[g.length >> 1].toFixed(1), far: +g[g.length - 1].toFixed(1), end: +end.toFixed(1), settle: +settle.toFixed(1), jumps: P.jumps, still: +P.stillMax.toFixed(1), missed: P.missed || 0, at: `${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.zone.kind} ${pa.mode}`, me: `${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}` };
    P.missed = 0; return r;
  };
  P.near = () => Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 4 && Math.abs(pa.pos.y - p.pos.y) < 1.5;
  P.ext = ext;
});
let bad = 0;
const show = (r) => { const f = []; if (r.jumps) f.push('jumped'); if (r.end > 5.5) f.push('not with you'); if (r.still > 4) f.push(`stood ${r.still} s far from you`); if (r.max !== undefined && r.on > r.max) f.push('in your footsteps'); if (f.length) bad++;
  console.log(`${f.length ? 'FAIL' : 'ok  '} ${r.name}: ${r.on}% in your steps (walked ${r.walked.toFixed(0)} m), usually ${r.mid} m off, at most ${r.far}; ${r.settle} s to join you, ${r.end} m${r.missed ? `; you missed ${r.missed} points` : ''}${f.length ? ' | ' + f.join(', ') + ' | he ' + r.at + ', you ' + r.me : ''}`); };
for (const run of [false, true]) if (want(1)) show(await ev((run) => { const P = __P, e = P.ext; P.start(24, e.ground(24, -34) + 0.05, -34, 26, -34); let s = 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 26; k++) P.go(20 + Math.cos(k * 0.8 * (k > 13 ? -1 : 1)) * (2 + R() * 4), -35 + Math.sin(k * 0.8 * (k > 13 ? -1 : 1)) * (2 + R() * 3), run, 5, 0.5);
  P.go(24, -30, run); P.go(40, -23, run); P.go(51, -6, run, 16); const t = P.idle(12, P.near); return { ...P.report('loops outside, ' + (run ? 'running' : 'walking'), t), max: 45 }; }, run));
if (want(2)) show(await ev(() => { const P = __P, G = __G, e = P.ext; const f = G.world.floors.get(0); f.unseal && f.unseal(); const sd = e.sideDoor; if (sd && !sd.door.isOpen) sd.door.open(50, 8.5, 1, true); P.start(52, e.ground(52, -6) + 0.05, -6, 53, -8); P.go(50.5, 3); P.go(49.5, 8.5); P.go(44, 8.5); P.go(41, 8.6); const t = P.idle(12, P.near); return P.report('in by the side door', t); }));
for (const [i, L] of [[0, [0, -2]], [0, [-2, 0]], [0, [10, 7]], [1, [0, -2]], [1, [-2, 0]]]) if (want(3)) for (const run of [false, true]) show(await ev(({ i, L, run }) => { const P = __P, G = __G, st = G.world.stairs[i].place, [a, b] = L; for (const s of G.world.stairs) for (const d of s.doors.values()) { d.lock = null; }
  P.start(st.floorPt[0] + st.out * 1.2, a * 4, st.floorPt[1], st.floorPt[0] + st.out * 2.6, st.floorPt[1]); P.go(...st.mouth, run); P.go(...st.landPt, run); P.flights(st, a, b, run); P.go(...st.mouth, run); P.go(st.floorPt[0] + st.out * 1.4, st.floorPt[1], run, 5); const g = P.idle(15, () => P.near() && G.partner.zone.kind === 'floor'); return P.report(`stair ${st.id}, ${a} to ${b}, ${run ? 'running' : 'walking'}`, g); }, { i, L, run }));
if (want(4)) for (const [L, pts] of [[-1, [[12, 30], [35, 28], [30, 11], [12, 11]]], [-2, [[12, 30], [36, 28], [32, 11], [10, 11]]], [7, [[12, 30], [36, 28], [32, 11], [10, 11]]]]) show(await ev(({ L, pts }) => { const P = __P, G = __G, g = G.world.floors.get(L).grid, w = (x, z) => { const q = g.nearestWalkable(x, z, 4); return q ? [(q[0] + 0.5) * 0.2, (q[1] + 0.5) * 0.2] : null; }; const A = w(...pts[0]), c = w(A[0] + 1.5, A[1]); P.start(A[0], L * 4, A[1], ...c); for (const q of [...pts.slice(1), pts[0]]) { const b = w(...q); if (b) P.floorGo(...b); } const t = P.idle(12, P.near); return P.report(`halls and doors, floor ${L}`, t); }, { L, pts }));
if (want(5)) { const r = await ev(() => { const P = __P, G = __G, pa = G.partner, e = P.ext; P.start(24, e.ground(24, -34) + 0.05, -34, 26, -34); const heads = [], spots = new Set(); for (let t = 0; t < 60; t += 1 / 30) { P.frame({}); heads.push(pa.yaw + pa.headYaw); if (pa.speed < 0.2) spots.add(pa.pos.x.toFixed(0) + ',' + pa.pos.z.toFixed(0)); } const span = new Set(heads.map((h) => Math.round(((h % 6.283) + 6.283) % 6.283 / 0.5))).size; return { ...P.report('you stand still a minute outside', 0), span, spots: spots.size }; }); show(r); console.log(`     looked ${r.span} of 13 ways, stood in ${r.spots} places`); }
if (want(6)) show(await ev(() => { const P = __P, G = __G, e = G.world.elev, p = G.player, pa = G.partner; P.start(24.5, 0, 11.5, 25.5, 10.5); e.level = 0; e.y = 0; e.state = 'open'; e.openTimer = 30; e.doorT = 1; for (let k = 0; k < 6; k++) P.frame({}); P.go(24.5, 15.6, false, 6); const t = P.idle(8, () => pa.zone.kind === 'elev'); const inn = pa.zone.kind === 'elev' && p.zone.kind === 'elev'; e.state = 'open'; e.openTimer = 30; P.go(24.5, 10.5, false, 6); P.idle(8, () => pa.zone.kind === 'floor' && P.near()); return { ...P.report('in and out of the lift, ' + (inn ? 'he got in with you' : 'HE DID NOT GET IN'), t) }; }));
await close(); if (bad) { console.log(bad + ' FAIL'); process.exitCode = 1; } else console.log('PASS');
