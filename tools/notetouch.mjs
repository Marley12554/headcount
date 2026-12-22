// A note on a phone: the buttons, joystick and hotbar clear off it, the X and a tap anywhere close it, a drag on either
// side scrolls it, and everything is back at once however it closes (X, tap, walking off, a catch, a respawn). Also the
// item close-up and the inventory panel. usage: npm run dev && CHROME_PATH=... node tools/notetouch.mjs [outdir for pictures]
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const out = process.argv[2], fails = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: out ? 3 : 1 });
const page = await ctx.newPage(); page.on('pageerror', (e) => fails.push('page error: ' + e.message));
const cdp = await ctx.newCDPSession(page), ev = (f, a) => page.evaluate(f, a);
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
await ev(() => {
  window.requestAnimationFrame = () => 0; const G = __G; G.game.startHeadless(); document.body.classList.add('playing', 'partnerOn'); G.director.canHunt = () => false; G.monster.active = false;
  const st = document.createElement('style'); st.textContent = '#paper{transition:none!important}'; document.head.appendChild(st);
  for (const [i, n] of [['a', 'Elevator card'], ['b', 'BMU key'], ['c', 'Crowbar'], ['d', 'IT access badge'], ['e', 'Fire extinguisher']]) G.give(i, n, 'Floors 8, 11'); G.ui.updateHotbar(0.03);
  G.game.tp(16, 12, 25.25, -Math.PI / 2, 0);
  // one frame of the game without the slow drawing: the simulation, then the page and buttons, then input is spent
  window.tick = (n = 1) => { for (let i = 0; i < n; i++) { G.game.sim(1 / 30); G.ui.update(1 / 30); G.input.endFrame(); } };
  const vis = (e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && r.width > 0; };
  window.look = () => {
    const p = document.getElementById('paper').getBoundingClientRect(), over = [], up = {};
    for (const s of ['#tbRun', '#tbCrouch', '#tbUse', '#tbLight', '#tbPause', '#tbInv', '#tbTalk', '#tbMark', '#joy', '#hotbar', '#tbClose']) { const e = document.querySelector(s), r = e.getBoundingClientRect(); up[s] = vis(e); if (up[s] && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top) over.push(s); }
    return { over, up, reading: !!G.ui.reading, cls: document.body.classList.contains('reading') };
  };
  window.long = { html: '<h1>Test</h1>' + '<p>Something to read here, a line or two long, so that the page has to scroll on a phone.</p>'.repeat(14) };
  window.open1 = () => { G.ui.openNote(long); tick(15); };
});
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const tap = async (x, y) => { await touch('touchStart', x, y); await touch('touchEnd', x, y); };
const drag = async (x, y, dx, dy) => { await touch('touchStart', x, y); for (let i = 1; i <= 5; i++) await touch('touchMove', x + dx * i / 5, y + dy * i / 5); };
const back = async (how) => { const s = await ev(() => look()); if (s.reading || s.cls) fails.push(`${how}: the note did not close`); for (const [k, v] of Object.entries(s.up)) if (k === '#tbClose' ? v : !v) fails.push(`${how}: ${k} is ${v ? 'still up' : 'not back'}`); console.log(`${how}: ${s.reading ? 'still open' : 'closed, everything back'}`); };
const before = await ev(() => look()); for (const [k, v] of Object.entries(before.up)) if (k !== '#tbClose' && !v) fails.push(`${k} missing before the test`);
for (const [w, h, side, bottom] of [[667, 375, 0, 0], [852, 393, 59, 21], [956, 440, 62, 21], [874, 402, 62, 21]]) {
  await page.setViewportSize({ width: w, height: h }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom, left: side, right: side } }); await ev(() => __G.ui.uiScale());
  for (const kind of ['note', 'item']) {
    const r = await ev((kind) => { if (kind === 'item') { __G.ui.inspect('e'); tick(15); } else open1(); const s = look(), q = document.getElementById('tbClose').getBoundingClientRect(); s.x = [q.left, q.top, q.right, q.bottom]; return s; }, kind);
    if (r.over.length) fails.push(`${w}: over the ${kind}: ${r.over.join(', ')}`); if (!r.up['#tbClose']) fails.push(`${w}: no X on the ${kind}`); if (r.x[2] > w - side || r.x[1] < 0) fails.push(`${w}: the X is off the safe area`);
    console.log(`${w}x${h} ${kind}: over it: ${r.over.join(', ') || 'nothing'}; X at ${r.x.map(Math.round)}`);
    if (out && w === 874) await page.screenshot({ path: `${out}/${kind}.png`, timeout: 60000 });
    await tap((r.x[0] + r.x[2]) / 2, (r.x[1] + r.x[3]) / 2); await ev(() => tick()); await back(`  X on the ${kind}`);
  }
  const inv = await ev(() => { __G.ui.toggleInv(true); const p = document.querySelector('.invPanel').getBoundingClientRect(); const hit = ['tbRun', 'tbCrouch', 'tbUse', 'tbLight', 'tbInv'].filter((i) => { const r = document.getElementById(i).getBoundingClientRect(); return r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top; }); __G.ui.toggleInv(false); return hit; });
  if (inv.length) fails.push(`${w}: the inventory panel is under ${inv.join(', ')}`);
}
for (const [n, x, y] of [['tap on the middle', 437, 200], ['tap on the left of the page', 220, 200], ['tap left of the page', 90, 200], ['tap right of the page', 760, 250]]) { await ev(() => open1()); await tap(x, y); await ev(() => tick()); await back(n); }
for (const [n, x] of [['left', 220], ['right', 640]]) {
  await ev(() => { open1(); window.p0 = [__G.player.pos.x, __G.player.pos.z]; }); await drag(x, 300, 0, -150);
  const s = await ev(() => { tick(10); const p = __G.player.pos; return { top: document.getElementById('paper').scrollTop, moved: Math.hypot(p.x - p0[0], p.z - p0[1]), open: !!__G.ui.reading }; }); await touch('touchEnd');
  console.log(`drag on the ${n} of the page: scrolled ${Math.round(s.top)}, walked ${s.moved.toFixed(2)} m`); if (s.top < 100 || s.moved > 0.05 || !s.open) fails.push(`drag on the ${n}: ${JSON.stringify(s)}`);
  await ev(() => { __G.ui.closeNote(); tick(); });
}
await ev(() => open1()); await drag(90, 200, 0, -58); await ev(() => tick(60)); await touch('touchEnd'); await ev(() => tick()); await back('walking off with the left thumb');
// caught mid-read: closed on the very step it happens, and the buttons are there again after the respawn
const k = await ev(() => { const G = __G; open1(); G.monster.active = true; G.monster.floor = G.player.zone.floor || G.monster.floor; const f = G.player.fwd; G.monster.pos.set(G.player.pos.x + 1.2, G.player.pos.y, G.player.pos.z); G.monster.kill(); const at = look(); let s = 0; for (; s < 40 && G.state !== 'play'; s += 1 / 30) tick(); return { at, s, state: G.state }; });
if (k.at.reading || k.at.cls) fails.push('caught mid-read: the note stayed up'); if (k.state !== 'play') fails.push('caught mid-read: never respawned'); await back(`caught mid-read (back in play after ${k.s.toFixed(1)} s)`);
await ev(() => { __G.monster.active = false; open1(); __G.game.respawn(); }); await back('respawn mid-read');
await browser.close(); console.log(fails.length ? `FAIL\n - ${fails.join('\n - ')}` : 'all ok'); process.exit(fails.length ? 1 : 0);
