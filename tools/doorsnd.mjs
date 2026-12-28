// The doors' sounds by numbers: how loud, how much is a tone and how much is hiss, how long, how alike two are, what one costs to make.  node tools/doorsnd.mjs
import { renderDoor, DOOR_KINDS } from '../src/game/doorsnd.js';
const sr = 44100, db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(1);
// how much each 40 ms repeats itself (1: a pure buzz or tone, near 0: noise)
export function tonal(x) { let s = 0, n = 0; const W = 1764; for (let i = 0; i + 2 * W < x.length; i += W) { let e = 0; for (let k = i; k < i + W; k++) e += x[k] * x[k]; if (e / W < 1e-5) continue; let best = 0; for (let L = 90; L < 900; L += 1) { let c = 0, b = 0; for (let k = i; k < i + W; k += 2) { c += x[k] * x[k + L]; b += x[k + L] * x[k + L]; } best = Math.max(best, c / Math.sqrt(e / 2 * b + 1e-12)); } s += best; n++; } return n ? s / n : 0; }
let bad = 0; const noise = Float32Array.from({ length: sr }, () => Math.random() - 0.5); console.log(`hiss itself: ${tonal(noise).toFixed(2)}`);
for (const k of DOOR_KINDS) for (const w of ['open', 'swing', 'shut']) { const t0 = performance.now(), v = Array.from({ length: 5 }, () => renderDoor(sr, k, w, { dur: 1.05 })), ms = (performance.now() - t0) / 5; let pk = 0, e = 0, m = 0, hi = 0, lo = 0; const x = v[0], N = 0.05 * sr | 0;
  for (const y of v) for (const q of y) pk = Math.max(pk, Math.abs(q)); for (let i = 0; i + N < x.length; i += N >> 1) { e = 0; for (let j = i; j < i + N; j++) e += x[j] * x[j]; m = Math.max(m, Math.sqrt(e / N)); } for (let i = 1; i < x.length; i++) { hi += (x[i] - x[i - 1]) ** 2; lo += x[i] * x[i]; }
  const T = w === 'shut' ? null : tonal(x.subarray(0.2 * sr | 0)); if (pk > 1.4 || !Number.isFinite(pk) || (T !== null && T < 0.55)) bad++; console.log(`${k.padEnd(6)} ${w.padEnd(6)} loudest 50 ms ${db(m)} dB, peak ${pk.toFixed(2)}, bright ${(Math.sqrt(hi / lo) * sr / 6.283).toFixed(0)} Hz${T === null ? '' : `, tone ${T.toFixed(2)}`}, ${ms.toFixed(1)} ms to make`); }
console.log(bad ? `${bad} FAIL` : 'PASS');
