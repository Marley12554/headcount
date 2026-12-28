// Crouched when you left, crouched when you come back: the page is thrown away and Continue pressed, with the phone's button, with
// Toggle crouch, holding the key, not holding it, in the low way out of the safe room, and from a run saved before it was kept.
// Real frames through the countdown. usage: npm run dev && CHROME_PATH=... node tools/staydown.mjs
import { createRequire } from 'module'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const must = (ok, l, v) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${l}${v === undefined ? '' : ' ' + JSON.stringify(v)}`); };
const only = process.argv[2];
for (const mode of ['touch', 'keys']) { if (only && only !== mode) continue;
  const phone = mode === 'touch', ctx = await browser.newContext(phone ? { viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => must(false, 'page error ' + e.message));
  await page.addInitScript(() => { for (const C of [window.WebGL2RenderingContext]) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) C.prototype[k] = () => {}; });
  const ev = (f, a) => page.evaluate(f, a), sleep = (ms) => page.waitForTimeout(ms);
  const load = async () => { await page.goto('file://' + path.resolve('index.html') + '?debug&save'); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 });
    await ev(() => { const G = __G; G.input.lock = () => {}; G.renderer.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); }; const F = G.world.ext.forest; if (F) for (const m of F.meshes) m.visible = false; G.monster.update = () => {}; G.director.update = () => {}; }); };
  const tap = async (sel) => { const b = await page.locator(sel).boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 3 }] }); await sleep(80); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const now = () => ev(() => ({ eye: +__G.player.eye.toFixed(2), low: __G.player.crouching, lit: document.getElementById('tbCrouch').classList.contains('on'), hold: +__G.game.holdT.toFixed(1), pos: __G.player.pos.toArray().map((v) => +v.toFixed(2)) }));
  const away = () => ev(() => { window.dispatchEvent(new Event('pagehide')); __G.saves = false; return localStorage.getItem('headcount.run'); });
  const over = async () => { await page.waitForFunction(() => __G.game.holdT <= 0, null, { timeout: 40000, polling: 50 }); await sleep(900); };
  const cont = () => phone ? tap('#contBtn') : page.click('#contBtn');
  // eye: how high you should be as the first frame shows, and after the countdown
  const back = async (what, first, after, lit) => { await load(); return async (go = cont) => { await go(); await sleep(250); const a = await now(); must(a.hold > 1 && (first ? a.eye < 1.05 : a.eye > 1.5), `${what}: ${first ? 'low' : 'standing'} from the first frame`, a); if (lit !== undefined) must(a.lit === lit, `${what}: the button's ${lit ? 'lit' : 'not lit'}`); await over(); const b = await now(); must(after ? b.eye < 1.05 && b.low : b.eye > 1.5 && !b.low, `${what}: ${after ? 'still low' : 'standing'} after the countdown`, b); return [a, b]; }; };
  await load(); await ev((phone) => { const G = __G; if (!phone) { G.game.settings.crouchToggle = true; G.game.applySettings ? G.game.applySettings() : 0; G.input.crouchToggle = true; try { const k = Object.keys(localStorage).find((q) => /settings/.test(q)); const s = JSON.parse(localStorage.getItem(k) || '{}'); s.crouchToggle = true; localStorage.setItem(k || 'headcount.settings', JSON.stringify(s)); } catch (e) { /* */ } } document.getElementById('startBtn').click(); G.game.holdT = 0; G.monster.reset(); if (G.partner) G.partner.enable(false); for (const f of ['sealed', 'obj.in']) G.setFlag(f); G.game.tp(31.5, -4, 29.5, 1.57, 0); }, phone);
  await sleep(1500);
  if (phone) {
    await tap('#tbCrouch'); await sleep(900); must((await now()).low, 'the button gets you down');
    await ev(() => { __G.input.letGo(); __G.game.pause(); }); await sleep(300); must(await ev(() => __G.game.paused), 'paused, as leaving the app does (it doesn\'t by itself with ?debug)'); await ev(() => __G.game.resume()); await sleep(700); must((await now()).low && (await now()).lit, 'and coming back to it, or closing the menu, leaves you down');
    const run = await away(); await (await back('phone, crouched', true, true, true))(); await tap('#tbCrouch'); await sleep(800); must(!(await now()).low, 'and the button gets you up again');
    await away(); await (await back('phone, standing', false, false, false))();
    await ev(() => { __G.saves = false; }); const old = JSON.parse(run); delete old.p.low; delete old.p.latch; await ev((r) => localStorage.setItem('headcount.run', r), JSON.stringify(old)); await load(); await cont(); await sleep(250); await over(); const o = await now(); must(!o.low && !o.lit && o.eye > 1.5 && Math.hypot(o.pos[0] - old.p.x, o.pos[2] - old.p.z) < 0.1, 'a run from before comes back as it always did: standing, in the same place', o);
    await ev(() => { __G.game.tp(30.6, -4, 29.5, 1.57, 0); }); await tap('#tbCrouch'); await sleep(900); await ev(() => __G.game.tp(29.5, -4, 29.5, 1.57, 0)); await sleep(300); await away(); const [h] = await (await back('phone, in the low way through', true, true, true))(); must(Math.abs(h.pos[0] - 29.5) < 0.05 && Math.abs(h.pos[2] - 29.5) < 0.05, 'and right where you were in it', h.pos);
  } else {
    await page.keyboard.press('KeyC', { delay: 60 }); await sleep(900); must((await now()).low, 'a press gets you down, with Toggle crouch'); await away(); await (await back('Toggle crouch', true, true))(); await page.keyboard.press('KeyC', { delay: 60 }); await sleep(800); must(!(await now()).low, 'and a press gets you up');
    await ev(() => { const k = Object.keys(localStorage).find((q) => /settings/.test(q)); const s = JSON.parse(localStorage.getItem(k)); s.crouchToggle = false; localStorage.setItem(k, JSON.stringify(s)); __G.input.crouchToggle = false; }); await page.keyboard.down('KeyC'); await sleep(900); await away(); await page.keyboard.up('KeyC');
    await (await back('held key, let go of', false, false))(); await page.keyboard.down('KeyC'); await sleep(900); await away(); await page.keyboard.up('KeyC'); const go = await back('held key, still held', true, true); await page.keyboard.down('KeyC'); await go(); await page.keyboard.up('KeyC'); await sleep(800); must(!(await now()).low, 'and up when you let go');
  }
  await ctx.close();
}
console.log(bad ? `${bad} FAILED` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
