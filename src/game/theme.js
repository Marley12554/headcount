// The title screen's music, if it's that: a low, uneasy drone with slow swells that never quite settle on a note.
// Asked for by the user ("a creepy ambience theme on the title", "sort of unsettling", Dec 2026). No tune, no knocks and
// next to no hiss: what's wrong with it is the tuning. Notes a hair apart that beat against each other, and long ones
// that sag as they fade.
// Made here, with nothing to download, in a worker so that the title doesn't stutter while it's worked out (a second or two).
// A minute long. Everything in it goes round a whole number of times, and what's still ringing at the end is laid over the
// start (it's played through the room twice, and the second time kept), so there's no place where it begins.
export const THEME = { sr: 22050, sec: 60, rms: 0.05 };
// (whole in itself: its text is all that the worker gets)
export function makeTheme(sr, sec, rms) {
  const N = Math.floor(sr * sec), P = Math.PI * 2, L = new Float32Array(N), R = new Float32Array(N), S = new Float32Array(4097);
  for (let i = 0; i <= 4096; i++) S[i] = Math.sin(i / 4096 * P);
  const sin = (x) => S[((x - Math.floor(x)) * 4096) | 0]; // x in turns
  const q = (f) => Math.round(f * sec) / sec; // the nearest pitch that goes round whole
  const hump = (x) => (x <= 0 || x >= 1 ? 0 : 0.5 - 0.5 * Math.cos(x * P));
  // (a phone's speaker plays next to nothing under 150 or so: the weight is above that, with the depth under it for headphones)
  // the bed: pairs a fraction of a turn a second apart. Each breathes at its own pace
  const bed = [[55, 0.17, 2, 0], [55.13, 0.14, 3, 0.4], [110, 0.2, 3, 0.2], [110.27, 0.2, 4, 0.7], [164.4, 0.15, 5, 0.1], [165.2, 0.15, 3, 0.6], [220.4, 0.11, 4, 0.35], [233.1, 0.08, 7, 0.8], [329.2, 0.05, 5, 0.5], [349.6, 0.036, 7, 0.15]];
  for (const [f0, a, turns, ph] of bed) {
    const f = q(f0), pan = 0.5 + 0.3 * Math.sin(f0 * 1.7);
    for (let i = 0; i < N; i++) { const t = i / sr, u = t / sec, v = sin(f * t + 0.002 * f * sin(u * turns + ph)) * a * (0.62 + 0.38 * sin(u * turns + ph)); L[i] += v * (1 - pan); R[i] += v * pan; }
  }
  // the swells: something like a bow drawn over a far-off string. Up out of nothing, a slow shake in it, and it sags as it goes
  //   when, how long (s), pitch, how far it sags (a semitone is 0.056), how loud, which side
  const swells = [[2, 17, 220, 0.03, 0.17, 0.3], [9, 16, 233.1, 0.055, 0.13, 0.75], [23, 18, 207.7, 0.045, 0.17, 0.62], [31, 14, 293.7, 0.06, 0.075, 0.2], [37, 19, 196, -0.025, 0.16, 0.4], [46, 17, 207.7, 0.07, 0.14, 0.8], [52, 13, 311.1, 0.05, 0.06, 0.5]];
  for (const [at, len, f, sag, a, pan] of swells) {
    let p1 = 0, p2 = 0; const n = Math.floor(len * sr), s0 = Math.floor(at * sr);
    for (let j = 0; j < n; j++) {
      const x = j / n, t = j / sr, k = f * (1 - sag * x * x) * (1 + 0.0035 * sin(t * 4.1 + 0.3 * sin(t * 0.31)) * x);
      p1 += k / sr; p2 += k * 1.0043 / sr;
      const e = hump(Math.pow(x, 0.8)) * a * 1.5, v = e * (sin(p1) * 0.6 + sin(p2) * 0.5 + (sin(p1 * 2) * 0.34 + sin(p2 * 3) * 0.16 * x) * e / a);
      const i = (s0 + j) % N; L[i] += v * (1 - pan); R[i] += v * pan;
    }
  }
  // a breath of air through an empty floor: dark noise, in and out six times a minute
  let seed = 7; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
  const M = sr >> 1, air = new Float32Array(N + M); // (its last half second is melted into its first)
  let a1 = 0, a2 = 0, h = 0;
  for (let i = 0; i < N + M; i++) { const u = i / N, k = 1 - Math.exp(-P * (300 + 90 * sin(u * 6 + 0.1)) / sr); a1 += k * (rnd() - a1); a2 += k * (a1 - a2); h += 0.03 * (a2 - h); air[i] = (a2 - h) * (0.5 + 0.5 * sin(u * 6)) * 0.55; }
  for (let i = 0; i < N; i++) { const k = i < M ? i / M : 1, v = air[i] * Math.sqrt(k) + (i < M ? air[N + i] * Math.sqrt(1 - k) : 0); L[i] += v * 0.5; R[i] += v * 0.5; }
  // the room: big and dull. Four echoes a side that feed themselves, each darker every time round
  const room = (d, times) => {
    const out = new Float32Array(N), lines = times.map((s) => ({ b: new Float32Array(Math.floor(s * sr)), i: 0, lp: 0, g: Math.pow(0.001, s / 5) }));
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) { let w = 0; for (const l of lines) { const y = l.b[l.i]; l.lp += 0.28 * (y - l.lp); l.b[l.i] = d[i] * 0.25 + l.lp * l.g; if (++l.i >= l.b.length) l.i = 0; w += y; } if (pass) out[i] = d[i] * 0.7 + w * 0.6; }
    return out;
  };
  const l = room(L, [0.0713, 0.0897, 0.1131, 0.1371]), r = room(R, [0.0757, 0.0941, 0.1069, 0.1423]);
  let e = 0; for (let i = 0; i < N; i++) e += l[i] * l[i] + r[i] * r[i];
  const g = rms / Math.sqrt(e / N / 2); for (let i = 0; i < N; i++) { l[i] *= g; r[i] *= g; }
  return [l, r];
}
export function themeInWorker() {
  return new Promise((ok, no) => {
    const { sr, sec, rms } = THEME, url = URL.createObjectURL(new Blob([`const f=${makeTheme};const o=f(${sr},${sec},${rms});postMessage(o,o.map((x)=>x.buffer))`], { type: 'text/javascript' }));
    const w = new Worker(url), end = (f, v) => { w.terminate(); URL.revokeObjectURL(url); f(v); };
    w.onmessage = (e) => end(ok, e.data); w.onerror = (e) => { e.preventDefault(); end(no, new Error(e.message)); };
  });
}
