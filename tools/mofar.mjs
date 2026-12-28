// How loud it is to you from all over, after the whole mix: its walking step, its run, its breath, one place after another.
//   node tools/mofar.mjs [cases.json]     (cases: [[name, [x, level, z], [x, level, z], 'floor'|'stair', 'out'?]]; without, a set is worked out)
import { open } from './harness.mjs'; import fs from 'fs';
const file = process.argv[2] || '/tmp/mofar.json', given = fs.existsSync(file) && process.argv[2] ? JSON.parse(fs.readFileSync(file)) : null;
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(async ({ given }) => {
  const G = __G, sr = 44100; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.setFlag('sealed'); let cases = given;
  if (!cases) {
    // a straight corridor, and places round corners, behind walls and doors, picked off the map
    cases = []; const L = 1, f = G.world.floors.get(L), g = f.grid, ear = { x: 26, y: L * 4 + 1.6, z: 25.5 }, { carry, placeAt } = G.carry, E = { k: 'floor', L, floor: f }; for (const d of [2, 5, 10, 15, 20, 24]) cases.push([`straight ${d} m`, [26, L, 25.5], [26 - d, L, 25.5], 'floor']);
    const got = {}, want = { 'one corner, 8 m': (c) => c.how === 'round' && c.turn > 0.6 && c.turn < 1.2 && Math.abs(c.d - 8) < 1.2, 'one corner, 16 m': (c) => c.how === 'round' && c.turn > 0.6 && c.turn < 1.2 && Math.abs(c.d - 16) < 1.5, 'two corners, 16 m': (c) => c.how === 'round' && c.turn > 1.6 && Math.abs(c.d - 16) < 2, 'two corners, 30 m': (c) => c.how === 'round' && c.turn > 1.6 && Math.abs(c.d - 30) < 3, 'behind a wall, 3 m': (c, D) => c.how === 'wall' && D < 3.6, 'behind a wall, 8 m': (c, D) => c.how === 'wall' && Math.abs(D - 8) < 1, 'behind a shut door': (c) => c.how === 'door' };
    for (let z = g.Z0; z < g.Z1; z++) for (let x = g.X0; x < g.X1; x++) { const w = (g.nearestWalkable(x + 0.5, z + 0.5, 1) || [-1e3, 0]).map((v) => (v + 0.5) / 5); if ( Math.hypot(w[0] - x - 0.5, w[1] - z - 0.5) > 0.3) continue; const src = { x: w[0], y: L * 4 + 0.9, z: w[1] }, c = carry(ear, E, src, placeAt(src, 'floor', L)); for (const k in want) if (!got[k] && want[k](c, Math.hypot(w.x - 26, w.z - 25.5))) got[k] = [w[0], L, w[1]]; }
    for (const k in want) if (got[k]) cases.push([k, [26, L, 25.5], got[k], 'floor']);
    for (const d of [0, 6]) cases.push([`a floor up, ${d} m along`, [26, L, 25.5], [26 - d, L + 1, 25.5], 'floor'], [`a floor down, ${d} m along`, [26, L, 25.5], [26 - d, L - 1, 25.5], 'floor']);
    cases.push(['at the garden beds', [22, 0, -10], [22, 0, 5], 'floor', 'out'], ['at the top of the ramp', [51, 0, 10], [40, 0, 10], 'floor', 'out']);
  }
  const PER = 5.4, off = new OfflineAudioContext(2, Math.ceil(sr * (cases.length * PER + 0.3)), sr), Cls = G.audio.constructor, save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); a.openGate = a.gateTo = () => {}; window.AudioContext = save; G.audio = a; const M = a.mo;
  while (!M.ready) await new Promise((r) => setTimeout(r, 50)); await M.steps.make(['conc', 'carpet']); a.amb.gain.value = 0; a.sfx.gain.value = 0; a.heartBus.gain.value = 0;
  const mo = G.monster; mo.update = () => {}; mo.active = true; mo.mode = 'patrol'; M.surfaces = () => {}; const info = [], ran = {}; G.game.ambT = 1e9; let at = -1;
  const zone0 = G.player.zone; void zone0; const ST = {};
  for (let n = 0; n / 30 < cases.length * PER; n++) off.suspend(n / 30 + 1e-6).then(() => { try {
    const t = n / 30, i = Math.min(cases.length - 1, Math.floor(t / PER)), u = t - i * PER, [, e, s, wh, out] = cases[i]; M.voice = () => {}; M.somewhere = () => {}; M.level = () => {}; G.game.ambT = 1e9;
    if (i !== at) { at = i; G.game.tp(e[0], e[1] * 4 + (e[3] || 0), e[2], Math.PI / 2); void out; } mo.pos.set(s[0], s[1] * 4 + (s[3] || 0), s[2]); mo.level = s[1]; mo.brain.where = wh; M.accT = 0; G.player.vel.set(0, 0); G.player.pos.x = e[0]; G.player.pos.z = e[2]; G.game.updateListener && 0; G.game.sim(1 / 30);
    const S = (k, f) => { if (!ran[i + k]) { ran[i + k] = 1; f(); } }, step = (gait) => G.emit('mon:step', { x: mo.pos.x, y: mo.pos.y, z: mo.pos.z, side: 1, gait, force: 0.7, limb: 'foot', surface: 'conc' });
    if (u > 0.5) S('a', () => step('walk')); if (u > 1.4) S('b', () => step('run')); if (u > 2.3) S('c', () => { M.busyTil = 0; M.say('out0', { vol: 0.62, rate: 1, breath: true }); }); if (u > 2.2) S('i', () => { info[i] = M.info(); });
  } catch (err) { info.push('ERR ' + err.message); } }).then(() => off.resume());
  const b = await off.startRendering(), A = b.getChannelData(0), B = b.getChannelData(1), db = (v) => (10 * Math.log10(v + 1e-12)).toFixed(1).padStart(6);
  const lev = (t0, t1, w) => { let m = 0; w = Math.floor(w * sr); for (let i = Math.floor(t0 * sr); i + w < t1 * sr; i += w >> 1) { let e = 0; for (let k = i; k < i + w; k++) e += (A[k] * A[k] + B[k] * B[k]) / 2; m = Math.max(m, e / w); } return m; }, tone = (t0, t1) => { let hi = 0, lo = 1e-12; for (let k = Math.floor(t0 * sr) + 1; k < t1 * sr; k++) { const d = A[k] - A[k - 1]; hi += d * d; lo += A[k] * A[k]; } return Math.sqrt(hi / lo) * sr / 6.283; };
  return { cases, rows: cases.map((c, i) => { const t = i * PER; return `${c[0].padEnd(30)} step ${db(lev(t + 0.5, t + 1.38, 0.04))} dB (${tone(t + 0.5, t + 0.8).toFixed(0).padStart(4)} Hz)  run ${db(lev(t + 1.4, t + 2.28, 0.04))}  breath ${db(lev(t + 2.35, t + 5, 0.15))}   ${typeof info[i] === 'string' ? info[i] : info[i] ? info[i].how + ' ' + info[i].d + ' m' : ''}`; }) };
}, { given });
if (!given) fs.writeFileSync('/tmp/mofar.json', JSON.stringify(r.cases)); console.log(r.rows.join('\n')); await close(); process.exit(0);
