// Rain texture statistics: kurtosis and crest factor (how spiky), and how much the level jumps 10 ms to 10 ms.
// A smooth wash sits near noise (kurtosis about 3 or below, crest under 5).
import fs from 'fs';
const grab = (src) => { const i = src.indexOf('export function makeRain'); const j0 = src.indexOf('// crickets in the woods'), j = j0 > 0 ? j0 : src.indexOf('function makeIR('); return src.slice(i, j).replace('export function makeRain', 'return function makeRain'); };
const mk = (file) => new Function(grab(fs.readFileSync(file, 'utf8')))();
const sr = 48000;
const ctx = { sampleRate: sr, createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
const stat = (name, d) => {
  let m2 = 0, m4 = 0, pk = 0; for (const x of d) { m2 += x * x; m4 += x ** 4; pk = Math.max(pk, Math.abs(x)); } m2 /= d.length; m4 /= d.length;
  const w = 480, rs = []; for (let i = 0; i + w < d.length; i += w) { let e = 0; for (let k = 0; k < w; k++) e += d[i + k] ** 2; rs.push(Math.sqrt(e / w)); }
  const mu = rs.reduce((a, b) => a + b) / rs.length, sd = Math.sqrt(rs.reduce((a, b) => a + (b - mu) ** 2, 0) / rs.length);
  // tonality: in each 1024-sample frame (Hann), the strongest bin over the median of 300 Hz to 8 kHz.
  // Noise sits near 10x; a pitched ping (a chime, a 'plip') pushes single frames far above that.
  const N = 1024, lo = Math.floor(300 * N / sr), hi = Math.floor(8000 * N / sr), ratios = [];
  for (let i = 0; i + N <= d.length; i += N) {
    const mags = [];
    for (let k = lo; k < hi; k++) { let re = 0, im = 0; for (let n = 0; n < N; n++) { const v = d[i + n] * (0.5 - 0.5 * Math.cos(2 * Math.PI * n / N)), ph = 2 * Math.PI * k * n / N; re += v * Math.cos(ph); im -= v * Math.sin(ph); } mags.push(re * re + im * im); }
    const sorted = [...mags].sort((a, b) => a - b); ratios.push(Math.max(...mags) / sorted[sorted.length >> 1]);
  }
  ratios.sort((a, b) => a - b);
  const tq = ratios[Math.floor(ratios.length * 0.99)], tmax = ratios[ratios.length - 1];
  console.log(name.padEnd(14), 'kurtosis', (m4 / m2 / m2).toFixed(1), ' crest', (pk / Math.sqrt(m2)).toFixed(1), ' 10ms-level variation', (sd / mu).toFixed(2), ' tonal peak (99th pct / worst)', tq.toFixed(0), '/', tmax.toFixed(0));
};
// usage: node tools/rainstats.mjs [path to an older audio.js to compare]
const old = process.argv[2];
if (old) stat('previous woods', mk(old)(ctx, 8, 'woods').getChannelData());
const f = mk(new URL('../src/game/audio.js', import.meta.url));
stat('new woods', f(ctx, 12, 'woods').getChannelData());
stat('new glass', f(ctx, 6, 'glass').getChannelData());
// the crickets of a clear night, at the level the game plays them outside (0.065), as a level next to the
// footsteps (about -29 dB over 60 ms in tools/audiolevels.mjs)
{
  const src = fs.readFileSync(new URL('../src/game/audio.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function makeCrickets'), src.indexOf('function makeIR(')).replace('export function makeCrickets', 'return function makeCrickets');
  const d = new Function(body)()(ctx, 14).getChannelData();
  let e = 0, pk = 0; for (const x of d) { e += x * x; pk = Math.max(pk, Math.abs(x)); }
  const db = (v) => (20 * Math.log10(v)).toFixed(1);
  let w60 = 0; const W = 2880; for (let i = 0; i + W < d.length; i += 480) { let s2 = 0; for (let k = 0; k < W; k++) s2 += d[i + k] ** 2; w60 = Math.max(w60, Math.sqrt(s2 / W)); }
  console.log('crickets       outside: average', db(Math.sqrt(e / d.length) * 0.065), 'dB, loudest 60 ms', db(w60 * 0.065), 'dB, peak', db(pk * 0.065), 'dB');
}
const wn = new Float32Array(sr * 3).map(() => Math.random() * 2 - 1); stat('white noise', wn);
