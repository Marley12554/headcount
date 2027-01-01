// The lift in the saved run: closed and opened again beside it, in it stood still, in it half way up with Clyde (and with somebody waiting
// at another floor), from this build and from an older one. usage: node tools/liftsave.mjs [an older build's index.html] [only=new|old]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const NEW = 'file://' + process.cwd() + '/index.html?debug&save', OLD = process.argv[2] ? 'file://' + process.argv[2] + '?debug&save' : null;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const must = (ok, s, v) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}${ok || v === undefined ? '' : ' ' + JSON.stringify(v)}`); };
const tab = async () => { const page = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage(); await page.addInitScript(() => { for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; }); page.on('pageerror', (e) => must(false, 'page error: ' + e.message)); return page; };
const load = async (page, f, raw) => { await page.goto(NEW.replace(/index.html.*/, 'manifest.webmanifest')); await page.evaluate((s) => { s ? localStorage.setItem('headcount.run', s) : localStorage.removeItem('headcount.run'); }, raw); await page.goto(f); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; __G.renderer.render = () => {}; __G.director.update = () => {}; }); };
const W = {
  beside: (e, G, press) => { G.game.tp(24.5, 0, 12.4, Math.PI); e.call(0, e.landing.get(0)); G.game.sim(4); },
  'in it, doors shut': (e, G, press) => { G.game.tp(24.5, 0, 15.5, 0); G.game.sim(0.5); },
  'in it, doors open': (e, G, press) => { G.game.tp(24.5, 0, 12.4, Math.PI); e.call(0, e.landing.get(0)); G.game.sim(4); G.game.tp(24.5, 0, 15.5, 0); G.game.sim(0.3); },
  'half way up, with Clyde': (e, G, press) => { G.game.tp(24.5, 0, 15.5, 0); G.partner.enable(true); G.partner.place(23.5, 0, 16.3, 0); press(1); for (let k = 0; k < 900 && !(e.moving && e.y > 1.5); k++) G.game.sim(1 / 30); },
  'just pressed a floor': (e, G, press) => { G.game.tp(24.5, 0, 12.4, Math.PI); e.call(0, e.landing.get(0)); G.game.sim(4); G.game.tp(24.5, 0, 15.5, 0); press(1); G.game.sim(0.2); },
};
for (const [who, f] of [['this build', NEW], ['the older one', OLD]]) { if (!f || (process.argv[3] || '').includes(f === NEW ? 'old' : 'new')) continue; console.log('saved by ' + who + ':');
  // all the saves from one go, then each loaded afresh (three at a time)
  const one = await tab(); await load(one, f, null); const saves = [];
  await one.evaluate(() => { document.getElementById('startBtn').click(); const G = __G; G.game.sim(0.5); G.monster.active = false; G.game.powerOn(); G.setFlag('liftReset'); G.game.sim(0.3); });
  for (const [name, fn] of Object.entries(W)) saves.push([name, await one.evaluate((src) => { const G = __G, e = G.world.elev; e.target = null; if (e.calls) e.calls.clear(); e.moving = false; e.level = 0; e.y = 0; e.state = 'idle'; e.doorT = 0; for (const q of e.buttons) q.lit = 0; G.partner.enable(false); eval('(' + src + ')')(e, G, (L) => e.press(e.buttons.find((q) => q.L === L)));
    localStorage.removeItem('headcount.run'); window.dispatchEvent(new Event('pagehide')); return { raw: localStorage.getItem('headcount.run'), y: e.y, st: e.state, pos: G.player.pos.toArray() }; }, fn.toString())]);
  await one.close();
  await Promise.all([0, 1, 2].map(async () => { const page = await tab(); let q; while ((q = saves.shift())) { const [name, A] = q; if (!A.raw) { must(false, name + ': saved'); continue; }
    await load(page, NEW, A.raw);
    const B = await page.evaluate((name) => { document.getElementById('contBtn').click(); const G = __G, e = G.world.elev, p = G.player, pa = G.partner; while (G.game.holdT > 0) G.game.sim(1 / 30); G.monster.active = false; const o = { pos: p.pos.toArray(), y: e.y, st: e.state, zone: p.zone && p.zone.kind, wrong: 0 };
      const up = /up|pressed/.test(name); let t = 0; for (; t < 40 && !(up ? e.level === 1 && e.state === 'open' : t > 14); t += 1 / 30) { G.game.sim(1 / 30); if (p.zone && p.zone.kind === 'elev' && Math.abs(p.pos.y - e.y) > 0.02) o.wrong++; if (pa.enabled && pa.zone && pa.zone.kind === 'elev' && Math.abs(pa.pos.y - e.y) > 0.02) o.wrong++; }
      return { ...o, t, level: e.level, end: e.state, doorT: e.doorT, play: G.state, endZone: p.zone && p.zone.kind, endY: p.pos.y, pa: pa.enabled && [pa.zone && pa.zone.kind, pa.pos.toArray().map((v) => +v.toFixed(2))] }; }, name);
    const up = /up|pressed/.test(name), moved = Math.hypot(A.pos[0] - B.pos[0], A.pos[2] - B.pos[2]);
    must(moved < 0.3 && !B.wrong && B.play === 'play' && (up ? B.level === 1 && B.end === 'open' && Math.abs(B.endY - 4) < 0.02 : B.end === 'idle' && B.doorT === 0) && (name === 'beside' ? B.endZone === 'floor' : B.endZone === 'elev'), `${name}: back where you were, and it carries on`, { A: { y: A.y, st: A.st, pos: A.pos }, B });
  } })); }
await b.close(); console.log(bad ? 'FAILED ' + bad : 'PASS'); process.exit(bad ? 1 : 0);
