// Night insects in the woods, made in code. Built from how the real ones sing:
// - field crickets (Gryllus): chirps of 3-5 syllables, syllable period ~42 ms (pulses ~20 ms), 2-3 chirps a
//   second, a pure-ish tone near 4.5-5 kHz that falls a little across each pulse as the wing closes
// - tree crickets (Oecanthus): a lower, softer ~2.8 kHz chirp about twice a second at a mild night (Dolbear:
//   chirps in 15 s + 40 = degrees F), the ones near each other chirping together
// - ground crickets (Allonemobius): a high (~7 kHz) continuous trill that runs for seconds at a time
// - katydids: a raspy, broadband two- or three-part call about once a second, a few of them, answering
// One "patch" is a mono loop of several of these at different distances (farther: quieter and duller, since
// air soaks up the highs). The game places patches all round the clearing as positional sources, so the
// sound comes from the trees, and a far, dull chorus of many fills in behind them.
const TAU = Math.PI * 2;

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// one stridulation pulse: a tone that falls slightly in pitch, a quick rise and a softer fall, a little rasp
function pulse(d, len, sr, i0, dur, f0, amp, lp, r, { fall = 0.03, h2 = 0.1, h3 = 0.03, rasp = 0.04 } = {}) {
  const n = Math.floor(dur * sr), atk = Math.max(1, Math.floor(n * 0.18));
  let ph = r() * TAU, s1 = 0, s2 = 0, nz = 0;
  for (let j = 0; j < n; j++) {
    const u = j / n;
    const e = j < atk ? Math.sin((j / atk) * Math.PI / 2) : Math.pow(1 - (j - atk) / (n - atk), 1.3);
    ph += TAU * f0 * (1 - fall * u) / sr;
    nz += 0.5 * ((r() * 2 - 1) - nz);
    const x = (Math.sin(ph) + h2 * Math.sin(2 * ph + 0.7) + h3 * Math.sin(3 * ph + 1.9) + rasp * nz) * e * amp;
    // two one-pole lowpasses: distance dulls it
    s1 += lp * (x - s1); s2 += lp * (s1 - s2);
    d[(i0 + j) % len] += s2;
  }
}

function* fieldCricket(d, len, sr, sec, r, amp, lp) {
  const f0 = 4400 + r() * 650, per = 0.34 + r() * 0.12;   // 2.4-2.9 chirps a second
  let t = r() * 2;
  while (t < sec) {
    // now and then it stops for a while, as they do
    if (r() < 0.04) { t += 1.5 + r() * 3; continue; }
    const k = 3 + Math.floor(r() * 3);                    // 3-5 syllables
    let sp = 0.039 + r() * 0.004;
    const ca = amp * (0.85 + r() * 0.3);
    for (let s = 0; s < k; s++) {
      pulse(d, len, sr, Math.floor(t * sr), 0.017 + r() * 0.005, f0 * (1 + (r() - 0.5) * 0.006), ca * (s === 0 ? 0.75 : 1) * (0.9 + r() * 0.2), lp, r, { h2: 0.12 * lp + 0.02 });
      t += sp; sp *= 1.03;                                   // the syllables spread out a little through a chirp
    }
    yield;
    t += per * (0.92 + r() * 0.16) - k * 0.04;
  }
}

// tree crickets near each other share a clock: pass the patch's chirp period and phase
function* treeCricket(d, len, sr, sec, r, amp, lp, clock) {
  const f0 = 2650 + r() * 300, lag = (r() - 0.5) * 0.035;
  for (let t = clock.phase + lag; t < sec; t += clock.per * (1 + (r() - 0.5) * 0.02)) {
    if (t < 0) continue;
    if (r() < 0.03) { t += 2 + r() * 2; continue; }
    const ca = amp * (0.85 + r() * 0.3);
    const np = 7 + Math.floor(r() * 3);                   // a short burst of pulses: one "treet"
    for (let p = 0; p < np; p++) pulse(d, len, sr, Math.floor((t + p * 0.0135) * sr), 0.0105, f0, ca * Math.sin(Math.PI * (p + 0.5) / np), lp, r, { fall: 0.01, h2: 0.05, h3: 0.01, rasp: 0.02 });
    yield;
  }
}

function* groundCricket(d, len, sr, sec, r, amp, lp) {
  const f0 = 6800 + r() * 900, rate = 32 + r() * 18;      // a fast, high trill
  let t = r() * 3;
  while (t < sec) {
    const run = 2 + r() * 6, ca = amp * (0.8 + r() * 0.4);
    for (let u = 0; u < run && t + u < sec; u += 1 / rate) { pulse(d, len, sr, Math.floor((t + u) * sr), 0.012, f0, ca * (0.85 + r() * 0.3), lp, r, { fall: 0.02, h2: 0.04, h3: 0, rasp: 0.06 }); if (((u * rate) | 0) % 8 === 7) yield; }
    t += run + 0.4 + r() * 3;
  }
}

// katydid: a raspy noise call (each part a quick run of wing-tooth clicks), "ka-ty-did", about once a second
function* katydid(d, len, sr, sec, r, amp, lp) {
  const per = 0.95 + r() * 0.35, fc = 5000 + r() * 2500;
  for (let t = r() * per; t < sec; t += per * (0.94 + r() * 0.12)) {
    if (r() < 0.08) { t += 2 + r() * 3; continue; }
    const parts = r() < 0.6 ? 3 : 2;
    for (let q = 0; q < parts; q++) {
      const t0 = t + q * 0.13, dur = 0.045 + r() * 0.025, n = Math.floor(dur * sr), i0 = Math.floor(t0 * sr);
      const clk = 380 + r() * 160;                          // tooth-strike rate inside each part
      let b1 = 0, b2 = 0, s1 = 0, s2 = 0;
      const w = TAU * fc / sr, bq = 0.35;
      for (let j = 0; j < n; j++) {
        const u = j / n, env = Math.sin(Math.PI * u) ** 0.8;
        const strike = Math.max(0, Math.sin(TAU * clk * j / sr)) ** 6;
        // white noise through a two-pole resonator at the call's centre
        const x0 = (r() * 2 - 1);
        const y = x0 + 2 * Math.cos(w) * (1 - bq) * b1 - (1 - bq) * (1 - bq) * b2; b2 = b1; b1 = y;
        const x = y * 0.12 * (0.35 + strike) * env * amp * (q === parts - 1 ? 0.85 : 1);
        s1 += lp * (x - s1); s2 += lp * (s1 - s2);
        d[(i0 + j) % len] += s2;
      }
    }
    yield;
  }
}

// a patch: a few insects at mixed distances, as one mono loop. near: a nearby cluster, some within a few
// metres; far: a field of many, all far off, which blurs into a soft continuous shimmer. A generator, so the
// game can build it a few milliseconds at a time between frames instead of stalling: run it to the end and
// it returns the samples
export function* cricketPatch(sr, { sec = 12, seed = 1, far = false } = {}) {
  const len = Math.floor(sr * sec), d = new Float32Array(len);
  const r = rng(seed * 7919 + 13);
  const clock = { per: 0.5 + r() * 0.06, phase: r() * 0.5 };  // about two chirps a second: a mild night
  const n = far ? 28 : 9;
  for (let i = 0; i < n; i++) {
    const dist = far ? 20 + r() * 50 : 1.5 + r() * 12;
    const amp = 1 / dist, lp = Math.min(0.95, Math.max(0.12, 1.4 / Math.sqrt(dist)));
    const k = r();
    if (k < 0.45) yield* fieldCricket(d, len, sr, sec, r, amp, lp);
    else if (k < 0.72) yield* treeCricket(d, len, sr, sec, r, amp * 0.8, lp, clock);
    else if (k < 0.93) yield* groundCricket(d, len, sr, sec, r, amp * 0.45, lp);
    else yield* katydid(d, len, sr, sec, r, amp * 0.7, lp);
  }
  // a far field is twice as many again: the same calls once more, shifted in time (they're too far off to
  // tell apart, and this costs nothing)
  if (far) { const sh = Math.floor(len * 0.437), c = d.slice(); for (let i = 0; i < len; i++) d[i] += 0.8 * c[(i + sh) % len]; }
  // remove any DC, then set a fixed loudness so every patch sits at the same level
  let m = 0; for (let i = 0; i < len; i++) m += d[i]; m /= len;
  let e = 0; for (let i = 0; i < len; i++) { d[i] -= m; e += d[i] * d[i]; }
  const g = 0.12 / Math.sqrt(e / len || 1);
  for (let i = 0; i < len; i++) d[i] *= g;
  return d;
}
// all at once (tools)
export function cricketPatchNow(sr, opts) { const it = cricketPatch(sr, opts); let r; do r = it.next(); while (!r.done); return r.value; }
