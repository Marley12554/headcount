// The sound of the countdown (render/tape.js is its look): a television between channels. Made here once, the first time
// it's wanted: a couple of seconds of static that loops, and a burst for when the tape slips. It's only ever heard by you:
// it isn't a noise in the building.
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// one-pole high-pass and low-pass, together
const band = (sr, lo, hi) => { const a = Math.exp(-6.2832 * lo / sr), b = 1 - Math.exp(-6.2832 * hi / sr); let px = 0, y = 0, z = 0; return (x) => { y = a * (y + x - px); px = x; z += b * (y - z); return z; }; };
const level = (d, rms) => { let s = 0; for (const v of d) s += v * v; const k = rms / Math.sqrt(s / d.length); for (let i = 0; i < d.length; i++) d[i] = Math.max(-0.95, Math.min(0.95, d[i] * k)); return d; };

// static: hiss, the buzz of the picture being drawn sixty times a second, a wavering level, and crackles
export function staticLoop(sr, sec = 2) {
  const r = rng(11), over = Math.floor(sr * 0.08), N = Math.floor(sr * sec), M = N + over, x = new Float32Array(M), f = band(sr, 650, 7500), g = band(sr, 900, 5000);
  let lv = 1, to = 1, pop = 0, pk = 1;
  for (let i = 0; i < M; i++) {
    if (i % Math.floor(sr / 13) === 0) to = 0.72 + r() * 0.5;
    lv += (to - lv) * 25 / sr;
    const line = (i * 59.94 / sr) % 1, buzz = line < 0.09 ? 1 : 0;
    if (r() < 26 / sr) { pop = (0.25 + r() * r()) * 5; pk = Math.exp(-1 / (sr * (0.0006 + r() * 0.0022))); }
    pop *= pk;
    const w = r() * 2 - 1;
    x[i] = f(w) * lv * (0.8 + buzz * 0.75) + g(w * pop);
  }
  const out = new Float32Array(N); for (let i = 0; i < N; i++) { const k = i < over ? i / over : 1; out[i] = x[i] * Math.sqrt(k) + (i < over ? x[N + i] * Math.sqrt(1 - k) : 0); }
  return level(out, 0.042);
}
// a slip: at once, torn into strips that each sound a little different, and easing off as the picture does
export function crackle(sr, sec = 0.26, seed = 1) {
  const r = rng(seed * 97 + 5), N = Math.floor(sr * sec), out = new Float32Array(N), f = band(sr, 380, 8000); let hold = 1, v = 0, lv = 1, next = 0, n = 0;
  for (let i = 0; i < N; i++) {
    if (i >= next) { next = i + Math.floor(sr * (0.012 + r() * 0.03)); hold = 1 + Math.floor(r() * r() * 22); lv = r() < 0.22 ? 0.12 : 0.55 + r() * 0.6; }
    if (n-- <= 0) { v = r() * 2 - 1; n = hold; }
    const k = 1 - i / N; out[i] = f(v) * lv * k * k * (3 - 2 * k) * Math.min(1, i / (sr * 0.0015));
  }
  return level(out, 0.09);
}
