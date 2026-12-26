// Breaking through a boarded-up doorway by hand (src/levels/patch.js): harder is quicker and louder, a look round costs you
// nothing, what's broken stays broken, keys, mouse and thumbs all work it, and you can walk in afterwards.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/wallwork.mjs    (about 40 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 874, h: 402 });
const r = await ev(() => {
  const G = __G, T = G.tower, out = [], fails = [], I = G.input, ok = (c, s) => { (c ? out : fails).push(s); }; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.state = 'play';
  G.monster.reset(); G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false); G.setFlag('power'); G.setFlag('sealed'); G.game.playT = 50;
  const Y = T.PEOPLE * 4, f = G.world.floors.get(T.PEOPLE), item = (n) => G.interact.items.find((q) => q.patch === n), sim = (s, e) => G.game.sim(s, e); let loud = []; const N = G.noise; G.noise = function (x, y, z, r, k) { if (k === 'drywall') loud.push(r); return N.apply(this, arguments); };
  const hurt = (n) => G.Save.now().k ? JSON.stringify(G.Save.now()) : null; const st = () => { const s = JSON.stringify(G.Save.now()), m = s.match(/"hurt":(\{[^}]*\})/); return m ? JSON.parse(m[1]) : {}; }; void hurt;
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  G.game.tp(14.5, Y, 25.2, Math.PI, -0.1); sim(0.3); const it = item(2);
  it.use(); sim(0.5); ok(!G.atWork, 'empty-handed, you only knock');
  G.give('crowbar', 'Crowbar', ''); sim(0.2); it.use(); sim(0.7); const at = G.atWork; ok(at && at.open, 'with the bar you stand up to it'); if (!at) return { out, fails };
  const swing = (s) => { at.hand = true; sim(s); at.hand = false; sim(0.5); };
  at.hand = false; sim(0.2); loud = []; swing(0.18); const soft = loud[0], d1 = st()[2][0]; loud = []; swing(0.6); const hard = loud[0], d2 = st()[2][0] - d1;
  ok(soft < 14 && hard > 22 && d2 > d1 * 2, `a tap is heard ${soft.toFixed(0)} m off and does ${(d1 * 100).toFixed(0)}%; a full swing ${hard.toFixed(0)} m, ${(d2 * 100).toFixed(0)}%`);
  at.hand = true; sim(0.3); at.side = 1; const d3 = st()[2][0]; loud = []; sim(1.2); ok(!loud.length && st()[2][0] === d3 && at.peek > 0.95, 'a look round half way through a swing: the bar comes down, nothing hit, nothing lost'); at.side = 0; at.hand = false; sim(1);
  at.leave(); sim(0.3); ok(!G.atWork && st()[2][0] === d3, 'step off and it stays as broken as it was'); it.use(); sim(0.7); at.hand = false; at.side = undefined; at.hand = undefined;
  // by the keyboard
  key('Space', true); sim(0.6); key('Space', false); sim(0.6); ok(st()[2][0] > d3 + 0.2, 'Space swings it'); I.mouseDown = true; sim(0.6); I.mouseDown = false; sim(0.6); ok(st()[2][0] > d3 + 0.4, 'so does the mouse');
  let n = 0; at.side = 0; while (st()[2][0] < 1 && n++ < 9) swing(0.6); ok(st()[2][0] === 1, 'and the middle is out'); at.hand = true; sim(2.5); ok(st()[2][1] === 1, 'holding on pulls one side off, and only one'); at.hand = false; sim(0.2);
  at.hand = true; sim(0.4); at.hand = false; sim(0.5); ok(st()[2][1] === 1, 'half a pull springs back'); let t = 0; for (; at.open && t < 12; t += 0.1) { at.hand = t % 1.4 < 1.15; sim(0.1); } ok(!at.open && !G.atWork, 'three sides off, and you\'re let go'); at.hand = undefined;
  sim(0.5); const g = f.grid; const p = g.findPath(14.5, 25, 14.5, 28); ok(p && p.length, 'there\'s a way in'); key('KeyW', true); sim(2.2); key('KeyW', false); I.endFrame(); ok(G.player.pos.z > 26.8, `and you walk through it (z ${G.player.pos.z.toFixed(1)})`);
  // the other one, quick and quiet, timed, the way somebody good at it would, and by thumbs
  I.setTouchMode(); const time = (n, w) => { const x = n === 1 ? 10.5 : 14.5; G.game.tp(x, Y, 25.2, Math.PI, -0.1); sim(0.2); loud = []; const t0 = G.t; item(n).use(); sim(0.45); const a = G.atWork; if (!a) { fails.push('not at it: ' + JSON.stringify([n, item(n) && item(n).enabled(), G.state, G.has('crowbar'), !!G.player.camAnim, G.ui.invOpen, I.workBack, !!G.ui.reading, G.player.pos])); return [99, 99, 0]; } let k = 0; while (a.open && k++ < 3000) { const c = st()[n], u = (G.t - t0 - 0.45) % (c[0] < 1 ? w + 0.45 : 1.25), on = c[0] < 1 ? u < w : u < 0.95; I.workIds.clear(); if (on) I.workIds.set(1, 'act'); I.workHeld(); sim(1 / 30); } return [G.t - t0, Math.max(...loud.slice(0, 3)), loud.length]; };
  const q = time(1, 0.2); ok(q[0] < 30 && f.def, `a thumb, tapping quietly: ${q[0].toFixed(1)} s, ${q[2]} noises, the taps heard ${q[1].toFixed(0)} m off`);
  return { out, fails };
});
r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => console.log('  FAIL ' + s)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
