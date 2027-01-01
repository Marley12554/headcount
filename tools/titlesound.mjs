// What the title's theme really sounds like from the tap on: how soon it's heard, how loud, and how much of that is where a phone's
// speaker plays (over 200 Hz). Recorded after everything else, as it leaves for the speaker.
//   NO_DRAW=1 node tools/titlesound.mjs [file for the recording, .f32, stereo] [seconds]
import fs from 'fs'; import { open } from './harness.mjs';
const SEC = +(process.argv[3] || 14), { page, ev, close } = await open({ w: 640, h: 360, query: 'tap' });
await ev(() => {
  const A = __G.audio, init = A.init.bind(A), R = window.__rec = { L: [], tap: 0, pcm: 0 };
  addEventListener('pointerdown', () => { R.tap = R.tap || performance.now(); R.pcm = A.themePcm ? 1 : 0; }, true);
  A.init = () => { const had = A.ok; init(); if (had) return; const c = A.ctx, sp = c.createScriptProcessor(16384, 2, 1); A.gate.connect(sp); sp.connect(c.destination); R.sr = c.sampleRate;
    sp.onaudioprocess = (e) => { R.L.push([e.playbackTime - 32768 / c.sampleRate, e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice()]); }; };
});
await page.mouse.click(320, 180); await page.waitForTimeout(SEC * 1000 + 800);
const r = await ev(() => { const R = window.__rec, c = __G.audio.ctx, off = performance.now() / 1000 - c.currentTime, n = R.L[0][1].length, x = new Float32Array(R.L.length * n * 2); R.L.forEach(([, a, b], k) => { for (let i = 0; i < n; i++) { x[2 * (k * n + i)] = a[i]; x[2 * (k * n + i) + 1] = b[i]; } });
  const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { s: btoa(s), sr: R.sr, at: R.L[0][0] + off - R.tap / 1000, pcm: R.pcm, err: 0 }; });
const b = Buffer.from(r.s, 'base64'); if (process.argv[2]) { fs.writeFileSync(process.argv[2], b); fs.writeFileSync(process.argv[2] + '.json', JSON.stringify({ sr: r.sr, at: r.at })); }
const x = new Float32Array(b.buffer, b.byteOffset, b.length / 4), N = x.length / 2, dB = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1);
// over 200 Hz: two steps of a plain high pass
const hp = (() => { const w = 2 * Math.PI * 200 / r.sr, a = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + a; return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - a) / a0]; })();
const hi = new Float32Array(x.length); for (let ch = 0; ch < 2; ch++) for (let pass = 0; pass < 2; pass++) { const y = pass ? hi.slice() : x; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = ch; i < x.length; i += 2) { const v = hp[0] * y[i] + hp[1] * x1 + hp[2] * x2 - hp[3] * y1 - hp[4] * y2; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; hi[i] = v; } }
const lev = (y, a, c) => { let e = 0; const i0 = Math.max(0, Math.floor(a * r.sr)) * 2, i1 = Math.min(N, Math.floor(c * r.sr)) * 2; for (let i = i0; i < i1; i++) e += y[i] * y[i]; return dB(Math.sqrt(e / Math.max(1, i1 - i0))); };
let heard = -1; for (let t = 0; t < N / r.sr; t += 0.02) if (lev(hi, t, t + 0.05) > -35) { heard = t; break; }
let pk = 0, step = 0; for (let i = 0; i < x.length; i++) { pk = Math.max(pk, Math.abs(x[i])); if (i > 1 && (i >> 1) % 16384) step = Math.max(step, Math.abs(x[i] - x[i - 2])); }
const say = (ok, t, m = '') => console.log(`${ok ? '  ok  ' : 'FAIL  '}${t} ${m}`), after = heard < 0 ? 99 : heard + r.at, lo = lev(hi, 1, SEC);
console.log(JSON.stringify({ madeBeforeTheTap: !!r.pcm, soundOnAfterTap: +r.at.toFixed(2), levelBySecondOver200: [...Array(Math.floor(N / r.sr)).keys()].map((t) => lev(hi, t, t + 1)) }));
say(after < 0.7, 'heard (over 200 Hz, past -35 dB) within 0.7 s of the tap', after.toFixed(2) + ' s');
say(lo > -22, 'loud enough where a phone can play it', `${lo} dB over 200 Hz, ${lev(x, 1, SEC)} in all`); say(pk < 0.93, 'nothing reaches the limiter', pk.toFixed(2)); say(step < 0.1, 'no click', step.toFixed(3));
await close(); process.exit();
