// "Return to menu": it keeps the run and goes to the title, the sound stops, the theme comes in, and Continue goes on from the
// same place, three times over; with it after you, at a job, half way through a door or a catch, and with no room to save.
// usage: npm run dev && CHROME_PATH=... node tools/tomenu.mjs [a save from an older build, as json]
import { createRequire } from 'module'; import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = 'file://' + process.cwd() + '/index.html?debug&save&tap', OLD = process.argv[2] && fs.readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true }), page = await ctx.newPage(); page.setDefaultTimeout(110000);
await page.addInitScript(() => { for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
let bad = 0; const must = (ok, what, v) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (v === undefined ? '' : ' ' + JSON.stringify(v))); if (!ok) bad++; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message));
const at = (f, a) => page.evaluate(f, a), ready = async () => { await page.waitForFunction(() => window.__G && !window.__old && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 110000 }); await at(() => { window.requestAnimationFrame = ((r) => (f) => (window.hold ? 0 : r(f)))(window.requestAnimationFrame.bind(window)); }); };
const title = async () => { await page.tap('#tapOn'); await page.waitForTimeout(1900); };
const where = () => at(() => { const G = __G, p = G.player, m = G.monster; return { p: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)), m: m.active ? [m.pos.x, m.pos.y, m.pos.z].map((v) => +v.toFixed(2)) : null, plan: m.brain.plan, inv: G.invOrder.length, flags: Object.keys(G.flags).filter((k) => G.flags[k]).length, deaths: G.deaths, st: G.state, hold: +(G.game.holdT || 0).toFixed(1) }; });
const pause = () => at(() => { const g = __G.game; g.wantPause = true; g.pause(); });
// out by the button and back to the title; what was playing has to have gone
const out = async (what) => {
  await pause(); await at(() => { window.__old = true; });
  const box = await page.locator('#menuBtn').boundingBox(); if (what === 'first') must(box && box.height >= 34 && box.width > 120, 'the button is a good size for a thumb', box && [Math.round(box.width), Math.round(box.height)]);
  await page.tap('#menuBtn'); await ready();
  const t = await at(() => ({ st: __G.state, tap: !document.getElementById('tapOn').classList.contains('hidden'), run: !!localStorage.getItem('headcount.run'), m: !!__G.monster.active && __G.monster.spawned && !!__G.game.started }));
  must(t.st === 'title' && t.tap && !t.m, `${what}: at the title, the building still`, t); return t;
};
const back = async () => { await title(); const s = await at(() => ({ off: document.getElementById('contBtn').classList.contains('off'), theme: !!(__G.audio.ok && __G.audio.ctx.state === 'running'), info: document.getElementById('contInfo').textContent })); await at(() => { window.hold = true; }); await page.tap('#contBtn'); return s; };
const near = (a, c, d = 0.15) => !a && !c || a && c && Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < d;
await page.goto(FILE); await ready(); await title();
await page.tap('#titleSettings'); must(!(await page.isVisible('#menuBtn')) && await page.isVisible('#resumeBtn'), 'settings opened from the title: no such button'); await page.tap('#resumeBtn');
if (OLD) { await at((s) => localStorage.setItem('headcount.run', s), OLD); await page.reload(); await ready(); await title(); await at(() => { window.hold = true; }); await page.tap('#contBtn'); const w = await where(), o = JSON.parse(OLD); must(w.st === 'play' && near(w.p, [o.p.x, o.p.y, o.p.z]) && w.inv >= o.inv.length, 'a run from an older build goes on where it was', w); }
else { await at(() => { window.hold = true; }); await page.tap('#startBtn'); await at(() => { const G = __G; for (const f of ['sealed', 'obj.in', 'say.shut']) G.setFlag(f); G.give('crowbar', 'Crowbar', ''); G.game.tp(21.5, -4, 29.5, 1.57); }); }
await at(() => { __G.game.holdT = 0; __G.game.sim(1); });
for (const n of process.argv[3] ? ['first'] : ['first', 'second', 'third']) {
  const a = await where(); await out(n); const s = await back(), c = await where();
  must(!s.off && s.theme, `${n}: the theme's on and Continue is lit`, s.info); must(near(a.p, c.p) && near(a.m, c.m) && a.inv === c.inv && a.flags === c.flags && c.hold > 2, `${n}: Continue, with its countdown, right where it was`, [a, c]);
  if (n === 'second') await at(() => { __G.game.sim(1.2); }); // (out again in the middle of the countdown)
  else await at(() => { __G.game.holdT = 0; __G.input.keys.KeyW = true; __G.game.sim(0.7); __G.input.keys = {}; __G.game.sim(1); });
}
// it's after you
await at(() => { const G = __G; G.game.holdT = 0; G.game.tp(24, 4, 20, 0); G.game.sim(0.5); G.monster.vanish(); G.monster.appear(1, 24, 26, 3.1); const B = G.monster.brain; B.where = 'floor'; B.legs = null; B.believe({ who: 'player', level: 1, x: 24, y: 4, z: 20, r: 0.3, how: 'saw' }); B.setPlan('hunt', 'test', { force: true, phase: 'chase', t0: G.t }); G.game.sim(0.4); });
{ const a = await where(); await out('chased'); await back(); const c = await where(); must(c.plan === 'hunt' && near(a.m, c.m, 0.4) && near(a.p, c.p), 'chased: it is still after you, from where it was', [a, c]); }
// having you
await at(() => { const G = __G; G.game.holdT = 0; G.game.sim(0.1); G.monster.kill(); G.game.sim(0.2); });
{ const a = await where(), n = await at(() => __G.monster.state); await out('caught'); await back(); const c = await where(); must(n === 'kill' && c.p[1] === -4 && c.deaths === a.deaths + 1 && c.inv === a.inv, 'caught: you come round in the safe room, nothing lost', [n, a, c]); }
// a moment that can't be kept: the last one that could be is
await at(() => { const G = __G; G.game.holdT = 0; G.monster.vanish(); G.game.tp(21.5, -4, 29.5, 1.57); G.game.sim(2); G.player.lockMove = true; G.game.sim(0.5); });
{ const a = await where(); await out('busy'); await back(); const c = await where(); must(near(a.p, c.p, 0.5) && a.inv === c.inv && c.flags === a.flags, 'half way through something: the moment before it', [a.p, c.p]); }
// no room
await at(() => { const G = __G; G.game.holdT = 0; G.game.sim(1); Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; }); await pause(); await page.tap('#menuBtn'); await page.waitForTimeout(500);
must(await at(() => __G.state === 'play' && document.getElementById('menuNote').classList.contains('show') && document.getElementById('menuBtn').textContent === 'Leave anyway'), 'no room to save: it stays, and says so');
await page.tap('#resumeBtn'); await pause(); must(await at(() => document.getElementById('menuBtn').textContent === 'Return to menu'), 'and back in play it is as it was');
// nothing done yet: nothing to keep, as ever
await at(() => { localStorage.clear(); }); await page.goto(FILE); await ready(); await title(); await page.tap('#startBtn'); await page.waitForTimeout(500); { const t = await out('a run just begun'); must(!t.run, 'and there is nothing to go back to'); }
console.log(bad ? `FAILED ${bad}` : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
