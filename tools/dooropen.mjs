// How smoothly the stair doors open: every frame timed (drawn, and waited for) before and while a door swings, for
// both stairwells on the lobby, the basement and the floor over the lobby, from the floor's side and from the landing. A short stand-in for audit's "hitch"
// section, which is too slow for a machine without a graphics card. Software rendering: compare the doors with each
// other and with the same view standing still, not with a phone.
// usage: npm run dev && CHROME_PATH=... node tools/dooropen.mjs        (about a minute; run it on its own)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 240, h: 136 });
await ev(() => { const G = __G; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.game.powerOn(); G.world.floors.get(0).sealInstant(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false); G.flashlight.on = true;
  const F = G.world.ext.forest; if (F) for (const m of F.meshes) m.visible = false; // (the woods, seen from the lobby, are most of the time)
  const gl = G.renderer.r.getContext(), px = new Uint8Array(4);
  window.__fr = () => { const t = performance.now(); G.game.frame(1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }; });
let bad = 0; const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const id of ['A', 'B']) for (const L of [0, -1, 1]) for (const from of ['floor', 'landing']) {
  const r = await ev(([id, L, from]) => {
    const G = __G, s = G.world.stairs.find((q) => q.id === id), P = s.place, d = s.door(L), info = G.renderer.r.info;
    d.setAngle(0); const [x, z] = from === 'floor' ? [P.floorPt[0] + P.out * 0.6, P.floorPt[1]] : [P.landPt[0] - P.out * 0.5, P.landPt[1]];
    G.game.tp(x, L * 4, z, (from === 'floor' ? 1 : -1) * P.out * Math.PI / 2, 0); for (let i = 0; i < 5; i++) __fr();
    const before = []; for (let i = 0; i < 5; i++) before.push(__fr());
    const p0 = info.programs.length, t0 = info.memory.textures; d.open(x, z); const during = []; for (let i = 0; i < 16; i++) during.push(__fr());
    for (let i = 0; i < 6; i++) __fr(); const after = []; for (let i = 0; i < 5; i++) after.push(__fr());
    const o = { before, during, after, progs: info.programs.length - p0, tex: info.memory.textures - t0 }; d.setAngle(0); return o;
  }, [id, L, from]);
  const b = med(r.before), a = med(r.after), m = Math.max(...r.during), jump = m / Math.max(a, b); if (r.progs || r.tex) bad++;
  console.log(`Stair ${id} ${['L ', 'B1', 'B2'][-L]} from the ${from.padEnd(7)}: shut ${b.toFixed(0)} ms a frame, open ${a.toFixed(0)}, longest while opening ${m.toFixed(0)} (${jump.toFixed(1)}x), new shaders ${r.progs}, new textures ${r.tex}`);
}
console.log(bad ? `${bad} FAILED: something was compiled or uploaded as the door opened` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
