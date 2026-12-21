// the graphics settings: each preset sets render scale, shadows, glow and lens effects as it says; a change
// to any of those makes it Custom; grain and the frame-rate counter switch; a phone starts on Ultra and a
// computer on High (the game as made). Pictures of the menu on both into shots/.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [];
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true }]]) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  await page.goto('file://' + path.resolve('index.html') + '?debug');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'));
  const st = () => page.evaluate(() => { const G = __G, s = G.game.settings, U = G.renderer.uniforms; return { preset: s.preset, scale: s.scale, shadowQ: s.shadowQ, map: G.flashlight.spot.shadow.mapSize.x, cast: G.flashlight.spot.castShadow, bloom: G.renderer.bloom, aberr: U.aberr.value, grain: U.grain.value, ui: document.getElementById('sPreset').value }; });
  let s = await st(); console.log(name, 'start', JSON.stringify(s));
  const want0 = name === 'phone' ? 'ultra' : 'high';
  if (s.preset !== want0) fails.push(`${name} should start on ${want0}, is ${s.preset}`);
  await page.evaluate(() => { __G.game.startHeadless(); __G.game.wantPause = true; __G.game.pause(); });
  await page.selectOption('#sPreset', 'low'); s = await st(); console.log(name, 'low', JSON.stringify(s));
  if (s.scale !== 0.7 || s.map !== 512 || s.bloom || s.aberr !== 0) fails.push(name + ' Low did not set its values: ' + JSON.stringify(s));
  await page.selectOption('#sShadowQ', 'off'); s = await st();
  if (s.cast || s.preset !== 'custom' || s.ui !== 'custom') fails.push(name + ' shadows off should turn them off and make it Custom: ' + JSON.stringify(s));
  await page.selectOption('#sPreset', 'ultra'); s = await st(); console.log(name, 'ultra', JSON.stringify(s));
  if (s.scale !== 1 || s.map !== 2048 || !s.cast || !s.bloom || s.aberr === 0) fails.push(name + ' Ultra did not set its values: ' + JSON.stringify(s));
  await page.click('#sGrain'); s = await st(); if (s.grain !== 0) fails.push(name + ' grain did not switch off');
  await page.click('#sGrain');
  await page.screenshot({ path: `shots/settings-${name}.png`, timeout: 300000 });
  await page.click('#sFps');
  await page.evaluate(() => { __G.game.resume(); __G.game.paused = false; });
  for (let i = 0; i < 40; i++) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const f = await page.evaluate(() => { const e = document.getElementById('fps'); return { shown: getComputedStyle(e).display !== 'none', text: e.textContent }; });
  console.log(name, 'fps', JSON.stringify(f));
  if (!f.shown || !/\d+ fps/.test(f.text)) fails.push(name + ' frame rate not shown: ' + JSON.stringify(f));
  await ctx.close();
}
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await browser.close();
process.exit(fails.length ? 1 : 0);
