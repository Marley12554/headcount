// The list on the screen (src/game/objectives.js): what you came to do, and under it what's in your way, which is only ever
// something you've come up against (src/game/met.js). The building's gone through in the order it's most likely to be, and in six others
// (ORDERS), doing the things themselves (the elevator's button, the door, the page on the wall): after each, what's written has to be
// what you'd know by then, never something done already, never a thing you haven't met, and never nothing; each line makes its sounds once; being caught changes
// nothing. Every step's run is kept too, and put back on to a fresh page: the same list, at once, with no sound.
// And on a phone and a computer, the longest it gets clears everything else on the screen.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/objectives.mjs [play] [load] [old=dir] [layout] [only=order,order] [clyde]
//        (none of them: all but old. play 1 min, load 2. old=dir: a folder with another build's index.html, whose runs are then put back in this one)
import { open } from './harness.mjs';
const arg = (k) => { const a = process.argv.find((q) => q === k || q.startsWith(k + '=')); return a ? a.slice(k.length + 1) || true : null; }, any = ['play', 'load', 'old', 'layout'].some(arg), want = (k) => !!arg(k) || (!any && k !== 'old');
let bad = 0; const fail = (s) => { bad++; console.log('  FAIL ' + s); };
const IN = 'Get inside the building', PROOF = 'Find a wellbeing session file as proof', OUT = 'Get out of the building', POWER = 'Get the power back on', START = 'Start the generator', ROOM = 'Get into the generator room', FUEL = 'Get fuel to the generator', HOLD = 'Get the elevator off hold';
const UP = 'Find a way up to floor 2', UP2 = 'Find another way up to floor 2', UP3 = 'Find another way up', GO = 'Get up to floor 2', WALL = 'Get into the walled-up rooms', WALL0 = 'Find the rooms they walled up', WAY = 'Find another way out', F3 = 'Find a way onto floor 3', OFFICE = 'Get into Haverly\'s office', PLAT = 'Get the window platform working';
// [what you do, the goal after it, what's in the way after it, chords (1: something's ticked off)]
const start = [['begin', IN, ''], ['front', IN, 'Find another way in'], ['inside', PROOF, '', 1]];
const upstairs = [['wall', PROOF, WALL], ['clip', PROOF, WALL], ['crowbar', PROOF, WALL], ['break', PROOF, '', 1], ['card', PROOF, ''], ['proof', OUT, '', 1]];
const last = [['floor3', OUT, ''], ['knock', OUT, OFFICE], ['release', OUT, '', 1], ['key', OUT, ''], ['roof', OUT, ''], ['platform', OUT, ''], ['landed', '', '', 1]];
const ORDERS = {
  natural: [...start, ['dead -1', PROOF, POWER], ['gendoor', PROOF, ROOM], ['genkey', PROOF, ROOM], ['gendoor', PROOF, START, 1], ['panel', PROOF, START], ['nofuel', PROOF, FUEL], ['valve', PROOF, START, 1], ['power', PROOF, '', 1], ['hold 0', PROOF, HOLD], ['directory', PROOF, HOLD], ['switch', PROOF, GO, 1], ['floor2', PROOF, '', 1], ...upstairs, ['shutter', OUT, WAY], ...last.map((s) => (s[0] === 'floor3' ? ['floor3', OUT, WAY] : s[0] === 'release' ? ['release', OUT, WAY, 1] : s[0] === 'key' ? ['key', OUT, '', 1] : s))],
  // the lobby first, and both stairs up
  lobby: [['begin', IN, ''], ['inside', PROOF, '', 1], ['lobby', PROOF, ''], ['memo', PROOF, UP], ['stairs A', PROOF, UP2], ['stairs B', PROOF, UP2], ['dead 0', PROOF, POWER], ['switch', PROOF, POWER], ['gendoor', PROOF, ROOM], ['genkey', PROOF, ROOM], ['gendoor', PROOF, START, 1], ['valve', PROOF, START], ['power', PROOF, null, 1], ['switch', PROOF, GO], ['floor2', PROOF, '', 1], ['clip', PROOF, WALL0], ['wall', PROOF, WALL], ...upstairs.slice(2), ['exec', OUT, ''], ...last],
  // straight to the generator, with nothing tried that wants it
  generator: [...start.slice(0, 1), ['inside', PROOF, '', 1], ['gendoor', PROOF, ''], ['genkey', PROOF, ''], ['gendoor', PROOF, ''], ['valve', PROOF, ''], ['panel', PROOF, START], ['power', PROOF, '', 1], ['stairs A', PROOF, UP3], ['visitor', PROOF, UP2], ['hold -1', PROOF, HOLD], ['switch', PROOF, GO, 1], ['floor2', PROOF, '', 1], ['crowbar', PROOF, ''], ['break', PROOF, ''], ['proof', OUT, '', 1], ['exec', OUT, F3], ['card', OUT, F3], ['floor3', OUT, '', 1], ...last.slice(1)],
  // power without ever having needed it, up with no idea which floor it is, the security room before the elevator
  quick: [...start.slice(0, 1), ['inside', PROOF, '', 1], ['genkey', PROOF, ''], ['gendoor', PROOF, ''], ['valve', PROOF, ''], ['power', PROOF, ''], ['switch', PROOF, ''], ['floor2', PROOF, ''], ['directory', PROOF, ''], ['crowbar', PROOF, ''], ['break', PROOF, ''], ['proof', OUT, '', 1], ['card', OUT, ''], ['floor3', OUT, ''], ['release', OUT, ''], ['key', OUT, ''], ['roof', OUT, ''], ['platform', OUT, ''], ['landed', '', '', 1]],
  // the card taken and the file left: the key and the platform before the proof
  key: [...start, ['stairs A', PROOF, UP3], ['dead 0', PROOF, POWER], ['genkey', PROOF, POWER], ['gendoor', PROOF, POWER], ['panel', PROOF, START], ['nofuel', PROOF, FUEL], ['power', PROOF, null, 1], ['switch', PROOF, 'Get upstairs'], ['floor2', PROOF, '', 1], ['crowbar', PROOF, ''], ['break', PROOF, ''], ['card', PROOF, ''], ['floor3', PROOF, ''], ['knock', PROOF, ''], ['roof', PROOF, ''], ['tryplatform', PROOF, ''], ['release', PROOF, ''], ['key', PROOF, ''], ['proof', OUT, PLAT, 1], ['roof', OUT, PLAT], ['platform', OUT, '', 1], ['landed', '', '', 1]],
  // the way out found before the office is
  roof: [['begin', IN, ''], ['inside', PROOF, '', 1], ['shutter', PROOF, ''], ['lockpanel', PROOF, POWER], ['directory', PROOF, POWER], ['power', PROOF, UP, 1], ['hold 0', PROOF, HOLD], ['switch', PROOF, GO, 1], ['floor2', PROOF, '', 1], ['clip', PROOF, WALL0], ['crowbar', PROOF, WALL0], ['break', PROOF, '', 1], ['card', PROOF, ''], ['proof', OUT, WAY, 1], ['roof', OUT, WAY], ['tryplatform', OUT, PLAT, 1], ['knock', OUT, OFFICE], ['release', OUT, PLAT, 1], ['key', OUT, PLAT], ['platform', OUT, '', 1], ['landed', '', '', 1]],
};
// in the page: does one thing, and lets it be written down
const tools = () => {
  const G = __G, T = G.tower, W = G.world, { game } = G; window.requestAnimationFrame = () => 0;
  const heard = []; G.audio.play = (n) => { if (/^task/.test(n)) heard.push(n); };
  const el = document.getElementById('task'), rows = [...el.querySelectorAll('.row')], text = (r) => (!el.classList.contains('show') || r.classList.contains('none') ? '' : r.querySelector('b span').textContent.trim() + (r.classList.contains('done') ? ' (done)' : ''));
  const quiet = () => { G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.canHunt = () => false; };
  const go = (L, x, z) => { const n = W.floors.get(L).grid.nearestWalkable(x, z, 6); game.tp((n[0] + 0.5) / 5, L * 4, (n[1] + 0.5) / 5); game.sim(0.1); }, item = (f) => { const i = G.interact.items.find(f); if (!i) throw new Error('nothing like that'); return i; };
  const use = (f) => { const i = item(f), p = typeof i.pos === 'function' ? i.pos() : i.pos; if (i.enabled && !i.enabled()) return false; void p; i.use(); return true; }, read = async (id) => { const L = id.startsWith('f11') ? T.PEOPLE : 0; go(L, 20, L ? 24.5 : 10); G.readNote(id); game.sim(0.6); G.ui.closeNote(); };
  const door = (L, n) => W.floors.get(L).doors.find((d) => d.name === n), stair = (id) => { const s = W.stairs.find((q) => q.place.id === id), d = s.door(T.PEOPLE), m = s.place.at(20.2, 20.6); game.tp(m[0], T.PEOPLE * 4, m[1]); game.sim(0.1); d.interactable.use(); };
  const wc = () => W.floors.get(T.PEOPLE).walled.find((w) => w.n === 2), B = T.BASEMENT;
  const DO = {
    begin() { game.settings.partner = window.withClyde; document.getElementById('startBtn').click(); quiet(); game.sim(3.5); },
    front() { game.tp(24, 0, -1); }, inside() { game.tp(40, B * 4, 31); if (G.partner && G.partner.enabled) G.partner.place(37, B * 4, 31, 0); }, lobby() { go(0, 20, 10); },
    dead(L) { go(+L, 25, 12); W.elev.call(+L, W.elev.landing.get(+L)); }, hold(L) { go(+L, 25, 12); W.elev.call(+L, W.elev.landing.get(+L)); },
    gendoor() { go(B, 28.5, 10.5); door(B, 'gen').interactable.use(); }, genkey() { use((i) => i.keyId === 'genkey' && i.isPickup); },
    panel() { go(B, 31, 5); use((i) => i.verb === 'Start the generator'); game.sim(1); W.floors.get(B).gen.panel.leave(); }, nofuel() { G.setFlag('noFuel'); }, valve() { G.setFlag('fuelValve'); }, power() { game.powerOn(); game.sim(8); },
    directory: () => read('g_directory'), memo: () => read('g_memo'), visitor: () => read('g_visitor'), clip: () => read('f11_clip'), lockpanel() { go(0, 9, 15.4); use((i) => i.pos && i.pos.x === 10.3 && i.pos.z === 15.4); },
    stairs: stair, switch() { go(0, 9, 16.2); use((i) => i.pos && Math.abs(i.pos.z - 16.2) < 0.3 && Math.abs(i.pos.x - 10.28) < 0.15); },
    floor2() { go(T.PEOPLE, 24, 11); }, wall() { go(T.PEOPLE, 14.5, 25); use((i) => i.patch === 2); }, crowbar() { G.give('crowbar', 'Crowbar', ''); }, break() { wc().mend([1, 3]); }, card() { use((i) => i.keyId === 'card2' && i.isPickup); },
    proof() { go(T.PEOPLE, 14.5, 28.5); use((i) => i.verb === 'Take the session file'); game.sim(0.5); G.ui.closeNote(); },
    shutter() { game.tp(46.6, B * 4, 31); game.sim(2.5); if (!use((i) => i.verb === 'Lift' && i.zoneTest && i.zoneTest({ kind: 'floor', level: B }))) throw new Error('the shutter'); }, exec() { const e = W.elev; if (!(G.flag('power') && !G.has('card2'))) return; e.press(e.buttons.find((b) => b.L === T.EXEC)); },
    floor3() { go(T.EXEC, 24, 11); }, knock() { door(T.EXEC, 'haverly').interactable.use(); }, release() { G.setFlag('execOpen'); }, key() { G.give('bmukey', 'Green BMU key', ''); }, roof() { go(T.ROOF, 34, 20); },
    tryplatform() { const k = G.has('bmukey'); if (!k) use((i) => i.keyFor && i.keyFor() === 'bmukey'); }, platform() { G.roofST.on = true; }, landed() { G.roofST.landed = true; },
  };
  window.T1 = { now: () => [text(rows[0]), text(rows[1])], heard: () => heard.splice(0), quiet, sim: (s) => game.sim(s), do: async (s) => { const [k, a] = s.split(' '); await DO[k](a); } };
};
const runs = [];
async function play(name, steps, clyde) {
  const { page, ev, close } = await open({ w: 320, h: 180, query: 'save', init: `window.withClyde=${!!clyde};` }); await ev(tools); const out = [];
  for (const [what, goal, way, chord] of steps) {
    const r = await ev(async ([what]) => {
      const G = __G, fails = []; T1.heard(); try { await T1.do(what); } catch (e) { fails.push('couldn\'t: ' + e.message); }
      let blank = 0, seen = new Set(); for (let i = 0; i < 26; i++) { T1.sim(0.25); const n = T1.now(); if (!n[0] && G.state === 'play') blank++; seen.add(n.join(' / ')); }
      const now = T1.now(), h = T1.heard(), s = JSON.stringify(G.Save.now()); let after = now;
      if (!/begin|front|landed/.test(what)) { G.state = 'play'; G.game.respawn(); T1.sim(1.5); after = T1.now(); } // (caught)
      return { now, h, s, after, fails, blank, line: (document.querySelector('#youtalk span') || {}).textContent };
    }, [what]);
    const label = `${name}${clyde ? ' (Clyde)' : ''}, ${what}`, w2 = way === null ? r.now[1] : way; out.push(`${what}: ${r.now.filter(Boolean).join('  >  ') || '(nothing)'}${r.h.includes('taskDone') ? '  *' : ''}   "${r.line || ''}"`);
    for (const f of r.fails) fail(`${label}: ${f}`); if (r.now[0] !== goal || r.now[1] !== w2) fail(`${label}: wanted "${goal}" > "${w2}", got "${r.now.join('" > "')}"`);
    if (r.h.filter((q) => q === 'taskDone').length !== (chord ? 1 : 0)) fail(`${label}: ${r.h.join()} (wanted ${chord ? 'one' : 'no'} chord)`); if (r.after.join() !== r.now.join()) fail(`${label}: caught, and it's "${r.after.join('" > "')}"`);
    if (r.blank > (chord ? 5 : 0) && what !== 'landed' && what !== 'begin') fail(`${label}: nothing on it for ${r.blank / 4} s`);
    if (what !== 'begin' && what !== 'front' && what !== 'landed') runs.push({ label, s: r.s, want: r.now });
  }
  console.log(`${name}${clyde ? ' (Clyde along)' : ''}\n  ` + out.join('\n  ')); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
// each of them on to a fresh page
async function load(list, what) {
  const { page, ev, close } = await open({ w: 320, h: 180, query: 'save' });
  for (const { label, s, want } of list) {
    await ev((s) => { __G.saves = false; localStorage.setItem('headcount.run', s); }, s); await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 }); await ev(tools);
    const r = await ev(() => { document.getElementById('contBtn').click(); while (__G.game.holdT > 0) __G.game.sim(1 / 30); T1.quiet(); __G.game.sim(0.3); const a = T1.now(); __G.game.sim(5); return { a, b: T1.now(), h: T1.heard(), at: __G.state }; });
    const ok = (q) => q[0] === want[0] && q[1] === want[1]; if (!ok(r.a) || !ok(r.b) || r.h.length) fail(`${what}, ${label}: wanted "${want.join('" > "')}", got "${r.a.join('" > "')}", then "${r.b.join('" > "')}" [${r.h}]`); else if (what !== 'put back') console.log(`  ${what}, ${label}: ${r.a.filter(Boolean).join('  >  ')}`);
  }
  await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
const share = async (list, what, n = 3) => { const t = Date.now(); await Promise.all(Array.from({ length: n }, (_, k) => load(list.filter((_, i) => i % n === k), what))); console.log(`${what}: ${list.length} runs, ${((Date.now() - t) / 1000).toFixed(0)} s`); };
if (want('play') || want('load')) {
  const only = arg('only'), names = Object.keys(ORDERS).filter((k) => !only || only.split(',').includes(k)); const todo = names.map((k) => [k, arg('clyde')]); if (!only && !arg('clyde')) todo.push(['natural', true]);
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) { const [k, c] = todo.shift(); await play(k, ORDERS[k], c); } })); // (three at a time)
  if (want('load')) { const had = new Set(), list = runs.filter((r) => { const k = r.want.join(); return !had.has(k) && had.add(k); }); await share(list, 'put back'); }
}
if (arg('old')) {
  // runs from the build before the list went by what you've found
  const OLD = [['just inside', {}, PROOF, POWER], ['the generator room tried', { door: 1 }, PROOF, ROOM], ['no fuel', { noFuel: 1, open: 1 }, PROOF, FUEL], ['the fuel on', { noFuel: 1, fuelValve: 1, open: 1 }, PROOF, START], ['the power on', { power: 1 }, PROOF, UP], ['the elevator free', { power: 1, liftReset: 1 }, PROOF, GO], ['on floor 2', { power: 1, liftReset: 1, L: 1 }, PROOF, ''], ['with the proof', { power: 1, liftReset: 1, proof: 1, L: 1 }, OUT, ''], ['at his door', { power: 1, liftReset: 1, proof: 1, execKnock: 1, L: 2 }, OUT, OFFICE], ['at the platform', { power: 1, liftReset: 1, proof: 1, bmuTried: 1, L: 3 }, OUT, PLAT], ['with the key', { power: 1, liftReset: 1, proof: 1, key: 1, L: 2 }, OUT, '']];
  const cwd = process.cwd(), list = []; process.chdir(arg('old'));
  const { page, ev, close } = await open({ w: 320, h: 180, query: 'save' });
  for (const [label, o, goal, way] of OLD) {
    const s = await ev((o) => { const G = __G, T = G.tower; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.game.settings.partner = false; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.game.tp(40, -4, 31); G.game.sim(4);
      for (const k of ['noFuel', 'fuelValve', 'liftReset', 'proof', 'execKnock', 'bmuTried']) if (o[k]) G.setFlag(k); const d = G.world.floors.get(-1).doors.find((q) => q.name === 'gen'); if (o.door) d.tried = true; if (o.open) { d.lock = null; d.tried = true; } if (o.power) G.game.powerOn(); if (o.key) G.give('bmukey', 'Green BMU key', '');
      if (o.L) { const n = G.world.floors.get(o.L).grid.nearestWalkable(24, 11, 8); G.game.tp((n[0] + 0.5) / 5, o.L * 4, (n[1] + 0.5) / 5); } G.game.sim(20); return JSON.stringify(G.Save.now()); }, o);
    list.push({ label, s, want: [goal, way] }); await ev(() => { __G.saves = false; localStorage.removeItem('headcount.run'); }); await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
  }
  await close(); process.chdir(cwd); await share(list, 'from the old build', 3);
}
if (want('layout')) {
  const { page, ev, close } = await open({ w: 1280, h: 720 });
  for (const [what, set] of [['hold', () => { const G = __G; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.game.playT = 50; for (const k of ['sealed', 'q', 'power']) G.setFlag(k); G.setFlag('met.floor', 1); G.setFlag('met.stairs', 1); G.game.sim(0.3); }]]) {
    await ev(set);
    for (const [w, h, touch] of [[1280, 720], [1920, 1080], [667, 375, true], [874, 402, true], [956, 440, true]]) {
      await page.setViewportSize({ width: w, height: h });
      const r = await ev(([w, h, touch]) => {
        const out = [], fails = []; if (touch) document.body.classList.add('touch', 'playing', 'partnerOn'); window.dispatchEvent(new Event('resize'));
        const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, el = document.getElementById('task'), a = box(el);
        if (!el.classList.contains('show')) fails.push('not showing'); if (el.querySelector('.sub').classList.contains('none')) fails.push('no second line');
        if (a[0] < w / 2 || a[2] > w || a[1] < 0) fails.push(`off its corner: ${a.map(Math.round)}`); if (a[3] > h * 0.52) fails.push(`${w}x${h}: too far down the screen (${Math.round(a[3])})`);
        for (const q of [...document.querySelectorAll('.tb, #fps')]) { const s = getComputedStyle(q); if (s.display === 'none' || q.id === 'tbClose') continue; const c = box(q); if (c[2] - c[0] > 0 && a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1]) fails.push(`${w}x${h}: over ${q.id}`); }
        if (!document.fonts.check('20px Hand')) fails.push('no handwriting');
        out.push(`${w}x${h}${touch ? ' phone' : ''}: ${a.map(Math.round).join()}`); return { out, fails };
      }, [w, h, !!touch]);
      r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => fail(`${what}: ${s}`));
    }
  }
  await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
