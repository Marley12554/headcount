// Sprint and stamina (from a playtest):
//   1. Shift held: run dry and sprint stops, and stays stopped with Shift still held even once you've got your
//      breath back; let go and press again and you sprint
//   2. the run button on a phone: run dry and it turns itself off
//   3. the bar is amber only while you're sprinting it down below the low mark, red while spent, and plain while
//      it comes back (no red, amber, plain on the way up); the runner icon and the run button never change colour
// usage: npm run dev && CHROME_PATH=... node tools/sprintstam.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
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
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(`== sprint and stamina: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`);
await close();
process.exit(r.fails.length ? 1 : 0);
