// The elevator's recall switch in the lobby's security room: it turns with or without power and stays where it's put, does nothing at all
// without, and counts when the power comes. Either order, closing the game or being caught in between, and runs saved before the
// knob was kept. usage: npm run dev && CHROME_PATH=... node tools/recall.mjs      (about a minute)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = 'file://' + process.cwd() + '/index.html?debug&save';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const must = (ok, s, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}${ok || v === undefined ? '' : ' ' + JSON.stringify(v)}`); };
const page = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage(); page.on('pageerror', (e) => must(false, 'page error: ' + e.message));
await page.addInitScript(() => { for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
const load = async (raw) => {
  await page.goto(FILE.replace(/index.html.*/, 'manifest.webmanifest')); await page.evaluate((s) => { s ? localStorage.setItem('headcount.run', s) : localStorage.removeItem('headcount.run'); }, raw);
  await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 170000 });
  await page.evaluate((cont) => { window.requestAnimationFrame = () => 0; const G = __G; G.renderer.render = () => {}; G.director.update = () => {}; G.director.canHunt = () => false;
    document.getElementById(cont ? 'contBtn' : 'startBtn').click(); while (G.game.holdT > 0) G.game.sim(1 / 30); G.game.sim(0.3); G.monster.active = false;
    window.played = []; const pl = G.audio.play.bind(G.audio); G.audio.play = (n, o) => { played.push(n); return pl(n, o); };
    window.it = G.interact.items.find((q) => q.verb === 'Turn'); window.knob = it.hlObj[1]; window.e = G.world.elev;
    window.sw = () => { G.game.tp(9.2, 0, 16.2, -Math.PI / 2); G.game.sim(0.1); played.length = 0; it.use(); G.game.sim(1); return look(); };
    window.look = () => ({ a: +knob.rotation.x.toFixed(2), can: it.enabled(), reset: !!G.flag('liftReset'), power: !!G.flag('power'), up: e.allowed(G.tower.PEOPLE), played: [...played], said: (document.querySelector('#youtalk span') || {}).textContent || '', task: (G.flag('obj.gen') ? 'gen done ' : '') + (G.flag('obj.lift') ? 'lift done' : ''), lit: G.world.floors.get(0).group.children.filter((m) => m.material && m.material.emissiveIntensity > 0 && Math.abs(m.position.z - 16.2) < 0.15 && Math.abs(m.position.x - 10.3) < 0.1).length }); }, !!raw);
};
const save = () => page.evaluate(() => { localStorage.removeItem('headcount.run'); window.dispatchEvent(new Event('pagehide')); return localStorage.getItem('headcount.run'); });
const ev = (f, a) => page.evaluate(f, a), HOLD = -0.75, RUN = 0.75;
// ride up, from a press of the button in the car
const ride = () => ev(() => { const G = __G; G.game.tp(24.5, 0, 12.4, Math.PI); e.call(0, e.landing.get(0)); G.game.sim(4); G.game.tp(24.5, 0, 15.5, 0); G.game.sim(0.3); e.press(e.buttons.find((q) => q.L === G.tower.PEOPLE)); for (let t = 0; t < 40 && !(e.level === G.tower.PEOPLE && e.state === 'open'); t += 1 / 30) G.game.sim(1 / 30); G.game.tp(24.5, G.tower.PEOPLE * 4, 12, Math.PI); G.game.sim(5); return look(); });
const power = () => ev(() => { const G = __G; G.game.tp(30.9, G.tower.BASEMENT * 4, 5.3, 0); G.game.sim(0.3); G.setFlag('sealed'); G.game.sim(6); played.length = 0; G.game.powerOn(); const s = new Set(); for (let t = 0; t < 14; t += 0.25) { G.game.sim(0.25); s.add((document.querySelector('#youtalk span') || {}).textContent); } return { ...look(), all: [...s], level: e.level, open: e.state }; });
let r;
console.log('the switch first:'); await load(null);
r = await ev(() => look()); must(r.a === HOLD && r.can && !r.lit, 'starts at HOLD, nothing lit', r);
r = await ev(() => sw()); must(r.a === RUN && r.can && !r.reset && !r.up && !r.lit, 'turns all the way to RUN and stays, still dead', r); must(r.played.includes('clack') && !r.played.some((n) => /beep|ding|buzz|deny|hum/.test(n)), 'a click, no beep, nothing from the elevator', r.played); must(/no power/.test(r.said), 'says what\'s wrong: ' + r.said);
r = await ev(() => sw()); must(r.a === HOLD && r.can && !r.reset, 'and back to HOLD', r);
r = await ev(() => { __G.game.tp(9.2, 0, 16.2, -Math.PI / 2); it.use(); __G.game.sim(0.05); it.use(); __G.game.sim(0.05); it.use(); __G.game.sim(1); return look(); }); must(r.a === RUN, 'three quick turns end at RUN', r);
const s1 = await save(); await load(s1);
r = await ev(() => look()); must(r.a === RUN && !r.reset && !r.power && r.can && !r.lit, 'the game closed and opened: still at RUN, still dead', r);
r = await ev(() => { const G = __G, d = G.deaths; G.game.respawn(); G.game.sim(4); return { ...look(), st: G.state }; }); must(r.a === RUN && !r.reset && r.st === 'play', 'caught: still at RUN', r);
r = await power(); must(r.power && r.reset && r.up && r.open === 'idle', 'the power comes on: the elevator isn\'t held', r); must(!r.all.some((t) => /elevator works/.test(t)), 'and nothing\'s said about an elevator from the generator', r.all); must(r.lit === 2 && r.a === RUN && /gen done/.test(r.task) && !/lift done/.test(r.task), 'two lamps lit, the next task up', r);
const s2 = await save(); await load(s2);
r = await ev(() => look()); must(r.a === RUN && r.up && r.reset && r.lit === 2, 'closed and opened again: the same', r);
r = await ride(); must(/lift done/.test(r.task), 'and up it goes, task done', r);
console.log('the power first:'); await load(null);
r = await power(); must(r.power && !r.reset && !r.up && r.open === 'open' && r.level === 0, 'held in the lobby, doors open', r); must(r.a === HOLD && r.can && r.lit === 2, 'POWER and HOLD lit', r);
const s3 = await save(); await load(s3);
r = await ev(() => look()); must(r.a === HOLD && r.can && !r.up && r.lit === 2, 'closed and opened: the same', r);
r = await ev(() => { const r = sw(), s = new Set(); for (let t = 0; t < 8; t += 0.25) { __G.game.sim(0.25); s.add((document.querySelector('#youtalk span') || {}).textContent); } return { ...r, all: [...s] }; }); must(r.a === RUN && r.reset && r.up && !r.can && r.lit === 2, 'turned: set going', r); must(r.played.includes('beep') && r.played.includes('ding'), 'it beeps, the elevator answers', r.played); must(r.all.some((t) => /elevator works/.test(t)), 'and you say so', r.all);
r = await ride(); must(/lift done/.test(r.task), 'up it goes, task done', r);
console.log('turned to RUN and back, then the power:'); await load(null);
await ev(() => { sw(); sw(); }); r = await power(); must(r.a === HOLD && !r.reset && !r.up && r.can && r.level === 0, 'held, and can be set going', r); r = await ev(() => sw()); must(r.up && r.a === RUN, 'set going', r);
console.log('runs from before the knob was kept:');
for (const [what, s, want] of [['power, released', s2, [RUN, true, false]], ['power, still held', s3, [HOLD, false, true]], ['no power', s1, [HOLD, false, true]]]) { const q = JSON.parse(s); delete q.parts['lobby.recall']; await load(JSON.stringify(q)); r = await ev(() => look()); must(r.a === want[0] && r.up === want[1] && r.can === want[2], what, r); }
await b.close(); console.log(bad ? 'FAILED ' + bad : 'PASS'); process.exit(bad ? 1 : 0);
