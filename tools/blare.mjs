// The kill's scream as the running game plays it: it comes for you and catches you, then Clyde, in real time with the sound on. Records
// what goes to the speakers, and checks that the scream starts at the grab, that it goes on over the black and has stopped before
// you're back, and that nothing clips (its peaks stay under where the limiter starts, 0.93).
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/blare.mjs [folder for the recordings, .f32]
import { open } from './harness.mjs';
import fs from 'fs';
const { ev, page, close } = await open({ init: `window.__from = ${+(process.env.FROM || 18)}`, w: 64, h: 36 }); let bad = 0; const must = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
await page.mouse.click(100, 100);
await ev(async () => {
  const G = __G; G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.director.cool = 1e9; G.game.powerOn();
  if (!G.audio.ok) G.audio.init(); await G.audio.ctx.resume(); await new Promise((r) => setTimeout(r, 1500));
  const A = G.audio, ctx = A.ctx, sp = ctx.createScriptProcessor(4096, 2, 1), R = window.__rec = { on: false, L: [], t0: 0 }; A.gate.connect(sp); sp.connect(ctx.destination);
  sp.onaudioprocess = (e) => { if (!R.on) return; if (!R.L.length) R.t0 = e.playbackTime - 4096 / ctx.sampleRate; const a = e.inputBuffer.getChannelData(0), b = e.inputBuffer.getChannelData(1), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = (a[i] + b[i]) / 2; R.L.push(o); };
  const bl = A.blare.bind(A), be = A.blareEnd.bind(A); window.__ev = []; A.blare = (o) => { __ev.push(['blare', ctx.currentTime, o && o.pos ? 'from a place' : 'in your ears']); bl(o); }; A.blareEnd = (w, f) => { __ev.push(['end in', ctx.currentTime, w ?? 0.49]); be(w, f); };
});
console.log('sound', await ev(() => __G.audio.ctx.state + ', clip ' + (__G.audio.tsBufs.blare ? __G.audio.tsBufs.blare.duration.toFixed(2) + ' s' : 'MISSING')));
const run = async (who) => {
  await ev((who) => { const G = __G, mo = G.monster, B = mo.brain, pa = G.partner, __from = window.__from || 18; G.state = 'play'; G.ui.fadeBlack(0, 0); __ev.length = 0; __rec.L = []; __rec.on = true;
    for (const k of ['kill', 'takePartner']) { const f = mo[k]; mo[k] = function (...a) { __ev.push(['grab', G.audio.ctx.currentTime]); return f.apply(this, a); }; }
    const rs = G.game.respawn; G.game.respawn = function (...a) { __ev.push(['back', G.audio.ctx.currentTime]); return rs.apply(this, a); };
    G.game.tp(12, 0, 20.7, -Math.PI / 2, 0); mo.active = true; B.where = 'floor';
    if (who === 'you') { if (pa) pa.enable(false); mo.appear(0, __from, 20.7, -Math.PI / 2); } else { pa.enable(true); pa.place ? pa.place(16, 0, 20.7) : pa.pos.set(16, 0, 20.7); mo.appear(0, 17, 20.7, 0); mo.takePartner(pa); } }, who);
  await page.waitForTimeout(who === 'you' ? +(process.env.SECS || 11) * 1000 : 6500);
  const r = await ev(() => { __rec.on = false; const n = __rec.L.reduce((a, b) => a + b.length, 0), o = new Float32Array(n); let k = 0; for (const b of __rec.L) { o.set(b, k); k += b.length; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { s: btoa(s), t0: __rec.t0, sr: __G.audio.ctx.sampleRate, ev: __ev }; });
  const b = Buffer.from(r.s, 'base64'), x = new Float32Array(b.buffer, b.byteOffset, b.length / 4); if (process.argv[2]) { fs.writeFileSync(`${process.argv[2]}/live-${who}-${r.sr}.f32`, b); fs.writeFileSync(`${process.argv[2]}/live-${who}.json`, JSON.stringify(r.ev.map(([k, t]) => [k, t - r.t0]))); }
  const g = r.ev.find((e) => e[0] === 'grab'), a = r.ev.find((e) => e[0] === 'blare'), back = r.ev.find((e) => e[0] === 'back'); if (!must(!!g && !!a, `${who}: caught, and it screams, ${a && a[2]}`), !g || !a) return;
  const cut = (p, q) => x.subarray(Math.max(0, Math.round((p - r.t0) * r.sr)), Math.round((q - r.t0) * r.sr)), lev = (p, q) => { const c = cut(p, q); let s = 0; for (const v of c) s += v * v; return +(10 * Math.log10(s / c.length + 1e-9)).toFixed(1); }, top = (p, q) => { let m = 0; for (const v of cut(p, q)) m = Math.max(m, Math.abs(v)); return +m.toFixed(3); };
  const G0 = g[1], S = a[1], v = { chase: lev(G0 - 0.5, G0), 'first second': lev(S + 0.1, S + 1), 'over the black': lev(S + 1.4, S + 2.1), 'at 2.5 s': lev(S + 2.45, S + 2.55) }; console.log(`${who}: dB ${JSON.stringify(v)}, highest peak ${top(S, S + 2.2)}, you're back ${back ? (back[1] - G0).toFixed(2) : '-'} s after the grab`);
  must(S - G0 < (who === 'you' ? 0.05 : 1.2), `${who}: it starts ${(S - G0).toFixed(2)} s after the grab`); must(top(S + 0.06, S + (who === 'you' ? 2.2 : 3.6)) < 0.94, `${who}: nothing clips`); // (after Clyde it sees you, and the chase starts up on top of it)
  if (who === 'you') { must(v['first second'] > v.chase + 6, `you: it's ${(v['first second'] - v.chase).toFixed(1)} dB over the chase`); must(v['over the black'] > v['first second'] - 6, 'you: still screaming over the black'); must(back && back[1] - S > 2.3, 'you: it has stopped before you\'re back'); }
  await page.waitForTimeout(1500);
};
await run('you'); await run('Clyde');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
