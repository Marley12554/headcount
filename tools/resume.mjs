// leaving the game on a phone and coming back: the 3D picture always fills the screen again. Turns the
// phone to portrait and back while the game is "in the background", and also forces the picture to a stale
// portrait size with no event at all (what iOS can leave behind), and checks the next frames fit it
// to the screen, camera shape included.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 874, height: 402 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 });
await page.evaluate(() => { const G = __G; G.game.startHeadless(); G.monster.active = false; G.monster.update = () => {}; });
const frames = async (n) => { for (let i = 0; i < n; i++) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); };
const fit = () => page.evaluate(() => { const c = __G.renderer.r.domElement; return { w: c.clientWidth, h: c.clientHeight, sw: innerWidth, sh: innerHeight, aspect: +__G.cam.aspect.toFixed(3), hudUi: getComputedStyle(document.getElementById('hud')).getPropertyValue('--ui') }; });
const fails = [];
const ok = (r, what) => { console.log(what, JSON.stringify(r)); if (r.w !== r.sw || r.h !== r.sh || Math.abs(r.aspect - r.sw / r.sh) > 0.01) fails.push(what + ': picture ' + r.w + 'x' + r.h + ' on a ' + r.sw + 'x' + r.sh + ' screen, aspect ' + r.aspect); };
await frames(3); ok(await fit(), 'start');
await page.setViewportSize({ width: 402, height: 874 }); await frames(3);
await page.setViewportSize({ width: 874, height: 402 }); await frames(3); ok(await fit(), 'portrait and back');
// stale portrait size, no event
await page.evaluate(() => { const G = __G; G.renderer.r.setSize(402, 402); G.cam.aspect = 402 / 874; G.cam.updateProjectionMatrix(); });
await frames(3); ok(await fit(), 'stale size, no event');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await browser.close();
process.exit(fails.length ? 1 : 0);
