// The 3, 2, 1 before play carries on, after Continue on the title and only then. While it counts nothing moves, the view included, and
// nothing pressed or dragged does anything. A phone that switches app, locks or takes a call, and every menu: straight on.
// usage: npm run dev && CHROME_PATH=... node tools/ready.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--allow-file-access-from-files'] });
let bad = 0; const must = (ok, s) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${s}`); };
const page = await b.newPage({ viewport: { width: 500, height: 240 }, hasTouch: true, isMobile: true }); page.on('pageerror', (e) => { must(false, 'error: ' + e.message); });
await page.goto('file://' + path.resolve('index.html') + '?debug'); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const G = __G, g = G.game; window.requestAnimationFrame = () => 0; G.audio.init = () => {}; const R = G.renderer, d = R.render.bind(R); window.drawn = 0; R.render = (s, c, t) => { if (window.draw) d(s, c, t); else s.updateMatrixWorld(); };
  document.getElementById('startBtn').click(); G.debug = false; g.paused = false; g.holdT = 0; G.input.touchMode = true; G.partner.enable(true); g.powerOn(); G.flags.maint = true; for (const l of __G.tower.UPPER) G.director.visited.add(l);
  const mo = G.monster; g.tp(20, 0, 9, 0); window.F = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 30); }; F(5); G.partner.place(22, 0, 10, 0); mo.putBack({ where: 'floor', L: 0, x: 33, z: 9.5, y: 0, yaw: -1.5 }); mo.brain.told({ where: 'floor', level: 0, x: 20, y: 0, z: 9 }, 'hunt', 'test'); F(12);
  window.S = () => { const p = G.player; return { t: +G.t.toFixed(3), me: [p.pos.x, p.pos.z, p.crouchT, p.stamina].map((v) => +v.toFixed(3)), it: [mo.pos.x, mo.pos.z].map((v) => +v.toFixed(3)), plan: mo.brain.plan, planT: +mo.brain.planT.toFixed(3), pa: [G.partner.pos.x, G.partner.pos.z].map((v) => +v.toFixed(3)), yaw: +p.yaw.toFixed(3), hold: +(g.holdT || 0).toFixed(2), paused: g.paused, digit: R.tape.on ? R.tape.u.digit.value : null, playT: +g.playT.toFixed(3) }; };
  let hid = false; Object.defineProperty(document, 'hidden', { get: () => hid }); window.away = (v) => { hid = v; document.dispatchEvent(new Event('visibilitychange')); if (v) window.dispatchEvent(new Event('pagehide')); else window.dispatchEvent(new Event('pageshow')); }; });
const St = () => window.S(), same = (a, c) => JSON.stringify([a.t, a.me, a.it, a.plan, a.planT, a.pa, a.playT]) === JSON.stringify([c.t, c.me, c.it, c.plan, c.planT, c.pa, c.playT]);
const WAYS = { 'switched to another app and back': () => { away(true); }, 'screen locked, for ten minutes': () => { away(true); }, 'a call taken': () => { window.dispatchEvent(new Event('blur')); away(true); }, 'a call over the game, still in sight': () => { window.dispatchEvent(new Event('blur')); } };
const put = () => ev(() => { const G = __G; G.game.paused = false; G.game.holdT = 0; G.game.goT = undefined; G.game.tp(20, 0, 9, 0); G.monster.putBack({ where: 'floor', L: 0, x: 33, z: 9.5, y: 0, yaw: -1.5 }); G.monster.brain.told({ where: 'floor', level: 0, x: 20, y: 0, z: 9 }, 'hunt', 'test'); G.input.letGo(); F(12); });
// closing a menu, or coming back to the app: straight on, no count and no tape
for (const [name, f] of Object.entries(WAYS)) {
  await put(); const a = await ev(St); await ev(f); await ev(() => F(3)); const m = await ev(St); must(m.paused && Math.abs(m.t - a.t) < 0.001, `${name}: it waits`);
  await ev(() => { away(false); F(3); }); must((await ev(St)).paused, '  back, and still waiting for you');
  await ev(() => { document.getElementById('resumeBtn').click(); F(2); }); const q = await ev(St); must(!q.paused && !q.hold && !q.digit && q.t > m.t && q.it.join() !== m.it.join(), '  Resume, and it goes straight on');
}
for (const [name, open, shut] of [['the pause menu', () => { __G.game.pause(); }, () => { __G.game.resume(); }], ['the controls (H)', () => { __G.game.openControls(); }, () => { __G.game.closeControls(); }], ['your pockets', () => { __G.ui.toggleInv(); }, () => { __G.ui.toggleInv(); }]]) {
  await put(); await ev(open); await ev(() => F(4)); await ev(shut); const a = await ev(St); await ev(() => F(2)); const q = await ev(St); must(!q.paused && !q.hold && !q.digit && q.t > a.t && !/tape/.test(await ev(() => document.body.className)), `${name}: closed, and straight on`);
}
// the count itself (after Continue on the title: that it comes then is saves.mjs's and quit.mjs's). Real keys, mouse and fingers
const cdp = await page.context().newCDPSession(page), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const R = () => ev(() => { const G = __G, p = G.player, I = G.input; return { yaw: p.yaw, pitch: p.pitch, light: G.flashlight.on, crouch: I.crouchLatch, run: I.runLatch, inv: G.ui.invOpen, wheel: !!G.partner.wheelOpen, hot: G.ui.hotSel, hand: G.viewmodel ? 1 : 0, cam: G.cam.matrixWorld.elements.map((v) => +v.toFixed(5)).join() }; });
await put(); await ev(() => { document.body.classList.add('playing'); __G.game.holdT = 3; F(1); }); const a = await ev(St), a2 = await R();
const spots = await ev(() => Object.fromEntries([...document.querySelectorAll('#touch .tb')].map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.dataset.act, r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null]; }).filter((e) => e[1])));
await T('touchStart', [[400, 60, 1]]); await T('touchMove', [[330, 90, 1]]); await ev(() => F(5));
for (const [id, p] of Object.entries(spots)) if (!/pause/i.test(id)) { await T('touchStart', [[330, 90, 1], [...p, 2]]); await ev(() => F(1)); await T('touchEnd', [[330, 90, 1]]); await ev(() => F(1)); }
await ev(() => { __G.input.locked = true; }); await page.keyboard.down('KeyW'); await page.keyboard.down('KeyE'); for (const k of ['KeyF', 'KeyI', 'KeyC', 'KeyQ', 'Digit1', 'KeyR']) { await page.keyboard.press(k); await ev(() => F(1)); }
await ev(() => { for (let i = 0; i < 4; i++) { window.dispatchEvent(new MouseEvent('mousemove', { movementX: 60, movementY: 25, clientX: 200, clientY: 100 })); window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); F(1); } });
const b1 = await ev(St), b2 = await R(); must(b1.hold > 0 && same(a, b1), `counting (${b1.hold} s left), with ${Object.keys(spots).length} buttons, a drag, keys, the mouse and its wheel: nothing moves`); must(JSON.stringify(a2) === JSON.stringify(b2), '  the view, the flashlight, crouch, run, your pockets, his wheel and the hotbar neither ' + (JSON.stringify(a2) === JSON.stringify(b2) ? '' : JSON.stringify([a2, b2])));
await T('touchMove', [[240, 120, 1]]);
await ev(() => { while (__G.game.holdT > 0) F(1); }); const c2 = await R(); await ev(() => F(3)); const c1 = await ev(St), c3 = await R();
must(Math.abs(c3.yaw - a2.yaw) < 0.001 && Math.abs(c3.pitch - a2.pitch) < 0.001 && c3.light === a2.light && !c3.inv && !c3.wheel && c3.crouch === a2.crouch, '  it ends: no jump of the view, and nothing goes off'); must(Math.hypot(c1.me[0] - a.me[0], c1.me[1] - a.me[1]) > 0.05 && c1.t > a.t, '  W held down all along walks'); void c2;
await page.keyboard.up('KeyW'); await page.keyboard.up('KeyE'); await T('touchMove', [[200, 120, 1]]); await ev(() => F(1)); must(Math.abs((await R()).yaw - c3.yaw) > 0.05, '  and the finger still down turns the view from there'); await T('touchEnd', []);
// pause while it counts, and back: what's left of the count
{ await put(); const q = await ev(async () => { const g = __G.game; g.holdT = 3; F(30); __G.input.onPauseButton(); const p = g.paused; F(10); const h = g.holdT; g.resume(); F(1); return { p, h, go: g.holdT, digit: !!__G.renderer.tape.on }; }); must(q.p && q.h > 1.9 && q.go > 1.8 && q.go < q.h && q.digit, `the pause button works through it, and Resume counts what was left (${q.h.toFixed(1)} s)`); }
{ await put(); const q = await ev(() => { window.draw = true; const G = __G; G.game.holdT = 3; F(3); const on = !!G.renderer.tape.rt; window.draw = false; while (G.game.holdT > 0) F(1); F(16); window.draw = true; F(1); return { on, off: !G.renderer.tape.rt && !G.renderer.tape.on, cls: document.body.className }; }); must(q.on && q.off && !/tape/.test(q.cls), 'the tape look is there while it counts, and wholly gone after'); }
console.log(bad ? `FAILED ${bad}` : 'PASS'); await b.close(); process.exit(bad ? 1 : 0);
