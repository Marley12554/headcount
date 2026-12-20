// page zoom is blocked: Ctrl + scroll (a trackpad pinch arrives as this), Ctrl/Cmd with + - 0, and Safari's
// gesture events are all cancelled by the page; a plain scroll is left alone for the game
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
const r = await ev(() => {
  const out = {};
  const fire = (target, e) => { target.dispatchEvent(e); return e.defaultPrevented; };
  out.ctrlWheel = fire(window, new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true }));
  out.cmdWheel = fire(window, new WheelEvent('wheel', { deltaY: -100, metaKey: true, cancelable: true }));
  out.plainWheelLeftAlone = !fire(window, new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
  for (const [k, code, mod] of [['+', 'Equal', 'ctrlKey'], ['-', 'Minus', 'ctrlKey'], ['0', 'Digit0', 'ctrlKey'], ['+', 'Equal', 'metaKey'], ['-', 'Minus', 'metaKey'], ['0', 'Digit0', 'metaKey']])
    out[mod + code] = fire(window, new KeyboardEvent('keydown', { key: k, code, [mod]: true, cancelable: true }));
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) out[g] = fire(document, new Event(g, { cancelable: true }));
  return out;
});
const bad = Object.entries(r).filter(([, v]) => !v).map(([k]) => k);
console.log(JSON.stringify(r));
console.log(bad.length ? 'FAIL: not blocked: ' + bad.join(', ') : 'ok');
await close();
process.exit(bad.length ? 1 : 0);
