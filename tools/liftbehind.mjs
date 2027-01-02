// You ride off without Clyde while he's in some other room: he hears the lift go, goes to it, sees where it stopped, and comes after you.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/liftbehind.mjs [seed] [rounds]
import { open } from './harness.mjs';
const seed = +process.argv[2] || 1, N = +process.argv[3] || 4; const { ev, close } = await open({ w: 320, h: 180 });
await ev((seed) => { let s = seed * 7919; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const G = __G, e = G.world.elev; G.audio.init = () => {}; G.game.startHeadless(); G.director.update = () => {}; G.monster.reset(); G.monster.update = () => {}; G.monster.active = false; G.game.powerOn(); G.setFlag('liftReset'); G.give('card2', 'Card', ''); G.game.sim(0.3); window.e = e; window.p = G.player; window.pa = G.partner;
  window.step = (go) => { const I = G.input; I.keys = {}; if (go) { const dx = go[0] - p.pos.x, dz = go[1] - p.pos.z; if (Math.hypot(dx, dz) > 0.15) { p.yaw = Math.atan2(-dx, -dz); I.keys = { KeyW: true }; } } G.game.sim(1 / 30, null, 1 / 30); I.pressed = {}; };
  window.until = (f, max, go) => { let t = 0; for (; t < max; t += 1 / 30) { if (f()) return t; step(go); } return null; }; }, seed);
const LV = [-1, 0, 1]; let bad = 0;
for (let n = 0; n < N; n++) for (const [a, b] of [[1, 0]].concat(n % 2 ? [[0, 1]] : [[1, -1]])) for (const order of ['none']) {
  const r = await ev(([a, b, order]) => { const G = __G, R = Math.random; e.calls.clear(); e.level = a; e.y = a * 4; e.moving = false; e.target = null; e.state = 'idle'; e.doorT = 0; e.pose();
    G.game.tp(24.5, a * 4, 11, Math.PI); pa.enable(true); let sx, sz; for (let q = 0; q < 300; q++) { sx = 4 + R() * 26; sz = 4 + R() * 30; pa.place(sx, a * 4, sz, 0); const x0 = pa.pos.x, z0 = pa.pos.z; if (pa.zone && pa.zone.kind === 'floor' && Math.hypot(sx - 24.5, sz - 12) > 9 && Math.abs(x0 - sx) + Math.abs(z0 - sz) < 0.1 && pa.zone.floor.grid.findPath(sx, sz, 24.5, 12, 40000)) break; /* (not shut in a locked room) */ } pa.setMode('follow'); pa.told(); pa.map.learnAll(); pa.trip = null; for (let i = 0; i < 20; i++) step();
    // he's kept where he is till it's gone
    const U = pa.update, hold = [pa.pos.x, pa.pos.z]; pa.update = function (dt) { U.call(pa, dt); pa.pos.x = hold[0]; pa.pos.z = hold[1]; };
    e.call(a, e.landing.get(a)); until(() => e.state === 'open', 9); until(() => p.pos.z > 15, 8, [24.5, 15.4]); e.press(e.buttons.find((q) => q.L === b)); until(() => e.state === 'moving' || e.moving, 20); pa.update = U;
    const k = until(() => e.level === b && e.state === 'open', 40); const go = [[24.5, 10], [20, 9]][Math.floor(R() * 2)]; until(() => Math.hypot(p.pos.x - 24.5, p.pos.z - 10.4) < 0.5, 8, [24.5, 10.2]); 
    const how = new Set(), log = []; let lk = ''; const t = until(() => { how.add(pa.zone.kind); const s = pa.mode + '/' + (pa.trip ? pa.trip.how + ':' + pa.trip.to : '-') + '/' + pa.level + pa.zone.kind + '/' + e.state[0] + e.level; if (s !== lk) { lk = s; log.push(s); } return pa.level === b && pa.zone.kind === 'floor'; }, 120, go);
    return { t: t && +t.toFixed(1), how: [...how].join(' '), at: [pa.pos.x, pa.pos.y, pa.pos.z].map((v) => +v.toFixed(1)).join(), s: [sx, +sz.toFixed(1)], log: t === null || t > 70 ? log.slice(0, 40) : 0 }; }, [a, b, order]);
  if (r.t === null) bad++; console.log(r.t === null ? 'LEFT' : 'ok  ', a, b, order, JSON.stringify(r)); }
console.log('left behind:', bad); await close(); process.exit(bad ? 1 : 0);
