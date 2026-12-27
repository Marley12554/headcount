// SPOILERS. Closing the game in the middle of each job you do by hand, and carrying on: as you step up to it, with the
// control held, just let go, looking round, just before the end and just after it. The page is thrown away and Continue
// pressed. Then: you're standing free (nothing of the job still up), exactly what was done is still done, and from where
// you stand E takes it up again. In the end it's finished. Real frames, and every press a real key or mouse button.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/workresume.mjs generator|wall|roof    (1 to 3 min each)
import { open } from './harness.mjs';
const JOB = process.argv[2], { page, ev, close } = await open({ w: 800, h: 450, query: 'save' }), K = page.keyboard, M = page.mouse, sleep = (ms) => page.waitForTimeout(ms);
let bad = 0; const must = (ok, l, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${l}${v === undefined ? '' : ' ' + JSON.stringify(v)}`); return ok; };
const lib = (job) => {
  const G = __G, T = G.tower; G.input.lock = () => {}; /* (taking the mouse jolts the view here) */ G.renderer.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); }; G.monster.update = () => {}; G.director.update = () => {}; G.director.onEvent = () => {};
  const gen = () => G.world.floors.get(T.BASEMENT).gen, part = (k) => G.Save.now().parts[k];
  const wall = () => { const s = JSON.stringify(G.Save.now()), m = s.match(/"open":\[([\d,]*)\],"knocked":[^{]*"hurt":(\{[^}]*\})/); return { open: m[1].split(',').includes('2'), h: JSON.parse(m[2])[2] }; };
  // what counts as done: [name, figure, how far off it may be]
  window.J = {
    generator: { done: () => { const g = gen(); return { st: g.st === 4 ? 4 : g.st, p: g.p, fuel: g.fuel, power: !!G.flag('power') }; }, find: (q) => q.verb === 'Start the generator', stand: [30.9, T.BASEMENT * 4, 5.0, -Math.PI / 2], over: () => G.flag('power') },
    wall: { done: () => { const w = wall(); return { d: w.h[0], pulls: w.h[1], open: w.open }; }, find: (q) => q.patch === 2, stand: [14.5, T.PEOPLE * 4, 25.0, Math.PI, -0.1], over: () => wall().open },
    roof: { done: () => ({ s: G.roofST.s, deployed: G.roofST.deployed, on: G.roofST.on }), find: (q) => q.platform, stand: [37.3, T.ROOF_Y, 3.1, -Math.PI / 2, -0.2], over: () => G.roofST.deployed },
  }[job]; void part;
  window.gen_ = gen;
  window.clear = () => ({ atWork: !!G.atWork, anim: !!G.player.camAnim, body: document.body.classList.contains('working'), keys: Object.keys(G.input.keys).filter((k) => G.input.keys[k]).length, mouse: G.input.mouseDown, st: G.state });
};
const ready = async () => { await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 }); await ev(lib, JOB); };
await ready(); await M.move(400, 250); await sleep(100);
await ev((job) => { const G = __G, T = G.tower; document.getElementById('startBtn').click(); G.game.holdT = 0; G.monster.reset(); G.partner.enable(false);
  const f = { generator: ['fuelValve', 'sealed', 'say.fuel', 'say.shut', 'obj.in'], wall: ['sealed', 'power', 'obj.in', 'obj.gen', 'obj.lift', 'say.walled', 'say.bar'], roof: ['power', 'sealed', 'proof', 'obj.in', 'obj.gen', 'obj.lift', 'obj.proof', 'obj.office'] }[job]; for (const k of f) G.setFlag(k);
  if (job === 'generator') { gen_().fuel = 1; } if (job === 'wall') G.give('crowbar', 'Crowbar', ''); if (job === 'roof') G.roofST.on = true; G.game.tp(...J.stand); }, JOB);
await sleep(800);
const up = async () => { await M.up(); for (const k of ['KeyE', 'KeyW', 'Space']) await K.up(k); };
const enter = async () => { await up(); await ev(() => { const it = __G.interact.items.find((q) => J.find(q) && (!q.enabled || q.enabled())), q = it && (typeof it.pos === 'function' ? it.pos() : it.pos); if (q) __G.game.aim(q.x, q.y, q.z); }); /* (looking at it) */ await sleep(200); await K.down('KeyE'); const ok = await page.waitForFunction(() => !!__G.atWork, null, { timeout: 6000, polling: 30 }).then(() => true, () => false); await K.up('KeyE'); must(ok, 'E takes it up from where you stand', ok ? undefined : await ev(() => ({ me: __G.player.pos.toArray(), yaw: __G.player.yaw, target: __G.interact.target && __G.interact.target.verb }))); return ok; };
// away in the middle, and back
const cut = async (when) => {
  console.log(when);
  const was = await ev(() => { window.dispatchEvent(new Event('pagehide')); __G.saves = false; return { d: J.done(), pos: __G.player.pos.toArray(), saved: !!localStorage.getItem('headcount.run'), at: !!__G.atWork }; }); must(was.saved, `it's kept, at ${JSON.stringify(was.d)}`); if (JOB === 'roof' && !/stepping|reading/.test(when)) must(was.d.s > 0.1, 'and something had been done');
  await page.reload(); await up(); await ready();
  const now = await ev(() => { const el = document.getElementById('contBtn'); if (el.classList.contains('off')) return null; el.click(); return { d: J.done(), pos: __G.player.pos.toArray(), clear: clear() }; }); if (!must(!!now, 'Continue can be pressed')) return;
  const c = now.clear; must(!c.atWork && !c.anim && !c.body && !c.keys && !c.mouse && c.st === 'play', 'standing free, nothing held', c);
  const want = { ...was.d }; if (want.st === 2) { want.st = 1; } // (it isn't left running: you crank it again, primed as it was)
  if (want.st === 4 && !want.power) want.st = now.d.st >= 3 ? now.d.st : 3; // (the half second between the breaker and the lights is never what's kept)
  if (want.pulls === 3) want.open = true; // (the last side is off: the way in is there when you come back)
  for (const k in want) must(typeof want[k] === 'number' ? Math.abs(want[k] - now.d[k]) < 0.011 : want[k] === now.d[k], `${k} is as it was`, [was.d[k], now.d[k]]);
  must(Math.hypot(...was.pos.map((v, i) => v - now.pos[i])) < 0.6, 'in the same place');
  await ev(() => { __G.game.holdT = 0; }); await sleep(900); const later = await ev(() => J.done()); for (const k in now.d) if (typeof now.d[k] === 'number') must(Math.abs(later[k] - now.d[k]) < 0.05, `${k} stays put with nobody at it`, [now.d[k], later[k]]);
};
const get = (f) => ev(f), wait = (f, s = 40) => page.waitForFunction(f, null, { timeout: s * 1000, polling: 16 }).then(() => true, () => false);
const press = async (f, s) => { await M.down(); const ok = await wait(f, s); await M.up(); return ok; };
// with the notepad up: after, you're standing free, it's back where it hangs, and E takes the work up again
const openPad = async () => {
  await enter(); await sleep(600); await ev(() => __G.atWork.pad.set(true)); must(await wait(() => __G.atWork && __G.atWork.pad.k > 0.95, 4), 'the notepad is up'); await cut('reading the notepad');
  must(await get(() => !document.body.classList.contains('working') && !__G.input.padUp && !__G.input.workTouch), 'nothing of it left on the screen'); await enter(); await sleep(600); must(await get(() => { const a = __G.atWork; return !!a && !a.pad.up && a.pad.k === 0 && a.pad.group.position.distanceTo(__G.cam.position) > 0.5; }), "  and the notepad's back where it hangs"); await up(); await ev(() => __G.atWork && __G.atWork.leave()); await sleep(200);
};
if (JOB === 'generator') {
  const hand = (v) => ev((v) => { const P = gen_().panel; if (P.open) P.hand = v; }, v), M = { down: () => hand(true), up: () => hand(false) }, press = async (f, s) => { await M.down(); const ok = await wait(f, s); await M.up(); return ok; }; // (harness.mjs, genHand)
  const pump = async (n) => { for (let i = 0; i < n && await get(() => gen_().st === 0); i++) { await M.down(); await sleep(560); await M.up(); await sleep(430); } };
  const run = async (until) => { let on = false; for (let i = 0; i < 4000; i++) { const [hz, st, good] = await get(() => [gen_().hz, gen_().st, gen_().good]); if (st !== 2 || good >= until) break; on = hz < 60; await (on ? M.down() : M.up()); await sleep(12); } await M.up(); };
  await enter(); await sleep(90); await cut('just stepping up to it');
  await openPad();
  await enter(); await sleep(600); await pump(1); await M.down(); await sleep(250); await cut('the lever half way down');
  await enter(); await sleep(600); await pump(1); await cut('two pulls in');
  await enter(); await sleep(600); await pump(9); must(await get(() => gen_().st === 1), 'primed'); await cut('primed, the last pull just done');
  await enter(); await sleep(600); must(await press(() => gen_().st === 2, 30), 'it catches'); await run(3); must(await get(() => gen_().st === 2 && gen_().good > 1), 'and runs, half way to steady', await get(() => gen_().good)); await cut('running, not yet steady');
  must(await get(() => gen_().p === 1 && gen_().fuel > 0.99), 'fuel and pressure are still there: only the cranking is to do again'); await enter(); await sleep(600); must(await press(() => gen_().st === 2, 30), 'it catches again'); await run(9); must(await get(() => gen_().st === 3), 'steady this time'); await sleep(900); await cut('steady, before the breaker');
  await enter(); await sleep(600); await press(() => gen_().st === 4, 5); await cut('the breaker just thrown, before the lights');
  if (!await get(() => J.over())) { await enter(); await sleep(600); if (await get(() => gen_().st === 1)) { await press(() => gen_().st === 2, 30); await run(9); } await press(() => gen_().st === 4, 5); }
} else if (JOB === 'wall') {
  const swing = async (ms = 620) => { await M.down(); await sleep(ms); await M.up(); await sleep(560); }, D = () => get(() => J.done());
  await enter(); await sleep(90); await cut('just stepping up to it');
  await openPad();
  await enter(); await sleep(600); await swing(); await M.down(); await sleep(400); await cut('one hit in, the next drawn back');
  await enter(); await sleep(600); await M.down(); await sleep(620); await M.up(); await wait(() => J.done().d > 0.35, 3); await cut('the moment a hit lands');
  await enter(); await sleep(600); await swing(); await cut('three hits in');
  await enter(); await sleep(600); for (let i = 0; i < 9 && (await D()).d < 1; i++) await swing(); await cut('all of it loose');
  await enter(); await sleep(600); await press(() => J.done().pulls === 1, 5); await sleep(450); await press(() => J.done().pulls === 2, 5); await sleep(450); await M.down(); await sleep(500); await cut('leaning on the last side');
  await enter(); await sleep(600); await press(() => J.done().pulls === 3, 5); await cut('the last side just off');
} else {
  await enter(); await sleep(90); await cut('just stepping up to it');
  await openPad();
  await enter(); await sleep(600); await M.down(); await sleep(700); await cut('on its way up, the lever held');
  await enter(); await sleep(600); await press(() => __G.roofST.s >= 1.5, 6); await sleep(200); await M.down(); await wait(() => __G.roofST.s > 3, 12); await M.up(); await sleep(120); await cut('swinging out, just let go');
  await enter(); await sleep(600); await M.down(); await sleep(500); await M.up(); await cut('stopped a moment');
  await enter(); await sleep(600);
}
if (JOB === 'roof') {
  const go = async (to) => { let on = 0; for (let i = 0; i < 6000; i++) { const [s, w, a, dep, trip] = await get(() => { const R = __G.roofST; return [R.s, R.w, Math.hypot(R.q, R.qv / 2.4), R.deployed, R.trip]; }); if (dep || s >= to) break; const k = trip ? 0 : s < 1.5 ? 1 : s < 6.5 ? (s < 4.5 || w < 0.12 ? 2 : 0) : a < 0.08 || s > 6.6 ? 3 : 0, was = on; on = k; if (k !== was) { await M.up(); if (k) { await sleep(60); await M.down(); } } await sleep(12); } };
  await go(7.6); await cut('nearly down, the lever held'); must(await get(() => !__G.roofST.deployed), 'not down yet'); await enter(); await sleep(600); await go(99); await M.up(); await cut('down, that moment');
}
must(await wait(() => J.over(), 6), 'finished', await get(() => J.done())); await wait(() => !__G.atWork, 15); must(await get(() => !J.over() || !__G.interact.items.some((q) => J.find(q) && q.enabled())), "and there's nothing left to do there"); const c = await get(() => clear()); must(!c.atWork && !c.body, 'standing free', c);
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
