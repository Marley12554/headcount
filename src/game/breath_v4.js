// The player breathing v4 (2026-12-20): a throat-and-mouth path plus a separate air-at-the-lips path. The user:
// even more human, but it sounds like breathing through a mask, not one single voice (two layers summed, and a
// fixed cavity of resonances). Not used by the game; kept on the user's word.
// The player's own breathing when winded, rendered as sample math one breath at a time, so no two are the
// same. What a tired person sounds like close up is air: a soft "hhh" out of an open mouth, and a quieter,
// gentler draw in. Earlier tries are kept, unused, beside this file: plain filtered hiss (breath_eerie.js:
// not human), a voiced formant breath (breath_v2.js: "HAA PO"), and v3 (breath_v3.js: human, but a whoosh
// through an old mic: everything above 3-4 kHz cut, and the air fluttering 7 times a second, which made it
// sound like little compressors). So here:
//   the air at the lips: a soft, open top end up to ~9 kHz on its own path, which is the clarity of a breath
//   heard close (without it, it's a telephone)
//   a steady flow: the strength drifts only slowly and a little, never flutters
//   no clear vowel: the mouth's resonances are wider than a spoken vowel's, clear enough to sound like a mouth
//   no voice, in or out
//   no hard starts: a breath out swells in over ~100 ms, a breath in over a third of its length
//   nothing deep or boomy: no nose hum, the bottom kept light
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
export function renderBreathV4(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const e = Math.max(0, Math.min(1, effort));
  const d = dur || (inhale ? rnd(0.45, 0.65) : rnd(0.55, 0.8)) * (1 - e * 0.15);
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  const k = rnd(0.94, 1.06);
  // the mouth and throat: a relaxed open mouth, resonances wider than a spoken vowel's but clear enough to
  // sound like a mouth (out: a neutral "uh" shape; in: a little higher, the tongue drawn back)
  const res = inhale ? [[820 * k, 360, 0.5], [1750 * k, 460, 0.38], [2800 * k, 600, 0.2]] : [[600 * k, 230, 0.62], [1450 * k, 290, 0.45], [2500 * k, 380, 0.24]];
  const rs = res.map(([f, bw, l]) => ({ r: new Reson(f, bw, sr), l }));
  const tilt = new OnePole(inhale ? 3200 : 2800, sr);
  // the air at the lips: the open top end, on its own (high-passed, rolled off very high)
  let ax = 0, ay = 0; const aK = Math.exp(-TAU * (inhale ? 3200 : 2600) / sr);
  const aTop = new OnePole(9000, sr), aLvl = inhale ? 0.085 : 0.13;
  // a slow drift in the flow, never a flutter
  const drift = new OnePole(2.2, sr);
  let hpX = 0, hpY = 0; const hpK = Math.exp(-TAU * (inhale ? 220 : 140) / sr);
  const att = (inhale ? rnd(0.3, 0.38) : rnd(0.15, 0.2)) * d;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / sr;
    // in: a slow, smooth swell and a gentle close (no edge at either end); out: a soft rise, a long fall
    const env = inhale
      ? Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, t / att)), 2) * Math.pow(Math.cos(0.5 * Math.PI * Math.max(0, (u - 0.62) / 0.38)), 1.5)
      : Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, t / att)), 2) * Math.pow(1 - u, 1.3);
    const flow = 1 + drift.lp(gauss() * 6) * 0.1;
    const w = gauss() * 0.5 * flow;
    // the throat and mouth
    const c = tilt.lp(w);
    let x = c * 0.25;
    for (const h of rs) x += h.r.run(c) * h.l;
    hpY = hpK * (hpY + x - hpX); hpX = x;
    // the air at the lips
    ay = aK * (ay + w - ax); ax = w;
    const air = aTop.lp(ay) * aLvl;
    out[i] = (hpY + air) * env;
  }
  // levels: the draw in well under the push out (it's the quieter half of a breath)
  let s2 = 0; for (let i = 0; i < n; i++) s2 += out[i] * out[i];
  const g = (inhale ? 0.0095 : 0.02) * (0.55 + e * 0.6) / Math.sqrt(s2 / n + 1e-12);
  const fo = Math.floor(0.03 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i > n - fo ? (n - i) / fo : 1);
  return out;
}
