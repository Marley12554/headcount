// Footsteps, rendered fresh for every step: the heel coming down, the roll onto the ball of the foot, the
// sole dragging a little, each through what the floor does with it. Pure sample math (no DOM), so the
// same code renders the in-game steps and the offline previews.
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

export class Biquad {
  constructor(type, f, q, sr) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q, sr); }
  set(type, f, q, sr) {
    const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // band-pass, 0 dB peak
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// what each floor does with a footfall.
//  knock: the body of the step, heel and floor meeting  [band Hz, Q, decay ms, level]
//  click: the hard edge on top of it                    [band Hz, Q, decay ms, level]
//  thud:  the weight going into the floor               [low-pass Hz, decay ms, level]
//  modes: what rings afterwards                         [[Hz, decay ms, level], ...]
//  scuff: the sole sliding                              [band Hz, length ms, level, grit density]
//  air: the top end rolls off above this (shoe, distance, ears)
//  wet: a damp film (a soft tack as the sole lifts), water: depth of standing water 0..1
const SURF = {
  stone:    { knock: [1150, 1.0, 7, 1.0], click: [3000, 1.2, 1.3, 0.55], thud: [170, 12, 0.5], modes: [[2450, 6, 0.06], [1520, 8, 0.05]], scuff: [2300, 40, 0.04, 0], air: 9000, toe: 0.5, vol: 1.0 },
  tile:     { knock: [950, 1.0, 7, 0.95], click: [2400, 1.1, 1.5, 0.4], thud: [170, 13, 0.55], modes: [[1700, 6, 0.04]], scuff: [2100, 50, 0.06, 0.0012], air: 7500, toe: 0.45, vol: 1.0 },
  conc:     { knock: [800, 0.9, 8, 0.95], click: [2000, 1.0, 1.6, 0.32], thud: [150, 15, 0.65], scuff: [2300, 65, 0.09, 0.005], air: 7000, toe: 0.45, vol: 1.15 },
  pavement: { knock: [720, 0.9, 8, 0.9], click: [1800, 1.0, 1.8, 0.26], thud: [140, 16, 0.65], scuff: [2400, 70, 0.11, 0.008], wet: 0.1, air: 6500, toe: 0.45, vol: 1.2 },
  asphalt:  { knock: [620, 0.8, 9, 0.85], click: [1600, 0.9, 2.0, 0.2], thud: [130, 18, 0.7], scuff: [2300, 75, 0.11, 0.011], wet: 0.11, air: 6000, toe: 0.4, vol: 1.15 },
  roof:     { knock: [760, 0.9, 8, 0.9], click: [1900, 1.0, 1.7, 0.28], thud: [145, 15, 0.65], scuff: [2400, 65, 0.09, 0.006], wet: 0.2, air: 6500, toe: 0.45, vol: 1.15 },
  wet:      { knock: [760, 0.9, 8, 0.9], click: [1900, 1.0, 1.7, 0.25], thud: [145, 15, 0.65], scuff: [2200, 50, 0.05, 0.002], wet: 0.32, water: 0.1, air: 6500, toe: 0.45, vol: 1.15 },
  carpet:   { knock: [420, 0.8, 12, 0.75], thud: [190, 20, 0.7], scuff: [1100, 60, 0.07, 0], air: 2600, toe: 0.35, vol: 0.85 },
  wood:     { knock: [650, 1.0, 9, 0.85], click: [1700, 1.0, 1.8, 0.3], thud: [180, 18, 0.65], modes: [[175, 30, 0.2], [405, 18, 0.12], [780, 11, 0.06]], scuff: [2100, 45, 0.05, 0.0008], air: 6000, toe: 0.5, vol: 1.0 },
  metal:    { knock: [700, 1.2, 6, 0.6], click: [2300, 1.0, 1.5, 0.3], thud: [150, 13, 0.45], modes: [[312, 170, 0.08], [527, 140, 0.07], [791, 110, 0.055], [1166, 80, 0.04], [1733, 55, 0.028], [2651, 32, 0.016]], scuff: [2300, 40, 0.04, 0.0015], air: 7000, toe: 0.55, vol: 1.9, len: 0.6 },
  raised:   { knock: [600, 1.0, 8, 0.75], click: [2000, 1.0, 1.6, 0.3], thud: [180, 16, 0.55], modes: [[245, 38, 0.2], [540, 22, 0.1], [1120, 11, 0.04]], scuff: [2200, 45, 0.04, 0.0015], rattle: 0.15, air: 6500, toe: 0.5, vol: 1.1 },
  plenum:   { knock: [380, 0.8, 12, 0.6], thud: [180, 22, 0.6], modes: [[160, 28, 0.16], [335, 18, 0.08]], scuff: [1500, 110, 0.1, 0.003], air: 3000, toe: 0.3, vol: 0.75 },
  glass:    { knock: [800, 0.9, 8, 0.85], click: [2000, 1.0, 1.6, 0.3], thud: [150, 15, 0.6], scuff: [3800, 70, 0.1, 0.03], shards: 1, air: 9000, toe: 0.45, vol: 1.0 },
  gravel:   { knock: [600, 0.8, 9, 0.6], click: [1500, 0.9, 2.5, 0.12], thud: [150, 18, 0.65], scuff: [2200, 110, 0.22, 0.03], air: 6500, toe: 0.4, vol: 1.0 },
  water:    { knock: [480, 0.8, 10, 0.4], thud: [160, 22, 0.65], scuff: [1300, 40, 0.015, 0], water: 1, air: 5000, toe: 0.3, vol: 2.6, len: 0.5 },
  puddle:   { knock: [700, 0.9, 8, 0.6], click: [1800, 1.0, 1.8, 0.15], thud: [145, 16, 0.6], scuff: [2200, 40, 0.03, 0.003], wet: 0.25, water: 0.45, air: 6000, toe: 0.4, vol: 1.6, len: 0.42 },
};
export const STEP_SURFACES = Object.keys(SURF);

// v: overall effort (0.35 sneaking .. 1.3 flat out), run: 0..1 how much of a sprint it is, foot: 0/1
export function renderStep(sr, surface, { v = 1, run = 0, foot = 0 } = {}) {
  const S = SURF[surface] || SURF.conc;
  const len = Math.ceil(sr * (S.len || 0.32));
  const out = new Float32Array(len);
  const fv = foot ? rnd(1.0, 1.05) : rnd(0.95, 1.0); // the two feet never quite match
  const add = (i, x) => { if (i >= 0 && i < len) out[i] += x; };
  // the heel, then the ball of the foot. at a run the foot lands flatter and harder, the two nearly one
  const gap = lerp(rnd(0.062, 0.095), rnd(0.02, 0.036), run);
  const strikes = [[0.004, lerp(1, 1.12, run), 1], [0.004 + gap, (S.toe ?? 0.45) * lerp(1, 1.3, run) * rnd(0.8, 1.15), 0]];
  for (const [t0, e, heel] of strikes) {
    const i0 = Math.floor(t0 * sr);
    // the knock: heel and floor meeting, the part of a step you actually hear
    if (S.knock) {
      const [kf, kq, kms, kl] = S.knock;
      const bp = new Biquad('bp', kf * fv * rnd(0.88, 1.12) * (heel ? 1 : 0.9), kq, sr), bp2 = new Biquad('bp', kf * fv * 1.6 * rnd(0.9, 1.1), kq * 0.8, sr);
      const tau = kms / 1000 * sr * (heel ? 1 : 1.2) * lerp(1, 1.2, run), n = Math.ceil(tau * 7), g = kl * e * lerp(1, 1.12, run) * 2.6;
      for (let k = 0; k < n; k++) { const env = Math.exp(-k / tau) * Math.min(1, k / (0.0004 * sr)); const w = (Math.random() * 2 - 1) * env; add(i0 + k, (bp.run(w) + bp2.run(w) * 0.45) * g); }
    }
    // the hard edge on top: a very short excitation, higher up
    if (S.click && S.click[3] > 0) {
      const [cf, cq, cms, cl] = S.click;
      const bp = new Biquad('bp', cf * fv * rnd(0.9, 1.1) * (heel ? 1 : 0.85), cq, sr), hp = new Biquad('hp', 350, 0.7, sr);
      const tau = cms / 1000 * sr * (heel ? 1 : 1.3), n = Math.ceil(tau * 7), g = cl * e * lerp(1, 1.05, run) * 2.2;
      for (let k = 0; k < n; k++) { const env = Math.exp(-k / tau) * Math.min(1, k / (0.0003 * sr)); add(i0 + k, hp.run(bp.run((Math.random() * 2 - 1) * env)) * g); }
    }
    // the weight: low-passed noise, not a tone, so it reads as a body landing rather than a drum
    {
      const [tf, tms, tl] = S.thud;
      const l1 = new Biquad('lp', tf * rnd(0.9, 1.1), 0.75, sr), l2 = new Biquad('lp', tf * 1.4, 0.6, sr);
      const tau = tms / 1000 * sr * lerp(1, 1.25, run), n = Math.ceil(tau * 6), g = tl * e * lerp(1, 2.4, run) * 5.1 * (heel ? 1 : 0.7);
      for (let k = 0; k < n; k++) { const env = Math.exp(-k / tau) * Math.min(1, k / (0.0015 * sr)); add(i0 + k, l2.run(l1.run((Math.random() * 2 - 1) * env)) * g); }
    }
    // what rings: damped modes, each nudged so no two steps ring the same
    if (S.modes) for (const [mf, mms, ml] of S.modes) {
      const f = mf * rnd(0.96, 1.04), d = Math.exp(-1 / (mms / 1000 * sr)), w = TAU * f / sr;
      const cr = d * Math.cos(w), ci = d * Math.sin(w);
      let re = 0, im = 0; const ph = Math.random() * TAU; re = Math.cos(ph); im = Math.sin(ph);
      const g = ml * e * rnd(0.7, 1.2) * (heel ? 1 : 0.6), n = Math.min(len - i0, Math.ceil(mms / 1000 * sr * 6));
      for (let k = 0; k < n; k++) { const nr = re * cr - im * ci; im = re * ci + im * cr; re = nr; add(i0 + k, im * g * Math.min(1, k / (0.0004 * sr))); }
    }
    // a loose floor panel settling a beat later
    if (S.rattle && heel) {
      const j = i0 + Math.floor(rnd(0.014, 0.026) * sr), bp = new Biquad('bp', rnd(1500, 2300), 1.2, sr), tau = 0.0025 * sr;
      for (let k = 0; k < tau * 6; k++) add(j + k, bp.run((Math.random() * 2 - 1) * Math.exp(-k / tau)) * S.rattle * e * 1.6);
    }
  }
  // the sole sliding as the weight rolls over: band-passed noise, plus grit (sparse grains) on rough floors
  if (S.scuff) {
    const [sf, sms, sl, grit] = S.scuff;
    const i0 = Math.floor(rnd(0.008, 0.02) * sr), n = Math.floor(sms / 1000 * sr * lerp(1, 0.8, run));
    const bp = new Biquad('bp', sf * fv * rnd(0.85, 1.15), 0.8, sr), gb = new Biquad('bp', sf * 1.3 * rnd(0.9, 1.1), 1.4, sr);
    const g = sl * lerp(1, 1.6, run);
    for (let k = 0; k < n; k++) {
      const u = k / n, env = Math.sin(Math.PI * Math.min(1, u * 1.6)) ** 1.5 * (1 - u) ** 0.5;
      let x = bp.run(Math.random() * 2 - 1) * 0.5;
      if (grit) x += gb.run(Math.random() < grit ? (Math.random() * 2 - 1) * 3 : 0) * 2.2;
      add(i0 + k, x * env * g * 2);
    }
  }
  // broken glass underfoot: grains of crunch and a few tiny tinkles
  if (S.shards) {
    for (let s = 0; s < 5; s++) {
      const j = Math.floor(rnd(0.006, 0.09) * sr), f = rnd(3200, 7800), d = Math.exp(-1 / (rnd(0.006, 0.018) * sr)), w = TAU * f / sr;
      let re = 1, im = 0; const cr = d * Math.cos(w), ci = d * Math.sin(w), g = rnd(0.03, 0.08);
      for (let k = 0; k < 0.08 * sr; k++) { const nr = re * cr - im * ci; im = re * ci + im * cr; re = nr; add(j + k, im * g); }
    }
  }
  // a damp film: a soft tack as the sole lifts away, never a splash
  if (S.wet) {
    const j = Math.floor((gap + rnd(0.03, 0.06)) * sr), hp = new Biquad('hp', 2600, 0.7, sr), bp = new Biquad('bp', rnd(3500, 5000), 0.9, sr);
    const n = Math.floor(rnd(0.014, 0.024) * sr), g = S.wet * lerp(1, 1.4, run) * 0.55;
    for (let k = 0; k < n; k++) { const u = k / n; add(j + k, bp.run(hp.run(Math.random() * 2 - 1)) * Math.sin(Math.PI * u) * g); }
  }
  // standing water: the slosh around the shoe (a band that sweeps up as it splashes out) and droplets
  if (S.water) {
    const depth = S.water * lerp(1, 1.35, run);
    const n = Math.floor(lerp(0.07, 0.2, Math.min(1, depth)) * sr), bp = new Biquad('bp', 500, 0.9, sr);
    const f0 = rnd(380, 520), f1 = rnd(1100, 1500);
    for (let k = 0; k < n; k++) {
      if ((k & 63) === 0) bp.set('bp', f0 + (f1 - f0) * Math.sqrt(k / n), 0.9, sr);
      const u = k / n, env = Math.min(1, k / (0.008 * sr)) * (1 - u) ** 2.2;
      add(Math.floor(0.006 * sr) + k, bp.run(Math.random() * 2 - 1) * env * depth * 0.55);
    }
    const drops = Math.round(lerp(2, 7, Math.min(1, depth)) * rnd(0.7, 1.2));
    for (let s = 0; s < drops; s++) {
      const j = Math.floor(rnd(0.02, 0.06 + 0.22 * Math.min(1, depth)) * sr), dn = Math.floor(rnd(0.012, 0.028) * sr);
      const fa = rnd(650, 1700), fb = fa * rnd(1.6, 2.6), g = rnd(0.04, 0.11) * Math.min(1, depth + 0.3);
      let ph = 0, inc = TAU * fa / sr; const mul = Math.pow(fb / fa, 1 / dn);
      for (let k = 0; k < dn; k++) { const u = k / dn, w = Math.sin(Math.PI * u); ph += inc; inc *= mul; add(j + k, Math.sin(ph) * w * w * g); }
    }
  }
  // the top end rolls off; level, a little different every time; a short fade so nothing ends on a click
  const a1 = new Biquad('lp', S.air || 7000, 0.6, sr), a2 = new Biquad('lp', (S.air || 7000) * 1.3, 0.6, sr), dcb = new Biquad('hp', 45, 0.7, sr);
  const g = (S.vol ?? 1) * v * rnd(0.86, 1.08) * 0.15;
  const fade = Math.floor(0.01 * sr);
  for (let i = 0; i < len; i++) out[i] = dcb.run(a2.run(a1.run(out[i]))) * g * (i > len - fade ? (len - i) / fade : 1);
  return out;
}
