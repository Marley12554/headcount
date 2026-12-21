// The tripod turnstile's sounds, rendered from sample math (no DOM), so the game and the offline previews use
// the same code. Two parts, as a real mechanical turnstile has them:
//  tick:  the anti-reverse pawl dropping over a ratchet tooth while the arm turns (a small, bright click)
//  index: the classic "ka-chunk" when the arm reaches its next stop: the cam roller climbs and lets go of the
//         spring (the bright "ka"), then the rotor lands in its notch against the stop (the heavy "chunk",
//         a cast hub and steel arms ringing briefly, the cabinet thudding), and a couple of parts settle after.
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
// a low thud with a little pitch drop (the cabinet and the floor taking the hit)
function thud(out, sr, t0, f, decay, amp) {
  const i0 = Math.floor(t0 * sr), n = Math.min(out.length - i0, Math.floor(decay * 6 * sr));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const k = i / sr, fk = f * (1 + 0.5 * Math.exp(-k / 0.012));
    ph += TAU * fk / sr;
    out[i0 + i] += amp * Math.min(1, i / (0.0015 * sr)) * Math.exp(-i / (decay * sr)) * Math.sin(ph);
  }
}
function finish(out, peak) {
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < out.length; i++) out[i] *= peak / m;
  // a short fade so nothing clicks at the end
  const f = Math.min(out.length, 256); for (let i = 0; i < f; i++) out[out.length - 1 - i] *= i / f;
  return out;
}

export function renderTurnstile(sr, kind = 'index') {
  const p = rnd(0.95, 1.05); // each one a touch different
  if (kind === 'tick') {
    const out = new Float32Array(Math.floor(sr * 0.09));
    burst(out, sr, 0, 0.0012, 0.9, 'hp', 2500, 0.7);
    ring(out, sr, 0, 2950 * p, 0.009, 0.55);
    ring(out, sr, 0, 4370 * p, 0.006, 0.35);
    ring(out, sr, 0, 1480 * p, 0.014, 0.25);
    return finish(out, rnd(0.42, 0.5));
  }
  const out = new Float32Array(Math.floor(sr * 0.75));
  // "ka": the cam lets go, a sharp steel snap
  burst(out, sr, 0, 0.002, 1.0, 'hp', 2000, 0.7);
  ring(out, sr, 0, 2350 * p, 0.022, 0.55);
  ring(out, sr, 0, 3420 * p, 0.016, 0.4);
  ring(out, sr, 0, 5100 * p, 0.01, 0.25);
  // "chunk": the rotor slams into its notch a moment later
  const tc = rnd(0.07, 0.085);
  burst(out, sr, tc, 0.006, 1.3, 'lp', 1400, 0.7);
  thud(out, sr, tc, 85 * p, 0.07, 1.6);
  for (const [f, d, a] of [[176, 0.16, 0.7], [412, 0.11, 0.55], [731, 0.08, 0.45], [1183, 0.055, 0.3], [1694, 0.04, 0.22], [2610, 0.025, 0.12]]) ring(out, sr, tc, f * p, d, a, 0.0006);
  // the arms ring on a little after the hub has stopped
  ring(out, sr, tc + 0.004, 958 * p, 0.2, 0.08);
  // parts settling: a couple of small knocks
  ring(out, sr, tc + rnd(0.028, 0.034), 1420 * p, 0.012, 0.12);
  ring(out, sr, tc + rnd(0.05, 0.06), 880 * p, 0.015, 0.07);
  return finish(out, rnd(0.82, 0.9));
}
