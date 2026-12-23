// for every enabled interactable: is there somewhere to stand from which aiming at it makes it the target?
// (two on 8 are down shut aisles of the moving shelves and always fail here: tools/shelves.mjs turns the wheels and gets them)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const res = await ev(() => {
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.director.cool = 1e9;
  const out = { ok: 0, skip: 0, fail: [] };
  const items = G.interact.items.slice();
  items.forEach((it, idx) => {
    if (it.level === undefined || it.level === null || it.anyLevel) { out.skip++; return; }
    if (it.enabled && !it.enabled()) { out.skip++; return; }
    const f = G.world.floors.get(it.level); if (!f) { out.skip++; return; }
    const gr = f.grid, P = typeof it.pos === 'function' ? it.pos() : it.pos;
    let found = false, near = null;
    for (const r of [0.7, 0.95, 1.2, 1.45, 0.5]) { for (let k = 0; k < 32 && !found; k++) {
      const a = k / 32 * 6.283, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
      const c = gr.collide(x, z, 0.3); if (Math.hypot(c[0] - x, c[1] - z) > 0.01) continue;
      if (gr.blockedAt(Math.floor(x * 5), Math.floor(z * 5))) continue;
      for (const crouch of [false, true]) {
        G.game.tp(x, f.y, z); G.player.crouching = crouch; G.player.eye = crouch ? 1.0 : 1.62; G.game.aim(P.x, P.y, P.z); G.player.updateCamera(0);
        G.interact.update(0);
        if (G.interact.target === it) { found = true; break; }
        if (G.interact.target && !near) near = G.interact.items.indexOf(G.interact.target);
      }
    } if (found) break; }
    G.player.crouching = false; G.player.eye = 1.62;
    // is it buried inside solid geometry?
    const si = gr.si(Math.floor(P.x * 5), Math.floor(P.z * 5)), ly = P.y - f.y;
    const src0 = (it.use || (() => {})).toString();
    if (gr.mv[si] && gr.oh0[si] > ly && gr.ol0[si] < ly && gr.k[si] !== 4 && !src0.includes('door.isOpen')) {
      // allow things right at a face: probe a few cm around
      let outside = false;
      for (const [ox, oz] of [[0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]]) { const j = gr.si(Math.floor((P.x + ox) * 5), Math.floor((P.z + oz) * 5)); if (!(gr.mv[j] && gr.oh0[j] > ly && gr.ol0[j] < ly)) outside = true; }
      if (!outside) (out.buried = out.buried || []).push({ idx, L: it.level, p: [P.x, P.y, P.z].map((v) => +v.toFixed(2)), k: gr.k[si], src: src0.replace(/\s+/g, ' ').slice(0, 70) });
    }
    if (found) out.ok++; else out.fail.push({ idx, L: it.level, p: [P.x, P.y, P.z].map((v) => +v.toFixed(2)), stolenBy: near, src: (it.use || (() => {})).toString().replace(/\s+/g, ' ').slice(0, 90) });
  });
  return out;
});
console.log('ok', res.ok, 'skipped', res.skip, 'fail', res.fail.length);
for (const f of res.fail) console.log(JSON.stringify(f) + (f.L === 7 && f.p[0] < 14 && f.p[2] < 12 ? '  <- on the moving shelves: see tools/shelves.mjs' : ''));
console.log('buried', JSON.stringify(res.buried || [], null, 0));
await close();
