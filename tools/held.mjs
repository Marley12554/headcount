// what's in your hands and what E works on:
//  1. every thing you can take in the game: E on it puts it in the bag as the picked slot, it has a model
//     for the hand, and the hand shows it
//  2. number keys switch what's in hand, and the hand follows; the flashlight goes to the left hand while
//     something else is held, and keeps working
//  3. the outline and the E prompt come up on what you look at (the lobby key, a door, a note)
//  4. face to a wall: the hands draw over it (their own pass, depth cleared) and pull back, and the light
//     never goes past the wall
import { open } from './harness.mjs';
import fs from 'fs';
fs.mkdirSync('shots', { recursive: true });
const { page, ev, close } = await open({ w: 640, h: 360 });
const frames = async (n) => { for (let i = 0; i < n; i++) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); };
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false); G.flashlight.toggle(true); });
const fails = [];
// 1
const takes = await ev(() => {
  const G = __G, out = [];
  const all = [];
  for (const f of G.world.floors.values()) for (const it of f.items) if (it.itemName) all.push(it);
  for (const it of all) {
    const before = new Set(G.invOrder);
    it.use();
    // the crowbar's reach is a short camera move: let it play
    for (let i = 0; i < 60 && G.player.camAnim; i++) G.game.sim(1 / 30);
    const id = G.invOrder.find((x) => !before.has(x));
    G.ui.update(1 / 30); G.input.endFrame();
    const m = id && G.viewmodel.model(id);
    out.push({ name: it.itemName, id, held: G.held, model: !!m, outline: !!(it.hlObj || it.group) });
  }
  return out;
});
console.log(JSON.stringify(takes));
if (takes.length < 6) fails.push('expected at least 6 things to take, found ' + takes.length);
for (const t of takes) {
  if (!t.id) fails.push(t.name + ': E did not put it in the bag');
  else if (t.held !== t.id) fails.push(t.name + ': not the thing in hand after taking it (' + t.held + ')');
  if (!t.model) fails.push(t.name + ': no model for the hand');
  if (!t.outline) fails.push(t.name + ': nothing to outline');
}
await frames(12);
let s = await ev(() => ({ shown: __G.viewmodel.shownR, held: __G.held, L: __G.viewmodel.L.visible }));
console.log('in hand after taking all', JSON.stringify(s));
if (s.shown !== s.held) fails.push('the hand does not show what is held: ' + JSON.stringify(s));
if (!s.L) fails.push('the flashlight is not in the left hand while something else is held');
// 2
for (const k of [1, 3, 3]) {
  const before = await ev(() => __G.ui.hotSel);
  await page.keyboard.press('Digit' + k); await frames(14);
  s = await ev(() => ({ shown: __G.viewmodel.shownR, held: __G.held, sel: __G.ui.hotSel, L: __G.viewmodel.L.visible, R: __G.viewmodel.R.visible, on: __G.flashlight.on }));
  console.log('key', k, JSON.stringify(s));
  const away = before === k - 1;
  if (away) {
    if (s.held || s.sel !== -1) fails.push(`${k} on the slot in hand should put it away`);
    if (s.L || s.shown !== '_flashlight') fails.push('with nothing in hand, the flashlight should be in the right hand alone');
  } else {
    if (s.sel !== k - 1) fails.push(`${k} did not pick slot ${k}`);
    if (s.shown !== s.held) fails.push(`after ${k} the hand shows ${s.shown}, not ${s.held}`);
    if (!s.L) fails.push(`slot ${k}: the flashlight should be in the left hand`);
  }
  if (!s.on) fails.push('the flashlight went off while switching');
}
await page.keyboard.press('KeyF'); await frames(3);
if (await ev(() => __G.flashlight.on)) fails.push('F did not turn the flashlight off while holding something');
await page.keyboard.press('KeyF'); await frames(3);
// 3
const looks = [
  ['lobby note', () => { const G = __G; const f = G.world.floors.get(0); const it = f.items.find((i) => i.isNote && i.hlObj && Math.hypot(i.pos.x - 5.2, i.pos.z - 23.1) < 0.2); const p = it.pos; G.game.tp(p.x + 0.45, 0, p.z - 0.35); G.game.aim(p.x, p.y, p.z); return 'Read'; }],
  ['a door', () => { const G = __G; const f = G.world.floors.get(0); const d = f.doors.find((d) => d.interactable && !d.isOpen); const m = d.mid; const nx = Math.abs(m.x - d.hx) < 0.01 ? 1 : 0; G.game.tp(m.x + nx * 1.1, 0, m.z + (1 - nx) * 1.1); G.game.aim(m.x, 1.1, m.z); return 'Open'; }],
];
for (const [name, set] of looks) {
  const want = await ev(set);
  await frames(10);
  const r = await ev(() => { const G = __G, h = G.highlight; return { tgt: !!G.interact.target, on: G.renderer.uniforms.hlOn.value, text: h.lblText, op: +document.getElementById('usePrompt').style.opacity }; });
  console.log(name, JSON.stringify(r));
  if (!r.tgt) fails.push(name + ': not targeted from where the test stands');
  else {
    if (!(r.on > 0.5)) fails.push(name + ': no outline');
    if (!(r.op > 0.5) || !String(r.text).startsWith(want)) fails.push(name + ': prompt shows ' + r.text + ', wanted ' + want);
  }
  await page.screenshot({ path: 'shots/held-look-' + name.replace(/ /g, '-') + '.png', timeout: 300000 });
}
// 4
await page.keyboard.press('Digit2'); await frames(4);
const wall = await ev(() => { const G = __G; G.game.tp(10.1, 0, 16.2, -Math.PI / 2, 0); return G.world.raycast(G.cam.position, G.player.fwd, 3); });
await frames(16);
const w = await ev(() => { const G = __G, hit = G.world.raycast(G.cam.position, G.player.fwd, 3), vm = G.viewmodel; return { wallAt: hit ? +hit.t.toFixed(2) : null, push: +vm.push.toFixed(2), lightZ: -(+G.flashlight.pos.clone().sub(G.cam.position).dot(G.player.fwd).toFixed(2)), hidden: vm.hideK, R: vm.R.visible }; });
console.log('at a wall', JSON.stringify(w));
await page.screenshot({ path: 'shots/held-at-wall.png', timeout: 300000 });
if (w.wallAt === null || w.wallAt > 0.6) fails.push('test stand is not up against a wall: ' + JSON.stringify(wall));
else {
  if (w.push < 0.3) fails.push('the hands did not pull back at the wall');
  if (-w.lightZ > w.wallAt) fails.push('the flashlight is past the wall');
  if (!w.R) fails.push('the hands vanished at the wall');
}
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
