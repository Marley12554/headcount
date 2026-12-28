// The countdown's look, frame by frame: how much the picture jumps as each number comes. Draws render/tape.js by itself over a
// still picture, 60 frames a second, and says for each frame how bright the whole of it is (0 to 255) and how much changed.
// usage: CHROME_PATH=... node tools/tapelook.mjs [strip.png]
import * as esbuild from 'esbuild'; import { createRequire } from 'module'; import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const js = (await esbuild.build({ stdin: { contents: `import * as THREE from 'three'; import { Tape } from './src/render/tape.js'; window.THREE = THREE; window.Tape = Tape;`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife' })).outputFiles[0].text;
const css = fs.readFileSync('src/style.css', 'utf8').match(/@font-face \{ font-family: 'Machine[^}]*\}/g).join('').replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync('src/' + f).toString('base64')})`);
const pic = 'data:image/jpeg;base64,' + fs.readFileSync('src/img/tape-title.jpg').toString('base64');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 296 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent(`<style>${css}body{margin:0}</style><canvas id=c width=640 height=296></canvas>`); await p.addScriptTag({ content: js });
const strip = process.argv[2];
const r = await p.evaluate(async ({ pic, strip }) => {
  const W = 640, H = 296, r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), preserveDrawingBuffer: true }); r.setSize(W, H, false); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const tex = await new THREE.TextureLoader().loadAsync(pic), t = new Tape(); await document.fonts.ready; await new Promise((f) => setTimeout(f, 300));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), plain = new THREE.MeshBasicMaterial({ map: tex, color: 0xb0b0b0 }); sc.add(m);
  const R = { r, finalMat: plain, pass(mat, to) { m.material = mat; r.setRenderTarget(to); r.render(sc, cam); r.setRenderTarget(null); } };
  const g = r.getContext(), px = new Uint8Array(W * H * 4), out = []; let was = null; const shots = [], cv = document.createElement('canvas');
  for (let f = 0; f <= 60 * 4; f++) {
    const at = f / 60, left = 3.4 - at; t.set(Math.max(0, left), left > 0 ? 9 : -left); if (t.on) t.draw(R, 10 + at); else R.pass(plain, null);
    g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, px); let s = 0, d = 0, big = 0; const y = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { y[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114; s += y[i]; if (was) { const q = Math.abs(y[i] - was[i]); d += q; if (q > 40) big++; } }
    // (away from the number and the word: the outer thirds of the picture)
    let o = 0, n = 0; if (was) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (i < W / 3.4 || i > W - W / 3.4) { o += Math.abs(y[j * W + i] - was[j * W + i]); n++; }
    out.push([+left.toFixed(3), s / (W * H), d / (W * H), big / (W * H) * 100, n ? o / n : 0]); was = y;
    if (strip && [3.3, 3.2, 2.95, 2.9, 2.85, 2.8, 2.75, 2.6, 2.1, 1.9, 1.8, 1.6, 0.1, 0.05, -0.05, -0.2].some((v) => Math.abs(left - v) < 1 / 121)) shots.push(document.getElementById('c').toDataURL());
  }
  let png = null; if (strip) { cv.width = W * 4; cv.height = H * Math.ceil(shots.length / 4); const q = cv.getContext('2d'); for (let i = 0; i < shots.length; i++) { const im = new Image(); im.src = shots[i]; await im.decode(); q.drawImage(im, (i % 4) * W, Math.floor(i / 4) * H); } png = cv.toDataURL(); }
  return { out, png };
}, { pic, strip });
if (strip) fs.writeFileSync(strip, Buffer.from(r.png.split(',')[1], 'base64'));
const o = r.out, span = (a, z) => o.filter((q) => q[0] <= a && q[0] >= z), top = (l, k) => Math.max(...l.map((q) => q[k])), f = (v) => v.toFixed(2);
const calm = span(2.6, 2.35); console.log(`steady: bright ${f(calm.reduce((a, q) => a + q[1], 0) / calm.length)}, changing ${f(calm.reduce((a, q) => a + q[2], 0) / calm.length)} a frame, ${f(calm.reduce((a, q) => a + q[4], 0) / calm.length)} away from the number`);
for (const [n, a, z] of [['3', 3.02, 2.6], ['2', 2.02, 1.6], ['1', 1.02, 0.6], ['clears', 0.02, -0.5]]) { const l = span(a, z), i = o.indexOf(l[0]), step = Math.max(...l.map((q) => { const w = o[o.indexOf(q) - 1]; return w ? Math.abs(q[1] - w[1]) : 0; })), all = o.slice(i, i + l.length).map((q) => q[1]); console.log(`${n.padEnd(7)} brightness: biggest step in one frame ${f(step)}, range ${f(Math.max(...all) - Math.min(...all))} | most changed in a frame: ${f(top(l, 2))} whole, ${f(top(l, 4))} away from the number, ${f(top(l, 3))}% of it by a lot`); }
await b.close();
