// Going through a stair door: how much of the stairwell's echo you hear at each place on the way in, from your own steps, from Clyde's and from
// the monster's (the echo alone, in dB), with the door open and shut. It should come up a little at a time, with no step in it anywhere.
//   node tools/wellwalk.mjs [out.f32: a real walk, corridor to stairs, up and back out, stereo] [dir: another build of the game to use]
import { open } from './harness.mjs'; import fs from 'fs';
if (process.argv[3]) process.chdir(process.argv[3]);
const { ev, close } = await open({ w: 320, h: 180 }), SR = 44100, OUT = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null;
const r = await ev(async ({ SR, clip }) => {
  const G = __G; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.setFlag('sealed'); const Cls = G.audio.constructor, mo = G.monster, st = G.carry.STAIRS[0], X0 = st.doorX, Z0 = 20.5;
  mo.update = () => {}; mo.active = false; G.game.ambT = 1e9; const sit = (x, y, z) => { const p = G.player; p.pos.set(x, y, z); p.vel.set(0, 0); }, door = (o) => { for (let L = -1; L < 3; L++) { const d = st.door(L); if (d) { d.openAmtWanted = o; d.theta = o * 1.5 * (d.theta < 0 ? -1 : 1); d.target = o ? 1 : 0; d.update = () => {}; } } };
  const make = async (sec, echo) => {
    const off = new OfflineAudioContext(2, Math.ceil(SR * sec), SR), save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); window.AudioContext = save; a.openGate = a.gateTo = () => {}; while (!a.feet.ready || !a.mo.ready || !a.hinges.ready || !a.leaves.ready) await new Promise((r) => setTimeout(r, 20));
    await a.mo.steps.make(['conc', 'carpet']); if (a.gate) { a.gate.gain.cancelScheduledValues(0); a.gate.gain.value = 1; } a.amb.disconnect(); a.mo.surfaces = a.mo.voice = a.mo.somewhere = a.mo.level = () => {}; a.heartBus.gain.value = 0; G.audio = a; G.game.lastReverb = null;
    if (echo) { a.sfx.gain.value = 0; a.mo.feet.p.disconnect(); a.master.disconnect(); a.master.connect(off.destination); a.sfx.gain.setValueAtTime(0, 0); } // (what's answered alone, and nothing squeezing it)
    return [off, a];
  };
  const run = (off, sec, tick) => { for (let n = 0; n / 30 < sec; n++) off.suspend(n / 30 + 1e-6).then(() => { try { tick(n / 30); } catch (e) { console.error(e.message + e.stack); } }).then(() => off.resume()); return off.startRendering(); };
  const NS = [-10, -6, -4, -3, -2, -1.5, -1, -0.6, -0.3, 0.3, 0.6, 1, 1.5, 2, 3], rows = [], PER = 1.5;
  for (const o of [1, 0]) for (const who of ['you', 'Clyde a storey up', 'the monster a storey up', 'Clyde out on the floor']) {
    const ns = NS.filter((n) => o || Math.abs(n) > 0.5), [off, a] = await make(ns.length * PER, true); let at = -1, fired = -1; door(o);
    const click = off.createBuffer(1, 1323, SR), c = click.getChannelData(0); let s = 1; for (let i = 0; i < 1323; i++) { s = (s * 16807) % 2147483647; c[i] = (s / 1073741824 - 1) * Math.exp(-i / 200) * 0.5; }
    Object.defineProperty(a, 'sounds', { value: { step(d, t) { const q = a.src(click); q.connect(d); q.start(t); } } }); a.mo.steps.get = () => click; mo.active = who.startsWith('the'); mo.pos.set(21.6, 4, 20.6); mo.level = 1; mo.brain.where = 'stair'; const rnd = Math.random; Math.random = () => 0.5;
    let mine = false; const play = a.play; a.play = function (n, o) { if (n === 'step' && mine) return play.call(this, n, o); }; // (only what's fired here: pushed by the door, you take steps of your own)
    const b = await run(off, ns.length * PER, (t) => { const i = Math.min(ns.length - 1, Math.floor(t / PER)); door(o); if (i !== at) { at = i; sit(X0 + ns[i], 0, Z0); } G.player.pos.x = X0 + ns[i]; G.player.pos.z = Z0; G.player.vel.set(0, 0); G.game.sim(1 / 30);
      if (t - i * PER > 0.45 && fired < i) { fired = i; mine = true; const p = G.player; if (who === 'you') { p.speed = 2; p.footstep(); } else if (mo.active) G.emit('mon:step', { x: mo.pos.x, y: 4, z: mo.pos.z, side: 1, gait: 'walk', force: 0.7, limb: 'foot', surface: 'conc' }); else { const w = who.endsWith('up') ? [21.6, 4, 20.6] : [X0 - 3, 0, 20.6]; a.play('step', { vol: 2.4, pos: { x: w[0], y: w[1] + 0.05, z: w[2] }, rev: 0.3, through: true }); } mine = false; } });
    Math.random = rnd; const d = b.getChannelData(0), e = b.getChannelData(1);
    rows.push([`${who}, door ${o ? 'open' : 'shut'}`, ns, ns.map((_, i) => { let s = 0; const k0 = Math.floor((i * PER + 0.52) * SR), k1 = Math.floor((i * PER + 1.1) * SR); for (let k = k0; k < k1; k++) s += d[k] ** 2 + e[k] ** 2; return Math.round(100 * Math.log10(s / (k1 - k0) / 2 + 1e-12)) / 10; })]);
  }
  mo.active = false; let clipB = null;
  // one sound in there, and you walk out while it rings: how it dies, every 0.1 s
  const ring = []; { door(1); const [off, a] = await make(3.2, true); let f = false; const b = await run(off, 3.2, (t) => { door(1); G.player.pos.x = X0 + Math.max(-4, 2 - Math.max(0, t - 0.5) * 2.6); G.player.pos.y = 0; G.player.pos.z = Z0; G.player.vel.set(0, 0); G.game.sim(1 / 30); if (!f && t > 0.45) { f = true; a.play('door', { what: 'shut', kind: 'fire', vol: 1, pos: { x: 20.5, y: 1, z: 19 }, ref: 1.8, rev: 0.4, through: true }); } }), d = b.getChannelData(0), e = b.getChannelData(1); for (let t = 0.6; t < 3; t += 0.1) { let s = 0; for (let k = Math.floor(t * SR); k < (t + 0.1) * SR; k++) s += d[k] ** 2 + e[k] ** 2; ring.push(Math.round(10 * Math.log10(s / SR / 0.2 + 1e-12))); } }
  if (clip) {
    let s = 7; const rnd = Math.random; const [off, a] = await make(17, false); Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // the corridor, the door, the landing, up half a flight and back again. [s, x, z]
    const P = [[0, 9.5, 20.6], [4.3, 17.4, 20.6], [5.1, 17.4, 20.6], [6.3, 19.5, 20.5], [6.9, 19.4, 19.4], [9.6, 19.4, 14.6], [10, 19.4, 14.6], [12.6, 19.4, 19.4], [13.2, 19.5, 20.5], [14.3, 17.3, 20.6], [17, 12, 20.6]], pos = (t) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++; const [a, b] = [P[i], P[i + 1]], u = Math.min(1, (t - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
    let y = 0, last = -1, dist = 0, px = 9.5, pz = 20.6, o = 0, said = 0; const Q = { pos: { x: X0, y: 1, z: Z0 }, kind: 'fire', through: [1, 0], ref: 1.8, rev: 0.4, vol: 1, dur: 0.8 };
    clipB = await run(off, 17, (t) => { o = t < 4.5 ? 0 : t < 5.3 ? (t - 4.5) / 0.8 : t < 15 ? 1 : Math.max(0, 1 - (t - 15) / 0.8); door(o); if (t > 4.45 && !said) { said = 1; a.play('door', { ...Q, what: 'open' }); } if (t > 15.75 && said < 2) { said = 2; a.play('door', { ...Q, what: 'shut' }); }
      const [x, z] = pos(t), p = G.player; y = z < 19.6 && x > 18.6 ? G.world.stairs[0].ground(x, z, y + 0.3) : 0; p.pos.set(x, y, z); p.vel.set(0, 0); G.game.sim(1 / 30); dist += Math.hypot(x - px, z - pz); px = x; pz = z; if (dist > 0.78) { dist = 0; p.speed = 2; p.footstep(); } }); Math.random = rnd;
  }
  let b64 = ''; if (clipB) { const A = clipB.getChannelData(0), B = clipB.getChannelData(1), q = new Float32Array(A.length * 2); for (let i = 0; i < A.length; i++) { q[2 * i] = A[i]; q[2 * i + 1] = B[i]; } const u = new Uint8Array(q.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); b64 = btoa(s); }
  return { rows, ring, b64 };
}, { SR, clip: !!OUT });
let worst = 0; console.log('m in through the door'.padEnd(38) + NS().map((n) => String(n).padStart(6)).join('')); function NS() { return r.rows[0][1]; }
for (const [n, ns, v] of r.rows) { const at = new Map(ns.map((q, i) => [q, v[i]])); console.log(n.padEnd(38) + NS().map((q) => String(at.has(q) ? at.get(q).toFixed(0) : '').padStart(6)).join('')); if (/open/.test(n)) for (let i = 1; i < ns.length; i++) if (ns[i] - ns[i - 1] <= 1.1 && Math.max(v[i], v[i - 1]) > -75) worst = Math.max(worst, Math.abs(v[i] - v[i - 1]) * (ns[i] - ns[i - 1] > 0.61 ? 0.6 : 1)); }
console.log('walking out while it rings, every 0.1 s: ' + r.ring.join(' ')); const cut = Math.max(...r.ring.slice(3, 20).map((v, i, q) => (i ? q[i - 1] - v : 0))); console.log(`${cut < 5.5 ? 'ok  ' : 'FAIL'} what's ringing goes on ringing as you walk out: the most it drops in a tenth of a second is ${cut} dB`); console.log(`${worst < 5.5 ? 'ok  ' : 'FAIL'} the most it changes in any half pace at the open door: ${worst.toFixed(1)} dB`);
if (OUT) fs.writeFileSync(OUT, Buffer.from(r.b64, 'base64')); await close();
