// Can you tell the grounds apart by ear? For each pair: how far apart their steps are (dB, across 24 bands and six slices of time,
// after matching loudness), against how much two steps on the same ground differ. Also how loud each one is.
// usage: node tools/stepdiff.mjs [an older steps.js] [surface ...] ; writes shots/steps-outside.wav, a walk across all of them
import fs from 'fs'; import path from 'path';
const sr = 48000, old = process.argv[2] && process.argv[2].endsWith('.js') ? process.argv[2] : null, names = process.argv.slice(old ? 3 : 2); const S = names.length ? names : ['asphalt', 'pavement', 'brick', 'grass', 'soil', 'crop'];
const load = async (f) => { const t = path.resolve('src/game/.stepdiff.mjs'); fs.writeFileSync(t, fs.readFileSync(f, 'utf8')); try { return (await import(t + '?' + f)).renderStep; } finally { fs.unlinkSync(t); } };
// (from 300 Hz up: what a phone's own speaker plays. LOW=1 counts the bass as well)
const f0 = process.env.LOW ? 90 : 300, F = Array.from({ length: 24 }, (_, i) => f0 * (9000 / f0) ** (i / 23)), T = [0, 0.02, 0.05, 0.1, 0.16, 0.24, 0.36];
function pic(x) { // band energies by slice
  const out = []; for (const f of F) { const w = 2 * Math.PI * f / sr, q = 3, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, k = 0; const e = new Array(6).fill(1e-9);
    for (let i = 0; i < x.length; i++) { const y = b0 * x[i] - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; while (k < 5 && i / sr >= T[k + 1]) k++; e[k] += y * y; } out.push(...e); }
  return out; }
const mean = (R, s) => { const N = 24; let A = null; const all = []; for (let i = 0; i < N; i++) { const p = pic(R(sr, s, { v: 1, foot: i & 1 })); all.push(p); A = A ? A.map((v, k) => v + p[k]) : p.slice(); } const half = (o) => all.filter((_, i) => i % 2 === o).reduce((a, p) => a.map((v, k) => v + p[k])); return { m: A, h: [half(0), half(1)], rms: 10 * Math.log10(A.reduce((a, b) => a + b, 0) / N) }; };
const dist = (a, b) => { const sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0), d = []; let W = 0, D = 0; a.forEach((v, k) => { const p = v / sa, q = b[k] / sb, w = Math.sqrt(Math.max(p, q)); D += w * Math.abs(10 * Math.log10((p + 1e-5) / (q + 1e-5))); W += w; }); return D / W; };
const run = async (label, f, L) => { const R = await load(f), M = Object.fromEntries(L.map((s) => [s, mean(R, s)])); console.log(label + ' loudness: ' + L.map((s) => `${s} ${M[s].rms.toFixed(1)}`).join('  ') + ' dB'); let low = 99;
  for (let i = 0; i < L.length; i++) console.log('  ' + L[i].padEnd(9) + L.slice(0, i).map((s) => { const d = dist(M[L[i]].m, M[s].m); low = Math.min(low, d); return `${s} ${d.toFixed(1)}`; }).concat(`(itself ${dist(...M[L[i]].h).toFixed(1)})`).join('  ')); console.log('  closest pair ' + low.toFixed(1) + ' dB apart'); return { R, low }; };
if (old) await run('before', old, ['asphalt', 'pavement', 'gravel']);
const { R, low } = await run('now', 'src/game/steps.js', S);
const n = 7, gap = 0.55, len = Math.ceil((S.length * (n * gap + 0.7) + 0.5) * sr), buf = new Float32Array(len); let t = 0.3;
for (const s of S) { for (let i = 0; i < n; i++) { const x = R(sr, s, { v: 1, foot: i & 1 }), o = Math.floor((t + i * gap) * sr); for (let k = 0; k < x.length && o + k < len; k++) buf[o + k] += x[k]; } t += n * gap + 0.7; }
let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); const pcm = Buffer.alloc(44 + len * 2); pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + len * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(sr, 24); pcm.writeUInt32LE(sr * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(len * 2, 40);
for (let i = 0; i < len; i++) pcm.writeInt16LE(Math.round(buf[i] / pk * 0.8 * 32767), 44 + i * 2); fs.mkdirSync('shots', { recursive: true }); fs.writeFileSync('shots/steps-outside.wav', pcm);
process.exitCode = low < 2.8 ? 1 : 0;
