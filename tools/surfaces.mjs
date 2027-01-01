// node tools/surfaces.mjs [key ...] : every floor, wall and ceiling surface laid flat, 12 m of it, evenly lit. Fails if
//  - a shader doesn't compile
//  - a shape comes round again: patches 90 cm across are looked for everywhere else in the 12 m (also turned and
//    flipped); a real surface never shows the same one twice
//  - a stain has a hard edge: too much of the surface's large-scale contrast sits in steps a few millimetres wide
// Pictures into shots/surface-*.png. SRC=<another checkout's src> measures that one instead.
import * as esbuild from 'esbuild';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = path.resolve(process.env.SRC || 'src');
const F = 'floor', W = 'wall', C = 'ceil';
const ALL = { pavers: F, sidewalk: F, asphalt: F, fl_stone: F, fl_conc: F, fl_conc_wet: F, fl_wood: F, fl_vinyl: F, fl_lino: F, fl_tile: F, fl_tile_wc: F, fl_raised: F, fl_carpet: F, fl_carpet2: F, fl_carpet_exec: F,
  ce_tile: C, ce_tile_dirty: C, ce_lobby: C, ce_tile_wc: C, ce_conc: C, ce_wood: C,
  wall_office: W, wall_office2: W, wall_core: W, wall_base: W, wall_records: W, wall_server: W, wall_white: W, wall_reno: W, wall_reno_fin: W, wall_stair: W, wall_conc: W, facade: W, wall_stone: W, wall_lobby: W, wall_exec: W, wall_rest: W,
  wall_core_red: W, wall_core_orange: W, wall_conc_violet: W, wall_conc_slate: W };
// what comes round on purpose (joints, seams, the pile's checker), in metres: averaged out before looking for anything else
const BAND = [0, 12]; // (a painted band: level all the way along, so each height's own average goes)
const JOINT = { wall_core_red: BAND, wall_core_orange: BAND, wall_conc_violet: BAND, wall_conc_slate: BAND, pavers: [0.2, 0.2], fl_stone: [1, 1], wall_stone: [1, 1], fl_carpet: [1, 1], fl_carpet2: [1, 1], fl_vinyl: [0.3, 0.3], fl_lino: [0.4, 0.4], fl_raised: [0.6, 0.6], ce_tile: [0.6, 0.6], ce_tile_dirty: [0.6, 0.6], ce_lobby: [0.6, 0.6], ce_tile_wc: [0.6, 0.6], wall_reno: [1.22, 0], wall_lobby: [1, 0], wall_exec: [0.667, 0], fl_wood: [0.18, 0], ce_wood: [0.14, 0], wall_conc: [0, 4] };
const keys = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(ALL);
const entry = `
import * as THREE from 'three';
import { M } from ${JSON.stringify(src + '/render/materials.js')};
import ${JSON.stringify(src + '/world/facade.js')};
const r = new THREE.WebGLRenderer(); r.outputColorSpace = THREE.SRGBColorSpace; document.body.append(r.domElement);
window.bad = null; r.debug.onShaderError = (gl, p, v, f) => { window.bad = gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p); };
window.shot = (key, kind, m, px, x, y) => {
  r.setSize(px, px); const S = 80, g = new THREE.PlaneGeometry(S, S), uv = g.attributes.uv, p = g.attributes.position, wall = kind === 'wall';
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (wall ? 2 : 1), p.getY(i) / (wall ? 2.8 : 1));
  const o = new THREE.Mesh(g, M(key)), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-m / 2, m / 2, m / 2, -m / 2, 0.01, 50);
  if (wall) { c.position.set(x, y, 5); c.lookAt(x, y, 0); } else { const h = kind === 'ceil' ? -5 : 5; o.rotation.x = -Math.sign(h) * Math.PI / 2; c.position.set(x, h, y); c.up.set(0, 0, -1); c.lookAt(x, 0, y); }
  s.add(o, new THREE.AmbientLight(0xffffff, 3)); r.render(s, c); const u = r.domElement.toDataURL('image/png');
  const gl = r.getContext(), a = new Uint8Array(px * px * 4), t = new THREE.WebGLRenderTarget(px, px); r.setRenderTarget(t); r.render(s, c); r.readRenderTargetPixels(t, 0, 0, px, px, a); r.setRenderTarget(null); t.dispose();
  const L = new Float32Array(px * px); for (let i = 0; i < L.length; i++) L[i] = Math.pow((a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2]) / 765, 1 / 2.2); return { u, L };
};
const box = (A, n, r) => { let a = A; for (const [st, cs] of [[1, n], [n, 1]]) { const o = new Float32Array(n * n); for (let j = 0; j < n; j++) { let s = 0, c = 0; const b = j * cs; for (let i = -r; i < n; i++) { if (i + r < n) { s += a[b + (i + r) * st]; c++; } if (i - r - 1 >= 0) { s -= a[b + (i - r - 1) * st]; c--; } if (i >= 0) o[b + i * st] = s / c; } } a = o; } return a; };
// the share of patches seen again elsewhere, and how alike the likest pair is
window.repeats = (key, kind, T) => {
  const n = 400, m = 12, K = 30, c = (K - 1) / 2, KK = K * K, { u, L } = shot(key, kind, m, n, 7.3, kind === 'wall' ? 7 : 4.1), lo = box(box(L, n, 1), n, 1), hi = box(box(lo, n, 10), n, 10), A = new Float32Array(n * n);
  for (let i = 0; i < A.length; i++) A[i] = lo[i] - hi[i];
  if (T) { const nx = T[0] ? Math.round(T[0] / m * n) : 1, ny = T[1] ? Math.round(T[1] / m * n) : 1, S = new Float32Array(nx * ny), C = new Float32Array(nx * ny), bin = (x, y) => { const f = (v, t, k) => t ? Math.floor(((v / n * m / t) % 1) * k + 1e-6) % k : 0; return f(y, T[1], ny) * nx + f(x, T[0], nx); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const b = bin(x, y); S[b] += A[y * n + x]; C[b]++; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const b = bin(x, y); A[y * n + x] -= S[b] / C[b]; } }
  let sd = 0; for (const v of A) sd += v * v; sd = Math.sqrt(sd / A.length);
  let again = 0, best = 0, N = 0;
  const mats = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, -1]];
  for (let py = 30; py < n - 60; py += 85) for (let px = 30; px < n - 60; px += 85) {
    let P = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) P.push(A[(py + j) * n + px + i]);
    let me = 0; for (const v of P) me += v; me /= P.length; let vv = 0; P = P.map((v) => { const d = v - me; vv += d * d; return d; }); vv = Math.sqrt(vv); if (vv / K < sd * 0.4) continue; N++;
    let top = 0;
    for (const [a, b, e, d] of mats) {
      const off = new Int32Array(K * K), w = new Float32Array(K * K); let q = 0;
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const X = i - c, Y = j - c; off[q] = Math.round(a * X + b * Y + c) + n * Math.round(e * X + d * Y + c); w[q] = P[q] / vv; q++; }
      for (let y = 0; y < n - K; y++) for (let x = 0; x < n - K; x++) {
        if (Math.abs(x - px) < K && Math.abs(y - py) < K) continue; const at = y * n + x; let s = 0, ss = 0, sp = 0;
        // a quick look at every fifth point first
        for (let z = 0; z < KK; z += 5) { const v = A[at + off[z]]; s += v; ss += v * v; sp += v * w[z]; }
        if (sp * 5 < 0.55 * Math.sqrt(Math.max(1e-12, (ss - s * s / (KK / 5)) * 5))) continue;
        s = ss = sp = 0; for (let z = 0; z < KK; z++) { const v = A[at + off[z]]; s += v; ss += v * v; sp += v * w[z]; }
        const k = sp / Math.sqrt(Math.max(1e-12, ss - s * s / KK)); if (k > top) top = k;
      }
    }
    if (top > 0.9) again++; best = Math.max(best, top);
  }
  return { u, again: again / Math.max(1, N), best };
};
// hard edges (not for the plaza's bricks, each its own color right up to its edge): of the steps between points 12 cm apart, how many happen almost entirely inside 1 cm. Median filtering over 2 cm keeps grain out of it
window.edges = (key, kind) => {
  const n = 800, { L } = shot(key, kind, 4, n, 7.3, kind === 'wall' ? 2.05 : 4.1), A = box(box(L, n, 1), n, 1); let big = 0, hard = 0; const all = [];
  for (let y = 30; y < n - 30; y += 3) for (let x = 30; x < n - 30; x += 3) all.push(Math.abs(A[y * n + x + 12] - A[y * n + x - 12]));
  let m = 0; for (const v of A) m += v; m /= A.length;
  for (let y = 30; y < n - 30; y += 3) for (let x = 30; x < n - 30; x += 3) for (const st of [1, n]) {
    const i = y * n + x, d = A[i + 14 * st] - A[i - 14 * st]; if (Math.abs(d) < m * 0.12) continue; big++;
    // the same on both sides for a stretch, and the whole change in the middle
    const e = A[i + 3 * st] - A[i - 3 * st], f = Math.abs(A[i + 14 * st] - A[i + 4 * st]) + Math.abs(A[i - 14 * st] - A[i - 4 * st]); if (e * d > 0 && Math.abs(e) > Math.abs(d) * 0.8 && f < Math.abs(d) * 0.35) hard++;
  }
  return hard / (2 * Math.ceil((n - 60) / 3) ** 2);
};
window.ready = 1;`;
const js = (await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() }, bundle: true, format: 'iife', write: false, loader: { '.png': 'dataurl' }, define: { __HCBUILD__: '"t"' }, nodePaths: [path.resolve('node_modules')], alias: { three: path.resolve('node_modules/three') }, logLevel: 'error' })).outputFiles[0].text;
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [], parts = [[], [], []]; keys.forEach((k, i) => parts[i % 3].push(k));
await Promise.all(parts.filter((p) => p.length).map(async (part) => {
  const page = await browser.newPage(); page.setDefaultTimeout(300000); page.on('pageerror', (e) => fails.push('page error: ' + e.message));
  await page.setContent('<body></body>'); await page.addScriptTag({ content: js }); await page.waitForFunction(() => window.ready);
  for (const k of part) {
    const r = await page.evaluate(([k, kind, T]) => { window.bad = null; const a = window.repeats(k, kind, T), hard = window.edges(k, kind); return { ...a, hard, bad: window.bad }; }, [k, ALL[k] || W, JOINT[k]]);
    fs.writeFileSync(`shots/surface-${k}.png`, Buffer.from(r.u.split(',')[1], 'base64'));
    console.log(k.padEnd(15), 'seen again', (r.again * 100).toFixed(0).padStart(3) + '%', ' likest pair', r.best.toFixed(2), ' hard edges', (r.hard * 100).toFixed(2) + '%');
    if (r.bad) fails.push(k + ': shader error ' + r.bad.slice(0, 300));
    if (r.again > 0.15) fails.push(k + ': the same shapes come round again');
    if (r.hard > 0.01 && k !== 'pavers') fails.push(k + ': hard-edged patches');
  }
}));
await browser.close();
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
process.exit(fails.length ? 1 : 0);
