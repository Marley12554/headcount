// The loading screen by itself, its clock held, so each picture is an exact moment of it: does the band bend what it passes over, is it different every
// frame, does it leave the rest alone, and does it never flash?   npm run dev; node tools/loadband.mjs [pics=dir from to fps] [size=1280x643]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import os from 'os';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
const [w, h] = arg('size', '1280x643').split('x').map(Number), pics = arg('pics', ''), from = +arg('from', 0), to = +arg('to', 8), fps = +arg('fps', 30);
// the page without the game in it
const html = fs.readFileSync('index.html', 'utf8'), i = html.lastIndexOf('<script>'), file = path.join(os.tmpdir(), `loadband-${process.pid}.html`); fs.writeFileSync(file, html.slice(0, i) + '</body></html>');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote'] }), page = await b.newPage({ viewport: { width: w, height: h } });
page.on('pageerror', (e) => console.log('FAIL: ' + e.message)); await page.goto('file://' + file); await page.waitForTimeout(500);
const say = (ok, t) => console.log((ok ? 'ok: ' : 'FAIL: ') + t);
const at = async (t) => { await page.evaluate((t) => new Promise((done) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; } const row = document.querySelector('#loadbar i'); row.style.width = Math.floor(Math.min(1, t / 9) * 28) / 28 * 100 + '%'; document.getElementById('loadpct').textContent = Math.round(Math.min(1, t / 9) * 100) + '%'; __band.onmessage = (m) => { if (m.data === t) requestAnimationFrame(() => requestAnimationFrame(done)); }; __band.postMessage({ at: t }); }), t); };
say(await page.evaluate(() => !!window.__band), 'the band is there');
if (pics) { fs.mkdirSync(pics, { recursive: true }); for (let k = 0, n = Math.round((to - from) * fps); k < n; k++) { await at(from + k / fps); await page.screenshot({ path: `${pics}/${String(k).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); } }
else {
  const shot = async (t) => { await at(t); return page.evaluate(async (u) => { const im = await createImageBitmap(await (await fetch(u)).blob()), c = new OffscreenCanvas(320, 160), g = c.getContext('2d'); g.drawImage(im, 0, 0, 320, 160); return [...g.getImageData(0, 0, 320, 160).data]; }, 'data:image/png;base64,' + (await page.screenshot()).toString('base64')); };
  // the page's own slips and hiss stopped: what's left moving is the band
  await page.addStyleTag({ content: '#loading *, #loading { animation: none !important; } .lnoise { display: none; } #loadrow { visibility: hidden; }' });
  const rows = (p) => Array.from({ length: 160 }, (_, y) => { let s = 0; for (let x = 0; x < 320; x++) s += p[(y * 320 + x) * 4 + 1]; return s / 320; }), base = await shot(0), F = []; for (let k = 0; k < 24; k++) F.push(await shot(2.6 + k / 30));
  const diff = (a, b) => Array.from({ length: 160 }, (_, y) => { let s = 0; for (let x = 0; x < 320; x++) s += Math.abs(a[(y * 320 + x) * 4 + 1] - b[(y * 320 + x) * 4 + 1]); return s / 320; });
  const hit = F.map((f) => diff(f, base).map((v) => v > 1.5)), tall = hit.map((r) => r.filter(Boolean).length / 160), chg = F.slice(1).map((f, i) => Math.max(...diff(f, F[i]))), mean = F.map((f) => rows(f).reduce((a, b) => a + b) / 160), m0 = rows(base).reduce((a, b) => a + b) / 160;
  say(Math.max(...tall) < 0.4 && Math.min(...tall) > 0.02, `it's on ${(Math.min(...tall) * 100).toFixed(0)} to ${(Math.max(...tall) * 100).toFixed(0)}% of the lines and leaves the rest alone`);
  say(Math.min(...chg) > 2, `no two frames the same (the line that changed most, least: ${Math.min(...chg).toFixed(1)})`);
  const jump = Math.max(...mean.slice(1).map((v, i) => Math.abs(v - mean[i]))); say(jump < 2 && Math.max(...mean) - m0 < 5, `no flash: the whole picture's light is ${m0.toFixed(1)}, ${mean.reduce((a, b) => a + b) / mean.length - m0 < 0 ? '' : '+'}${(mean.reduce((a, b) => a + b) / mean.length - m0).toFixed(1)} with it there, and never moves more than ${jump.toFixed(2)} of 255 in a frame`);
  await page.evaluate(() => { const l = document.getElementById('loading'); l.classList.add('hidden', 'off'); }); await page.waitForTimeout(100); say(await page.evaluate(() => !window.__band && !document.querySelector('.lband')), 'and it goes when the loading is over');
}
await b.close(); fs.unlinkSync(file);
