// Starting the generator (src/levels/genpanel.js): with no fuel; pumping, cranking, holding the speed, the breaker; looking
// behind you (nothing moves on meanwhile, nothing's lost, and it moves the same at any frame rate, without a jolt); running it too
// slow and too fast; stepping off half way and coming back; a save in the middle; and the keys and thumbs that do it.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/genpanel.mjs     (about 40 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 874, h: 402 });
const r = await ev(() => {
  const G = __G, T = G.tower, out = [], fails = [], must = (ok, what) => { (ok ? out : fails).push(what); return ok; };
  window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  const f = G.world.floors.get(T.BASEMENT), gen = f.gen, I = G.input, p = G.player, P = gen.panel, sim = (s, each, dt = 1 / 30) => G.game.sim(s, each, dt);
  const use = () => { G.game.tp(30.9, T.BASEMENT * 4, 5.3); sim(0.1); G.game.aim(32.13, T.BASEMENT * 4 + 1.25, 5); sim(0.05); const t = G.interact.target; if (!t) return false; I.keys.KeyE = true; t.use(); sim(0.6); I.keys.KeyE = false; sim(0.05); return P.open; };
  const pump = (n = 12) => { for (let i = 0; i < n && gen.st === 0; i++) { P.hand = true; sim(0.55); P.hand = false; sim(0.4); } };
  // somebody fairly good at it: holds when it's under 60 and falling behind, with a fifth of a second's delay
  const hist = []; const steer = (limit = 40) => { let t = 0; hist.length = 0; while (gen.st === 2 && t < limit) { hist.push(gen.hz); P.hand = hist[Math.max(0, hist.length - 6)] < 60; sim(1 / 30); t += 1 / 30; } P.hand = false; return t; };
  const crank = () => { P.hand = false; sim(0.1); P.hand = true; let t = 0; while (gen.st === 1 && t < 9) { sim(0.05); t += 0.05; } P.hand = false; sim(0.15); return t; };
  G.setFlag('sealed');
  must(use(), 'Use steps you up to it'); must(Math.abs(P.peek) < 1e-6, 'and the E that did it is not a look behind');
  P.hand = true; sim(0.6); P.hand = false; sim(0.5); P.hand = true; sim(0.6); P.hand = false; sim(0.5);
  must(G.flag('noFuel') && gen.p < 0.05 && gen.st === 0, 'dry: no pressure, and you know there\'s no fuel');
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowDown', 'KeyX', 'KeyI']) { I.pressed[k] = I.keys[k] = true; sim(0.2); I.pressed = {}; sim(0.2); I.keys[k] = false; } must(P.open && !G.ui.invOpen, 'walking keys, and any other, do nothing');
  const X = () => { const b = document.getElementById('workX').getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2, b.width]; }, click = ([x, y]) => { G.ui.vcx = x / innerWidth; G.ui.vcy = y / innerHeight; I.locked = true; I.clicked = I.mouseDown = true; sim(1 / 30); I.clicked = I.mouseDown = false; };
  { const [x, y] = X(); click([x - 90, y + 60]); must(P.open, 'a click beside the X is only work'); const n = gen.primes; click(X()); must(!P.open && !p.camAnim && gen.primes === n, 'the X takes you off it at once'); }
  G.setFlag('fuelValve'); sim(8); must(gen.fuel > 0.8, 'fuel\'s through');
  use(); let t0 = G.t; pump(3); const p3 = gen.p; must(p3 > 0.4 && gen.st === 0, `three pulls: ${p3.toFixed(2)}`);
  // the keys: Q and E look, held; Space and the mouse work it; your hand does nothing while you look
  P.hand = undefined; I.keys.KeyE = true; sim(1); must(P.peek > 0.95, `E looks right (${P.peek.toFixed(2)})`); I.keys.Space = true; const pr = gen.primes; sim(1.2); must(gen.primes === pr && gen.p > p3 - 0.08, `nothing pumped meanwhile, a little slips back (${gen.p.toFixed(2)})`); I.keys.Space = false; I.keys.KeyE = false; sim(1.2); must(Math.abs(P.peek) < 0.02 && P.open, 'let go: back to the panel, still at it');
  I.keys.KeyQ = true; sim(1); must(P.peek < -0.95, `Q looks left (${P.peek.toFixed(2)})`); I.keys.KeyQ = false; sim(1.2);
  I.keys.Space = true; sim(0.6); I.keys.Space = false; sim(0.4); must(gen.primes === pr + 1, 'Space pulls it'); I.mouseDown = true; sim(0.6); I.mouseDown = false; sim(0.4); must(gen.primes === pr + 2, 'so does the mouse');
  // a save now, and what it holds
  const s = JSON.parse(JSON.stringify(G.Save.now())); must(JSON.stringify(s).includes('"p":0.'), 'half primed is in the save, from the panel');
  pump(); must(gen.st === 1, `primed after ${gen.primes} pulls`);
  const c1 = crank(); must(gen.st === 2 && gen.running, `cranked ${c1.toFixed(1)} s, and it caught`);
  // looking behind while it runs rough: it doesn't die
  P.side = 1; sim(8); must(gen.st === 2 && gen.hz > 50, `eight seconds looking behind: still running, ${gen.hz.toFixed(1)} Hz`); P.side = undefined; sim(0.6);
  // let it die, and race
  P.hand = false; sim(9); must(gen.st === 1 && !gen.running, 'left to it, it dies: crank it again'); const c2 = crank(); must(gen.st === 2 && c2 < c1, `quicker the second time (${c2.toFixed(1)} s)`);
  P.hand = true; sim(9); must(gen.st === 1, 'raced, it trips'); P.hand = false; sim(0.2); crank();
  const t1 = steer(); must(gen.st === 3, `held in the green: steady after ${t1.toFixed(1)} s`);
  sim(0.1); click(X()); sim(6); must(gen.st === 3 && gen.running && !P.open, 'steady, it runs on by itself when you step off');
  use(); P.hand = true; sim(0.5); P.hand = false; sim(1); must(G.flag('power'), 'the breaker: power'); sim(2); must(!P.open && !p.camAnim, 'and you\'re let go');
  // thumbs: one on the middle works it, one on a side looks that way, both at once held apart; the X takes you off
  G.flags.power = false; gen.st = 0; gen.p = 0; gen.running = false; I.setTouchMode(); document.body.classList.add('playing'); P.side = undefined; P.hand = undefined; use();
  const root = document.getElementById('touch'), W = innerWidth, H = innerHeight, touch = (type, id, x, y, target = root) => { const t = new Touch({ identifier: id, target, clientX: x * W, clientY: y * H }); target.dispatchEvent(new TouchEvent(type, { changedTouches: [t], touches: type === 'touchend' ? [] : [t], bubbles: true, cancelable: true })); };
  must(document.body.classList.contains('working') && getComputedStyle(document.getElementById('peekL')).display !== 'none', 'the sides are there to hold');
  const n0 = gen.primes; touch('touchstart', 1, 0.5, 0.6); sim(0.6); touch('touchend', 1, 0.5, 0.6); sim(0.4); must(gen.primes === n0 + 1, 'a thumb on the middle pulls the lever');
  touch('touchstart', 2, 0.95, 0.5); sim(1); must(P.peek > 0.95, 'held on the right: you look right'); touch('touchstart', 1, 0.5, 0.6); sim(0.6); must(gen.primes === n0 + 1, 'the other thumb does nothing meanwhile'); touch('touchend', 2, 0.95, 0.5); sim(1.3); must(Math.abs(P.peek) < 0.03 && gen.primes === n0 + 2, 'let go, and the other thumb is working again'); touch('touchend', 1, 0.5, 0.6);
  touch('touchstart', 3, 0.05, 0.05); sim(1); must(P.peek < -0.95, 'the left side, right up in the corner'); touch('touchend', 3, 0.05, 0.05); sim(1);
  const xr = document.getElementById('workX').getBoundingClientRect(); must(xr.width >= 44 && xr.left > W * 0.24 && xr.right < W * 0.76 && xr.top >= 8, `the X is big enough and clear of both sides (${xr.width} px)`);
  touch('touchstart', 1, 0.5, 0.6); touch('touchstart', 2, 0.95, 0.5); sim(0.3); const n1 = gen.primes; touch('touchstart', 4, (xr.left + xr.right) / 2 / W, (xr.top + xr.bottom) / 2 / H); sim(1 / 30); must(!P.open && !I.workTouch && gen.primes === n1, 'with a finger on the work and one looking round, a tap on it takes you off'); for (const k of [1, 2, 4]) touch('touchend', k, 0.5, 0.5); sim(0.3); must(!P.open && !p.camAnim && !I.joyX && !I.joyY, '  and the fingers still down do nothing');
  must(!document.body.classList.contains('peekHint'), 'the lit sides are gone');
  use(); must(!document.body.classList.contains('peekHint'), 'and once you\'ve used them they don\'t light up again'); P.leave();
  out.push(`all of it, with the tests: ${(G.t - t0).toFixed(0)} s`);
  return { out, fails };
});
// how the look goes, frame by frame, at several frame rates: no step in the movement, no stop and start, the same place at the same time
const m = await ev(() => {
  const G = __G, gen = G.world.floors.get(G.tower.BASEMENT).gen, out = [], fails = [], P = gen.panel.look.constructor;
  const run = (fps, plan) => { const k = new P(), xs = []; let t = 0; while (t < 2.6) { let to = 0; for (const [at, v] of plan) if (t >= at - 1e-9) to = v; k.to(to, 1 / fps); t += 1 / fps; xs.push([t, k.x]); } return xs; };
  for (const [name, plan] of [['right and back', [[0, 1], [1.3, 0]]], ['turned back half way', [[0, 1], [0.25, 0]]], ['one side straight to the other', [[0, -1], [0.9, 1]]]]) {
    const at = (xs, t) => { let b = xs[0]; for (const q of xs) if (Math.abs(q[0] - t) < Math.abs(b[0] - t)) b = q; return b[1]; };
    const A = run(120, plan), B = run(20, plan); let d = 0; for (let t = 0.1; t < 2.5; t += 0.1) d = Math.max(d, Math.abs(at(A, t) - at(B, t)));
    let jerk = 0, over = 0; for (let i = 2; i < A.length; i++) { jerk = Math.max(jerk, Math.abs(A[i][1] - 2 * A[i - 1][1] + A[i - 2][1]) * 120 * 120); over = Math.max(over, Math.abs(A[i][1]) - 1); }
    out.push(`${name}: 20 and 120 fps differ by at most ${(d * 100).toFixed(1)}%, past the end by ${(over * 100).toFixed(2)}%, hardest push ${jerk.toFixed(0)}/s2`); if (d > 0.06) fails.push(name + ': not the same at 20 fps'); if (over > 0.01) fails.push(name + ': swings past');
  }
  return { out, fails };
});
let bad = 0; for (const q of [r, m]) { q.out.forEach((s) => console.log('  ' + s)); q.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); }); }
console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
