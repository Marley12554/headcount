// The player breathing as it was for a few minutes on 2026-12-20 (v2): a formant voice with a voiced "huh".
// The user heard it as "HAA PO": a monstrous voiced-sounding inhale, a digital exhale with a hard start, and a
// nose breath far too deep. Not used by the game; kept on the user's word.
// The player's own breathing when winded, rendered as sample math one breath at a time, so no two are the
// same. It is built the way a voice is: a source (air rushing through the throat, and on a hard breath out
// the vocal folds just catching, the "huh" of someone out of breath) run through the shape of the mouth (a
// relaxed open vowel: formant resonators in a chain, as in a speech synthesiser), then out past the lips.
// The breathy voice is what makes it read as a person: noise alone through a filter reads as wind, a vent or
// steam. The noise is also pulsed by each cycle of the voice, as it is in real breathy speech.
//   exhale: "hhAH-hhh": a quick soft onset, the voiced part in the first half falling in pitch, a long tail
//   inhale: through the open mouth, airier and a little higher, swelling and easing, never voiced (a voiced
//           draw in is a gasp, which reads as fright)
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) * 1.7; };

// a two-pole resonator with unity gain at 0 Hz (Klatt's formant filter): chained, they make a vowel
class Reson {
  constructor(f, bw, sr) {
    const r = Math.exp(-Math.PI * bw / sr), c = -r * r, b = 2 * r * Math.cos(TAU * f / sr), a = 1 - b - c;
    this.a = a; this.b = b; this.c = c; this.y1 = 0; this.y2 = 0;
  }
  run(x) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}
class OnePole { constructor(f, sr) { this.k = Math.exp(-TAU * f / sr); this.y = 0; } lp(x) { this.y = x + (this.y - x) * this.k; return this.y; } }

// inhale: true for the draw in, false for the push out. effort 0..1. dur in seconds. returns a Float32Array
export function renderBreathV2(sr, { inhale = false, effort = 0.5, dur = null } = {}) {
  const e = Math.max(0, Math.min(1, effort));
  const d = dur || (inhale ? rnd(0.42, 0.62) : rnd(0.5, 0.78)) * (1 - e * 0.15);
  const n = Math.ceil(d * sr), out = new Float32Array(n);
  // now and then, on easier breaths, the air goes out through the nose: duller, a hum low down, no voice
  const nose = !inhale && Math.random() < 0.35 * (1 - e);
  const k = rnd(0.94, 1.06); // this breath's mouth, a little different each time
  const F = inhale
    ? [[760 * k, 160], [1450 * k, 200], [2650 * k, 260], [3600 * k, 320]]
    : nose ? [[300 * k, 120], [1000 * k, 260], [2300 * k, 300]]
      : [[640 * k, 110], [1180 * k, 130], [2450 * k, 180], [3450 * k, 260]];
  const tract = F.map(([f, bw]) => new Reson(f, bw, sr));
  // the noise of the air: a little tilt (rushing air is darker than white), and lip radiation (a first
  // difference) at the end, which lifts the top again the way a real mouth does
  const tilt = new OnePole(inhale ? 2600 : 1800, sr), wobble = new OnePole(9, sr);
  let lipPrev = 0, hpY = 0, hpX = 0;
  const hpK = Math.exp(-TAU * (inhale ? 220 : 160) / sr);
  // the voice: on a breath out, from a light effort upward; the harder, the more of it
  const voice = inhale || nose ? 0 : Math.max(0, (e - 0.15) / 0.85) * 0.75;
  const f0a = rnd(128, 146), f0b = f0a * rnd(0.78, 0.86); // falls across the "huh"
  let ph = 0, amp = 1, f0 = f0a;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    // loudness of the air
    const air = inhale
      ? Math.pow(Math.sin(Math.PI * Math.pow(u, 1.15)), 2.0)
      : Math.min(1, u / 0.06) * Math.pow(1 - u, 1.5) * (1 - 0.25 * Math.exp(-u * 30));
    // the voice: in quickly, gone by a little past halfway
    const vEnv = voice ? Math.min(1, u / 0.05) * Math.max(0, 1 - u / 0.55) ** 1.3 : 0;
    // glottal cycle (Rosenberg pulse), with the small irregularity of a tired voice
    let g = 0, dg = 0;
    if (vEnv > 0) {
      const prev = ph;
      ph += f0 / sr;
      if (ph >= 1) { ph -= 1; f0 = (f0a + (f0b - f0a) * u) * (1 + gauss() * 0.012); amp = 1 + gauss() * 0.08; }
      const op = 0.45, cl = 0.18;
      const shape = (p) => (p < op ? 0.5 * (1 - Math.cos(Math.PI * p / op)) : p < op + cl ? Math.cos(0.5 * Math.PI * (p - op) / cl) : 0);
      g = shape(ph) * amp; dg = (g - shape(prev < ph ? prev : 0) * amp) * sr / f0 * 0.12;
    }
    // the air, pulsed by the voice where there is one (breathy voice), and wobbling a little in strength
    const w = gauss() * 0.5;
    const turb = 1 + wobble.lp(gauss() * 2.4) * 0.6;
    const asp = tilt.lp(w) * turb * air * (vEnv > 0 ? 1 - 0.55 * vEnv + 0.55 * vEnv * g : 1);
    let x = asp + dg * vEnv * voice;
    for (const r of tract) x = r.run(x);
    // past the lips (a first difference, then a gentle high-pass to keep the rumble out)
    const lip = x - lipPrev; lipPrev = x;
    hpY = hpK * (hpY + lip - hpX); hpX = lip;
    out[i] = hpY;
  }
  // level by effort; the draw in sits a little under the push out
  let s2 = 0; for (let i = 0; i < n; i++) s2 += out[i] * out[i];
  const g = (inhale ? 0.016 : 0.022) * (nose ? 0.7 : 1) * (0.55 + e * 0.6) / Math.sqrt(s2 / n + 1e-12);
  const fi = Math.floor(0.012 * sr), fo = Math.floor(0.04 * sr);
  for (let i = 0; i < n; i++) out[i] *= g * (i < fi ? i / fi : i > n - fo ? (n - i) / fo : 1);
  return out;
}
