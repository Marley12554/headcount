// Doors, made as they are: the handle or the bar, the hinges, and the leaf coming home into its frame. No recordings and no hiss:
// a hinge creaks by sticking and slipping, a string of tiny jerks, tens to hundreds of them a second, and the leaf and frame ring
// a little to each one. Quicker swing, higher creak; it catches and lets go, so it comes in two or three pieces, never the same twice.
// Pure sample math (tools/doorsnd.mjs measures it).
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t;

// creak: [jerks a second from, to], what rings to them [[Hz, how sharp, level]], how loud. bar: [[Hz, ms, level]] of the handle going
// down, bolt: of the latch drawn back a moment after. home: the leaf meeting the frame, catch: the latch springing in behind it
const KIND = {
  // the stair doors and plant room doors: hollow steel, heavy, and years without oil
  fire:  { creak: [62, 150], ring: [[215, 7, 1], [395, 9, 0.9], [690, 11, 0.75], [1130, 13, 0.5], [1820, 14, 0.26]], loud: 1, bar: [[170, 34, 1], [335, 24, 0.7], [760, 13, 0.4], [1480, 7, 0.25]], bolt: [[1250, 7, 0.4], [2350, 4, 0.3]], home: [[72, 85, 1.5], [158, 62, 0.9], [292, 44, 0.55], [540, 26, 0.3]], catch: [[1180, 9, 0.5], [2300, 5, 0.35]] },
  steel: { creak: [74, 185], ring: [[250, 8, 1], [455, 10, 0.95], [800, 12, 0.7], [1310, 14, 0.5], [2080, 14, 0.24]], loud: 1.05, bar: [[430, 14, 0.6], [980, 9, 0.6], [1900, 6, 0.35]], bolt: [[1420, 7, 0.45], [2600, 4, 0.3]], home: [[80, 75, 1.4], [176, 56, 0.9], [320, 40, 0.55], [610, 24, 0.3]], catch: [[1320, 8, 0.5], [2500, 5, 0.35]] },
  // office doors: solid core on dry butt hinges
  wood:  { creak: [135, 310], ring: [[370, 6, 0.8], [620, 8, 1], [1020, 10, 0.7], [1650, 11, 0.4], [2500, 11, 0.16]], loud: 0.8, bar: [[520, 9, 0.45], [1150, 7, 0.5], [2250, 4, 0.3]], bolt: [[1700, 5, 0.4], [2900, 3, 0.25]], home: [[98, 48, 1.2], [205, 32, 0.8], [410, 20, 0.45]], catch: [[1550, 6, 0.45], [2750, 4, 0.3]] },
  exec:  { creak: [105, 215], ring: [[300, 6, 1], [520, 8, 0.9], [860, 10, 0.55], [1350, 11, 0.25]], loud: 0.6, bar: [[420, 11, 0.45], [880, 8, 0.4], [1800, 4, 0.2]], bolt: [[1300, 6, 0.4], [2200, 4, 0.2]], home: [[82, 58, 1.3], [170, 38, 0.8], [330, 22, 0.4]], catch: [[1200, 7, 0.45], [2100, 4, 0.25]] },
  // aluminium and glass on pivots: a low grumble in the floor spring, and the pane shaking in its beads
  glass: { creak: [48, 92], ring: [[260, 6, 0.8], [610, 9, 0.7], [1240, 14, 0.5], [2150, 16, 0.2]], loud: 0.5, bar: [[610, 12, 0.5], [1260, 9, 0.4]], bolt: null, home: [[104, 45, 1.1], [255, 26, 0.6], [640, 18, 0.35]], catch: [[1250, 12, 0.35], [2150, 7, 0.2]] },
  gate:  { creak: [190, 380], ring: [[540, 7, 0.9], [930, 9, 0.8], [1600, 11, 0.4]], loud: 0.55, bar: [[620, 8, 0.4]], bolt: null, home: [[150, 30, 0.9], [340, 20, 0.6]], catch: [[1400, 6, 0.4]] },
};
export const DOOR_KINDS = Object.keys(KIND);

// something hard knocked: a few damped tones, each a little off where it was last time, set going by a push a millisecond long
function knock(out, sr, at, parts, g) {
  for (const [f0, ms, l] of parts || []) {
    const f = f0 * rnd(0.95, 1.05), i0 = Math.floor(at * sr), n = Math.min(out.length - i0, Math.ceil(ms * 0.006 * sr)), d = Math.exp(-1 / (ms / 1000 * sr)), w = TAU * f / sr, up = Math.max(6, 0.0011 * sr); let a = l * g * rnd(0.85, 1.1), ph = 0;
    for (let k = 0; k < n; k++) { out[i0 + k] += Math.sin(ph) * a * Math.min(1, k / up); ph += w * (1 + 0.12 * Math.exp(-k / (0.006 * sr))); a *= d; }
  }
}
// what: 'open' (handle, then the hinges for `dur` s), 'swing' (the hinges alone), 'shut' (home and latched)
export function renderDoor(sr, kind, what, { dur = 0.9, quiet = false } = {}) {
  const K = KIND[kind] || KIND.wood, soft = quiet ? 0.5 : 1;
  if (what === 'shut') {
    const out = new Float32Array(Math.ceil(0.62 * sr)); knock(out, sr, 0.002, K.home, 0.29 * (quiet ? 0.4 : 1)); knock(out, sr, 0.016 + rnd(0, 0.01), K.catch, 0.42 * (quiet ? 0.7 : 1));
    if (!quiet) { const t = rnd(0.07, 0.1); knock(out, sr, t, K.home.slice(1), 0.08); knock(out, sr, t + 0.012, K.catch, 0.14); } // (it bounces against the latch once)
    return finish(out, sr);
  }
  const t0 = what === 'open' ? 0.13 : 0.01, out = new Float32Array(Math.ceil((t0 + dur + 0.3) * sr));
  if (what === 'open') { knock(out, sr, 0.002, K.bar, 0.42 * soft); if (K.bolt) knock(out, sr, rnd(0.05, 0.075), K.bolt, 0.42 * soft); }
  // the pieces of the creak: where it catches and lets go
  const n = Math.max(2, Math.round(dur * rnd(2.2, 3.4))), cut = [0]; for (let i = 1; i < n; i++) cut.push((i + rnd(-0.28, 0.28)) / n); cut.push(1);
  const N = Math.ceil((dur + 0.02) * sr), ex = new Float32Array(N), base = lerp(K.creak[0], K.creak[1], rnd(0.15, 0.6)) * (quiet ? 0.85 : 1);
  for (let i = 0; i < n; i++) {
    const a = cut[i] * dur, b = (cut[i + 1] - (cut[i + 1] - cut[i]) * rnd(0.06, 0.3)) * dur, lvl = rnd(0.55, 1) * (i === 0 ? 1.1 : 1) * Math.sin(Math.PI * Math.min(0.93, 0.18 + (i + 0.5) / n * 0.8)), p0 = base * rnd(0.75, 1.15), p1 = Math.min(K.creak[1] * 1.25, base * rnd(1.05, 1.7)), p2 = base * rnd(0.6, 1.0), bow = rnd(0.35, 0.7);
    let t = a, wob = 0;
    while (t < b) {
      const u = (t - a) / (b - a), f = u < bow ? lerp(p0, p1, Math.sin(u / bow * Math.PI / 2)) : lerp(p1, p2, ((u - bow) / (1 - bow)) ** 1.4); wob = wob * 0.8 + rnd(-0.02, 0.02);
      const g = lvl * Math.min(1, u * 9) * Math.min(1, (1 - u) * 5) * rnd(0.72, 1.05), at = t * sr, k0 = Math.floor(at);
      // one slip: a quick let go and a slower drag back, a fifth of the time to the next
      const w = Math.max(5, sr / f * 0.2); for (let k = 0; k < w && k0 + k < N; k++) { const q = k / w; ex[k0 + k] += g * (q < 0.25 ? q * 4 : 1 - (q - 0.25) / 0.75) * (q < 0.25 ? 1 : 0.9) - g * 0.35 * q; }
      t += 1 / (f * (1 + wob) * rnd(0.975, 1.025));
    }
  }
  const o = Math.floor(t0 * sr), G = K.loud * soft * 0.5;
  for (const [f0, q, l] of K.ring) {
    const w = TAU * Math.min(f0 * rnd(0.94, 1.06), sr * 0.42) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = 0; k < N + 0.12 * sr && o + k < out.length; k++) { const x = k < N ? ex[k] : 0, y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[o + k] += y * l * G * 6.2; }
  }
  return finish(out, sr);
}
function finish(out, sr) { const n = Math.floor(0.015 * sr); for (let k = 0; k < n; k++) out[out.length - 1 - k] *= k / n; return out; }
