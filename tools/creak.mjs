// The hinges by numbers, played by the game's own sound code: every kind of door at every speed. A creak in even bursts at the pitch
// of a voice is heard as laughing, so: how much of it is at a voice's pitch (none, or next to none), how many bursts, how loud.
//   node tools/creak.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 }), SR = 44100, N = 10, GAP = 3.4;
const kinds = ['fire', 'steel', 'wood', 'exec', 'glass', 'gate'], durs = [0.35, 0.5, 0.75, 1.1, 1.7, 2.4], other = [['creak', { dur: 0.45 }], ['creak', { dur: 1.2 }], ['valve', { dur: 1 }], ['pry', { dur: 1.5 }], ['hideOpen', { kind: 'locker', mat: 'metal' }], ['hideOpen', { kind: 'locker', mat: 'metal', hard: 1 }], ['hideOpen', { kind: 'closet', mat: 'wood' }]];
const jobs = [...kinds.flatMap((kind) => durs.map((dur) => ['door', { what: 'swing', creak: true, kind, dur }])), ...other];
const render = (js) => ev(async ([js, N, GAP, SR]) => {
  const off = new OfflineAudioContext(1, SR * (js.length * N * GAP + 1), SR), save = window.AudioContext, Cls = __G.audio.constructor; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); window.AudioContext = save; a.duck.disconnect(); a.master.disconnect(); a.loud.disconnect();
  while (!a.hinges.ready) await new Promise((r) => setTimeout(r, 30));
  js.forEach(([n, o], i) => { for (let k = 0; k < N; k++) a.sounds[n].call(a, off.destination, (i * N + k) * GAP + 0.05, { ...o }); });
  const x = (await off.startRendering()).getChannelData(0), y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-1, Math.min(1, x[i])) * 32767; const b = new Uint8Array(y.buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s);
}, [js, N, GAP, SR]);
// one creak: share of the time it repeats itself at 65 to 520 Hz (what a voice does), bursts (7 dB dips between), loudest 50 ms
export function judge(x) {
  const W = 1764, H = 882, fr = []; let pk = 1e-6; for (let i = 0; i + 2205 < x.length; i += 441) { let e = 0; for (let k = 0; k < 2205; k++) e += x[i + k] ** 2; pk = Math.max(pk, Math.sqrt(e / 2205)); }
  let voice = 0, on = 0; const lv = [];
  for (let i = 0; i + 2 * W < x.length; i += H) {
    let e = 0; for (let k = 0; k < W; k++) e += x[i + k] ** 2; const r = Math.sqrt(e / W) / pk; lv.push(20 * Math.log10(Math.max(r, 1e-3))); if (r < 0.1) continue; on++;
    const c = (L) => { let s = 0, q = 0, p = 0; for (let k = 0; k < W; k += 2) { const a = x[i + k], b = x[i + k + L] || 0; s += a * b; q += a * a; p += b * b; } return s / Math.sqrt(q * p + 1e-12); };
    let best = 0, lag = 0, neg = false; const C = []; for (let L = 6; L < SR / 65; L++) { const v = c(L); C.push(v); if (v < 0) neg = true; if (neg && v > best) best = v; } neg = false;
    for (let j = 0; j < C.length; j++) { if (C[j] < 0) neg = true; if (neg && C[j] > best * 0.88 && C[j] >= (C[j + 1] ?? -1)) { lag = j + 6; break; } }
    const f = lag ? SR / lag : 0; if (best > 0.45 && f < 520) voice++;
  }
  let b = 0, low = -60, top = 0, up = false; for (const v of lv) { if (!up) { if (v > low + 7 && v > -16) { up = true; b++; top = v; } else low = Math.min(low, v); } else { top = Math.max(top, v); if (v < top - 7) { up = false; low = v; } } }
  return { voice: voice / Math.max(1, on), bursts: b, db: 20 * Math.log10(pk), on: on * H / SR };
}
let bad = 0; const x = []; for (let q = 0; q < jobs.length; q += 9) { const b = Buffer.from(await render(jobs.slice(q, q + 9)), 'base64'); x.push(new Int16Array(b.buffer, b.byteOffset, b.length >> 1)); }
jobs.forEach(([n, o], i) => {
  const buf = x[Math.floor(i / 9)], R = Array.from({ length: N }, (_, k) => { const s = Math.floor((((i % 9) * N + k) * GAP) * SR); return judge(Float32Array.from(buf.subarray(s, s + Math.floor((GAP - 0.1) * SR)), (v) => v / 32767)); });
  const m = (k) => R.reduce((a, r) => a + r[k], 0) / N, w = Math.max(...R.map((r) => r.voice)), laugh = R.filter((r) => r.bursts >= 2 && r.voice > 0.3).length, ok = m('voice') < 0.12 && !laugh; if (!ok) bad++;
  console.log(`${(n === 'door' ? o.kind : n + ' ' + (o.mat || '')).padEnd(15)} ${String(o.dur ?? '').padEnd(4)} voice ${m('voice').toFixed(2)} (most ${w.toFixed(2)})  bursts ${m('bursts').toFixed(1)}  loudest ${m('db').toFixed(1)} dB  ${m('on').toFixed(2)} s${ok ? '' : '  FAIL' + (laugh ? ' laughs ' + laugh : '')}`);
});
console.log(bad ? bad + ' FAIL' : 'PASS'); await close();
