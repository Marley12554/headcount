// The sound of the countdown (render/tape.js is its look): an old television between channels, a tape between recordings.
// A low, even hush with a slow waver in it, and a soft thump as each number comes. Nothing sharp and nothing that crackles:
// the first one did, and sounded like something frying (the user, Dec 2026). Made here once, the first time it's wanted. It's
// only ever heard by you: it isn't a noise in the building.
//   top: where the hiss starts to fall away (twice over, so there's next to nothing left an octave or two up)
export const HUSH = { soft: { top: 850, rms: 0.017, thump: 0.055 }, bright: { top: 2300, rms: 0.017, thump: 0.055 } };
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// low-pass, 12 dB an octave, with no bump at the corner; and a one-pole high-pass
const low = (sr) => { let a = 0, b = 0; return (x, f) => { const k = 1 - Math.exp(-6.2832 * f / sr); a += k * (x - a); b += k * (a - b); return b; }; };
const high = (sr, f) => { const k = Math.exp(-6.2832 * f / sr); let p = 0, y = 0; return (x) => { y = k * (y + x - p); p = x; return y; }; };
const level = (d, rms) => { let s = 0; for (const v of d) s += v * v; const k = rms / Math.sqrt(s / d.length); for (let i = 0; i < d.length; i++) d[i] *= k; return d; };

export function hush(sr, { top, rms }, sec = 4) {
  const r = rng(11), over = Math.floor(sr * 0.4), N = Math.floor(sr * sec), M = N + over, x = new Float32Array(M), f = low(sr), g = low(sr), h = high(sr, 160);
  // (the waver goes round a whole number of times in the loop, so it meets itself)
  for (let i = 0; i < M; i++) { const t = i / N * 6.2832, w = Math.sin(t * 3) * 0.6 + Math.sin(t * 5 + 1.3) * 0.4; x[i] = h(g(f(r() * 2 - 1, top * (1 + 0.14 * w)), top * 2.5)) * (1 + 0.10 * w); }
  const out = new Float32Array(N); for (let i = 0; i < N; i++) { const k = i < over ? i / over : 1; out[i] = x[i] * Math.sqrt(k) + (i < over ? x[N + i] * Math.sqrt(1 - k) : 0); }
  return level(out, rms);
}
// the head catching the tape: a low, round knock with a breath of the hush in it. (Its upper note is what a phone can play)
export function thump(sr, { top, thump: rms }, sec = 0.2) {
  const r = rng(5), N = Math.floor(sr * sec), out = new Float32Array(N), f = low(sr); let a = 0, b = 0;
  for (let i = 0; i < N; i++) {
    const t = i / sr, k = Math.min(1, t / 0.008), up = k * k * (3 - 2 * k), end = Math.min(1, (N - i) / (sr * 0.04));
    a += 6.2832 * (82 + 60 * Math.exp(-t / 0.03)) / sr; b += 6.2832 * (250 + 70 * Math.exp(-t / 0.03)) / sr;
    out[i] = up * end * (Math.sin(a) * Math.exp(-t / 0.055) + 0.42 * Math.sin(b) * Math.exp(-t / 0.032) + f(r() * 2 - 1, top * 0.8) * 1.3 * Math.exp(-t / 0.05));
  }
  return level(out, rms);
}
