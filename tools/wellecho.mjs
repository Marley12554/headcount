// How a stairwell answers what makes a noise in it, next to an ordinary room: how loud the ring is after the sound itself, and how long
// it takes to die (from the whole mix).   node tools/wellecho.mjs [out.f32: you walking up, then the door, in stereo]
import { open } from './harness.mjs'; import fs from 'fs';
const { ev } = await open({ w: 320, h: 180 }), SR = 44100;
const r = await ev(async (SR) => {
  const G = __G; G.game.startHeadless(); G.game.frame = () => {}; if (G.partner) G.partner.enable(false); G.setFlag('sealed'); G.monster.active = false; const Cls = G.audio.constructor, out = [];
  const go = async (sec, jobs, dry) => {
    const off = new OfflineAudioContext(2, SR * sec, SR), save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); window.AudioContext = save; while (!a.feet.ready || !a.hinges.ready) await new Promise((r) => setTimeout(r, 20));
    a.openGate = a.gateTo = () => {}; a.amb.disconnect(); const keep = G.audio; G.audio = a; a.curRev = ''; const z = G.player.zone.kind === 'stair' ? G.world.zones.get(0) : G.player.zone; a.setReverb(z.reverb, z.wet ?? 0.3); for (const q of [a.revAg, a.revBg]) q.gain.cancelScheduledValues(0); const on = a.revSide ? a.revBg : a.revAg, of = a.revSide ? a.revAg : a.revBg; on.gain.value = z.wet ?? 0.3; of.gain.value = 0;
    if (dry) a.revSend.gain.value = 0; a.setListener(G.cam.position, G.player.fwd, { x: 0, y: 1, z: 0 }); if (a.gate) { a.gate.gain.cancelScheduledValues(0); a.gate.gain.value = 1; }
    { const p = a.space; p.update(0.02, G.player, G.cam.position); p.stir(); p.update(0.02, G.player, G.cam.position); for (const [q, v] of [[a.roomG, p.room], [p.round, 0.55 * p.share], [p.door, 0.55 * 1.5 * Math.sqrt(Math.max(0, p.ear ** 2 - p.share ** 2))]]) { q.gain.cancelScheduledValues(0); q.gain.value = v; } }
    for (const [t, f] of jobs) if (t === 0) f(a); else off.suspend(t).then(() => { f(a); off.resume(); }); const b = await off.startRendering(); G.audio = keep; return b;
  };
  const S = G.world.stairs[0], spots = [['stairwell', () => G.game.tp(2.5, 0, 30.6, 0, 0)], ['lobby, an ordinary room', () => G.game.tp(5, 0, 17, 0, 0)]];
  const step = (run, soft) => (a) => { const p = G.player; p.speed = run ? 6 : 2; p.crouching = !!soft; p.footstep(); p.crouching = false; };
  const names = { 'a walking step': step(0), 'a running step': step(1), 'a crouched step': step(0, 1), 'a door shutting': (a) => { const p = G.player.pos; a.play('door', { what: 'shut', kind: 'fire', vol: 1, pos: { x: p.x + 1.5, y: p.y + 1, z: p.z }, ref: 1.8, rev: 0.4, through: true }); }, 'Clyde, a step': (a) => { const p = G.player.pos; a.play('step', { surface: 'conc', v: 0.9, run: 0, foot: 0, low: 0.82, vol: 2.4, pos: { x: p.x + 1.5, y: p.y, z: p.z }, rev: 0.3, through: true }); } };
  for (const [sn, tp] of spots) { tp(); G.game.sim(0.1); for (const n in names) {
    const b = await go(4.5, [[0, names[n]]]), d = b.getChannelData(0), e = b.getChannelData(1), W = SR * 0.05 | 0, L = []; for (let i = 0; i + W < d.length; i += W) { let s = 0; for (let k = 0; k < W; k++) s += d[i + k] ** 2 + e[i + k] ** 2; L.push(10 * Math.log10(s / W / 2 + 1e-12)); }
    const top = Math.max(...L), i0 = L.indexOf(top), av = (a, z) => 10 * Math.log10(L.slice(i0 + a * 20, i0 + z * 20).reduce((q, v) => q + 10 ** (v / 10), 0) / ((z - a) * 20)); let die = 0; L.forEach((v, i) => { if (v > top - 35) die = (i - i0) * 0.05; }); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v));
    out.push(`${sn.padEnd(24)} ${n.padEnd(17)} itself ${top.toFixed(0)} dB, ring at 0.2-0.6 s ${(av(0.2, 0.6) - top).toFixed(0)} dB, 0.8-1.4 s ${(av(0.8, 1.4) - top).toFixed(0)} dB, heard for ${die.toFixed(1)} s, peak ${pk.toFixed(2)}`);
  } }
  spots[0][1](); G.game.sim(0.1); const jobs = []; for (let i = 0; i < 7; i++) jobs.push([0.35 + i * 0.52, step(0)]); jobs.push([4.6, names['a door shutting']]); const b = await go(7.5, jobs), A = b.getChannelData(0), B = b.getChannelData(1), q = new Float32Array(A.length * 2); for (let i = 0; i < A.length; i++) { q[2 * i] = A[i]; q[2 * i + 1] = B[i]; } const u = new Uint8Array(q.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return { out, b: btoa(s) };
}, SR);
console.log(r.out.join('\n')); if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(r.b, 'base64')); process.exit(0);
