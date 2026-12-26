// What kind of sound the game tells an iPhone it makes, and that the sound always comes back. A phone-sized page with
// a stand-in for Safari's navigator.audioSession, since only a real iPhone draws the Dynamic Island card: this checks
// the type the card hangs on ('playback' puts Web Audio on it, 'ambient' doesn't), not the card.
//   npm run dev && CHROME_PATH=... node tools/silentmode.mjs
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [], ok = (c, what, got = '') => { console.log((c ? 'ok   ' : 'FAIL ') + what, got); if (!c) fails.push(what); };
const fake = (iphone) => {
  window.__log = []; window.__hid = false;
  if (iphone) { let t = 'auto'; Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { get type() { return t; }, set type(v) { __log.push('type ' + v); t = v; } } }); }
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, get() { __log.push('mediaSession touched'); return null; } });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid });
  Element.prototype.requestFullscreen = () => Promise.reject(new Error('not here')); // (a full screen page can't be turned)
  const AC = window.AudioContext, r = AC.prototype.resume; window.__ctx = [];
  window.AudioContext = class extends AC { constructor(o) { super(o); __ctx.push(this); __log.push('context, type ' + (navigator.audioSession || {}).type); } };
  AC.prototype.resume = function () { return window.__call ? Promise.reject(new Error('on a call')) : r.call(this); };
};
const open = async (iphone, touch = true) => {
  const c = await browser.newContext({ viewport: { width: 874, height: 402 }, hasTouch: touch, isMobile: touch }), p = await c.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.addInitScript(fake, iphone);
  p.go = async () => { await p.goto('file://' + path.resolve('index.html') + '?debug'); await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 }); await p.evaluate(() => { __G.renderer.render = () => {}; }); };
  await p.go(); return p;
};
const state = (p) => p.evaluate(() => (__ctx[0] ? __ctx[0].state : 'none')), type = (p) => p.evaluate(() => navigator.audioSession.type);
const until = async (p, s) => { try { await p.waitForFunction((v) => __ctx[0] && __ctx[0].state === v, s, { timeout: 8000, polling: 50 }); return true; } catch (e) { return false; } };
const hide = (p, h) => p.evaluate((v) => { __hid = v; document.dispatchEvent(new Event('visibilitychange')); }, h);
const iphone = async () => {
  const p = await open(true);
  ok(await type(p) === 'ambient', 'normal game sound from the start', await type(p));
  await p.tap('#startBtn');
  ok(await until(p, 'running'), 'sound starts on the first tap', await state(p));
  const log = await p.evaluate(() => __log); ok(log.includes('context, type ambient') && !log.some((l) => /playback|mediaSession/.test(l)), 'never a media player, on the way', log.join('; '));
  await hide(p, true); ok(await until(p, 'suspended'), 'out of the app: sound let go');
  await hide(p, false); ok(await until(p, 'running'), 'back in the app: sound back');
  // a call: the phone takes the sound and refuses it, then gives it up
  await p.evaluate(() => { window.__call = true; return __ctx[0].suspend(); }); ok(await until(p, 'suspended'), 'a call takes the sound');
  await p.evaluate(() => { window.__call = false; window.dispatchEvent(new Event('touchend')); }); ok(await until(p, 'running'), 'after the call: back at the next touch');
  // the phone takes it and leaves the app in the background at once, in either order
  await p.evaluate(() => { window.__call = true; return __ctx[0].suspend(); }); await hide(p, true); await p.evaluate(() => { window.__call = false; }); await hide(p, false);
  ok(await until(p, 'running'), 'a call that covers the game: back when the game is');
  await p.setViewportSize({ width: 402, height: 874 }); await p.setViewportSize({ width: 874, height: 402 }); ok(await until(p, 'running'), 'turned round and back: still sounding');
  await p.evaluate(() => { __G.game.wantPause = true; __G.game.pause(); });
  const row = await p.evaluate(() => { const e = document.getElementById('sInSilentRow'); return { shown: !!e.offsetParent, on: document.getElementById('sInSilent').checked, text: e.innerText.replace(/\s+/g, ' ') }; });
  ok(row.shown && !row.on, 'the setting is there, and off', row.text);
  await p.locator('#sInSilent').tap(); ok(await type(p) === 'playback' && await until(p, 'running'), 'on: heard in silent mode, at once', await type(p));
  await p.screenshot({ path: 'shots/silent-setting.png', timeout: 60000 }).catch(() => {});
  await p.go(); ok(await type(p) === 'playback' && await p.evaluate(() => document.getElementById('sInSilent').checked), 'kept the next time you open it', await type(p));
  await p.tap('#startBtn'); await until(p, 'running'); await p.evaluate(() => { __G.game.wantPause = true; __G.game.pause(); });
  await p.locator('#sInSilent').tap(); ok(await type(p) === 'ambient' && await until(p, 'running'), 'off again: back to normal, still sounding', await type(p));
  await p.locator('#sInSilent').tap(); await p.locator('#defaultsBtn').tap(); ok(await type(p) === 'ambient', 'Default turns it off', await type(p));
  ok(!p.errs.length, 'no errors', p.errs.join('; '));
};
const others = async () => {
  const p = await open(false); await p.tap('#startBtn'); ok(await until(p, 'running'), 'a phone without it: sound starts');
  ok(await p.evaluate(() => document.getElementById('sInSilentRow').classList.contains('hidden')), 'a phone without it: no setting'); ok(!p.errs.length, 'no errors there', p.errs.join('; '));
  const d = await open(true, false); ok(await d.evaluate(() => document.getElementById('sInSilentRow').classList.contains('hidden')), 'a computer: no setting');
};
await Promise.all([iphone(), others()]);
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'all ok');
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(fails.length ? 1 : 0);
