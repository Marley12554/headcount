// Sprint and stamina (from a playtest):
//   1. Shift held: run dry and sprint stops, and stays stopped with Shift still held even once you've got your
//      breath back; let go and press again and you sprint
//   2. the run button on a phone: run dry and it turns itself off
//   3. the bar is amber only while you're sprinting it down below the low mark, red while spent, and plain while
//      it comes back (no red, amber, plain on the way up); the runner icon and the run button never change colour
//   4. every press of Shift or the run button counts: let go of and pressed again at any moment round running dry, however
//      quickly (between two frames, even), you run at once, or when the breather's over, a second after running dry, always the same
// usage: npm run dev && CHROME_PATH=... node tools/sprintstam.mjs
import { open } from './harness.mjs';
const { ev, page, close } = await open({ w: 640, h: 360 });
const r = await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.director.canHunt = () => false;
  if (G.partner) G.partner.enable(false);
  const p = G.player, input = G.input, rows = [], fails = [];
  const el = document.getElementById('stam'), ic = document.getElementById('stamIcon'), rb = document.getElementById('tbRun');
  const seen = { lowDrain: 0, lowRegen: 0, iconCls: 0 };
  const frame = (keys) => {
    // round and round the plaza, so there's room to run
    const a = G.t * 0.25; p.yaw = Math.atan2(Math.cos(a), -Math.sin(a));
    input.keys = keys; input.mdx = 0; input.mdy = 0; G.game.sim(1 / 30, () => {}); input.pressed = {};
    G.ui.updateStamina(1 / 30);
    if (el.classList.contains('low')) { if (p.sprinting) seen.lowDrain++; else seen.lowRegen++; }
    if (ic && (ic.classList.contains('low') || ic.classList.contains('out'))) seen.iconCls++;
    if (rb && (rb.classList.contains('low') || rb.classList.contains('out'))) seen.iconCls++;
  };
  const go = (s, keys, until) => { for (let t = 0; t < s; t += 1 / 30) { frame(keys); if (until && until()) return t; } return s; };
  G.game.tp(24, -0.15, -7, 0, 0); p.stamina = 1; p.exhausted = false;
  const run = { KeyW: true, ShiftLeft: true };
  const t1 = go(20, run, () => p.exhausted);
  rows.push(`Shift held: ran dry after ${t1.toFixed(1)} s`);
  if (!p.exhausted) fails.push('never ran dry');
  go(8, run, () => p.stamina > 0.7);
  let spr = 0; for (let i = 0; i < 30; i++) { frame(run); if (p.sprinting) spr++; }
  rows.push(`breath back (${p.stamina.toFixed(2)}), Shift still held: sprinting ${spr}/30 frames`);
  if (spr) fails.push('it went back to sprinting with Shift still held after running dry');
  go(0.2, { KeyW: true }); spr = 0; for (let i = 0; i < 15; i++) { frame(run); if (p.sprinting) spr++; }
  rows.push(`let go and pressed again: sprinting ${spr}/15 frames`);
  if (spr < 10) fails.push('pressing Shift again didn\'t sprint');
  // touch
  p.stamina = 1; p.exhausted = false; input.runLatch = true; if (rb) rb.classList.add('on');
  const t2 = go(20, { KeyW: true }, () => p.exhausted);
  go(0.2, { KeyW: true });
  rows.push(`run button: ran dry after ${t2.toFixed(1)} s; button ${input.runLatch ? 'still on' : 'off'}${rb ? `, drawn ${rb.classList.contains('on') ? 'on' : 'off'}` : ''}`);
  if (input.runLatch) fails.push('the run button stayed on after running dry');
  go(10, { KeyW: true }, () => p.stamina > 0.6);
  rows.push(`bar amber: ${seen.lowDrain} frames sprinting it down, ${seen.lowRegen} frames while it came back; runner or button recoloured ${seen.iconCls} frames`);
  if (!seen.lowDrain) fails.push('the bar never went amber while sprinting it down');
  if (seen.lowRegen) fails.push('the bar went amber while it was coming back');
  if (seen.iconCls) fails.push('the runner icon or the run button changed colour');
  // 4: let go and pressed again, real key events, at all sorts of moments round running dry; how long till you run
  const key = (t, d) => window.dispatchEvent(new KeyboardEvent(t, { code: 'ShiftLeft', key: 'Shift', shiftKey: d, bubbles: true }));
  const step = () => { const a = G.t * 0.25; p.yaw = Math.atan2(Math.cos(a), -Math.sin(a)); G.game.sim(1 / 60, () => {}); input.pressed = {}; };
  const worst = {};
  for (const mode of ['key', 'button']) for (const gap of [0, 1, 3, 10]) for (let at = -1.8; at < 1.4; at += 0.1) {
    input.keys = { KeyW: true }; input.pressed = {}; input.runLatch = false; step(); p.stamina = 0.3; p.exhausted = false;
    const on = () => { if (mode === 'key') key('keydown', true); else { input.runLatch = true; input.pressed.run = true; } }, off = () => { if (mode === 'key') key('keyup', false); else input.runLatch = false; };
    on(); let n = 0, dry = null, since = null, out = 0, cur = 0, wait = 0, lostIt = false; const T = Math.round((0.3 * 9.5 + at) * 60);
    for (; n < 60 * 9; n++) {
      if (n === T) off(); if (n === T + gap) { on(); since = n; }
      step(); if (p.exhausted) { if (dry === null) dry = n; } 
      if (p.exhausted) wait = 0; else if (since !== null && n > since + 1 && !p.sprinting) wait = (wait || 0) + 1; // (could run, and isn't)
      if (since !== null && n > since + 1 && !p.sprinting) { cur++; out = Math.max(out, cur); } else cur = 0;
      if (wait > 3) { lostIt = true; break; }
      if (since !== null && dry !== null && Math.min(n - since, n - dry) > 72) break;
    }
    off(); const w = worst[mode + gap] || (worst[mode + gap] = { max: 0, lost: 0, n: 0 }); w.n++; w.max = Math.max(w.max, out / 60); if (lostIt) w.lost++;
  }
  for (const k in worst) { const w = worst[k]; rows.push(`${k.replace(/\d+/, ' again after $& frames')}: ${w.n} goes, longest wait ${w.max.toFixed(2)} s, not running when it could ${w.lost}`); if (w.lost || w.max > 1.05) fails.push(`a press of the ${k} went missing`); }
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(`== sprint and stamina: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`);
await close();
process.exit(r.fails.length ? 1 : 0);
