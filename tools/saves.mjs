// The saved run, all the way through: plays the story step by step and, after every step, puts the page in the
// background, throws it away, loads it again and presses Continue, then checks that everything is as it was and goes
// on from there, to the ending. usage: node tools/saves.mjs [from] [to]   (steps by number; Clyde comes along)
// QUICK=<n>: play the steps before n straight through, without closing the game after each, and start the checks at n
// KEEP_ALL=<dir>: keep the save of every step there. OLD=<dir>: instead of playing, load the saves kept there by another
// build one by one and check that this one brings each back as it was, and carries on from it
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
import { genHand } from './harness.mjs';
const FILE = 'file://' + process.cwd() + '/index.html?debug&save', FROM = +(process.argv[2] || 0), TO = +(process.argv[3] || 99), KEEP = process.env.KEEP || '/tmp/saves-run.json';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 360 } }), page = await ctx.newPage(); await page.addInitScript(genHand);
let bad = 0; const must = (ok, what) => { if (!ok) { bad++; console.log('  FAIL ' + what); } return ok; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); page.on('console', (m) => { if (/^save/.test(m.text())) must(false, m.text()); });
const load = async () => {
  await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 });
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0; const G = __G;
    G.monster.kill = () => {}; // (it comes and goes as it likes, but it can't end the run here: that has its own tests)
    // the nearest thing to use to a point that can be used now; hold: held down for that long
    window.useAt = (x, y, z, { r = 1.2, hold = 0, pred = null } = {}) => {
      const p = G.player, zone = p.zone; let best = null, bd = r;
      for (const it of G.interact.items) { if (it.enabled && !it.enabled() || (pred && !pred(it))) continue; const q = typeof it.pos === 'function' ? it.pos() : it.pos, d = Math.hypot(q.x - x, q.y - y, q.z - z); if (d < bd) { bd = d; best = it; } }
      if (!best) throw new Error('nothing to use at ' + [x, y, z]);
      if (hold || best.hold > 0) { if (best.onHoldStart) best.onHoldStart(); const n = Math.min(hold || best.hold, 30); for (let t = 0; t < n; t += 1 / 30) { if (best.onHold) best.onHold(t / n, 1 / 30); G.game.sim(1 / 30); } if (best.hold > 100) { if (best.onHoldCancel) best.onHoldCancel(); } else best.use(); } else best.use();
      void zone;
    };
    window.T = G.tower; window.at = (L, x, h, z, o) => useAt(x, L * 4 + h, z, o); // (h: over the floor)
    window.go = (L, x, z, yaw = 0) => { G.world.special = null; G.player.forced = null; G.game.tp(x, L * 4, z, yaw); G.game.sim(0.2); };
    window.door = (L, name) => G.world.floors.get(L).doors.find((d) => d.name === name);
    window.openDoor = (d, side = 1) => { const p = d.mid, a = d.axis === 'x'; G.game.tp(p.x + (a ? 0 : side * 0.9), d.y, p.z + (a ? side * 0.9 : 0), 0); G.game.sim(0.1); d.interactable.use(); G.game.sim(1.2); };
    window.panelAt = () => { const gen = G.world.floors.get(T.BASEMENT).gen; if (!gen.panel.open) { go(T.BASEMENT, 30.9, 5.3); G.interact.items.find((q) => q.verb === 'Start the generator').use(); G.game.sim(0.7); } return gen; };
    window.pump = (n) => { const gen = G.world.floors.get(T.BASEMENT).gen; for (let i = 0; i < n && gen.st === 0; i++) { gen.panel.hand = true; G.game.sim(0.55); gen.panel.hand = false; G.game.sim(0.45); } gen.panel.hand = undefined; };
    // through a boarded-up doorway by hand: so many full swings, so many pulls (all of it, without them)
    window.breakIn = (n, hits = 9, pulls = 9) => { const it = G.interact.items.find((q) => q.patch === n), f = () => G.Save.now(), at = () => G.atWork; go(T.PEOPLE, n === 1 ? 10.5 : 14.5, 25.2, Math.PI); it.use(); G.game.sim(0.7); const P = at(), d = () => { const m = JSON.stringify(f()).match(/"hurt":(\{[^}]*\})/); return JSON.parse(m[1])[n]; }; P.side = 0; for (let i = 0; i < hits && d()[0] < 1; i++) { P.hand = true; G.game.sim(0.6); P.hand = false; G.game.sim(0.5); } for (let i = 0; i < pulls && P.open && d()[1] < 3; i++) { P.hand = true; G.game.sim(0.95); P.hand = false; G.game.sim(0.45); } if (hits < 9) P.leave(); else G.game.sim(1.5); P.hand = P.side = undefined; return d(); };
    // the platform on the roof, as far as s
    window.swingOut = (s) => { const R = G.roofST, P = R.ctl; go(T.ROOF, 37.3, 3.1, -Math.PI / 2); G.interact.items.find((q) => q.platform).use(); G.game.sim(0.7); P.side = 0; let was = 0; for (let t = 0; t < 60 && !R.deployed && R.s < s; t += 1 / 30) { const w = R.s < 1.5 ? 1 : R.s < 6.5 ? (R.s < 4.5 || R.w < 0.12 ? 2 : 0) : Math.hypot(R.q, R.qv / 2.4) < 0.08 || R.s > 6.6 ? 3 : 0; P.hand = w > 0 && w === was && !R.trip; was = R.trip ? 0 : w; G.game.sim(1 / 30); } P.hand = P.side = undefined; if (R.deployed) G.game.sim(2); else P.leave(); G.game.sim(0.6); };
    window.state = () => { const s = JSON.parse(JSON.stringify(G.Save.now())); return s; };
  });
};
// what a step does, and something that must be true after it
const S = [
  ['lift the shutter and walk in, the building shuts', () => { G.game.settings.partner = true; G.partner.enable(true); go(0, 51, 8, Math.PI); G.game.tp(49.2, -4, 31, 1.57); G.partner.place(50.4, -4, 30, 0); G.game.sim(0.2); const it = G.interact.items.find((q) => q.verb === 'Lift'); it.onHoldStart(); for (let t = 0; t < 1.7; t += 1 / 30) { it.onHold(t / 1.7, 1 / 30); G.game.sim(1 / 30); } it.use(); G.game.sim(1.5); if (!G.world.ext.way.open) throw new Error('it did not lift'); go(T.BASEMENT, 40, 31, 1.57); G.partner.place(41, -4, 32, 0); G.game.sim(9); }, () => G.flag('sealed') && G.world.ext.way.k === 0 && G.world.floors.get(0).shutterDoor.k === 1],
  ['take the generator key', () => { const it = G.interact.items.find((q) => q.keyId === 'genkey'); go(T.BASEMENT, 28.2, 4.2); it.use(); G.game.sim(1); }, () => G.has('genkey')],
  ['open the fuel valve', () => { go(T.BASEMENT, 43.5, 14.9); at(T.BASEMENT, 44.7, 1.25, 14.5); G.game.sim(14); }, () => G.flag('fuelValve')],
  ['unlock the generator room', () => { openDoor(door(T.BASEMENT, 'gen')); }, () => !G.has('genkey') && door(T.BASEMENT, 'gen').isOpen && !door(T.BASEMENT, 'gen').lock],
  ['three pulls on the primer', () => { const gen = panelAt(); pump(3); gen.panel.leave(); G.game.sim(0.2); if (!(gen.p > 0.3 && gen.st === 0)) throw new Error('pressure ' + gen.p); }, () => !G.flag('power') && G.world.floors.get(T.BASEMENT).gen.p > 0.3],
  ['prime it the rest of the way, still at the panel', () => { panelAt(); pump(9); }, () => G.world.floors.get(T.BASEMENT).gen.st === 1],
  ['crank it, hold the speed, throw the breaker', () => { const gen = panelAt(), P = gen.panel, h = (on, s) => { P.hand = on; G.game.sim(s); }; h(false, 0.2); for (let i = 0; i < 90 && gen.st === 1; i++) h(true, 0.1); h(false, 0.2); for (let i = 0; i < 1500 && gen.st === 2; i++) h(gen.hz < 60, 1 / 30); h(false, 0.2); h(true, 0.5); h(false, 4); P.hand = undefined; }, () => G.flag('power')],
  ['the elevator is held, and set going again', () => { const e = G.world.elev; go(0, 24.5, 12); G.game.sim(9); if (e.level !== 0 || e.allowed(T.PEOPLE)) throw new Error('not held in the lobby: ' + e.level); go(0, 9.2, 16.2, -1.57); G.interact.items.find((q) => q.verb === 'Turn').use(); G.game.sim(2); }, () => G.flag('liftReset') && G.world.elev.allowed(T.PEOPLE)],
  ['the lift, not yet to Executive, then up to People & Culture', () => { const e = G.world.elev, press = (L) => e.press(e.buttons.find((q) => q.L === L)); go(0, 24.5, 13); e.level = 0; e.y = 0; e.openDoors(); G.game.sim(3); G.game.tp(24.5, 0, 15.5, 0); G.game.sim(0.2); press(T.EXEC); G.game.sim(1); if (e.moving || e.target === T.EXEC) throw new Error('it went without the card'); press(T.PEOPLE); G.game.sim(12); }, () => G.world.elev.moving || G.world.elev.level === T.PEOPLE],
  ['take the crowbar, and force a stair door', () => { const it = G.interact.items.find((q) => q.itemName === 'Crowbar'); go(T.PEOPLE, 36.7, 16.0); it.use(); G.game.sim(2); const d = G.world.stairs[0].door(T.PEOPLE); G.game.tp(17.4, T.PEOPLE * 4, 20.5, -1.57); G.game.sim(0.2); at(T.PEOPLE, d.mid.x, 1, d.mid.z, { hold: 3.5 }); G.game.sim(2); }, () => G.has('crowbar') && !G.world.stairs[0].door(T.PEOPLE).lock],
  ['two swings at the middle room\'s wall, and leave it at that', () => { const d = breakIn(2, 2, 0); if (!(d[0] > 0.4 && d[0] < 0.7)) throw new Error('hurt ' + d); }, () => !G.world.floors.get(T.PEOPLE).grid.findPath(14.5, 25, 14.5, 28)],
  ['break into the middle room, take the blue card', () => { breakIn(2); const c = G.interact.items.find((q) => q.keyId === 'card2'); go(T.PEOPLE, c.pos.x, c.pos.z - 0.8); c.use(); G.game.sim(1); }, () => G.has('card2')],
  ['one side pulled off the first room\'s wall', () => { const d = breakIn(1, 8, 1); if (d[0] !== 1 || d[1] !== 1) throw new Error('hurt ' + d); }, () => { const r = G.Save.now().parts['f11.rooms']; return r.hurt[1][0] === 1 && r.hurt[1][1] === 1 && !r.open.includes(1); }],
  ['break into the first room and read the password', () => { breakIn(1); G.secrets.cred = true; G.game.sim(0.5); }, () => !!G.secrets.cred && G.Save.now().parts['f11.rooms'].open.includes(1) && !!G.world.floors.get(T.PEOPLE).grid.findPath(10.5, 25, 10.5, 28)],
  ['up the stairs, the blue card on the door', () => { const w = G.world.stairs[0], d = w.door(T.EXEC); G.game.tp(w.place.landPt[0], T.EXEC * 4, w.place.landPt[1], 1.57); G.game.sim(0.2); d.interactable.use(); G.game.sim(1.5); }, () => G.world.stairs[0].door(T.EXEC).isOpen || G.world.stairs[0].door(T.EXEC).everOpen],
  ['release the inner door', () => { go(T.EXEC, 44.8, 11.2); at(T.EXEC, 44.5, 0.64, 10.25, { r: 0.6 }); G.game.sim(9); }, () => door(T.EXEC, 'haverly').isOpen],
  ['the drawer, the green key, the console', () => { go(T.EXEC, 41.5, 3.6); at(T.EXEC, 41.5, 0.6, 2.2, { r: 0.8 }); G.game.sim(1); G.interact.items.find((q) => q.keyId === 'bmukey').use(); G.game.sim(1); at(T.EXEC, 42.35, 1.03, 2.5, { r: 0.3 }); G.game.sim(4); at(T.EXEC, 42.35, 1.03, 2.5, { r: 0.3 }); G.game.sim(0.5); }, () => G.has('bmukey')],
  ['the chain on the roof door', () => { const w = G.world.stairs[0], d = w.door(T.ROOF); G.game.tp(w.place.landPt[0], T.ROOF_Y, w.place.landPt[1], 1.57); G.game.sim(0.2); at(T.ROOF, d.mid.x, 1, d.mid.z, { hold: 2.3 }); G.game.sim(1.5); }, () => !G.world.stairs[0].door(T.ROOF).lock],
  ['out on the roof: turn the key, half way through the swing', () => { go(T.ROOF, 37, 3); at(T.ROOF, 38.1, 1.1, 3.12, { r: 0.3 }); G.game.sim(2); swingOut(3.4); }, () => G.roofST.on && !G.roofST.deployed && G.roofST.s > 3 && G.roofST.s < 5],
  ['the rest of the swing, the gate, step on', () => { swingOut(99); at(T.ROOF, 40, 0.95, 0.69, { r: 0.7 }); G.game.sim(2); go(T.ROOF, 39.5, 1.2); at(T.ROOF, 39.5, 0.7, -0.25, { r: 0.4 }); G.game.sim(3.5); }, () => G.player.zone.kind === 'gondola'],
  ['half way down', () => { G.roofST.dir = -1; for (let t = 0; t < 90 && G.player.pos.y > T.ROOF_Y / 2; t += 1 / 30) G.game.sim(1 / 30); G.roofST.dir = 0; G.game.sim(0.5); }, () => G.player.pos.y < T.ROOF_Y * 0.6 && G.player.pos.y > 2],
  ['to the bottom', () => { G.roofST.dir = -1; G.game.sim(45); }, () => G.roofST.landed],
  ['step off', () => { const p = G.player.pos; useAt(p.x, 1.6, p.z + 0.7, { r: 3, pred: (q) => q.radius === 0.55 }); G.game.sim(3); }, () => G.roofST.steppedOff && G.player.pos.y < 0.2],
];
const src = (f) => `(() => { const G = __G; return (${f})(); })()`;
await load();
// (a start from step N needs the save that step N-1 left: any other fails for no reason of the game's)
if (FROM && !process.env.OLD && fs.existsSync(KEEP + '.step') && +fs.readFileSync(KEEP + '.step', 'utf8') !== FROM - 1) { console.log(`NOT RUN: ${KEEP} was left by step ${fs.readFileSync(KEEP + '.step', 'utf8')}, and step ${FROM} starts from what step ${FROM - 1} leaves`); await b.close(); process.exit(2); }
if (FROM) { await page.evaluate((s) => localStorage.setItem('headcount.run', s), fs.readFileSync(KEEP, 'utf8')); await load(); await page.evaluate(() => { document.getElementById('contBtn').click(); while (__G.game.holdT > 0) __G.game.sim(1 / 30); }); }
else await page.evaluate(() => document.getElementById('startBtn').click());
const strip = (s) => { const o = JSON.parse(JSON.stringify(s)); for (const k of ['at', 't', 'playT', 'mo', 'dir', 'build', 'light', 'held']) delete o[k]; const p = o.p; o.p = { sp: p.sp, forced: p.forced }; if (o.lift) { delete o.lift.open; if (o.lift.now) { delete o.lift.now.openTimer; delete o.lift.now.doorT; } } /* (its doors' clock runs on) */ if (o.pa) o.pa = { dead: o.pa.dead, locked: o.pa.locked.length, marks: o.pa.marks.length, ev: o.pa.ev.length }; return o; };
const diff = (a, b2, at = '') => { if (JSON.stringify(a) === JSON.stringify(b2) || typeof a === 'number' && typeof b2 === 'number' && Math.abs(a - b2) < 0.011) return []; if (a && b2 && typeof a === 'object' && typeof b2 === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b2)])].flatMap((k) => diff(a[k], b2[k], at + '.' + k)); return [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b2)}`]; };
let size = 0;
if (process.env.OLD) {
  for (let i = FROM; i < S.length && i <= TO; i++) {
    const f = `${process.env.OLD}/${i}.json`; if (!fs.existsSync(f)) { must(false, 'no save for step ' + i); continue; }
    const raw = fs.readFileSync(f, 'utf8'), was = JSON.parse(raw), b0 = bad;
    await page.evaluate((s) => { __G.saves = false; localStorage.setItem('headcount.run', s); }, raw); await load();
    const B = await page.evaluate(() => {
      const G = __G, el = document.getElementById('contBtn'), off = el.classList.contains('off'), line = document.getElementById('contInfo').textContent, note = document.getElementById('saveNote').classList.contains('show'); el.click();
      const now = state(), p = G.player, mo = G.monster, first = p.pos.toArray(); while (G.game.holdT > 0) G.game.sim(1 / 30); const dm = mo.active && mo.level === Math.round(p.pos.y / 4) ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) : null; G.game.sim(1.5); const later = p.pos.toArray(); G.game.sim(20);
      return { off, line, note, now, first, later, dm, st: G.state, zone: p.zone && p.zone.kind, clyde: G.partner.enabled && [G.partner.level, G.partner.mode] };
    });
    must(!B.off && !B.note, 'it loads'); must(B.st === 'play', 'in play after 20 s: ' + B.st);
    const A = [was.p.x, was.p.y, was.p.z], moved = Math.hypot(...A.map((v, k) => v - B.first[k])), drift = Math.hypot(...B.first.map((v, k) => v - B.later[k]));
    must(moved < 0.6 || was.p.sp === 'gondola' && moved < 1 || was.lift && was.lift.in, `the same place (${moved.toFixed(2)} m off)`); must(drift < 0.4 || B.zone === 'gondola', `stays put (${drift.toFixed(2)} m)`);
    const d = diff(strip(was), strip(B.now)).filter((q) => !q.includes(': undefined -> ')); /* (kept since that build) */ must(!d.length, 'the same: ' + d.slice(0, 8).join('; '));
    must(await page.evaluate(src(S[i][2])), S[i][0] + ': still so');
    console.log(`${bad > b0 ? '' : 'ok '}old save ${i} (build ${was.build}) after "${S[i][0]}" | "${B.line}" | ${B.zone}, Clyde ${JSON.stringify(B.clyde)}`);
  }
  console.log(bad ? `FAILED ${bad}` : 'PASS'); await b.close(); process.exit(bad ? 1 : 0);
}
for (let i = FROM; i < S.length && i <= TO; i++) {
  const [what, act, after] = S[i], t0 = Date.now();
  if (i < +(process.env.QUICK || 0)) { try { await page.evaluate(src(act)); } catch (e) { must(false, `${what}: ${e.message.split('\n')[0]}`); break; } must(await page.evaluate(src(after)), what + ': it worked'); console.log(`played ${i} ${what}`); continue; }
  try { await page.evaluate(src(act)); } catch (e) { must(false, `${what}: ${e.message.split('\n')[0]}`); break; }
  must(await page.evaluate(src(after)), what + ': it worked');
  // away, and gone
  const A = await page.evaluate(() => { const ok = __G.state; window.dispatchEvent(new Event('pagehide')); const raw = localStorage.getItem('headcount.run'); return { ok, raw, pos: __G.player.pos.toArray(), now: state() }; });
  if (!must(!!A.raw, 'saved')) break;
  size = Math.max(size, A.raw.length); fs.writeFileSync(KEEP, A.raw); fs.writeFileSync(KEEP + '.step', String(i)); if (process.env.KEEP_ALL) fs.writeFileSync(`${process.env.KEEP_ALL}/${i}.json`, A.raw);
  await load();
  const B = await page.evaluate(() => {
    const G = __G, off = document.getElementById('contBtn').classList.contains('off'), line = document.getElementById('contInfo').textContent; document.getElementById('contBtn').click();
    const now = state(), p = G.player, mo = G.monster, first = p.pos.toArray(); while (G.game.holdT > 0) G.game.sim(1 / 30); const dm = mo.active && mo.level === Math.round(p.pos.y / 4) ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) : null;
    let near = 99; for (let q = 0; q < 45; q++) { G.game.sim(1 / 30); if (mo.active) near = Math.min(near, mo.pos.distanceTo(p.pos)); } return { near, off, line, now, pos: first, later: p.pos.toArray(), dm, st: G.state, zone: p.zone && p.zone.kind, moL: mo.level, plan: mo.brain.plan, clyde: G.partner.enabled && [G.partner.level, G.partner.mode, +Math.hypot(G.partner.pos.x - p.pos.x, G.partner.pos.z - p.pos.z).toFixed(1)] };
  });
  must(!B.off, 'Continue can be pressed'); must(B.st === 'play', 'in play');
  const moved = Math.hypot(...A.pos.map((v, k) => v - B.pos[k])), lift = A.now.lift && A.now.lift.in, drift = Math.hypot(...B.pos.map((v, k) => (lift && k === 1 ? 0 : v - B.later[k]))); // (in the lift: it goes on up or down)
  must(moved < 0.6 || A.now.p.sp === 'gondola' && moved < 1 || A.now.lift && A.now.lift.in, `back in the same place (${moved.toFixed(2)} m off)`); must(drift < 0.4 || B.zone === 'gondola' || B.near < 1.3, `stays put (${drift.toFixed(2)} m, it was ${B.near.toFixed(1)} m off)`); if (drift >= 0.4 && B.near < 1.3) console.log(`  (shoved ${drift.toFixed(2)} m by it, ${B.near.toFixed(1)} m off: it can't kill in this test)`);
  const d = diff(strip(A.now), strip(B.now)); must(!d.length, 'the same: ' + d.slice(0, 8).join('; '));
  must(await page.evaluate(src(after)), what + ': still so after loading');
  console.log(`${bad ? '' : 'ok '}${i} ${what} | "${B.line}" | ${(A.raw.length / 1024).toFixed(1)} KB, ${B.zone}, it: ${B.plan} on ${B.moL}, Clyde ${JSON.stringify(B.clyde)} | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
if (TO >= S.length - 1) { const r = await page.evaluate(() => { const G = __G; G.game.sim(50); return [G.state, localStorage.getItem('headcount.run')]; }); must(r[0] === 'end', 'the ending comes: ' + r[0]); must(!r[1], 'and the run is cleared'); }
console.log(bad ? `FAILED ${bad}` : 'PASS', '(largest save ' + (size / 1024).toFixed(1) + ' KB)');
await b.close(); process.exit(bad ? 1 : 0);
