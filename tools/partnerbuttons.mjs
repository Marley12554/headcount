// The Mark and Talk buttons on a phone keep working through a game (a playtest: mid-game both stopped doing
// anything). After each thing below, both buttons are tapped and each must open its wheel (then it's closed).
// usage: npm run dev && CHROME_PATH=... node tools/partnerbuttons.mjs
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 });
await page.evaluate(() => { const G = __G; G.game.settings.partner = true; G.game.applySettings(); });
await page.tap('#startBtn');
await page.waitForFunction(() => __G.state === 'play', null, { timeout: 60000 });
await page.evaluate(() => { const G = __G; G.director.cool = 1e9; G.director.canHunt = () => false; G.monster.active = false; });
const frames = async (n) => { for (let i = 0; i < n; i++) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); };
await frames(4);
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const center = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width > 0 && getComputedStyle(document.querySelector(s)).display !== 'none']; }, sel);
const tapAt = async ([x, y], id = 1) => { await touch('touchStart', [{ x, y, id }]); await frames(1); await touch('touchEnd', []); await frames(3); };
const what = () => page.evaluate(() => { const G = __G, pa = G.partner; return { state: G.state, alive: pa.alive, enabled: pa.enabled, reading: !!G.ui.reading, open: pa.wheelOpen, wk: pa.wk }; });
const fails = [];
const check = async (when) => {
  for (const [sel, wk] of [['#tbTalk', 'T'], ['#tbMark', 'Q']]) {
    const c = await center(sel);
    if (!c[2]) { fails.push(`${when}: ${sel} not shown`); continue; }
    // whatever is under the button's middle: it must be the button
    const top = await page.evaluate(([x, y, s]) => { const e = document.elementFromPoint(x, y); return e && e.closest ? (e.closest(s) ? 'button' : (e.id || e.className || e.tagName)) : 'nothing'; }, [c[0], c[1], sel]);
    await tapAt(c);
    const s = await what();
    const ok = s.open && s.wk === wk;
    console.log(`  ${when}: ${sel} -> ${ok ? 'opens' : 'NOTHING'} (on top: ${top}; ${JSON.stringify(s)})`);
    if (!ok) fails.push(`${when}: ${sel} did nothing (${top} on top; ${JSON.stringify(s)})`);
    await page.evaluate(() => __G.partner.closeWheel(false)); await frames(2);
  }
};
await check('start');
// a choice made by tapping it, then the buttons again
await tapAt(await center('#tbTalk'));
const opt = await page.evaluate(() => { const W = __G.partner.wheel, o = W.opts[0], r = o.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await tapAt(opt); await frames(5);
await check('after picking from the wheel');
// the talk button pressed twice (opens, then closes)
await tapAt(await center('#tbTalk')); await tapAt(await center('#tbTalk'));
await check('after the talk button twice');
// a tap off the wheel closes it
await tapAt(await center('#tbMark')); await tapAt([120, 60]);
await check('after tapping off the mark wheel');
// a finger down on the button, slid off and let go elsewhere
{ const [x, y] = await center('#tbTalk'); await touch('touchStart', [{ x, y, id: 3 }]); await frames(1); await touch('touchMove', [{ x: x - 200, y: y + 150, id: 3 }]); await frames(1); await touch('touchEnd', []); await frames(3); await page.evaluate(() => __G.partner.closeWheel(false)); }
await check('after sliding off a button');
// walking with the stick held while tapping
await touch('touchStart', [{ x: 160, y: 330, id: 7 }]); await touch('touchMove', [{ x: 160, y: 290, id: 7 }]); await frames(10);
for (const [sel, wk] of [['#tbTalk', 'T'], ['#tbMark', 'Q']]) {
  const [x, y] = await center(sel);
  await touch('touchStart', [{ x: 160, y: 290, id: 7 }, { x, y, id: 8 }]); await frames(1); await touch('touchEnd', [{ x, y, id: 8 }]); await frames(3); // (lifts the tapping finger, the stick stays held)
  const s = await what(); s.dbg = await page.evaluate(() => ({ keys: Object.keys(__G.input.keys).filter((k) => __G.input.keys[k]), snap: !!__G.partner.snapMark, marks: (__G.partner.marks || []).length })); console.log(`  walking: ${sel} -> ${s.open && s.wk === wk ? 'opens' : 'NOTHING'} ${JSON.stringify(s)}`); if (!(s.open && s.wk === wk)) fails.push(`walking: ${sel} did nothing`);
  await page.evaluate(() => __G.partner.closeWheel(false)); await frames(2);
}
await touch('touchEnd', []); await frames(3);
// the bag opened and shut
await tapAt(await center('#tbInv')); await frames(5); await tapAt(await center('#tbInv')); await frames(5);
await check('after the bag');
// paused and resumed
await tapAt(await center('#tbPause')); await frames(5);
await page.evaluate(() => __G.game.resume()); await frames(5);
await check('after pausing');
// you caught and back at the side door
await page.evaluate(() => __G.game.respawn()); await frames(30);
await page.waitForFunction(() => __G.state === 'play', null, { timeout: 60000 });
await check('after you were caught');
// Clyde taken: the buttons show he's gone (dimmed), and work again once he's back up
await page.evaluate(() => __G.partner.taken()); await frames(10);
{ const dim = await page.evaluate(() => document.body.classList.contains('partnerDown') && parseFloat(getComputedStyle(document.getElementById('tbTalk')).opacity) < 0.5);
  console.log(`  with Clyde down: buttons dimmed ${dim}`); if (!dim) fails.push('with Clyde down the buttons looked the same as ever'); }
await page.evaluate(() => { const pa = __G.partner; pa.deadT = 1e3; }); await frames(10);
await check('with Clyde back up');
console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no errors');
console.log(`== buttons: ${fails.length ? 'FAIL\n  - ' + fails.join('\n  - ') : 'ok'}`);
await browser.close();
process.exit(fails.length ? 1 : 0);
