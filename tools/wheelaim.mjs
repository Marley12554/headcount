// Aiming in Clyde's wheels with the mouse: what's lit is the choice that way on screen, at every look sensitivity; however far you swing
// out, turning back is felt at once; the view stays put, and the tail of the swipe doesn't turn it as the wheel shuts.
//   npm run dev && CHROME_PATH=... node tools/wheelaim.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 1600, h: 900 });
const r = await ev(() => {
  const G = __G, I = G.input, pa = G.partner, P = G.player, fails = [], rows = [], step = () => { G.game.sim(1 / 60); I.endFrame(); }, go = (x, y) => { I.mdx = x; I.mdy = y; step(); };
  G.game.startHeadless(); G.state = 'play'; G.monster.active = false; G.monster.update = () => {}; pa.enable(true); G.game.tp(16, 4, 25.25, -Math.PI / 2, 0); pa.place(18.5, 4, 25.9, Math.PI / 2); G.game.sim(0.6);
  const lit = () => [...pa.wheel.el.querySelectorAll('.opt.sel')], at = (a) => { const b = pa.wheel.el.querySelector('.ring').getBoundingClientRect(), u = b.width / 200, el = document.elementFromPoint(b.x + b.width / 2 + Math.cos(a) * 64 * u, b.y + b.height / 2 + Math.sin(a) * 64 * u); return el && el.closest('.opt'); };
  const c0 = pa.closeWheel.bind(pa); pa.closeWheel = (v) => { if (pa.wheelOpen && I.keys[pa.wk === 'Q' ? 'KeyQ' : 'KeyR']) rows.push('shut by itself: ' + G.state + ' ' + new Error().stack.split('\n')[2]); return c0(v); };
  for (const key of ['KeyR', 'KeyQ']) for (const sens of [0.4, 2.4, 8]) {
    I.sens = sens; I.keys = { [key]: true }; I.pressed = { [key]: true }; step(); if (!pa.wheelOpen) { fails.push(key + ' opens nothing'); continue; }
    const yaw = P.yaw, pitch = P.pitch; let n = 0, bad = 0, slow = 0; const seen = new Set();
    for (let i = 0; i < 160; i++) {
      const a = i * 2.4 + 0.1, w = at(a); if (!w) continue; // (on the line between two)
      for (let k = 0; k < 8; k++) go(Math.cos(a) * 130, Math.sin(a) * 130); n++; const L = lit(); seen.add(w); if (L.length !== 1 || L[0] !== w) bad++;
    }
    for (let i = 0; i < 24; i++) { // far out one way, then back the other: how much mouse till the far side is lit
      const a = i * Math.PI / 12 + 0.07, w = at(a + Math.PI); if (!w) continue; for (let k = 0; k < 6; k++) go(Math.cos(a) * 200, Math.sin(a) * 200);
      let d = 0; while (d < 400 && !(lit()[0] === w)) { go(-Math.cos(a) * 4, -Math.sin(a) * 4); d += 4; } slow = Math.max(slow, d);
    }
    const still = P.yaw === yaw && P.pitch === pitch; I.keys = {}; step(); const y1 = P.yaw; go(40, 0); const jump = Math.abs(P.yaw - y1); G.game.sim(0.3); const y2 = P.yaw; go(40, 0); const turns = Math.abs(P.yaw - y2);
    rows.push(`${key} look ${sens}: ${n} ways, ${seen.size} choices, wrong ${bad}; from far out to the opposite side ${slow} px; view still ${still}, as it shuts ${jump.toFixed(3)}, then turns ${turns.toFixed(3)}`);
    if (bad || slow > 90 || !still || jump || !turns || pa.wheelOpen) fails.push(`${key} at ${sens}`);
  }
  return { rows, fails };
});
r.rows.forEach((x) => console.log('  ' + x)); console.log(r.fails.length ? 'FAIL\n- ' + r.fails.join('\n- ') : 'ok'); await close();
