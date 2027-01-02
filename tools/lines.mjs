// What gets said and when: you, trying a door that won't open (doorlines.js), and Clyde, whose small talk has to fit where
// you both are. usage: npm run dev && CHROME_PATH=... node tools/lines.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0;
const r = await ev(() => {
  window.requestAnimationFrame = () => 0; const G = __G, P = G.partner, out = [], say = (ok, t) => out.push([ok, t]); G.game.startHeadless(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.state = 'play';
  const you = () => { const e = document.querySelector('#youtalk span'); return e ? e.textContent : ''; }, clear = () => { const e = document.querySelector('#youtalk span'); if (e) e.textContent = ''; };
  // 1. every shut door in the building, from every side it's shut from
  const all = []; for (const f of G.world.floors.values()) all.push(...f.doors); for (const s of G.world.stairs) all.push(...s.doors.values());
  const said = {}; let twice = 0, silent = [], wrong = [], prompts = new Set();
  const words = { key: /lock|key/i, card: /lock|badge|reader|bolt|keyhole/i, oneway: /bolt|keyhole|other side/i, thumb: /bolt|keyhole|other side/i, jammed: /block|stuck|behind|in front of|heavy|budge|move (it|this)/i, chain: /chain/i, exit: /handle/i, never: /seal|not opening|Nope/i, blocked: /seal|not opening|Nope/i };
  P.enable(false);
  for (const d of all) if (d.lock) for (const s of [1, -1]) {
    const L0 = d.lock, x = d.axis === 'x' ? d.mid.x : d.c + s * .8, z = d.axis === 'x' ? d.c + s * .8 : d.mid.z; let prev = '';
    for (let k = 0; k < 5; k++) { G.game.tp(x, d.y, z, 0, 0); G.t += L0.type === 'jammed' ? 8 : 3; clear(); d.isOpen || d.interactable; const it = d.interactable || G.world.floors.get(d.level) && G.world.floors.get(d.level).items.find((i) => i.door === d); if (!it) { silent.push('no way to use ' + d.level); break; }
      it.use(); const t = you(); if (d.lock !== L0 || d.openAmt > 0 || Math.abs(d.target || 0) > .1) { d.lock = L0; d.close(9, true); for (let i = 0; i < 90; i++) d.update(1 / 30); d.everOpen = false; if (t) wrong.push(`${d.level} opened but you said "${t}"`); break; }
      if (!t) { silent.push(`${d.level} ${d.name || L0.type} side ${s}`); break; } if (t === prev) twice++; prev = t; (said[L0.type] = said[L0.type] || new Set()).add(t); if (!words[L0.type].test(t)) wrong.push(`${L0.type}: ${t}`); } }
  for (const [k, v] of Object.entries(said)) out.push([true, `${k}: ${[...v].join(' | ')}`]);
  say(!silent.length, 'a line at every shut door' + (silent.length ? ': ' + silent.join(', ') : '')); say(!twice, 'never the same one twice running'); say(!wrong.length, 'each fits its kind of lock' + (wrong.length ? ': ' + [...new Set(wrong)].join('; ') : ''));
  // 2. Clyde: which lines he can say, where
  P.enable(true); const kinds = (k) => { const s = new Set(); for (let i = 0; i < 60; i++) { P.saidT.clear(); P.talkQ = []; P.cur = null; P.say(k); if (P.talkQ[0]) s.add(P.talkQ[0].text); } P.talkQ = []; return s; };
  const at = (x, L, z, yaw = 0) => { G.game.tp(x, L * 4, z, yaw, 0); P.pos.set(x + .8, L * 4, z + .8); G.game.sim(.3); P.mem = null; P.tense = 0; G.monster.active = false; };
  const has = (s, re) => [...s].some((t) => re.test(t)), F = G.world.floors.get(-1), b = F.signs.at[1];
  G.flags.seenMap = false; at(45, -1, -7); say(has(kinds('chat'), /map/), 'far from any map, none seen yet: he may ask for one');
  at(b.x + Math.sin(b.ry) * 1.2, -1, b.z + Math.cos(b.ry) * 1.2, b.ry); G.flags.seenMap = false; G.flags.clydeMap = false; say(!has(kinds('chat'), /see a map/), 'at a map: he doesn\'t');
  P.talkQ = []; P.cur = null; let heard = []; const s0 = P.say; P.say = function (k, o) { heard.push(k); return s0.call(this, k, o); }; G.game.sim(1.5); say(heard.filter((k) => k === 'board').length === 1 && G.flag('seenMap'), `looking at the map with him there: ${heard.join(' ')}`); heard = []; P.talkQ = []; P.cur = null; G.game.sim(4); say(!heard.includes('board'), 'only the first time'); P.say = s0;
  at(3, -1, 5); say(!has(kinds('chat'), /map/), 'after you have seen one: never again');
  say(has(kinds('chat'), /power/), 'power off: he may wonder about it'); G.game.powerOn(); say(!has(kinds('chat'), /power/), 'power on: he does not');
  at(24, -1, 11); say(!has(kinds('chat'), /elevator/), 'at the elevators: not "I keep thinking I hear the elevator"');
  at(20, -1, 26); say(!has(kinds('late'), /higher|further/) && !has(kinds('mid'), /desks/) && !has(kinds('newFloor'), /up here/), 'down in the basement: nothing about being high up, desks, or "up here"');
  say(!has(kinds('suggest'), /all over|more here/), 'just arrived: not "we\'ve been all over this floor"');
  return out;
});
r.forEach(([ok, t]) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }); console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
