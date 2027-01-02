// Starting the generator (src/levels/genpanel.js) by taking hold of its controls: a finger on a phone, the mouse on a computer.
// The right order; every control out of order, and that none of it can be got stuck; two fingers at once; a finger sliding
// off; the X in the middle of a drag; the notepad; stepping off half way; a save in the middle. All with real touch and mouse events.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/genpanel.mjs [touch|mouse]     (about 30 s each)
import { open } from './harness.mjs';
const how = process.argv.includes('mouse') ? 'mouse' : 'touch', { ev, close } = await open(how === 'mouse' ? { w: 1440, h: 810 } : { w: 874, h: 402 });
const r = await ev((how) => {
  const G = __G, T = G.tower, out = [], fails = [], must = (ok, what) => { (ok ? out : fails).push(what); return ok; }, I = G.input, touch = how === 'touch';
  window.requestAnimationFrame = () => 0; I.lock = () => { I.locked = true; }; document.getElementById('startBtn').click(); I.locked = true; if (touch) I.setTouchMode(); document.body.classList.add('playing'); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  const f = G.world.floors.get(T.BASEMENT), gen = f.gen, p = G.player, P = gen.panel, DT = 1 / 30, step = () => { G.game.sim(DT, null, DT); I.endFrame(); }, sim = (s, each) => { for (let i = 0; i < s / DT; i++) { if (each && each()) return true; step(); } return false; };
  const use = () => { G.game.tp(30.9, T.BASEMENT * 4, 5.3); sim(0.1); G.game.aim(32.13, T.BASEMENT * 4 + 1.25, 5); sim(0.05); const t = G.interact.target; if (!t) return false; t.use(); sim(0.6); return P.open; };
  // a finger (or the mouse: then there's only the one)
  const root = document.getElementById('touch'), pos = {}, F = (type, id, x, y) => root.dispatchEvent(new TouchEvent(type, { changedTouches: [new Touch({ identifier: id, target: root, clientX: x, clientY: y })], touches: [], bubbles: true, cancelable: true }));
  const cur = (x, y) => { G.ui.vcx = x / innerWidth; G.ui.vcy = y / innerHeight; };
  const down = (x, y, id = 1) => { pos[id] = [x, y]; if (touch) F('touchstart', id, x, y); else { cur(x, y); window.dispatchEvent(new MouseEvent('mousedown', { button: 0, buttons: 1 })); } };
  const move = (x, y, id = 1) => { pos[id] = [x, y]; if (touch) F('touchmove', id, x, y); else cur(x, y); };
  const up = (id = 1) => { if (touch) F('touchend', id, ...pos[id]); else window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
  const at = (id) => P.spot(id), M = innerHeight / 1.08; // (about how many px a metre is, at the handles)
  const slide = (dx, dy, s, id = 1) => { const [x, y] = pos[id], n = Math.max(1, Math.round(s / DT)); for (let i = 1; i <= n; i++) { move(x + dx * i / n, y + dy * i / n, id); step(); } };
  const pull = (k = 1, s = 0.45) => { down(...at('lever')); step(); slide(0, 0.32 * M * k, s); sim(0.2); up(); sim(0.4); };
  const pump = () => { let n = 0; while (gen.st === 0 && n++ < 14) pull(); return n; };
  const start = (secs) => { down(...at('start')); const t0 = G.t; sim(secs, () => gen.st !== was0); const t = G.t - t0; up(); step(); return t; }; let was0 = 1;
  const crank = () => { was0 = 1; return start(9); };
  // somebody fairly good at it: takes hold of SPEED and keeps going after the green, a fifth of a second behind
  const steer = (limit = 40, id = 1) => { const hist = []; let t = 0; down(...at('speed'), id); while (gen.st === 2 && t < limit) { hist.push(gen.hz); const hz = hist[Math.max(0, hist.length - 7)], e = 60 - hz; move(pos[id][0], Math.min(innerHeight - 4, Math.max(4, pos[id][1] - Math.max(-9, Math.min(9, e * 1.1)) * DT * M * 0.045)), id); step(); t += DT; } up(id); step(); return t; };
  const shove = (k = 1.3, s = 0.35) => { down(...at('breaker')); step(); slide(0, -0.19 * M * k, s); sim(0.25); up(); sim(0.5); };
  G.setFlag('sealed');
  must(use(), 'Use steps you up to it'); must(!document.getElementById('peekL') && !document.getElementById('work'), 'no sides to hold, no words at the foot of the screen');
  for (const c of P.grabs) { down(...at(c.id)); step(); must(c.held && P.grabs.filter((q) => q.held).length === 1, `${c.id}: taken hold of where it is, within ${c._R.toFixed(0)} px`); up(); sim(0.4); must(!c.held, '  and let go'); }
  if (touch) must(P.grabs.every((c) => c._R >= 30), 'every one at least a thumb across (60 px)');
  // --- no fuel yet
  pull(); pull(); must(G.flag('noFuel') && gen.p < 0.05 && gen.st === 0, 'pumped dry: no pressure, and you know there\'s no fuel');
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'KeyX', 'KeyI']) { I.pressed[k] = I.keys[k] = true; step(); sim(0.2); I.keys[k] = false; } must(P.open && !G.ui.invOpen && Math.abs(p.yaw + Math.PI / 2) < 0.01 && !P.grabs.some((c) => c.held), 'walking keys, Q, E, Space and any other do nothing');
  G.setFlag('fuelValve'); sim(8); must(gen.fuel > 0.8, 'fuel\'s through');
  // --- every one of them out of order, from the start
  was0 = 0; start(5); must(gen.st === 0 && !gen.running, 'START, not primed: it turns over for as long as you like and never catches'); { const y = at('breaker')[1]; shove(); sim(0.5); must(gen.st === 0 && !G.flag('power') && Math.abs(at('breaker')[1] - y) < 1.5, 'the breaker with nothing running: over it goes, and straight off again'); } down(...at('stop')); sim(0.3); up(); sim(0.2); must(gen.st === 0 && P.open, 'STOP with nothing running: nothing');
  { const [x, y] = [(at('lever')[0] + at('start')[0]) / 2, at('start')[1] + 40]; const n = gen.primes; down(x, y); step(); slide(at('lever')[0] - x, 0.3 * M, 0.4); sim(0.3); up(); sim(0.3); must(gen.primes === n && !P.grabs.some((c) => c.held), 'a drag that starts on bare panel does nothing, whatever it goes over'); }
  // --- the lever: it goes with the finger, and only a full pull counts
  { const n = gen.primes, [x, y] = at('lever'); down(x, y); step(); slide(0, 0.12 * M, 0.3); sim(0.3); const d = at('lever')[1] - y; must(Math.abs(d - 0.12 * M) < 0.03 * M, `the handle goes as far as the finger: ${(0.12 * M).toFixed(0)} px, ${d.toFixed(0)} px`); slide(0, -0.06 * M, 0.2); sim(0.2); const d2 = at('lever')[1] - y; must(d2 < d - 0.03 * M, 'and back up with it'); up(); sim(0.5); must(gen.primes === n && Math.abs(at('lever')[1] - y) < 1.5, 'half a pull is nothing, and it springs back'); }
  { const n = gen.primes; down(...at('lever')); step(); slide(0, 0.3 * M, 0.4); slide(0.4 * M, 0.05 * M, 0.3); sim(0.2); must(gen.primes === n + 1 && P.grabs[0].held, 'a finger that wanders off sideways still has it'); up(); sim(0.4); }
  if (touch) { const n = gen.primes; down(...at('lever')); step(); F('touchmove', 1, pos[1][0], pos[1][1] + 0.32 * M); step(); F('touchend', 1, pos[1][0], pos[1][1] + 0.32 * M); sim(0.5); must(gen.primes === n, 'a flick isn\'t a pull: it has weight'); }
  const p1 = gen.p; must(p1 > 0.1 && gen.st === 0, 'the pressure\'s coming up');
  // --- a save now, and stepping off half way, in the middle of a pull
  must(JSON.stringify(G.Save.now()).includes('"p":0.'), 'half primed is in the save');
  const X = () => { const b = document.getElementById('workX').getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2, b.width]; };
  if (touch) { down(...at('lever')); step(); slide(0, 0.1 * M, 0.2); const [x, y, w] = X(); must(w >= 44, 'the X is big enough'); down(x, y, 2); step(); must(!P.open && !p.camAnim && !I.workTouch && !P.grabs.some((c) => c.held), 'the X, with the other finger still pulling: off it at once'); up(1); up(2); sim(0.3); must(!P.open && !I.joyX && !I.joyY, '  and the fingers still down do nothing'); }
  else { const [x, y] = X(); down(...at('lever')); step(); slide(0, 0.1 * M, 0.2); up(); down(x, y); step(); up(); must(!P.open && !p.camAnim, 'let go of the lever half way and on to the X: off it at once'); }
  sim(0.5); must(use() && gen.p > p1 - 0.1, 'back at it: nearly all the pressure\'s still there');
  const n1 = pump(); must(gen.st === 1, `primed, ${n1} more pulls`); { let n = 0, every = true; const seen = []; let blew = false; while (n++ < 9 && !blew) { const q = gen.p; let hi = q; down(...at('lever')); step(); const [x, y] = pos[1]; for (let i = 1; i <= 24; i++) { move(x, y + 0.32 * M * Math.min(1, i / 15)); step(); if (gen.p < hi - 0.02) blew = true; hi = Math.max(hi, gen.p); } up(); sim(0.35); seen.push(Math.round(hi * 38)); if (hi < q + 0.1) every = false; } must(every && blew && n - 1 >= 3 && n - 1 <= 5, `pumped on past it: every pull moves the needle (${seen.join(', ')}) till the relief valve blows, pull ${n - 1}`); sim(3); must(gen.st === 1 && gen.p * 38 > 36 && gen.p * 38 < 50, `and it's back in the green (${(gen.p * 38).toFixed(0)}), still primed`); for (let i = 0; i < 12; i++) pull(1, 0.45); sim(4); must(gen.st === 1 && gen.p * 38 < 50, 'a dozen more: no harm'); must(JSON.parse(JSON.stringify(G.Save.now())) && gen.p < 1.7, 'and it can be saved'); }
  // --- START: off it if the finger slides away
  { down(...at('start')); sim(0.5); must(gen.cranking, 'START held: it turns over'); slide(-0.16 * M, 0.1 * M, 0.2); sim(0.2); must(!gen.cranking && gen.st === 1, 'slid off it: it stops'); up(); sim(0.2); }
  shove(); must(gen.st === 1 && !G.flag('power'), 'the breaker, primed but not running: drops back');
  { down(...at('breaker')); step(); const y = at('breaker')[1]; slide(0, -0.05 * M, 0.3); sim(0.5); const up1 = y - at('breaker')[1]; must(up1 > 2 && up1 < 0.05 * M, `it gives less than you push (${up1.toFixed(0)} px for ${(0.05 * M).toFixed(0)})`); slide(0, -0.05 * M, 0.3); sim(0.5); must(P.grabs[4].held && gen.st === 1, '  and stays in your hand short of the middle'); let t = 0; const a0 = at('breaker')[1]; slide(0, -0.14 * M, 0.3); while (P.grabs[4].held && t < 2) { step(); t += DT; } must(!P.grabs[4].held, '  then it goes, out of your hand'); void a0; sim(1); up(); sim(0.3); must(Math.abs(at('breaker')[1] - y) < 1.5, '  and with nothing running throws itself off'); }
  const c1 = crank(); must(gen.st === 2 && gen.running, `cranked ${c1.toFixed(1)} s, and it caught`);
  { let t = 0; while (gen.st === 2 && t < 20) { step(); t += DT; } must(gen.st === 1 && t > 3, `SPEED left at SLOW: it dies after ${t.toFixed(1)} s, time enough to get to it`); }
  const c2 = crank(); must(gen.st === 2 && c2 < c1, `quicker the second time (${c2.toFixed(1)} s)`);
  { down(...at('speed')); step(); slide(0, -0.3 * M, 0.5); let t = 0; while (gen.st === 2 && t < 20) { step(); t += DT; } up(); step(); must(gen.st === 1, `SPEED all the way up: it races, and trips after ${t.toFixed(1)} s`); must(gen.thr === 1, 'and the lever stays where it was left'); }
  down(...at('speed')); step(); slide(0, 0.065 * M, 0.3); up(); step(); const thr = gen.thr; sim(1); must(gen.thr === thr && thr > 0.5 && thr < 0.85, `set before starting (${thr.toFixed(2)})`); crank(); sim(2); must(gen.st === 2, 'and it runs on it');
  { const g0 = gen.good; shove(); must(gen.st <= 2 && !G.flag('power') && !P.grabs[4].held, `the breaker while it's rough: it trips and drops back (${g0.toFixed(1)} to ${gen.good.toFixed(1)}, ${gen.hz.toFixed(0)} Hz)`); }
  if (gen.st === 2) { down(...at('start')); sim(0.3); up(); must(gen.st === 2, 'START while it runs: a grind, no harm'); }
  if (gen.st === 1) crank();
  // --- the notepad while it runs: nothing gets done, and it doesn't die
  { P.pad.set(true); sim(8); must(gen.st === 2 && P.reading && gen.hz > 49, `reading for eight seconds: still running, ${gen.hz.toFixed(0)} Hz`); const h = pos[1]; down(innerWidth / 2, innerHeight * 0.6); step(); up(); sim(0.6); must(!P.reading && !P.grabs.some((c) => c.held) && gen.thr === thr, 'a tap puts it back, and does nothing else'); void h; }
  { const q = P.pad.rect(G.cam), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; down(x, y); step(); up(); step(); step(); must(P.reading, 'a tap on it brings it up'); sim(0.4); down(innerWidth / 2, innerHeight * 0.6); step(); up(); sim(0.6); must(!P.reading, 'and back'); }
  if (gen.st === 1) crank(); const t1 = steer(60); must(gen.st === 3, `kept in the green by sliding SPEED: steady after ${t1.toFixed(1)} s`);
  // --- steady: nothing but STOP undoes it
  { down(...at('speed')); step(); slide(0, 0.3 * M, 0.3); up(); sim(3); must(gen.st === 3 && gen.hz > 57, 'warm, SPEED at SLOW doesn\'t kill it'); }
  { const [x, y] = X(); down(x, y); step(); up(); sim(6); must(gen.st === 3 && gen.running && !P.open, 'it runs on by itself when you step off'); use(); }
  down(...at('stop')); sim(0.2); up(); sim(0.3); must(gen.st === 1 && !gen.running, 'STOP stops it: still primed'); down(...at('speed')); step(); slide(0, -0.14 * M, 0.3); up(); crank(); steer(60); must(gen.st === 3, 'and it starts again');
  { const y = at('breaker')[1]; down(...at('breaker')); step(); slide(0, -0.1 * M, 0.2); up(); sim(0.5); must(!G.flag('power') && gen.st === 3 && Math.abs(at('breaker')[1] - y) < 1, 'half a shove of the breaker: it drops back'); }
  if (touch) { // two fingers: one on START, one on SPEED
    down(...at('stop')); sim(0.1); up(); sim(0.2); down(...at('start'), 1); down(...at('speed'), 2); step(); must(P.grabs[1].held && P.grabs[3].held, 'one finger on START and one on SPEED'); const h0 = gen.thr; slide(0, (h0 > 0.4 ? 0.05 : -0.13) * M, 0.2, 2); must(gen.cranking && Math.abs(gen.thr - h0) > 0.1, `  each does its own (${gen.cranking}, ${h0.toFixed(2)} to ${gen.thr.toFixed(2)})`); sim(4, () => gen.st === 2); up(1); step(); must(gen.st === 2 && P.grabs[3].held && !P.grabs[1].held, '  and one lets go without the other'); up(2); { const t = steer(60, 3); must(gen.st === 3, `  steady again (${t.toFixed(1)} s, ${gen.st}, ${gen.hz.toFixed(0)} Hz)`); }; I.letGo(); }
  shove(); must(G.flag('power') && gen.st === 4, 'the breaker, with it steady: power'); sim(2); must(!P.open && !p.camAnim, 'and you\'re let go');
  return { out, fails };
}, how);
let bad = 0; r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); });
console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
