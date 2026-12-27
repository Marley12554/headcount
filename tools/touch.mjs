// Touch test: phone-sized landscape context, real multi-touch through CDP.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
const file = 'file://' + path.resolve('index.html');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto(file);
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const st = () => page.evaluate(() => ({ touch: document.body.classList.contains('touch'), playing: document.body.classList.contains('playing'), state: __G.state, paused: __G.game.paused, x: +__G.player.pos.x.toFixed(2), z: +__G.player.pos.z.toFixed(2), yaw: +__G.player.yaw.toFixed(3), pitch: +__G.player.pitch.toFixed(3), joy: [+__G.input?.joyX?.toFixed?.(2)], light: __G.flashlight.on, crouch: __G.player.crouching, inv: !document.getElementById('invScreen').classList.contains('hidden') }));
console.log('title', await page.evaluate(() => [document.body.classList.contains('touch'), getComputedStyle(document.querySelector('.ctl.tch')).display, getComputedStyle(document.querySelector('.ctl.desk')).display]));
if (await page.evaluate(() => !document.getElementById('tapOn').classList.contains('hidden'))) { await page.tap('#tapOn'); await page.waitForTimeout(2500); }
await page.tap('#startBtn', { timeout: 200000 });
await page.waitForTimeout(1500);
console.log('after start', await st());
await page.screenshot({ path: 'shots/touch_hud.png', timeout: 300000 });
// 1) joystick forward (left side) and simultaneously drag look on the right
await touch('touchStart', [[150, 280, 1]]);
await touch('touchMove', [[150, 230, 1]]);
await touch('touchStart', [[150, 230, 1], [600, 200, 2]]);
const s0 = await st();
for (let i = 1; i <= 10; i++) { await touch('touchMove', [[150, 228, 1], [600 + i * 12, 200 + i * 2, 2]]); await page.waitForTimeout(60); }
await page.waitForTimeout(1500);
const s1 = await st();
console.log('stick+look', { dx: +(s1.x - s0.x).toFixed(2), dz: +(s1.z - s0.z).toFixed(2), dyaw: +(s1.yaw - s0.yaw).toFixed(3), dpitch: +(s1.pitch - s0.pitch).toFixed(3) });
await page.screenshot({ path: 'shots/touch_joy.png', timeout: 300000 });
// 2) third finger also looking (two look fingers at once)
await touch('touchStart', [[150, 228, 1], [720, 220, 2], [500, 150, 3]]);
const s2 = await st();
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[150, 228, 1], [720 - i * 6, 220, 2], [500 - i * 6, 150, 3]]); await page.waitForTimeout(40); }
const s3 = await st();
console.log('two look fingers', { dyaw: +(s3.yaw - s2.yaw).toFixed(3) });
await touch('touchEnd', []);
await page.waitForTimeout(400);
const s4 = await st();
await page.waitForTimeout(600);
const s5 = await st();
console.log('released: drift', +(Math.hypot(s5.x - s4.x, s5.z - s4.z)).toFixed(3));
// the base stays where the thumb left it; the stick inside recentres
const jb = await page.evaluate(() => { const j = document.getElementById('joy'), r = j.getBoundingClientRect(); return { placed: j.classList.contains('placed'), cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), knob: j.firstElementChild.style.transform }; });
console.log('joystick after release', jb, jb.placed && Math.abs(jb.cx - 150) < 3 && Math.abs(jb.cy - 280) < 3 && /translate\(0px, 0px\)/.test(jb.knob) ? 'ok: base stayed, stick centred' : 'FAIL');
// 3) run: push far past the rim
await touch('touchStart', [[150, 300, 4]]);
await touch('touchMove', [[150, 180, 4]]);
await page.waitForTimeout(200);
console.log('run', await page.evaluate(() => [document.getElementById('joy').classList.contains('run')]));
await touch('touchEnd', []);
// 4) buttons: light, crouch, pockets, use, pause
const tapEl = async (sel) => { const b = await page.locator(sel).boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2; await touch('touchStart', [[x, y, 9]]); await page.waitForTimeout(120); await touch('touchEnd', []); await page.waitForTimeout(250); };
const l0 = (await st()).light; await tapEl('#tbLight'); const l1 = (await st()).light;
await tapEl('#tbCrouch'); const c1 = (await st()).crouch; await tapEl('#tbCrouch'); const c2 = (await st()).crouch;
await tapEl('#tbInv'); const i1 = (await st()).inv; await tapEl('#tbInv'); const i2 = (await st()).inv;
console.log('buttons', { light: [l0, l1], crouch: [c1, c2], inv: [i1, i2] });
await tapEl('#tbPause');
console.log('pause', await st());
await page.tap('#resumeBtn', { timeout: 300000 }); await page.waitForTimeout(300);
console.log('resume', await st());
console.log(errs.length ? errs.join('\n') : 'no errors');
await browser.close();
