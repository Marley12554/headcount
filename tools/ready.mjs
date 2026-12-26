// The 3, 2, 1 before play carries on. A phone that switches app, locks or takes a call and comes back without a reload; the
// pause menu; what mustn't have it. While it counts nothing moves, you can look about, and it costs nothing afterwards.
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
  document.getElementById('startBtn').click(); G.debug = false; g.paused = false; g.holdT = 0; G.input.touchMode = true; G.partner.enable(true); g.powerOn(); G.flags.maint = true; for (const l of [3, 7, 10, 14, 18]) G.director.visited.add(l);
  const mo = G.monster; g.tp(20, 0, 9, 0); window.F = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 30); }; F(5); G.partner.place(22, 0, 10, 0); mo.putBack({ where: 'floor', L: 0, x: 33, z: 9.5, y: 0, yaw: -1.5 }); mo.brain.told({ where: 'floor', level: 0, x: 20, y: 0, z: 9 }, 'hunt', 'test'); F(12);
  window.S = () => { const p = G.player; return { t: +G.t.toFixed(3), me: [p.pos.x, p.pos.z, p.crouchT, p.stamina].map((v) => +v.toFixed(3)), it: [mo.pos.x, mo.pos.z].map((v) => +v.toFixed(3)), plan: mo.brain.plan, planT: +mo.brain.planT.toFixed(3), pa: [G.partner.pos.x, G.partner.pos.z].map((v) => +v.toFixed(3)), yaw: +p.yaw.toFixed(3), hold: +(g.holdT || 0).toFixed(2), paused: g.paused, digit: R.tape.on ? R.tape.u.digit.value : null, playT: +g.playT.toFixed(3) }; };
  let hid = false; Object.defineProperty(document, 'hidden', { get: () => hid }); window.away = (v) => { hid = v; document.dispatchEvent(new Event('visibilitychange')); if (v) window.dispatchEvent(new Event('pagehide')); else window.dispatchEvent(new Event('pageshow')); }; });
const St = () => window.S(), same = (a, c) => JSON.stringify([a.t, a.me, a.it, a.plan, a.planT, a.pa, a.playT]) === JSON.stringify([c.t, c.me, c.it, c.plan, c.planT, c.pa, c.playT]);
const WAYS = { 'switched to another app and back': () => { away(true); }, 'screen locked, for ten minutes': () => { away(true); }, 'a call taken': () => { window.dispatchEvent(new Event('blur')); away(true); }, 'a call over the game, still in sight': () => { window.dispatchEvent(new Event('blur')); } };
for (const [name, f] of Object.entries(WAYS)) {
  await ev(() => { __G.input.keys = { KeyW: true, ShiftLeft: true }; F(10); }); const a = await ev(St); await ev(f); await ev(() => F(3)); const m = await ev(St); must(m.paused && same(a, m), `${name}: it waits`);
  await ev(() => { away(false); F(3); }); must((await ev(St)).paused, '  back, and still waiting for you');
  await page.evaluate(() => document.getElementById('resumeBtn').click()); await page.waitForTimeout(60);
  const seen = []; let q; for (let i = 0; i < 6; i++) { await ev(() => { __G.input.keys = { KeyW: true, ShiftLeft: true, KeyE: true }; __G.input.pressed = { KeyE: true }; __G.input.mdx = 20; F(14); }); q = await ev(St); if (q.hold > 0) { seen.push(q.digit); if (!same(a, q)) must(false, '  something moved ' + JSON.stringify([a, q])); } }
  must(seen.join('') === '332211' || new Set(seen).size === 3, `  three, two, one (${seen.join(' ')}), nothing moves, you can look about (${a.yaw} to ${q.yaw})`);
  must(q.yaw !== a.yaw, '  looking works'); await ev(() => { while (__G.game.holdT > 0) F(1); F(12); }); const z = await ev(St);
  const ran = Math.hypot(z.me[0] - a.me[0], z.me[1] - a.me[1]), came = Math.hypot(z.it[0] - a.it[0], z.it[1] - a.it[1]); must(!z.paused && z.t > a.t && z.t - a.t < 1 && ran > 0.3 && came > 0.3, `  then both go on at once: you ${ran.toFixed(1)} m, it ${came.toFixed(1)} m in ${(z.t - a.t).toFixed(2)} s`);
  await ev(() => { const G = __G; G.game.tp(20, 0, 9, 0); G.monster.putBack({ where: 'floor', L: 0, x: 33, z: 9.5, y: 0, yaw: -1.5 }); G.monster.brain.told({ where: 'floor', level: 0, x: 20, y: 0, z: 9 }, 'hunt', 'test'); G.input.keys = {}; F(12); });
}
// crouched when it was paused: still crouched when it goes on
{ await ev(() => { __G.input.crouchLatch = true; F(20); __G.game.pause(); F(2); __G.game.resume(); F(30); }); const q = await ev(St); must(q.me[2] > 0.9 && q.hold > 0, `crouched, and still crouched while it counts (${q.me[2]})`); await ev(() => { __G.input.crouchLatch = false; __G.game.holdT = 0; F(3); }); }
{ await ev(() => { __G.ui.showNote ? 0 : 0; __G.ui.reading = true; __G.game.pause(); __G.game.resume(); }); const q = await ev(St); must(q.hold === 0, 'not with a note open'); await ev(() => { __G.ui.reading = false; }); }
{ const q = await ev(() => { window.draw = true; const G = __G; G.game.pause(); F(1); G.game.resume(); F(3); const on = !!G.renderer.tape.rt; window.draw = false; while (G.game.holdT > 0) F(1); F(16); window.draw = true; F(1); return { on, off: !G.renderer.tape.rt && !G.renderer.tape.on, cls: document.body.className }; }); must(q.on && q.off && !/tape/.test(q.cls), 'the tape look is there while it counts, and wholly gone after ' + JSON.stringify(q)); }
console.log(bad ? `FAILED ${bad}` : 'PASS'); await b.close(); process.exit(bad ? 1 : 0);
