// Does a footstep ring? A solid floor gives a short, dry noise; a hollow or jingly one leaves a few narrow tones sounding after it.
//   ring:  from 15 ms after the heel, how far the strongest narrow line stands above the smooth spectrum round it (dB, 500 Hz up)
//          (one step: the same for single steps, averaged: a noise has chance peaks, so 10 or so is nothing)
//   tail:  how long the sound above 500 Hz takes to fall 30 dB from its peak (ms)
//   same:  how alike the lines are from step to step (0..1): near 1, a walk plays one note over and over
//   ticks: separate hits above 1.5 kHz in a step
// usage: node tools/stepring.mjs [an older steps.js] [surface ...]    or   node tools/stepring.mjs --files a.wav b.wav (mono 48 kHz 16-bit)
import fs from 'fs'; import path from 'path';
const sr = 48000, N = 8192; let args = process.argv.slice(2);
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + len / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } } }
const hp = (x, f) => { const y = new Float64Array(x.length), a = Math.exp(-2 * Math.PI * f / sr); let p = 0, q = 0, p2 = 0, q2 = 0; for (let i = 0; i < x.length; i++) { q = a * (q + x[i] - p); p = x[i]; q2 = a * (q2 + q - p2); p2 = q; y[i] = q2; } return y; };
const env = (x, w = 48) => { const e = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += x[i + j] ** 2; e.push(s / w); } return e; };
export function one(x) {
  const y = hp(x, 500), e = env(y), pk = e.indexOf(Math.max(...e)); let last = pk; e.forEach((v, i) => { if (v > e[pk] * 1e-3) last = i; });
  const re = new Float64Array(N), im = new Float64Array(N), o = pk * 48 + Math.floor(0.015 * sr), L = Math.floor(0.05 * sr); for (let i = 0; i < L; i++) re[i] = (y[o + i] || 0) * Math.sin(Math.PI * (i + .5) / L); fft(re, im);
  const S = []; for (let f = 500; f < 7000; f *= 2 ** (1 / 24)) { const c = f * N / sr, a = Math.floor(c * 2 ** (-1 / 48)), b = Math.max(a + 1, Math.ceil(c * 2 ** (1 / 48))); let s = 0; for (let k = a; k < b; k++) s += re[k] ** 2 + im[k] ** 2; S.push(10 * Math.log10(s / (b - a) + 1e-12)); }
  const P = S.map((v, i) => { const w = S.slice(Math.max(0, i - 10), i + 11).sort((p, q) => p - q); return v - w[w.length >> 1]; });
  const z = hp(x, 1500), t = env(z, 96), m = Math.max(...t); let ticks = 0; for (let i = 1; i < t.length - 1; i++) if (t[i] > m * 0.05 && t[i] >= t[i - 1] && t[i] > t[i + 1] && t[i] > 3 * Math.min(...t.slice(Math.max(0, i - 6), i))) ticks++;
  return { P, tail: (last - pk), ticks };
}
export function ring(steps) { const r = steps.map(one), A = r[0].P.map((_, i) => r.reduce((s, q) => s + q.P[i], 0) / r.length); let c = 0, n = 0; const nrm = (p) => { const m = p.reduce((a, b) => a + b, 0) / p.length, q = p.map((v) => v - m), l = Math.hypot(...q); return q.map((v) => v / l); }, Q = r.map((q) => nrm(q.P)); for (let i = 0; i < Q.length; i++) for (let j = 0; j < i; j++) { c += Q[i].reduce((s, v, k) => s + v * Q[j][k], 0); n++; }
  const top = A.indexOf(Math.max(...A)); return { each: r.reduce((q, v) => q + Math.max(...v.P), 0) / r.length, ring: A[top], at: 500 * 2 ** (top / 24), tail: r.reduce((s, q) => s + q.tail, 0) / r.length, same: n ? c / n : 0, ticks: r.reduce((s, q) => s + q.ticks, 0) / r.length }; }
const show = (n, r) => console.log(`${n.padEnd(18)} ring ${r.ring.toFixed(1).padStart(5)} dB at ${r.at.toFixed(0).padStart(4)} Hz (one step ${r.each.toFixed(0)})   tail ${r.tail.toFixed(0).padStart(3)} ms   same ${r.same.toFixed(2)}   ticks ${r.ticks.toFixed(1)}`);
if (args[0] === '--files') { const G = {}; for (const f of args.slice(1)) { const b = fs.readFileSync(f), d = b.indexOf('data') + 8, x = new Float64Array((b.length - d) >> 1); for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(d + i * 2) / 32768; const k = path.basename(f).replace(/[_-]?\d+\.wav$/, ''); (G[k] = G[k] || []).push(x); } for (const [k, v] of Object.entries(G)) show(`${k} (${v.length})`, ring(v)); }
else { const file = args[0] && args[0].endsWith('.js') ? args.shift() : 'src/game/steps.js', t = path.resolve('src/game/.stepring.mjs'); fs.writeFileSync(t, fs.readFileSync(file, 'utf8')); let R; try { R = (await import(t)).renderStep; } finally { fs.unlinkSync(t); } let bad = 0;
  for (const s of args.length ? args : ['brick', 'pavement', 'asphalt', 'grass', 'soil', 'crop', 'conc', 'stone', 'tile', 'wood', 'carpet']) for (const [n, o] of [['walk', { v: 1 }], ['run', { v: 1, run: 1 }], ['crouch', { v: 1, soft: 1 }]]) { const r = ring(Array.from({ length: 24 }, (_, i) => R(sr, s, { ...o, foot: i & 1 }))); show(`${s} ${n}`, r); if (['brick', 'pavement', 'asphalt', 'grass', 'soil', 'crop'].includes(s) && (r.ring > 6 || r.same > 0.25)) bad++; }
  console.log(bad ? `${bad} RING` : 'none of the outdoor ones ring'); process.exitCode = bad ? 1 : 0; }
