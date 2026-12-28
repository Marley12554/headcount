// The title on any screen: nothing of it cut off, and an iPhone app told a height a status bar short still fills the screen (src/game/view.js).
//   node tools/titlefit.mjs
import { open } from './harness.mjs';
const phone = (short) => `Object.defineProperty(navigator, 'standalone', { get: () => true }); Object.defineProperty(screen, 'width', { get: () => 402 }); Object.defineProperty(screen, 'height', { get: () => 874 }); ${short ? "window.__short = 62; Object.defineProperty(window, 'innerHeight', { get: () => document.documentElement.clientWidth === 874 && window.__short ? 340 : visualViewport.height });" : ''}`;
const look = () => { const R = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.right), Math.round(r.left)]; }; const bits = ['#title .lname', '#titleMenu', '#title .premise', '#titleFoot', '#ver'].map(R).filter((r) => r[1] > r[0]), apart = (a, b) => a[1] <= b[0] || b[1] <= a[0] || a[2] <= b[3] || b[2] <= a[3]; return { game: R('#game canvas'), title: R('#title'), all: [Math.min(...bits.map((r) => r[0])), Math.max(...bits.map((r) => r[1])), Math.max(...bits.map((r) => r[2]))], clear: bits.every((a, i) => bits.every((b, j) => j <= i || apart(a, b))), ver: R('#ver'), set: R('#titleSettings'), tall: document.documentElement.className  }; };
const say = (ok, t, m = '') => console.log(`${ok ? '  ok  ' : 'FAIL  '}${t} ${m}`);
const H = { 'app, told 340 of 402': [874, 402, true, phone(true)], 'app, told right': [874, 402, true, phone(false)], 'phone browser tab, 340 tall': [874, 340, true, ''], 'small phone': [568, 280, true, ''], 'laptop': [1280, 720, false, ''], 'itch frame': [960, 540, false, ''] };
for (const [k, [w, h, touch, init]] of Object.entries(H)) {
  if (process.argv[2] && !k.includes(process.argv[2])) continue;
  const o = await open({ w, h, touch, init: init + (touch ? ";addEventListener('DOMContentLoaded',()=>0);" : '') }), { page, ev } = o;
  if (touch) await ev(() => { document.body.classList.add('touch'); });
  await page.waitForTimeout(700); const r = await ev(look), full = h;
  say(r.game[0] === 0 && r.game[1] === full && r.game[2] === w && r.title[1] === full, `${k}: picture and title fill it`, JSON.stringify([r.game, r.title, r.tall]));
  say(r.all[0] >= 0 && r.all[1] <= full && r.all[2] <= w && r.clear, `${k}: all of the title is on it, and nothing over anything else`, JSON.stringify([r.all, r.clear]));
  say((r.tall === 'tall') === k.includes('told 340'), `${k}: the real size is stepped in only where it's wrong`);
  if (process.argv[3]) await page.screenshot({ timeout: 200000, path: `/tmp/tf-${w}x${h}-${r.tall || 'n'}.png` });
  if (k.includes('told 340')) {
    // laid out by the size itself, not by the window: the same with the window as short as it says. And it lets go when the phone puts it right
    await page.setViewportSize({ width: 874, height: 340 }); await page.waitForTimeout(400); const s = await ev(look);
    say(s.game[1] === 402 && s.title[1] === 402 && s.all[1] <= 402, `${k}: with the page itself that short`, JSON.stringify([s.game, s.title, s.all]));
    await ev(() => { window.__short = 0; }); await page.setViewportSize({ width: 874, height: 402 }); await page.waitForTimeout(600); const v = await ev(look);
    say(v.game[1] === 402 && !v.tall, `${k}: told right again`, JSON.stringify([v.game, v.tall]));
    await ev(() => { window.__short = 62; dispatchEvent(new Event('resize')); }); await page.waitForTimeout(500);
    const b = (await ev(look)).set; await ev(() => { window.__hit = ''; document.getElementById('titleSettings').addEventListener('click', () => { window.__hit = 'settings'; }); }); await page.mouse.click((b[2] + b[3]) / 2, (b[0] + b[1]) / 2);
    say(await ev(() => window.__hit) === 'settings', `${k}: a press near the bottom lands`, JSON.stringify(b));
  }
  await o.close();
}
process.exit();
