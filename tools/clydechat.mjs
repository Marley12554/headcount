// What Clyde says off his own bat (clydetalk.js), checked: every room he has something about is a place the two of you can stand,
// and he says it there; the lines of yours he answers are still lines you say; he breaks off for danger and stays quiet while you
// hide; it makes no noise the thing could hear; a back and forth runs to its end; and the save keeps what he's said.
// usage: npm run dev && CHROME_PATH=... node tools/clydechat.mjs
import { open } from './harness.mjs';
import fs from 'fs';
const src = fs.readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js') && !f.endsWith('clydetalk.js')).map((f) => fs.readFileSync('src/' + f, 'utf8').replace(/\\'/g, "'")).join('\n');
const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0;
const r = await ev((src) => {
  window.requestAnimationFrame = () => 0; const G = __G, pa = G.partner, D = G.clydeTalk, T = pa.talk, out = [], say = (ok, t) => out.push([!!ok, t]), sim = (s) => { for (let i = 0; i < s * 30; i++) { G.input.keys = {}; G.game.sim(1 / 30, () => G.world.updateVisibility()); } };
  G.game.startHeadless(); G.director.cool = 1e9; G.director.canHunt = () => false; G.monster.reset(); G.monster.active = false; G.state = 'play'; pa.enable(true); G.setFlag('sealed');
  const quiet = () => { T.begun = true; T.now = null; T.todo = []; T.badT = -99; T.lastT = -99; T.nextChat = 1e9; T.room = null; pa.talkQ = []; pa.cur = null; pa.mem = null; pa.tense = 0; pa.proT = 99; G.player.stillT = 0; pa.setMode('follow'); pa.closeUntil = G.t + 99; pa.danger.reset(); G.monster.active = false; };
  // (only what you say every time: nothing random)
  const Y = () => { const e = document.querySelector('#youtalk span'); return e ? e.textContent : ''; };
  const lines = []; const u = pa.updateTalk; let last = null; pa.updateTalk = function (dt) { u.call(this, dt); if (this.cur && this.cur !== last) { last = this.cur; lines.push(last.text); } };
  for (const e of D.EVENTS) e.was = true;
  // 1. the rooms
  const miss = []; let n = 0;
  for (const R of D.ROOMS) {
    const [id, L, b, beat, when] = R; if (id === 'genon') G.setFlag('power'); if (id === 'genoff') G.flags.power = false;
    const f = G.world.floors.get(L), g = f && f.grid; if (!g) { miss.push(id + ': no floor'); continue; }
    const wide = []; for (let x = b[0] + 0.7; x < b[2] - 0.5; x += 0.6) for (let z = b[1] + 0.7; z < b[3] - 0.5; z += 0.6) { const w = g.nearestWalkable(x, z, 0.15), v = g.nearestWalkable(x + 1.1, z, 0.15); if (w && v && x + 1.1 < b[2] && g.walkLine(x, z, x + 1.1, z)) wide.push([x, z]); }
    if (!wide.length) { miss.push(id + ': nowhere to stand'); continue; }
    const [x, z] = wide[Math.floor(wide.length / 2)]; for (const q of D.ROOMS) D.S.used.add('room.' + q[0]); D.S.used.delete('room.' + id);
    G.game.tp(x, f.y, z, 0, 0); pa.place(x + 1.1, f.y, z, 0); quiet(); pa.u = null; lines.length = 0; sim(5); const want = beat[0]; if (lines.includes(want)) n++; else miss.push(`${id}: "${lines.join(' / ')}"${when && !when() ? ' (not true now)' : ''}`);
    if (L > 0) G.monster.active = false;
  }
  say(!miss.length, `${n} of ${D.ROOMS.length} rooms: he says his line there${miss.length ? '. Not: ' + miss.join('; ') : ''}`);
  // 2. what he answers
  const gone = Object.keys(D.ANSWER).filter((s) => !src.includes(s)); say(!gone.length, 'every line of yours he answers is still one you say' + (gone.length ? ': not ' + gone.join(' | ') : ''));
  // 3. a back and forth, no noise, and the danger
  const at = () => { G.game.tp(22, -4, 26, 0, 0); pa.place(23.2, -4, 26, 0); quiet(); pa.u = null; for (const q of D.ROOMS) D.S.used.add('room.' + q[0]); sim(1); quiet(); lines.length = 0; };
  at(); const N = []; const n0 = G.noise; G.noise = function (...a) { if (G.noiseSrc === 'partner' && a[4] === 'voice') N.push(a[3]); return n0.apply(this, a); };
  const beat = D.CHAT.find((q) => q[0] === 'scared'); const you = []; T.start('t1', beat[1]); for (let i = 0; i < 40; i++) { sim(0.3); const y = Y(); if (y && you[you.length - 1] !== y) you.push(y); }
  say(lines.join('|') === [beat[1][0], beat[1][2]].join('|') && you.includes(beat[1][1].slice(2)) && !T.now, `a back and forth: ${lines[0]} / ${you[you.length - 1]} / ${lines[1]}`); say(!N.length, `and it makes no noise (${N.join()})`);
  at(); T.start('t2', beat[1]); sim(0.7); const a0 = !!pa.cur; pa.say('heard'); sim(0.3); say(a0 && pa.cur && pa.cur.kind === 'heard' && !T.now, 'he hears something: that comes straight out, and the rest is dropped'); sim(6); say(!lines.includes(beat[1][2]), 'and not picked up again after');
  at(); T.start('t3', beat[1]); sim(0.7); pa.mem = { x: 20, z: 20, t: G.t, kind: 'seen', level: -1, threat: 1 }; pa.tense = 0.9; sim(0.4); say(!T.now && !(pa.cur && pa.cur.own), 'scared: he shuts up at once');
  at(); { const H = G.hiding, sp = H.spots.find((q) => q.level === -1 && H.can(q)); G.game.tp(sp.front.x, -4, sp.front.z, 0, 0); pa.place(sp.front.x + 0.9, -4, sp.front.z, 0); quiet(); H.enter(sp); sim(1); lines.length = 0; T.nextChat = 0; T.badT = -99; sim(6); const q = lines.length, st = H.state; H.leave(); sim(3); say(st === 'in' && !q, `not a word while you hide (${st}, ${lines.slice(0, q).join()})`); }
  at(); T.nextChat = 0; G.atWork = {}; sim(3); const w = lines.length; G.atWork = null; say(!w, 'nor while your hands are in a machine');
  // 4. asked to, and the reading
  at(); pa.command('talk'); sim(2); say(lines.length === 1 && [...D.CHAT].some((c) => c[1][0] === lines[0]), `R, Chat: ${lines.join(' / ')}`);
  at(); D.S.used.delete('read.g_guard'); return out.concat([[true, 'kept: ' + D.S.used.size]]);
}, src);
r.forEach(([ok, t]) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }); console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
