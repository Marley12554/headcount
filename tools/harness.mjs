// shared headless setup: import { open } from './harness.mjs'; const { page, shot, ev, gwait, close } = await open();
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
// a test that prints FAIL ends with an error, whatever it does at its end (eleven of them used to say FAIL and exit 0)
let failed = false; const say0 = console.log; console.log = (...a) => { if (/(^|: |\n)FAIL/.test(String(a[0]))) failed = true; say0(...a); };
process.on('exit', (c) => { if (failed && !c) process.exitCode = 1; });
// For scripts that only want the generator started: panel.hand = true and false work whichever of its controls the job has got to,
// the way a finger would (true: pulls, pushes, gives it more; false: lets go, gives it less). In the page, before anything else
export const genHand = () => { const t = setInterval(() => { const G = window.__G, f = G && G.world && G.world.floors && G.world.floors.get(G.tower.BASEMENT), gen = f && f.gen, P = gen && gen.panel; if (!P || !P.grip) return; clearInterval(t);
  let on, w = 0, t0 = null; Object.defineProperty(P, 'hand', { get: () => on, set(v) { on = v; const g = P.grip; for (const k in g) if (k !== 'speed' || gen.st !== 2 || v === undefined || P.reading) delete g[k]; if (!g.speed) t0 = null;
    if (gen.st === 2 && v !== undefined && !P.reading) { if (t0 === null) { t0 = gen.thr; w = Math.max(gen.thr, 0.6); } w = Math.min(0.95, Math.max(0.2, w + (v ? 0.007 : -0.007))); g.speed = [(w - t0) * 0.19]; }
    else if (v && !P.reading) { if (gen.st === 0) g.lever = [-0.3]; else if (gen.st === 1) g.start = [0]; else if (gen.st === 3) g.breaker = [0.24]; } } }); }, 4); };
export async function open({ w = 960, h = 540, touch = false, query = '', init = '', dsf = 1 } = {}) {
  const file = 'file://' + path.resolve('index.html') + '?debug' + (query ? '&' + query : '');
  // CHROME_PATH: use a specific Chromium build (e.g. one without Playwright's own browser download)
  const executablePath = process.env.CHROME_PATH || undefined;
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push('error: ' + m.text()); else if (m.text().startsWith('[t]')) console.log(m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 5).join('\n')));
  await page.addInitScript(genHand); if (init) await page.addInitScript(init);
  // (NO_DRAW, from the first moment and after every reload: the draw calls themselves do nothing. A test that loads the page afresh
  // for every go used to draw the title screen each time, which took far longer than the go)
  if (process.env.NO_DRAW) await page.addInitScript(() => { for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (C) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (C.prototype[k]) C.prototype[k] = () => {}; });
  await page.goto(file);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('loadmsg').textContent.startsWith('error'), null, { timeout: 180000 });
  // NO_TREES=1: hide the woods' instanced trees and plants (their own audit covers them), for long scripted runs
  // that only care about the story or the building, which the software renderer otherwise crawls through
  if (process.env.NO_TREES) await page.evaluate(() => { const F = window.__G && __G.world.ext && __G.world.ext.forest; if (F) for (const m of F.meshes) m.visible = false; });
  // NO_DRAW=1: the game runs frame by frame as always, keys and all, but nothing is drawn and no pictures are taken: for
  // long scripted runs (the ending) on a machine that draws in software and would take half an hour over them
  if (process.env.NO_DRAW) await page.evaluate(() => { window.__G.renderer.render = (scene, cam) => { scene.updateMatrixWorld(); cam.updateMatrixWorld(); }; });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const gwait = async (sec) => { const t1 = await page.evaluate(() => __G.t); await page.waitForFunction((t) => __G.t > t, t1 + sec, { timeout: 300000, polling: 100 }); };
  const shot = async (name) => { if (process.env.NO_DRAW) return; await page.screenshot({ path: 'shots/' + name + '.png', timeout: 300000 }); console.log('shot', name); };
  const close = async () => { console.log(errs.length ? errs.slice(0, 20).join('\n') : 'no errors'); await browser.close(); };
  return { page, ev, gwait, shot, close, errs };
}
