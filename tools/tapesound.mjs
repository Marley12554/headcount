// The countdown's hush: on while it counts, a soft thump at each number, off the moment play goes on, or you pause again, or
// Restart. Follows the volume setting, goes nowhere near the monster's or Clyde's ears, and makes the count no longer.
// usage: npm run dev && CHROME_PATH=... node tools/tapesound.mjs
import { open } from './harness.mjs';
const { ev, page, close } = await open({ w: 320, h: 180, query: 'save' });
let bad = 0; const must = (ok, s) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${s}`); };
await ev(() => {
  const G = __G, g = G.game, A = G.audio; window.requestAnimationFrame = () => 0; G.renderer.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); };
  A.init(); document.getElementById('startBtn').click(); g.startHeadless(); G.debug = false; g.paused = false; g.holdT = 0; g.tp(20, 0, 9, 0);
  window.F = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 30); }; F(5);
  window.hits = []; const src = A.src.bind(A); A.src = (b, loop, r) => { const i = (A.tapeBufs || []).indexOf(b); if (i >= 0) hits.push(i); return src(b, loop, r); };
  window.noises = 0; const N = G.noise; G.noise = (...a) => { noises++; return N.apply(G, a); }; G.input.keys = {};
});
const r = await ev(() => { const G = __G, g = G.game, A = G.audio, q = G.monster.brain.lastNoiseT, n0 = G.noises.length; g.pause(); F(3); noises = 0; const quiet = !A.tapeSrc; g.resume(); F(1); const at1 = !!A.tapeSrc; let n = 1; const on = []; while (g.holdT > 0 && n < 200) { F(1); n++; if (g.holdT > 0) on.push(!!A.tapeSrc); } const off = !A.tapeSrc, heard = noises, more = G.noises.length - n0; F(20); return { quiet, at1, n, on: on.every(Boolean), off, still: !A.tapeSrc, hits: hits.splice(0), noises: heard, more, state: A.ctx.state, out: A.tapeBufs.map((b) => b.duration) }; });
must(r.quiet, 'none in the pause menu'); must(r.at1 && r.on, 'on from the first frame of the count to the last'); must(r.off && r.still, 'off the frame play goes on, and it stays off'); must(r.n >= 89 && r.n <= 92, `three seconds, as before (${(r.n / 30).toFixed(2)})`);
must(JSON.stringify(r.hits) === '[0,1,1,1,1]', `the hush, a thump at 3, 2 and 1, a softer one as it clears (${r.hits})`); must(r.noises === 0 && r.more <= 0, 'nothing in the building hears it'); console.log(`    audio ${r.state}`);
const p = await ev(() => { const g = __G.game, A = __G.audio; g.pause(); F(1); g.resume(); F(40); const on = !!A.tapeSrc; hits.length = 0; g.pause(); F(1); const off = !A.tapeSrc; F(30); const h = hits.slice(); g.resume(); F(1); const again = !!A.tapeSrc; g.holdT = 0; F(2); return { on, off, h, again, end: !A.tapeSrc }; });
must(p.on && p.off && !p.h.length, 'paused again half way: it stops there'); must(p.again && p.end, 'and it starts over with the count');
const v = await ev(async () => { const A = __G.audio, C = A.constructor, out = []; for (const vol of [0.8, 0]) { const off = new OfflineAudioContext(1, 24000, 48000), B = Object.create(C.prototype); B.ctx = off; B.ok = true; B.master = off.createGain(); B.master.gain.value = vol; B.master.connect(off.destination); B.tapeStatic(3, true); const d = (await off.startRendering()).getChannelData(0); out.push(Math.max(...d)); } return out; });
must(v[0] > 0.01 && v[0] < 0.95 && v[1] === 0, `goes by the volume setting (${v.map((x) => x.toFixed(2))})`);
console.log(bad ? `FAILED ${bad}` : 'PASS'); await close(); process.exit(bad ? 1 : 0);
