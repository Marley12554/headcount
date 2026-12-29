// Deaf mode's ring on screens of every size, with loud marks all the way round it: does any of it land on a button, the task or the
// words, or on the middle of the view? And what does drawing it cost?   node tools/ringfit.mjs [812x375x1]
import { open } from './harness.mjs';
let bad = 0; await Promise.all((process.argv[2] ? [process.argv[2].split('x').map(Number)] : [[667, 375, 1], [812, 375, 1], [932, 430, 1], [1024, 768, 1], [1280, 720, 0], [1920, 1080, 0]]).map(async ([w, h, touch], i) => {
  await new Promise((r) => setTimeout(r, Math.floor(i / 3) * 1)); const { page, ev, close } = await open({ w, h, touch: !!touch, dsf: touch ? 2 : 1, query: touch ? 'touch' : '', init: `const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return g0.call(this, k, k === '2d' && this.id === 'soundRing' ? { willReadFrequently: true } : o); };` });
  if (touch) await page.touchscreen.tap(5, 5).catch(() => {});
  const r = await ev(async () => {
    const G = __G; G.game.startHeadless(); G.audio.init(); G.game.settings.deaf = true; G.game.settings.partner = true; G.game.applySettings(); G.partner.enable(true); G.setFlag('sealed'); await new Promise((r) => setTimeout(r, 1200)); const R = G.audio.ring; G.game.frame = () => {}; const H = innerHeight, W = innerWidth;
    const cap = document.getElementById('caption'); const seen = {}, out = []; let cost = 0, n = 0;
    for (const words of ['', "I think it's locked. I'll have to go round the other way."]) {
      cap.textContent = words; cap.classList.toggle('show', !!words); await new Promise((r) => setTimeout(r, 400));
      const els = [...document.querySelectorAll('#touch .tb, #task, #hotbar .hs, #joy, #caption.show, #usePrompt.show, #stam.show')].map((e) => [e.id || e.className, e.getBoundingClientRect(), getComputedStyle(e)]).filter(([, q, s]) => q.width && s.display !== 'none' && s.visibility !== 'hidden');
      for (const boost of [0.35, 1]) for (let d = 0; d < 72; d += 12) for (const kind of ['steps', 'voice']) {
        const a = d * Math.PI / 180, L = G.audio.lis, f = L.f, l = Math.hypot(f.x, f.z), fx = f.x / l, fz = f.z / l; R.marks.length = 0; R.capT = -1; R.R = 0; for (const o of [0, 1, 2, 3, 4]) { const b = a + o * 1.256; const x = L.p.x + (fx * Math.cos(b) - fz * Math.sin(b)) * 6, z = L.p.z + (fz * Math.cos(b) + fx * Math.sin(b)) * 6, t = G.t - 0.15; R.marks.push({ kind, seed: (d * 91 + o * 7919) & 65535, x, z, who: 'n' + o, up: o % 3 - 1, soft: o % 2, hot: kind === 'voice', beast: o === 0, q: boost, born: t, last: t, end: t + 0.6, pulses: [{ t, q: boost, env: '999999999' }] }); }
        const t0 = performance.now(); R.update(); cost += performance.now() - t0; n++; const c = R.c, b = c.getBoundingClientRect(), px = R.g.getImageData(0, 0, c.width, c.height).data, at = (x, y) => { const X = Math.floor((x - b.left) * R.dpr), Y = Math.floor((y - b.top) * R.dpr); return X >= 0 && Y >= 0 && X < c.width && Y < c.height ? px[(Y * c.width + X) * 4 + 3] : 0; };
        const scan = (nm, x0, y0, x1, y1) => { let k = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (at(x, y) > 60) k++; if (k > 3) seen[nm + (words ? ' (with words up)' : '')] = Math.max(seen[nm + (words ? ' (with words up)' : '')] || 0, k); };
        for (const [nm, q] of els) scan(nm, q.left, q.top, q.right, q.bottom); scan('MIDDLE', W / 2 - H * 0.07, H / 2 - H * 0.07, W / 2 + H * 0.07, H / 2 + H * 0.07); if (b.left < 0 || b.top < -40) out.push('off screen');
      }
    }
    return { seen, off: out.length, ms: cost / n, touch: document.body.className.slice(0, 40), wh: [R.w, R.h] };
  });
  const hit = Object.keys(r.seen).length; if (hit) bad++; console.log(`${w}x${h} ${touch ? 'phone' : 'desktop'} ring ${r.wh.join('x')}  ${hit ? 'touches ' + JSON.stringify(r.seen) : 'clear of everything'}  drawing five at once ${r.ms.toFixed(2)} ms  [${r.touch}]`); await close();
}));
console.log(bad ? 'FAIL' : 'ok'); process.exit(0);
