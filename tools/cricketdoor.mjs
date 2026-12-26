// The crickets with the sound really running: in and out of the building in quick turns, and Continue outside and inside.
// What comes off their own bus, and what goes to the speakers, is kept sample by sample in real time, and looked through for
// breaks; the crickets' level after each turn is held against the same spot at the start of a new game, and every looping
// cricket source ever started is counted, so none are missing or doubled.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/cricketdoor.mjs   (on a machine with nothing else to do: it's real time)
import { open } from './harness.mjs'; import { breaks } from './soundbreaks.mjs';
const COUNT = `window.__src = []; { const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) __src.push(this); return f.apply(this, a); }; }`;
const { page, ev, close } = await open({ w: 640, h: 360, init: COUNT }), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
let bad = 0; const must = (ok, t) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${t}`); };
const OUT = [54, -4, 31], IN = [40, -4, 31], LOBBY = [24, 0, 10];
// begin: presses New game or Continue, stills the monster and Clyde, and puts a tap of four channels on: the mix, and the crickets' bus
const begin = async (btn) => {
  await ev(async (btn) => {
    document.getElementById(btn).click(); const G = __G, A = G.audio, ctx = A.ctx; if (btn === 'startBtn') G.state = 'play';
    for (let i = 0; i < 200 && ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    if (G.partner) G.partner.enable(false); G.monster.body.show(false); G.monster.update = () => {}; G.monster.active = false; G.director.update = () => {};
    const w = G.world.ext.way; w.set(1, false); const u = w.update.bind(w); w.update = (dt) => { if (w.k !== 1 || w.shut) w.set(1, false); u(dt); };
    const src = 'registerProcessor("tap4", class extends AudioWorkletProcessor { constructor() { super(); this.n = 0; this.a = []; } process(i) { const z = new Float32Array(128); for (let k = 0; k < 2; k++) { const x = i[k]; this.a.push(x[0] ? x[0].slice() : z, x[1] ? x[1].slice() : x[0] ? x[0].slice() : z); } if (++this.n === 64) { this.port.postMessage([currentFrame + 128, this.a]); this.a = []; this.n = 0; } return true; } })';
    await ctx.audioWorklet.addModule('data:text/javascript;base64,' + btoa(src));
    const n = new AudioWorkletNode(ctx, 'tap4', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); window.__tap = []; n.port.onmessage = (e) => __tap.push(e.data);
    A.gate.connect(n, 0, 0); A.loops.crickets.g.connect(n, 0, 1); const l = A.loops.crickets, d = l.g.disconnect.bind(l.g); l.g.disconnect = () => { d(); l.g.connect(n, 0, 1); }; window.__tapN = n;
  }, btn);
};
// what the tap heard since the last take: two stereo recordings and when they start
const take = async () => {
  const g = await ev(async () => { await new Promise((r) => setTimeout(r, 350)); const q = __tap.splice(0), N = q.length * 64 * 128, o = new Float32Array(N * 4); let at = 0, lost = 0; q.forEach(([f, a], k) => { if (k && Math.abs(f - q[k - 1][0] - 8192) > 512) lost++; for (let b = 0; b < 64; b++) for (let i = 0; i < 128; i++, at++) for (let c = 0; c < 4; c++) o[at * 4 + c] = a[b * 4 + c][i]; }); const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { b: btoa(s), lost, end: q.length ? q[q.length - 1][0] / __G.audio.ctx.sampleRate : 0, sr: __G.audio.ctx.sampleRate }; });
  const b = Buffer.from(g.b, 'base64'), x = new Float32Array(b.buffer, b.byteOffset, b.length / 4), n = x.length / 4, mix = new Float32Array(n * 2), cr = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { mix[2 * i] = x[4 * i]; mix[2 * i + 1] = x[4 * i + 1]; cr[2 * i] = x[4 * i + 2]; cr[2 * i + 1] = x[4 * i + 3]; } return { mix, cr, sr: g.sr, lost: g.lost, t0: g.end - n / g.sr };
};
const rms = (x, sr, a, b) => { const e = [0, 0]; let c = 0; for (let i = Math.floor(a * sr); i < Math.min(x.length / 2, Math.floor(b * sr)); i++) { e[0] += x[2 * i] ** 2; e[1] += x[2 * i + 1] ** 2; c++; } return e.map((q) => 10 * Math.log10(q / Math.max(1, c) + 1e-14)); };
const go = (p, yaw = -1.57) => ev(([p, y]) => __G.game.tp(...p, y, 0), [p, yaw]);
const late = () => ev(() => { const q = __G.audio.ctx.playbackStats; return q ? q.underrunEvents : 0; });
const f1 = (v) => v.map((q) => q.toFixed(1)).join('/');
// the level at a spot, settled, over LONG seconds; and both ears' worth against another
const LONG = 12, level = async (p) => { await go(p); await wait(4.5); await take(); await wait(LONG); const r = await take(); return { v: rms(r.cr, r.sr, 0.1, LONG), r }; };
const near = (a, b, k = 1) => Math.abs(a[0] - b[0]) < k && Math.abs(a[1] - b[1]) < k;
const clean = (r, what, talk = true) => { const c = breaks(r.cr, r.sr), m = breaks(r.mix, r.sr); must(!r.lost && !c.holes.length && !c.jumps.length && !c.fresh.length && !m.holes.length && (!talk || !m.jumps.filter(([, v]) => /edge/.test(v)).length) && !m.fresh.length, `${what}: crickets alone ${c.holes.length} holes, ${c.jumps.length} jumps, ${c.fresh.length} filter restarts; the whole mix ${m.holes.length} holes, ${m.jumps.length} jumps (${m.edge} on a block edge), ${m.fresh.length} restarts${r.lost ? `, ${r.lost} stretches lost` : ''}`); };
const count = (what) => ev(() => ({ n: __src.filter((q) => __G.audio.cricketJobs.some((j) => j.buf === q.buffer)).length, on: __G.audio.cricketOn ? __G.audio.cricketOn.size : 0, want: __G.world.ext.cricketSpots.near.length + __G.world.ext.cricketSpots.far.length, far: (__G.audio.farSet || []).length, wf: __G.world.ext.cricketSpots.far.length })).then((q) => must(q.n === q.want && q.on === q.want && q.far === q.wf, `${what}: ${q.n} cricket sources started, ${q.want} wanted, ${q.far} of the far ones' levels kept`));
const ready = () => page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 });
const all = () => ev(() => { __G.audio.buildStep(4, true); });

const only = process.argv[2]; // ('continue': only the reference and that part)
console.log('== a new game: how they should sound');
await ev(() => localStorage.clear()); await begin('startBtn'); await all(); await wait(3);
const refO = (await level(OUT)).v, refO2 = (await level(OUT)).v, refL = (await level(LOBBY)).v, refI = (await level(IN)).v; console.log(`  outside ${f1(refO)} dB, again ${f1(refO2)}, lobby ${f1(refL)}, basement ${f1(refI)}`);
must(near(refO, refO2), 'the same spot twice is within 1 dB, so 1 dB is a fair measure'); must(refI[0] < -100, 'none in the basement'); await count('new game');

if (only !== 'continue') for (const [name, inn] of [['basement', IN], ['lobby', LOBBY]]) {
  console.log(`== in and out by jumps, ${name}`); await go(OUT); await wait(5); await take(); const L0 = await late(), gaps = [0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 1, 1.5, 2.2, 3, 0.1, 0.05];
  for (const d of gaps) { await go(inn); await wait(d); await go(OUT); await wait(d); }
  await wait(5); const r = await take(); clean(r, `${gaps.length} times in and out, 0.05 to 3 s apart`);
  const pk = []; for (let t = 0.2; t + 1 < r.cr.length / 2 / r.sr; t += 0.5) pk.push(Math.max(...rms(r.cr, r.sr, t, t + 1))); must(Math.max(...pk) < Math.max(...refO) + 2, `never louder than outside itself: loudest second ${Math.max(...pk).toFixed(1)} dB`);
  const a = await level(OUT); must(near(a.v, refO), `outside again: ${f1(a.v)} dB, new game ${f1(refO)}`); await count('after that'); console.log(`  the browser ran late ${(await late()) - L0} times`);
}
console.log('== on foot through the bay\'s opening, over the line and back');
if (only !== 'continue') {
  await go([49.2, -4, 31], Math.PI / 2); await wait(5); await take(); const Z = [], L0 = await late(); const zone = async () => Z.push(await ev(() => __G.player.zone.kind));
  await ev(() => { __G.input.locked = true; }); const till = async (k, want) => { await page.keyboard.down(k); for (let i = 0; i < 80 && !(await ev((w) => __G.player.zone.kind === w, want)); i++) await wait(0.03); await wait(0.15); await page.keyboard.up(k); await zone(); };
  for (let i = 0; i < 8; i++) { await till('KeyW', 'floor'); if (i > 4) await wait(1); await till('KeyS', 'outside'); if (i > 4) await wait(1); }
  await wait(4); const r = await take(); must(Z.length === 16 && Z.every((z, i) => z === (i % 2 ? 'outside' : 'floor')), 'it crossed 16 times: ' + Z.join(' ')); clean(r, 'walking', true); const a = await level(OUT); must(near(a.v, refO), `outside again: ${f1(a.v)} dB`); await count('after walking'); console.log(`  the browser ran late ${(await late()) - L0} times`);
}
const cont = async (p, what) => {
  await go(p); await wait(1); await ev(() => { const G = __G; G.game.playT = Math.max(G.game.playT, 100); G.setFlag('fuelValve'); G.saves = true; window.dispatchEvent(new Event('pagehide')); G.saves = false; }); const has = await ev(() => !!localStorage.getItem('headcount.run')); must(has, 'there is a save ' + what); await page.reload(); await ready(); await begin('contBtn');
  const q = await ev(() => { const p = __G.player.pos; return [p.x, p.y, p.z].map((v) => +v.toFixed(1)); }); must(Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5, `Continue ${what} starts there: ${q}`);
};
for (const [p, what] of [[OUT, 'outside'], [IN, 'in the basement'], [LOBBY, 'in the lobby']]) {
  console.log('== Continue ' + what); await cont(p, what); await page.waitForFunction(() => !(__G.game.holdT > 0), null, { timeout: 60000 }); await wait(0.6); await take(); await wait(4); clean(await take(), 'the first seconds after 3, 2, 1');
  await page.waitForFunction(() => __G.audio.cricketJobs.every((j) => j.buf), null, { timeout: 120000 }); await count('Continue ' + what);
  if (p !== OUT) { const h = await level(p); must(p === IN ? h.v[0] < -100 : near(h.v, refL, 1.5), `there: ${f1(h.v)} dB`); }
  for (const d of [0.1, 0.4, 1]) { await go(IN); await wait(d); await go(OUT); await wait(d); } const a = await level(OUT); must(near(a.v, refO), `outside: ${f1(a.v)} dB, new game ${f1(refO)}`); clean(a.r, 'outside');
}
console.log(bad ? `FAIL: ${bad}` : 'all ok'); await close(); process.exit(process.exitCode || 0);
