// The player's own breathing when winded: rendered as sample math, one breath at a time, so no two are the
// same. Air through an open mouth: noise shaped by the mouth and throat (a few broad formants), a slow rise
// and fall, a little turbulence, and at the hardest a faint voiced edge on the way out. Close to the ears,
// dry, never a rhythmic chuff.
import { Biquad } from './steps.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// inhale: true for the draw in, false for the push out. effort 0..1. returns a Float32Array
export function renderBreath(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const d = dur || (inhale ? rnd(0.5, 0.68) : rnd(0.62, 0.85)) * (1 - effort * 0.12);
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  // the mouth: an open 'h' as the air goes out, thinner and higher coming in
  const F = inhale
    ? [[rnd(1500, 1800), 2.2, 0.8], [rnd(2600, 3000), 3.0, 0.55], [rnd(800, 950), 2.5, 0.35]]
    : [[rnd(620, 760), 2.0, 1.0], [rnd(1150, 1350), 2.6, 0.65], [rnd(2400, 2800), 3.2, 0.32]];
  const bands = F.map(([f, q, l]) => ({ bp: new Biquad('bp', f, q, sr), l }));
  const hp = new Biquad('hp', inhale ? 420 : 260, 0.7, sr), lp = new Biquad('lp', inhale ? 6500 : 4800, 0.7, sr), lp2 = new Biquad('lp', 5500, 0.7, sr);
  // turbulence: a slow random wobble in how hard the air moves
  const tb = new Biquad('lp', 14, 0.7, sr);
  // a faint voiced edge on the hardest exhales: glottal pulses, low, through the same mouth
  const voiced = !inhale && effort > 0.55 ? (effort - 0.55) * 0.18 : 0;
  let f0 = rnd(108, 128), ph = 0;
  const vb = [new Biquad('bp', F[0][0], 4, sr), new Biquad('bp', F[1][0], 5, sr)];
  for (let i = 0; i < n; i++) {
    const u = i / n;
    // in: rises slowly, cut off near the top. out: quick start, long easing tail
    const env = inhale ? Math.sin(Math.PI * Math.pow(u, 1.35)) ** 1.25 : Math.sin(Math.PI * Math.pow(u, 0.5)) ** 1.6;
    const w = Math.random() * 2 - 1;
    let x = 0;
    for (const b of bands) x += b.bp.run(w) * b.l;
    x += w * 0.06; // a little unshaped air
    const tur = 1 + tb.run((Math.random() * 2 - 1) * 9) * 0.22;
    let y = hp.run(x) * tur;
    if (voiced) {
      ph += f0 / sr; if (ph >= 1) ph -= 1; f0 *= 0.99998;
      const g = ph < 0.4 ? Math.sin(Math.PI * ph / 0.4) ** 2 : 0;
      y += (vb[0].run(g) * 1.0 + vb[1].run(g) * 0.5) * voiced * Math.sin(Math.PI * Math.min(1, u * 1.4)) * 3;
    }
    out[i] = lp2.run(lp.run(y)) * env;
  }
  // level: by effort; the draw in is a little quieter than the push out
  let e = 0; for (let i = 0; i < n; i++) e += out[i] * out[i];
  const g = (inhale ? 0.026 : 0.031) * (0.6 + effort * 0.55) / Math.sqrt(e / n + 1e-9);
  const fade = Math.floor(0.012 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1);
  return out;
}
