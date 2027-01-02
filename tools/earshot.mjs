// Talking is out loud, both ways (earshot.js):
//   1. his caption shows only when you could hear him, and looks it: plain beside you, smaller and fainter across a
//      room, gone out of earshot, muffled through a wall or a shut stair door, with an echo down the stairwell
//   2. what you say shows as your own caption; it's an order only if he could hear it: out of earshot he does
//      nothing and says nothing
//   3. with Clyde down the wheels still open, your words still show, and a pin still goes up
// usage: npm run dev && CHROME_PATH=... node tools/earshot.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 960, h: 540 });
await ev(() => { window.__earshot = __G.partner.hears; });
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
  hear('two flights down the stairwell', 20.4, 4, 20.6, 20.4, -4, 20.6, { shown: true, echo: true });
  hear('three floors up, behind the stair door', 30, 0, 4, 20, 12, 20.6, { shown: false });
  // the lift: in it together, across its doorway with them open and shut, the car gone, and every other kind of place there is
  const e = G.world.elev, car = (L, open) => () => { e.calls.clear(); e.level = L; e.y = L * 4; e.moving = false; e.target = null; e.state = open ? 'open' : 'idle'; e.openTimer = 99; e.doorT = open ? 1 : 0; e.doorV = 0; e.pose(); };
  G.setFlag('liftReset'); const at = (L, open) => { car(L, open)(); };
  at(0, false); hear('both in the car, doors shut', 24, 0, 15, 25.5, 0, 16.4, { shown: true, muffled: false, far: false });
  at(0, true); hear('him in the car, you in the hall, doors open', 24.5, 0, 10, 25.5, 0, 16.4, { shown: true, muffled: false }, car(0, true));
  at(0, true); hear('you in the car, him in the hall, doors open', 24.5, 0, 15.5, 24.5, 0, 10, { shown: true, muffled: false }, car(0, true));
  at(0, false); hear('him in the car, doors shut, you right outside', 24.5, 0, 12.6, 24.5, 0, 14.8, { shown: true, muffled: true }, car(0, false));
  at(0, false); hear('him in the car, doors shut, you 14 m off', 24.5, 0, 2, 25.5, 0, 16.4, { shown: false }, car(0, false));
  at(2, false); hear('him in the car two floors up', 24.5, 0, 11, 25.5, 8, 16.4, { shown: false }, car(2, false));
  const R = G.partner, V = T.Vector3, zs = { floor: G.world.zones.get(0), elev: G.world.elevZone, stair: G.world.stairs[0].zone, outside: G.world.ext.zone, plenum: { kind: 'plenum', level: 0, floor: G.world.floors.get(0) }, gondola: { kind: 'gondola' }, nowhere: null };
  at(0, true); const near = { floor: [24.5, 1.6, 12], elev: [24.5, 1.6, 15], stair: [20.4, 1.6, 20.6], outside: [24.5, 1.6, -2], plenum: [24.5, 3, 11], gondola: [24, 1.6, -1.5], nowhere: [24.5, 1.6, -2] };
  for (const a in zs) for (const b in zs) { const q = near[b].slice(), h = window.__earshot(new V(...near[a]), zs[a], new V(...q), zs[b], 100); if (!(h.a > 0) || !isFinite(h.a)) fails.push(`${a} to ${b}: nothing carries at all`); }
  // an order across the lift's doorway
  at(0, true); G.game.tp(24.5, 0, 9, 0, 0); pa.place(25.5, 0, 16.4, 0); pa.setMode('wait'); idle(0.3); car(0, true)(); pa.order('follow'); idle(0.2); rows.push(`Stay close, him in the lift, you out of it: he's ${pa.mode}`); if (pa.mode !== 'follow') fails.push('he didn\'t hear you from the lift');
  at(0, true); G.game.tp(24.5, 0, 15.6, 0, 0); pa.place(24.5, 0, 10, 0); pa.setMode('wait'); idle(0.3); car(0, true)(); pa.order('follow'); idle(0.2); rows.push(`Stay close, you in the lift, him out of it: he's ${pa.mode}`); if (pa.mode !== 'follow') fails.push('he didn\'t hear you in the lift');
  // your orders
  const you = () => { const y = document.getElementById('youtalk'); return y && y.classList.contains('show') ? y.querySelector('span').textContent : ''; };
  G.game.tp(30, 0, 4, 0, 0); pa.place(31.5, 0, 4.5, 0); pa.setMode('follow'); idle(0.5);
  pa.order('wait'); idle(0.2);
  const y1 = you(); idle(1.5);
  rows.push(`Wait, beside him: you said "${y1}", he's ${pa.mode}`);
  if (!y1) fails.push('your words didn\'t show'); if (pa.mode !== 'wait') fails.push('beside you he didn\'t wait');
  G.game.tp(30, 0, 4, 0, 0); pa.place(20.4, -4, 20.6, 0); pa.setMode('wait'); pa.talkQ = []; pa.cur = null; idle(0.5);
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
