// Turning a phone while the game loads: how long after each turn the page is laid out for the way the phone is held, with
// the "turn your phone" screen gone (sideways) or up and centred (upright). Turns at several moments of the load, from
// upright and from sideways, and at the title.
// usage: npm run dev && CHROME_PATH=... node tools/turnload.mjs [limit in ms, default 1200] [path of index.html]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const limit = +(process.argv[2] || 1200), file = path.resolve(process.argv[3] || 'index.html');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const UP = { width: 402, height: 874 }, SIDE = { width: 874, height: 402 };
const fails = [];
async function run(first) {
  const page = await browser.newPage({ viewport: first, hasTouch: true, isMobile: true });
  page.on('pageerror', (e) => fails.push('error: ' + e.message));
  await page.goto('file://' + file, { waitUntil: 'commit' });
  let now = first;
  const turn = async (when) => {
    now = now === UP ? SIDE : UP;
    const t = Date.now(); page.setViewportSize(now).catch(() => {});
    const r = await page.evaluate((w) => new Promise((res) => { const f = () => { if (innerWidth !== w) { requestAnimationFrame(f); return; } requestAnimationFrame(() => {
      const e = document.getElementById('rotate'), s = e && getComputedStyle(e).display, b = e && e.querySelector('svg').getBoundingClientRect(), l = document.getElementById('loading').getBoundingClientRect(), c = document.querySelector('#game canvas');
      res({ at: document.getElementById('loadmsg').textContent, shown: s === 'flex', dx: b.width ? Math.round(b.x + b.width / 2 - innerWidth / 2) : null, loading: [l.width, l.height], canvas: c && [c.clientWidth, c.clientHeight] }); }); }; f(); }), now.width);
    const ms = Date.now() - t, up = now === UP;
    const bad = [ms > limit && 'slow', r.shown !== up && (up ? 'the prompt is missing' : 'the prompt is still up'), up && Math.abs(r.dx) > 1 && 'the prompt is off centre by ' + r.dx].filter(Boolean);
    console.log(`  ${when}: turned ${up ? 'upright' : 'sideways'}, right after ${ms} ms (${r.at || 'start or end'})${bad.length ? '  ' + bad.join(', ') : ''}`);
    for (const x of bad) fails.push(`${when}: ${x}${x === 'slow' ? ' (' + ms + ' ms)' : ''}`);
  };
  const from = first === UP ? 'opened upright' : 'opened sideways', t0 = Date.now();
  // by the clock, not by what the page says it's doing: a page that's stuck can't say
  for (const s of [0.8, 2.5, 4.5, 6.5, 9, 11.5, 14]) { const w = s * 1000 - (Date.now() - t0); if (w > 0) await new Promise((r) => setTimeout(r, w)); await turn(`${from}, ${((Date.now() - t0) / 1000).toFixed(1)} s in`); }
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await turn(`${from}, at the title`); await turn(`${from}, at the title`);
  await page.close();
}
await run(UP); await run(SIDE);
await browser.close();
console.log(`== turning while it loads: ${fails.length ? 'FAIL\n  - ' + fails.join('\n  - ') : 'ok'}`);
process.exit(fails.length ? 1 : 0);
