// The cursor over work done by hand goes exactly as far as your own pointer would: a hand movement that takes the loose pointer 300 px
// over the menu takes the drawn one 300 px, in whatever units the browser counts a held mouse (see curPx in src/game/input.js), at any
// look setting. First with made-up mice, each in its own units; then what
// it makes of the browser's own. (Held, a browser without a screen puts its mouse back after every move, so that can't be tried here)
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/cursorpx.mjs [1|1.5]
import { open } from './harness.mjs';
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? '  ' : '  FAIL ') + t); };
for (const dsf of process.argv[2] ? [+process.argv[2]] : [1, 1.5]) {
  const { page, ev, close } = await open({ w: 1200, h: 700, dsf }); await ev(() => { window.requestAnimationFrame = () => 0; });
  for (const [name, unit] of [['page pixels', 1], ['real pixels, screen at 125%', 1.25], ['at 150%', 1.5], ['at 150%, page zoomed to 80%', 1.2], ['points, page zoomed to 125%', 0.8]]) {
    const r = await ev((unit) => {
      const I = __G.input, U = __G.ui, D = devicePixelRatio, out = []; I.pxGot = I.pxSaid = I.pxLast = 0; I.pxAt = null; I.pxDpr = D; I.locked = false; let x = 100, acc = 0, sent = 0, ts = 0;
      const mv = (dx) => { x += dx; acc += dx * unit; const m = Math.round(acc - sent); sent += m; const e = new MouseEvent('mousemove', { clientX: Math.round(x), clientY: 300, movementX: m }); Object.defineProperty(e, 'timeStamp', { value: ts += 8 }); window.dispatchEvent(e); };
      for (let k = 0; k < 4; k++) { for (let i = 0; i < 40; i++) mv(3 + (i % 7)); for (let i = 0; i < 40; i++) mv(-3 - (i % 7)); }
      for (const s of [0.4, 2.4, 8]) { I.sens = s; I.locked = true; U.vcx = 0.2; const a = x; for (let i = 0; i < 50; i++) { mv(6); I.mdx = I.mdx || 0; U.moveCursor(); I.mdx = 0; I.mdy = 0; } out.push([(U.vcx - 0.2) * innerWidth, x - a]); } I.locked = false; return out; }, unit);
    say(r.every(([a, b]) => Math.abs(a / b - 1) < 0.02), `${name}${dsf > 1 ? ' (drawn at ' + dsf + ')' : ''}: ${r.map(([a, b]) => a.toFixed(0) + ' of ' + b).join(', ')} px, look setting at 1, 6 and 20`);
  }
  await ev(() => { const I = __G.input; I.pxGot = I.pxSaid = I.pxLast = 0; I.pxAt = null; }); for (let i = 0; i < 40; i++) await page.mouse.move(200 + (i % 30) * 9, 300 + (i % 20) * 5);
  const u = await ev(() => __G.input.pxLast); say(Math.abs(u - 1) < 0.02, `the browser's own mouse, drawn at ${dsf}: ${u.toFixed(2)} page pixels to one of its own`);
  await close();
}
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
