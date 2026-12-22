// The player's own heart, pounding when the monster is onto them. Pure sample math, like steps.js and mstep.js, so
// the same code renders the beats in the game and in the offline previews.
//
// Modelled on a real heartbeat recorded with a contact mic ("Heartbeats" by AppleCorey on Freesound,
// freesound.org/people/AppleCorey/sounds/693144, CC0), measured, not copied: each sound of the beat is a short,
// irregular push of very low energy (30 to 100 Hz, nothing ringing, no pitch you could hum), rising over 20 to
// 45 ms and gone in about 60; the second sound (the "dub") comes about 0.3 s after the first at a resting rate,
// shorter and a little higher. That is what is felt in the chest. Small speakers can't play it, so a muffled
// layer of the same push sits a little higher (90 to 250 Hz), and a soft saturation gives the low part the
// overtones a body adds; everything above about 300 Hz is cut, so it stays dull, never a click or a drum.
import { Biquad } from './steps.js';

// off until the user has heard the preview and said yes (the tunnel vision pulses in time either way)
export const HEARTBEAT_ON = false;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// one sound of the beat. part: 'lub' (the first, bigger one) or 'dub'. k: 0 (resting, aware) .. 1 (pounding)
// every beat is drawn from the same fixed noise (a seeded generator), so its push peaks at exactly the same moment
// every time: free noise moved each beat's peak by 10 to 20 ms, and the rhythm came out uneven
const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function renderBeat(sr, part = 'lub', k = 0.5, rand = seeded(part === 'lub' ? 1337 : 4242)) {
  const K = clamp(k, 0, 1), lub = part === 'lub';
  const len = Math.ceil(sr * 0.36), out = new Float32Array(len);
  const j = (a) => 1 + (rand() * 2 - 1) * a;
  // shape: a soft rise (raised cosine), then an exponential fall
  const atk = lub ? lerp(0.05, 0.028, K) : lerp(0.036, 0.02, K); // the same every beat, so each lands exactly on time
  const tau = (lub ? lerp(0.056, 0.046, K) : lerp(0.036, 0.03, K)) * j(0.04);
  const t0 = 0.006;
  const env = (t, a, tc) => (t < 0 ? 0 : t < a ? 0.5 - 0.5 * Math.cos(Math.PI * t / a) : Math.exp(-(t - a) / tc));
  // 1) the push itself: noise kept to the lowest band, so every beat is a slightly different irregular shove
  const fCore = (lub ? lerp(64, 86, K) : lerp(80, 102, K)) * j(0.06);
  const hp1 = new Biquad('hp', 24, 0.6, sr), lp1 = new Biquad('lp', fCore, 0.6, sr), lp2 = new Biquad('lp', fCore, 0.6, sr);
  // 2) the same push felt through the body: a smooth swell and back (one and a half slow cycles, no more), so the
  //    beat has weight rather than only rumble
  const f0 = (lub ? 44 : 54) * j(0.05), sg = 1 / (2 * Math.PI * f0), tc0 = t0 + atk * 0.9;
  // 3) what small speakers can play: the same shove a little higher, muffled
  const hp2 = new Biquad('hp', 85, 0.6, sr), lp3 = new Biquad('lp', 240, 0.6, sr), lp4 = new Biquad('lp', 240, 0.6, sr);
  const midL = lerp(0.3, 0.5, K);
  // 4) pounding hard, the rush of blood in the ears after the first sound: a dull swell, very quiet
  const rushL = lub ? 0.1 * K * K : 0;
  const lp5 = new Biquad('lp', 150, 0.6, sr), lp6 = new Biquad('lp', 150, 0.6, sr), hp3 = new Biquad('hp', 40, 0.6, sr);
  const core = new Float32Array(len), mid = new Float32Array(len);
  let cP = 0, mP = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr - t0;
    // (a fixed blend of three low partials under the envelope, not free noise: noise put the push's peak somewhere
    // different every beat and as the rate changed, and the rhythm sounded uneven)
    const w0 = 2 * Math.PI * fCore * Math.max(0, t);
    core[i] = lp2.run(lp1.run(hp1.run((Math.sin(w0 * 0.72) + 0.55 * Math.sin(w0 * 1.04 + 1.1) + 0.3 * Math.sin(w0 * 1.37 + 2.3)) * env(t, atk, tau))));
    mid[i] = lp4.run(lp3.run(hp2.run((rand() * 2 - 1) * env(t, atk * 0.75, tau * 0.75))));
    cP = Math.max(cP, Math.abs(core[i])); mP = Math.max(mP, Math.abs(mid[i]));
  }
  // each layer to a set level, whatever the noise happened to do; then a gentle saturation of the low part
  const cG = 1 / (cP || 1), mG = midL / (mP || 1);
  const drive = lerp(1.1, 1.9, K), dn = Math.tanh(drive);
  const lpo = new Biquad('lp', 320, 0.6, sr), lpo2 = new Biquad('lp', 420, 0.6, sr), hpo = new Biquad('hp', 20, 0.6, sr);
  let pk = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const u = (t - tc0) / sg, swell = -u * Math.exp(-0.5 * u * u) * 1.65;
    let x = core[i] * cG * 0.8 + swell * 0.35 * env(t - t0, atk, tau * 1.5);
    x = Math.tanh(x * drive) / dn;
    x += mid[i] * mG;
    if (rushL > 0) x += hp3.run(lp6.run(lp5.run((rand() * 2 - 1) * env(t - t0 - 0.03, 0.07, 0.12)))) * rushL * 8;
    x = hpo.run(lpo2.run(lpo.run(x)));
    out[i] = x; pk = Math.max(pk, Math.abs(x));
  }
  // to a peak of 1 times the beat's own weight; the caller sets the overall level
  const g = (lub ? 1 : 0.8) * j(0.07) / (pk || 1);
  for (let i = 0; i < len; i++) out[i] *= g;
  // ends faded so nothing clicks
  const fo = Math.floor(sr * 0.04);
  for (let i = 0; i < fo; i++) out[len - 1 - i] *= i / fo;
  return out;
}

// how scared the player's body is, 0..1, from what the monster is doing: it comes up fast and goes down slowly
export function smoothDanger(cur, target, dt) {
  const lam = target > cur ? 5 : 0.17;
  return cur + (target - cur) * (1 - Math.exp(-lam * dt));
}

// the heart's own clock: its rate follows the danger (more slowly than the danger itself: a heart takes a moment
// to speed up and much longer to settle), and step() says when each sound of the beat falls. pulse is the beat
// as felt, for the edges of the view to throb in time with it
export class HeartClock {
  constructor(rand = Math.random) {
    this.rand = rand; this.bpm = 66; this.next = 0.4; this.t = 0; this.lastLub = -9; this.lastDub = -9; this.level = 0;
  }
  reset() { this.bpm = 66; this.level = 0; this.next = 0.4; this.lastLub = this.lastDub = -9; }
  // danger: the smoothed value. Returns the beats starting in this step: [{part, k, at (s from now), vol}]
  step(dt, danger) {
    const D = clamp(danger, 0, 1), out = [];
    const want = 66 + 84 * Math.pow(D, 1.15);
    this.bpm += (want - this.bpm) * (1 - Math.exp(-(want > this.bpm ? 1.6 : 0.16) * dt));
    // loudness: nothing when calm, in as it notices you, full when it's on you
    const lv = clamp((D - 0.04) / 0.36, 0, 1);
    this.level = lv * lv * (3 - 2 * lv) * lerp(0.5, 1, D);
    this.t += dt;
    this.next -= dt;
    while (this.next <= 0) {
      const at = Math.max(0, dt + this.next);
      const k = clamp((this.bpm - 66) / 84, 0, 1);
      const gap = lerp(0.31, 0.19, k);
      if (this.level > 0.002) {
        out.push({ part: 'lub', k, at, vol: this.level });
        out.push({ part: 'dub', k, at: at + gap, vol: this.level * 0.95 });
      }
      this.lastLub = this.t - dt + at; this.lastDub = this.lastLub + gap;
      // steady: every beat a whole period after the last, the rate only gliding as the danger changes
      this.next += 60 / this.bpm;
    }
    return out;
  }
  // 0..1, peaks just after each sound of the beat (the dub a little less)
  pulse(lag = 0) {
    const f = (dt) => (dt < 0 ? 0 : dt < 0.05 ? dt / 0.05 : Math.exp(-(dt - 0.05) / 0.13));
    return Math.min(1, f(this.t - this.lastLub - lag) + 0.65 * f(this.t - this.lastDub - lag));
  }
}
