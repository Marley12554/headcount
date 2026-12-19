import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 160, height: 90 } });
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
const r = await page.evaluate(() => __G.interact.items.map((it, i) => {
  const p = typeof it.pos === 'function' ? it.pos() : it.pos;
  const src = (it.use || it.onHold || (() => {})).toString().replace(/\s+/g, ' ').slice(0, 150);
  return `${i} L${it.level ?? '-'} (${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}) ${it.hold ? 'hold' + it.hold + ' ' : ''}${it.name || it.id || ''} | ${src}`;
}).join('\n'));
console.log(r);
await browser.close();
