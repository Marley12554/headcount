// Words on a phone: every spoken line, item name and note at real iPhone screen sizes. Checks that nothing is smaller
// than it should be, that what's said never lands on the sprint bar, the hotbar, the buttons, the joystick or itself
// however it wraps, that lines sit low on the screen, and that notes and menus fit.
// usage: npm run dev && CHROME_PATH=... node tools/phonetext.mjs
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
// every line either of you can say, read from the source, so a new long one is tested without touching this file
const partnerSrc = fs.readFileSync('src/game/partner.js', 'utf8');
const doorSrc = fs.readFileSync('src/game/doorlines.js', 'utf8');
const strings = (name, src = partnerSrc) => { const i = src.indexOf('const ' + name), j = src.indexOf('\n};', i); return [...src.slice(i, j).matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map((m) => (m[1] || m[2] || '').replace(/\\(.)/g, '$1')).filter((t) => /[ .?!]/.test(t)); };
const CLYDE = strings('LINES'), YOU = [...strings('YOU_SAY'), ...strings('DOOR_LINES', doorSrc)];
const OPEN = [...fs.readFileSync('src/game/game.js', 'utf8').matchAll(/youSay\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
const byLen = (a) => [...new Set(a)].sort((x, y) => y.length - x.length);
const { NOTES } = await import(path.resolve('src/game/notes.js'));
const fails = [];
const shapes = [
  { name: 'iPhone 16 Pro', w: 874, h: 402, side: 62, bottom: 21 }, { name: 'iPhone 15', w: 852, h: 393, side: 59, bottom: 21 },
  { name: 'iPhone 16 Pro Max', w: 956, h: 440, side: 62, bottom: 21 }, { name: 'iPhone SE', w: 667, h: 375, side: 0, bottom: 0 },
];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(); page.on('pageerror', (e) => fails.push('page error: ' + e.message));
const cdp = await ctx.newCDPSession(page);
await page.goto('file://' + path.resolve('index.html') + '?debug');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
await page.evaluate(async () => {
  const G = __G; window.requestAnimationFrame = () => 0;
  G.game.startHeadless(); document.body.classList.add('playing', 'partnerOn');
  for (const [i, n] of [['a', 'Elevator card'], ['b', 'BMU key'], ['c', 'Crowbar'], ['d', 'IT access badge'], ['e', 'Fire extinguisher']]) G.give(i, n, '');
  G.ui.updateHotbar(0.03);
  const st = document.createElement('style'); st.textContent = '*{transition:none!important}'; document.head.appendChild(st);
  if (!document.getElementById('youtalk')) { const e = document.createElement('div'); e.id = 'youtalk'; e.innerHTML = '<b class="who">You</b><span></span>'; document.getElementById('ptalk').before(e); }
});
for (const S of shapes) {
  await page.setViewportSize({ width: S.w, height: S.h });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: S.bottom, left: S.side, right: S.side } });
  await page.evaluate(() => __G.ui.uiScale());
  const r = await page.evaluate(({ CLYDE, OPEN, YOU, NOTES, S }) => {
    const $ = (i) => document.getElementById(i), out = { fails: [], low: 0, lines: 0 };
    const box = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
    const words = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter((q) => q.width > 1).map((q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom })); };
    const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    const ring = (a, id) => { const c = box($(id)), cx = (c.l + c.r) / 2, cy = (c.t + c.b) / 2, R = (c.r - c.l) / 2; return Math.hypot(Math.max(a.l - cx, 0, cx - a.r), Math.max(a.t - cy, 0, cy - a.b)) < R; };
    const px = (e) => parseFloat(getComputedStyle(e).fontSize);
    const min = (what, e, n) => { if (e && px(e) < n) out.fails.push(`${what} is ${px(e).toFixed(1)} px, under ${n}`); };
    $('stam').classList.add('show'); $('stamIcon').classList.add('show');
    const T = { you: $('youtalk'), cl: $('ptalk'), cap: $('caption'), hot: $('hotName') };
    const scene = (you, cl, hot, cap = '', cls = '') => {
      T.you.querySelector('span').textContent = you; T.cl.querySelector('span:last-child').textContent = cl; T.hot.textContent = hot; T.cap.textContent = cap;
      T.cl.className = cls; T.you.classList.toggle('show', !!you); T.cl.classList.toggle('show', !!cl); T.hot.classList.toggle('show', !!hot); T.cap.classList.toggle('show', !!cap);
      const up = Object.entries(T).filter(([, e]) => e.classList.contains('show')).map(([k, e]) => [k, words(e)]);
      const what = [you, cl, hot, cap].filter(Boolean).join(' / ').slice(0, 90);
      for (const [k, ws] of up) for (const w of ws) {
        if (hit(w, box($('stam'))) || hit(w, box($('stamIcon')))) out.fails.push(`${k} on the sprint bar: ${what}`);
        if ([...document.querySelectorAll('#hotbar .hs')].some((h) => hit(w, box(h)))) out.fails.push(`${k} on the hotbar: ${what}`);
        for (const id of ['tbRun', 'tbCrouch', 'tbUse', 'tbLight', 'joy']) if (ring(w, id)) out.fails.push(`${k} on ${id}: ${what}`);
        for (const [k2, ws2] of up) if (k2 !== k) for (const w2 of ws2) if (hit({ ...w, t: w.t + 2, b: w.b - 2 }, w2)) out.fails.push(`${k} on ${k2}: ${what}`);
      }
      const all = up.flatMap(([, w]) => w); out.lines = Math.max(out.lines, new Set(all.map((w) => Math.round(w.b / 6))).size);
      return innerHeight - Math.max(...all.map((w) => w.b));
    };
    for (const l of OPEN) out.low = Math.max(out.low, scene(l, '', ''));
    // empty pockets: no hotbar, so the lines drop to just over the home bar, and still clear the sprint bar
    $('hotbar').classList.add('empty'); for (const l of [...OPEN, ...CLYDE.slice(0, 20)]) { const b = scene(OPEN.includes(l) ? l : '', OPEN.includes(l) ? '' : l, ''); out.empty = Math.max(out.empty || 0, b); if (b < S.bottom) out.fails.push(`under the home bar: ${l}`); if (box($('stam')).b > innerHeight - S.bottom) out.fails.push('the sprint bar is under the home bar'); }
    $('hotbar').classList.remove('empty');
    for (const l of OPEN) scene(l, '', 'Fire extinguisher');
    for (const c of CLYDE) for (const k of ['', 'whisper', 'far', 'echo', 'muffled']) scene('', c, '', '', k);
    for (const c of CLYDE.slice(0, 8)) for (const y of YOU.slice(0, 6)) scene(y, c, 'Fire extinguisher');
    scene('', CLYDE[0], 'Fire extinguisher', 'It needs a key. Somebody here must have one.');
    scene('Stay close.', "I'm right here.", 'Crowbar'); min('your line', T.you, 16); min("Clyde's line", T.cl.querySelector('span:last-child'), 16);
    T.cl.className = 'show faint'; min('a faint line', T.cl.querySelector('span:last-child'), 12.4); T.cl.className = 'show whisper'; min('a whisper', T.cl, 14); min('hint', T.cap, 16); min('item name', T.hot, 14); min('use prompt', document.querySelector('#usePrompt .lbl'), 15);
    for (const e of Object.values(T)) e.classList.remove('show');
    // the wheel's words are drawn in its own units
    __G.partner.openWheel('T'); for (const W of Object.values(__G.partner.wheels)) { W.el.classList.add('show'); const z = W.el.querySelector('.ring').getBoundingClientRect().width / 200; for (const t of W.el.querySelectorAll('.opt text')) if (px(t) * z < 12) out.fails.push(`wheel word "${t.textContent}" is ${(px(t) * z).toFixed(1)} px`); W.el.classList.remove('show'); } __G.partner.closeWheel(false);
    // notes: none wider than its paper, nothing tiny
    for (const [id, n] of Object.entries(NOTES)) {
      if (!n.html) continue; __G.ui.openNote({ html: n.html, style: n.style, selfLit: true }); const p = $('paperBody');
      if (p.scrollWidth > p.clientWidth + 1) out.fails.push(`note ${id} is ${p.scrollWidth - p.clientWidth} px too wide`);
      for (const e of p.querySelectorAll('*')) if ([...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && px(e) < 11.5) out.fails.push(`note ${id}: "${e.textContent.trim().slice(0, 24)}" is ${px(e).toFixed(1)} px`);
      __G.ui.closeNote();
    }
    // menus: big enough, and all on screen or able to scroll
    for (const id of ['title', 'pause', 'controls']) {
      const m = $(id), was = m.classList.contains('hidden'); m.classList.remove('hidden');
      for (const e of m.querySelectorAll('*')) if (e.offsetParent && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && px(e) < (e.id === 'ver' ? 11 : 12)) out.fails.push(`${id}: "${e.textContent.trim().slice(0, 24)}" is ${px(e)} px`);
      const kids = [...m.children].filter((e) => e.offsetParent && e.id !== 'ver'), v = $('ver'), scroll = getComputedStyle(m).overflowY === 'auto' && m.scrollHeight > m.clientHeight;
      m.scrollTop = 0; const top = Math.min(...kids.map((e) => box(e).t)); if (top < -1) out.fails.push(`${id}: the top is cut off by ${(-top).toFixed(0)} px`);
      if (!scroll) for (const e of kids) if (box(e).b > innerHeight - S.bottom + 1) out.fails.push(`${id}: "${e.textContent.trim().slice(0, 20)}" runs off the bottom`);
      if (id === 'title') for (const e of kids) if (hit(box(v), box(e))) out.fails.push(`title: the version is on "${e.textContent.trim().slice(0, 20)}"`);
      m.classList.toggle('hidden', was);
    }
    return out;
  }, { CLYDE: byLen(CLYDE), YOU: byLen(YOU), OPEN: byLen(OPEN), NOTES, S });
  console.log(`${S.name}: lines sit ${r.low.toFixed(0)} px off the bottom (${r.empty.toFixed(0)} with empty pockets), up to ${r.lines} rows at once, ${r.fails.length} problems`);
  if (r.low > S.bottom + 60) r.fails.push(`lines sit too high: ${r.low.toFixed(0)} px off the bottom`);
  for (const f of new Set(r.fails)) fails.push(`${S.name}: ${f}`);
}
await browser.close();
console.log(`${byLen(CLYDE).length} of Clyde's lines, ${byLen(YOU).length + OPEN.length} of yours, ${Object.keys(NOTES).length} notes`);
console.log(fails.length ? `FAIL (${fails.length})\n - ` + fails.slice(0, 60).join('\n - ') : 'all ok');
process.exit(fails.length ? 1 : 0);
