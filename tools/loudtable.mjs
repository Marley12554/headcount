// How loud each of the game's one-off sounds is and how it rises and falls, for the sound ring (ring.js): rendered one by one, straight
// from what makes them.   node tools/loudtable.mjs   -> src/game/loudness.js
import fs from 'fs'; import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(async () => {
  const G = __G, sr = 22050, T0 = performance.now(), say = (m) => console.log('[t] ' + m + ' ' + Math.round(performance.now() - T0)); G.game.startHeadless(); if (G.partner) G.partner.enable(true); const GAP = 2.6, Cls = G.audio.constructor, N = Object.keys(G.audio.sounds).filter((k) => !/^(heart|sting|thunder)$/.test(k));
  const jobs = []; for (const n of N) { const V = n === 'door' ? [{ what: 'open', kind: 'metal', dur: 1 }, { what: 'shut', kind: 'metal', dur: 0.6 }, { what: 'open', kind: 'wood', dur: 0.8 }, { what: 'shut', kind: 'wood', dur: 0.5 }] : n === 'step' ? [{ surface: 'conc', v: 0.8, run: 0, foot: 0, low: 0.82 }, { surface: 'conc', v: 1, run: 1, foot: 1, low: 0.82 }] : n === 'turnstile' ? [{ kind: 'stop' }] : [{ kind: 'metal', mat: 'metal' }]; for (const o of V) jobs.push([n, o]); }
  const off = new OfflineAudioContext(1, sr * (jobs.length * GAP + 1), sr), save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); window.AudioContext = save; while (!a.hinges.ready) await new Promise((r) => setTimeout(r, 30)); a.openGate = a.gateTo = () => {}; while (!a.feet.ready) await new Promise((r) => setTimeout(r, 20));
  a.duck.disconnect(); a.master.disconnect(); a.loud.disconnect(); const hp = off.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110; hp.connect(off.destination); const bad = [];
  jobs.forEach(([n, o], i) => { const g = off.createGain(); g.connect(hp); try { a.sounds[n].call(a, g, i * GAP + 0.1, { vol: 1, v: 1, f: undefined, ...o }); } catch (e) { bad.push(n + ' ' + e.message); } });
  say('made ' + jobs.length); const x = (await off.startRendering()).getChannelData(0), out = {}, w = Math.floor(0.05 * sr);
  jobs.forEach(([n], i) => { const s0 = Math.floor((i * GAP + 0.1) * sr), e = []; for (let k = 0; k < (GAP - 0.15) / 0.05; k++) { let s = 0; for (let j = 0; j < w; j++) s += x[s0 + k * w + j] ** 2; e.push(Math.sqrt(s / w)); } const m = Math.max(...e); if (!(m > 1e-5)) return; let L = e.length; while (L > 1 && e[L - 1] < m * 0.06) L--; (out[n] || (out[n] = [])).push([+(20 * Math.log10(m)).toFixed(1), e.slice(0, L).map((v) => Math.round(9 * Math.sqrt(v / m))).join('')]); });
  say('rendered');
  // the monster's own: from its recordings
  const M = a.mo; while (!M.ready) await new Promise((r) => setTimeout(r, 50)); const mon = {}; for (const k in M.buf) { const b = M.buf[k], d = b.getChannelData(0), W = Math.floor(0.05 * b.sampleRate), e = []; for (let i = 0; i + W <= d.length; i += W) { let s = 0; for (let j = 0; j < W; j++) s += d[i + j] ** 2; e.push(Math.sqrt(s / W)); } mon[k] = [+(20 * Math.log10(Math.max(...e))).toFixed(1), e.length]; }
  say('voices'); await M.steps.make(['conc']); const st = {}; for (const g of ['stalk', 'walk', 'run']) { const d = M.steps.get('conc', g, 'foot', 0).getChannelData(0); let m = 0; for (let i = 0; i + w < d.length; i += w >> 2) { let s = 0; for (let j = 0; j < w; j++) s += d[i + j] ** 2; m = Math.max(m, Math.sqrt(s / w)); } st[g] = +(20 * Math.log10(m)).toFixed(1); }
  return { out, bad, mon, st };
});
console.log('bad', r.bad.join(' | ')); console.log(JSON.stringify(r.mon)); console.log(JSON.stringify(r.st));
const best = {}; for (const k in r.out) best[k] = r.out[k].reduce((a, b) => (b[0] > a[0] ? b : a)); if (r.out.door) { best['door.open'] = r.out.door[0]; best['door.shut'] = r.out.door[1]; delete best.door; }
fs.writeFileSync('src/game/loudness.js', '// Made by tools/loudtable.mjs: how loud each sound is at its loudest (dB, over 50 ms) and its shape, a figure 0 to 9 every 50 ms\nexport const LOUD = {\n' + Object.entries(best).map(([k, v]) => `  '${k}': [${v[0]}, '${v[1]}'],`).join('\n') + '\n};\n'); console.log(Object.keys(best).length); await close(); process.exit(0);
