// usage: node tools/shot.mjs script.json  -> runs steps, saves screenshots to shots/
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import fs from 'fs';
import path from 'path';
const file = 'file://' + path.resolve('index.html') + '?debug';
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const W = steps.w || 960, H = steps.h || 540;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); else if (steps.log) console.log('log:', m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
const t0 = Date.now();
await page.goto(file);
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('loadmsg').textContent.startsWith('error'), null, { timeout: 180000 });
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1) + 's', await page.evaluate(() => document.getElementById('loadmsg').textContent));
for (const s of steps.steps) {
  if (s.eval) { const r = await page.evaluate(s.eval); if (r !== undefined && r !== null) console.log('eval:', typeof r === 'string' ? r : JSON.stringify(r)); }
  if (s.wait) await page.waitForTimeout(s.wait);
  // wait for game time to pass (headless runs slower than real time)
  if (s.gwait) { const t1 = await page.evaluate(() => __G.t); await page.waitForFunction((t) => __G.t > t, t1 + s.gwait / 1000, { timeout: 120000, polling: 100 }); }
  if (s.until) { try { await page.waitForFunction(s.until, null, { timeout: s.timeout || 60000, polling: 100 }); } catch (e) { console.log('until timed out:', s.until); } }
  if (s.key) { await page.keyboard.down(s.key); await page.waitForTimeout(s.hold || 100); await page.keyboard.up(s.key); }
  if (s.shot) { await page.screenshot({ path: 'shots/' + s.shot + '.png' }); console.log('shot', s.shot); }
}
const fps = await page.evaluate(() => { return new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else res(n / ((performance.now() - t) / 1000)); }; requestAnimationFrame(f); }); });
console.log('fps(swiftshader)', fps.toFixed(1));
console.log(errs.length ? errs.slice(0, 30).join('\n') : 'no errors');
await browser.close();
