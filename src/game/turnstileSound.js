// The tripod turnstile's sounds, rendered from sample math (no DOM), so the game and the offline previews use
// the same code. It is one mechanism, not a run of separate knocks: as the arm turns, the hub grinds round in
// its bearing, a heavy pawl is dragged up the slope of each tooth of a ratchet wheel and drops off its edge
// into the next, and every drop sets the cast housing ringing low. Each piece below is one tooth's worth
// (the drop, the drag up the next tooth and the hub's rumble under it), long enough that one runs into the
// next, so the game firing a tooth every 10 degrees gives one continuous ratcheting.
//  tick:  one tooth
//  index: the last tooth as the arm reaches its stop: the pawl drops into the notch and the mechanism stops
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

// a bank of resonators, the cast housing and the ratchet wheel: driven by a source signal, each mode rings
// at its own pitch and dies away at its own rate
function resonate(src, sr, modes) {
  const out = new Float32Array(src.length);
  for (const [f, decay, gain] of modes) {
    const r = Math.exp(-1 / (decay * sr)), w = TAU * f / sr, c1 = 2 * r * Math.cos(w), c2 = -r * r, g = gain * (1 - r);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < src.length; i++) { const y = g * src[i] + c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[i] += y; }
  }
  return out;
}
const HOUSING = [[96, 0.06, 0.3], [141, 0.05, 0.38], [203, 0.045, 0.7], [288, 0.038, 1.0], [395, 0.03, 1.25], [540, 0.024, 1.35], [745, 0.016, 1.25], [1030, 0.011, 1.05], [1420, 0.008, 0.8], [1930, 0.006, 0.5]];

function tooth(sr, heavy) {
  const dur = heavy ? 0.42 : 0.17, n = Math.floor(sr * dur), p = rnd(0.95, 1.05);
  const src = new Float32Array(n), raw = new Float32Array(n);
  const lp = new Biquad('lp', 1300 * p, 0.7, sr), lpRum = new Biquad('lp', 230, 0.7, sr), drag = new Biquad('bp', 380, 1.2, sr);
  const tDrop = 0.004, dropLen = heavy ? 0.012 : 0.008;
  for (let i = 0; i < n; i++) {
    const t = i / sr, wn = Math.random() * 2 - 1;
    // the drop: a short, rounded push of the pawl landing on steel (no sharp crack)
    const dk = t < tDrop ? 0 : Math.exp(-(t - tDrop) / dropLen) * Math.min(1, (t - tDrop) / 0.0012);
    let x = lp.run(wn) * dk * (heavy ? 2.2 : 1.6);
    // the drag: the pawl scraped up the next tooth's slope, getting harder until it drops (only between teeth)
    if (!heavy && t > 0.02) {
      drag.set('bp', (330 + 520 * Math.min(1, (t - 0.02) / 0.1)) * p, 1.3, sr);
      const dg = Math.min(1, (t - 0.02) / 0.09) * Math.max(0, 1 - Math.max(0, t - 0.12) / 0.05);
      x += drag.run(wn) * dg * 0.55;
    }
    // the hub grinding in its bearing, under everything
    const rg = Math.min(1, t / 0.02) * Math.max(0, 1 - t / dur);
    x += lpRum.run(wn) * rg * (heavy ? 0.2 : 0.35);
    src[i] = x;
    raw[i] = x;
  }
  const out = resonate(src, sr, HOUSING.map(([f, d, g]) => [f * p, d * (heavy ? 1.5 : 1), g]));
  // a little of the direct contact, so it has an edge, but mostly the housing
  for (let i = 0; i < n; i++) out[i] = out[i] * 1.0 + raw[i] * 0.25;
  return out;
}

export function renderTurnstile(sr, kind = 'index') {
  const out = tooth(sr, kind !== 'tick');
  return finish(out, kind === 'tick' ? rnd(0.62, 0.7) : rnd(0.85, 0.92));
}
