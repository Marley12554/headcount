// The elevator: its doors (how long they take, that they shut all the way, wait for whoever's in them, and never go through anybody), the
// ride (you, Clyde and the floor move as one, and you walk in it as you do on a floor), and Clyde using it: with you, after you, by himself.
// Every frame of all of it: nobody's in the hoistway without the car under them, and no leaf of the doors is in anybody.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/lift.mjs [only=doors,ride,with,after,alone,left,save,mo]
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
if (want('doors')) { console.log('the doors:');
  const r = await ev(() => { const o = {}; rest(0); put(0, 24.5, 11.5); e.call(0, e.landing.get(0)); o.opens = until(() => e.state === 'open'); o.gap = e.gap(); o.stands = until(() => e.state === 'closing'); o.shuts = until(() => e.state === 'idle'); o.shut = e.doorT;
    // stood in the car, nothing pressed
    e.call(0, e.landing.get(0)); until(() => e.state === 'open'); until(() => p.pos.z > 15.4, 6, [24.5, 15.6]); o.inside = until(() => e.state === 'idle', 30); o.inShut = e.doorT; o.zone = p.zone.kind;
    // open from inside; stood in the way; then not
    e.pressDoor(e.dbtns[0]); o.again = until(() => e.state === 'open'); until(() => e.state === 'closing'); until(() => e.doorT < 0.75); let back = 0, was = e.state; const t0 = __G.t; for (let k = 0; k < 60 * 12; k++) { step([24.5, 13.7]); if (e.state === 'opening' && was === 'closing') back++; was = e.state; } o.back = back; o.heldOpen = e.doorT; o.at = [p.pos.x, p.pos.z].map((v) => +v.toFixed(2));
    o.afterwards = until(() => e.state === 'idle', 30, [24.5, 15.5]);
    // shut, pressed early: it waits less, and goes no faster
    e.pressDoor(e.dbtns[0]); until(() => e.state === 'open'); e.pressDoor(e.dbtns[1]); o.sooner = until(() => e.state === 'closing'); o.sooner2 = until(() => e.state === 'idle');
    // a floor asked for with the doors open: they stand as long as ever
    e.pressDoor(e.dbtns[0]); until(() => e.state === 'open'); press(1); o.withFloor = until(() => e.state === 'closing'); until(() => e.state === 'moving'); o.goes = e.target; until(() => e.state === 'open', 30); o.level = e.level; return o; });
  console.log('   ', JSON.stringify(r));
  must(r.opens > 1.4 && r.opens < 3, `open in ${r.opens} s`); must(r.gap > 0.895, 'and all the way', r.gap); must(r.stands > 4 && r.stands < 6.5, `stand open ${r.stands} s`); must(r.shuts > 3.2 && r.shuts < 5.5 && r.shut === 0, `shut in ${r.shuts} s, all the way`);
  must(r.inside !== null && r.inShut === 0 && r.zone === 'elev', `with you stood in the car they shut too (${r.inside} s)`); must(r.again !== null, 'the open button opens them'); must(r.back >= 1 && r.heldOpen > 0.9, 'stood in them, they come back and stay', r); must(r.afterwards !== null, 'and shut once you\'re out of them');
  must(r.sooner < 0.8 && r.sooner2 > 3.2, `the shut button: after ${r.sooner} s, and then as slowly as ever (${r.sooner2} s)`); must(r.withFloor > 4 && r.goes === 1 && r.level === 1, 'pressing a floor doesn\'t hurry them', r.withFloor); await clean('all that'); }
if (want('ride')) { console.log('the ride:');
  const r = await ev(() => { const o = { eye: 0, feet: 0, v: 0, max: 0, sp: [], floor: [] }; rest(-1); put(-1, 24.5, 15.5);
    // pace on a floor first, and in the car stood still
    const pace = (n, pts) => { let d = 0, k = 0, i = 0; const out = []; for (let q = 0; q < n; q++) { const x = p.pos.x, z = p.pos.z; if (Math.hypot(pts[i][0] - x, pts[i][1] - z) < 0.3) { i = (i + 1) % pts.length; k = 0; } step(pts[i]); d = Math.hypot(p.pos.x - x, p.pos.z - z) * 60; if (++k > 25) out.push(d); } return out.sort((a, b) => a - b)[out.length >> 1]; };
    put(0, 24.5, 11); o.onFloor = pace(300, [[22.5, 11], [26.5, 11]]); rest(-1); put(-1, 24.5, 15.5); o.inCar = pace(300, [[23.3, 15.6], [25.7, 15.6]]);
    press(T.LIFT.includes(1) ? 1 : 0); until(() => e.state === 'moving'); let y0 = e.y, v0 = 0; const eye0 = []; o.sec = 0; const moving = []; let i = 0; const pts = [[23.3, 15.6], [25.7, 15.6]]; let k = 0;
    while (e.state === 'moving' && o.sec < 40) { const x = p.pos.x, z = p.pos.z; if (Math.hypot(pts[i][0] - x, pts[i][1] - z) < 0.3) { i = 1 - i; k = 0; } step(pts[i]); o.sec += 1 / 60; if (++k > 25) moving.push(Math.hypot(p.pos.x - x, p.pos.z - z) * 60); o.feet = Math.max(o.feet, Math.abs(p.pos.y - e.y)); eye0.push(__G.cam.position.y - e.y); const v = (e.y - y0) * 60; o.max = Math.max(o.max, Math.abs(v)); o.v = Math.max(o.v, Math.abs(v - v0) * 60); v0 = v; y0 = e.y; }
    o.moving = moving.sort((a, b) => a - b)[moving.length >> 1]; o.eye = [Math.min(...eye0), Math.max(...eye0)].map((v) => +v.toFixed(3)); return o; });
  console.log('   ', JSON.stringify(r)); must(r.feet < 1e-6, 'your feet are on its floor every frame', r.feet); must(r.eye[1] - r.eye[0] < 0.12, 'and your eyes only bob as they do walking', r.eye); must(Math.abs(r.onFloor - r.inCar) < 0.05 && Math.abs(r.moving - r.onFloor) < 0.05, `you walk at ${r.onFloor.toFixed(2)} on a floor, ${r.inCar.toFixed(2)} in it, ${r.moving.toFixed(2)} as it goes`); must(r.max < 1.7 && r.v < 2.2, `it goes ${r.max.toFixed(2)} m/s at most, and gets there gently (${r.v.toFixed(2)} m/s2)`); await clean('all that'); }
const clydeDoes = async (name, fn, n = 1) => { for (let k = 0; k < n; k++) { const r = await ev(fn, k); console.log('   ', JSON.stringify(r)); must(r.ok, name + (n > 1 ? ` (${k + 1})` : ''), r); await clean('all that'); } };
if (want('with')) { console.log('Clyde, with you:');
  await clydeDoes('he gets in with you, rides, and gets out after you', (k) => { rest(0); put(0, 24.5, 11.2); clyde(0, 23.2 + k, 10.2); e.call(0, e.landing.get(0)); until(() => e.state === 'open', 9); until(() => p.pos.z > 15.3, 8, [24.5, 15.5]); const s = [23.6, 25.5, 24.5][k % 3]; until(() => Math.hypot(p.pos.x - s, p.pos.z - 14.9) < 0.2, 5, [s, 14.9]);
    const got = until(() => pa.zone.kind === 'elev', 20); press(1); const gone = until(() => e.state === 'moving', 25); const riding = pa.zone.kind; until(() => e.state === 'open', 25); const out = until(() => p.pos.z < 11, 8, [24.5, 10.6]); const his = until(() => pa.zone.kind === 'floor' && pa.pos.z < 13.2, 15); const shut = until(() => e.state === 'idle', 30);
    return { ok: got !== null && riding === 'elev' && his !== null && pa.level === 1 && shut !== null, got, gone, riding, out, his, shut }; }, 3); }
if (want('mo')) { console.log('it, and the lift:'); // (spoilers)
  for (const [k, name] of ['the car stood open, you at the back of it: it comes in and has you', 'you in a front corner, out of its sight until it\'s at the doors', 'you get the doors shut before it\'s there: it can\'t get at you, and they don\'t open for it'].entries()) {
    const r = await ev((k) => { const mo = __G.monster, B = mo.brain; mo.update = window.moUp; rest(0); put(0, k === 1 ? 23.3 : 24.5, k === 1 ? 14.4 : 16.6); mo.active = true; mo.appear(0, 30, 11, 0); B.where = 'floor'; B.legs = null; B.lunge = null; e.openDoors(); until(() => e.state === 'open', 5); if (k === 2) { e.openTimer = 0; until(() => e.doorT < 0.25, 9); }
      B.hunt('player', 'test'); B.believe({ who: 'player', where: 'floor', level: 0, x: p.pos.x, y: 0, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); const t = until(() => { if (k < 2) e.openTimer = 3; return mo.state === 'kill'; }, k < 2 ? 25 : 14); const o = { ok: k < 2 ? t !== null : t === null && e.doorT === 0, t, at: [mo.pos.x, mo.pos.z].map((v) => +v.toFixed(2)), door: e.doorT }; return o; }, k);
    console.log('   ', JSON.stringify(r)); must(r.ok, name, r); await clean('all that'); if (r.t !== null) await ev(() => { const G = __G; until(() => G.state === 'play' && G.monster.state !== 'kill', 25); wrong.length = 0; }); }
  await clydeDoes('it gets itself out of the car, and they wait for it', () => { const mo = __G.monster, B = mo.brain; mo.update = () => {}; rest(0); put(0, 30, 11); mo.active = true; mo.appear(0, 24.5, 12, 0); mo.pos.set(23.4, 0, 16.4); B.where = 'floor'; B.legs = null; e.openDoors(); until(() => e.state === 'open', 5); e.goTo(1); until(() => false, 10); const held = e.doorT === 1 && !e.moving;
    B.go({ where: 'floor', level: 0, x: 20, z: 11 }, { speed: 2 }); let t = 0; for (; t < 12 && Math.hypot(mo.pos.x - 20, mo.pos.z - 11) > 1; t += 1 / 60) { step(); B.walk(1 / 60); } const gone = until(() => e.level === 1 && e.state === 'open', 25); return { ok: held && t < 8 && gone !== null, held, t, gone }; });
  await clydeDoes('up the shaft: the landing\'s doors stay back while it\'s in them, and the car stays put till it\'s out', () => { const mo = __G.monster, B = mo.brain; mo.update = () => {}; rest(-1); put(-1, 10, 10); mo.active = true; mo.appear(0, 24.5, 10.5, 0); B.where = 'floor'; B.k.carBlockT = null; B.legs = null; B.go({ where: 'floor', level: 1, x: 24.5, z: 10.5 }, { speed: 2 }); let t = 0, called = false, moved = false; for (; t < 40 && !(mo.level === 1 && mo.pos.z < 11.5); t += 1 / 60) { step(); B.walk(1 / 60); if (B.where === 'shaft') { if (!called) { called = true; e.goTo(1); } if (e.moving) moved = true; } }
    const came = until(() => e.level === 1 && e.state === 'open', 25); return { ok: called && !moved && t < 40 && came !== null, t, called, moved, came, shut: e.landing.get(0).pried }; });
}
if (want('after')) { console.log('Clyde, when you go without him:');
  await clydeDoes('he sees where it stops, calls it back and comes up in it', () => { rest(0); put(0, 24.5, 11.2); clyde(0, 12.5, 10.5); pa.setMode('wait'); e.call(0, e.landing.get(0)); until(() => e.state === 'open', 9); until(() => p.pos.z > 15.3, 8, [24.5, 15.5]); pa.pos.x = 21.5; pa.pos.z = 10.6; step(); pa.told(); press(1); until(() => e.doorT < 0.3, 20); pa.setMode('follow'); until(() => e.state === 'moving', 12); until(() => e.state === 'open' && e.level === 1, 25); until(() => p.pos.z < 10.4, 8, [24.5, 10.2]);
    const how = new Set(), t = until(() => { how.add(pa.zone.kind); return pa.level === 1 && pa.zone.kind === 'floor'; }, 110); return { ok: t !== null, t, how: [...how], at: [pa.pos.x, pa.pos.z].map((v) => +v.toFixed(1)) }; }); }
if (want('alone')) { console.log('Clyde, by himself:');
  for (const [a, b] of [[-1, 1], [1, 0]]) { const r = await ev(([a, b]) => { rest(b); put(b, 21, 10.5); clyde(a, 25.5, 9.8); pa.u = { x: 21, y: b * 4, z: 10.5, zone: __G.world.zones.get(b), vx: 0, vz: 0, speed: 0, t: __G.t - 5, how: 'guess' }; const how = new Set(), T = new Set(); const t = until(() => { how.add(pa.zone.kind); if (pa.trip) T.add(pa.trip.how); return pa.level === b && pa.zone.kind === 'floor'; }, 110); return { ok: t !== null && how.has('elev') && !how.has('stair'), t, how: [...how], T: [...T] }; }, [a, b]); console.log('   ', JSON.stringify(r)); must(r.ok, `from ${a} to ${b} by the lift`); await clean('all that'); } }
if (want('left')) { console.log('Clyde, left in it, and in the way of it:');
  await clydeDoes('you step out, he\'s slow: they don\'t shut on him, and he gets out', () => { rest(0); put(0, 24.5, 15.5); clyde(0, 23.4, 16.4); e.pressDoor(e.dbtns[0]); until(() => e.state === 'open', 9); until(() => p.pos.z < 11, 9, [24.5, 10.5]); const t = until(() => pa.zone.kind === 'floor' && pa.pos.z < 13, 25); return { ok: t !== null, t }; });
  await clydeDoes('told to stand in the doorway, he holds it: the doors come back from him', () => { rest(0); put(0, 24.5, 9); clyde(0, 24.5, 12.5); e.call(0, e.landing.get(0)); until(() => e.state === 'open', 9); const U = pa.update; pa.update = (dt) => { pa.pos.set(24.9, 0, 13.68); pa.zone = pa.zoneAt(); }; let min = 1; const t0 = __G.t; for (let k = 0; k < 60 * 15; k++) { step(); min = Math.min(min, e.doorT); } pa.update = U; const shut = until(() => e.state === 'idle', 40); return { ok: min > 0.45 && shut !== null, min, shut }; });
  await clydeDoes('shut in it by himself, he opens it and comes out to you', () => { rest(0); put(0, 21, 10.5); clyde(0, 24.5, 15.5); const t = until(() => pa.zone.kind === 'floor', 25); return { ok: t !== null, t }; }); }
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
