// The work done by hand, and what counts as a click, a tap or letting go when things happen between two frames: the mouse flicked
// off the X (or on to it) just after the button went down, a finger the phone takes away, a
// pause in the middle. (Taking hold of the controls themselves: genpanel.mjs.) Real frames; the events are sent together, so no frame comes between them.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/clicks.mjs     (about a minute)
import { open } from './harness.mjs';
const { ev, page, close } = await open({ w: 1280, h: 720 }); let bad = 0; const must = (ok, l, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${l}${v === undefined || ok ? '' : ' ' + JSON.stringify(v)}`); };
await ev(() => { const G = __G, T = G.tower, I = G.input; I.lock = () => { I.locked = true; }; document.getElementById('startBtn').click(); I.locked = true; G.state = 'play'; G.game.holdT = 0; G.monster.reset(); G.monster.update = () => {}; G.director.update = () => {}; G.director.onEvent = () => {}; G.partner.enable(false); for (const k of ['fuelValve', 'sealed', 'say.fuel', 'say.shut', 'obj.in']) G.setFlag(k);
  const gen = window.gen = G.world.floors.get(T.BASEMENT).gen; gen.fuel = 1; const root = document.getElementById('touch');
  window.frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  window.put = async () => { if (G.game.paused) G.game.resume(); G.game.holdT = 0; I.letGo(); I.locked = true; if (G.atWork) G.atWork.leave(); Object.assign(gen, { st: 0, p: 0, primes: 0 }); G.player.vel.set(0, 0); G.game.tp(30.9, -4, 5, -Math.PI / 2, -0.1); await frames(3); G.interact.items.find((q) => q.verb === 'Start the generator').use(); for (let i = 0; i < 200 && !(G.atWork && G.atWork.ready); i++) await frames(1); };
  window.M = (t, dx = 0, dy = 0) => window.dispatchEvent(new MouseEvent(t, { button: 0, buttons: t === 'mouseup' ? 0 : 1, movementX: dx, movementY: dy }));
  window.F = (t, id, x, y) => { const q = new Touch({ identifier: id, target: root, clientX: x, clientY: y }); root.dispatchEvent(new TouchEvent(t, { changedTouches: [q], touches: t === 'touchstart' ? [q] : [], bubbles: true, cancelable: true })); };
  window.K = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code }));
  window.mid = (id) => { if (id === 'pad') { const r = G.atWork.pad.rect(G.cam); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; } const b = document.getElementById(id).getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; };
  window.cur = (x, y) => { G.ui.vcx = x / innerWidth; G.ui.vcy = y / innerHeight; }; window.S = () => ({ at: !!G.atWork, up: !!(G.atWork && G.atWork.pad.up), p: +gen.p.toFixed(3), pr: gen.primes, down: I.mouseDown, act: !!(I.workTouch && I.workTouch.act) }); });
const go = (f, a) => ev(f, a), MV = await ev(() => 2.4 / (__G.input.sens || 1)); let s;
console.log('the mouse, in one frame');
await go(() => put()); s = await go(async (k) => { cur(...mid('workX')); await frames(2); M('mousedown'); M('mousemove', -300 * k, 200 * k); await frames(3); return S(); }, MV / 2); must(!s.at && !s.pr, 'pressed on the X, then flicked away: off it', s);
await go(() => put()); s = await go(async (k) => { const [x, y] = mid('workX'); cur(x - 150, y + 150); await frames(2); M('mousedown'); M('mousemove', 150 * k, -150 * k); await frames(3); const r = S(); M('mouseup'); return r; }, MV); must(s.at && !s.up, 'pressed beside it, then flicked on to it: still at it', s);
await go(() => put()); s = await go(async (k) => { const [x, y] = mid('workX'); cur(x - 150, y + 150); await frames(2); M('mousemove', 150 * k, -150 * k); M('mousedown'); M('mousemove', -200 * k, 100 * k); await frames(3); return S(); }, MV); must(!s.at, 'moved on to it, pressed, moved off: off it', s);
await go(() => put()); s = await go(async (k) => { cur(...mid('pad')); await frames(2); M('mousedown'); M('mousemove', 350 * k, 0); M('mouseup'); await frames(4); return S(); }, MV / 2); must(s.up && !s.pr, 'pressed on the notepad, then flicked away: it comes up', s);
s = await go(async (k) => { await frames(30); const [x, y] = mid('workX'); cur(x, y); await frames(2); M('mousedown'); M('mousemove', -300 * k, 200 * k); await frames(3); return S(); }, MV / 2); must(!s.at, 'with it up, pressed on the X and flicked away: off it, not just the page away', s);
await go(() => put()); s = await go(async (k) => { const [x, y] = mid('pad'); cur(x + 320, y - 60); await frames(2); M('mousedown'); M('mousemove', -320 * k, 60 * k); await frames(3); const r = S(); M('mouseup'); return r; }, MV); must(s.at && !s.up, 'pressed off the notepad, flicked on to it: it stays where it hangs', s);
console.log('pausing');
await go(() => put()); s = await go(async () => { cur(...mid('pad')); await frames(2); M('mousedown'); await frames(2); const a = S(); for (let i = 0; i < 40; i++) await frames(1); __G.input.letGo(); await frames(3); const b = S(); M('mouseup'); return [a, b]; }); must(s[0].up && s[1].up, 'the notepad held up, and cut off: it stays up', s);
await go(() => put()); s = await go(async () => { cur(...mid('pad')); await frames(2); M('mousedown'); M('mouseup'); __G.input.letGo(); await frames(4); return S(); }); must(s.at && !s.up && !s.pr, 'a click on it cut off in the same frame: nothing comes of it', s);
console.log('fingers');
await go(() => { __G.input.setTouchMode(); return put(); });
s = await go(async () => { const [x, y] = mid('pad'); F('touchstart', 1, x, y); await frames(2); F('touchcancel', 1, x, y); await frames(4); return S(); }); must(s.at && !s.up, 'a tap on the notepad that the phone takes away: not a tap', s);
s = await go(async () => { const [x, y] = mid('pad'); F('touchstart', 1, x, y); F('touchend', 1, x, y); await frames(4); return S(); }); must(s.up, 'a real one: it comes up', s);
s = await go(async () => { await put(); const [x, y] = mid('pad'); F('touchstart', 1, x, y); await frames(1); __G.input.letGo(); await frames(1); F('touchend', 1, x, y); await frames(4); return S(); }); must(s.at && !s.up, 'half a tap, then a pause: nothing comes of it', s);
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
