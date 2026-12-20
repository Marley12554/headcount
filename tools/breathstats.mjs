// the player's breathing, measured offline: how fast each breath swells (10% to 90% of its peak level, slow
// is soft), its peak over its average (a gasp is peaky), where its sound sits (spectral centroid, a gasp
// sits high) and how loud it is. usage: node tools/breathstats.mjs [an older breath.js to compare]
import fs from 'fs';
import path from 'path';
const sr = 48000;
const load = async (file) => {
  const tmp = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src', 'game', '.breath-compare.mjs');
  fs.writeFileSync(tmp, fs.readFileSync(file, 'utf8'));
  try { return (await import(tmp + '?' + Date.now())).renderBreath; } finally { fs.unlinkSync(tmp); }
};
const stats = (render, inhale) => {
  const rise = [], crest = [], cent = [], rms = [], voice = [];
  for (let k = 0; k < 40; k++) {
    const x = render(sr, { inhale, effort: 0.25 + (k % 4) * 0.25 });
    const w = 480, env = [];
    for (let i = 0; i + w < x.length; i += w) { let e = 0; for (let j = 0; j < w; j++) e += x[i + j] ** 2; env.push(Math.sqrt(e / w)); }
    const pk = Math.max(...env), a = env.findIndex((v) => v > pk * 0.1), b = env.findIndex((v) => v > pk * 0.9);
    rise.push((b - a) * w / sr * 1000);
    let m2 = 0, p = 0; for (const v of x) { m2 += v * v; p = Math.max(p, Math.abs(v)); } m2 /= x.length;
    crest.push(p / Math.sqrt(m2)); rms.push(20 * Math.log10(Math.sqrt(m2)));
    // centroid via zero-crossing rate (a cheap stand-in that tracks it for noise)
    let zc = 0; for (let i = 1; i < x.length; i++) if ((x[i] > 0) !== (x[i - 1] > 0)) zc++;
    cent.push(zc / 2 / (x.length / sr));
    // voice: in the first half of a breath, the strongest normalised autocorrelation at a lag of a voice's
    // pitch (80 to 220 Hz). Noise gives ~0.1, a breathy "huh" well over 0.3
    const h = x.subarray(0, x.length >> 1);
    let best = 0, e0 = 0; for (const v of h) e0 += v * v;
    for (let L = Math.floor(sr / 220); L <= Math.ceil(sr / 80); L++) { let c = 0; for (let i = L; i < h.length; i++) c += h[i] * h[i - L]; best = Math.max(best, c / (e0 + 1e-12)); }
    voice.push(best);
  }
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length, min = (a) => Math.min(...a);
  return `rise ${avg(rise).toFixed(0)} ms (fastest ${min(rise).toFixed(0)}), crest ${avg(crest).toFixed(1)}, centre ~${avg(cent).toFixed(0)} Hz, level ${avg(rms).toFixed(1)} dBFS, voice ${avg(voice).toFixed(2)}`;
};
const old = process.argv[2];
if (old) { const r = await load(old); console.log('previous in  ', stats(r, true)); console.log('previous out ', stats(r, false)); }
const r = await load(new URL('../src/game/breath.js', import.meta.url).pathname);
console.log('now in       ', stats(r, true)); console.log('now out      ', stats(r, false));
