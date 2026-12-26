// A run saved in another building (an older format, or another stack of floors: see world/tower.js) is cleared when the
// title comes up: Continue is grey, nothing says it couldn't be read, and the settings stay. One from this building goes on.
// usage: npm run dev && CHROME_PATH=... node tools/saveold.mjs      (under a minute)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = 'file://' + process.cwd() + '/index.html?debug&save';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage(); page.setDefaultTimeout(110000);
let bad = 0; const must = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
page.on('pageerror', (e) => must(false, 'page error: ' + e.message));
const load = async () => { await page.goto(FILE); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden')); await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); };
const title = () => page.evaluate(() => ({ grey: document.getElementById('contBtn').classList.contains('off'), note: document.getElementById('saveNote').classList.contains('show'), run: localStorage.getItem('headcount.run'), aside: localStorage.getItem('headcount.run.unread'), keep: localStorage.getItem('test.keep'), others: Object.keys(localStorage).filter((k) => !k.startsWith('headcount.run')).length }));
await load();
// a real run, on the highest floor but one
const run = await page.evaluate(() => { const G = __G; localStorage.setItem('test.keep', 'yes'); document.getElementById('startBtn').click(); const L = G.tower.TOP, n = G.world.floors.get(L).grid.nearestWalkable(24, 10, 8); G.game.powerOn(); G.game.tp((n[0] + 0.5) / 5, L * 4, (n[1] + 0.5) / 5, 0, 0); G.game.sim(2); window.dispatchEvent(new Event('pagehide')); return localStorage.getItem('headcount.run'); });
must(!!run, 'a run in this building is kept'); const S = JSON.parse(run), n0 = (await title()).others;
await load(); let t = await title(); must(!t.grey && !t.note, 'and Continue is lit for it: ' + S.place);
const back = await page.evaluate(() => { document.getElementById('contBtn').click(); const G = __G; G.game.sim(0.3); return { y: G.player.pos.y, st: G.state, power: G.flag('power') }; });
must(back.st === 'play' && back.power && Math.abs(back.y - S.p.y) < 0.1, `and goes on from there (y ${back.y.toFixed(2)})`);
for (const [what, s] of [['the 20-storey building', { ...S, v: 1, stack: undefined }], ['another stack of floors', { ...S, stack: 'b2,b1,lobby,claims,roof' }]]) {
  await page.evaluate((v) => { __G.saves = false; localStorage.setItem('headcount.run', v); }, JSON.stringify(s)); await load(); t = await title();
  must(t.grey && !t.run && !t.note && !t.aside, `a run from ${what} is cleared: Continue grey, no message`); must(t.keep === 'yes' && t.others >= n0, 'and nothing else that was kept is lost');
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
