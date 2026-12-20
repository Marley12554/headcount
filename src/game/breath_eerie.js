// The player breathing as it was before 2026-12-20: filtered noise with no voice in it. The user's tester heard
// it as 'what is that?' and the user as something close to breathing but inhuman and wrong, like the monster.
// Not used by the game; kept on the user's word in case it's wanted for something else.
// The player's own breathing when winded: rendered as sample math, one breath at a time, so no two are the
// same. Air through an open mouth: noise shaped by the mouth and throat (a few broad formants), a slow rise
// and fall, a little turbulence, and at the hardest a faint voiced edge on the way out. Close to the ears,
// dry, never a rhythmic chuff.
import { Biquad } from './steps.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// inhale: true for the draw in, false for the push out. effort 0..1. returns a Float32Array
export function renderBreathEerie(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const d = dur || (inhale ? rnd(0.62, 0.9) : rnd(0.65, 0.95)) * (1 - effort * 0.12);
  // now and then the air goes through the nose as well: duller, lower, softer
  const nose = Math.random() < 0.3 + (1 - effort) * 0.3;
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  // the mouth: an open 'h' as the air goes out, thinner and higher coming in
  // (the draw in used to sit high, 1.5 to 3 kHz, with a hard cut at the top: a gasp, which read as fright)
  const F = inhale
    ? [[rnd(880, 1080), 1.7, 0.8], [rnd(1650, 1950), 2.2, 0.42], [rnd(2700, 3000), 3.0, 0.12]]
    : [[rnd(620, 760), 2.0, 1.0], [rnd(1150, 1350), 2.6, 0.65], [rnd(2400, 2800), 3.2, 0.32]];
  if (nose) { F[0][0] *= 0.8; F[1][2] *= 0.6; F[2][2] *= 0.4; F.push([rnd(420, 520), 3.5, 0.5]); }
  const bands = F.map(([f, q, l]) => ({ bp: new Biquad('bp', f, q, sr), l }));
  const hp = new Biquad('hp', inhale ? 300 : 240, 0.7, sr), lp = new Biquad('lp', nose ? 2800 : inhale ? 3800 : 4600, 0.7, sr), lp2 = new Biquad('lp', 5000, 0.7, sr);
  // turbulence: a slow random wobble in how hard the air moves
  const tb = new Biquad('lp', 14, 0.7, sr);
  // a faint voiced edge on the hardest exhales: glottal pulses, low, through the same mouth
  const voiced = !inhale && effort > 0.55 ? (effort - 0.55) * 0.18 : 0;
  let f0 = rnd(108, 128), ph = 0;
  const vb = [new Biquad('bp', F[0][0], 4, sr), new Biquad('bp', F[1][0], 5, sr)];
  for (let i = 0; i < n; i++) {
    const u = i / n;
    // in: swells slowly and eases off, never snatched. out: a soft start, a long easing tail
    const env = inhale ? Math.sin(Math.PI * Math.pow(u, 1.6)) ** 2.0 : Math.sin(Math.PI * Math.pow(u, 0.72)) ** 1.8;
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
  const g = (inhale ? 0.012 : 0.017) * (nose ? 0.75 : 1) * (0.6 + effort * 0.55) / Math.sqrt(e / n + 1e-9);
  const fade = Math.floor(0.03 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1);
  return out;
}
