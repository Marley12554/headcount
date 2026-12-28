// Deaf mode's screen edges against the music itself, in real time: do they start and stop with it, how many pulses a second, and do they
// keep off the buttons?   node tools/edgecheck.mjs [WxHx1|0] [start of picture names]
import { open } from './harness.mjs'; import fs from 'fs';
const [w, h, touch] = (process.argv[2] || '812x375x1').split('x').map(Number), pic = process.argv[3];
const { page, ev, close } = await open({ w, h, touch: !!touch, dsf: touch ? 2 : 1, query: touch ? 'touch' : '' }); if (touch) await page.touchscreen.tap(5, 5).catch(() => {});
const r = await ev(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), G = __G; G.game.startHeadless(); G.audio.init(); await G.audio.ctx.resume(); G.game.settings.deaf = true; G.game.applySettings(); G.setFlag('sealed');
  const A = G.audio, M = A.mo, E = A.edges; for (let i = 0; i < 100 && !M.ready; i++) await wait(100); G.game.frame = () => {}; await wait(200);
  let mode = 'patrol'; for (const [k, f] of [['mode', () => mode], ['active', () => true]]) Object.defineProperty(G.monster, k, { get: f, set() {}, configurable: true }); M.hear = () => { M.far = { ...M.far, d: 7, how: 'clear', g: 0.0001, voice: { ...M.far.voice, g: 0 } }; }; M.voice = M.hiding = () => {};
  const an = A.ctx.createAnalyser(); an.fftSize = 2048; A.master.connect(an); const lo = A.ctx.createAnalyser(); lo.fftSize = 2048; A.loud.connect(lo); const b = new Float32Array(2048), rms = (a) => { a.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return 10 * Math.log10(s / 2048 + 1e-9); };
  const log = [], says = [[1, () => { mode = 'chase'; G.emit('mon:spot', { d: 7, who: 'player' }); G.emit('mon:chase', {}); }], [8, () => { mode = 'search'; G.emit('mon:lost'); G.emit('mon:search'); }], [13, () => { mode = 'patrol'; G.emit('mon:giveup'); }]];
  const shots = []; let cost = 0, n = 0, last = performance.now(), p0 = 0, pulses = [], T1 = 0; const T0 = last; const seen = {};
  while (last - T0 < 34000) {
    await wait(25); const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; const T = (now - T0) / 1000; G.t += dt; while (says[0] && T > says[0][0]) says.shift()[1](); M.update(dt); const c0 = performance.now(); E.n = 1; E.update(); if (E.shown) { cost += performance.now() - c0; n++; }
    if (E.lastP !== p0 && E.p > 0.3) { p0 = E.lastP; pulses.push(T); }
    log.push([T, M.scene, Math.max(rms(an), rms(lo)), E.shown ? E.v : 0, E.p]);
    if (E.shown) { for (const [i, at] of [[0, 3.1], [1, 6.2], [2, 10.5], [3, 18]]) if (T > at && !shots[i]) shots[i] = E.c.toDataURL(); }
  }
  // as strong as it can be, against everything on the screen
  const els = () => [...document.querySelectorAll('#touch .tb, #task, #hotbar .hs, #joy, #stam.show')].map((e) => [e.id || e.className, e.getBoundingClientRect()]).filter(([, q]) => q.width); const dpr = E.c.width / innerWidth;
  document.getElementById('task').classList.add('show'); for (let i = 0; i < 40; i++) { G.t += 0.37; E.v = 1; E.p = 1; E.draw(G.t); const px = E.g.getImageData(0, 0, E.c.width, E.c.height).data; for (const [nm, q] of els()) { let k = 0; for (let y = Math.max(0, q.top); y < q.bottom; y += 2) for (let x = Math.max(0, q.left); x < q.right; x += 2) if (px[(Math.floor(y * dpr) * E.c.width + Math.floor(x * dpr)) * 4 + 3] > 40) k++; if (k > 3) seen[nm] = Math.max(seen[nm] || 0, k); }
    const m = Math.round(innerHeight * 0.12 * dpr); let deep = 0; for (let y = m; y < E.c.height - m; y += 3) for (let x = m; x < E.c.width - m; x += 3) if (px[(y * E.c.width + x) * 4 + 3] > 40) deep++; if (deep) seen.deep = Math.max(seen.deep || 0, deep); }
  let fast = 0; for (const p of pulses) fast = Math.max(fast, pulses.filter((q) => q >= p && q < p + 1).length);
  return { log: log.filter((_, i) => i % 26 === 0).map(([T, s, d, v, p]) => `${T.toFixed(1)} ${s} ${d.toFixed(0)}dB ${v.toFixed(2)}+${p.toFixed(1)}`), first: log.find((l) => l[3] > 0.05)?.[0], gone: log.filter((l) => l[3] > 0.05).pop()?.[0], quiet: log.filter((l) => l[2] > -46).pop()?.[0], n: pulses.length, fast, ms: cost / Math.max(1, n), seen, shots, on: els().map(([n]) => n).join(',') };
});
if (pic) r.shots.forEach((s, i) => fs.writeFileSync(`${pic}${i}.png`, Buffer.from(s.split(',')[1], 'base64'))); delete r.shots; console.log(r.log.join(' | ')); delete r.log; console.log(JSON.stringify(r)); await close(); process.exit(0);
