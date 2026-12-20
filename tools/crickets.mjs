// the night insects, measured where the player hears them: rendered through the game's own Audio class into
// an OfflineAudioContext, with the listener at a few spots and the bus at the level Game.ambience() sets there.
// Reports the level next to a footstep, how steady the bed is (a field, not single beeps), and that the
// sound is positional: facing the trees vs facing away swaps which ear it's louder in.
// usage: npm run dev && CHROME_PATH=... node tools/crickets.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(async () => {
  const G = __G, Cls = G.audio.constructor, sr = 48000, sec = 8;
  const spots = G.world.ext.cricketSpots;
  // [name, listener pos, facing (x, z), bus level, bus lowpass] -- keep in step with Game.ambience()
  const lvOut = G.game.cricketLevels ? G.game.cricketLevels() : null;
  const scen = [
    ['middle of the lot', [24, 1.6, -20], [1, 0], 'outside', 20000],
    ['by the east fence, trees on the right', [62, 1.6, 10], [0, -1], 'outside', 20000],
    ['by the east fence, turned round', [62, 1.6, 10], [0, 1], 'outside', 20000],
    ['out on the road', [24, 1.6, -70], [0, -1], 'outside', 20000],
    ['lobby (floor 0)', [24, 1.6, 10], [0, -1], 'floor0', 1600],
    ['floor 3', [24, 13.6, 10], [0, -1], 'floor3', 1600],
  ];
  const db = (x) => (20 * Math.log10(x + 1e-12)).toFixed(1);
  const out = {};
  for (const [name, P, F, zone, lpf] of scen) {
    const off = new OfflineAudioContext(2, sr * sec, sr);
    const save = window.AudioContext; window.AudioContext = function () { return off; };
    const a = new Cls(); a.init(); window.AudioContext = save;
    for (const k in a.loops) if (a.loops[k].g) a.loops[k].g.gain.value = 0;
    a.placeCrickets(spots); a.buildStep(0, true);
    const lv = G.game.cricketBus(zone);
    a.loops.crickets.g.gain.value = lv; a.loops.crickets.lp.frequency.value = lpf;
    const l = off.listener;
    l.positionX.value = P[0]; l.positionY.value = P[1]; l.positionZ.value = P[2];
    l.forwardX.value = F[0]; l.forwardY.value = 0; l.forwardZ.value = F[1]; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    if (zone === 'outside') for (let i = 0; i < 4; i++) a.play('step', { surface: 'pavement', v: 1, run: 0, foot: i & 1, vol: 3.2, pos: { x: P[0] + 0.11, y: P[1] - 1.57, z: P[2] }, rev: 0.6, delay: 6.0 + i * 0.5 });
    const buf = await off.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const rms = (ch, t0, t1) => { let e = 0, n = 0; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) { e += ch[i] * ch[i]; n++; } return Math.sqrt(e / n); };
    const bed = Math.hypot(rms(L, 1, 5.9), rms(R, 1, 5.9)) / Math.SQRT2;
    // steadiness: 20 ms windows over 1-5.9 s; how many sit within 6 dB of the median (a bed, not beeps)
    const w = []; for (let t = 1; t < 5.9; t += 0.02) w.push(Math.hypot(rms(L, t, t + 0.02), rms(R, t, t + 0.02)));
    const sorted = [...w].sort((a, b) => a - b), med = sorted[w.length >> 1];
    const steady = w.filter((x) => Math.abs(20 * Math.log10(x / med)) < 6).length / w.length;
    const res = { level: db(bed) + ' dB', steady: Math.round(steady * 100) + '% of 20 ms windows within 6 dB of the median', 'right minus left': (20 * Math.log10(rms(R, 1, 5.9) / rms(L, 1, 5.9))).toFixed(1) + ' dB' };
    if (zone === 'outside') { let pk = 0; for (let i = 0; i < 4; i++) pk += Math.hypot(rms(L, 6 + i * 0.5, 6.06 + i * 0.5), rms(R, 6 + i * 0.5, 6.06 + i * 0.5)) / Math.SQRT2; res['footstep over it'] = (20 * Math.log10(pk / 4 / bed)).toFixed(1) + ' dB'; }
    out[name] = res;
  }
  return JSON.stringify(out, null, 1);
});
console.log(r); await close();
