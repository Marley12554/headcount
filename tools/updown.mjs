// Can you tell where it is? The same heavy step from the next room, the floor over you and the floor under you, equally far off, and from
// the stairwell with its door open and shut: what each is like at your ears and on a phone's speaker.   node tools/updown.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(async () => {
  const G = __G, sr = 44100; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.setFlag('sealed');
  const { carry, placeAt } = G.carry, cases = [];
  // the next room: somewhere about as far off as the slab's worth, behind a wall
  for (const [nm, L, x, z] of [['upstairs', 1, 26, 25.5], ['basement', -1, 30.4, 29.5]]) {
    const f = G.world.floors.get(L), g = f.grid, ear = { x, y: L * 4 + 1.6, z }, E = { k: 'floor', L, floor: f }; let b = null, bd = 9;
    for (let Z = g.Z0; Z < g.Z1; Z++) for (let X = g.X0; X < g.X1; X++) { const w = (g.nearestWalkable(X + 0.5, Z + 0.5, 1) || [-1e3, 0]).map((v) => (v + 0.5) / 5); if ( Math.hypot(w[0] - X - 0.5, w[1] - Z - 0.5) > 0.3) continue; const s = { x: w[0], y: L * 4 + 0.9, z: w[1] }, c = carry(ear, E, s, placeAt(s, 'floor', L)), q = Math.abs(c.d - 4.6); if (c.how === 'wall' && q < bd) { bd = q; b = [w[0], w[1]]; } }
    if (b) cases.push([nm + ': next room', [x, L, z], [b[0], L, b[1]], 'floor']); cases.push([nm + ': over you', [x, L, z], [x - 3, L + 1, z], 'floor']); if (L > 0) cases.push([nm + ': under you', [x, L, z], [x - 2, L - 1, z], 'floor']);
  }
  cases.push(['lobby: under you', [24, 0, 24], [22, -1, 24], 'floor'], ['two floors up', [26, 0, 25.5], [26, 2, 25.5], 'floor']);
  for (const o of [1, 0]) cases.push([`stairs a flight up, door ${o ? 'open' : 'shut'}`, [7, -1, 31], [2.5, -1, 30, 2], 'stair', o], [`floor over, stair doors ${o ? 'open' : 'shut'}`, [7, -1, 31], [7, 0, 31], 'floor', o]);
  cases.push(['IN the stairs: on your flight', [2.5, 0, 30.6], [1.2, 0, 32], 'stair', 0], ['IN the stairs: a storey up', [2.5, 0, 30.6], [2.5, 1, 30.6], 'stair', 0], ['IN the stairs: two storeys up', [2.5, 0, 30.6], [2.5, 2, 30.6], 'stair', 0], ['IN the stairs: a storey down', [2.5, 0, 30.6], [2.5, -1, 30.6], 'stair', 0]);
  const N = 5, GAP = 1.1, PER = N * GAP + 1.2, off = new OfflineAudioContext(2, Math.ceil(sr * (cases.length * PER + 0.3)), sr), Cls = G.audio.constructor, save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); a.openGate = a.gateTo = () => {}; window.AudioContext = save; G.audio = a;
  const M = a.mo, mo = G.monster; while (!M.ready) await new Promise((r) => setTimeout(r, 50)); await M.steps.make(['conc', 'carpet']); a.amb.gain.value = 0; a.heartBus.gain.value = 0;
  mo.update = () => {}; mo.active = true; mo.mode = 'patrol'; M.surfaces = () => {}; M.voice = () => {}; M.somewhere = () => {}; M.level = () => {}; const info = [], ran = {}, ST = G.carry.STAIRS; let at = -1;
  const play = a.play; a.play = function (n, o) { if (n === 'ceil') return play.call(this, n, o); }; // (nobody else's noises)
  for (let n = 0; n / 30 < cases.length * PER; n++) off.suspend(n / 30 + 1e-6).then(() => { try {
    const t = n / 30, i = Math.min(cases.length - 1, Math.floor(t / PER)), u = t - i * PER, [, e, s, wh, door] = cases[i]; G.game.ambT = 1e9;
    if (i !== at) { at = i; G.game.tp(e[0], e[1] * 4, e[2], Math.PI / 2); }
    for (const st of ST) for (let L = -1; L < 4; L++) { const d = st.door(L); if (d) { d.openAmt = d.target = door ? 1 : 0; } }
    mo.pos.set(s[0], s[1] * 4 + (s[3] || 0), s[2]); mo.level = s[1]; mo.brain.where = wh; M.accT = 0; G.player.vel.set(0, 0); G.player.pos.x = e[0]; G.player.pos.z = e[2]; G.game.sim(1 / 30);
    for (let k = 0; k < N; k++) if (u > 0.6 + k * GAP && !ran[i + '.' + k]) { ran[i + '.' + k] = 1; G.emit('mon:step', { x: mo.pos.x, y: mo.pos.y, z: mo.pos.z, side: k % 2 ? 1 : -1, gait: 'walk', force: 0.7, limb: 'foot', surface: 'conc' }); info[i] = M.info(); }
  } catch (err) { info.push('ERR ' + err.message); } }).then(() => off.resume());
  const b = await off.startRendering(), A = b.getChannelData(0), B = b.getChannelData(1);
  // band-passed copies
  const band = async (lo, hi, mono) => { const o = new OfflineAudioContext(mono ? 1 : 2, b.length, sr), s = o.createBufferSource(); s.buffer = b; let n = s; for (const [t, f] of [['highpass', lo], ['highpass', lo], ['lowpass', hi], ['lowpass', hi]]) { const q = o.createBiquadFilter(); q.type = t; q.frequency.value = f; n.connect(q); n = q; } n.connect(o.destination); s.start(); const r = await o.startRendering(); return [r.getChannelData(0), mono ? r.getChannelData(0) : r.getChannelData(1)]; };
  const low = await band(40, 500), hi = await band(1500, 12000), ph = await band(350, 12000, true), dB = (v) => 10 * Math.log10(v + 1e-12), rows = [];
  const pk = ([X, Y], t0, t1, w = 0.03) => { w = Math.floor(w * sr); let m = 0, at = 0; for (let i = Math.floor(t0 * sr); i + w < t1 * sr; i += w >> 2) { let e = 0; for (let k = i; k < i + w; k++) e += (X[k] * X[k] + Y[k] * Y[k]) / 2; if (e / w > m) { m = e / w; at = i; } } return [m, at / sr]; };
  for (let i = 0; i < cases.length; i++) {
    const S = { lev: [], low: [], hi: [], ph: [], iacc: [], side: [], t20: [], cen: [], ring: [] };
    for (let k = 0; k < N; k++) {
      const t0 = i * PER + 0.6 + k * GAP, t1 = t0 + 0.5; const [m, tp] = pk([A, B], t0, t1); S.lev.push(dB(m)); S.hi.push(dB(pk(hi, t0, t1)[0])); S.ph.push(dB(pk(ph, t0, t1)[0])); { const o = Math.floor(tp * sr), P = []; for (let f = 100; f < 6000; f *= 1.06) { let c = 0, q = 0; for (let j = 0; j < 6000; j++) { const v = (A[o - 800 + j] + B[o - 800 + j]) * (0.5 - 0.5 * Math.cos(6.283 * j / 6000)), w = 6.28319 * f * j / sr; c += v * Math.cos(w); q += v * Math.sin(w); } P.push([f, c * c + q * q]); } const Q = P.filter((p) => p[0] > 280), sm = Q.reduce((a, p) => a + p[1], 0); S.cen.push(Math.exp(Q.reduce((a, p) => a + Math.log(p[0]) * p[1], 0) / sm)); const m = P.reduce((a, p) => (p[1] > a[1] ? p : a)); S.ring.push(m[0]); }
      // how alike the two ears are (1: one point, low: all round), and which side it leans to
      let ll = 0, rr = 0, best = 0; const a0 = Math.floor(tp * sr), nn = Math.floor(0.12 * sr); for (let j = a0; j < a0 + nn; j++) { ll += low[0][j] ** 2; rr += low[1][j] ** 2; } for (let g = -40; g <= 40; g += 2) { let c = 0; for (let j = a0; j < a0 + nn; j++) c += low[0][j] * low[1][j + g]; best = Math.max(best, c); }
      S.iacc.push(best / Math.sqrt(ll * rr + 1e-20)); S.side.push(dB(rr) - dB(ll));
      let t = tp; for (; t < t0 + GAP - 0.1; t += 0.01) { let e = 0; const j = Math.floor(t * sr); for (let q = j; q < j + 1323; q++) e += (A[q] * A[q] + B[q] * B[q]) / 2; if (e / 1323 < m / 100) break; } S.t20.push(t - tp);
    }
    const av = (v) => v.reduce((x, y) => x + y, 0) / v.length; rows.push(`${cases[i][0].padEnd(34)} ${av(S.lev).toFixed(1).padStart(6)} dB  phone ${av(S.ph).toFixed(1).padStart(6)} round ${av(S.cen).toFixed(0).padStart(4)} Hz  strongest ${av(S.ring).toFixed(0).padStart(3)}  above 1.5k ${av(S.hi).toFixed(1).padStart(6)} (${Math.max(...S.hi).toFixed(0)})  ears alike ${av(S.iacc).toFixed(2)}  right-left ${av(S.side).toFixed(1).padStart(5)}  -20 dB in ${av(S.t20).toFixed(2)} s   ${typeof info[i] === 'string' ? info[i] : info[i] && info[i].how + ' ' + info[i].d + ' m'}`);
  }
  return rows.concat(info.filter((x) => typeof x === 'string').slice(0, 2));
});
console.log(r.join('\n')); await close(); process.exit(0);
