// Talking is out loud, both ways (earshot.js):
//   1. his caption shows only when you could hear him, and looks it: plain beside you, smaller and fainter across a
//      room, gone out of earshot, muffled through a wall or a shut stair door, with an echo down the stairwell
//   2. what you say shows as your own caption; it's an order only if he could hear it: out of earshot he does
//      nothing and says nothing
//   3. with Clyde down the wheels still open, your words still show, and a pin still goes up
// usage: npm run dev && CHROME_PATH=... node tools/earshot.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 960, h: 540 });
const r = await ev(() => {
  const G = __G, T = G.THREE; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.director.canHunt = () => false;
  const pa = G.partner, p = G.player, rows = [], fails = [];
  pa.enable(true); pa.searchCool = 1e9;
  const frame = () => { G.input.keys = {}; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const idle = (s) => { for (let t = 0; t < s; t += 1 / 30) frame(); };
  const cap = document.getElementById('ptalk');
  const look = () => { const c = cap.classList; return { shown: c.contains('show') && !c.contains('gone'), far: c.contains('far'), faint: c.contains('faint'), muffled: c.contains('muffled'), echo: c.contains('echo'), text: cap.querySelector('span').textContent }; };
  const hear = (name, px, py, pz, cx, cy, cz, want, setup) => {
    G.game.tp(px, py, pz, 0, 0); pa.place(cx, cy, cz, 0); pa.setMode('wait'); if (setup) setup(); idle(0.4);
    pa.talkQ = []; pa.cur = null; pa.replyAfter = 0; pa.tense = 0; pa.say('follow', { now: true }); idle(1.6);
    const l = look(); rows.push(`${name}: ${JSON.stringify(l)}`);
    for (const k in want) if (l[k] !== want[k]) fails.push(`${name}: ${k} was ${l[k]}, wanted ${want[k]}`);
  };
  const sd = (L) => G.world.stair.door(L);
  hear('beside you', 30, 0, 4, 31.5, 0, 4.5, { shown: true, far: false, muffled: false, echo: false });
  hear('across the lobby, 12 m', 30, 0, 8, 42, 0, 8.5, { shown: true, far: true });
  hear('far across the lobby, 32 m', 6, 0, 4, 38, 0, 4.5, { shown: false });
  hear('on the B1 landing, you just out of the shut stair door', 16.2, -4, 20.6, 20.4, -4, 20.6, { shown: true, muffled: true }, () => sd(-1).close && sd(-1).close(1, false));
  hear('the same with the door open', 16.2, -4, 20.6, 20.4, -4, 20.6, { shown: true, muffled: false }, () => sd(-1).open(17, 20.6, 1, false));
  hear('two flights down the stairwell', 20.4, 0, 20.6, 20.4, -8, 20.6, { shown: true, echo: true });
  hear('three floors up, behind the stair door', 30, 0, 4, 20, 12, 20.6, { shown: false });
  // your orders
  const you = () => { const y = document.getElementById('youtalk'); return y && y.classList.contains('show') ? y.querySelector('span').textContent : ''; };
  G.game.tp(30, 0, 4, 0, 0); pa.place(31.5, 0, 4.5, 0); pa.setMode('follow'); idle(0.5);
  pa.order('wait'); idle(0.2);
  const y1 = you(); idle(1.5);
  rows.push(`Wait, beside him: you said "${y1}", he's ${pa.mode}`);
  if (!y1) fails.push('your words didn\'t show'); if (pa.mode !== 'wait') fails.push('beside you he didn\'t wait');
  G.game.tp(30, 0, 4, 0, 0); pa.place(20.4, -8, 20.6, 0); pa.setMode('wait'); pa.talkQ = []; pa.cur = null; idle(0.5);
  pa.order('follow'); idle(0.2); const y2 = you(); idle(1.5);
  rows.push(`Stay close, him two floors down: you said "${y2}", he's ${pa.mode}, replied ${pa.cur ? pa.cur.text : 'nothing'}`);
  if (!y2) fails.push('your words didn\'t show');
  if (pa.mode !== 'wait' || pa.cur) fails.push('he acted on, or answered, an order he couldn\'t have heard');
  // with him down
  G.game.tp(30, 0, 4, 0, 0); pa.place(31.5, 0, 4.5, 0); pa.setMode('follow'); idle(0.3); pa.taken(); idle(0.5);
  pa.openWheel('Q'); const opened = pa.wheelOpen;
  const n0 = (pa.marks || []).length; pa.qAim = { e: new T.Vector3(30, 1.6, 4), f: new T.Vector3(0, -0.2, -1).normalize(), level: 0 };
  pa.wheelSel = pa.wheel.items.findIndex((i) => i.id === 'search'); pa.closeWheel(true); idle(0.2);
  const y3 = you(), n1 = (pa.marks || []).length;
  rows.push(`Clyde down: wheel opened ${opened}; you said "${y3}"; pins ${n0} -> ${n1}`);
  if (!opened) fails.push('with Clyde down the wheel didn\'t open'); if (!y3) fails.push('with Clyde down your words didn\'t show'); if (n1 !== n0 + 1) fails.push('with Clyde down no pin went up');
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(`== talking out loud: ${r.fails.length ? 'FAIL\n  - ' + r.fails.join('\n  - ') : 'ok'}`);
await close();
process.exit(r.fails.length ? 1 : 0);
