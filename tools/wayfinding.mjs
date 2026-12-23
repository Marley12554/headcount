// The map boards, signs and painted lines (src/world/wayfinding.js), checked against a floor's real layout.
// usage: node tools/wayfinding.mjs [plans.json]
// plans.json: { "-2": { x0, z0, rows, foot, line: [[x, z], ...] } }. Without it, the floors as they are built now are used, and
// rooms in src/levels/signs.js that aren't there yet are only listed.
// Checks, for boards facing all four ways: every named room is on the map, no two names touch, every name is inside
// the board, the key fits, the marker is where you'd stand; and that painted lines never cross a wall.
import fs from 'fs';
import path from 'path';
import * as esbuild from 'esbuild';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const file = process.argv[2], plans = file ? JSON.parse(fs.readFileSync(file)) : null;
const js = (await esbuild.build({ stdin: { contents: "import * as W from './src/world/wayfinding.js'; import { Builder } from './src/world/builder.js'; import { ROOMS } from './src/levels/signs.js'; import { MapDraw, FOOT } from './src/world/mapdraw.js'; import { lobby } from './src/levels/lobby.js'; import { b1 } from './src/levels/b1.js'; import { b2 } from './src/levels/b2.js'; window.T = { ...W, Builder, ROOMS, MapDraw, FOOT, defs: [lobby, b1, b2] };", resolveDir: path.resolve('.') }, bundle: true, format: 'iife', write: false, target: ['es2020'], loader: { '.png': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"', __HCBUILD__: '"test"' } })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--in-process-gpu', '--no-zygote'] }), p = await b.newPage();
p.on('pageerror', (e) => { console.log('pageerror', e.message); process.exitCode = 1; });
await p.addScriptTag({ content: js });
const r = await p.evaluate((plans) => {
  const { Wayfinding, Builder, ROOMS, MapDraw, FOOT, defs } = window.T, out = []; let bad = 0; const fail = (s) => { bad++; out.push('FAIL ' + s); };
  const floors = plans || Object.fromEntries(defs.map((d) => { const m = MapDraw.of(d); d.draw(m); return [d.level, { x0: m.x0, z0: m.z0, rows: m.rows(), foot: d.foot }]; }));
  for (const [L, f] of Object.entries(floors)) {
    if (!ROOMS[L]) continue; let ms = 0, info, W; const keys = [];
    for (const ry of [0, 1, 2, 3].map((k) => k * Math.PI / 2)) {
      W = new Wayfinding({ code: 'X', name: 'TEST', map: f, foot: f.foot, rooms: ROOMS[L] });
      if (f.line) W.line(f.line, { text: 'GENERATOR' });
      W.board({ x: 18.4, z: 19, ry, here: [17, 22] }); const B = new Builder(), t = performance.now(); info = W.finish(B); ms += performance.now() - t;
      const d = info.boards[0]; keys.push(d.key.length);
      if (ry === 0 && d.missing.length) plans ? fail(`floor ${L}: not on the map: ${d.missing.join(', ')}`) : out.push(`floor ${L}: not built yet: ${d.missing.join(', ')}`);
      for (const [i, a] of d.named.entries()) { if (a[1] < 0 || a[2] < 0 || a[3] > d.size[0] || a[4] > d.size[1]) fail(`floor ${L}: "${a[0]}" runs off the board`); for (const q of d.named.slice(i + 1)) if (a[1] < q[3] && q[1] < a[3] && a[2] < q[4] && q[2] < a[4]) fail(`floor ${L}: "${a[0]}" and "${q[0]}" overlap`); }
      if (d.bottom > 1) fail(`floor ${L}: the key runs off the bottom`);
      for (const a of d.named) if (d.here[0] > a[1] - 4 && d.here[0] < a[3] + 4 && d.here[1] > a[2] - 4 && d.here[1] < a[4] + 4) fail(`floor ${L}: "${a[0]}" is under the marker`);
      const mats = B.parts.size; if (mats > 4) fail(`floor ${L}: ${mats} draws`);
    }
    if (f.line) for (const l of [f.line]) for (let i = 1; i < l.length; i++) { const [a, c] = l[i - 1], [d, e] = l[i], n = Math.ceil(Math.hypot(d - a, e - c) * 10); for (let q = 0; q <= n; q++) { const x = Math.floor(a + (d - a) * q / n), z = Math.floor(c + (e - c) * q / n); if (W.plan.solid(x, z)) { fail(`floor ${L}: the line crosses a wall at ${x},${z}`); break; } } }
    out.push(`floor ${L}: names in the key, facing each way: ${keys.join(' ')}; ${Math.round(ms / 4)} ms a board; sheets ${info.sheets.map((s) => s.join('x')).join(', ')}`);
  }
  // a floor that starts north-west of the tower, with ground missing past its foot: the same floor, moved, must draw the
  // same picture, and ground past the foot must stay off the map
  { const m = new MapDraw(60, 50, '#', { x0: -12, z0: -14 }); m.rect(-12, -14, 47, 35); m.fill(-10, -12, -4, -8, '.'); m.fill(2, 2, 12, 12, '.'); m.fill(20, 20, 40, 30, '.'); m.set(2, 7, 'a');
    const rooms = [{ at: [-8, -10], text: 'FAR' }, { at: [5, 5], text: 'NEAR' }, { at: [30, 25], text: 'BIG' }], mv = (r) => ({ ...r, at: [r.at[0] + 12, r.at[1] + 14] });
    const draw = (map, rooms, here, foot) => { const W = new Wayfinding({ code: 'X', name: 'TEST', map, foot, rooms }); W.board({ x: 0, z: 0, ry: Math.PI / 2, here }); let cv; const o = W.sheet; W.sheet = function (l, w) { cv = l[0].cv.toDataURL(); return o.call(this, l, w); }; const i = W.finish(new Builder()); return { cv, i, W }; };
    const a = draw(m, rooms, [-6, -9]), b = draw({ rows: m.rows(), x0: 0, z0: 0 }, rooms.map(mv), [6, 5]); if (a.cv !== b.cv) fail('moving a floor changes its map'); if (a.i.boards[0].missing.length) fail('rooms at negative cells are lost');
    const c = draw(m, rooms, [5, 5], [[FOOT.x0, FOOT.z0, FOOT.x1, FOOT.z1]]); if (c.i.boards[0].missing.join() !== 'FAR' || c.W.plan.at(-1, 5) !== ' ' || c.W.plan.at(0, 0) === ' ' || c.W.plan.at(47, 35) === ' ') fail("the foot doesn't trim the map"); }
  out.push(bad ? bad + ' bad' : 'all ok'); return { out, bad };
}, plans);
console.log(r.out.join('\n')); if (r.bad) process.exitCode = 1; await b.close();
