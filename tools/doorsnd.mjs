// The doors' handles, latches and frames by numbers (their hinges: creak.mjs): how loud, how long, how alike two are, what one costs to make.  node tools/doorsnd.mjs
import { renderDoor, DOOR_KINDS } from '../src/game/doorsnd.js';
const sr = 44100, db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(1);
let bad = 0;
for (const k of DOOR_KINDS) for (const w of ['open', 'shut']) { const t0 = performance.now(), v = Array.from({ length: 5 }, () => renderDoor(sr, k, w, {})), ms = (performance.now() - t0) / 5; let pk = 0, e = 0, m = 0, hi = 0, lo = 0; const x = v[0], N = 0.05 * sr | 0;
  for (const y of v) for (const q of y) pk = Math.max(pk, Math.abs(q)); for (let i = 0; i + N < x.length; i += N >> 1) { e = 0; for (let j = i; j < i + N; j++) e += x[j] * x[j]; m = Math.max(m, Math.sqrt(e / N)); } for (let i = 1; i < x.length; i++) { hi += (x[i] - x[i - 1]) ** 2; lo += x[i] * x[i]; }
  if (pk > 1.4 || !Number.isFinite(pk)) bad++; console.log(`${k.padEnd(6)} ${w.padEnd(6)} loudest 50 ms ${db(m)} dB, peak ${pk.toFixed(2)}, bright ${(Math.sqrt(hi / lo) * sr / 6.283).toFixed(0)} Hz, ${ms.toFixed(1)} ms to make`); }
console.log(bad ? `${bad} FAIL` : 'PASS');
