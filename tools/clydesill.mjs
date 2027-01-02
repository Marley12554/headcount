// Clyde and the lift's doorway: whatever he's told, whenever, and however he feels, he's never left stood in it, and it can leave.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/clydesill.mjs [seed] [how many]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5), want = (k) => !only || only.split(',').includes(k);
const { ev, close } = await open({ w: 320, h: 180 });
let bad = 0; const must = (ok, s, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}${v === undefined || ok ? '' : ' ' + JSON.stringify(v)}`); };
await ev(() => {
  const G = __G, e = G.world.elev; G.audio.init = () => {}; G.game.startHeadless(); G.director.update = () => {}; const mo = G.monster; mo.reset(); window.moUp = mo.update.bind(mo); mo.update = () => {}; mo.active = false;
  G.game.powerOn(); G.setFlag('liftReset'); G.game.sim(0.3); const pa = G.partner; pa.enable(false); window.K = {};
  const wrong = window.wrong = []; window.log = [];
  const look = () => {
    for (const [n, b] of [['you', G.player], ['clyde', pa.enabled ? pa : null], ['it', mo.active ? mo : null]]) { if (!b) continue; const q = b.pos;
      const inShaft = q.x > 22.7 && q.x < 26.3 && q.z > 13.87 && q.z < 17.3, lv = Math.round(q.y / 4);
      if (n !== 'it' && inShaft && Math.abs(q.y - e.y) > 0.011) wrong.push([n, 'in the hoistway, not on the car', +G.t.toFixed(1), +q.y.toFixed(2), +e.y.toFixed(2)]);
      // the leaves here: across from the jamb to the gap, z 13.61 to 13.75
      const mine = e.level === lv && !e.moving ? e.gap() : 0, dx = Math.abs(q.x - 24.5); if (dx < 0.9 && Math.abs(q.y - lv * 4) < 1 && q.z > 13.61 - 0.22 && q.z < 13.75 + 0.22 && dx + 0.18 > Math.max(mine, n === 'it' ? (e.landing.get(lv).pried || 0) * 0.57 : 0)) wrong.push([n, 'a door in them', +G.t.toFixed(1), +q.x.toFixed(2), +q.z.toFixed(2), +mine.toFixed(2)]); }
  };
  // one step at 60 a second; go: where to walk to (x, z), or null
  window.step = (go = null, run = false) => { const p = G.player, I = G.input; I.keys = {}; if (go) { const dx = go[0] - p.pos.x, dz = go[1] - p.pos.z; if (Math.hypot(dx, dz) > 0.12) { p.yaw = Math.atan2(-dx, -dz); I.keys = { KeyW: true, ShiftLeft: run }; } } const y = p.yaw; G.game.sim(1 / 60, null, 1 / 60); I.pressed = {}; I.mdx = I.mdy = 0; void y; look(); };
  window.until = (f, max = 40, go = null) => { let t = 0; for (; t < max; t += 1 / 60) { if (f()) return +t.toFixed(2); step(typeof go === 'function' ? go() : go); } return null; };
  window.press = (L) => e.press(e.buttons.find((q) => q.L === L)); window.e = e; window.pa = pa; window.p = G.player; window.T = G.tower;
  window.put = (L, x, z, yaw = 0) => { G.game.tp(x, L * 4, z, yaw); };
  window.rest = (L) => { e.calls.clear(); e.level = L; e.y = L * 4; e.moving = false; e.target = null; e.state = 'idle'; e.doorT = 0; e.doorV = 0; e.rest = 0; e.pose(); for (const b of e.buttons) b.lit = 0; };
  window.clyde = (L, x, z, all = true) => { pa.enable(true); if (all) pa.map.learnAll(); pa.place(x, L * 4, z, 0); pa.setMode('follow'); pa.told(); pa.trip = null; pa.tripNo = 0; };
});
const clean = async (what) => { const w = await ev(() => { const r = { n: wrong.length, w: wrong.slice(0, 4) }; wrong.length = 0; return r; }); must(!w.n, `${what}: nobody in the doors, nobody in the hoistway`, w); };
await ev(() => {
  const X = 24.5; window.sill = () => pa.zone && Math.abs(pa.pos.y - p.pos.y) < 9 && Math.abs(pa.pos.x - X) < 0.9 + pa.r * 0.5 && pa.pos.z > 13.6 - pa.r * 0.9 && pa.pos.z < 13.78 + pa.r * 0.9;
  // one go of it: c: where he starts, his order, how he feels, an order given when he's in the doorway, where you stand in the car
  window.go = (c) => { __G.partner.tripNo = 0; rest(1); put(1, ...c.you); p.yaw = c.yaw || 0; clyde(1, ...c.him); pa.closeUntil = __G.t + 60; if (c.mode) pa.command(c.mode); e.openDoors(); const tn = c.tense; let worst = 0, run = 0, at = null, gave = false, shut = null, lastW = 0;
    for (let k = 0; k < 60 * (c.sec || 16); k++) { if (tn !== undefined) pa.tense = Math.max(pa.tense, tn); if (c.crouch) __G.input.keys = { ControlLeft: true }; const on = sill(); if (on && !gave && c.then) { gave = true; pa.command(c.then); }
      if (k === (c.press ?? 60)) press(c.to ?? 0); step(c.walk ? c.walk(k) : null); if (c.crouch) p.crouching = true;
      run = on ? run + 1 / 60 : 0; if (run > worst) { worst = run; at = [+pa.pos.x.toFixed(2), +pa.pos.z.toFixed(2), pa.mode, pa.trip && pa.trip.how, +pa.tense.toFixed(2)]; } if (e.state === 'moving' && shut === null) { shut = k / 60; lastW = pa.zone.kind; } }
    return { worst: +worst.toFixed(1), at, left: shut === null ? null : +shut.toFixed(1), he: lastW }; };
});
const you = [[24.5, 15.6], [25.6, 14.5], [23.4, 16.5], [24.5, 14.6], [25.2, 15.0]], him = [[24.5, 11], [26.2, 12.6], [22.8, 12.4], [24.8, 13.5], [24.2, 13.7], [25.1, 13.75]];
const cases = []; for (const y of you) for (const h of him) for (const m of [null, 'wait', 'hide', 'free', 'follow']) for (const t of [undefined, 0.85]) for (const then of [null, 'follow', 'wait', 'hide']) cases.push({ you: y, him: h, mode: m, tense: t, then });
// told to wait out there, and then to stay close: in he comes. And nobody has to tell him when he's following
for (const c of [{ you: [24.5, 15.6], him: [26.2, 12.6], mode: 'wait', late: 'follow' }, { you: [25.6, 14.9], him: [24.5, 13.6], mode: 'wait', late: 'follow', tense: 0.85 }, { you: [23.5, 16], him: [22.6, 12.0], mode: 'follow', crouch: true }, { you: [24.5, 15.2], him: [25.2, 13.7], mode: null, tense: 0.85, crouch: true }]) {
  const r = await ev((c) => { const L = c.late; delete c.late; c.walk = (k) => { if (L && k === 170) pa.command(L); return null; }; return go(c); }, c); must(r.he === 'elev' && r.worst < 1.7, `he's in it with you when it goes (${c.mode || 'nothing said'}${c.late ? ', then ' + c.late : ''})`, r); }
// how he stands in it: back to the wall, never facing it. You in each corner, him in first and him in second
for (const first of [false, true]) for (const y of [[23.3, 14.5], [25.7, 14.5], [23.3, 16.6], [25.7, 16.6], [24.5, 15.4]]) {
  const r = await ev(([y, first]) => { rest(1); put(1, ...(first ? [24.5, 11.5] : y)); clyde(1, ...(first ? [24.5, 15] : [24.9, 12])); if (first) { pa.setMode('wait'); } e.openDoors(); until(() => e.state === 'open'); if (first) { until(() => Math.hypot(p.pos.x - 24.5, p.pos.z - 14.6) < 0.3, 6, [24.5, 14.6]); until(() => Math.hypot(p.pos.x - y[0], p.pos.z - y[1]) < 0.35, 4, y); pa.command('follow'); } press(0);
    let nose = 0, run = 0, you = 0, door = 0, n = 0, seen = false; until(() => pa.zone.kind === 'elev', 8);
    until(() => { const fx = -Math.sin(pa.yaw), fz = -Math.cos(pa.yaw), q = pa.pos, w = Math.min(fx > 0.35 ? (26.25 - q.x) / fx : 9, fx < -0.35 ? (22.75 - q.x) / fx : 9, fz > 0.35 ? (17.25 - q.z) / fz : 9); run = w < 1.0 && pa.speed < 0.3 ? run + 1 / 60 : 0; nose = Math.max(nose, run); if (e.state === 'moving') { n++; const h = pa.yaw + pa.headYaw, ang = (x, z) => Math.abs(Math.atan2(Math.sin(h - Math.atan2(-(x - q.x), -(z - q.z))), Math.cos(h - Math.atan2(-(x - q.x), -(z - q.z))))); if (ang(p.pos.x, p.pos.z) < 0.4) you++; if (ang(24.5, 13.85) < 0.4) door++; } return e.state === 'opening' && e.level === 0; }, 30); const q = pa.pos;
    return { nose: +nose.toFixed(2), you: +(you / n).toFixed(2), door: +(door / n).toFixed(2), yaw: +(pa.yaw % 6.2832).toFixed(2), at: [+q.x.toFixed(2), +q.z.toFixed(2)], in: pa.zone.kind }; }, [y, first]);
  must(r.in === 'elev' && r.nose < 0.35, `you at ${y}, him in ${first ? 'first' : 'second'}: back to the wall`, r); console.log('      ', JSON.stringify(r)); }
// off it with you, on every floor it goes to: whatever he was told on the way, whether you walk or run, and whatever he was after before
for (const L of await ev(() => T.LIFT)) for (const o of [null, 'follow', 'free', 'search', 'hide', 'wait', 'lead']) for (const fast of [false, true]) {
  const r = await ev(([L, o, fast]) => { const from = L === 0 ? 1 : 0; rest(from); put(from, 25.4, 15); clyde(from, 24.5, 15.6); until(() => pa.trip && pa.trip.how === 'ride', 5); if (fast) pa.trip.to = from; e.goTo(L); until(() => e.moving, 20); if (o) pa.command(o); until(() => e.level === L && e.state === 'open', 40);
    const went = until(() => p.pos.z < 13.3, 8, [24.5, 12.6]); let t = 0, his = null, pts = [[24.5, 11.4], [fast ? 27.5 : 21.5, 10.8]], i = 0; const late = o === 'wait' || o === 'hide'; let called = false;
    for (; t < 30; t += 1 / 60) { if (i < 2 && Math.hypot(p.pos.x - pts[i][0], p.pos.z - pts[i][1]) < 0.3) i++; step(i < 2 ? pts[i] : null, fast); if (late && !called && t > 3.2) { called = true; pa.command('follow'); } if (pa.zone.kind === 'floor' && pa.pos.z < 13.2) { his = t; break; } }
    return { L, o, fast, went, his: his === null ? null : +his.toFixed(1), called, mode: pa.mode, trip: pa.trip && { ...pa.trip } }; }, [L, o, fast]);
  const late = r.o === 'wait' || r.o === 'hide'; must(r.his !== null && r.his < (late ? 10 : 3.6), `floor ${L}, ${o || 'nothing said'}, you ${fast ? 'run' : 'walk'}: he's off ${r.his} s after you${late ? ' (told to stay in, then called at 3.2 s)' : ''}`, r); }
let seed = +(process.argv[2] || 1); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const N = +(process.argv[3] || 40); let n = 0, over = 0;
for (let i = 0; i < N; i++) { const c = cases[Math.floor(rnd() * cases.length)]; if (rnd() < 0.3) c.crouch = true; const r = await ev((c) => go(c), c); n++; if (r.worst > 1.6 || r.left === null || r.left > 13) { over++; console.log(JSON.stringify(c), '\n      ', JSON.stringify(r)); } }
must(!over, `${n} times you were in the car and he was about: never more than 1.6 s in its doorway, and it left`, over);
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
