// pictures of it in the building as you'd see it, for looking at: node tools/monpics.mjs outdir scene,scene [w h]
import { open } from './harness.mjs';
const [out = '/tmp/mp', scenes = 'hall', w = '640', h = '300'] = process.argv.slice(2);
const { ev, page, close } = await open({ w: +w, h: +h });
await ev(() => { window.requestAnimationFrame = () => 0; const G = __G; G.game.startHeadless(); G.partner.enable(false); G.director.cool = 1e9; G.game.powerOn();
  window.LOOK = (at, h = 1.5) => { const p = G.player; p.yaw = Math.atan2(-(at.x - p.pos.x), -(at.z - p.pos.z)); p.pitch = Math.atan2(at.y + h - (p.pos.y + p.eye), Math.hypot(at.x - p.pos.x, at.z - p.pos.z)); };
  window.S = (n, f) => { for (let i = 0; i < n; i++) { G.game.sim(1 / 30, () => G.world.updateVisibility()); f && f(); } };
  window.PUT = (L, px, pz, mx, mz) => { const g = G.world.floors.get(L).grid, near = (x, z) => { const n = g.nearestWalkable(x, z, 6); return [(n[0] + 0.5) / 5, (n[1] + 0.5) / 5]; }; const a = near(px, pz), b = near(mx, mz); G.state = 'play'; G.game.paused = false; G.game.tp(a[0], L * 4, a[1], 0, 0); G.flashlight.on = true; G.monster.appear(L, b[0], b[1], Math.atan2(a[0] - b[0], a[1] - b[1])); G.monster.brain.where = 'floor'; LOOK(G.monster.pos); }; });
const A = { // each: set the scene, then a list of [seconds on, name]
  hall: [() => { PUT(0, 12, 20.7, 24, 20.7); __G.player.hidden = false; }, [[0.4, 'a'], [0.5, 'b'], [0.5, 'c'], [0.4, 'd'], [0.3, 'e'], [0.2, 'f']]],
  walk: [() => { const G = __G; PUT(1, 12, 9.3, 20, 9.3); G.monster.brain.see = () => null; G.monster.sense = () => ({ d: 9, noticed: false }); }, [[0.8, 'a'], [0.5, 'b'], [0.5, 'c'], [0.5, 'd'], [0.5, 'e'], [0.5, 'f']]],
};
for (const sc of scenes.split(',')) { const [set, at] = A[sc]; await ev(set); let i = 0; for (const [dt] of at) { const s = await ev((dt) => { const G = __G; S(Math.round(dt * 30), () => { if (G.monster.state !== 'kill') LOOK(G.monster.pos); }); G.game.paused = true; G.game.frame(1 / 60); const r = `${G.monster.mode} ${G.monster.body.speed.toFixed(1)} m/s ${G.monster.pos.distanceTo(G.player.pos).toFixed(1)} m`; return r; }, dt); await page.screenshot({ path: `${out}/${sc}-${i++}.png`, timeout: 200000 }); await ev(() => { __G.game.paused = false; }); console.log(sc, i, s); } }
await close();
