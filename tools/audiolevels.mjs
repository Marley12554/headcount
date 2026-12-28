// Offline loudness check of the mix: rain beds vs footsteps vs breathing, rendered through the game's own
// Audio class into an OfflineAudioContext. usage: npm run dev && CHROME_PATH=... node tools/audiolevels.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
// keep these levels in step with Game.ambience() in src/game/game.js
const r = await ev(async () => {
  const G = __G, Cls = G.audio.constructor, sr = 48000;
  const res = {};
  const scen = { indoorL3: { rainIn: (0.16 + 3 * 0.006) * 0.08, rainHi: 0.006 }, indoorL18: { rainIn: (0.16 + 18 * 0.006) * 0.08, rainHi: 0.006 }, outside: { rainHi: 0.058, rainLo: 0.025 }, roof: { rainHi: 0.1, rainLo: 0.036 }, stairL3: { rainIn: (0.03 + 3 * 0.004) * 0.32 } };
  const db = (x) => (20 * Math.log10(x + 1e-12)).toFixed(1);
  for (const [name, lv] of Object.entries(scen)) {
    const off = new OfflineAudioContext(2, sr * 6, sr);
    const save = window.AudioContext; window.AudioContext = function () { return off; };
    const a = new Cls(); a.init(); window.AudioContext = save;
    for (const k in a.loops) if (a.loops[k].g) a.loops[k].g.gain.value = 0;
    for (const [k, v] of Object.entries(lv)) a.loops[k].g.gain.value = v;
    // steps from 3.0 s, one every 0.5 s, conc, walking
    for (let i = 0; i < 6; i++) a.play('step', { surface: name.startsWith('out') ? 'pavement' : 'conc', v: 1, run: 0, foot: i & 1, vol: 3.2, pos: { x: 0.11, y: -1.57, z: 0 }, rev: 0.6, delay: 3.0 + i * 0.5 });
    const buf = await off.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const rms = (t0, t1) => { let e = 0, n = 0; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) { e += L[i] * L[i] + R[i] * R[i]; n += 2; } return Math.sqrt(e / n); };
    const rain = rms(1.5, 2.9);
    let pk = 0; for (let i = 0; i < 6; i++) pk += rms(3.0 + i * 0.5, 3.0 + i * 0.5 + 0.06); pk /= 6;
    res[name] = `rain ${db(rain)} dB, step(60ms) ${db(pk)} dB, step over rain ${(20 * Math.log10(pk / rain)).toFixed(1)} dB`;
  }
  // breath levels vs step
  {
    const off = new OfflineAudioContext(2, sr * 4, sr);
    const save = window.AudioContext; window.AudioContext = function () { return off; };
    const a = new Cls(); a.init(); window.AudioContext = save;
    for (const k in a.loops) if (a.loops[k].g) a.loops[k].g.gain.value = 0;
    a.play('breathIn', { vol: 1.15, rev: 0, effort: 1, delay: 0.5 }); a.play('breathOut', { vol: 1.25, rev: 0, effort: 1, delay: 1.1 });
    const buf = await off.startRendering(); const L = buf.getChannelData(0);
    let e = 0, n = 0, pk = 0; for (let i = sr * 0.5; i < sr * 2; i++) { e += L[i] * L[i]; n++; pk = Math.max(pk, Math.abs(L[i])); }
    res.breath = `breath rms ${db(Math.sqrt(e / n))} dB, peak ${db(pk)} dB`;
  }
  {
    const off = new OfflineAudioContext(2, sr * 3, sr);
    const save = window.AudioContext; window.AudioContext = function () { return off; };
    const a = new Cls(); a.init(); window.AudioContext = save;
    for (const k in a.loops) if (a.loops[k].g) a.loops[k].g.gain.value = 0;
    a.play('door', { what: 'open', kind: 'wood', pos: { x: 0.8, y: 0, z: 0 }, delay: 0.5 });
    const buf = await off.startRendering(); const L = buf.getChannelData(0);
    let best = 0; for (let w = 0.5; w < 2.5; w += 0.02) { let e = 0, n = 0; for (let i = Math.floor(w * sr); i < Math.floor((w + 0.06) * sr); i++) { e += L[i] * L[i]; n++; } best = Math.max(best, Math.sqrt(e / n)); }
    res.door = 'door open loudest 60ms ' + db(best) + ' dB';
  }
  return JSON.stringify(res, null, 1);
});
console.log(r); await close();
