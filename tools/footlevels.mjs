// What your own footsteps come to at your ears, in each kind of place: how loud, how long they take to die away, how much of
// them is echo, how bright. The step is the one the player's own code asks for, through the game's own mix.
//   node tools/footlevels.mjs [stair,hall,...]
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(async (only) => {
  const G = __G, p = G.player, Cls = G.audio.constructor, sr = 44100; G.game.startHeadless(); if (G.partner) G.partner.enable(false);
  const places = [['outside', 0.22, ['asphalt', 'pavement', 'brick', 'grass']], ['garage', 0.4, ['conc', 'metal']], ['hall', 0.4, ['stone', 'tile', 'carpet']], ['office', 0.3, ['carpet', 'wood']], ['reno', 0.38, ['conc', 'raised']], ['stair', 0.55, ['conc']], ['small', 0.5, ['tile']]];
  const jobs = []; for (const [rv, wet, ss] of places) if (!only || only.includes(rv)) for (const s of ss) for (const g of ['walk', 'run', 'crouch']) jobs.push([rv, wet, s, g]);
  const real = G.audio, noise = G.noise; let got = null, heard = 0; const ask = (s, g, rv) => { const a0 = p.crouching, v0 = p.speed, z0 = p.zone; got = null; G.noise = (x, y, z, r) => { heard = r; }; G.audio = { play: (n, o) => { if (n === 'step') got = { ...o }; } }; Object.defineProperty(p, 'zone', { value: { ...z0, ...(rv === 'stair' ? { kind: 'stair' } : {}), surface: () => s, noiseMul: undefined }, configurable: true, writable: true }); p.crouching = g === 'crouch'; const sp = Object.getOwnPropertyDescriptor(p, 'speed'); try { p.speed = g === 'run' ? 5.4 : g === 'walk' ? 2.2 : 1; } catch { /* worked out */ } p.footstep(); G.audio = real; G.noise = noise; p.crouching = a0; if (sp) p.speed = v0; p.zone = z0; return { ...got, r: heard }; };
  const out = []; let raw = {};
  for (const [rv, wet, s, g] of jobs) {
    const N = 6, gap = 2.2, off = new OfflineAudioContext(2, sr * (N * gap + 0.6), sr), save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); window.AudioContext = save;
    for (const k in a.loops) if (a.loops[k].g) a.loops[k].g.gain.value = 0; a.amb.gain.value = 0; a.setReverb(rv, wet); if (rv === 'outside') a.revAg.gain.value = wet; let last;
    a.openGate = a.gateTo = () => {}; while (a.feet && !a.feet.ready) await new Promise((r) => setTimeout(r, 20));
    const eye = g === 'crouch' ? 0.95 : 1.62; for (let i = 0; i < N; i++) { const o = last = ask(s, g, rv); a.play('step', { ...o, pos: { x: i & 1 ? 0.11 : -0.11, y: 0.05 - eye, z: 0 }, delay: 0.6 + i * gap }); }
    const b = await off.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1); const m = new Float32Array(L.length); for (let i = 0; i < m.length; i++) m[i] = (L[i] * L[i] + R[i] * R[i]) / 2;
    const E = (i, j) => { let e = 0; for (let k = i; k < j && k < m.length; k++) e += m[k]; return e; }; let phone = 0, lv = 0, t20 = 0, wetp = 0, cen = 0, pk = 0;
    for (let i = 0; i < N; i++) {
      const i0 = Math.floor((0.6 + i * gap) * sr), w = Math.floor(0.05 * sr), h = Math.floor(0.01 * sr); let bst = 0, bi = i0; for (let j = i0; j < i0 + 0.3 * sr; j += h) { const e = E(j, j + w) / w; if (e > bst) { bst = e; bi = j; } } lv += bst;
      let j = bi; const h2 = Math.floor(0.02 * sr); let end = bi; for (; j < i0 + 2 * sr; j += h2) if (E(j, j + h2) / h2 > bst * 0.01) end = j; t20 += (end - i0) / sr; wetp += E(i0 + 0.3 * sr | 0, i0 + 2 * sr | 0) / E(i0, i0 + 2 * sr | 0);
      let hi = 0, lo = 0, x1 = 0; { const c = Math.exp(-6.283 * 300 / sr); let y = 0, z = 0, ph = 0, e = 0; for (let k = i0; k < i0 + 0.12 * sr; k++) { y = c * (y + L[k] - z); z = L[k]; e += y * y; if (k === i0 + (0.12 * sr | 0) - 1) ph = e / (0.12 * sr); } phone += ph; } for (let k = i0; k < i0 + 0.25 * sr; k++) { const d = L[k] - x1; x1 = L[k]; hi += d * d; lo += L[k] * L[k]; pk = Math.max(pk, Math.abs(L[k])); } cen += Math.sqrt(hi / lo) * sr / 6.283;
    }
    out.push(`${rv.padEnd(8)} ${s.padEnd(9)} ${g.padEnd(7)} ${(10 * Math.log10(lv / N)).toFixed(1).padStart(6)} dB  ${(1000 * t20 / N).toFixed(0).padStart(5)} ms to die 20 dB  after 0.3 s ${(100 * wetp / N).toFixed(1).padStart(5)}%  bright ${(cen / N).toFixed(0).padStart(5)} Hz  phone ${(10 * Math.log10(phone / N)).toFixed(1)}  peak ${pk.toFixed(3)}  the monster hears it at ${last.r.toFixed(1)} m`);
  }
  return out;
}, process.argv[2] || '');
console.log(r.join('\n')); await close();
