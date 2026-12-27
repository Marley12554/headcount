// The title screen and the saved run, and everything that can go wrong with one: nothing done yet, New game asking first,
// a caught, climbing or chased player, a save that can't be read, a device with no room. usage: node tools/savetitle.mjs [part=1|2] [pics]
// part=1 is up to the chased player, part=2 the rest: side by side they take half as long
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = 'file://' + process.cwd() + '/index.html?debug&save', ARGS = process.argv.slice(2), PART = +(ARGS.find((a) => /^part=/.test(a)) || '').slice(5) || 0, PICS = ARGS.find((a) => !/^part=/.test(a));
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 874, height: 402 } }), page = await ctx.newPage(); page.setDefaultTimeout(110000);
let bad = 0; const must = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message));
const load = async () => { await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 }); await page.evaluate(() => { window.raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; }); };
const T = () => page.evaluate(() => { const g = (id) => document.getElementById(id), shown = (e) => !!e && getComputedStyle(e).display !== 'none' && !e.closest('.hidden'); return { off: g('contBtn').classList.contains('off'), info: shown(g('contInfo')) && g('contInfo').textContent, ask: shown(g('newAsk')), note: shown(g('saveNote')) && g('saveNote').textContent, st: __G.state, run: localStorage.getItem('headcount.run') }; });
const click = (id) => page.evaluate((i) => document.getElementById(i).click(), id);
const set = (v) => page.evaluate((s) => (s === null ? localStorage.removeItem('headcount.run') : localStorage.setItem('headcount.run', s)), v);
const hide = () => page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
await load(); let t = await T();
must(t.off && !t.info && !t.note, 'nothing saved: Continue is grey');
await click('contBtn'); t = await T(); must(t.st === 'title', 'and does nothing when pressed');
await click('startBtn'); t = await T(); must(t.st === 'play' && !t.ask, 'New game starts straight away');
await page.evaluate(() => __G.game.sim(9)); await hide(); must(!(await T()).run, 'a run with nothing done in it is not kept');
const at = (js) => page.evaluate(js);
await at(() => { const G = __G; G.game.tp(40, 0, 8.5, 1.57); G.game.sim(9); G.game.powerOn(); }); await hide(); const good = (await T()).run; must(!!good, 'inside the building, it is');
if (PART !== 2) {
// caught: gone in the middle of it
await at(() => { const G = __G, p = G.player; G.game.tp(24, 4, 20, 0); G.game.sim(1); G.monster.appear(1, 24, 18, 0); G.monster.setState('kill'); window.kst = G.monster.state; G.game.sim(0.2); });
const dying = await at(() => __G.monster.state); await hide(); const dead = (await T()).run, D = dead && JSON.parse(dead); console.log('   while', dying, D && [D.place, D.p.x, D.p.z, D.deaths]);
must(D && D.place === 'B1', 'closed while being caught: kept as if you had come round in the safe room');
await load(); t = await T(); must(!t.off && /B1/.test(t.info), 'after a reload Continue is lit: ' + t.info);
await click('startBtn'); t = await T(); must(t.ask && t.st === 'title', 'New game asks first'); if (PICS) await page.screenshot({ path: PICS + '-ask.png' });
await click('newNo'); t = await T(); must(!t.ask && !!t.run && t.st === 'title', 'Keep my run keeps it');
await click('contBtn'); t = await T(); const q = await at(() => ({ x: __G.player.pos.x, z: __G.player.pos.z, d: __G.deaths, st: __G.monster.state })); must(t.st === 'play' && Math.hypot(q.x - D.p.x, q.z - D.p.z) < 1, 'and Continue goes on from the safe room ' + JSON.stringify(q));
await at(() => { __G.game.sim(30); });
// chased, on a floor: come back to it having lost you
await at(() => { const G = __G; G.game.settings.godmode = 1; G.game.tp(24, 4, 20, 0); G.game.sim(0.5); G.monster.vanish(); G.monster.appear(1, 24, 24, 3.1); const B = G.monster.brain; B.where = 'floor'; B.legs = null; B.believe({ who: 'player', where: 'floor', level: 1, x: 24, y: 4, z: 20, kind: 'seen', vx: 0, vz: 0 }); B.lastSee = G.t; B.hunt('player', 'test'); });
const hot = await at(() => { const m = __G.Save.now().mo; return m; }); console.log('   chased:', hot.plan, hot.L, hot.x, hot.z); await hide(); const chased = (await T()).run;
await load(); await click('contBtn');
const c = await at(() => { const G = __G, r = []; for (let i = 0; i < 20; i++) { G.game.sim(1); const m = G.monster, p = G.player; r.push(m.active && Math.abs(m.pos.y - p.pos.y) < 2 ? +Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z).toFixed(1) : 99); } return { r, st: G.state, m: G.monster.state, plan: G.monster.brain.plan, L: G.monster.level }; });
must(c.st === 'play' && Math.abs(c.r[0] - Math.hypot(hot.x - 24, hot.z - 20)) < 0.6, `closed while chased: it goes on from where it was, ${Math.hypot(hot.x - 24, hot.z - 20).toFixed(1)} m off ` + JSON.stringify(c)); void chased;
}
if (PART !== 1) {
// can't be read
for (const [what, v, note] of [['half a file', good.slice(0, 200), true], ['from a later version', JSON.stringify({ ...JSON.parse(good), v: 99 }), true], ['not a run at all', '"hello"', true], ['numbers gone missing', JSON.stringify({ ...JSON.parse(good), p: null, doors: null }), true]]) {
  await load(); await set(v); await load(); let u = await T();
  if (!u.off) { await click('contBtn'); await page.waitForTimeout(1500); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 }); u = await T(); }
  must(u.st === 'title' && u.off && !!u.note === note, `${what}: the title says so, Continue is grey ("${u.note}")`); if (PICS && what === 'half a file') await page.screenshot({ path: PICS + '-bad.png' });
}
await click('startBtn'); t = await T(); must(t.st === 'play' && !t.ask, 'and a new game starts');
// no room
const nr = await at(() => { const G = __G; localStorage.clear(); Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; G.game.tp(40, 0, 8.5, 1.57); G.game.sim(12); window.dispatchEvent(new Event('pagehide')); return [G.state, localStorage.getItem('headcount.run')]; });
must(nr[0] === 'play' && !nr[1], 'no room on the device: the game plays on');
// erase
await load(); await set(good); await load(); await click('startBtn'); await click('newYes'); t = await T(); must(t.st === 'play' && !t.run, 'Erase and start: gone, and a fresh game');
}
const ms = await at(() => { const t0 = performance.now(); for (let i = 0; i < 50; i++) __G.Save.now(); return (performance.now() - t0) / 50; }); console.log(`   making a save takes ${ms.toFixed(2)} ms here`);
console.log(bad ? `FAILED ${bad}` : 'PASS'); await b.close(); process.exit(bad ? 1 : 0);
