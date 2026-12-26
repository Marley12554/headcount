// The kill's blare as the running game plays it: catches you, then Clyde, in real time with the sound on, records what
// comes out of the mixer, and checks when the blare starts, that it holds on past the black, where it stops, and that
// it's the only thing heard there.   usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/blare.mjs [folder for the recordings, .f32]
import { open } from './harness.mjs';
import fs from 'fs';
const { ev, page, close } = await open({ w: 320, h: 180 }); let bad = 0; const must = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
await page.mouse.click(100, 100);
await ev(async () => {
  const G = __G; G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.director.cool = 1e9; G.game.powerOn();
  if (!G.audio.ok) G.audio.init(); await G.audio.ctx.resume(); await new Promise((r) => setTimeout(r, 1500));
  const A = G.audio, ctx = A.ctx, sp = ctx.createScriptProcessor(4096, 2, 1), R = window.__rec = { on: false, L: [], t0: 0 }; A.master.connect(sp); sp.connect(ctx.destination);
  sp.onaudioprocess = (e) => { if (!R.on) return; if (!R.L.length) R.t0 = e.playbackTime - 4096 / ctx.sampleRate; const a = e.inputBuffer.getChannelData(0), b = e.inputBuffer.getChannelData(1), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = (a[i] + b[i]) / 2; R.L.push(o); };
  const bl = A.blare.bind(A), be = A.blareEnd.bind(A); window.__ev = []; A.blare = (o) => { __ev.push(['blare', ctx.currentTime, o && o.pos ? 'from a place' : 'in your ears']); bl(o); }; A.blareEnd = (w, f) => { __ev.push(['end in', ctx.currentTime, w ?? 0.49]); be(w, f); };
});
console.log('sound', await ev(() => __G.audio.ctx.state + ', clip ' + (__G.audio.tsBufs.blare ? __G.audio.tsBufs.blare.duration.toFixed(2) + ' s' : 'MISSING')));
const run = async (who) => {
  await ev((who) => { const G = __G, mo = G.monster, B = mo.brain, pa = G.partner; G.state = 'play'; G.ui.fadeBlack(0, 0); __ev.length = 0; __rec.L = []; __rec.on = true;
    G.game.tp(12, 0, 20.7, -Math.PI / 2, 0); mo.active = true; mo.appear(0, 13, 20.7, -Math.PI / 2); B.where = 'floor';
    if (who === 'you') { if (pa) pa.enable(false); mo.kill(); } else { pa.enable(true); pa.place ? pa.place(16, 0, 20.7) : pa.pos.set(16, 0, 20.7); mo.appear(0, 17, 20.7, 0); mo.takePartner(pa); } }, who);
  await page.waitForTimeout(5500);
  const r = await ev(() => { __rec.on = false; const n = __rec.L.reduce((a, b) => a + b.length, 0), o = new Float32Array(n); let k = 0; for (const b of __rec.L) { o.set(b, k); k += b.length; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { s: btoa(s), t0: __rec.t0, sr: __G.audio.ctx.sampleRate, ev: __ev, st: __G.state }; });
  const b = Buffer.from(r.s, 'base64'), x = new Float32Array(b.buffer, b.byteOffset, b.length / 4); if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/live-${who}-${r.sr}.f32`, b);
  const a = r.ev.find((e) => e[0] === 'blare'), d = r.ev.filter((e) => e[0] === 'end in').find((e) => e[1] > a[1] + 0.2); must(!!a && !!d, `${who}: the blare plays, ${a && a[2]}`); if (!a || !d) return;
  // (the lows taken off: your own heart thumps on through Clyde's)
  const h = new Float32Array(x.length); for (let i = 2; i < x.length; i++) h[i] = (x[i] - 2 * x[i - 1] + x[i - 2]) * 6;
  const lev = (p, q) => { let s = 0, i0 = Math.round((p - r.t0) * r.sr), i1 = Math.round((q - r.t0) * r.sr); for (let i = i0; i < i1; i++) s += (h[i] || 0) ** 2; return +(10 * Math.log10(s / (i1 - i0) + 1e-9)).toFixed(1); };
  const D = d[1], S = a[1], v = { before: lev(S - 0.3, S - 0.05), 'scream': lev(S + 0.1, D), 'after the death': lev(D + 0.03, D + 0.28), 'just before it stops': lev(D + 0.3, D + 0.46), 'stopped': lev(D + 0.68, D + 0.76), 'the drop': lev(D + 0.8, D + 1.1) };
  console.log(`${who}: death ${(D - S).toFixed(2)} s into the blare; dB ${JSON.stringify(v)}`);
  must(D - S > 0.5 && D - S < 1.2, `${who}: dies during it (0.6 s in; later here only if this machine drops frames)`); must(v['just before it stops'] > v.scream - 3, `${who}: still full just before it stops`); must(v.stopped < v.scream - 9, `${who}: stops 0.55 s after the death`);
  await page.waitForTimeout(2500);
};
await run('you'); await run('Clyde');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
