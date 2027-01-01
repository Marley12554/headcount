// You run for the safe room with Clyde behind you and it behind him. Does it ever go through him? (It has him, or it goes round him.) Does he
// run, and call out? Also after an earlier chase he was ordered out of, and a good many chases into a run.
// usage: node tools/clydechase.mjs [n=12] [seed=1] [stuck] (he was told to stay close in the middle of the chase before) [took] (it has had him lately) [still] (he can't move) [long=N] (N chases first) [log]
import { open } from './harness.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(k + '=')); return a ? +a.split('=')[1] : d; }, has = (k) => process.argv.includes(k), N = arg('n', 12), S0 = arg('seed', 1);
const { ev, close } = await open({ w: 320, h: 180 }); let fails = 0, through = 0, mute = 0, had = 0;
await ev((long) => {
  window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, B = mo.brain, p = G.player, pa = G.partner; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); pa.enable(true); pa.map.learnAll(); G.tune = { ...(G.tune || {}), wakeAt: 0 }; G.game.sim(0.2);
  window.SAID = []; const say = pa.say.bind(pa); pa.say = (k, o) => { SAID.push([G.t, k]); return say(k, o); };
  window.SEED = (s) => { Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  // along the way to one of the openings: you nearest it, then him, then it
  window.SETUP = (side, gap) => { const C = side ? 29.5 : 35.5, o = side ? -1 : 1, g = G.world.floors.get(-1).grid, all = mo.candidates(-1).all; let P = null; const len = (Q) => Q.reduce((a, q, i) => a + (i ? Math.hypot(q[0] - Q[i - 1][0], q[1] - Q[i - 1][1]) : 0), 0);
    for (let k = 0; k < 400 && !P; k++) { const c = all[Math.random() * all.length | 0], Q = g.findPath(c[0], c[1], C + o * 0.9, 29.5, 30000); if (!Q) continue; const l = len(Q); if (l > 15 && l < 24) P = Q; } if (!P) return null;
    const at = (s) => { let r = len(P) - s; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (r <= l) return [a[0] + (b[0] - a[0]) * r / (l || 1), a[1] + (b[1] - a[1]) * r / (l || 1)]; r -= l; } return P[P.length - 1]; };
    const me = at(7), him = at(7 + gap), it = at(len(P) - 0.3); G.state = 'play'; if (pa.dead) pa.revive(); G.game.tp(me[0], -4, me[1], Math.atan2(-(C - me[0]), -(29.5 - me[1]))); pa.place(him[0], -4, him[1], Math.atan2(-(me[0] - him[0]), -(me[1] - him[1])));
    mo.appear(-1, it[0], it[1], Math.atan2(him[0] - it[0], him[1] - it[1])); mo.level = -1; B.where = 'floor'; B.pd.den = undefined; B.k.reliefT = 0; B.k.deafT = 0; B.rip = B.lunge = null; B.setPlan('patrol', 'test', { force: true }); return { C, o, P: P.slice(), me, him, it }; };
  window.RUN = (set, still) => { const { C, o, P } = set; let i = P.findIndex((q, k) => k > 0 && Math.hypot(q[0] - C - o * 0.9, q[1] - 29.5) < 7.5); if (i < 1) i = 1; const t0 = G.t, n0 = SAID.length; let near = 9, last = null, inSafe = 0, fled = 0, took = 0, log = [], x0 = pa.pos.x, z0 = pa.pos.z, far = 0, push = 0; if (still) pa.update = ((f) => function (dt) { const x = pa.pos.x, z = pa.pos.z; f.call(pa, dt); if (!pa.seizedBy) { pa.pos.x = x; pa.pos.z = z; } })(Object.getPrototypeOf(pa).update); else delete pa.update;
    mo.encounter = (mo.encounter || 0) + 1; mo.startHunt(-1);
    G.game.sim(16, () => { const t = G.t - t0; if (G.state !== 'play') return false; let tx, tz, low = false; if (!inSafe) { while (i < P.length - 1 && Math.hypot(P[i][0] - p.pos.x, P[i][1] - p.pos.z) < 0.5) i++; [tx, tz] = P[i]; if (i >= P.length - 1 && Math.hypot(C + o * 0.9 - p.pos.x, 29.5 - p.pos.z) < 0.6) inSafe = 1; } if (inSafe) { [tx, tz] = (C - p.pos.x) * o > 0.3 ? [C - o * 2.4, 30.2] : [C - o * 0.8, 29.5]; low = (C - p.pos.x) * o < 0.7; }
      const d = Math.hypot(tx - p.pos.x, tz - p.pos.z); p.yaw = Math.atan2(-(tx - p.pos.x), -(tz - p.pos.z)); G.input.keys = d > 0.25 ? { KeyW: true, ...(low ? { KeyC: true } : { ShiftLeft: true }) } : {}; p.crouching = low;
      if (pa.mode === 'flee' || pa.danger.low) fled = 1; if (pa.seizedBy || pa.dead) took = 1; else if (mo.state !== 'take' && mo.level === -1 && pa.level === -1) { const q = Math.hypot(mo.pos.x - pa.pos.x, mo.pos.z - pa.pos.z); if (q < near) near = q; } far = Math.max(far, Math.hypot(pa.pos.x - x0, pa.pos.z - z0));
      if (Math.round(t * 30) % 15 === 0) log.push(`${t.toFixed(1)} me ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} he ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.mode} on ${+pa.danger.on} it ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} ${mo.state} ${B.plan} ${(B.pd.den || {}).ph || ''}`); });
    G.input.keys = {}; const r = { near, fled, took, me: G.state, said: SAID.slice(n0).map((q) => q[1]), far, den: !!B.pd.den, log }; let t = 0; while (G.state !== 'play' && t < 25) { G.game.sim(0.2); t += 0.2; } return r; };
  if (long) { SEED(99); for (let k = 0; k < long; k++) { const s = SETUP(k % 2, 2); if (s) RUN(s); if (k % 3 === 0) pa.command('follow'); G.game.sim(20); } }
}, arg('long', 0));
for (let n = 0; n < N; n++) {
  const r = await ev(([n, seed, stuck, took, still]) => { SEED(seed * 1000 + n); const G = __G, pa = G.partner, mo = G.monster, B = mo.brain; let s = SETUP(n % 2, 2 + (n % 3)); if (!s) return null; pa.danger.reset(); pa.setMode('follow');
    if (stuck) { G.emit('mon:spot', { who: 'player', first: true, x: pa.pos.x + 6, y: -4, z: pa.pos.z, level: -1, d: 8 }); G.game.sim(0.5); pa.command('follow'); mo.active = false; G.game.sim(45); mo.active = true; s = SETUP(n % 2, 2 + (n % 3)); pa.setMode('follow'); if (!s) return null; }
    B.k.tookT = took ? G.t - 30 : -999; return { ...RUN(s, still), s: [s.me, s.him, s.it].map((q) => q.map((v) => +v.toFixed(1))) }; }, [n, S0, has('stuck'), has('took'), has('still')]);
  if (!r) { console.log('skip ' + n); continue; } const th = !r.took && r.near < 0.5, quiet = !r.said.includes('spotted') || !(r.fled || r.took); if (th) through++; if (quiet) mute++; if (r.took) had++; if (th || quiet) fails++;
  console.log(`${th || quiet ? 'FAIL' : 'ok  '} ${n}: nearest it came to him ${r.near.toFixed(2)} m, ${r.took ? 'it had him' : 'he got away'}, ran ${!!r.fled} (${r.far.toFixed(0)} m), said ${r.said.join(',') || 'nothing'}; you ${r.me}`); if (has('log') && (th || quiet)) console.log('    ' + r.log.join('\n    '));
}
console.log(`${N - fails} of ${N} ok: went through him ${through}, silent or stood there ${mute}, had him ${had}`); await close(); process.exit(0);
