// The player breathing v3 (2026-12-20): mostly air, wide mouth resonances, no voice. The user: much closer to
// human, but the breath out a whoosh of wind ("tiny air compressors firing together", "an old mic") and the
// breath in a little artificial and sharp. Not used by the game; kept on the user's word.
// The player's own breathing when winded, rendered as sample math one breath at a time, so no two are the
// same. What a tired person sounds like close up is mostly air: a soft "hhh" out of an open mouth, shaped only
// loosely by it, and a quieter, softer draw in. Two earlier tries are kept, unused, beside this file: plain
// filtered hiss (breath_eerie.js: read as something not human) and a voiced, formant-shaped breath
// (breath_v2.js: read as "HAA PO", a monstrous inhale, a digital exhale and a far too deep nose breath).
// So here:
//   no clear vowel: the mouth's resonances are two to three times wider than a vowel's, so the air is only
//   coloured by it, never says "aa" or "o"
//   no voice in the draw in, ever; on the way out only a faint, rough, low catch at the hardest, never a tone
//   no hard starts: every breath swells in over 60-120 ms and fades out
//   nothing deep or boomy: no nose hum, the bottom kept light, the top kept soft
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
export function renderBreathV3(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const e = Math.max(0, Math.min(1, effort));
  const d = dur || (inhale ? rnd(0.45, 0.65) : rnd(0.55, 0.8)) * (1 - e * 0.15);
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  const k = rnd(0.93, 1.07);
  // the mouth: two broad humps (an open, relaxed mouth: no vowel), plus some of the plain air
  // (a hint of an open mouth: wider than a vowel's formants, so the air is coloured, not speaking)
  const humps = inhale ? [[950 * k, 520, 0.45], [2000 * k, 750, 0.32]] : [[680 * k, 320, 0.6], [1400 * k, 420, 0.42], [2500 * k, 560, 0.2]];
  const rs = humps.map(([f, bw, l]) => ({ r: new Reson(f, bw, sr), l }));
  const tilt = new OnePole(inhale ? 2200 : 1700, sr), top1 = new OnePole(inhale ? 3200 : 3000, sr), top2 = new OnePole(inhale ? 4200 : 3800, sr);
  const wob = new OnePole(7, sr);
  let hpX = 0, hpY = 0; const hpK = Math.exp(-TAU * (inhale ? 380 : 260) / sr);
  // the catch in the throat at the hardest breaths out: not a tone, a few rough, irregular low pulses that
  // gate the air (as a tired throat does), faint
  const rough = inhale ? 0 : Math.max(0, (e - 0.6) / 0.4) * 0.35;
  let ph = 0, per = sr / rnd(95, 110), gate = 1;
  const att = (inhale ? rnd(0.16, 0.22) : rnd(0.14, 0.2)) * d;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / sr;
    // in: a slow swell to two thirds of the way and a gentle close; out: a soft rise, then a long fall
    const env = inhale
      ? Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, u / 0.62)), 2) * Math.pow(Math.max(0, 1 - Math.max(0, u - 0.62) / 0.38), 1.6)
      : Math.pow(Math.sin(0.5 * Math.PI * Math.min(1, t / att)), 2) * Math.pow(1 - u, 1.25);
    let w = tilt.lp(gauss() * 0.6) * (1 + wob.lp(gauss() * 2.2) * 0.5);
    if (rough > 0 && u < 0.5) {
      ph += 1; if (ph >= per) { ph -= per; per = sr / (rnd(92, 112)) * (1 + gauss() * 0.06); gate = 1 - rough * (0.5 + Math.random() * 0.5); }
      const local = ph / per; w *= local < 0.35 ? 1 : gate + (1 - gate) * (1 - Math.min(1, (0.5 - u) * 4)) * 0;
    }
    let x = w * 0.35;
    for (const h of rs) x += h.r.run(w) * h.l;
    x = top2.lp(top1.lp(x));
    hpY = hpK * (hpY + x - hpX); hpX = x;
    out[i] = hpY * env;
  }
  // levels: the draw in well under the push out (it's the quieter half of a breath)
  let s2 = 0; for (let i = 0; i < n; i++) s2 += out[i] * out[i];
  const g = (inhale ? 0.011 : 0.02) * (0.55 + e * 0.6) / Math.sqrt(s2 / n + 1e-12);
  const fo = Math.floor(0.03 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i > n - fo ? (n - i) / fo : 1);
  return out;
}
