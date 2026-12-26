// The sound as it really comes out: the game plays in real time (not stepped), and what leaves the last node on its way to
// the speakers is kept, every sample of it, by an audio worklet, next to the browser's own count of the times it ran late.
// Then it's searched for breaks: short holes in the sound, and jumps that stand out of what's round them.
// node tools/soundrt.mjs [scene=task|gen|beds|start] [slow=0] [secs] [out=file.f32]
// slow: ms the page is held up every frame; pin: put the browser on that one core; hint: another latencyHint than the game's (hint="'balanced'", hint=0.05); notap: only the count
import fs from 'fs'; import { execFileSync } from 'child_process'; import { open } from './harness.mjs'; import { breaks } from './soundbreaks.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))), scene = arg.scene || 'task', slow = +(arg.slow || 0);
// trace=1: everything the game does to the sound is noted, and what it did just before each odd jump is printed
const TRACE = `{ window.__acts = []; const note = (k, th) => { const c = window.__G && __G.audio && __G.audio.ctx; if (!c || !window.__tapNode) return; const l = __G.audio.listener; for (const q of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) if (l[q] === th) return; __acts.push([c.currentTime, k, new Error().stack.split('\\n').slice(3, 8).map((q) => q.trim().replace(/^at /, '').replace(/\\(?file.*:(\\d+):\\d+\\)?/, ':$1')).join(' < ')]); };
const P = AudioParam.prototype; for (const k of ['setTargetAtTime', 'setValueAtTime', 'linearRampToValueAtTime', 'cancelScheduledValues']) { const f = P[k]; P[k] = function (...a) { note(k + ' ' + a.map((v) => +(+v).toFixed(4)), this); return f.apply(this, a); }; }
const v = Object.getOwnPropertyDescriptor(P, 'value'); Object.defineProperty(P, 'value', { get: v.get, set(x) { note('value ' + x, this); v.set.call(this, x); } });
for (const [C, k] of [[AudioScheduledSourceNode, 'start'], [AudioBufferSourceNode, 'start'], [AudioScheduledSourceNode, 'stop'], [AudioNode, 'connect'], [AudioNode, 'disconnect']]) { const f = C.prototype[k]; C.prototype[k] = function (...a) { note(k + ' ' + this.constructor.name + ' ' + (typeof a[0] === 'number' ? a[0].toFixed(4) : ''), this); return f.apply(this, a); }; } }`;
const { page, ev, close } = await open({ w: 960, h: 540, init: (arg.trace ? TRACE : '') + (arg.hint ? `{ const O = window.AudioContext; window.AudioContext = class extends O { constructor(o) { super({ ...o, latencyHint: ${arg.hint} }); } }; }` : '') });
await ev(async ([slow, notap]) => {
  document.getElementById('startBtn').click(); const G = __G, A = G.audio, ctx = A.ctx; G.state = 'play'; for (let i = 0; i < 100 && ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 50));
  if (G.partner) G.partner.enable(false); G.monster.body.show(false); G.monster.update = () => {}; G.monster.active = false; G.director.update = () => {};
  const src = 'registerProcessor("tap", class extends AudioWorkletProcessor { constructor() { super(); this.n = 0; this.a = []; } process(i) { const x = i[0]; const z = new Float32Array(128); this.a.push(x[0] ? x[0].slice() : z, x[1] ? x[1].slice() : x[0] ? x[0].slice() : z); if (!this.n) this.f = currentFrame; if (++this.n === 64) { this.port.postMessage([this.f, this.a]); this.a = []; this.n = 0; } return true; } });';
  if (notap) { window.__tap = [[0, []]]; for (let i = 0; i < 64; i++) __tap[0][1].push(new Float32Array(128), new Float32Array(128)); } else {
  await ctx.audioWorklet.addModule('data:text/javascript;base64,' + btoa(src));
  const n = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); window.__tap = []; n.port.onmessage = (e) => __tap.push(e.data); A.gate.connect(n); window.__tapNode = n; }
  window.__log = []; const sc = A.startCrickets.bind(A); A.startCrickets = () => { const n = A.cricketOn ? A.cricketOn.size : 0; sc(); if (A.cricketOn && A.cricketOn.size > n) __log.push([+ctx.currentTime.toFixed(3), 'crickets+' + (A.cricketOn.size - n)]); }; const p = A.play.bind(A); A.play = (k, o) => { __log.push([+(ctx.currentTime).toFixed(3), k]); return p(k, o); };
  window.__fr = 0; const r = G.renderer.render.bind(G.renderer); G.renderer.render = (...a) => { __fr++; if (slow) { const e = performance.now() + slow; while (performance.now() < e); } return r(...a); };
}, [slow, 'notap' in arg]);
const key = (k, d) => page.keyboard[d ? 'down' : 'up'](k), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const mark = () => ev(() => { const c = __G.audio.ctx, q = c.playbackStats; return { out: c.outputLatency, base: c.baseLatency, t: c.currentTime, w: performance.now() / 1000, fr: __fr, late: q ? q.underrunEvents : -1, lateFor: q ? q.underrunDuration : -1 }; });
let secs;
if (scene === 'task') {
  secs = +(arg.secs || 16);
  await ev(() => { const G = __G, f = G.world.floors.get(G.tower ? G.tower.BASEMENT : -1); f.gen.fuel = 1; f.gen.primes = 5; for (const k of ['fuelValve', 'obj.in', 'sealed', 'say.shut', 'say.fuel', 'say.prime', 'say.power']) G.setFlag(k); G.game.playT = 0; G.game.tp(30.6, -4, 6.4, -1.75, -0.05); G.flashlight.on = true; G.game.sim(3.2); });
}
if (scene === 'gen') {
  // the generator started by hand, on a touch screen: primed, cranked, brought up to speed, put on; a look back on the way
  secs = +(arg.secs || 40);
  await ev(() => {
    const G = __G, f = G.world.floors.get(G.tower.BASEMENT), gen = f.gen, P = gen.panel, I = G.input; gen.fuel = 1; for (const k of ['fuelValve', 'obj.in', 'sealed', 'say.shut', 'say.fuel', 'say.prime', 'say.power']) G.setFlag(k);
    try { localStorage.removeItem('hc_peek'); } catch (e) { /* none */ } I.setTouchMode(); document.body.classList.add('playing');
    const d = f.doors.find((q) => q.name === 'gen'); d.lock = null; d.open(30, 10.5); G.game.playT = 50; G.game.tp(30.75, -4, 6.1, -2.2, -0.05); G.flashlight.on = true; G.game.sim(3); G.game.aim(32.13, -2.75, 5);
    let used = 0, st3 = 0, rel = 0, pr = 0; const hist = [], t0 = G.t; window.__st = [];
    const step = () => { requestAnimationFrame(step); const t = G.t - t0, held = {}; if (__st[__st.length - 1]?.[1] !== gen.st) __st.push([+t.toFixed(1), gen.st]);
      if (!used && t > 0.7) { used = 1; G.interact.items.find((q) => q.verb === 'Start the generator').use(); }
      if (gen.st === 0 && t > 2.4) held.act = (t - 2.4) % 0.98 < 0.56;
      if (t > 5 && t < 6.9) { held.R = true; held.act = false; }
      if (gen.st === 1) { pr = pr || t; held.act = t > pr + 0.8; }
      if (gen.st === 2) { rel = rel || t; const s = t - rel; hist.push([t, gen.hz]); while (hist.length > 1 && hist[1][0] < t - 0.2) hist.shift(); held.act = s < 0.12 || (hist[0][1] < 59.6 && s > 0.3); }
      if (gen.st === 3) { st3 = st3 || t; held.act = t > st3 + 1; }
      if (I.workTouch) { I.workIds.clear(); for (const k of ['L', 'R', 'act']) if (held[k]) I.workIds.set(k, k); I.workHeld(); } }; step();
  });
}
if (scene === 'beds') {
  // the crickets go when you're down in the basement, their work with them, and come back whole outside
  await ev(() => __G.audio.buildStep(4, true)); const at = () => ev(() => { const l = __G.audio.loops.crickets; return [+l.g.gain.value.toFixed(4), !!l.off]; }), O = await ev(() => { const p = __G.player.pos; return [p.x, p.y, p.z]; });
  await wait(4); const o1 = await at(); await ev(() => { __G.game.playT = 9; __G.game.tp(30.6, -4, 6.4, -1.75, -0.05); }); for (let i = 0; i < 60 && !(await at())[1]; i++) await wait(0.5); const i1 = await at(); await ev((q) => __G.game.tp(q[0], q[1], q[2], 0, 0), O); await wait(4); const o2 = await at();
  await ev(() => __G.game.tp(30.6, -4, 6.4, -1.75, -0.05)); await wait(1); await ev((q) => __G.game.tp(q[0], q[1], q[2], 0, 0), O); await wait(4); const o3 = await at();
  const ok = !o1[1] && o1[0] > 0.1 && i1[1] && i1[0] === 0 && !o2[1] && Math.abs(o2[0] - o1[0]) < 0.003 && !o3[1] && Math.abs(o3[0] - o1[0]) < 0.003; console.log(`${ok ? 'ok' : 'FAIL'}: crickets outside ${o1}, basement ${i1}, outside again ${o2}, in and straight out ${o3}`); secs = 8;
}
// the first moments outside, as the crickets come in patch by patch
if (scene === 'start') secs = +(arg.secs || 14);
// pin=0: from here on the whole browser shares that one processor core, a slow device's lot
if ('pin' in arg) { const kids = (p) => { let k = []; try { k = execFileSync('pgrep', ['-P', String(p)]).toString().split('\n').filter(Boolean); } catch (e) { /* none */ } return k.flatMap((q) => [q, ...kids(q)]); }; for (const p of kids(process.pid)) try { execFileSync('taskset', ['-a', '-c', '-p', arg.pin, p]); } catch (e) { /* gone */ } }
const a = await mark();
if (scene === 'task') {
  await wait(1); for (let i = 0; i < 3; i++) { await key('KeyW', true); await wait(0.9); await key('KeyW', false); await wait(0.15); await key('KeyS', true); await wait(0.9); await key('KeyS', false); await wait(0.15); if (i === 1) await ev(() => { const G = __G, f = G.world.floors.get(G.tower.BASEMENT); f.gen.running = true; G.audio.loop('generator', { x: 38, y: f.y + 1.2, z: 5 }, 1.1); G.game.powerOn(); }); }
}
await wait(Math.max(0.1, scene !== 'task' ? secs : secs - 7.4)); if (scene === 'gen') console.log('  how far it got (s, step):', JSON.stringify(await ev(() => __st)));
const b = await mark();
const got = await ev(async () => { await new Promise((r) => setTimeout(r, 400)); const n = __tap.length, f0 = __tap[0][0]; let gaps = 0; const where = []; const o = new Float32Array((__tap[n - 1][0] - f0 + 8192) * 2); let at = f0; __tap.forEach(([f, a]) => { if (Math.abs(f - at) <= 512) f = at; /* its clock reads a block or two out now and then, and right again by the next: nothing's missing */ if (f !== at) { gaps++; where.push([(f - f0) / 44100, f - at]); } at = f + 8192; let k = (f - f0) * 2; for (let j = 0; j < 64; j++) for (let s = 0; s < 128; s++) { o[k++] = a[2 * j][s]; o[k++] = a[2 * j + 1][s]; } }); const u = new Uint8Array(o.buffer); let q = ''; for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { b: btoa(q), t0: f0 / __G.audio.ctx.sampleRate, sr: __G.audio.ctx.sampleRate, gaps, where, log: __log }; });
const buf = Buffer.from(got.b, 'base64'), x = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4); if (arg.out) fs.writeFileSync(arg.out, buf);
const R = breaks(x, got.sr);
console.log(`${scene}${slow ? ` slowed by ${slow} ms a frame` : ''}: ${(b.t - a.t).toFixed(2)} s of sound in ${(b.w - a.w).toFixed(2)} s, ${((b.fr - a.fr) / (b.w - a.w)).toFixed(0)} frames a second, late ${b.late - a.late} times (${(b.lateFor - a.lateFor).toFixed(3)} s), ${got.gaps} blocks lost, ${(b.base * 1000).toFixed(0)}+${(b.out * 1000).toFixed(0)} ms behind ${JSON.stringify(got.where)}, loudest ${R.peak.toFixed(2)}, over full ${R.over}`);
const loud = []; for (let i = 0; i < x.length; i += 2) { const v = Math.max(Math.abs(x[i]), Math.abs(x[i + 1])), t = i / 2 / got.sr; const q = loud[loud.length - 1]; if (v > 0.9) { if (q && t - q[1] < 0.25) { q[1] = t; q[2] = Math.max(q[2], v); } else loud.push([t, t, v]); } }
if (loud.length) console.log('  over 0.9:', loud.map(([a, b, v]) => `${a.toFixed(2)} to ${b.toFixed(2)} s up to ${v.toFixed(2)}`).join(', '));
console.log(' ', got.log.map(([t, k]) => (t - got.t0).toFixed(2) + ' ' + k).join(', '));
R.holes = R.holes.filter(([t]) => t > 0.4); // (the first moments: the tap itself being put in)
// a jump right as something is struck (a step, a clack) is the sound itself
const own = (t) => t < 0.4 || got.log.some(([q, k]) => !/crickets/.test(k) && t > q - got.t0 - 0.01 && t < q - got.t0 + 0.45), odd = R.jumps.filter(([t, v]) => /edge/.test(v) || !own(t));
if (R.fresh.length) console.log('  filters started afresh:', R.fresh.map((q) => q.join('s ')).join(', '));
console.log(`${R.holes.length || odd.length > 1 || R.fresh.length || got.gaps > 1 ? 'FAIL' : 'ok'}: holes ${R.holes.length} ${R.holes.slice(0, 12).map((h) => h.join('s ')).join(', ')}; jumps ${R.jumps.length}, ${odd.length} with nothing to make them, ${R.edge} on a block edge ${R.jumps.slice(0, 12).map((h) => h.join('s ')).join(', ')}`);
if (arg.trace) { const acts = await ev(() => __acts); for (const [t, v] of R.jumps) { const T = t + got.t0; const c = Math.round(t * got.sr); let at = c, big = 0; for (let i = c - 60; i < c + 60; i++) { const d = Math.abs(x[2 * i + 2] - 2 * x[2 * i] + x[2 * i - 2]); if (d > big) { big = d; at = i; } } const w = (k) => Array.from({ length: 24 }, (_, i) => Math.round(x[2 * (at - 10 + i) + k] * 1000)).join(' '); console.log(`-- ${t} ${v}, sample ${at % 128} of its block\n   L ${w(0)}\n   R ${w(1)}`); const m = new Map(); for (const [q, k, st] of acts) if (q > T - 0.035 && q < T + 0.002) m.set(k.split(' ')[0] + ' ' + st, [q - T, k, st]); for (const [q, k, st] of [...m.values()].slice(0, 30)) console.log('   ', (q * 1000).toFixed(1).padStart(6), k.slice(0, 60), '|', st.slice(0, 170)); } }
await close(); process.exit();
