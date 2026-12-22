// Clyde's wheels on a phone: open the talk wheel with its button, tap "Wait here" and Clyde waits; open it
// again, slide a finger from the middle onto "Stay close" and let go, and he follows; tap Cancel and nothing
// changes; open the mark wheel with the Mark button and tap off the choices, and it closes.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 });
await page.evaluate(() => { const G = __G; G.game.settings.partner = true; G.game.applySettings(); });
await page.tap('#startBtn');
await page.waitForFunction(() => __G.state === 'play', null, { timeout: 60000 });
await page.evaluate(() => { const G = __G; G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {}; });
const frames = async (n) => { for (let i = 0; i < n; i++) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); };
await frames(4);
const cdp = await ctx.newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const center = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const optCenter = (label) => page.evaluate((l) => { const W = __G.partner.wheel; const o = [...W.opts, W.cancel].find((e) => e.textContent.replace(/\s/g, '') === l.replace(/\s/g, '')); const r = o.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, label);
const st = () => page.evaluate(() => ({ open: __G.partner.wheelOpen, mode: __G.partner.mode, wk: __G.partner.wk }));
const fails = [];
const tapAt = async ([x, y]) => { await touch('touchStart', x, y); await frames(1); await touch('touchEnd', x, y); await frames(3); };
// 1: tap a choice
await tapAt(await center('#tbTalk')); let s = await st(); console.log('talk button', JSON.stringify(s));
if (!s.open) fails.push('the talk button did not open the wheel');
await tapAt(await optCenter('Wait')); s = await st(); console.log('tap Wait here', JSON.stringify(s));
if (s.open || s.mode !== 'wait') fails.push('tapping Wait here did nothing: ' + JSON.stringify(s));
// 2: slide onto a choice and let go
await tapAt(await center('#tbTalk'));
const [cx, cy] = [466, 215], [tx, ty] = await optCenter('Stay close');
await touch('touchStart', cx, cy); await frames(1);
for (let k = 1; k <= 6; k++) { await touch('touchMove', cx + (tx - cx) * k / 6, cy + (ty - cy) * k / 6); await frames(1); }
s = await st(); if (!s.open) fails.push('the wheel closed when a finger went down in the middle');
await touch('touchEnd', tx, ty); await frames(3); s = await st(); console.log('slide to Stay close', JSON.stringify(s));
if (s.open || s.mode !== 'follow') fails.push('sliding to Stay close and letting go did nothing: ' + JSON.stringify(s));
// 3: Cancel changes nothing
await tapAt(await center('#tbTalk'));
await tapAt(await optCenter('Cancel')); s = await st(); console.log('Cancel', JSON.stringify(s));
if (s.open || s.mode !== 'follow') fails.push('Cancel should close and change nothing: ' + JSON.stringify(s));
// 4: mark wheel, tap off the choices
await tapAt(await center('#tbMark')); s = await st(); console.log('mark button', JSON.stringify(s));
if (!s.open || s.wk !== 'Q') fails.push('the Mark button did not open the mark wheel');
await tapAt([60, 60]); s = await st(); console.log('tap off', JSON.stringify(s));
if (s.open) fails.push('a tap off the choices did not close the mark wheel');
console.log(errs.length ? errs.join('\n') : 'no errors');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await browser.close();
process.exit(fails.length ? 1 : 0);
