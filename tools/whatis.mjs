// what built the geometry at a point? needs the dev build.  node tools/whatis.mjs '[[x,yLocal,z],...]' [mat]
// y is floor-local (0 = that floor's floor); every floor is listed, so read the call chain to pick yours
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const pts = JSON.parse(process.argv[2]), mat = process.argv[3];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.goto('file://' + path.resolve('index.html') + '?debug&trace');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
const r = await page.evaluate(([pts, mat]) => pts.map((p) => {
  const e = 0.03;
  const hits = (globalThis.__BUILD_TRACE || []).filter((t) => (!mat || t[0] === mat) && p[0] > t[1] - e && p[0] < t[4] + e && p[1] > t[2] - e && p[1] < t[5] + e && p[2] > t[3] - e && p[2] < t[6] + e);
  return [p, hits.slice(0, 8).map((t) => t[0] + ' [' + t.slice(1, 7).map((v) => v.toFixed(2)).join(',') + '] ' + t[7])];
}), [pts, mat]);
for (const [p, h] of r) { console.log(JSON.stringify(p)); for (const l of h) console.log('   ' + l); }
await browser.close();
