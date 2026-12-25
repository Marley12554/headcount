// fullscreen: the settings box and Alt+Enter enter and leave the browser's fullscreen, the box follows the
// real state, and the renderer resizes with it
import { open } from './harness.mjs';
const { ev, close, page } = await open({ w: 960, h: 540 });
const state = () => ev(() => ({ fs: !!(document.fullscreenElement || document.webkitFullscreenElement), box: document.getElementById('sFull').checked, row: !document.getElementById('sFullRow').classList.contains('hidden'), canvas: [__G.renderer.r.domElement.width, __G.renderer.r.domElement.height], win: [innerWidth, innerHeight] }));
const fails = [];
const alt = async () => { await page.keyboard.down('Alt'); await page.keyboard.press('Enter'); await page.keyboard.up('Alt'); await page.waitForTimeout(6000); };
console.log('start', JSON.stringify(await state()));
await page.click('#titleSettings');
await alt();
const a = await state(); console.log('after Alt+Enter', JSON.stringify(a));
if (!a.fs || !a.box) fails.push('Alt+Enter did not enter fullscreen, or the box did not follow');
if (a.canvas[0] !== a.win[0] || a.canvas[1] !== a.win[1]) fails.push('the canvas did not follow the window');
await alt();
const b = await state(); console.log('after Alt+Enter again', JSON.stringify(b));
if (b.fs || b.box) fails.push('Alt+Enter did not leave fullscreen, or the box did not follow');
// headless Chromium turns down a second request on the same page without a word, so the box is tried on a
// fresh page (it must also fall back to unticked when a request goes nowhere, checked above by the wait)
await page.reload({ timeout: 240000 }); await page.waitForFunction(() => window.__G && __G.renderer, null, { timeout: 120000 });
await page.click('#titleSettings'); await page.click('#sFull'); await page.waitForTimeout(6000);
const c = await state(); console.log('after the box', JSON.stringify(c));
if (!c.fs || !c.box) fails.push('the box did not enter fullscreen');
await ev(() => document.exitFullscreen()); await page.waitForTimeout(6000);
const d = await state(); console.log('after the browser leaves it (Esc)', JSON.stringify(d));
if (d.fs || d.box) fails.push('the box did not follow the browser leaving fullscreen');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
