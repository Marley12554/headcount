// What Clyde has said is kept: starts a run with him along, for real, lets him answer your first words, closes the game, and
// carries on: nothing he's said comes round again, and a save from before he talked (without that piece) loads without him
// greeting old news. usage: npm run dev && CHROME_PATH=... node tools/clydetalksave.mjs      (about a minute)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = 'file://' + process.cwd() + '/index.html?debug&save';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage(); page.setDefaultTimeout(110000);
let bad = 0; const must = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message)); page.on('console', (m) => { if (/^save/.test(m.text())) must(false, m.text()); });
const load = async () => { await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden')); await page.evaluate(() => { window.requestAnimationFrame = () => 0; const G = __G, pa = G.partner; G.monster.kill = () => {}; window.SAID = []; const u = pa.updateTalk; let l = null; pa.updateTalk = function (d) { u.call(this, d); if (this.cur && this.cur !== l) { l = this.cur; SAID.push(l.text); } }; window.run = (s) => { for (let i = 0; i < s * 30; i++) { G.input.keys = {}; G.game.sim(1 / 30); } return SAID.slice(); }; }); };
const used = () => page.evaluate(() => [...__G.clydeTalk.S.used]), store = () => page.evaluate(() => JSON.parse(localStorage.getItem('headcount.run')));
await load(); await page.evaluate(() => { __G.game.settings.partner = true; document.getElementById('startBtn').click(); }); await page.waitForTimeout(2600);
const s1 = await page.evaluate(() => run(14)); must(s1.includes('And we don\'t split up. Right?'), 'he answers your first words: ' + s1.join(' / '));
await page.evaluate(() => { const G = __G; G.game.tp(24, 0, 6, 0); G.partner.place(25.2, 0, 6, 0); G.setFlag('sealed'); G.setFlag('power'); run(25); window.dispatchEvent(new Event('pagehide')); });
const u1 = await used(), sv = await store(); must(sv && sv.parts['clyde.talk'] && sv.parts['clyde.talk'].used.length === u1.length && u1.includes('lights'), `in the save: ${u1.join(', ')}`);
await load(); await page.evaluate(() => document.getElementById('contBtn').click()); await page.waitForTimeout(500); const u2 = await used(), s2 = await page.evaluate(() => run(20)); must(u1.every((k) => u2.includes(k)), 'back after Continue'); must(!s2.includes('Oh, thank god. Lights.'), 'nothing said twice: ' + s2.join(' / '));
// a save from before this (the piece isn't in it), the power already on
await page.evaluate(() => { const q = JSON.parse(localStorage.getItem('headcount.run')); delete q.parts['clyde.talk']; window.onpagehide = null; window.OLD = JSON.stringify(q); }); const old = await page.evaluate(() => OLD);
await page.addInitScript((o) => { if (!sessionStorage.getItem('put')) { sessionStorage.setItem('put', 1); localStorage.setItem('headcount.run', o); } }, old);
await load(); const t = await page.evaluate(() => JSON.parse(localStorage.getItem('headcount.run')).parts['clyde.talk']); await page.evaluate(() => document.getElementById('contBtn').click()); await page.waitForTimeout(500);
const s3 = await page.evaluate(() => run(25)), st = await page.evaluate(() => [__G.flag('power'), __G.state]); must(t === undefined && st[0] && st[1] === 'play' && !s3.includes('Oh, thank god. Lights.'), `an older save goes on, and the lights are no news: ${s3.join(' / ')}`);
console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([b.close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
