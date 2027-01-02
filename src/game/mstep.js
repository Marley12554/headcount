// The monster's footfalls. It's a great weight on two feet, one of them bad, and when it runs it comes down on its fists
// as well: every one of those lands with its own sound, on the frame it lands (the monster says so: 'mon:step', events.js), and is
// heard from where it is through whatever's between (carry.js, mosound.js).
//
// What makes one: something broad and soft slapping down; the weight going in behind it, a deep push driven till it has
// overtones, because a phone's speaker plays nothing under about 150 Hz and it has to be frightening there too; the floor
// taking it, and going on giving for a moment after; then, on the bad side, the joint working as it straightens. Nothing in it rings (a ringing
// mode is what made earlier steps read as hollow, or as a drum), so the weight is mostly noise, low and thick, with only the start of it pushed: a
// falling note by itself is a kick drum. How heavy it seems is how much there is at 90 to 350 Hz and how slowly that goes, against how little click.
// Pure sample math, whole in itself (its text is run in a worker), so nothing stutters while they're made.
const TABLE = {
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
export const MSTEP_SURFACES = Object.keys(TABLE);

// what each surface does: crack: the hard point striking [band Hz, Q, decay ms, level]; body: the surface taking it [band Hz,
// decay ms, level]; weight [low-pass Hz, level]; grit, rattle (something loose settling), wet, water, shards, clank; air: the
// top end rolls off above this
// gait: 'walk' (roaming) | 'stalk' (looking for something) | 'run' (coming). limb: 'foot' | 'fist'. bad: the bad leg
export function heavyKit(sr, MS) {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), noise = () => Math.random() * 2 - 1;
  function BQ(type, f, q) {
    const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; let b0, b1, b2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; const a1 = -2 * c / a0, a2 = (1 - al) / a0;
    return (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  }
  // noise in a band, starting at i0, dying away over tau s, at a level that doesn't depend on how wide the band is
  function burst(out, i0, lo, hi, tau, level, att = 0.0015, len = 6) {
    const n = Math.min(out.length - i0, Math.ceil(tau * len * sr)); if (n < 8) return; const a = BQ('hp', lo, 0.7), b = BQ('lp', hi, 0.7), t = new Float32Array(n); let e = 0, w = 0;
    for (let k = 0; k < 200; k++) b(a(noise()));
    for (let k = 0; k < n; k++) { const x = b(a(noise())), v = Math.min(1, k / (att * sr)) * Math.exp(-k / (tau * sr)); t[k] = x * v; e += x * x; w++; }
    const g = level / Math.sqrt(e / w + 1e-9); for (let k = 0; k < n; k++) out[i0 + k] += t[k] * g;
  }
  // the weight: a low push that falls as it goes in, driven
  function push(out, i0, f0, f1, tf, dec, drive, level) {
    const n = Math.min(out.length - i0, Math.ceil(dec * 7 * sr)), dn = Math.tanh(drive); let ph = 0;
    for (let k = 0; k < n; k++) { const t = k / sr; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / tf)) / sr; out[i0 + k] += Math.tanh(Math.sin(ph) * Math.exp(-t / dec) * Math.min(1, t / 0.003) * drive) / dn * level; }
  }
  return function render(surface, gait = 'walk', limb = 'foot', bad = false) {
    const S = MS[surface] || MS.conc, run = gait === 'run', soft = gait === 'stalk', fist = limb === 'fist', len = Math.ceil(sr * (run ? 0.6 : soft ? 0.7 : 0.95)), out = new Float32Array(len), i0 = Math.ceil(0.003 * sr), at = (s) => i0 + Math.ceil(s * sr);
    const [bf, bms, bl] = S.body, W = S.weight[1], j = () => rnd(0.88, 1.13), hard = S.crack ? S.crack[3] : 0;
    // the slap of it, and the floor under it
    burst(out, i0, bf * 0.45 * j(), bf * 1.9 * j(), (bms / 1000) * (run ? 2.0 : 1.6), bl * (soft ? 0.5 : run ? 1.05 : 0.8), 0.002);
    if (hard) burst(out, i0, S.crack[0] * 0.45, S.crack[0] * 1.15 * j(), S.crack[2] / 1000 * (fist ? 1.6 : 1.1), hard * (soft ? 0.16 : fist ? 0.8 : run ? 0.62 : 0.42), 0.001);
    // the weight
    if (soft) push(out, i0, 84 * j(), 42, 0.045, 0.075, 1.9, 0.5 * W);
    else if (run) push(out, i0, (fist ? 140 : 118) * j(), fist ? 50 : 43, 0.026, fist ? 0.075 : 0.095, 3.4, 1.0 * W);
    else push(out, i0, 104 * j(), bad ? 42 : 38, 0.04, bad ? 0.10 : 0.12, 3.2, (bad ? 0.95 : 1.1) * W);
    burst(out, i0, 34, 120, soft ? 0.07 : run ? 0.085 : 0.13, (soft ? 0.55 : run ? 0.9 : 1.15) * W, 0.004);
    // the part of it a phone can play: the whole floor knocked, thick and broad, and what stands on it
    burst(out, i0, 95, 300 * j(), soft ? 0.055 : run ? 0.07 : 0.095, (soft ? 0.6 : run ? 1.35 : 1.4) * Math.max(0.85, W), 0.0025);
    burst(out, i0, 190, 620 * j(), soft ? 0.03 : run ? 0.042 : 0.05, (soft ? 0.36 : run ? 0.95 : 0.85) * Math.max(0.8, W), 0.002);
    // and giving under it after the blow: no edge to it at all, it only swells and goes
    if (!soft) burst(out, at(run ? 0.03 : 0.045), 55, 230, run ? 0.07 : 0.12, (run ? 0.5 : 0.62) * W, 0.022);
    // walking, it rolls down onto the front of the foot: a second, smaller landing behind the first
    if (!run && !fist) { const d = rnd(0.085, 0.12) * (soft ? 1.5 : 1); burst(out, at(d), 90, 360, 0.045, soft ? 0.18 : 0.5, 0.005); if (!soft) burst(out, at(d), 38, 130, 0.07, 0.5 * W, 0.006); burst(out, at(d), bf * 0.5, bf * 1.6, bms / 1000, bl * (soft ? 0.14 : 0.26), 0.003); }
    // the knuckles, one after another
    if (fist) for (let k = 0; k < 3; k++) burst(out, at(rnd(0.004, 0.026)), 420, 1900, 0.005, rnd(0.2, 0.5) * (soft ? 0.4 : 1), 0.0008);
    // the bad leg takes the weight: the joint, grinding as it straightens. A handful of dull, uneven cracks, never a run of ticks
    if (bad && !run) { let t = rnd(0.17, 0.24); const n = 5 + Math.floor(Math.random() * 5); for (let k = 0; k < n && t < len / sr - 0.08; k++) { burst(out, at(t), 260, 1250 * j(), rnd(0.003, 0.009), rnd(0.09, 0.3) * (soft ? 0.7 : 1), 0.0008); t += rnd(0.012, 0.075); } }
    if (S.clank) burst(out, i0, 330, 780, 0.014, 0.55 * (soft ? 0.4 : 1));
    if (run && !fist) burst(out, at(rnd(0.03, 0.05)), (S.swish || 1900) * 0.55, (S.swish || 1900) * 1.6, 0.05, S.swish ? 0.13 : 0.17, 0.02); // tearing away again
    if (S.rattle) for (let k = 0; k < (soft ? 1 : 3); k++) burst(out, at(rnd(0.015, 0.09)), 900, 2300, 0.006, S.rattle * rnd(0.2, 0.55) * (soft ? 0.5 : 1));
    if (S.shards) for (let k = 0; k < 6; k++) burst(out, at(rnd(0.004, 0.12)), 3000, 7500, 0.004, rnd(0.08, 0.25));
    if (S.wet) burst(out, at(0.05), 2400, 5200, 0.012, S.wet * 0.3, 0.006);
    if (S.water) burst(out, i0, 380, 1700, 0.09, S.water * 0.6, 0.012);
    // everything together: rounded over rather than cut off, and the top rolled away
    const air = soft ? Math.min(2200, S.air) : Math.min(run ? 5200 : 3800, S.air), l1 = BQ('lp', air, 0.65), h1 = BQ('hp', 30, 0.7), fade = Math.floor(0.03 * sr), jv = rnd(0.9, 1.06) * (soft ? 0.68 : 1);
    for (let k = 0; k < len; k++) out[k] = h1(l1(Math.tanh(out[k] * 0.62 * jv) * 0.92)) * (k > len - fade ? (len - k) / fade : 1);
    return out;
  };
}

// ---------- in the game ----------
// which of the surfaces a limb came down on (they come from the floor it's on), folded into the few that sound different
const FOLD = { stone: 'tile', pavement: 'conc', asphalt: 'conc', brick: 'conc', roof: 'conc', soil: 'carpet', grass: 'carpet', crop: 'carpet', plenum: 'raised', gravel: 'conc', puddle: 'wet', water: 'wet', wall: 'wood', concwall: 'conc', ceiling: 'raised', glass: 'glass' };
export const foldSurface = (s) => FOLD[s] || (TABLE[s] ? s : 'conc');
const KINDS = [['walk', 'foot', 0], ['walk', 'foot', 1], ['stalk', 'foot', 0], ['stalk', 'foot', 1], ['stalk', 'fist', 0], ['run', 'foot', 0], ['run', 'fist', 0]], EACH = 4;
export class HeavySteps {
  constructor(ctx) { this.ctx = ctx; this.sr = 32000; this.pools = new Map(); this.last = new Map(); this.r = null; }
  key(surface, gait, limb, bad) { return `${surface}|${gait}|${limb}|${bad ? 1 : 0}`; }
  put(key, x) { const b = this.ctx.createBuffer(1, x.length, this.sr); b.copyToChannel(x, 0); if (!this.pools.has(key)) this.pools.set(key, []); this.pools.get(key).push(b); return b; }
  // the ones it'll want, made ahead in a worker
  make(surfaces) {
    const want = surfaces.map(foldSurface).filter((s, i, a) => a.indexOf(s) === i && !this.pools.has(this.key(s, 'walk', 'foot', 0))); if (!want.length) return Promise.resolve();
    return new Promise((ok) => {
      const url = URL.createObjectURL(new Blob([`const R=(${heavyKit})(${this.sr},${JSON.stringify(TABLE)});for(const s of ${JSON.stringify(want)})for(const [g,l,b] of ${JSON.stringify(KINDS)})for(let i=0;i<${EACH};i++){const x=R(s,g,l,!!b);postMessage([s+'|'+g+'|'+l+'|'+b,x],[x.buffer])}postMessage(0)`], { type: 'text/javascript' }));
      const w = new Worker(url), end = () => { w.terminate(); URL.revokeObjectURL(url); ok(); };
      w.onmessage = (e) => (e.data ? this.put(e.data[0], e.data[1]) : end()); w.onerror = (e) => { e.preventDefault(); end(); };
    });
  }
  get(surface, gait, limb, bad) {
    const s = foldSurface(surface), g = gait === 'lunge' ? 'run' : gait, k = this.key(s, g, limb, bad && g !== 'run' && limb === 'foot'); let p = this.pools.get(k);
    if (!p || !p.length) { if (!this.r) this.r = heavyKit(this.sr, TABLE); return this.put(k, this.r(s, g, limb, !!bad && g !== 'run' && limb === 'foot')); }
    let i = Math.floor(Math.random() * p.length); if (p.length > 1 && i === this.last.get(k)) i = (i + 1) % p.length; this.last.set(k, i); return p[i];
  }
}

import { emit } from './events.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// (the old monster's gait told as the new one's events; goes when the new body is in)
export function hookMonsterSteps(mo, G) {
  const s = mo.body && mo.body.s;
  if (!s || s.onPlant || !G.audio) return !!(s && s.onPlant);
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
    if (!TABLE[surface]) surface = 'conc';
    emit('mon:step', { x: p.x, y: p.y, z: p.z, n: { x: n.x, y: n.y, z: n.z }, limb: L.end === 'hand' ? 'fist' : 'foot', side: L.side || 1, drag: 0, gait: sp > 4 ? 'run' : 'walk', speed: sp, force, where: where || 'floor', level: mo.level, surface });
  };
  return true;
}
