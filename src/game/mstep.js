// The monster's footfalls: one sound for every hand or foot it actually puts down, fired by its gait the moment a
// limb lands (Sprawler.onPlant), at the spot it lands. Heavy padded hands and feet, not shoes: a soft-edged pad landing,
// the weight going in behind it, the digits settling a beat later. How hard it lands follows how fast it is
// moving: creeping, a soft muffled pat you can barely pick out; charging, a heavy slam with a skid after it.
// Dry on purpose: nothing rings (a ringing mode is what made earlier sounds read as hollow or as a drum).
// Pure sample math, like steps.js, so the same code renders the in-game sounds and the offline previews.
import { Biquad } from './steps.js';
import { emit } from './events.js';
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// what each surface does with a limb tip coming down.
//  crack: the hard point striking   [band Hz, Q, decay ms, level]   (none: a soft floor)
//  body:  the surface taking it     [band Hz, decay ms, level]
//  weight: the mass going in        [low-pass Hz, level]
//  grit: grains in a skid (0..)  air: the top end rolls off above this
//  rattle: something loose settling (ceiling tile, raised floor panel)
//  wet/water/shards: as for the player's steps
const MS = {
  tile:     { crack: [2300, 0.9, 2.2, 1.0], body: [950, 6, 0.7], weight: [120, 1.0], grit: 0.002, air: 9000 },
  stone:    { crack: [2700, 1.0, 2.0, 1.0], body: [1150, 5, 0.65], weight: [120, 1.0], grit: 0.002, air: 9500 },
  conc:     { crack: [1800, 0.9, 2.4, 0.85], body: [780, 7, 0.75], weight: [110, 1.1], grit: 0.007, air: 7500 },
  pavement: { crack: [1700, 0.9, 2.6, 0.8], body: [720, 7, 0.75], weight: [110, 1.1], grit: 0.01, air: 7000 },
  asphalt:  { crack: [1500, 0.9, 2.8, 0.7], body: [640, 8, 0.75], weight: [105, 1.1], grit: 0.012, air: 6500 },
  brick:    { crack: [1550, 0.9, 2.4, 0.7], body: [600, 7, 0.8], weight: [115, 1.1], grit: 0.014, air: 7500 },
  soil:     { body: [300, 14, 0.6], weight: [85, 1.15], grit: 0.006, air: 2200, swish: 700 },
  grass:    { body: [340, 12, 0.6], weight: [90, 1.1], grit: 0.006, air: 4200, swish: 2400 },
  crop:     { body: [300, 14, 0.5], weight: [85, 1.05], grit: 0.02, air: 6500, swish: 3200 },
  roof:     { crack: [1700, 0.9, 2.6, 0.75], body: [740, 7, 0.75], weight: [110, 1.1], grit: 0.008, air: 7000 },
  wet:      { crack: [1700, 0.9, 2.4, 0.6], body: [740, 7, 0.75], weight: [110, 1.1], grit: 0.002, wet: 0.35, air: 7000 },
  carpet:   { body: [360, 11, 0.7], weight: [90, 0.95], grit: 0, air: 1900, swish: 900 },
  wood:     { crack: [1600, 1.0, 2.4, 0.7], body: [600, 8, 0.85], weight: [130, 1.0], grit: 0.001, air: 7000 },
  metal:    { crack: [2600, 1.1, 1.8, 0.8], body: [820, 5, 0.6], weight: [120, 0.8], clank: 1, grit: 0.003, air: 9000 },
  raised:   { crack: [2000, 1.0, 2.0, 0.6], body: [600, 8, 0.75], weight: [140, 0.9], rattle: 0.35, grit: 0.0015, air: 7000 },
  plenum:   { body: [380, 10, 0.6], weight: [150, 0.5], rattle: 0.5, grit: 0.002, air: 3200, swish: 1500 },
  glass:    { crack: [1900, 0.9, 2.4, 0.7], body: [780, 7, 0.75], weight: [110, 1.0], shards: 1, grit: 0.03, air: 9500 },
  gravel:   { crack: [1500, 0.8, 3, 0.35], body: [620, 9, 0.6], weight: [110, 1.0], grit: 0.035, air: 7000 },
  water:    { body: [480, 10, 0.4], weight: [120, 0.9], water: 1, air: 5000 },
  puddle:   { crack: [1700, 0.9, 2.4, 0.4], body: [700, 8, 0.6], weight: [115, 1.0], wet: 0.3, water: 0.45, air: 6500 },
  // what it grips besides the floor
  wall:     { crack: [1300, 0.8, 2.2, 0.55], body: [430, 7, 0.8], weight: [170, 0.45], grit: 0.0015, air: 5500 }, // drywall
  concwall: { crack: [1700, 0.9, 2.2, 0.75], body: [760, 6, 0.75], weight: [140, 0.45], grit: 0.006, air: 7000 },
  ceiling:  { body: [400, 9, 0.65], weight: [170, 0.35], rattle: 0.55, grit: 0.002, air: 3500, swish: 1500 }, // drop ceiling tile
};
export const MSTEP_SURFACES = Object.keys(MS);

// force: 0 (barely moving) .. 1 (a full charge), up to 1.15 for its last lunge. limb: 'hand' | 'foot'.
// stair: the edge of a step (concrete nosing) under the limb
export function renderMStep(sr, surface, { force = 0.5, limb = 'foot', stair = false } = {}) {
  const S = MS[surface] || MS.conc, F = clamp(force, 0, 1.2);
  const len = Math.ceil(sr * 0.42), out = new Float32Array(len);
  const add = (i, x) => { if (i >= 0 && i < len) out[i] += x; };
  const noise = () => Math.random() * 2 - 1;
  const t0 = Math.floor(0.004 * sr);
  // the strikes: the main point, then the digits settling. A hand spreads its fingers, so a short clatter; a
  // foot just a toe after the heel. Charging, they all come down nearly at once
  const taps = [[0, 1]];
  const nDig = limb === 'hand' ? 2 + Math.floor(Math.random() * 2) : 1;
  const spread = lerp(1, 0.35, Math.min(1, F));
  for (let d = 0; d < nDig; d++) taps.push([rnd(0.006, limb === 'hand' ? 0.03 : 0.022) * spread, rnd(0.18, 0.42) * (limb === 'hand' ? 1 : 0.8)]);
  // creeping, the top end is gone: a pad, not a click
  const crackL = Math.pow(Math.min(1, F), 0.9);
  for (const [dt, lv] of taps) {
    const i0 = t0 + Math.floor(dt * sr);
    if (S.crack && crackL > 0.01) {
      const [cf, cq, cms, cl] = S.crack;
      const bp = new Biquad('bp', cf * 0.6 * rnd(0.85, 1.15) * (lv < 1 ? 1.1 : 1), cq * 0.7, sr), hp = new Biquad('hp', 300, 0.7, sr);
      const tau = cms / 1000 * sr * lerp(1.2, 1.8, Math.min(1, F)), n = Math.ceil(tau * 7), g = cl * lv * crackL * (stair && lv === 1 ? 1.3 : 1) * 0.38;
      for (let k = 0; k < n; k++) { const env = Math.exp(-k / tau) * Math.min(1, k / (0.0016 * sr)); add(i0 + k, hp.run(bp.run(noise() * env)) * g); }
    }
    // the surface taking it: two broad bands placed fresh each time, so it never sits on one pitch
    {
      const [bf, bms, bl] = S.body;
      const b1 = new Biquad('bp', bf * rnd(0.75, 1.25), 0.55, sr), b2 = new Biquad('bp', bf * rnd(1.7, 2.3), 0.6, sr);
      const att = 0.0028 * sr * lerp(1.5, 1, Math.min(1, F)), tau = bms / 1000 * sr * lerp(1.0, 1.5, Math.min(1, F));
      const n = Math.ceil(tau * 7 + att), g = bl * lv * lerp(0.55, 1.2, Math.min(1, F)) * 2.6;
      for (let k = 0; k < n; k++) { const env = (1 - Math.exp(-k / att)) * Math.exp(-k / tau), w = noise() * env; add(i0 + k, (b1.run(w) + b2.run(w) * 0.15) * g); }
    }
  }
  // the weight going in behind the main strike: low-passed noise, no tone. Creeping, a short soft press; charging,
  // a long heavy slam with a deeper layer under it (the whole body coming down on that limb)
  {
    const [wf, wl] = S.weight;
    const fb = wf * lerp(1.25, 0.8, Math.min(1, F)) * rnd(0.9, 1.1);
    const b1 = new Biquad('lp', fb, 0.9, sr), b2 = new Biquad('lp', fb * 1.3, 0.7, sr);
    const att = lerp(0.005, 0.0028, Math.min(1, F)) * sr, tau = lerp(14, 44, Math.min(1, F)) / 1000 * sr * rnd(0.9, 1.1);
    const n = Math.ceil(tau * 6 + att), g = wl * lerp(0.4, 1.7, Math.min(1, F)) * 6;
    for (let k = 0; k < n; k++) { const env = (1 - Math.exp(-k / att)) * Math.exp(-k / tau); add(t0 + k, b2.run(b1.run(noise() * env)) * g); }
    if (F > 0.45) {
      const s1 = new Biquad('lp', 62 * rnd(0.9, 1.1), 0.8, sr), s2 = new Biquad('lp', 80, 0.7, sr);
      const tau2 = lerp(18, 42, Math.min(1, (F - 0.45) / 0.6)) / 1000 * sr, n2 = Math.ceil(tau2 * 6);
      const g2 = wl * Math.pow((F - 0.45) / 0.6, 1.3) * 8;
      for (let k = 0; k < n2; k++) { const env = (1 - Math.exp(-k / (0.002 * sr))) * Math.exp(-k / tau2); add(t0 + k, s2.run(s1.run(noise() * env)) * g2); }
    }
  }
  // a metal grating or plate: a short dull clank under the tip, damped at once (no ring)
  if (S.clank) {
    const bp = new Biquad('bp', rnd(420, 620), 2.5, sr), tau = 0.012 * sr;
    for (let k = 0; k < tau * 6; k++) add(t0 + k, bp.run(noise() * Math.exp(-k / tau)) * 0.9 * lerp(0.4, 1.2, Math.min(1, F)));
  }
  // charging, the limb skids as it pushes off: grit dragged across the surface (a fabric swish on carpet)
  if (F > 0.5) {
    const sk = Math.pow((F - 0.5) / 0.6, 1.2);
    const j = t0 + Math.floor(rnd(0.012, 0.03) * sr), n = Math.floor(rnd(0.05, 0.11) * sr);
    const bp = new Biquad('bp', (S.swish || 2300) * rnd(0.85, 1.15), 0.8, sr), gb = new Biquad('bp', rnd(2600, 3400), 1.3, sr);
    for (let k = 0; k < n; k++) {
      const u = k / n, env = Math.sin(Math.PI * Math.min(1, u * 1.8)) ** 1.4 * (1 - u) ** 0.6;
      let x = bp.run(noise()) * 0.45;
      if (S.grit) x += gb.run(Math.random() < S.grit * 2 ? noise() * 3 : 0) * 1.1;
      add(j + k, x * env * sk * 0.28);
    }
  }
  // something loose settling a beat after (a ceiling tile lifting in its grid, a raised floor panel)
  if (S.rattle) {
    const j = t0 + Math.floor(rnd(0.012, 0.03) * sr), bp = new Biquad('bp', rnd(1300, 2100), 1.2, sr), tau = 0.003 * sr;
    const g = S.rattle * lerp(0.3, 1.2, Math.min(1, F));
    for (let r = 0; r < 1 + Math.floor(F * 2.5); r++) {
      const jr = j + Math.floor(r * rnd(0.009, 0.02) * sr);
      for (let k = 0; k < tau * 6; k++) add(jr + k, bp.run(noise() * Math.exp(-k / tau)) * g * (r ? 0.5 : 1));
    }
  }
  if (S.shards) {
    for (let s = 0; s < 3 + Math.floor(F * 4); s++) {
      const j = Math.floor(rnd(0.006, 0.08) * sr), bp = new Biquad('bp', rnd(3500, 7500), 4, sr), tau = rnd(0.002, 0.006) * sr, g = rnd(0.15, 0.4) * lerp(0.4, 1, Math.min(1, F));
      for (let k = 0; k < tau * 6; k++) add(j + k, bp.run(noise() * Math.exp(-k / tau)) * g);
    }
  }
  if (S.wet) {
    const j = t0 + Math.floor(rnd(0.03, 0.06) * sr), hp = new Biquad('hp', 2600, 0.7, sr), bp = new Biquad('bp', rnd(3500, 5000), 0.9, sr);
    const n = Math.floor(rnd(0.012, 0.022) * sr), g = S.wet * 0.5 * lerp(0.5, 1.3, Math.min(1, F));
    for (let k = 0; k < n; k++) add(j + k, bp.run(hp.run(noise())) * Math.sin(Math.PI * k / n) * g);
  }
  if (S.water) {
    const depth = S.water * lerp(0.5, 1.4, Math.min(1, F)), n = Math.floor(lerp(0.06, 0.2, Math.min(1, depth)) * sr), bp = new Biquad('bp', 500, 0.9, sr);
    const f0 = rnd(380, 520), f1 = rnd(1100, 1500);
    for (let k = 0; k < n; k++) {
      if ((k & 63) === 0) bp.set('bp', f0 + (f1 - f0) * Math.sqrt(k / n), 0.9, sr);
      add(t0 + k, bp.run(noise()) * Math.min(1, k / (0.006 * sr)) * (1 - k / n) ** 2.2 * depth * 0.6);
    }
  }
  // the top end rolls off, more so the softer it lands; overall level follows the force steeply, so a creep is
  // far quieter than a charge, not just duller
  const air = lerp(Math.min(1500, S.air), Math.min(4200, S.air), Math.pow(Math.min(1, F), 0.6));
  const a1 = new Biquad('lp', air, 0.6, sr), a2 = new Biquad('lp', air * 1.3, 0.6, sr), dcb = new Biquad('hp', 32, 0.7, sr);
  const g = 0.3 * lerp(0.5, 1, Math.pow(Math.min(1, F), 1.1)) * (F > 1 ? 1 + (F - 1) * 1.5 : 1) * rnd(0.88, 1.08);
  const fade = Math.floor(0.012 * sr);
  for (let i = 0; i < len; i++) out[i] = dcb.run(a2.run(a1.run(out[i]))) * g * (i > len - fade ? (len - i) / fade : 1);
  return out;
}

// sound for one landing, played through the game's positional audio. Each kind (surface, limb, how hard) keeps a
// small pool of buffers, rendered the first few times it comes up, then drawn from at random, never the same one
// twice running, each nudged in pitch and level
function playMPlant(d, t, o) {
  const F = clamp(o.force ?? 0.5, 0, 1.2), lvl = Math.min(5, Math.round(F * 4)), key = `${o.surface}|${o.limb}|${o.stair ? 1 : 0}|${lvl}`;
  const pools = this.mPools || (this.mPools = new Map());
  let p = pools.get(key); if (!p) pools.set(key, p = { bufs: [], last: -1 });
  let i;
  if (p.bufs.length < 5) {
    const sr = this.ctx.sampleRate, x = renderMStep(sr, o.surface, { force: lvl / 4, limb: o.limb, stair: o.stair });
    const b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
    i = p.bufs.push(b) - 1;
  } else { i = Math.floor(Math.random() * (p.bufs.length - 1)); if (i >= p.last) i++; }
  p.last = i;
  // the bucket's level, eased toward this landing's own force
  const k = lvl ? Math.pow(Math.max(0.03, F) / (lvl / 4), 1.35) : 1;
  const s = this.src(p.bufs[i], false, rnd(0.95, 1.05)), g = this.gain((o.v ?? 1) * clamp(k, 0.5, 1.6) * rnd(0.9, 1.05));
  s.connect(g); g.connect(d); s.start(t);
}

// hook the monster's gait: called once its body exists. Every hand or foot it puts down plays where it lands
export function hookMonsterSteps(mo, G) {
  const s = mo.body && mo.body.s;
  if (!s || s.onPlant || !G.audio) return !!(s && s.onPlant);
  const S = G.audio.sounds; if (!S.mplant) S.mplant = playMPlant;
  s.onPlant = (L, plant) => {
    if (!G.audio || !mo.active || !plant) return;
    const B = mo.brain, where = B && B.where, f = mo.floor;
    const onStair = where === 'stair', inShaft = where === 'shaft';
    if (!onStair && !inShaft && f && f.def.monsterSilent) return;
    // how hard: from how fast the body is going (it creeps at about 0.7 m/s, walks 1.2 to 2.7, charges 5.3,
    // lunges 8.5). Told to go quietly, it never lands hard
    const sp = Math.max(0, s.speed || 0);
    let force = clamp((sp - 0.4) / 4.9, 0.03, sp > 6 ? 1.15 : 1);
    if ((mo.stepVol ?? 1) < 0.5) force = Math.min(force, 0.35);
    const n = plant.n, p = plant.p;
    const face = n.y > 0.7 ? 'floor' : n.y < -0.7 ? 'ceiling' : 'wall';
    const hard = f && (f.def.reverb === 'garage' || f.def.reverb === 'server' || f.level < 0);
    let surface;
    if (inShaft) surface = 'metal';
    else if (onStair) surface = face === 'floor' ? 'conc' : 'concwall';
    else if (face === 'floor') surface = (f && ((f.def.surface && f.def.surface(p.x, p.z)) || f.surfaceAt(p.x, p.z))) || 'conc';
    else if (face === 'wall') surface = hard ? 'concwall' : 'wall';
    else surface = hard ? 'concwall' : 'ceiling';
    if (!MS[surface]) surface = 'conc';
    emit('mon:step', { x: p.x, y: p.y, z: p.z, n: { x: n.x, y: n.y, z: n.z }, limb: L.end === 'hand' ? 'fist' : 'foot', side: L.side || 1, drag: 0, gait: sp > 4 ? 'run' : 'walk', speed: sp, force, where: where || 'floor', level: mo.level, surface });
    // a hard landing carries much further than a soft one
    G.audio.play('mplant', {
      pos: { x: p.x, y: p.y, z: p.z }, surface, force, limb: L.end === 'hand' ? 'hand' : 'foot',
      stair: onStair && face === 'floor', ref: lerp(1.5, 3.2, Math.min(1, force)), rev: 0.65,
    });
  };
  return true;
}
