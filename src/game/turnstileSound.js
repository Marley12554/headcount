// The tripod turnstile's sounds, rendered from sample math (no DOM), so the game and the offline previews use
// the same code. What a subway turnstile actually makes is a ratchet: as the arm goes round, a heavy steel pawl
// is lifted by each tooth of a big ratchet wheel and slams back down on the next, a dense run of hard "clacks"
// like a roller-coaster chain lift. When the arm reaches its next stop the indexing pawl drops into its notch:
// one last ratchet click, a little heavier. There is no thud and no ringing clang.
//  tick:  one tooth of the ratchet
//  index: the last click as the arm lands on its stop
import { Biquad } from './steps.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

// add a damped ring (a mode of the metal) starting at t0 seconds
function ring(out, sr, t0, f, decay, amp, attack = 0.0008) {
  const i0 = Math.floor(t0 * sr), n = Math.min(out.length - i0, Math.floor(decay * 7 * sr));
  const ph = Math.random() * TAU, w = TAU * f / sr, na = Math.max(1, attack * sr);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / na) * Math.exp(-i / (decay * sr));
    out[i0 + i] += amp * env * Math.sin(ph + w * i);
  }
}
// a filtered noise burst (the contact itself)
function burst(out, sr, t0, dur, amp, type, f, q) {
  const i0 = Math.floor(t0 * sr), n = Math.min(out.length - i0, Math.floor(dur * 6 * sr));
  const bq = new Biquad(type, f, q, sr);
  for (let i = 0; i < n; i++) out[i0 + i] += amp * Math.exp(-i / (dur * sr)) * bq.run(Math.random() * 2 - 1);
}
function finish(out, peak) {
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < out.length; i++) out[i] *= peak / m;
  // a short fade so nothing clicks at the end
  const f = Math.min(out.length, 256); for (let i = 0; i < f; i++) out[out.length - 1 - i] *= i / f;
  return out;
}

// one pawl strike: a hard steel-on-steel contact (short, bright, broadband), the weight of the parts behind it
// (a short low-mid knock, the housing, not a boom), a few short inharmonic modes of the cast wheel and pawl, and
// the pawl bouncing once a few ms later, which gives the "clack" its double edge
function strike(out, sr, t0, a, p, heavy) {
  const L = heavy ? 1.3 : 1;
  burst(out, sr, t0, 0.0008, 0.9 * a, 'bp', 3600 * p, 0.6); // the contact
  burst(out, sr, t0, 0.003 * L, 1.1 * a, 'bp', 1500 * p, 0.7); // the bite of the steel
  burst(out, sr, t0, 0.005 * L, 0.5 * a, 'bp', 700 * p, 0.8); // the housing taking it
  for (const [f, d, amp] of [[290, 0.014, 0.3], [610, 0.014, 0.3], [980, 0.012, 0.36], [1470, 0.009, 0.34], [2130, 0.007, 0.26], [2980, 0.005, 0.16]]) ring(out, sr, t0, f * p * rnd(0.98, 1.02), d * L, amp * a, 0.0003);
  const tb = t0 + rnd(0.0045, 0.0075); // the bounce
  burst(out, sr, tb, 0.0007, 0.4 * a, 'bp', 3200 * p, 0.7);
  burst(out, sr, tb, 0.0025, 0.4 * a, 'bp', 1400 * p, 0.8);
}

export function renderTurnstile(sr, kind = 'index') {
  const p = rnd(0.94, 1.06); // each one a touch different
  if (kind === 'tick') {
    const out = new Float32Array(Math.floor(sr * 0.11));
    strike(out, sr, 0.001, 1, p, false);
    return finish(out, rnd(0.6, 0.72));
  }
  const out = new Float32Array(Math.floor(sr * 0.16));
  strike(out, sr, 0.001, 1, p * 0.96, true);
  return finish(out, rnd(0.86, 0.94));
}
