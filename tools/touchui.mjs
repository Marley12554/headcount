// Touch HUD and inventory on iPhone-sized screens, with the notch / Dynamic Island safe areas emulated.
// Checks that no button or text sits inside an unsafe inset, that buttons don't overlap each other, the
// stamina bar or the joystick, and that the inventory opens, shows its cards, opens one up close and
// closes from a tap outside. Screenshots go to shots/.  usage: npm run dev && CHROME_PATH=... node tools/touchui.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
import fs from 'fs';
fs.mkdirSync('shots', { recursive: true });
const file = 'file://' + path.resolve('index.html') + '?debug';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [];
// iPhone 15 Pro: 393 x 852 points; Dynamic Island inset 59 top in portrait, 59 left/right in landscape
const shapes = [
  { name: 'landscape', w: 852, h: 393, ins: { top: 0, right: 59, bottom: 21, left: 59 } },
  { name: 'portrait', w: 393, h: 852, ins: { top: 59, right: 0, bottom: 34, left: 0 } },
];
for (const S of shapes) {
  const ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  let insetsOk = true;
  try { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: S.ins }); } catch (e) { insetsOk = false; fails.push(`${S.name}: couldn't emulate safe-area insets (${e.message})`); }
  await page.goto(file);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
  const envs = await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(d); const c = getComputedStyle(d); const r = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat); d.remove(); return r; });
  console.log(`${S.name}: env(safe-area-inset) = ${envs.join(', ')}${insetsOk ? '' : ' (not emulated)'}`);
  await page.evaluate(() => { const G = __G; G.game.startHeadless(); document.body.classList.add('playing'); if (G.monster) { G.monster.active = false; G.monster.update = () => {}; } });
  await page.waitForTimeout(400);
  const tapSel = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 7 }] }); await page.waitForTimeout(80); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300); };
  const safe = (r, what) => {
    const [t, rt, bt, l] = envs;
    if (r.left < l - 0.5 || r.top < t - 0.5 || r.right > S.w - rt + 0.5 || r.bottom > S.h - bt + 0.5) fails.push(`${S.name}: ${what} reaches into the unsafe area (${Math.round(r.left)},${Math.round(r.top)} - ${Math.round(r.right)},${Math.round(r.bottom)})`);
  };
  if (S.name === 'landscape') {
    // HUD: buttons in the safe area, not on each other, the stamina bar or the joystick
    await page.evaluate(() => { document.getElementById('stam').classList.add('show'); });
    const R = await page.evaluate(() => Object.fromEntries(['tbRun', 'tbCrouch', 'tbUse', 'tbLight', 'tbInv', 'tbPause', 'joy', 'stam'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width }]; })));
    for (const k of ['tbRun', 'tbCrouch', 'tbUse', 'tbLight', 'tbInv', 'tbPause']) safe(R[k], k);
    // round buttons overlap only if their circles do; anything else by its box
    const round = (k) => k.startsWith('tb') || k === 'joy';
    const ov = (a, b, ka, kb) => {
      if (round(ka) && round(kb)) { const ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2, bx = (b.left + b.right) / 2, by = (b.top + b.bottom) / 2; return Math.hypot(ax - bx, ay - by) < (a.right - a.left) / 2 + (b.right - b.left) / 2; }
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    };
    const ks = Object.keys(R);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (ov(R[ks[i]], R[ks[j]], ks[i], ks[j])) fails.push(`landscape: ${ks[i]} overlaps ${ks[j]}`);
    // the arc: angles of the three small buttons around the big one
    const c = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], [bx, by] = c(R.tbRun);
    const ang = ['tbCrouch', 'tbUse', 'tbLight'].map((k) => { const [x, y] = c(R[k]); return Math.atan2(by - y, x - bx) * 180 / Math.PI; });
    console.log(`landscape: sizes big ${R.tbRun.w}, small ${R.tbUse.w}, bag ${R.tbInv.w}; arc ${ang.map((a) => a.toFixed(0)).join(', ')} deg (spread ${(Math.max(...ang) - Math.min(...ang)).toFixed(0)})`);
    await page.screenshot({ path: `shots/ios_${S.name}_hud.png`, timeout: 300000 });
  }
  if (S.name === 'portrait') {
    // the game plays in landscape; portrait shows the turn-your-phone screen, which must be centred and clear
    const rot = await page.evaluate(() => { const e = document.getElementById('rotate'); const s = getComputedStyle(e); const r = e.querySelector('svg').getBoundingClientRect(); return { shown: s.display !== 'none', left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
    console.log('portrait: rotate screen', rot.shown ? 'shown' : 'NOT shown');
    if (!rot.shown) fails.push('portrait: no rotate screen');
    safe(rot, 'rotate icon');
    await page.screenshot({ path: `shots/ios_${S.name}.png`, timeout: 300000 });
    await ctx.close();
    continue;
  }
  // inventory, empty
  await tapSel('#tbInv');
  const e0 = await page.evaluate(() => ({ open: !document.getElementById('invScreen').classList.contains('hidden'), cards: [...document.querySelectorAll('.invItem')].map((c) => c.textContent) }));
  if (!e0.open) fails.push(`${S.name}: the bag button didn't open the inventory`);
  console.log(`${S.name}: empty inventory`, JSON.stringify(e0));
  await page.waitForTimeout(300); await page.screenshot({ path: `shots/ios_${S.name}_inv_empty.png`, timeout: 300000 });
  await tapSel('#tbInv');
  if (await page.evaluate(() => !document.getElementById('invScreen').classList.contains('hidden'))) fails.push(`${S.name}: the bag button didn't close the inventory`);
  // with several things in hand
  await page.evaluate(() => { const G = __G; G.give('t_card', 'Elevator card', 'Floors 8, 11'); G.give('t_key', 'BMU key', 'Red tag.'); G.give('t_crow', 'Crowbar', ''); G.give('t_badge', 'IT access badge', 'Data Center'); G.give('t_ext', 'Fire extinguisher', 'Heavy. Half full.'); });
  await tapSel('#tbInv'); await page.waitForTimeout(300);
  const cards = await page.evaluate(() => [...document.querySelectorAll('.invItem')].map((c) => { const r = c.getBoundingClientRect(); return { t: c.textContent, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }));
  for (const cd of cards) safe(cd, 'card ' + cd.t);
  const panel = await page.evaluate(() => { const r = document.querySelector('.invPanel').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
  safe(panel, 'inventory panel');
  console.log(`${S.name}: ${cards.length} cards: ${cards.map((c) => c.t).join(', ')}`);
  await page.screenshot({ path: `shots/ios_${S.name}_inv_items.png`, timeout: 300000 });
  // tap a card: it opens up close; then close it
  await tapSel('.invItem[data-id="t_key"]'); await page.waitForTimeout(1500); // let it finish opening
  const ins = await page.evaluate(() => ({ reading: !!__G.ui.reading, cls: document.getElementById('paper').className, text: document.getElementById('paperBody').textContent }));
  if (!ins.reading || !/item/.test(ins.cls)) fails.push(`${S.name}: tapping a card didn't open it up close`);
  // measure once it has stopped moving (a slow software renderer can still be mid-slide after the wait)
  const rect = () => page.evaluate(() => { const r = document.getElementById('paper').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
  let pr = await rect();
  for (let k = 0, still = 0; k < 40 && still < 3; k++) { await page.waitForTimeout(500); const q = await rect(); still = Math.abs(q.top - pr.top) + Math.abs(q.left - pr.left) < 0.5 ? still + 1 : 0; pr = q; }
  // (frames can be seconds apart here: put the slide at its end rather than guess from how still it looks)
  await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* a looping one */ } })); pr = await rect();
  safe(pr, 'item close-up');
  await page.screenshot({ path: `shots/ios_${S.name}_item.png`, timeout: 300000 });
  // tap outside closes the inventory
  await page.evaluate(() => __G.ui.closeNote());
  await tapSel('#tbInv');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: S.w / 2, y: S.h - envs[2] - 4, id: 8 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
  // a synthesized touch doesn't always fire click in headless; fall back to a click at the same spot
  if (await page.evaluate(() => !document.getElementById('invScreen').classList.contains('hidden'))) await page.mouse.click(S.w / 2, S.h - envs[2] - 4);
  if (await page.evaluate(() => !document.getElementById('invScreen').classList.contains('hidden'))) fails.push(`${S.name}: a tap outside the panel didn't close the inventory`);
  // pause menu text inside the safe area
  await page.evaluate(() => __G.game.pause && (__G.game.wantPause = true, __G.game.pause()));
  await page.waitForTimeout(300);
  const pz = await page.evaluate(() => [...document.querySelectorAll('#pause .pt, #pause .setting, #pause .mi, #pause .calib')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }));
  const scrolls = await page.evaluate(() => { const p = document.getElementById('pset'); return getComputedStyle(p).overflowY === 'auto' && p.scrollHeight > p.clientHeight; });
  // in a scrolling menu, only the rows the menu's own box shows right now count (it is kept inside the safe area)
  const box = await page.evaluate(() => { const p = document.getElementById('pset'), r = p.getBoundingClientRect(), c = getComputedStyle(p); return { top: r.top + parseFloat(c.paddingTop) - 1, bottom: r.bottom - parseFloat(c.paddingBottom) + 1 }; });
  pz.forEach((r, i) => { if (!scrolls || (r.bottom <= box.bottom && r.top >= box.top)) safe(r, 'pause menu row ' + i); });
  // and the first row (the title) must start on screen, inside the safe area
  if (pz.length) safe(pz[0], 'pause title');
  await page.screenshot({ path: `shots/ios_${S.name}_pause.png`, timeout: 300000 });
  if (errs.length) fails.push(`${S.name}: page errors: ${errs.join(' | ')}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'all ok');
process.exit(fails.length ? 1 : 0);
