// The player's own breathing when winded, rendered as sample math one breath at a time, so no two are the
// same. What a tired person sounds like close up is air: a soft "hhh" out of an open mouth, and a quieter,
// gentler draw in. Earlier tries are kept, unused, beside this file: plain filtered hiss (breath_eerie.js:
// not human), a voiced formant breath (breath_v2.js: "HAA PO"), v3 (breath_v3.js: a whoosh through an old
// mic) and v4 (breath_v4.js: human, but through a mask: a muffled mouth layer and a separate hiss layer
// summed, so two sources, and a fixed set of narrow-ish resonances, a cavity). So here, one source:
//   one stream of air through one filter: a gentle slope (darker as it goes up, never cut off) with a single
//   broad lift where an open mouth carries it, added onto the air itself rather than as a second layer
//   the mouth moves: that lift drifts down a little as a breath out ends and the mouth relaxes, so it's a
//   living mouth, not a fixed cavity
//   no voice, no flutter, no hard starts, nothing deep
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) * 1.7; };

class Reson {
  constructor(f, bw, sr) {
    const r = Math.exp(-Math.PI * bw / sr), c = -r * r, b = 2 * r * Math.cos(TAU * f / sr);
    this.a = 1 - b - c; this.b = b; this.c = c; this.y1 = 0; this.y2 = 0;
  }
  run(x) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}
class OnePole { constructor(f, sr) { this.k = Math.exp(-TAU * f / sr); this.y = 0; } lp(x) { this.y = x + (this.y - x) * this.k; return this.y; } }

// inhale: true for the draw in, false for the push out. effort 0..1. dur in seconds. returns a Float32Array
export function renderBreath(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const e = Math.max(0, Math.min(1, effort));
  const d = dur || (inhale ? rnd(0.45, 0.65) : rnd(0.55, 0.8)) * (1 - e * 0.15);
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  const k = rnd(0.94, 1.06);
  // the mouth's one lift: where it starts and ends in this breath, how wide, how much
  const f0 = (inhale ? 1250 : 1050) * k, f1 = (inhale ? 1300 : 820) * k, bw = inhale ? 1100 : 900, lift = inhale ? 1.1 : 1.4;
  const slope = new OnePole(inhale ? 2400 : 1900, sr), soft = new OnePole(inhale ? 6000 : 6500, sr);
  const drift = new OnePole(2.2, sr);
  let hpX = 0, hpY = 0; const hpK = Math.exp(-TAU * (inhale ? 200 : 150) / sr);
  let r = new Reson(f0, bw, sr);
  const att = (inhale ? rnd(0.3, 0.38) : rnd(0.15, 0.2)) * d;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / sr;
    const env = inhale
      ? Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, t / att)), 2) * Math.pow(Math.cos(0.5 * Math.PI * Math.max(0, (u - 0.62) / 0.38)), 1.5)
      : Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, t / att)), 2) * Math.pow(1 - u, 1.3);
    // the mouth moving: retune the lift every 5 ms, keeping its state so nothing clicks
    if ((i & 255) === 0) { const nr = new Reson(f0 + (f1 - f0) * u, bw, sr); nr.y1 = r.y1; nr.y2 = r.y2; r = nr; }
    const flow = 1 + drift.lp(gauss() * 6) * 0.1;
    // one stream of air, one shaping: the slope, plus the mouth's lift on that same stream
    const a = soft.lp(slope.lp(gauss() * 0.5 * flow));
    const x = a + r.run(a) * lift;
    hpY = hpK * (hpY + x - hpX); hpX = x;
    out[i] = hpY * env;
  }
  // levels: the draw in well under the push out (it's the quieter half of a breath)
  let s2 = 0; for (let i = 0; i < n; i++) s2 += out[i] * out[i];
  const g = (inhale ? 0.0095 : 0.02) * (0.55 + e * 0.6) / Math.sqrt(s2 / n + 1e-12);
  const fo = Math.floor(0.03 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i > n - fo ? (n - i) / fo : 1);
  return out;
}
