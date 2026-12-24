// the real start: title, Begin (no debug), walk outside, toward the doors
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
await page.goto('file://' + path.resolve('index.html'));
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: 'shots/s_title.png' });
await page.click('#startBtn');
await page.waitForTimeout(6000);
await page.screenshot({ path: 'shots/s_begin.png' });
const st = await page.evaluate(() => ({ cc: !document.getElementById('clickcatch').classList.contains('hidden'), pause: !document.getElementById('pause').classList.contains('hidden'), title: !document.getElementById('title').classList.contains('hidden') }));
console.log('after begin', JSON.stringify(st));
// in a headless browser pointer lock is refused: the click-catcher should be offered
if (st.cc) { await page.click('#clickcatch'); await page.waitForTimeout(500); }
await page.keyboard.down('KeyW'); await page.waitForTimeout(8000); await page.keyboard.up('KeyW');
await page.screenshot({ path: 'shots/s_walk.png' });
await page.keyboard.press('KeyF'); await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/s_light.png' });
console.log(errs.length ? errs.join('\n') : 'no errors');
await browser.close();
