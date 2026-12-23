// Checks every floor for holes: flood-fills walkable subcells from the stair landing and reports any that reach
// the outer ring of the map (outside the perimeter wall line), plus sight leaks through the facade line,
// and walkable regions that cannot be reached from the landing.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path';
const file = 'file://' + path.resolve('index.html') + '?debug';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(file);
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('loadmsg').textContent.startsWith('error'), null, { timeout: 180000 });
const res = await page.evaluate(() => {
  const out = [];
  for (const [L, f] of __G.world.floors) {
    const g = f.grid, SW = g.SW, SH = g.SH, SUB = 5;
    const seen = new Uint8Array(SW * SH);
    // start on the floor side of the stair door
    let sx = Math.floor(17.9 * SUB), sz = Math.floor(20.5 * SUB);
    if (f.def.start) { sx = Math.floor(f.def.start[0] * SUB); sz = Math.floor(f.def.start[1] * SUB); }
    const q = [[sx, sz]]; seen[g.si(sx, sz)] = 1;
    const leaks = [];
    while (q.length) {
      const [x, z] = q.pop();
      if (x <= g.sx0 + 1 || z <= g.sz0 + 1 || x >= g.sx1 - 2 || z >= g.sz1 - 2) { if (leaks.length < 12) leaks.push([(x / SUB).toFixed(1), (z / SUB).toFixed(1), g.ch(Math.floor(x / SUB), Math.floor(z / SUB))]); continue; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!g.in(nx, nz)) continue;
        const i = g.si(nx, nz);
        if (seen[i]) continue;
        if (g.mv[i]) continue;
        const ch = g.ch(Math.floor(nx / SUB), Math.floor(nz / SUB));
        if (ch === 's' || ch === 'v' || ch === 'X' || ch === ' ') continue;
        seen[i] = 1; q.push([nx, nz]);
      }
    }
    // sight: any non-occluding subcell on the facade line ring (subcell 2 of the border cells) that isn't a window
    const facade = [];
    for (let x = g.sx0 + 2; x < g.sx1 - 2; x++) for (const z of [g.sz0 + 2, g.sz1 - 3]) { const i = g.si(x, z); if (!(g.oh0[i] > g.ol0[i]) && g.k[i] !== 2 && g.k[i] !== 3 && facade.length < 12) facade.push([(x / SUB).toFixed(1), (z / SUB).toFixed(1), g.k[i]]); }
    for (let z = g.sz0 + 2; z < g.sz1 - 2; z++) for (const x of [g.sx0 + 2, g.sx1 - 3]) { const i = g.si(x, z); if (!(g.oh0[i] > g.ol0[i]) && g.k[i] !== 2 && g.k[i] !== 3 && facade.length < 12) facade.push([(x / SUB).toFixed(1), (z / SUB).toFixed(1), g.k[i]]); }
    // unreachable floor area (open subcells not seen), grouped by cell
    const cells = new Set();
    for (let z = g.sz0 + 3; z < g.sz1 - 3; z++) for (let x = g.sx0 + 3; x < g.sx1 - 3; x++) {
      const i = g.si(x, z);
      if (g.mv[i] || seen[i]) continue;
      const ch = g.ch(Math.floor(x / SUB), Math.floor(z / SUB));
      if (ch !== '.') continue;
      if (g.k[i] !== 0) continue;
      cells.add(Math.floor(x / SUB) + ',' + Math.floor(z / SUB));
    }
    out.push({ L, leaks, facade, unreachable: [...cells].slice(0, 40), nUnreach: cells.size });
  }
  return out;
});
for (const r of res) {
  console.log(`L${r.L}: leaks ${r.leaks.length ? JSON.stringify(r.leaks) : 'none'} | facade gaps ${r.facade.length ? JSON.stringify(r.facade) : 'none'} | unreachable cells ${r.nUnreach} ${r.nUnreach ? JSON.stringify(r.unreachable) : ''}`);
}
console.log(errs.length ? errs.join('\n') : 'no errors');
await browser.close();
