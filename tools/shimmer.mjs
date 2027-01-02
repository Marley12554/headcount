// do small far lights hold still? The camera drifts as it does behind the title, a twelfth of a second a step, and every far lamp is
// watched at a real screen's own pixels (a window on to a 2503 x 1257 picture): how much of its light there is from one frame to the next.
// A lamp thinner than a pixel used to come and go as it crossed from one row to the next, its glow with it ("a red white and blue dash ... it's
// jittering", the user, Jan 2027).   npm run dev; node tools/shimmer.mjs [pictures: a tag] [frames=16]
import { open } from './harness.mjs';
import fs from 'fs';
const tag = process.argv.find((a) => /^pic=/.test(a))?.slice(4), N = +(process.argv.find((a) => /^frames=/.test(a))?.slice(7) || 16);
const { page, ev, close } = await open({ w: 320, h: 240 });
await ev(() => { const r = __G.renderer, o = r.render.bind(r); window.__one = o; r.render = () => {}; r.uniforms.grain.value = 0; __G.game.frame0 = __G.game.frame; __G.game.frame = () => {}; });
// where the camera is: behind the title, and stood in the two car parks and on the drive
const VIEWS = [['title', null, 47], ['the lot', [-20, 1.65, -30], [-25, 5, 25]], ['the drive', [20, 1.65, -24], [-25, 6, 9]]].filter((v) => !process.argv[2] || !/^view=/.test(process.argv[2]) || v[0] === process.argv[2].slice(5));
let bad = 0;
for (const [name, at, look] of VIEWS) {
  const r = await ev(async ([at, look, N, pic]) => {
    const g = __G.game, cam = __G.cam, V = __G.THREE.Vector3, W = 2503, H = 1257, w = 320, h = 240, gl = __G.renderer.r.getContext(), out = [];
    const put = (i) => {
      if (!at) { g.titleT = look + i / 12; g.titleCam(0); } else { cam.position.set(at[0] + i * 0.05, at[1] + Math.sin(i * 0.4) * 0.03, at[2]); cam.up.set(0, 1, 0); cam.lookAt(...look); cam.updateMatrixWorld(); }
      cam.aspect = W / H;
    };
    const lamps = __G.world.ext.lampHeads || [[-25.55, 7.19, 9], [-22.45, 7.19, -9], [-22.45, 7.19, 25], [44, 6.79, -28.25]];
    put(0);
    for (const L of lamps) {
      cam.clearViewOffset(); cam.updateProjectionMatrix(); const p = new V(...L), d = p.distanceTo(cam.position), q = p.clone().project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
      if (q.z > 1 || X < 20 || X > W - 20 || Y < 20 || Y > H - 20 || d < 18 || d > 110) continue;
      const ox = Math.round(X - w / 2), oy = Math.round(Y - h / 2), E = [], hi = []; let url;
      for (let i = 0; i < N; i++) {
        put(i); cam.setViewOffset(W, H, ox, oy, w, h); __G.world.update(0); __one(__G.scene, cam, 5);
        const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
        let s = 0, m = 0; for (let y = h / 2 - 50; y < h / 2 + 50; y++) for (let x = w / 2 - 50; x < w / 2 + 50; x++) { const k = (y * w + x) * 4, l = b[k] + b[k + 1] + b[k + 2]; s += l; if (l > m) m = l; } E.push(s / 1e4); hi.push(m);
        if (pic && i % 5 === 0) { url = url || []; url.push(__G.renderer.r.domElement.toDataURL()); }
      }
      if (Math.max(...hi) < 120) continue; // (behind something)
      // how much it jumps from one frame to the next, against how bright it is
      const mean = E.reduce((a, b) => a + b) / N, jump = Math.max(...E.slice(1).map((e, i) => Math.abs(e - E[i]))) / mean, pk = Math.max(...hi.slice(1).map((e, i) => Math.abs(e - hi[i]))) / 765;
      out.push({ E, L, d, X, Y, mean, jump, pk, url });
    }
    cam.clearViewOffset(); return out;
  }, [at, look, N, !!tag]);
  for (const o of r) {
    const ok = o.jump < 0.12 && o.pk < 0.25; if (!ok) bad++;
    if (!ok) console.log('  ', o.E.map((e) => e.toFixed(1)).join(' '));
    console.log(`${ok ? 'ok' : 'FAIL'}: ${name}, lamp at ${o.L.map((v) => v.toFixed(1))} ${o.d.toFixed(0)} m off, screen ${o.X.toFixed(0)},${o.Y.toFixed(0)}: light ${o.mean.toFixed(1)}, jumps ${(o.jump * 100).toFixed(0)}% from one frame to the next, its brightest point ${(o.pk * 100).toFixed(0)}%`);
    if (tag) o.url.forEach((u, i) => fs.writeFileSync(`shots/shim-${tag}-${name.replace(/\W+/g, '')}-${o.L[0]}-${i}.png`, Buffer.from(u.split(',')[1], 'base64')));
  }
}
await close();
