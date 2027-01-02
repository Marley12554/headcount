// The monster, as you hear it. It says what it's doing (events.js); this turns that into sound: footfalls, breath, voice, what it does to
// doors, the hit when it has seen you, and the music while you're being chased or looked for. Nothing here decides anything,
// and nothing here tells you more than you could hear: every sound of its own comes from where it is, through what's between (carry.js),
// so a step upstairs is a thud in the ceiling and one round the corner comes from the corner.
//
// The mix. Its own sounds have two ways in: feet (what lands on the floor, which goes through slabs and walls) and mouth (what's in
// the air, which hardly does). Each is one placed source that follows it, so a chase costs a phone no more than standing still. The music
// is flat, in both ears, kept out of the way of the steps (it gives a little under each one), and goes quiet for the kill.
import { CLIPS, LOOPS_LEN } from './moClips.js';
import { HeavySteps } from './mstep.js';
import { carry, STEPS, field, placeOf, placeAt } from './carry.js';
import { STAIRS } from '../world/mapdraw.js';
import { on, emit } from './events.js';
import { Space } from './space.js';
import { G } from './state.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, rr = (a, b) => a + Math.random() * (b - a), pick = (k, n) => k + Math.floor(Math.random() * n);
// How it falls off with the way it has come: all of it within a couple of paces, then a little over 6 dB for every doubling, as it is in a
// carpeted corridor. Breath and the other small noises of its mouth are quiet things to begin with, and gone within a room.
// (The placed sources only say which side it's on: how loud is worked out here, from the way walked and not the straight line)
const NEAR = 2.5; export const fall = (d) => (NEAR / Math.max(NEAR, d)) ** 1.15;
const small = (d) => (2 / Math.max(2, d)) ** 1.8;
// the air, the carpet and the ceiling take the top off it on the way: near, every crack and wet edge; far, a dull thud
const top = (d) => 18000 / (1 + (d / 8) ** 1.35);
const BPM = 150, WELL = 3.6;

if (typeof window !== 'undefined') { G.emit = emit; G.carry = { carry, placeAt, STAIRS }; } // (for the tools)
// how loud a recording is at its loudest (dB, over 50 ms), and its shape: a figure 0 to 9 every 50 ms (as in loudness.js)
const shapes = new WeakMap(), shapeOf = (b) => { let e = shapes.get(b); if (!e) { const x = b.getChannelData(0), w = Math.floor(b.sampleRate * 0.05), v = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let j = i; j < i + w; j += 3) s += x[j] * x[j]; v.push(Math.sqrt(s * 3 / w)); } const m = Math.max(1e-6, ...v); shapes.set(b, e = { lv: 20 * Math.log10(m), env: v.map((q) => Math.round(9 * Math.sqrt(q / m))).join('') || '9' }); } return e; };
export class MoSound {
  constructor(audio) {
    this.hush = 1; this.late = 0;
    const A = this.A = audio, ctx = this.ctx = A.ctx;
    this.buf = {}; this.steps = new HeavySteps(ctx); this.floorsMade = new Set();
    this.load();
    // where its sounds go in
    const way = (send) => {
      const inp = A.gain(1), lp = A.filt('lowpass', 20000, 0.5), g = A.gain(1), p = ctx.createPanner(), out = A.gain(1), rv = A.gain(send);
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.rolloffFactor = 0;
      // the room's answer is taken off before it's placed: it hardly weakens across a room, so near it's nearly all blow, and far off nearly all room
      inp.connect(lp); lp.connect(g); g.connect(p); p.connect(out); out.connect(A.mbox); lp.connect(rv); rv.connect(A.revSend);
      return { inp, lp, g, p, rv, send, x: 0, y: 0, z: 0, set: false };
    };
    this.feet = way(0.3); this.mouth = way(0.32); this.space = A.space = new Space(A, A.mbox);
    // the other ways a footfall comes: through the slab over you, or the one you're standing on. And into a stairwell, which answers (sp: as it's made in there. sl: as it gets in there)
    for (const W of [this.feet, this.mouth]) { W.sp = A.gain(0); W.sl = A.gain(0); W.sp.connect(this.space.well); W.sl.connect(this.space.well); W.on = {}; }
    { const W = this.feet; W.up = A.gain(0); W.upLp = A.filt('lowpass', 240, 0.5); W.lean = ctx.createStereoPanner(); W.upLp.connect(W.up); W.up.connect(W.lean); W.lean.connect(this.space.over); W.dn = A.gain(0); W.dn.connect(this.space.under); } this.lips = A.gain(1); this.lips.connect(this.mouth.inp); // (lips: its small noises, in at its mouth)
    // the music, and the bed it leaves behind. Held down a little under each of its steps
    this.give = A.gain(1); this.music = A.gain(1); this.music.connect(this.give); this.give.connect(A.duck);
    this.lay = {}; for (const k of ['chase', 'near', 'search', 'drum']) { const g = A.gain(0); g.connect(this.music); this.lay[k] = { g, v: 0 }; }
    this.far = { g: 0, d: 99, fc: 300, how: 'none', voice: { g: 0, fc: 300, d: 99 } };
    this.scene = 'calm'; this.sceneT = 0; this.encounter = null; this.t = 0; this.accT = 0; this.beat = 0; this.nextBeat = 0;
    this.breathT = 2; this.sayT = 6; this.busyTil = 0; this.lastLoud = 0; this.inHide = 0; this.ownT = 1; this.log = [];
    this.listen();
  }
  async load() {
    for (const k in CLIPS) {
      try { const s = atob(CLIPS[k]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); this.buf[k] = await this.ctx.decodeAudioData(u.buffer); } catch (e) { console.warn('sound', k, e.message); }
    }
    this.ready = true;
  }
  // ---------- where it is, for your ears ----------
  hear(dt) {
    const mo = G.monster, p = G.player, cam = G.cam; if (!mo || !p) return;
    if ((this.accT -= dt) <= 0) {
      this.accT = this.scene === 'chase' ? 0.07 : 0.12;
      const ear = cam ? cam.position : p.pos, E = placeOf(p.pos, p.zone), where = mo.brain && mo.brain.where, src = { x: mo.pos.x, y: mo.pos.y + 0.9, z: mo.pos.z };
      this.far = mo.active ? carry(ear, E, src, placeAt(mo.pos, where, mo.level), E.floor && E.k !== 'stair' ? field(E.floor, ear.x, ear.z) : null, STEPS) : { g: 0, d: 99, fc: 300, how: 'none', echo: 0, x: src.x, y: src.y, z: src.z, voice: { g: 0, fc: 300, d: 99, ...src } };
      this.space.follow(ear); this.inWell = mo.active ? this.space.into(src) : null; this.aim(this.feet, this.far, this.far); this.aim(this.mouth, this.far.voice, this.far.voice);
    }
  }
  aim(W, c, at) {
    if (!(at.x + at.y + at.z + c.g + c.fc < 1e9)) return;
    const t = this.ctx.currentTime, tc = W.set ? 0.06 : 0.001, y = at.y;
    const d = at.d ?? 99, f = fall(d); W.lp.frequency.setTargetAtTime(Math.max(120, Math.min(c.fc, top(d))), t, tc); const sl = at.slab || 0, L = c.g * f; if (W.up) { this.plug(W, 'up', W.inp, W.upLp, sl > 0); this.plug(W, 'dn', W.inp, W.dn, sl < 0); } W.g.gain.setTargetAtTime(sl && W.up ? 0 : L, t, tc);
    if (W.up) { W.up.gain.setTargetAtTime(sl > 0 ? L : 0, t, tc); W.dn.gain.setTargetAtTime(sl < 0 ? L : 0, t, tc); if (sl > 0) { W.upLp.frequency.setTargetAtTime(c.fc, t, tc); W.lean.pan.setTargetAtTime(this.space.lean(at.x, at.z), t, tc); } }
    // the answer: none of your room's from the other side of a slab, or from in the stairwell. The stairwell's (space.js): by how much of it goes in
    // there, and in there it hardly weakens however far up it is; or, from out on a floor, as much of what reaches you as there's stairwell round you
    const Q = this.space, q = sl ? null : this.inWell, room = W.send * c.g * f ** 0.65 * (0.5 + (at.shaft ? 0 : 1.2) * (at.echo || 0)), a = q ? W.send * WELL * 0.85 * q.s * Math.sqrt(10 ** (-q.n * (W === this.feet ? 1.1 : 1.4) / 20)) * fall(q.d) ** 0.4 : 0;
    const b = sl || at.well ? 0 : at.shaft && !(q && q.in) ? L / (0.55 * Math.max(0.15, Q.ear)) : room * Math.sqrt(Q.share), up = a >= b, heard = Math.max(a, b) * Q.ear > 0.002; if (heard) Q.stir();
    this.plug(W, 'sp', W.inp, W.sp, heard && up); this.plug(W, 'sl', W.lp, W.sl, heard && !up); W.sp.gain.setTargetAtTime(up ? a : 0, t, tc); W.sl.gain.setTargetAtTime(up ? 0 : b, t, tc);
    W.rv.gain.setTargetAtTime(sl || at.well || Q.room < 0.03 ? 0 : room * (q && q.in ? Math.min(1, Q.way / 1.5) : 1), t, tc);
    if (W === this.mouth) { this.hush = small(d) / f * (/clear|round|stair/.test(at.how || 'clear') ? 1 : 0.4); this.lips.gain.setTargetAtTime(this.hush, t, tc); }
    for (const [k, v] of [['positionX', at.x], ['positionY', y], ['positionZ', at.z]]) if (W.p[k]) W.p[k].setTargetAtTime(v, t, tc); else W.p.setPosition(at.x, y, at.z);
    W.set = true; W.x = at.x; W.y = y; W.z = at.z; W.level = c.g * f;
  }
  // the ways it isn't coming by are unplugged (once what was in them has died away): an echo nobody hears still costs a phone its battery
  plug(W, k, from, to, want) { const o = W.on; if (want) { o[k + 'T'] = this.t; if (!o[k]) { o[k] = true; from.connect(to); } } else if (o[k] && this.t - o[k + 'T'] > 1) { o[k] = false; from.disconnect(to); } }
  // how loud a full-voiced sound of its own would be to you now, 0..1
  get near() { return this.far.voice.g * fall(this.far.voice.d ?? this.far.d); }
  get thud() { return this.far.g * fall(this.far.d); }
  put(k, dest, { vol = 1, rate = 1, delay = 0, at = 0 } = {}) {
    const b = this.buf[k]; if (!b) return null; const s = this.A.src(b, false, rate), g = this.A.gain(vol); s.connect(g); g.connect(dest); s.start(this.ctx.currentTime + delay, at); this.show(k, dest, b, vol, rate); return { s, g, dur: b.duration / rate };
  }
  // for deaf mode (ring.js): what comes from it, as loud as it gets to you
  show(k, dest, b, vol, rate) {
    const R = this.A.ring, F = dest === this.feet.inp; if (!R || !(F || dest === this.mouth.inp || dest === this.lips)) return; const e = shapeOf(b), W = F ? this.feet : this.mouth, c = F ? this.far : { ...this.far.voice };
    R.mon(k, e.lv + 20 * Math.log10(Math.max(1e-6, vol * (W.level || 0) * (dest === this.lips ? this.hush : 1))), c, rate > 0 ? e.env : '9');
  }
  tapped(q) { if (q && this.tap) q.g.connect(this.tap); } // (deaf mode's edges.js listens to the music here: this is part of it that goes by another way)
  // out of its mouth: one thing at a time, and the jaw goes with it
  say(k, { vol = 1, rate = rr(0.96, 1.04), over = false, delay = 0, breath = false } = {}) {
    if (!over && this.t < this.busyTil) return null; if (this.cur && over) { try { this.cur.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); } catch { /* it had finished */ } }
    const low = breath || /^(rattle|sniff|moan)/.test(k); if (!over && vol * this.near * (low ? this.hush : 1) < 0.0025) return null; // (nobody would hear it)
    const q = this.put(k, low ? this.lips : this.mouth.inp, { vol, rate, delay }); if (!q) return null;
    this.busyTil = this.t + delay + q.dur * 0.92; this.cur = q; this.mouthing = { k, t0: this.t + delay, dur: q.dur, vol: breath ? vol * 0.35 : 1 }; if (!breath) this.sayT = Math.max(this.sayT, q.dur + 1.5); return q;
  }
  // ---------- the music ----------
  loop(k) {
    const L = this.lay[k]; if (L.s || !this.buf[k]) return; const s = this.A.src(this.buf[k], true); s.loopStart = 0.12; s.loopEnd = 0.12 + LOOPS_LEN[k]; s.connect(L.g); s.start(0, 0.12 + Math.random() * (k === 'search' ? LOOPS_LEN[k] : 0)); L.s = s;
  }
  level(k, v, tc) { const L = this.lay[k]; if (Math.abs(L.v - v) < 0.004) return; if (v > 0) this.loop(k); L.v = v; L.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc); if (!v) L.off = this.t + tc * 6; }
  trim() { for (const k in this.lay) { const L = this.lay[k]; if (L.s && !L.v && this.t > L.off) { L.s.stop(); L.s = null; } } } // (nothing goes on turning unheard)
  go(scene) { if (scene !== this.scene) { this.scene = scene; this.sceneT = 0; } }
  // the drums are struck one by one, not a loop: they thicken as it closes on you, and no two bars are quite alike
  drums() {
    const c = this.ctx, step = 60 / BPM / 2, close = this.close; if (this.lay.drum.v <= 0.01) { this.nextBeat = 0; return; }
    if (this.nextBeat < c.currentTime - 0.2) { this.nextBeat = c.currentTime + 0.03; this.beat = 0; }
    while (this.nextBeat < c.currentTime + 0.18) {
      const i = this.beat % 16, d = this.nextBeat - c.currentTime, hit = (k, v) => this.put(k, this.lay.drum.g, { vol: v * rr(0.88, 1), rate: rr(0.97, 1.03), delay: Math.max(0, d) });
      if (i === 0 || i === 6 || i === 8 || (i === 14 && close > 0.35)) hit('drum0', i === 0 ? 1 : 0.8);
      if (i === 4 || i === 12) hit('drum2', 0.75);
      if (i % 2 === 1 ? close > 0.55 : (i === 2 || i === 10) || (close > 0.2 && Math.random() < 0.6)) hit('drum1', (i % 4 === 2 ? 0.6 : 0.36) * (0.6 + 0.4 * close));
      if (this.beat % 32 > 28 && close > 0.3) hit('drum1', 0.7);
      this.beat++; this.nextBeat += step;
    }
  }
  // is any of this about you? (it may be Clyde it's after)
  mine() { const mo = G.monster; return !mo || mo.prey !== 'clyde' || this.near > 0.12; }

  // ---------- what it says it's doing ----------
  listen() {
    const A = this.A, live = (f) => (e) => { if (A.ok && G.state !== 'title') f(e || {}); };
    on('mon:step', live((e) => this.step(e)));
    on('mon:scuff', live((e) => { if (this.thud > 0.02) this.put(`drag${pick(0, 3)}`, this.feet.inp, { vol: 0.42, rate: clamp(0.62 / Math.max(0.3, e.dur || 0.6), 0.75, 1.5) * rr(0.95, 1.05) }); }));
    on('mon:badges', live((e) => { if (this.near > 0.02) this.put(`cards${pick(0, 4)}`, this.lips, { vol: lerp(0.12, 0.55, clamp(e.k ?? 0.5)), rate: rr(0.92, 1.08) }); }));
    on('mon:spot', live((e) => this.spot(e)));
    on('mon:chase', live(() => { if (this.mine()) this.go('chase'); this.sayT = 2.2; }));
    on('mon:lost', live(() => { this.unseen = true; }));
    on('mon:search', live(() => { this.unseen = true; if (this.scene === 'chase') this.go('search'); this.sayT = rr(1.2, 2.6); this.say(`out${pick(0, 3)}`, { vol: 0.9, breath: true }); }));
    on('mon:giveup', live(() => { if (this.scene === 'search' || this.scene === 'chase') { if (this.near > 0.006) this.say('lost', { vol: 0.8, over: true }); this.go('after'); } this.unseen = false; this.sayT = 14; }));
    on('mon:hear', live((e) => { if (this.scene !== 'chase') this.say(`rattle${pick(0, 3)}`, { vol: 0.7 * lerp(0.7, 1, clamp(e.loud ?? 0.5)), over: this.mouthing && this.mouthing.vol < 1 }); }));
    on('mon:sniff', live(() => this.say(`sniff${pick(0, 2)}`, { vol: 0.85, over: true, rate: rr(0.92, 1.02) })));
    on('mon:door', live((e) => this.door(e)));
    // its head in the room with you, and it can't get at you: everything it has, let out in there. (Its own detection scream, lower and slower)
    on('mon:roar', live(() => { this.say('spot', { vol: 1.2, over: true, rate: rr(0.8, 0.86) }); this.accT = 0.7; }));
    on('mon:rip', live(() => { if (this.say('call2', { vol: 1, over: true, rate: 0.9 }) || 1) { this.put(`wrench${pick(0, 2)}`, this.feet.inp, { vol: 1 }); this.put('slam2', this.feet.inp, { vol: 0.8, delay: 0.06 }); } this.go('chase'); }));
    on('mon:lunge', live(() => this.say('call0', { vol: 0.9, over: true, rate: 1.12 })));
    on('mon:grab', live(() => { this.go('hush'); this.busyTil = this.t + 3; }));
    on('mon:kill', live(() => this.go('hush')));
    on('mon:gone', live(() => { this.go('calm'); this.busyTil = this.t + 1; this.unseen = false; }));
    on('mon:amb', live(() => this.somewhere()));
  }
  step(e) {
    const gait = e.gait === 'lunge' ? 'run' : e.gait || 'walk', lv = this.thud; if (lv < 0.003) return;
    const b = this.steps.get(e.surface || 'conc', gait, e.limb || 'foot', (e.side || 1) < 0), f = clamp(e.force ?? 0.7, 0, 1.2);
    const vol = (gait === 'run' ? lerp(0.85, 1.1, f) : gait === 'stalk' ? lerp(0.75, 1.15, f) : lerp(0.8, 1.12, f)) * rr(0.93, 1.03), s = this.A.src(b, false, rr(0.96, 1.04)), g = this.A.gain(vol);
    s.connect(g); g.connect(this.feet.inp); s.start(this.ctx.currentTime + Math.max(0, (e.in || 0) - this.late)); this.show('step', this.feet.inp, b, vol, 1); this.lastStep = { t: G.t, vol, lv }; if (G.debug) { this.log.push([G.t, e.t ?? G.t, gait]); if (this.log.length > 400) this.log.shift(); }
    // right over your head: what's up there shifts
    if (this.far.slab > 0 && G.monster.level === (G.player.zone && G.player.zone.level) + 1) this.space.overhead(e.x, e.z, f * (gait === 'run' ? 1.4 : gait === 'stalk' ? 0.6 : 1));
    // the music gives way to it
    const k = clamp(vol * lv * 0.9, 0, 0.5); if (k > 0.05 && this.scene !== 'calm') { const t = this.ctx.currentTime, q = this.give.gain; q.cancelScheduledValues(t); q.setTargetAtTime(1 - k, t, 0.008); q.setTargetAtTime(1, t + 0.09, 0.09); }
    if (gait === 'run' && this.far.how === 'clear' && G.player && !G.hiding?.inside) { const s1 = clamp((6 - this.far.d) / 6) * 0.012 * f; if (s1 > 0.001) G.player.shake = Math.max(G.player.shake || 0, s1); }
  }
  // it has seen you. Everything at once, from nothing: the whole building drops away, and it's on you
  spot(e) {
    const A = this.A, t = this.ctx.currentTime, you = e.who !== 'clyde', mo = G.monster, enc = mo ? mo.encounter : 0; this.unseen = false; this.sayT = 2.4;
    if (e.first === false || (you && enc === this.encounter && this.scene === 'chase')) { this.say(`call${pick(0, 3)}`, { vol: 1, over: true }); if (this.scene === 'search') { this.go('chase'); if (you) this.tapped(this.put('drum0', A.duck, { vol: 0.9 })); } return; }
    if (you) {
      this.encounter = enc; const close = clamp(1.15 - (e.d ?? 10) / 40, 0.5, 1);
      A.dip(0, 0.008, 0.5, 0.5);
      // (on top of its scream at Clyde, still going: the two together were more than a speaker has room for)
      const over = (A.roarT || 0) > t ? 0.5 : 1; if (over < 1) A.chaseMix(true, 0.01);
      this.tapped(this.put('sting', A.loud, { vol: lerp(0.9, 1.05, close) * over }));
      // the scream comes from it, wherever that is, and the building can't take the edge off it: it never reaches you as less than this
      const lv = Math.max(0.0001, this.near), k = Math.min(3, Math.max(1, 0.35 / lv)), near = clamp(1.1 - this.far.d / 16), rate = rr(0.97, 1.03); this.say('spot', { vol: 1.15 * k, over: true, rate }); this.put('spot', A.loud, { vol: 0.42 * near * over, rate }); // (and near, a little of it straight into your head, so that it's a shock from behind you too)
      this.mouth.lp.frequency.setTargetAtTime(Math.max(3000, Math.min(this.far.voice.fc, top(this.far.d))), t, 0.005); this.accT = 0.7;
      this.go('seen');
    } else { this.say('spot', { vol: 1.1, over: true }); if (this.near > 0.07) { this.tapped(this.put('sting', A.duck, { vol: 0.35 })); this.go('seen'); } }
  }
  door(e) {
    const c = e.how, k = c === 'break' ? 'slam2' : c === 'bang' ? `slam${pick(0, 2)}` : c === 'hit' ? 'slam0' : null; if (!k) return;
    this.put(k, this.feet.inp, { vol: c === 'hit' ? 0.85 : 1, rate: c === 'hit' ? rr(0.84, 0.96) : rr(0.95, 1.05) }); if (c !== 'bang' && Math.random() < 0.4) this.say(`call${pick(0, 3)}`, { vol: 0.7 });
  }
  // somewhere else in the building, now and then. Often it's nothing at all: that's most of what it's for
  somewhere() {
    if (this.scene !== 'calm' || !this.ready) return; const d = this.far.d, q = this.near;
    if (d < 13 && this.far.how !== 'above' && this.far.how !== 'below') { if (Math.random() < 0.4) this.say(`rattle${pick(0, 3)}`, { vol: 0.5 }); return; }
    if (G.t - (this.farT ?? -99) < 55 || Math.random() < 0.35) return; this.farT = G.t;
    // a great cry, and what's left of it by the time it gets to you: nothing at all, from most places. (It used to be turned up the
    // farther off it was, so that you'd always hear it: outside in the grounds it was a breathing in the air, from nowhere, wherever you stood)
    if (q * 2.4 > 0.008) this.say(`far${pick(0, 4)}`, { vol: 2.4, rate: rr(0.88, 1.04) });
  }

  // ---------- every frame ----------
  update(dt) {
    if (!this.A.ok || !(dt > 0)) return; this.t += dt; this.sceneT += dt; const mo = G.monster, p = G.player; if (!mo || !p) return;
    this.space.update(dt, p, G.cam ? G.cam.position : p.pos); this.hear(dt); this.surfaces();
    // how long a sound takes from here to the speaker, less the frame the picture takes to get to the screen: its feet are told that long ahead
    this.late = clamp((this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0) - 0.016, 0, 0.09); if (mo.body) mo.body.lead = this.late;
    const active = mo.active, mode = mo.mode || 'patrol', d = this.far.d, same = this.far.how === 'clear' || this.far.how === 'round' || this.far.how === 'door';
    this.close = clamp(1 - (d - 2) / 20) * (same ? 1 : 0.35);
    if (!active && this.scene !== 'calm' && this.scene !== 'hush') this.go('after');
    if ((this.scene === 'calm' || this.scene === 'after') && mode === 'chase' && active && this.mine()) this.go('chase'); // (a saved run picked up in the middle of one)
    const S = this.scene, c = this.close, u = this.unseen ? 0.72 : 1, T = this.sceneT;
    if (S === 'seen') { this.level('search', 0, 0.3); if (T > 1.4) this.go('chase'); }
    else if (S === 'chase') { this.level('chase', lerp(0.2, 0.36, c) * u, T < 1 ? 0.1 : 0.5); this.level('near', this.unseen ? 0 : clamp((9 - d) / 8) * 0.2, 0.35); this.level('drum', lerp(0.4, 0.6, c) * (this.unseen ? 0.8 : 1), 0.12); this.level('search', 0, 0.5); if (mode !== 'chase' && mode !== 'spot' && T > 3 && mode !== 'kill') this.go(mode === 'search' ? 'search' : 'after'); }
    else if (S === 'search') { this.level('chase', 0, 1.1); this.level('drum', 0, 0.7); this.level('near', 0, 0.8); this.level('search', 0.19, 1.8); if (mode === 'patrol' && T > 2) this.go('after'); }
    else if (S === 'after') { this.level('chase', 0, 1.2); this.level('near', 0, 0.8); this.level('drum', 0, 0.8); this.level('search', 0, 5); if (T > 12) this.go('calm'); }
    else if (S === 'hush') { for (const k in this.lay) this.level(k, 0, 0.04); }
    else for (const k in this.lay) this.level(k, 0, 1.5);
    this.A.chaseMix(S === 'chase' || S === 'seen');
    if (G.state === 'play' || G.state === 'cut') this.drums(); this.trim();
    if (active && (G.state === 'play' || G.state === 'cut')) this.voice(dt, mode);
    this.jaw(mo); this.hiding(dt, mo);
    // the building goes quieter round you while it's after you
    this.A.worldTo(S === 'chase' ? 0.35 : S === 'search' ? 0.55 : S === 'after' ? 0.8 : 1, 0.6);
  }
  // breathing, and now and then something more
  voice(dt, mode) {
    if (this.near < 0.003 || this.scene === 'hush' || this.scene === 'seen') return;
    this.breathT -= dt; this.sayT -= dt; const m = mode === 'chase' || mode === 'spot' ? 'chase' : mode === 'search' || mode === 'investigate' ? 'search' : 'patrol';
    if (this.sayT <= 0 && this.t > this.busyTil) {
      if (m === 'chase') { this.say(`call${pick(0, 3)}`, { vol: 0.95 }); this.sayT = rr(3.2, 6.5); return; }
      if (m === 'search') { if (Math.random() < 0.38) this.say(`moan${pick(0, 2)}`, { vol: 0.75 }); else this.say(`rattle${pick(0, 3)}`, { vol: 0.7 }); this.sayT = rr(4.5, 10); return; }
      if (Math.random() < 0.3) this.say(`rattle${pick(0, 3)}`, { vol: 0.45 }); this.sayT = rr(12, 30); return;
    }
    if (this.breathT <= 0 && this.t > this.busyTil) {
      this.in = !this.in; const q = this.say(`${this.in ? 'in' : 'out'}${m === 'chase' ? 2 : pick(0, 3)}`, { vol: m === 'chase' ? 0.95 : m === 'search' ? 0.8 : 0.62, rate: m === 'chase' ? rr(1.7, 1.95) : m === 'search' ? rr(1.0, 1.15) : rr(0.84, 0.95), breath: true });
      this.breathT = q ? q.dur * 0.95 + (this.in ? 0.08 : m === 'chase' ? 0.05 : m === 'search' ? rr(0.4, 1.4) : rr(1.1, 2.8)) : 0.3;
    }
  }
  // its jaw and ribs go with what's heard
  jaw(mo) {
    const b = mo.body, q = this.mouthing; if (!b) return; if (!q || this.t > q.t0 + q.dur) { b.voice = 0; b.breath = -1; return; }
    const u = clamp((this.t - q.t0) / q.dur), e = Math.sin(Math.PI * Math.pow(u, 0.6)); b.voice = q.vol < 1 ? e * 0.18 : (q.k === 'spot' ? clamp(u * 14) * clamp((1 - u) * 2.6) : e); b.breath = q.vol < 1 ? (q.k.startsWith('in') ? u * 0.5 : 0.5 + u * 0.5) : -1;
  }
  // shut in somewhere: the world goes dull and close, and what's left is your own breath, and it
  hiding(dt, mo) {
    const H = G.hiding, inside = H && (H.state === 'in' || H.state === 'entering') ? H.inside || H.spot : null, want = inside ? (inside.door === false ? 0.45 : 1) : 0; if (want !== this.inHide) { this.inHide = want; this.A.shutIn(want); this.ownT = 0.7; }
    if (!inside || H.state !== 'in') return;
    this.ownT -= dt; if (this.ownT > 0) return; const near = mo.active ? clamp(1 - this.far.d / 9) * (this.far.how === 'clear' || this.far.how === 'round' || this.far.how === 'door' ? 1 : 0.3) : 0, sc = this.scene === 'chase' || this.scene === 'search' ? 0.5 : 0;
    // with it right outside you hardly let any out
    this.own = !this.own; const eff = clamp(0.32 + sc * 0.5 - near * 0.3, 0.12, 0.9); this.A.play(this.own ? 'breathIn' : 'breathOut', { vol: lerp(0.42, 0.11, near), effort: eff, dur: near > 0.5 ? rr(0.5, 0.7) : rr(0.9, 1.25), rev: 0, bus: 'own' });
    this.ownT = (near > 0.5 ? rr(1.0, 1.9) : lerp(1.7, 1.0, sc)) * (this.own ? 0.72 : 1.15);
  }
  // the footfalls for the floors near you, ready before they're needed
  surfaces() {
    const L = G.monster.level; if (this.floorsMade.has(L) || this.making) return; const f = G.world.floors.get(L); if (!f || !f.grid) return; this.floorsMade.add(L); const s = new Set(['conc']);
    for (let z = f.grid.Z0; z < f.grid.Z1; z += 2) for (let x = f.grid.X0; x < f.grid.X1; x += 2) { const c = f.grid.ch(x, z); if (c !== '#' && c !== ' ') s.add((f.def.surface && f.def.surface(x + 0.5, z + 0.5)) || f.surfaceAt(x + 0.5, z + 0.5) || 'conc'); }
    this.making = true; this.steps.make([...s]).then(() => { this.making = false; });
  }
  reset() { this.go('calm'); this.unseen = false; this.encounter = null; this.busyTil = 0; for (const k in this.lay) this.level(k, 0, 0.05); this.A.shutIn(0); this.inHide = 0; }
  info() { return { scene: this.scene, how: this.far.how, d: +this.far.d.toFixed(1), thud: +this.thud.toFixed(3), near: +this.near.toFixed(3), fc: Math.round(this.far.fc), lay: Object.fromEntries(Object.entries(this.lay).map(([k, v]) => [k, +v.v.toFixed(2)])) }; }
}
