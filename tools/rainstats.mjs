// Rain texture statistics: kurtosis and crest factor (how spiky), and how much the level jumps 10 ms to 10 ms.
// A smooth wash sits near noise (kurtosis about 3 or below, crest under 5).
import fs from 'fs';
const grab = (src) => { const i = src.indexOf('export function makeRain'); const j = src.indexOf('function makeIR('); return src.slice(i, j).replace('export function makeRain', 'return function makeRain'); };
const mk = (file) => new Function(grab(fs.readFileSync(file, 'utf8')))();
const sr = 48000;
const ctx = { sampleRate: sr, createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
const stat = (name, d) => {
  let m2 = 0, m4 = 0, pk = 0; for (const x of d) { m2 += x * x; m4 += x ** 4; pk = Math.max(pk, Math.abs(x)); } m2 /= d.length; m4 /= d.length;
  const w = 480, rs = []; for (let i = 0; i + w < d.length; i += w) { let e = 0; for (let k = 0; k < w; k++) e += d[i + k] ** 2; rs.push(Math.sqrt(e / w)); }
  const mu = rs.reduce((a, b) => a + b) / rs.length, sd = Math.sqrt(rs.reduce((a, b) => a + (b - mu) ** 2, 0) / rs.length);
  console.log(name.padEnd(14), 'kurtosis', (m4 / m2 / m2).toFixed(1), ' crest', (pk / Math.sqrt(m2)).toFixed(1), ' 10ms-level variation', (sd / mu).toFixed(2));
};
// usage: node tools/rainstats.mjs [path to an older audio.js to compare]
const old = process.argv[2];
if (old) stat('previous', mk(old)(ctx, 6).getChannelData());
const f = mk(new URL('../src/game/audio.js', import.meta.url));
stat('new woods', f(ctx, 8, 'woods').getChannelData());
stat('new glass', f(ctx, 6, 'glass').getChannelData());
const wn = new Float32Array(sr * 6).map(() => Math.random() * 2 - 1); stat('white noise', wn);
