// the phone install: serves the built game over http (from the repo root, after npm run build), checks the
// service worker takes over and caches the game, that it starts offline, that a new build is picked up on the
// next launch (with the Updated note) and then plays offline too, and the touch layout on a phone-sized screen.
// usage: npm run build && CHROME_PATH=... node tools/pwa.mjs
// serves a copy of the game over http, installs it, plays it offline, then pushes a new build and checks it's picked up
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import fs from 'fs'; import { execSync, spawn } from 'child_process';
const SRC = process.cwd(), WWW = '/tmp/www/headcount';
execSync(`rm -rf /tmp/www && mkdir -p ${WWW} && cp ${SRC}/index.html ${SRC}/sw.js ${SRC}/manifest.webmanifest ${SRC}/icon-*.png ${WWW}/`);
const srv = spawn('python3', ['-m', 'http.server', '8123', '--bind', '127.0.0.1'], { cwd: '/tmp/www', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.setDefaultTimeout(300000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const URL = 'http://127.0.0.1:8123/headcount/';
const loaded = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('loadmsg').textContent.startsWith('error'), null, { timeout: 300000 });
const build = () => page.evaluate(() => { const m = document.documentElement.innerHTML.match(/hc_build[^]*?/); return (window.__hcb = [...document.scripts].map((s) => s.textContent).join('').match(/"([0-9a-f]{12})"/) || [])[1]; });
const fails = [];
await page.goto(URL); await loaded();
const v1 = await build();
const swOk = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
await page.reload(); await loaded();
const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
const cached = await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return { keys: ks, files: (await c.keys()).map((r) => new URL(r.url).pathname) }; });
console.log('v1', v1, 'sw', swOk, 'controlled', controlled, JSON.stringify(cached));
if (!swOk || !controlled) fails.push('service worker did not take control');
const touch = await page.evaluate(() => ({ touch: document.body.classList.contains('touch'), scale: __G ? null : null }));
// offline
await ctx.setOffline(true);
await page.reload(); await loaded();
const off = await page.evaluate(() => ({ msg: document.getElementById('loadmsg').textContent, title: !document.getElementById('title').classList.contains('hidden') }));
console.log('offline', JSON.stringify(off));
if (!off.title) fails.push('the game did not start offline');
await ctx.setOffline(false);
// a new push: rebuild with a different version
const html2 = fs.readFileSync(WWW + '/index.html', 'utf8').split(v1).join('aaaaaaaaaaaa');
fs.writeFileSync(WWW + '/index.html', html2);
fs.writeFileSync(WWW + '/sw.js', fs.readFileSync(WWW + '/sw.js', 'utf8').split(v1).join('aaaaaaaaaaaa'));
await page.reload(); await loaded();
const v2 = await build();
const note = await page.evaluate(() => document.getElementById('updNote').classList.contains('show'));
console.log('after push', v2, 'note', note);
if (v2 !== 'aaaaaaaaaaaa') fails.push('the new build was not loaded on the next launch: ' + v2);
if (!note) fails.push('no updated note');
// and the new one plays offline too
await new Promise((r) => setTimeout(r, 2500));
await ctx.setOffline(true); await page.reload(); await loaded();
const v3 = await build(); console.log('offline after push', v3);
if (v3 !== 'aaaaaaaaaaaa') fails.push('offline after the push it started the old build: ' + v3);
await ctx.setOffline(false);
// the touch layout, in game
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('headcount.settings') || '{}'); s.partner = true; localStorage.setItem('headcount.settings', JSON.stringify(s)); });
await page.goto(URL + '?debug'); await loaded();
const t = await page.evaluate(() => { const G = __G; return { touch: document.body.classList.contains('touch'), scale: G.game.settings.scale, rt: G.renderer.rt.width, want: Math.floor(innerWidth * devicePixelRatio) }; });
await page.tap('#startBtn'); await page.waitForTimeout(4000);
await page.screenshot({ path: 'shots/phone-ingame.png', timeout: 300000 });
const btns = await page.evaluate(() => [...document.querySelectorAll('#touch .tb')].map((b) => { const r = b.getBoundingClientRect(); return b.id + ':' + (r.width > 0 && getComputedStyle(b).display !== 'none' ? 'shown' : 'hidden'); }));
console.log('touch', JSON.stringify(t), btns.join(' '));
if (!t.touch) fails.push('not in touch mode on a phone');
if (t.scale !== 1) fails.push('phone render scale ' + t.scale);
if (t.rt !== t.want) fails.push('phone 3D not drawn at the screen\'s pixel density: ' + t.rt + ', wanted ' + t.want);
if (!btns.includes('tbMark:shown')) fails.push('no mark button with Clyde on');
console.log(errs.length ? errs.join('\n') : 'no errors');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await browser.close(); srv.kill();
process.exit(fails.length ? 1 : 0);
