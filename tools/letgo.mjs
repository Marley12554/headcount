// What's held when the game loses you: keys, a mouse button or a finger, as the window goes, the page is hidden, the game
// pauses or the mouse is taken away. Nothing may go on by itself afterwards, and nothing may come of letting go that way.
// And getting off a job you do by hand: the red X does it, at any moment, and no key does. Real frames and real key, mouse and touch events, at the generator (the others share its code).
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/letgo.mjs    (about 1 min)
import { open } from './harness.mjs';
let bad = 0; const must = (ok, l, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${l}${ok || v === undefined ? '' : ' ' + JSON.stringify(v)}`); };
const { page, ev, close } = await open({ w: 874, h: 402 }), K = page.keyboard, M = page.mouse, sleep = (ms) => page.waitForTimeout(ms);
await M.move(430, 150);
await ev(() => { const G = __G, T = G.tower; G.input.lock = () => {}; G.monster.reset(); G.monster.update = () => {}; G.director.update = () => {}; G.director.onEvent = () => {}; document.getElementById('startBtn').click(); G.partner.enable(false); G.debug = false; for (const k of ['fuelValve', 'sealed', 'say.fuel', 'say.shut', 'obj.in']) G.setFlag(k);
  window.gen = G.world.floors.get(T.BASEMENT).gen; gen.fuel = 1; window.put = () => { if (G.atWork) G.atWork.leave(); if (G.game.paused) G.game.resume(); G.game.holdT = 0; G.input.letGo(); G.player.vel.set(0, 0); G.game.tp(30.9, T.BASEMENT * 4, 5, -Math.PI / 2, -0.1); }; window.hall = () => { put(); G.game.tp(24, T.BASEMENT * 4, 12, 0, 0); };
  window.S = () => ({ at: !!G.atWork, x: +G.player.pos.x.toFixed(3), z: +G.player.pos.z.toFixed(3), keys: Object.keys(G.input.keys).filter((k) => G.input.keys[k]), mouse: G.input.mouseDown, paused: G.game.paused, w: G.input.workTouch && { ...G.input.workTouch }, joy: [G.input.joyX, G.input.joyY], p: gen.p }); put(); });
await sleep(900); const S = () => ev(() => S());
const atWork = (on = true) => page.waitForFunction((v) => !!__G.atWork === v, on, { timeout: 6000, polling: 20 }).then(() => true, () => false);
console.log('getting off it: the X, and only that');
const step = async (w) => { await ev(() => put()); await sleep(250); if (w) { await K.down('KeyW'); await sleep(120); } await K.down('KeyE'); await atWork(); await K.up('KeyE'); }, X = () => ev(() => { const b = document.getElementById('workX').getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; });
await step(true); await sleep(700); must((await S()).at, 'walking in on W, and still holding it: at it'); for (const k of ['KeyA', 'KeyS', 'KeyD', 'ArrowUp']) { await K.down(k); await sleep(120); await K.up(k); } await K.up('KeyW'); await K.down('KeyW'); await sleep(200); must((await S()).at, '  every walking key, held or pressed: still at it');
let q = await X(); await M.move(q[0], q[1]); await sleep(120); must(await ev(() => document.getElementById('workX').classList.contains('on')), '  the cursor on the X lights it'); const p0 = (await S()).p; await M.down(); must(await atWork(false), '  a click on it: off'); await sleep(350); let s0 = await S(); must(Math.hypot(s0.x - 30.9, s0.z - 5) > 0.1, '  and W, still held, walks'); await K.up('KeyW'); must(s0.p === p0, '  the click did no work', [p0, s0.p]); await M.up();
for (const ms of [0, 60, 160]) { await M.move(430, 150); await step(); await sleep(40); q = await X(); await M.move(q[0], q[1]); if (ms) await sleep(ms); await M.click(q[0], q[1]); must(await atWork(false), `clicked ${ms} ms after it's up, while still stepping in: off`); }
await M.move(430, 150);
console.log('held, and cut off');
const cuts = { 'the window goes': () => window.dispatchEvent(new Event('blur')), 'the page is hidden': () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }, 'the game pauses': () => __G.game.pause(), 'the mouse is taken away': () => document.dispatchEvent(new Event('pointerlockchange')) };
for (const [n, f] of Object.entries(cuts)) {
  await ev(() => hall()); await sleep(200); await K.down('KeyW'); await K.down('ShiftLeft'); await M.down(); await sleep(250); let s = await S(); must(s.keys.length === 2 && s.mouse, `${n}: W, Shift and the button were down`, s);
  await ev(f); s = await S(); must(!s.keys.length && !s.mouse, '  all let go', s);
  await ev(() => { const G = __G; if (G.game.paused) G.game.resume(); G.game.holdT = 0; }); await sleep(500); const a = await S(); await sleep(400); const b = await S(); must(Math.hypot(a.x - b.x, a.z - b.z) < 0.02 && !b.mouse, '  and carrying on, nothing moves by itself', [a, b]); await K.up('KeyW'); await K.up('ShiftLeft'); await M.up();
}
await ev(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', repeat: true })); }); must(await ev(() => __G.input.keys.KeyW && !__G.input.pressed.KeyW), 'a key still really held is down again, but is no new press'); await ev(() => __G.input.letGo());
// a finger: on the stick, and at the controls
const cdp = await page.context().newCDPSession(page), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
await ev(() => { hall(); __G.input.setTouchMode(); __G.input.locked = true; }); await sleep(400);
for (const [n, f] of Object.entries(cuts).slice(0, 3)) {
  await ev(() => hall()); await sleep(300); await T('touchStart', [[150, 250, 1]]); await T('touchMove', [[150, 200, 1]]); await sleep(250); let s = await S(); must(s.joy[1] < -0.5, `${n}: a thumb on the stick`, s); await ev(f); s = await S(); must(!s.joy[0] && !s.joy[1], '  the stick is back in the middle', s); await T('touchMove', [[150, 190, 1]]); await ev(() => { const G = __G; if (G.game.paused) G.game.resume(); G.game.holdT = 0; }); await sleep(500); const a = await S(); await sleep(300); const b = await S(); must(Math.hypot(a.x - b.x, a.z - b.z) < 0.02, '  and nothing moves by itself', [a, b]); await T('touchEnd', []);
  await ev(() => { put(); __G.interact.items.find((q) => q.verb === 'Start the generator').use(); }); await sleep(600); await T('touchStart', [[430, 200, 2]]); await sleep(150); s = await S(); must(s.w && s.w.act, '  a finger on the controls', s); await ev(f); s = await S(); must(!s.w || !s.w.act, '  let go', s); await T('touchEnd', []);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
