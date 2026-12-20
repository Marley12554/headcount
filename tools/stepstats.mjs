// the footsteps, measured offline per surface: where the sound sits (spectral centroid), how much of it is
// low weight (energy under 200 Hz), how peaky it is in the middle (the strongest third-octave band from
// 300 Hz to 3 kHz over the median of those bands: a narrow ring there is what sounds hollow), how long it
// lasts (to -30 dB) and how loud the heel is against the ball of the foot.
// usage: node tools/stepstats.mjs [an older steps.js to compare] ; also writes shots/steps-<label>.wav
import fs from 'fs';
import path from 'path';
const sr = 48000;
const load = async (file) => {
  const tmp = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src', 'game', '.steps-compare.mjs');
  fs.writeFileSync(tmp, fs.readFileSync(file, 'utf8'));
  try { return (await import(tmp + '?' + Date.now())).renderStep; } finally { fs.unlinkSync(tmp); }
};
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const N = 32768;
export function stats(render, surf, opts = {}) {
  const P = new Float64Array(N / 2);
  let dur = 0, ratio = 0;
  const K = 24;
  for (let k = 0; k < K; k++) {
    const x = render(sr, surf, { v: 1, run: opts.run || 0, foot: k & 1 });
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < Math.min(N, x.length); i++) re[i] = x[i];
    fft(re, im);
    for (let i = 0; i < N / 2; i++) P[i] += re[i] * re[i] + im[i] * im[i];
    // envelope: 2 ms windows
    const w = 96, env = [];
    for (let i = 0; i + w < x.length; i += w) { let e = 0; for (let j = 0; j < w; j++) e += x[i + j] ** 2; env.push(e / w); }
    const pk = Math.max(...env); let last = 0; env.forEach((v, i) => { if (v > pk * 1e-3) last = i; }); dur += last * w / sr * 1000;
    // heel against ball: the strongest 2 ms window in the first 40 ms over the strongest after
    const a = Math.max(...env.slice(0, 20)), b = Math.max(...env.slice(25, 70));
    ratio += 10 * Math.log10(a / (b + 1e-20));
  }
  const hz = (i) => i * sr / N;
  let tot = 0, cen = 0, low = 0;
  for (let i = 1; i < N / 2; i++) { const f = hz(i); if (f < 30) continue; tot += P[i]; cen += P[i] * f; if (f < 200) low += P[i]; }
  // third-octave bands 300 Hz .. 3 kHz
  const bands = [];
  for (let f = 300; f <= 3000; f *= Math.pow(2, 1 / 3)) { let e = 0; for (let i = Math.floor(f / Math.pow(2, 1 / 6) * N / sr); i < f * Math.pow(2, 1 / 6) * N / sr; i++) e += P[i]; bands.push({ f, e }); }
  const sorted = bands.map((b) => b.e).sort((a, b) => a - b), med = sorted[sorted.length >> 1], top = bands.reduce((m, b) => (b.e > m.e ? b : m));
  return { centroid: cen / tot, low: low / tot, peak: 10 * Math.log10(top.e / med), peakAt: top.f, dur: dur / K, heelToe: ratio / K };
}
export function walkWav(render, surf, file, n = 10, interval = 0.55) {
  const len = Math.ceil((n * interval + 0.6) * sr), buf = new Float32Array(len);
  for (let s = 0; s < n; s++) { const x = render(sr, surf, { v: 1, run: 0, foot: s & 1 }); const o = Math.floor((0.2 + s * interval) * sr); for (let i = 0; i < x.length && o + i < len; i++) buf[o + i] += x[i]; }
  let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v));
  const g = 0.6 / pk, pcm = Buffer.alloc(44 + len * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + len * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(sr, 24); pcm.writeUInt32LE(sr * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i] * g)) * 32767), 44 + i * 2);
  fs.writeFileSync(file, pcm);
}
if (import.meta.url === 'file://' + process.argv[1]) {
  const surfs = ['conc', 'tile', 'stone', 'carpet', 'wood', 'metal', 'asphalt', 'gravel', 'raised'];
  const show = (label, render) => {
    for (const s of surfs) {
      const r = stats(render, s);
      console.log(`${label} ${s.padEnd(8)} centre ${r.centroid.toFixed(0).padStart(5)} Hz  under 200 Hz ${(r.low * 100).toFixed(1).padStart(5)}%  mid peak ${r.peak.toFixed(1).padStart(5)} dB at ${r.peakAt.toFixed(0)} Hz  length ${r.dur.toFixed(0)} ms  heel/ball ${r.heelToe.toFixed(1)} dB`);
    }
  };
  fs.mkdirSync('shots', { recursive: true });
  if (process.argv[2]) { const r = await load(process.argv[2]); show('before', r); walkWav(r, 'conc', 'shots/steps-before-conc.wav'); }
  const r = await load(new URL('../src/game/steps.js', import.meta.url).pathname);
  show('now   ', r); walkWav(r, 'conc', 'shots/steps-now-conc.wav'); walkWav(r, 'tile', 'shots/steps-now-tile.wav');
}
