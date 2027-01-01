// Doors, made as they are: the handle or the bar, and the leaf coming home into its frame. The hinges between them are recordings
// (creakbank.js). Pure sample math (tools/doorsnd.mjs measures it).
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

// bar: [[Hz, ms, level]] of the handle going down, bolt: of the latch drawn back a moment after. home: the leaf meeting the frame,
// catch: the latch springing in behind it
const KIND = {
  // the stair doors and plant room doors: hollow steel, heavy, and years without oil
  fire:  { bar: [[170, 34, 1], [335, 24, 0.7], [760, 13, 0.4], [1480, 7, 0.25]], bolt: [[1250, 7, 0.4], [2350, 4, 0.3]], home: [[72, 85, 1.5], [158, 62, 0.9], [292, 44, 0.55], [540, 26, 0.3]], catch: [[1180, 9, 0.5], [2300, 5, 0.35]] },
  steel: { bar: [[430, 14, 0.6], [980, 9, 0.6], [1900, 6, 0.35]], bolt: [[1420, 7, 0.45], [2600, 4, 0.3]], home: [[80, 75, 1.4], [176, 56, 0.9], [320, 40, 0.55], [610, 24, 0.3]], catch: [[1320, 8, 0.5], [2500, 5, 0.35]] },
  // office doors: solid core on dry butt hinges
  wood:  { bar: [[520, 9, 0.45], [1150, 7, 0.5], [2250, 4, 0.3]], bolt: [[1700, 5, 0.4], [2900, 3, 0.25]], home: [[98, 48, 1.2], [205, 32, 0.8], [410, 20, 0.45]], catch: [[1550, 6, 0.45], [2750, 4, 0.3]] },
  exec:  { bar: [[420, 11, 0.45], [880, 8, 0.4], [1800, 4, 0.2]], bolt: [[1300, 6, 0.4], [2200, 4, 0.2]], home: [[82, 58, 1.3], [170, 38, 0.8], [330, 22, 0.4]], catch: [[1200, 7, 0.45], [2100, 4, 0.25]] },
  // aluminium and glass on pivots
  glass: { bar: [[610, 12, 0.5], [1260, 9, 0.4]], bolt: null, home: [[104, 45, 1.1], [255, 26, 0.6], [640, 18, 0.35]], catch: [[1250, 12, 0.35], [2150, 7, 0.2]] },
  gate:  { bar: [[620, 8, 0.4]], bolt: null, home: [[150, 30, 0.9], [340, 20, 0.6]], catch: [[1400, 6, 0.4]] },
};
export const DOOR_KINDS = Object.keys(KIND);

// something hard knocked: a few damped tones, each a little off where it was last time, set going by a push a millisecond long
function knock(out, sr, at, parts, g) {
  for (const [f0, ms, l] of parts || []) {
    const f = f0 * rnd(0.95, 1.05), i0 = Math.floor(at * sr), n = Math.min(out.length - i0, Math.ceil(ms * 0.006 * sr)), d = Math.exp(-1 / (ms / 1000 * sr)), w = TAU * f / sr, up = Math.max(6, 0.0011 * sr); let a = l * g * rnd(0.85, 1.1), ph = 0;
    for (let k = 0; k < n; k++) { out[i0 + k] += Math.sin(ph) * a * Math.min(1, k / up); ph += w * (1 + 0.12 * Math.exp(-k / (0.006 * sr))); a *= d; }
  }
}
// what: 'open' (the handle and the latch), 'shut' (home and latched)
export function renderDoor(sr, kind, what, { quiet = false } = {}) {
  const K = KIND[kind] || KIND.wood, soft = quiet ? 0.5 : 1;
  if (what === 'shut') {
    const out = new Float32Array(Math.ceil(0.62 * sr)); knock(out, sr, 0.002, K.home, 0.21 * (quiet ? 0.4 : 1)); knock(out, sr, 0.016 + rnd(0, 0.01), K.catch, 0.32 * (quiet ? 0.7 : 1));
    if (!quiet) { const t = rnd(0.07, 0.1); knock(out, sr, t, K.home.slice(1), 0.055); knock(out, sr, t + 0.012, K.catch, 0.1); } // (it bounces against the latch once)
    return finish(out, sr);
  }
  const out = new Float32Array(Math.ceil(0.32 * sr)); knock(out, sr, 0.002, K.bar, 0.42 * soft); if (K.bolt) knock(out, sr, rnd(0.05, 0.075), K.bolt, 0.42 * soft);
  return finish(out, sr);
}
function finish(out, sr) { const n = Math.floor(0.015 * sr); for (let k = 0; k < n; k++) out[out.length - 1 - k] *= k / n; return out; }
