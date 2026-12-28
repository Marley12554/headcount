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
//  grains: loose bits crushed under the sole            [[Hz from, to], first s, last s, how many, level, softness]
//  rustle: stems and blades brushed and trodden on       [level, Hz, how many snap]
//  wet: a damp film (a soft tack as the sole lifts), water: depth of standing water 0..1
const SURF = {
  stone:    { knock: [1150, 1.0, 7, 1.0], click: [3000, 1.2, 1.3, 0.55], thud: [170, 12, 0.5], modes: [[2450, 6, 0.06], [1520, 8, 0.05]], scuff: [2300, 40, 0.04, 0], air: 9000, toe: 0.5, vol: 1.0 },
  tile:     { knock: [950, 1.0, 7, 0.95], click: [2400, 1.1, 1.5, 0.4], thud: [170, 13, 0.55], modes: [[1700, 6, 0.04]], scuff: [2100, 50, 0.06, 0.0012], air: 7500, toe: 0.45, vol: 1.0 },
  conc:     { knock: [800, 0.9, 8, 0.95], click: [2000, 1.0, 1.6, 0.32], thud: [150, 15, 0.65], scuff: [2300, 65, 0.09, 0.005], air: 7000, toe: 0.45, vol: 1.15 },
  // outside. Concrete slabs: a clean, hard clack and next to no grit
  pavement: { knock: [820, 1.0, 8, 1.05], click: [2200, 1.0, 1.7, 0.5], thud: [160, 13, 0.65], scuff: [2300, 35, 0.025, 0.001], air: 7000, toe: 0.45, vol: 1.1 },
  // asphalt: tar and stones. It gives, so there's no clack at all: a dull, heavy pat, and loose grit ground under the sole
  asphalt:  { knock: [400, 0.8, 11, 0.8], thud: [125, 17, 0.6], scuff: [1500, 95, 0.09, 0], grains: [[2400, 5200], 0.012, 0.15, 20, 1.15, 0.1], air: 6200, toe: 0.4, vol: 1.15 },
  // brick, bedded in sand and packed tight by years of feet: nothing in it is free to ring. A short, dry knock, lower and
  // duller than concrete's clack, with the fine sand from the joints under the sole. (It used to have tuned tones and an extra
  // clink in it: it sounded like walking on a xylophone. tools/stepring.mjs checks for that)
  brick:    { knock: [600, 0.8, 5, 1.2], click: [1500, 0.8, 1.4, 0.14], thud: [190, 8, 0.8], scuff: [5000, 60, 0.12, 0.002], grains: [[4500, 9000], 0.004, 0.08, 50, 0.75, 0.02], air: 9500, toe: 0.42, vol: 1.1 },
  // rough grass on firm ground: a padded thud, the blades giving with a short, soft swish
  grass:    { knock: [300, 0.7, 20, 0.45], thud: [115, 24, 0.5], scuff: [900, 60, 0.03, 0], rustle: [0.66, 3000, 0.4], air: 6500, toe: 0.5, vol: 1.1, len: 0.42 },
  // a flower bed. Bare soil: it packs down under you, soft and low, with crumbs breaking up in it
  soil:     { knock: [300, 0.7, 22, 0.8], thud: [100, 28, 0.6], scuff: [620, 150, 0.12, 0], grains: [[450, 1500], 0.02, 0.17, 14, 0.7, 0.35], air: 2600, toe: 0.6, vol: 1.2, len: 0.42 },
  // the same with dry plants standing in it: stems and leaves brushed aside, then trodden down, a few snapping
  crop:     { knock: [300, 0.7, 22, 0.5], thud: [100, 26, 0.45], scuff: [620, 140, 0.06, 0], grains: [[500, 1600], 0.03, 0.17, 7, 0.45, 0.35], rustle: [1, 5400, 4], air: 11000, toe: 0.55, vol: 1.2, len: 0.5 },
  roof:     { knock: [760, 0.9, 8, 0.9], click: [1900, 1.0, 1.7, 0.28], thud: [145, 15, 0.65], scuff: [2400, 65, 0.09, 0.006], wet: 0.2, air: 6500, toe: 0.45, vol: 1.15 },
  wet:      { knock: [760, 0.9, 8, 0.9], click: [1900, 1.0, 1.7, 0.25], thud: [145, 15, 0.65], scuff: [2200, 50, 0.05, 0.002], wet: 0.32, water: 0.1, air: 6500, toe: 0.45, vol: 1.15 },
  carpet:   { knock: [420, 0.8, 12, 0.75], thud: [190, 20, 0.7], scuff: [1100, 60, 0.07, 0], air: 2600, toe: 0.35, vol: 0.85 },
  wood:     { knock: [650, 1.0, 9, 0.85], click: [1700, 1.0, 1.8, 0.3], thud: [180, 18, 0.65], modes: [[175, 30, 0.2], [405, 18, 0.12], [780, 11, 0.06]], scuff: [2100, 45, 0.05, 0.0008], air: 6000, toe: 0.5, vol: 1.0 },
  metal:    { knock: [700, 1.2, 6, 0.6], click: [2300, 1.0, 1.5, 0.3], thud: [150, 13, 0.45], modes: [[312, 170, 0.08], [527, 140, 0.07], [791, 110, 0.055], [1166, 80, 0.04], [1733, 55, 0.028], [2651, 32, 0.016]], scuff: [2300, 40, 0.04, 0.0015], air: 7000, toe: 0.55, vol: 1.9, len: 0.6 },
  raised:   { knock: [600, 1.0, 8, 0.75], click: [2000, 1.0, 1.6, 0.3], thud: [180, 16, 0.55], modes: [[245, 38, 0.2], [540, 22, 0.1], [1120, 11, 0.04]], scuff: [2200, 45, 0.04, 0.0015], rattle: 0.15, air: 6500, toe: 0.5, vol: 1.1 },
  plenum:   { knock: [380, 0.8, 12, 0.6], thud: [180, 22, 0.6], modes: [[160, 28, 0.16], [335, 18, 0.08]], scuff: [1500, 110, 0.1, 0.003], air: 3000, toe: 0.3, vol: 0.75 },
  glass:    { knock: [800, 0.9, 8, 0.85], click: [2000, 1.0, 1.6, 0.3], thud: [150, 15, 0.6], scuff: [3800, 70, 0.1, 0.03], shards: 1, air: 9000, toe: 0.45, vol: 1.0 },
  gravel:   { knock: [600, 0.8, 9, 0.35], thud: [150, 16, 0.4], scuff: [2600, 130, 0.12, 0.03], grains: [[800, 2900], 0.004, 0.2, 46, 0.9, 0.22], air: 6500, toe: 0.4, vol: 1.0, len: 0.4 },
  water:    { knock: [480, 0.8, 10, 0.4], thud: [160, 22, 0.65], scuff: [1300, 40, 0.015, 0], water: 1, air: 5000, toe: 0.3, vol: 2.6, len: 0.5 },
  puddle:   { knock: [700, 0.9, 8, 0.6], click: [1800, 1.0, 1.8, 0.15], thud: [145, 16, 0.6], scuff: [2200, 40, 0.03, 0.003], wet: 0.25, water: 0.45, air: 6000, toe: 0.4, vol: 1.6, len: 0.42 },
};
export const STEP_SURFACES = Object.keys(SURF);

// v: overall effort (0.35 sneaking .. 1.3 flat out), run: 0..1 how much of a sprint it is, foot: 0/1
// soft: 0..1 how carefully the foot is put down (crouched, creeping). The heel doesn't strike; the foot rolls
// down slowly from heel to ball, so there's no tick, the knock is low and slow to come in, nothing rings,
// and the sole only whispers. A soft step isn't the same step turned down: it has hardly any edge at all
// shoe 'sneaker': yours. The table's floors are met by a hard heel (Clyde's feet, and what the floors were first made with). A
// rubber sole gives instead: no tick and no clack, the floor hardly set ringing, the weight let down over a few ms and gone again at
// once, and the top end swallowed by the foam. What's on the floor (grit, leaves, glass, water) is still what's on the floor
const SOLES = {};
function sneaker(name) {
  if (SOLES[name]) return SOLES[name]; const S = SURF[name] || SURF.conc, o = { ...S, sole: 1 }, loose = S.grains || S.rustle || S.shards || S.water;
  delete o.click; if (S.knock) o.knock = [S.knock[0] * 0.62, S.knock[1], Math.min(9, S.knock[2] * 1.1), S.knock[3] * 0.5];
  o.thud = [S.thud[0] * 0.95, Math.min(13, S.thud[1] * 0.7), S.thud[2] * 0.62];
  if (S.modes) o.modes = S.modes.map(([f, ms, l]) => [f, Math.min(45, ms * 0.5), l * 0.3]); if (S.rattle) o.rattle = S.rattle * 0.4;
  if (S.scuff) o.scuff = [S.scuff[0] * 0.75, S.scuff[1] * 0.9, S.scuff[2] * 0.8, S.scuff[3] * 0.6]; if (S.grains) { o.grains = [...S.grains]; o.grains[4] *= 0.6; }
  o.air = loose ? S.air * 0.75 : Math.min(3400, S.air * 0.6); o.toe = S.toe * 0.75; return (SOLES[name] = o);
}

export function renderStep(sr, surface, { v = 1, run = 0, foot = 0, soft = 0, shoe = '', bits = false } = {}) {
  const S0 = shoe === 'sneaker' ? sneaker(surface) : SURF[surface] || SURF.conc, G = S0.sole ? 1 : 0;
  // bits: only what's lying on the floor, for laying over a recorded step (stepbank.js)
  const S = bits ? { ...S0, knock: null, click: null, modes: null, scuff: null, rattle: 0, thud: [100, 1, 0] } : S0;
  const len = Math.ceil(sr * (S.len || 0.32));
  const out = new Float32Array(len);
  const fv = foot ? rnd(1.0, 1.05) : rnd(0.95, 1.0); // the two feet never quite match
  const add = (i, x) => { if (i >= 0 && i < len) out[i] += x; };
  // the heel, then the ball of the foot. The heel carries the weight and makes the step; the ball comes down
  // softly a beat later, more pad than click (two equal clicks is what sounded like little hard bird feet).
  // At a run the foot lands flatter and harder, the two nearly one
  const sf = soft;
  const gap = lerp(lerp(rnd(0.07, 0.11), rnd(0.022, 0.04), run), rnd(0.12, 0.17), sf);
  const strikes = [[0.004, lerp(1, G ? 1.05 : 1.15, run) * lerp(1, 0.45, sf), 1], [0.004 + gap, (S.toe ?? 0.45) * lerp(0.6, 0.95, run) * rnd(0.8, 1.1) * lerp(1, 0.8, sf), 0]];
  for (const [t0, e, heel] of strikes) {
    const i0 = Math.floor(t0 * sr);
    // the weight: the body coming down through the heel into the floor. Low-passed noise, not a tone, with a
    // body around 150-250 Hz (what carries on laptop speakers too) and the floor's deeper thump under it,
    // dying away over a few tens of ms. This is the impact; before, it was 15 ms long and a twentieth of the
    // sound, so the steps had no weight
    {
      const [tf, tms, tl] = S.thud;
      const fb = tf * rnd(1.3, 1.6), b1 = new Biquad('lp', fb, 1.0, sr), b2 = new Biquad('lp', fb * 1.25, 0.7, sr);
      const sb1 = new Biquad('lp', 85 * rnd(0.9, 1.1), 1.0, sr), sb2 = new Biquad('lp', 120, 0.7, sr);
      const att = (heel ? (G ? 0.0045 : 0.0016) : 0.006) * sr * lerp(1, 4, sf), tau = tms * 2.1 / 1000 * sr * lerp(1, 1.25, run) * (heel ? 1 : 0.75) * lerp(1, 1.2, sf);
      const n = Math.ceil(tau * 6 + att), g = tl * e * lerp(1, G ? 1.3 : 1.7, run) * (heel ? 1 : 0.35) * 6;
      for (let k = 0; k < n; k++) {
        const env = (1 - Math.exp(-k / att)) * Math.exp(-k / tau), w = (Math.random() * 2 - 1) * env;
        add(i0 + k, (b2.run(b1.run(w)) + sb2.run(sb1.run(w)) * 0.55) * g);
      }
    }
    // the sole meeting the floor: broad and dry, two wide bands placed fresh each step (one narrow band at a
    // fixed pitch, as before, rang like a hollow box)
    if (S.knock) {
      const [kf, , kms, kl] = S.knock;
      const b1 = new Biquad('bp', kf * fv * rnd(0.75, 1.25) * (heel ? 1 : 0.8) * lerp(1, 0.7, sf), 0.55, sr), b2 = new Biquad('bp', kf * fv * rnd(1.7, 2.4) * lerp(1, 0.7, sf), 0.6, sr);
      const att = (heel ? (G ? 0.003 : 0.0006) : 0.004) * sr * lerp(1, 6, sf), tau = kms / 1000 * sr * (heel ? 1.25 : 1.6) * lerp(1, 1.2, run);
      const n = Math.ceil(tau * 7 + att), g = kl * e * (heel ? 1 : 0.35) * 1.9 * lerp(1, 0.35, sf);
      for (let k = 0; k < n; k++) { const env = (1 - Math.exp(-k / att)) * Math.exp(-k / tau), w = (Math.random() * 2 - 1) * env; add(i0 + k, (b1.run(w) + b2.run(w) * 0.5) * g); }
    }
    // the hard edge of the heel on a hard floor: a very short tick, higher up (the ball has none)
    if (S.click && S.click[3] > 0 && heel && sf < 0.9) {
      const [cf, cq, cms, cl] = S.click;
      const bp = new Biquad('bp', cf * fv * rnd(0.9, 1.1), cq * 0.7, sr), hp = new Biquad('hp', 350, 0.7, sr);
      const tau = cms / 1000 * sr, n = Math.ceil(tau * 7), g = cl * e * lerp(1, 1.05, run) * 1.4 * (1 - sf);
      for (let k = 0; k < n; k++) { const env = Math.exp(-k / tau) * Math.min(1, k / (0.0003 * sr)); add(i0 + k, hp.run(bp.run((Math.random() * 2 - 1) * env)) * g); }
    }
    // what rings: damped modes, each nudged so no two steps ring the same
    if (S.modes) for (const [mf, mms, ml] of S.modes) {
      const f = mf * rnd(0.96, 1.04), d = Math.exp(-1 / (mms / 1000 * sr)), w = TAU * f / sr;
      const cr = d * Math.cos(w), ci = d * Math.sin(w);
      let re = 0, im = 0; const ph = Math.random() * TAU; re = Math.cos(ph); im = Math.sin(ph);
      const g = ml * e * rnd(0.7, 1.2) * (heel ? 1 : 0.6) * lerp(1, 0.35, sf), n = Math.min(len - i0, Math.ceil(mms / 1000 * sr * 6));
      for (let k = 0; k < n; k++) { const nr = re * cr - im * ci; im = re * ci + im * cr; re = nr; add(i0 + k, im * g * Math.min(1, k / (0.0004 * sr))); }
    }
    // a loose floor panel settling a beat later
    if (S.rattle && heel && sf < 0.9) {
      const j = i0 + Math.floor(rnd(0.014, 0.026) * sr), bp = new Biquad('bp', rnd(1500, 2300), 1.2, sr), tau = 0.0025 * sr;
      for (let k = 0; k < tau * 6; k++) add(j + k, bp.run((Math.random() * 2 - 1) * Math.exp(-k / tau)) * S.rattle * e * 1.6);
    }
  }
  // the sole sliding as the weight rolls over: band-passed noise, plus grit (sparse grains) on rough floors
  if (S.scuff) {
    const [sf, sms, sl, grit] = S.scuff;
    const i0 = Math.floor(rnd(0.008, 0.02) * sr), n = Math.floor(sms / 1000 * sr * lerp(1, 0.8, run) * lerp(1, 1.4, soft));
    const bp = new Biquad('bp', sf * fv * rnd(0.85, 1.15) * lerp(1, 0.7, soft), 0.8, sr), gb = new Biquad('bp', sf * 1.3 * rnd(0.9, 1.1), 1.4, sr);
    const g = sl * lerp(1, 1.6, run) * lerp(1, 0.45, soft);
    for (let k = 0; k < n; k++) {
      const u = k / n, env = Math.sin(Math.PI * Math.min(1, u * 1.6)) ** 1.5 * (1 - u) ** 0.5;
      let x = bp.run(Math.random() * 2 - 1) * 0.5;
      if (grit) x += gb.run(Math.random() < grit ? (Math.random() * 2 - 1) * 3 : 0) * 2.2;
      add(i0 + k, x * env * g * 2);
    }
  }
  // loose bits: each one a short, separate burst, most of them early, as the weight goes on. Soft ones (crumbs of earth) come
  // in and die away more slowly than hard ones (grit)
  if (S.grains) {
    const [[fa, fb], ta, tb, many, gl, mush] = S.grains, n = Math.round(many * rnd(0.75, 1.25) * lerp(1, 1.35, run) * lerp(1, 0.6, soft));
    for (let q = 0; q < n; q++) {
      const j = Math.floor((ta + (tb - ta) * Math.random() ** 1.5) * sr), f = fa * (fb / fa) ** Math.random(), bp = new Biquad('bp', f * lerp(1, 0.75, soft), 1.1, sr);
      const tau = lerp(rnd(0.0006, 0.0018), rnd(0.004, 0.009), mush) * sr, at = lerp(0.0002, 0.003, mush) * sr, g = gl * (0.25 + 0.75 * Math.random() ** 2) * lerp(1, 1.4, run) * lerp(1, 0.35, soft);
      for (let k = 0; k < tau * 6; k++) add(j + k, bp.run(Math.random() * 2 - 1) * Math.min(1, k / at) * Math.exp(-k / tau) * g);
    }
  }
  // dry stems: brushed on the way in (a hiss that comes and goes), pressed down, and a few that snap
  if (S.rustle) {
    const [rl, rf, snaps] = S.rustle, q = rl * lerp(1, 1.35, run) * lerp(1, 0.4, soft), n = Math.floor(rnd(0.24, 0.32) * sr), b1 = new Biquad('bp', rf * rnd(0.86, 1.14), 0.7, sr), b2 = new Biquad('hp', rf * 0.45, 0.7, sr);
    let e = 0, to = 0; for (let k = 0; k < n; k++) { if (k % 260 === 0) to = Math.random() ** 1.6; e += (to - e) * 0.012; const u = k / n; add(k, b2.run(b1.run(Math.random() * 2 - 1)) * e * Math.sin(Math.PI * Math.min(1, u * 1.3)) * (1 - u) ** 0.6 * 1.0 * q); }
    for (let c = Math.round(snaps * rnd(0.5, 1.3)); c > 0; c--) { const j = Math.floor(rnd(0.01, 0.16) * sr), bp = new Biquad('bp', rnd(3200, 6500), 1.6, sr), tau = rnd(0.0008, 0.002) * sr, g = rnd(0.3, 0.9) * q; for (let k = 0; k < tau * 7; k++) add(j + k, bp.run((Math.random() * 2 - 1) * Math.exp(-k / tau)) * g); }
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
    const n = Math.floor(rnd(0.014, 0.024) * sr), g = S.wet * lerp(1, 1.4, run) * 0.55 * lerp(1, 0.45, soft);
    for (let k = 0; k < n; k++) { const u = k / n; add(j + k, bp.run(hp.run(Math.random() * 2 - 1)) * Math.sin(Math.PI * u) * g); }
  }
  // standing water: the slosh around the shoe (a band that sweeps up as it splashes out) and droplets
  if (S.water) {
    const depth = S.water * lerp(1, 1.35, run) * lerp(1, 0.55, soft);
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
  const air = (S.air || 7000) * lerp(1, 0.45, soft);
  const a1 = new Biquad('lp', air, 0.6, sr), a2 = new Biquad('lp', air * 1.3, 0.6, sr), dcb = new Biquad('hp', 45, 0.7, sr);
  const g = (S.vol ?? 1) * v * rnd(0.86, 1.08) * 0.15;
  const fade = Math.floor(0.01 * sr);
  for (let i = 0; i < len; i++) out[i] = dcb.run(a2.run(a1.run(out[i]))) * g * (i > len - fade ? (len - i) / fade : 1);
  return out;
}
