// Leaving the game with sound playing: silent before it stops, whatever plays meanwhile, and back again after. A phone-sized
// page with stand-ins for a phone's events, measuring what comes out of the very end of the sound (only a real iPhone
// makes the buzz itself: it plays its last scrap of sound over, so that scrap has to be silence).
//   npm run dev && CHROME_PATH=... node tools/leave.mjs
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const fails = [], ok = (c, what, got = '') => { console.log((c ? 'ok   ' : 'FAIL ') + what, got); if (!c) fails.push(what); };
const c = await browser.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.addInitScript(() => {
  window.__hid = false; window.__foc = true; window.__sus = [];
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid }); document.hasFocus = () => window.__foc;
  const S = AudioContext.prototype.suspend; AudioContext.prototype.suspend = function () { __sus.push(window.__peak ? __peak() : -1); return S.call(this); };
});
await p.goto('file://' + path.resolve('index.html') + '?debug'); await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
await p.evaluate(() => { __G.renderer.render = () => {}; }); await p.tap('#startBtn'); await p.waitForFunction(() => __G.audio.ok && __G.audio.ctx.state === 'running');
await p.evaluate(() => { const A = __G.audio, a = window.__an = A.ctx.createAnalyser(); a.fftSize = 256; A.gate.connect(a); const b = new Float32Array(256); window.__peak = () => { a.getFloatTimeDomainData(b); return Math.max(...b.map(Math.abs)); };
  const o = A.ctx.createOscillator(), g = A.ctx.createGain(); g.gain.value = 0.3; o.connect(g); g.connect(A.master); o.start(); window.__osc = o; }); // (a steady tone in with the crickets)
const peak = () => p.evaluate(() => __peak()), wait = (ms) => p.waitForTimeout(ms), st = () => p.evaluate(() => __G.audio.ctx.state);
const ev = (o) => p.evaluate((o) => { if ('hid' in o) __hid = o.hid; if ('foc' in o) __foc = o.foc; if (o.w) window.dispatchEvent(new Event(o.w)); if (o.d) document.dispatchEvent(new Event(o.d)); }, o);
await wait(400); ok(await peak() > 0.02, 'playing', (await peak()).toFixed(3));
for (const [name, first, last, ret] of [
  ['swipe up: focus, then hidden', [{ w: 'blur', foc: false }], { d: 'visibilitychange', hid: true }, [{ hid: false, foc: true, d: 'visibilitychange' }, { w: 'focus' }]],
  ['hidden at once', [], { d: 'visibilitychange', hid: true }, [{ hid: false, d: 'visibilitychange' }]],
  ['the page put away', [], { w: 'pagehide', hid: true }, [{ hid: false, w: 'pageshow' }]]]) {
  await p.evaluate(() => { __sus.length = 0; });
  for (const e of first) { await ev(e); await wait(90); ok(await peak() === 0, `${name}: silent before the page is even hidden`); ok(await st() === 'running', `${name}: and still running`); }
  await ev(last); await p.evaluate(() => { __G.audio.play('flash', { on: true, vol: 1 }); __G.audio.wake(); });
  await p.waitForFunction(() => __G.audio.ctx.state === 'suspended', null, { timeout: 5000 }).catch(() => {});
  const s = await p.evaluate(() => __sus); ok(s.length > 0 && s.every((v) => v === 0) && await st() === 'suspended', `${name}: stopped, and in silence`, s.join());
  await p.evaluate(() => window.dispatchEvent(new Event('statechange'))); await wait(200); ok(await st() === 'suspended', `${name}: stays stopped`);
  for (const e of ret) await ev(e); await p.waitForFunction(() => __G.audio.ctx.state === 'running', null, { timeout: 5000 }).catch(() => {});
  const early = await peak(); await wait(900); ok(await peak() > 0.02 && early < 0.02, `${name}: fades back in`, `${early.toFixed(3)} then ${(await peak()).toFixed(3)}`); }
await ev({ w: 'blur', foc: false }); await wait(100); ok(await peak() === 0, 'control centre: quiet'); await ev({ foc: true }); await wait(900); ok(await peak() > 0.02, 'and back, with no word of it', (await peak()).toFixed(3));
await ev({ w: 'blur', foc: false }); await wait(100); await ev({ w: 'touchend' }); await wait(500); ok(await peak() > 0.02, 'or at your touch');
// swiped up into the app switcher: the phone only takes the touch away, and says nothing else
const touch = (t, y) => p.evaluate(({ t, y }) => { const e = new Event(t); e.touches = t === 'touchstart' ? [{ clientY: y }] : []; window.dispatchEvent(e); }, { t, y });
await touch('touchstart', 395); await touch('touchcancel'); await wait(700); ok(await peak() === 0, 'swiped up into the app switcher: silent while the page is still in view');
await touch('touchstart', 200); await wait(800); ok(await peak() > 0.02, 'and back at the first touch'); await touch('touchstart', 200); await touch('touchcancel'); await wait(150); ok(await peak() > 0.02, 'a touch lost anywhere else changes nothing');
ok(!errs.length, 'no errors', errs.join('; ')); console.log(fails.length ? `${fails.length} FAILED` : 'PASS'); await browser.close(); process.exit(fails.length ? 1 : 0);
