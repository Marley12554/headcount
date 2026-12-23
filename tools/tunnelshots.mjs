// tunnel vision pictures: the same view at danger 0, 0.5 and 1, on a phone-shaped and a desktop viewport.
//   node tools/tunnelshots.mjs   -> shots/tunnel-vision-{phone,desktop}-{0,0.5,1}.png
import { open } from './harness.mjs';
for (const [name, w, h, touch] of [['phone', 844, 390, true], ['desktop', 1280, 720, false]]) {
  const { ev, shot, close } = await open({ w, h, touch });
  await ev(() => {
    const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.director.insideT = 100;
    if (G.partner) G.partner.enable(false);
    const mo = G.monster; mo.appear(-2, 30, 12, 0); mo.brain.setPlan('roam', 'test', { force: true });
    const g = G.world.floors.get(3).grid;
    // a long clear view down a corridor
    let best = null;
    for (let x = g.X0 + 2; x < g.X1 - 2 && !best; x += 0.5) for (let z = g.Z0 + 2; z < g.Z1 - 2 && !best; z += 0.5) {
      if (!g.navOk(Math.floor(x * 5), Math.floor(z * 5))) continue;
      if (g.walkLine(x, z, x + 14, z) && !g.losBlocked(x, 1.6, z, x + 14, 1.6, z)) best = [x, z];
    }
    G.game.tp(best[0], 12, best[1], -Math.PI / 2, 0); G.flashlight.on = true;
  });
  for (const d of [0, 0.5, 1]) {
    await ev((d) => new Promise((r) => { const G = __G; G.heart.forced = d; let n = 0; const f = () => { if (++n > 12) { G.heart.forced = d; r(); } else requestAnimationFrame(f); }; f(); }), d);
    // land on a beat so the pulse shows
    await ev(() => new Promise((r) => { const H = __G.heart.clock; const f = () => { const p = H.pulse(0.05); if (p > 0.85) r(); else requestAnimationFrame(f); }; setTimeout(r, 1500); f(); }));
    const i = await ev(() => { const U = __G.renderer.uniforms; return [U.tunnel.value.toFixed(2), U.tpulse.value.toFixed(2), Math.round(__G.heart.clock.bpm)]; });
    console.log(name, d, 'tunnel/pulse/bpm', i.join('/'));
    await shot(`tunnel-vision-${name}-${d}`);
  }
  await close();
}
process.exit(0);
