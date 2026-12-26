// The saved run, all the way through: plays the story step by step and, after every step, puts the page in the
// background, throws it away, loads it again and presses Continue, then checks that everything is as it was and goes
// on from there, to the ending. usage: node tools/saves.mjs [from] [to]   (steps by number; Clyde comes along)
// KEEP_ALL=<dir>: keep the save of every step there. OLD=<dir>: instead of playing, load the saves kept there by another
// build one by one and check that this one brings each back as it was, and carries on from it
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
const FILE = 'file://' + process.cwd() + '/index.html?debug&save', FROM = +(process.argv[2] || 0), TO = +(process.argv[3] || 99), KEEP = process.env.KEEP || '/tmp/saves-run.json';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 320, height: 160 } }), page = await ctx.newPage();
let bad = 0; const must = (ok, what) => { if (!ok) { bad++; console.log('  FAIL ' + what); } return ok; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); page.on('console', (m) => { if (/^save/.test(m.text())) must(false, m.text()); });
const load = async () => {
  await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 });
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0; const G = __G;
    // the nearest thing to use to a point that can be used now; hold: held down for that long
    window.useAt = (x, y, z, { r = 1.2, hold = 0, pred = null } = {}) => {
      const p = G.player, zone = p.zone; let best = null, bd = r;
      for (const it of G.interact.items) { if (it.enabled && !it.enabled() || (pred && !pred(it))) continue; const q = typeof it.pos === 'function' ? it.pos() : it.pos, d = Math.hypot(q.x - x, q.y - y, q.z - z); if (d < bd) { bd = d; best = it; } }
      if (!best) throw new Error('nothing to use at ' + [x, y, z]);
      if (hold || best.hold > 0) { if (best.onHoldStart) best.onHoldStart(); const n = Math.min(hold || best.hold, 30); for (let t = 0; t < n; t += 1 / 30) { if (best.onHold) best.onHold(t / n, 1 / 30); G.game.sim(1 / 30); } if (best.hold > 100) { if (best.onHoldCancel) best.onHoldCancel(); } else best.use(); } else best.use();
      void zone;
    };
    window.go = (L, x, z, yaw = 0) => { G.world.special = null; G.player.forced = null; G.game.tp(x, L * 4, z, yaw); G.game.sim(0.2); };
    window.door = (L, name) => G.world.floors.get(L).doors.find((d) => d.name === name);
    window.openDoor = (d, side = 1) => { const p = d.mid, a = d.axis === 'x'; G.game.tp(p.x + (a ? 0 : side * 0.9), d.y, p.z + (a ? side * 0.9 : 0), 0); G.game.sim(0.1); d.interactable.use(); G.game.sim(1.2); };
    window.state = () => { const s = JSON.parse(JSON.stringify(G.Save.now())); return s; };
  });
};
// what a step does, and something that must be true after it
const S = [
  ['walk in, the building shuts', () => { G.game.settings.partner = true; G.partner.enable(true); go(0, 40, 8.5, 1.57); G.partner.place(41, 0, 9.5, 0); G.game.sim(9); }, () => G.flag('sealed') && G.world.floors.get(0).shutterDoor.k === 1],
  ['take the generator key', () => { const it = G.interact.items.find((q) => q.keyId === 'genkey'); go(0, it.pos.x, it.pos.z + 0.5); it.use(); G.game.sim(1); }, () => G.has('genkey')],
  ['open the hatch on B1', () => { go(-1, 45.4, 15.5, -1.57); useAt(46.12, -3.97, 15.5); G.game.sim(2); }, () => G.flag('hatchOpen')],
  ['open the fuel valve', () => { go(-2, 41.5, 15.8); useAt(40.75, -6.75, 16.62); G.game.sim(14); }, () => G.flag('fuelValve')],
  ['unlock the generator room', () => { openDoor(door(-2, 'gen')); }, () => !G.has('genkey') && door(-2, 'gen').isOpen && !door(-2, 'gen').lock],
  ['prime the pump three times', () => { go(-2, 31.4, 5.6); for (let i = 0; i < 3; i++) { useAt(32.1, -6.85, 4.9, { pred: (q) => !q.hold }); G.game.sim(1.2); } }, () => !G.flag('power')],
  ['prime twice more, and start it', () => { go(-2, 31.4, 5.6); for (let i = 0; i < 2; i++) { useAt(32.1, -6.85, 4.9, { pred: (q) => !q.hold }); G.game.sim(1.2); } useAt(32.1, -6.83, 5.17, { pred: (q) => q.hold > 3 && q.hold < 4 }); G.game.sim(4); }, () => G.flag('power')],
  ['ride the lift to 4', () => { const e = G.world.elev; go(0, 24.5, 13); e.level = 0; e.y = 0; e.openDoors(); G.game.sim(3); G.game.tp(24.5, 0, 15.5, 0); G.game.sim(0.2); e.press(e.buttons.find((q) => q.L === 3)); G.game.sim(4); }, () => G.world.elev.moving || G.world.elev.level === 3],
  ['up into the ceiling on 4', () => { go(3, 3.3, 24.3, 0); useAt(3.42, 13.12, 25.62); G.game.sim(4); useAt(3.3, 14.8, 15.3, { r: 0.8 }); G.game.sim(2); }, () => G.player.zone.kind === 'plenum'],
  ['drop into the office, take the blue card and the extinguisher', () => { useAt(3.3, 14.7, 15.3, { r: 0.6 }); G.game.sim(4); for (const id of ['card2', 'extinguisher']) { const it = G.interact.items.find((q) => q.keyId === id); if (!it) throw new Error('no ' + id); go(3, it.pos.x + 0.4, it.pos.z); it.use(); G.game.sim(1); } }, () => G.has('card2') && G.has('extinguisher') && !G.world.special],
  ['break a window on 4', () => { const [k, q] = [...G.world.floors.get(3).panes].find(([, a]) => !a.broken); window.K = k; go(3, q.cx + 0.5, q.cz + 1.4); useAt(q.cx + 0.5, 13.35, q.cz + 0.5, { r: 0.5 }); G.game.sim(2); }, () => [...G.world.floors.get(3).panes.values()].some((a) => a.broken)],
  ['roll the shelves on 8 and take the badge', () => { const f = G.world.floors.get(7), wheels = () => G.interact.items.filter((q) => q.level === 7 && q.radius === 0.24 && typeof q.pos === 'function'); go(7, 12, 11); wheels()[6].use(); G.game.sim(3); const it = G.interact.items.find((q) => q.keyId === 'badge3'), box = G.interact.items.find((q) => { const c = typeof q.pos === 'function' ? q.pos() : q.pos; return q.level === 7 && Math.abs(c.z - 5.6) < 0.02 && c.x > 9; }); box.use(); G.game.sim(2); G.ui.closeNote(); it.use(); G.game.sim(1); void f; }, () => G.has('badge3')],
  ['take the crowbar on 11, and force a stair door', () => { const it = G.interact.items.find((q) => q.itemName === 'Crowbar'); go(10, 14.6, 22.6); it.use(); G.game.sim(2); const d = G.world.stairs[0].door(10); G.game.tp(17.4, 40, 20.5, -1.57); G.game.sim(0.2); useAt(d.mid.x, 41, d.mid.z, { hold: 2.7 }); G.game.sim(2); }, () => G.has('crowbar') && !G.world.stairs[0].door(10).lock],
  ['break into a room on 11 and read the password', () => { const it = G.interact.items.find((q) => q.level === 10 && q.radius === 0.48 && q.enabled && q.enabled()); go(10, it.pos.x, it.pos.z + 0.9); useAt(it.pos.x, it.pos.y, it.pos.z, { r: 0.3, hold: 1.7 }); G.game.sim(1); G.secrets.cred = true; }, () => true],
  ['pull both plugs on 15', () => { go(14, 20, 10); for (const q of G.interact.items.filter((i) => i.level === 14 && i.radius === 0.16 && i.reach === 1.7)) q.use(); G.game.sim(6); }, () => G.world.floors.get(14).acx.state === 'off'],
  ['plug it back in after the wait', () => { go(14, 20, 10); G.game.sim(6); for (const q of G.interact.items.filter((i) => i.level === 14 && i.radius === 0.16 && i.reach === 1.7)) q.use(); G.game.sim(6); }, () => G.flag('maint') && G.world.floors.get(14).acx.state === 'maint'],
  ['release the door on 19', () => { go(18, 44.8, 11.2); useAt(44.5, 72.64, 10.25, { r: 0.6 }); G.game.sim(9); }, () => door(18, 'haverly').isOpen],
  ['the drawer, the green key, the console', () => { go(18, 41.5, 3.6); useAt(41.5, 72.6, 2.2, { r: 0.8 }); G.game.sim(1); G.interact.items.find((q) => q.keyId === 'bmukey').use(); G.game.sim(1); useAt(42.35, 73.03, 2.5, { r: 0.3 }); G.game.sim(4); useAt(42.35, 73.03, 2.5, { r: 0.3 }); G.game.sim(0.5); }, () => G.has('bmukey')],
  ['out on the roof: turn the key, half way through the swing', () => { const d = G.world.stairs[0].door(20); if (d.lock) { d.lock = null; d.setAngle(d.maxPos); } go(20, 37, 3); useAt(38.1, 81.1, 3.12, { r: 0.3 }); G.game.sim(2); useAt(38.08, 81.05, 3.33, { r: 0.3, hold: 4 }); G.game.sim(0.5); }, () => G.roofST.on && !G.roofST.deployed && G.roofST.s > 3],
  ['the rest of the swing, the gate, step on', () => { go(20, 37, 3); useAt(38.08, 81.05, 3.33, { r: 0.3, hold: 6 }); useAt(40, 80.95, 0.69, { r: 0.7 }); G.game.sim(2); go(20, 39.5, 1.2); useAt(39.5, 80.7, -0.25, { r: 0.4 }); G.game.sim(3.5); }, () => G.player.zone.kind === 'gondola'],
  ['half way down', () => { G.roofST.dir = -1; G.game.sim(16); G.roofST.dir = 0; G.game.sim(0.5); }, () => G.player.pos.y < 60 && G.player.pos.y > 10],
  ['to the bottom', () => { G.roofST.dir = -1; G.game.sim(45); }, () => G.roofST.landed],
  ['step off', () => { const p = G.player.pos; useAt(p.x, 1.6, p.z + 0.7, { r: 3, pred: (q) => q.radius === 0.55 }); G.game.sim(3); }, () => G.roofST.steppedOff && G.player.pos.y < 0.2],
];
const src = (f) => `(() => { const G = __G; return (${f})(); })()`;
await load();
if (FROM) { await page.evaluate((s) => localStorage.setItem('headcount.run', s), fs.readFileSync(KEEP, 'utf8')); await load(); await page.evaluate(() => document.getElementById('contBtn').click()); }
else await page.evaluate(() => document.getElementById('startBtn').click());
const strip = (s) => { const o = JSON.parse(JSON.stringify(s)); for (const k of ['at', 't', 'playT', 'mo', 'dir', 'build', 'light', 'held']) delete o[k]; const p = o.p; o.p = { sp: p.sp, forced: p.forced }; if (o.lift) delete o.lift.open; if (o.pa) o.pa = { dead: o.pa.dead, locked: o.pa.locked.length, marks: o.pa.marks.length, ev: o.pa.ev.length }; if (o.parts['b2.gen']) o.parts['b2.gen'].fuel = Math.round(o.parts['b2.gen'].fuel); if (o.parts['f15.acx']) { o.parts['f15.acx'].offT = 0; o.parts['f15.acx'].bootT = 0; } if (o.parts.roof) { o.parts.roof.s = Math.round(o.parts.roof.s); o.parts.roof.py = Math.round(o.parts.roof.py); } return o; };
const diff = (a, b2, at = '') => { if (JSON.stringify(a) === JSON.stringify(b2)) return []; if (a && b2 && typeof a === 'object' && typeof b2 === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b2)])].flatMap((k) => diff(a[k], b2[k], at + '.' + k)); return [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b2)}`]; };
let size = 0;
if (process.env.OLD) {
  for (let i = FROM; i < S.length && i <= TO; i++) {
    const f = `${process.env.OLD}/${i}.json`; if (!fs.existsSync(f)) { must(false, 'no save for step ' + i); continue; }
    const raw = fs.readFileSync(f, 'utf8'), was = JSON.parse(raw), b0 = bad;
    await page.evaluate((s) => { __G.saves = false; localStorage.setItem('headcount.run', s); }, raw); await load();
    const B = await page.evaluate(() => {
      const G = __G, el = document.getElementById('contBtn'), off = el.classList.contains('off'), line = document.getElementById('contInfo').textContent, note = document.getElementById('saveNote').classList.contains('show'); el.click();
      const now = state(), p = G.player, mo = G.monster, first = p.pos.toArray(), dm = mo.active && mo.level === Math.round(p.pos.y / 4) ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) : null; G.game.sim(1.5); const later = p.pos.toArray(); G.game.sim(20);
      return { off, line, note, now, first, later, dm, st: G.state, zone: p.zone && p.zone.kind, clyde: G.partner.enabled && [G.partner.level, G.partner.mode] };
    });
    must(!B.off && !B.note, 'it loads'); must(B.st === 'play', 'in play after 20 s: ' + B.st);
    const A = [was.p.x, was.p.y, was.p.z], moved = Math.hypot(...A.map((v, k) => v - B.first[k])), drift = Math.hypot(...B.first.map((v, k) => v - B.later[k]));
    must(moved < 0.6 || was.p.sp === 'gondola' && moved < 1 || was.lift && was.lift.in, `the same place (${moved.toFixed(2)} m off)`); must(drift < 0.4 || B.zone === 'gondola', `stays put (${drift.toFixed(2)} m)`);
    if (B.dm !== null && B.zone !== 'gondola' && B.zone !== 'outside') must(B.dm > 12, `it isn't on top of you (${B.dm.toFixed(1)} m)`);
    const d = diff(strip(was), strip(B.now)); must(!d.length, 'the same: ' + d.slice(0, 8).join('; '));
    must(await page.evaluate(src(S[i][2])) || /half way|lift|swing|plugs|to the bottom/.test(S[i][0]), S[i][0] + ': still so');
    console.log(`${bad > b0 ? '' : 'ok '}old save ${i} (build ${was.build}) after "${S[i][0]}" | "${B.line}" | ${B.zone}, Clyde ${JSON.stringify(B.clyde)}`);
  }
  console.log(bad ? `FAILED ${bad}` : 'PASS'); await b.close(); process.exit(bad ? 1 : 0);
}
for (let i = FROM; i < S.length && i <= TO; i++) {
  const [what, act, after] = S[i], t0 = Date.now();
  try { await page.evaluate(src(act)); } catch (e) { must(false, `${what}: ${e.message.split('\n')[0]}`); break; }
  must(await page.evaluate(src(after)), what + ': it worked');
  // away, and gone
  const A = await page.evaluate(() => { const ok = __G.state; window.dispatchEvent(new Event('pagehide')); const raw = localStorage.getItem('headcount.run'); return { ok, raw, pos: __G.player.pos.toArray(), now: state() }; });
  if (!must(!!A.raw, 'saved')) break;
  size = Math.max(size, A.raw.length); fs.writeFileSync(KEEP, A.raw); if (process.env.KEEP_ALL) fs.writeFileSync(`${process.env.KEEP_ALL}/${i}.json`, A.raw);
  await load();
  const B = await page.evaluate(() => {
    const G = __G, off = document.getElementById('contBtn').classList.contains('off'), line = document.getElementById('contInfo').textContent; document.getElementById('contBtn').click();
    const now = state(), p = G.player, mo = G.monster, first = p.pos.toArray(), dm = mo.active && mo.level === Math.round(p.pos.y / 4) ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) : null;
    G.game.sim(1.5); return { off, line, now, pos: first, later: p.pos.toArray(), dm, st: G.state, zone: p.zone && p.zone.kind, moL: mo.level, plan: mo.brain.plan, clyde: G.partner.enabled && [G.partner.level, G.partner.mode, +Math.hypot(G.partner.pos.x - p.pos.x, G.partner.pos.z - p.pos.z).toFixed(1)] };
  });
  must(!B.off, 'Continue can be pressed'); must(B.st === 'play', 'in play');
  const moved = Math.hypot(...A.pos.map((v, k) => v - B.pos[k])), drift = Math.hypot(...B.pos.map((v, k) => v - B.later[k]));
  must(moved < 0.6 || A.now.p.sp === 'gondola' && moved < 1 || A.now.lift && A.now.lift.in, `back in the same place (${moved.toFixed(2)} m off)`); must(drift < 0.4 || B.zone === 'gondola', `stays put (${drift.toFixed(2)} m)`);
  if (B.dm !== null && B.zone !== 'gondola' && B.zone !== 'outside') must(B.dm > 12, `it isn't on top of you (${B.dm && B.dm.toFixed(1)} m)`);
  const d = diff(strip(A.now), strip(B.now)); must(!d.length, 'the same: ' + d.slice(0, 8).join('; '));
  must(await page.evaluate(src(after)) || /half way|lift|swing|plugs/.test(what), what + ': still so after loading');
  console.log(`${bad ? '' : 'ok '}${i} ${what} | "${B.line}" | ${(A.raw.length / 1024).toFixed(1)} KB, ${B.zone}, it: ${B.plan} on ${B.moL}, Clyde ${JSON.stringify(B.clyde)} | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
if (TO >= S.length - 1) { const r = await page.evaluate(() => { const G = __G; G.game.sim(50); return [G.state, localStorage.getItem('headcount.run')]; }); must(r[0] === 'end', 'the ending comes: ' + r[0]); must(!r[1], 'and the run is cleared'); }
console.log(bad ? `FAILED ${bad}` : 'PASS', '(largest save ' + (size / 1024).toFixed(1) + ' KB)');
await b.close(); process.exit(bad ? 1 : 0);
